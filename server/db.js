import { openStorage } from './storage.js';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed } from './seed.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const dataDir = path.resolve(process.env.DATA_DIR || path.join(here, '..', 'data'));
export const uploadDir = path.resolve(
  process.env.UPLOAD_DIR || path.join(here, '..', 'storage', 'uploads'),
);
export const db = await openStorage(process.env.DATABASE_URL, dataDir, uploadDir);
const schema = `
  CREATE TABLE IF NOT EXISTS site_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    body TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (CAST(CURRENT_TIMESTAMP AS TEXT))
  );
  CREATE TABLE IF NOT EXISTS admins (
    id ${db.postgres ? 'SERIAL' : 'INTEGER'} PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (CAST(CURRENT_TIMESTAMP AS TEXT))
  );
  CREATE TABLE IF NOT EXISTS uploads (
    id TEXT PRIMARY KEY,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size INTEGER NOT NULL,
    disk_name TEXT NOT NULL UNIQUE,
    ${db.postgres ? 'bytes BYTEA NOT NULL,' : ''}
    created_at TEXT NOT NULL DEFAULT (CAST(CURRENT_TIMESTAMP AS TEXT))
  );
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK(kind IN ('project','hire')),
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    body TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (CAST(CURRENT_TIMESTAMP AS TEXT))
  );
`;
for (const statement of schema.split(';').filter((sql) => sql.trim())) await db.run(statement);
await db.run(
  'INSERT INTO site_state (id,body) VALUES (1,?) ON CONFLICT(id) DO NOTHING',
  JSON.stringify(seed),
);

// The original public shelf displayed these collections even when the database had none.
if (db.postgres) {
  const statements = fs.readFileSync(path.join(here, 'migrations/postgres.sql'), 'utf8').split(';');
  for (const sql of statements) if (sql.trim()) await db.exec(sql);
}
const folderSchema = db.postgres ? 3 : db.prepare('PRAGMA user_version').get().user_version;
if (folderSchema < 1 || (db.postgres && process.env.NODE_ENV === 'production')) {
  await db.transaction(async () => {
    const state = await getSiteState();
    if (db.postgres && state.revision) return;
    const items = (state.resources ||= []);
    const byId = new Map(items.map((item) => [item.id, item]));
    for (const item of items) {
      const seen = new Set([item.id]);
      let parentId = item.parentId;
      while (parentId) {
        const parent = byId.get(parentId);
        if (parent?.kind !== 'folder' || seen.has(parentId)) {
          // The old delete action could leave children behind. Recover them privately.
          Object.assign(item, { parentId: null, visibility: 'private', published: false });
          break;
        }
        seen.add(parentId);
        parentId = parent.parentId;
      }
    }
    if (
      !items.some(
        (item) =>
          item.kind === 'folder' && !item.parentId && item.published && item.visibility === 'public',
      )
    ) {
      for (const name of ['Projects', 'Learning', 'Resources']) {
        items.push({
          id: randomUUID(),
          name,
          kind: 'folder',
          parentId: null,
          description: '',
          visibility: 'public',
          published: true,
          updated: new Date().toISOString(),
        });
      }
    }
    await saveSiteState({ ...state, revision: state.revision + 1 });
    if (!db.postgres) db.exec('PRAGMA user_version = 1');
  });
}

export const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD;
const row = adminEmail && (await db.prepare('SELECT * FROM admins WHERE email=?').get(adminEmail));
const samePassword = !!(row && adminPassword && bcrypt.compareSync(adminPassword, row.password_hash));
export const configured = Boolean(
  adminEmail &&
  adminPassword &&
  !adminPassword.startsWith('replace-with-') &&
  (adminPassword.length >= 12 || (samePassword && adminPassword.length >= 8)) &&
  Buffer.byteLength(adminPassword) <= 72,
);
if (!configured && process.env.NODE_ENV === 'production')
  throw new Error('Set the owner email and a unique 12 to 72 byte password.');
if (folderSchema < 2) {
  db.exec(fs.readFileSync(path.join(here, 'migrations/002-oru.sql'), 'utf8'));
}
if (folderSchema < 3) db.exec(fs.readFileSync(path.join(here, 'migrations/003-documents.sql'), 'utf8'));
if (configured) {
  if (!samePassword) {
    await db
      .prepare(
        'INSERT INTO admins (email,password_hash) VALUES (?,?) ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash',
      )
      .run(adminEmail, bcrypt.hashSync(adminPassword, 12));
    await db.exec('DELETE FROM sessions');
  }
}
if (configured)
  await db
    .prepare('DELETE FROM sessions WHERE expires<=? OR owner<>?')
    .run(Date.now(), configured ? adminEmail : '');
export async function log(title, kind = 'activity') {
  await db
    .prepare('INSERT INTO events(title,kind,time) VALUES(?,?,?)')
    .run(title, kind, new Date().toISOString());
}

export async function getSiteState() {
  const row = await db.prepare('SELECT body FROM site_state WHERE id=1').get();
  return { revision: 0, ...JSON.parse(row.body) };
}
export function saveSiteState(value) {
  return db
    .prepare('UPDATE site_state SET body=?, updated_at=CAST(CURRENT_TIMESTAMP AS TEXT) WHERE id=1')
    .run(JSON.stringify(value));
}
export function findUpload(id) {
  return db.prepare('SELECT id,original_name,mime_type,size,disk_name FROM uploads WHERE id=?').get(id);
}
