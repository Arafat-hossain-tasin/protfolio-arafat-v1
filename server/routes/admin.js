import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { requireAdmin } from '../middleware/auth.js';
import { db, getSiteState, saveSiteState, findUpload, uploadDir } from '../db.js';
import fs from 'node:fs';
import path from 'node:path';

const router = Router();
router.use(requireAdmin);
router.get('/data', (_req, res) => res.set('Cache-Control', 'no-store').json(getSiteState()));
router.put('/data', body('data').isObject(), (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ error: 'Invalid workspace data.' });
  const current = getSiteState();
  const next = req.body.data;
  if (!next.profile || !Array.isArray(next.content) || !Array.isArray(next.resources) || !Array.isArray(next.todoTasks)) {
    return res.status(400).json({ error: 'Profile, content, resources, and tasks are required.' });
  }
  saveSiteState({ ...current, ...next, updatedAt: new Date().toISOString() });
  return res.json({ ok: true, updatedAt: new Date().toISOString() });
});
router.get('/messages', (_req, res) => {
  const rows = db.prepare('SELECT id,kind,name,email,body,read,created_at AS createdAt FROM messages ORDER BY created_at DESC').all();
  res.json(rows.map(row => ({ ...row, read: Boolean(row.read) })));
});
router.patch('/messages/:id', body('read').isBoolean(), (req, res) => {
  if (!validationResult(req).isEmpty()) return res.status(400).json({ error: 'Invalid message status.' });
  const result = db.prepare('UPDATE messages SET read=? WHERE id=?').run(Number(req.body.read), req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Message not found.' });
  return res.json({ ok: true });
});
router.delete('/messages/:id', (req, res) => {
  const result = db.prepare('DELETE FROM messages WHERE id=?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Message not found.' });
  return res.json({ ok: true });
});
router.delete('/uploads/:id', (req, res) => {
  const upload = findUpload(req.params.id);
  if (!upload) return res.status(404).json({ error: 'File not found.' });
  const fullPath = path.join(uploadDir, upload.disk_name);
  if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  db.prepare('DELETE FROM uploads WHERE id=?').run(upload.id);
  return res.json({ ok: true });
});
export default router;
