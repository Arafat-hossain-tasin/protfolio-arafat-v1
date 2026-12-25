import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { requireAdmin } from '../middleware/auth.js';
import { trigger } from '../oru/actions.js';
import { db, log, getSiteState, saveSiteState, findUpload, uploadDir } from '../db.js';
import fs from 'node:fs';
import path from 'node:path';

import { referencedUploads, validateFolders } from '../resources.js';

const router = Router();
router.use(requireAdmin);
router.get('/data', async (_req, res) =>
  res.set('Cache-Control', 'no-store').json(await getSiteState()),
);
router.put('/data', body('data').isObject(), async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ error: 'Invalid workspace data.' });
  const next = req.body.data;
  if (
    typeof next.profile?.name !== 'string' ||
    !next.profile.name.trim() ||
    !Array.isArray(next.content) ||
    !Array.isArray(next.resources) ||
    !Array.isArray(next.todoTasks)
  ) {
    return res.status(400).json({ error: 'Profile, content, resources, and tasks are required.' });
  }
  validateFolders(next.resources);
  const diskFiles = [];

  let revision, updatedAt;
  await db.transaction(async () => {
    const current = await getSiteState();
    if (next.revision !== current.revision) {
      throw Object.assign(
        new Error('This workspace changed. Review the latest version and try again.'),
        { status: 409 },
      );
    }
    revision = current.revision + 1;
    updatedAt = new Date().toISOString();
    const keep = referencedUploads(next);
    for (const id of referencedUploads(current)) {
      if (keep.has(id)) continue;
      const row = await findUpload(id);
      if (row) {
        await db.prepare('DELETE FROM uploads WHERE id=?').run(id);
        diskFiles.push(row.disk_name);
      }
    }
    await saveSiteState({ ...current, ...next, revision, updatedAt });
    const previousDone = new Set(current.todoTasks.filter((t) => t.done).map((t) => t.id));
    for (const task of next.todoTasks.filter((t) => t.done && !previousDone.has(t.id))) {
      await log('Completed task · ' + task.title);
      await trigger('Task completed');
    }
    await log('Updated portfolio or planner');
    revision = (await getSiteState()).revision;
  });
  for (const name of diskFiles) removeDiskFile(name);
  return res.json({ revision, updatedAt });
});
router.get('/messages', async (_req, res) => {
  const rows = await db
    .prepare(
      'SELECT id,kind,name,email,body,read,created_at AS "createdAt" FROM messages ORDER BY created_at DESC',
    )
    .all();
  res.json(rows.map((row) => ({ ...row, read: Boolean(row.read) })));
});
router.patch('/messages/:id', body('read').isBoolean(), async (req, res) => {
  if (!validationResult(req).isEmpty())
    return res.status(400).json({ error: 'Invalid message status.' });
  const result = await db
    .prepare('UPDATE messages SET read=? WHERE id=?')
    .run(Number(req.body.read), req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Message not found.' });
  return res.json({ ok: true });
});
router.delete('/messages/:id', async (req, res) => {
  const result = await db.prepare('DELETE FROM messages WHERE id=?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Message not found.' });
  return res.json({ ok: true });
});
function removeDiskFile(name) {
  if (db.postgres) return;
  fs.rm(path.join(uploadDir, name), { force: true }, (error) => {
    if (error) console.error('Could not remove an unused upload', error);
  });
}

router.delete('/uploads/:id', async (req, res) => {
  const upload = await findUpload(req.params.id);
  if (!upload) return res.status(404).json({ error: 'File not found.' });
  if (referencedUploads(await getSiteState()).has(upload.id)) {
    return res.status(409).json({ error: 'This file is in use.' });
  }
  await db.prepare('DELETE FROM uploads WHERE id=?').run(upload.id);
  removeDiskFile(upload.disk_name);
  return res.json({ ok: true });
});
export default router;
