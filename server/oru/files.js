import { trigger } from './actions.js';
import { Router } from 'express';
import multer from 'multer';
import { Worker } from 'node:worker_threads';
import { extname } from 'node:path';
import { rateLimit } from 'express-rate-limit';
import { db, log } from '../db.js';
import { put, find, parse, schemas, fail, atomic, remove } from './store.js';
const textTypes = new Set(
  'txt md csv json log js ts jsx tsx py css html java c cpp h sh sql rs go rb php xml yaml yml'.split(
    ' ',
  ),
);
const receive = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 2, fieldSize: 512 },
  defParamCharset: 'utf8',
});
function pdfText(bytes) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./pdf.js', import.meta.url), {
      workerData: bytes,
      resourceLimits: { maxOldGenerationSizeMb: 128 },
    });
    const done = (result) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(result);
    };
    const timer = setTimeout(() => done(null), 12000);
    worker.once('message', done);
    worker.once('error', () => done(null));
  });
}
let parsing = false;
async function inspect(bytes, title) {
  const ext = extname(title).slice(1).toLowerCase();
  const starts = (hex) => bytes.subarray(0, hex.length / 2).equals(Buffer.from(hex, 'hex'));
  if (!bytes.length) fail(400, 'This file is empty.');
  if (ext === 'pdf' && starts('255044462d')) {
    if (parsing) fail(429, 'Wait for the current PDF to finish processing.');
    parsing = true;
    const extracted = await pdfText(bytes).finally(() => {
      parsing = false;
    });
    if (extracted === null) fail(400, 'Use a readable PDF of up to 200 pages, without a password.');
    return ['application/pdf', extracted];
  }
  if (ext === 'png' && starts('89504e470d0a1a0a0000000d49484452')) return ['image/png', null];
  if (['jpg', 'jpeg'].includes(ext) && starts('ffd8ff') && bytes.at(-2) === 255 && bytes.at(-1) === 217)
    return ['image/jpeg', null];
  if (ext === 'webp' && starts('52494646') && bytes.toString('ascii', 8, 12) === 'WEBP')
    return ['image/webp', null];
  if (textTypes.has(ext) && !bytes.includes(0)) {
    try {
      return ['text/plain', new TextDecoder('utf-8', { fatal: true }).decode(bytes).slice(0, 120000)];
    } catch {}
  }
  fail(400, 'Unsupported or invalid file. Check the extension and file contents.');
}
export async function documentData(id) {
  const file = await find('file', id);
  const row = await db.prepare('SELECT * FROM documents WHERE id=?').get(id);
  if (!row) fail(404, 'Document unavailable.');
  return { ...file, bytes: Buffer.from(row.bytes), text: row.extracted };
}
export const files = Router();
files.post('/', rateLimit({ limit: 12, windowMs: 60000 }), receive.single('file'), async (req, res) => {
  if (!req.file) fail(400, 'Choose one file.');
  const { buffer, originalname: title, size } = req.file;
  if (title.length > 160 || /[\x00-\x1f\\/:]/.test(title)) fail(400, 'Rename the file and retry.');
  const fields = parse(schemas.get('file'), req.body);
  const [mime, extracted] = await inspect(buffer, title);
  const id = await atomic(async () => {
    const key = await put('file', { ...fields, title, size, mime });
    await db.prepare('INSERT INTO documents VALUES(?,?,?)').run(key, buffer, extracted);
    await log('Uploaded file · ' + title);
    await trigger('File uploaded');
    return key;
  });
  res.status(201).json({ id });
});
files.get('/:id', async (req, res) => {
  const doc = await documentData(req.params.id);
  if (req.query.preview === 'text') return res.json({ text: doc.text });
  res.set('Content-Security-Policy', "default-src 'none'; sandbox");
  if (req.query.preview === 'image' && doc.mime.startsWith('image/')) res.type(doc.mime);
  else res.attachment(doc.title).type('application/octet-stream');
  res.send(doc.bytes);
});
files.delete('/:id', async (req, res) => {
  await remove('file', req.params.id);
  res.json({ ok: true });
});
