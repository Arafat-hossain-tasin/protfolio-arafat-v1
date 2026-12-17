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
import { db } from './db.js';

const app = express();
const here = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === 'production';
const origins = (process.env.CORS_ORIGINS || 'http://localhost:4000,http://127.0.0.1:4000,http://localhost:5173,http://127.0.0.1:5173').split(',').map(value => value.trim()).filter(Boolean);
app.disable('x-powered-by');
app.use(helmet({
  crossOriginResourcePolicy: false,
  strictTransportSecurity: isProduction ? undefined : false,
  contentSecurityPolicy: { directives: {
  defaultSrc:["'self'"],scriptSrc:["'self'"],styleSrc:["'self'","'unsafe-inline'",'https://fonts.googleapis.com'],fontSrc:["'self'","data:",'https://fonts.gstatic.com'],imgSrc:["'self'","data:","blob:",'https:'],connectSrc:["'self'","ws:","wss:"],frameSrc:["'self'","blob:"],objectSrc:["'self'"],baseUri:["'self'"],formAction:["'self'"],upgradeInsecureRequests: isProduction ? [] : null,
} } }));
app.use(cors({ origin(origin,cb) { if (!origin || origins.includes(origin)) return cb(null,true); return cb(new Error('Origin not allowed by CORS.')); }, credentials:false }));
app.use(express.json({ limit:'1mb' }));
app.use('/api', rateLimit({ windowMs:60_000,limit:180,standardHeaders:'draft-8',legacyHeaders:false }));
app.get('/api/health', (_req,res) => res.json({ ok:true, service:'arafat-portfolio-api' }));
app.use('/api/auth',authRoutes);
app.use('/api/site',siteRoutes);
app.use('/api/contact',contactRoutes);
app.use('/api/admin',adminRoutes);
app.use('/api/admin/uploads',uploadRoutes);
app.get('/api/uploads/:id',uploadRoutes);

const web = path.resolve(here,'..','public');
app.use(express.static(web,{ maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0, index:'index.html' }));
app.get('/admin',(_req,res) => res.sendFile(path.resolve(here,'..','admin','index.html')));
app.use((error,_req,res,_next) => {
  const status = error.status || (error.name === 'MulterError' ? 400 : 500);
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status < 500 ? error.message : 'The server could not complete this request.' });
});
const port = Number(process.env.PORT || 4000);
const server = app.listen(port,() => console.log(`Portfolio API listening on http://localhost:${port}`));
function stop() { server.close(() => { db.close(); process.exit(0); }); }
process.on('SIGINT',stop); process.on('SIGTERM',stop);
