import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { owner, cleanup, request } from './setup.js';
after(cleanup);
const login = await request('/api/auth/login', owner, 'POST');
const cookie = login.headers.get('set-cookie').split(';')[0];
const send = (path, body, method = 'PUT') => request('/api/oru/' + path, body, method, cookie);
const read = async () => (await send('', undefined, 'GET')).json();
test('trigger, approval, replay prevention, disable, unsupported actions', async () => {
  const rule = {
    title: 'Follow up',
    trigger: 'Note created',
    action: 'Create task',
    detail: 'Review notes',
    enabled: true,
    approval: true,
  };
  const { id } = await (await send('items/workflow', rule)).json();
  assert.ok(id);
  assert.equal((await send('items/workflow', { ...rule, action: 'Publish' })).status, 400);
  await send('items/note', { title: 'Draft' });
  const { tasks, runs } = await read();
  assert.equal(tasks.length, 0);
  assert.equal(runs[0].status, 'Pending');
  const approve = () => send('actions/decision/' + runs[0].id, { decision: 'Approve' }, 'POST');
  assert.equal((await approve()).status, 200);
  assert.equal((await approve()).status, 409);
  assert.equal((await read()).tasks.length, 1);
  await send('items/workflow/' + id, { ...rule, enabled: false });
  assert.equal((await send('actions/run/' + id, {}, 'POST')).status, 409);
});
test('campaign metrics, assisted, controlled and limited automatic actions', async () => {
  const c = { title: 'Draft', visits: 100, conversions: 1, status: 'Active' };
  assert.equal((await send('items/campaign', { ...c, conversions: 101 })).status, 400);
  await send('items/campaign', c);
  const count = async () => (await read()).runs.filter((r) => r.workflow.startsWith('growth:'));
  assert.equal((await count()).length, 0);
  const policy = {
    mode: 'Controlled Autopilot',
    threshold: 2,
    limit: 1,
    allowTasks: false,
    allowNotes: true,
  };
  await send('items/policy', policy);
  await send('items/campaign', c);
  assert.equal((await count())[0].status, 'Pending');
  await send('items/policy', { ...policy, mode: 'Advanced Autopilot' });
  assert.equal((await count())[0].status, 'Cancelled');
  await send('items/campaign', c);
  await send('items/campaign', c);
  const done = (await count()).filter((r) => r.status === 'Completed');
  assert.equal(done.length, 1);
  assert.equal(done[0].action, 'Create note');
});
