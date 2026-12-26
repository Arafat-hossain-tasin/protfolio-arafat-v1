import {freeRouter} from './free.js';
import { registry } from './connectors.js';
import { z } from 'zod';
import { automation, policy, trigger, reviewCampaign, invalidate } from './actions.js';
import { chat } from './chat.js';
import { files } from './files.js';
import { capabilities } from './providers.js';
import { Router } from 'express';
import { db, log, getSiteState } from '../db.js';
import { parse, list, find, put, remove, fail, schemas, atomic } from './store.js';
const router = Router();
router.use('/free',freeRouter);
router.use('/files', files);
router.use('/chat', chat);
router.use('/actions', automation);
router.get('/', async (_req, res) => {
  const state = await getSiteState();
  const tasks = state.todoTasks.map((t) => ({
    ...t,
    type: 'task',
    status: t.done ? 'Done' : t.status === 'In progress' ? 'In progress' : 'To do',
  }));
  const parts = state.profile.name.trim().split(/\s+/);
  res.json({
    integrations: registry.status(),
    ai: capabilities(),
    name: process.env.ORU_NAME || (parts[0].toLowerCase() === 'md' ? parts[1] : parts[0]),
    tasks,
    projects: await list('project'),
    notes: (await list('note')).sort((a, b) => Number(b.pinned) - Number(a.pinned)),
    files: await list('file'),
    threads: await list('thread'),
    campaigns: await list('campaign'),
    experiments: await list('experiment'),
    workflows: await list('workflow'),
    policy: await policy(),
    activity: await db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 200').all(),
    runs: await db
      .prepare(
        'SELECT * FROM runs WHERE status=? OR id IN (SELECT id FROM runs ORDER BY id DESC LIMIT 100) ORDER BY id DESC',
      )
      .all('Pending'),
    inbox: (await db.prepare('SELECT CAST(COUNT(*) AS INTEGER) AS n FROM messages WHERE read=0').get())
      .n,
  });
});
router.post('/search', async (req, res) => {
  const { query } = parse(z.object({ query: z.string().trim().min(2).max(120) }), req.body);
  const rows = await db
    .prepare(
      db.postgres
        ? `SELECT thread AS id FROM turns WHERE strpos(lower(question),lower(?))>0 OR strpos(lower(reply),lower(?))>0
 UNION SELECT id FROM documents WHERE strpos(lower(extracted),lower(?))>0 LIMIT 200`
        : `SELECT thread AS id FROM turns WHERE instr(lower(question),lower(?)) OR instr(lower(reply),lower(?))
 UNION SELECT id FROM documents WHERE instr(lower(extracted),lower(?)) LIMIT 200`,
    )
    .all(query, query, query);
  res.json({ ids: rows.map((row) => row.id) });
});
router.put('/items/:type{/:id}', async (req, res) => {
  const { type, id } = req.params;
  if (!schemas.has(type) || (type === 'file' && !id) || (type === 'policy' && id))
    fail(400, 'Invalid item.');
  const values = parse(schemas.get(type), req.body);
  const result = await atomic(async () => {
    const existing = id && (await find(type, id));
    if (id || type === 'policy') await invalidate(type, id);
    const key = await put(
      type,
      type === 'file' ? { ...existing, ...values } : values,
      type === 'policy' ? 'policy' : id,
    );
    const completed = type === 'task' && values.status === 'Done' && !existing?.done;
    await log(
      (completed ? 'Completed ' : id || type === 'policy' ? 'Updated ' : 'Created ') +
        type +
        (values.title ? ' · ' + values.title : ''),
    );
    if (completed) await trigger('Task completed');
    if (!id && type === 'note') await trigger('Note created');
    if (!id && type === 'project') await trigger('Project created');
    if (type === 'campaign') await reviewCampaign(key, values);
    return key;
  });
  res.json({ id: result });
});
router.delete('/items/:type/:id', async (req, res) => {
  const { type, id } = req.params;
  if (!schemas.has(type) || ['file', 'policy'].includes(type)) fail(400, 'Invalid item.');
  await atomic(async () => {
    await invalidate(type, id);
    await remove(type, id);
  });
  res.json({ ok: true });
});
export default router;
