import { Router } from 'express';
import { db, log } from '../db.js';
import { list, find, fail, parse, put, schemas, atomic } from './store.js';

export const policy = async () =>
  (await list('policy'))[0] || {
    mode: 'Assisted',
    limit: 3,
    threshold: 3,
    allowTasks: false,
    allowNotes: false,
  };
const actions = new Map([
  ['Notify', async (detail) => await log(detail, 'alert')],
  ['Create task', async (title) => await put('task', parse(schemas.get('task'), { title }))],
  [
    'Create note',
    async (title) => await put('note', parse(schemas.get('note'), { title, category: 'Automation' })),
  ],
]);
async function execute(run) {
  const action = actions.get(run.action);
  if (!action) fail(400, 'Only local tasks, notes and notifications are allowed.');
  await db.exec('SAVEPOINT local_action');
  try {
    await action(run.detail);
    await db.prepare("UPDATE runs SET status='Completed' WHERE id=?").run(run.id);
    await log('Completed ' + run.title + ' · ' + run.action, 'alert');
    await db.exec('RELEASE local_action');
  } catch {
    await db.exec('ROLLBACK TO local_action');
    await db.exec('RELEASE local_action');
    await db
      .prepare("UPDATE runs SET status='Failed',error='Local action failed' WHERE id=?")
      .run(run.id);
    await log('Failed · ' + run.title, 'alert');
  }
}
async function queue({ id, title, action, detail, approval }) {
  const time = new Date().toISOString();
  const result = await db
    .prepare(
      "INSERT INTO runs(workflow,title,action,detail,status,time) VALUES(?,?,?,?,'Pending',?) RETURNING id",
    )
    .get(id, title, action, detail, time);
  if (!approval) await execute({ id: result.id, title, action, detail });
  else await log('Approval requested · ' + title, 'alert');
}
export async function trigger(event) {
  for (const rule of await list('workflow'))
    if (rule.enabled && rule.trigger === event) await queue(rule);
}
export async function invalidate(type, id) {
  if (type === 'workflow')
    await db.prepare("UPDATE runs SET status='Cancelled' WHERE workflow=? AND status='Pending'").run(id);
  if (type === 'campaign')
    await db
      .prepare("UPDATE runs SET status='Cancelled' WHERE workflow=? AND status='Pending'")
      .run('growth:' + id);
  if (type === 'policy')
    await db.exec(
      "UPDATE runs SET status='Cancelled' WHERE workflow LIKE 'growth:%' AND status='Pending'",
    );
}
export async function reviewCampaign(id, campaign) {
  const config = await policy();
  if (
    config.mode === 'Assisted' ||
    campaign.status !== 'Active' ||
    !campaign.visits ||
    (campaign.conversions * 100) / campaign.visits >= config.threshold
  )
    return;
  const workflow = 'growth:' + id,
    day = new Date().toISOString().slice(0, 10);
  for (const [allowed, action, prefix] of [
    [config.allowTasks, 'Create task', 'Test a new call to action for '],
    [config.allowNotes, 'Create note', 'Review conversion friction for '],
  ]) {
    if (!allowed) continue;
    const used = await db
      .prepare(
        "SELECT workflow,action FROM runs WHERE workflow LIKE 'growth:%' AND time>=? AND status IN ('Completed','Pending')",
      )
      .all(day);
    if (used.length >= config.limit || used.some((r) => r.workflow === workflow && r.action === action))
      continue;
    await queue({
      id: workflow,
      title: 'Growth · ' + campaign.title,
      detail: (prefix + campaign.title).slice(0, 160),
      action,
      approval: config.mode === 'Controlled Autopilot',
    });
  }
}
export const automation = Router();
automation.post('/run/:id', async (req, res) => {
  const rule = await find('workflow', req.params.id);
  if (!rule.enabled) fail(409, 'Enable the workflow before running it.');
  await atomic(async () => await queue(rule));
  res.json({ ok: true });
});
automation.post('/decision/:id', async (req, res) => {
  const { decision } = req.body || {};
  if (!['Approve', 'Reject'].includes(decision)) fail(400, 'Choose approve or reject.');
  await atomic(async () => {
    const run = await db
      .prepare("SELECT * FROM runs WHERE id=? AND status='Pending'")
      .get(req.params.id);
    if (!run) fail(409, 'This run is no longer pending.');
    if (decision === 'Reject') {
      await db.prepare("UPDATE runs SET status='Rejected' WHERE id=?").run(run.id);
      await log('Rejected · ' + run.title);
    } else {
      if (run.workflow.startsWith('growth:')) {
        const config = await policy();
        if (
          config.mode !== 'Controlled Autopilot' ||
          !(run.action === 'Create task' ? config.allowTasks : config.allowNotes)
        )
          fail(403, 'Permission no longer active.');
      } else if (!(await find('workflow', run.workflow)).enabled) fail(409, 'Workflow disabled.');
      await log('Approved · ' + run.title);
      await execute(run);
    }
  });
  res.json({ ok: true });
});
