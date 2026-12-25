import { Router } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { db, uploadDir, findUpload, getSiteState } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';
import { authenticated } from '../middleware/auth.js';
import { isPublicResource } from '../resources.js';

const router = Router();
const allowed = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/zip',
  'application/x-zip-compressed',
  'application/octet-stream',
  'application/json',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  ...['wordprocessingml.document', 'spreadsheetml.sheet', 'presentationml.presentation'].map(
    (suffix) => 'application/vnd.openxmlformats-officedocument.' + suffix,
  ),
]);
const storage = db.postgres
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, uploadDir),
      filename: (_req, file, cb) =>
        cb(null, randomUUID() + path.extname(file.originalname).toLowerCase().slice(0, 12)),
    });
const receive = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) =>
    allowed.has(file.mimetype)
      ? cb(null, true)
      : cb(Object.assign(new Error('Unsupported file type.'), { status: 400 })),
});
router.post('/', requireAdmin, receive.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a file to upload.' });
  const id = req.body.id;
  if (!/^[\w-]{1,80}$/.test(id || '')) {
    if (req.file.path) fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Invalid file reference.' });
  }
  try {
    if (await findUpload(id)) return res.status(409).json({ error: 'This file ID is already used.' });
    await db
      .prepare(
        db.postgres
          ? 'INSERT INTO uploads (id,original_name,mime_type,size,disk_name,bytes) VALUES (?,?,?,?,?,?)'
          : 'INSERT INTO uploads (id,original_name,mime_type,size,disk_name) VALUES (?,?,?,?,?)',
      )
      .run(
        id,
        path.basename(req.file.originalname).slice(0, 180),
        req.file.mimetype,
        req.file.size,
        req.file.filename || randomUUID(),
        ...(db.postgres ? [req.file.buffer] : []),
      );
  } finally {
    if (!db.postgres && (await findUpload(id))?.disk_name !== req.file.filename)
      fs.rmSync(req.file.path, { force: true });
  }
  return res.status(201).json({
    id,
    name: path.basename(req.file.originalname),
    type: req.file.mimetype,
    size: req.file.size,
    url: `/api/uploads/${encodeURIComponent(id)}`,
  });
});
router.get('/:id', async (req, res, next) => {
  const upload = await findUpload(req.params.id);
  if (!upload) return res.status(404).json({ error: 'File not found.' });
  const state = await getSiteState();
  const resource = (state.resources || []).find((item) => item.id === upload.id && item.kind === 'file');
  const profileAsset = [state.profile?.imageUrl, state.profile?.cvUrl].some(
    (url) => url === `/api/uploads/${encodeURIComponent(upload.id)}`,
  );
  const projectCover = (state.content || []).some(
    (item) => item.image === `/api/uploads/${encodeURIComponent(upload.id)}` && item.published,
  );
  const isPublic = profileAsset || projectCover || isPublicResource(resource, state.resources);
  if (!isPublic) {
    if (!(await authenticated(req))) {
      return res.status(401).json({ error: 'Sign in to view this private file.' });
    }
  }
  res.type(upload.mime_type);
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'private, no-store');
  if (!upload.mime_type.startsWith('image/') && upload.mime_type !== 'application/pdf')
    res.attachment(upload.original_name).type('application/octet-stream');
  if (db.postgres) {
    const bytes = await db.file(upload.id);
    return bytes ? res.send(Buffer.from(bytes)) : res.sendStatus(404);
  }
  return res.sendFile(path.join(uploadDir, upload.disk_name), (error) => {
    if (error && !res.headersSent) next(error);
  });
});
export default router;
