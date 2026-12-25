import 'dotenv/config';
import { exportSite, importSite } from './transfer.js';
import os from 'node:os';
import path from 'node:path';
const [action, name] = process.argv.slice(2);
if (!['backup', 'restore'].includes(action) || !name || !/^[A-Za-z0-9_-]+$/.test(name))
  throw new Error('Provide backup or restore and a unique snapshot name.');
const folder = path.join(os.homedir(), 'portfolio-backup-' + name);
if (action === 'backup') {
  const email = process.env.SOURCE_ADMIN_EMAIL;
  const password = process.env.SOURCE_ADMIN_PASSWORD;
  if (!email || !password) throw new Error('Set SOURCE_ADMIN_EMAIL and SOURCE_ADMIN_PASSWORD locally.');
  const base = 'https://arafat-portfolio-api.onrender.com/api/';
  const login = await fetch(base + 'auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    redirect: 'error',
  });
  if (!login.ok) throw new Error('Cannot sign in to source.');
  const { token } = await login.json();
  console.log(
    'Backup complete',
    await exportSite(folder, (route) =>
      fetch(base + route, {
        redirect: 'error',
        cache: 'no-store',
        headers: { Authorization: 'Bearer ' + token },
      }),
    ),
  );
} else {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL for the new Neon database.');
  // Never copy local admin credentials into the target.
  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_PASSWORD;
  process.env.NODE_ENV = 'development';
  const { db } = await import('../server/db.js');
  try {
    console.log('Restored', await importSite(folder, db.transaction));
  } finally {
    await db.close();
  }
}
