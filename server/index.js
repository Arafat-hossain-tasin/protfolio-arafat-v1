import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authRoutes from './routes/auth.js';
import siteRoutes from './routes/site.js';
import adminRoutes from './routes/admin.js';
import uploadRoutes from './routes/uploads.js';
import contactRoutes from './routes/contact.js';
import { requireAdmin } from './middleware/auth.js';
import { callback, planRouter } from './oru/plan.js';
import { claim } from './oru/gateway.js';
import oru from './oru/router.js';
import { db } from './db.js';

const app = express();
const here = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === 'production';
const origins = (
  process.env.CORS_ORIGINS ||
  'http://localhost:4000,http://127.0.0.1:4000,http://localhost:5173,http://127.0.0.1:5173'
)
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
app.disable('x-powered-by');
if (process.env.TRUST_PROXY_HOPS && /^[1-9]$/.test(process.env.TRUST_PROXY_HOPS))
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS));
else if (process.env.RENDER === 'true') app.set('trust proxy',1);
app.use(
  helmet({
    crossOriginResourcePolicy: false,
    strictTransportSecurity: isProduction ? undefined : false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", 'ws:', 'wss:'],
        frameSrc: ["'self'", 'blob:'],
        objectSrc: ["'self'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: isProduction ? [] : null,
      },
    },
  }),
);
app.use(cors({ origin: origins, credentials: false }));
app.use(['/api/auth', '/api/oru', '/api/admin', '/api/uploads'], (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  if (
    !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
    (req.get('X-ORU') !== '1' ||
      (req.get('sec-fetch-site') && req.get('sec-fetch-site') !== 'same-origin'))
  )
    return res.status(403).json({ error: 'Use the same-origin workspace.' });
  next();
});
app.get('/api/ui/mark.svg', (_, res) => res.sendFile(path.resolve(here, '../admin/oru/mark.svg')));
app.use('/api/ui', express.static(path.resolve(here, '../dist/ui'), { etag: true, maxAge: 0 }));
app.use(
  '/api',
  rateLimit({ windowMs: 60_000, limit: 180, standardHeaders: 'draft-8', legacyHeaders: false }),
);
app.use(express.json({ limit: '1mb' }));
app.get('/api/health', async (_req, res) => {
  await db.get('SELECT id FROM site_state WHERE id=1');
  res.json({
    ok: true,
    service: 'arafat-portfolio-api',
    storage: db.postgres ? 'postgres' : 'sqlite',
    workspace: 'oru',
  });
});
app.post('/api/gateway/claim',claim);
app.get('/auth/callback', callback);
app.use('/api/oru/chatgpt', requireAdmin, planRouter);
app.use('/api/oru', requireAdmin, oru);
app.use('/api/auth', authRoutes);
app.use('/api/site', siteRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin/uploads', uploadRoutes);
app.use('/api/uploads', uploadRoutes);

const web = path.resolve(here, '..', 'public');
app.use(
  express.static(web, { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0, index: 'index.html' }),
);
app.get('/admin', (_req, res) =>
  res.set('Cache-Control', 'private, no-store').sendFile(path.resolve(here, '../admin/oru.html')),
);
app.get('/admin/portfolio', requireAdmin, (_req, res) =>
  res.sendFile(path.resolve(here, '..', 'admin', 'index.html')),
);
app.use((error, _req, res, _next) => {
  const status = error.status || (error.name === 'MulterError' ? 400 : 500);
  if (status >= 500 && !error.status) console.error('Request failed', error.name, error.code);
  res.status(status).json({
    error:
      status < 500
        ? error.type === 'entity.parse.failed'
          ? 'Invalid JSON.'
          : error.message
        : 'The server could not complete this request.',
  });
});
const port = Number(process.env.PORT || 4000);
export const server = app.listen(
  port,
  process.env.HOST || (isProduction ? '0.0.0.0' : '127.0.0.1'),
  () => console.log(`Portfolio API listening on http://localhost:${server.address().port}`),
);
function stop() {
  server.close(async () => {
    await db.close();
    process.exit(0);
  });
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
