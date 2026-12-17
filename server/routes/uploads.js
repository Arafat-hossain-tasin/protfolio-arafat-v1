import { Router } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { db, uploadDir, findUpload, getSiteState } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';
import jwt from 'jsonwebtoken';

const router = Router();
const allowed = new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif','application/pdf','text/plain','text/markdown','text/csv','application/zip','application/octet-stream']);
const storage = multer.diskStorage({
  destination: (_req,_file,cb) => cb(null, uploadDir),
  filename: (_req,file,cb) => cb(null, randomUUID() + path.extname(file.originalname).toLowerCase().slice(0,12)),
});
const receive = multer({ storage, limits: { fileSize: 25 * 1024 * 1024, files: 1 }, fileFilter: (_req,file,cb) => allowed.has(file.mimetype) ? cb(null,true) : cb(Object.assign(new Error('Unsupported file type.'), { status: 400 })) });
router.post('/', requireAdmin, receive.single('file'), (req,res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a file to upload.' });
  const id = req.body.id;
  if (!/^[\w-]{1,80}$/.test(id || '')) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Invalid file reference.' });
  }
  db.prepare(`INSERT INTO uploads (id,original_name,mime_type,size,disk_name) VALUES (?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET original_name=excluded.original_name,mime_type=excluded.mime_type,size=excluded.size,disk_name=excluded.disk_name`)
    .run(id, path.basename(req.file.originalname).slice(0,180), req.file.mimetype, req.file.size, req.file.filename);
  return res.status(201).json({ id, name: path.basename(req.file.originalname), type: req.file.mimetype, size: req.file.size, url: `/api/uploads/${encodeURIComponent(id)}` });
});
router.get('/:id', (req,res,next) => {
  const upload = findUpload(req.params.id);
  if (!upload) return res.status(404).json({ error: 'File not found.' });
  const state = getSiteState();
  const resource = (state.resources || []).find(item => item.id === upload.id && item.kind === 'file');
  const profileAsset = [state.profile?.imageUrl, state.profile?.cvUrl].some(url => url === `/api/uploads/${encodeURIComponent(upload.id)}`);
  const projectCover = (state.content || []).some(item => item.image === `/api/uploads/${encodeURIComponent(upload.id)}` && item.published);
  const isPublic = profileAsset || projectCover || (resource?.published && resource.visibility === 'public');
  if (!isPublic) {
    const token = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
    try { jwt.verify(token || '', process.env.JWT_SECRET || 'development-only-change-me'); }
    catch { return res.status(401).json({ error: 'Sign in to view this private file.' }); }
  }
  res.type(upload.mime_type);
  res.set('X-Content-Type-Options','nosniff');
  // Upload URLs are generated with a fresh UUID on every replacement, so public files can be cached long-term.
  res.set('Cache-Control', isPublic ? 'public, max-age=31536000, immutable' : 'private, no-store');
  if (!upload.mime_type.startsWith('image/') && upload.mime_type !== 'application/pdf') res.attachment(upload.original_name);
  return res.sendFile(path.join(uploadDir, upload.disk_name), error => { if (error && !res.headersSent) next(error); });
});
export default router;
