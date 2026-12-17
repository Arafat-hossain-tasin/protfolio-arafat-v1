import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed } from './seed.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const dataDir = path.resolve(process.env.DATA_DIR || path.join(here, '..', 'data'));
export const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(here, '..', 'storage', 'uploads'));
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadDir, { recursive: true });

export const db = new Database(path.join(dataDir, 'portfolio.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS site_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    body TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS uploads (
    id TEXT PRIMARY KEY,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size INTEGER NOT NULL,
    disk_name TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK(kind IN ('project','hire')),
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    body TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

if (!db.prepare('SELECT id FROM site_state WHERE id=1').get()) {
  db.prepare('INSERT INTO site_state (id, body) VALUES (1, ?)').run(JSON.stringify(seed));
}

const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD;
if (adminEmail && adminPassword) {
  db.prepare('INSERT INTO admins (email, password_hash) VALUES (?, ?) ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash')
    .run(adminEmail, bcrypt.hashSync(adminPassword, 12));
}
if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || !adminEmail || !adminPassword)) {
  throw new Error('Production requires JWT_SECRET, ADMIN_EMAIL, and ADMIN_PASSWORD.');
}

export function getSiteState() {
  const row = db.prepare('SELECT body FROM site_state WHERE id=1').get();
  return JSON.parse(row.body);
}
export function saveSiteState(value) {
  db.prepare('UPDATE site_state SET body=?, updated_at=CURRENT_TIMESTAMP WHERE id=1').run(JSON.stringify(value));
}
export function findUpload(id) { return db.prepare('SELECT * FROM uploads WHERE id=?').get(id); }
