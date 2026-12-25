import { randomBytes, createHash } from 'node:crypto';
import { db, configured, adminEmail } from '../db.js';
const production = process.env.NODE_ENV === 'production';
const key = production ? '__Host-oru' : 'oru';
const options = { httpOnly: true, secure: production, sameSite: 'strict', path: '/' };
const digest = (value) => createHash('sha256').update(value).digest('hex');
export function current(req) {
  const value = req
    .get('cookie')
    ?.split(/;\s*/)
    .find((v) => v.startsWith(key + '='))
    ?.slice(key.length + 1);
  return digest(value || '');
}
export async function signOut(req, res) {
  await db.prepare('DELETE FROM sessions WHERE hash=?').run(current(req));
  res.clearCookie(key, options);
}
export async function signIn(req, res) {
  await db.prepare('DELETE FROM sessions WHERE hash=?').run(current(req));
  const token = randomBytes(32).toString('hex'),
    maxAge = 8 * 3600000;
  await db
    .prepare('INSERT INTO sessions VALUES(?,?,?)')
    .run(digest(token), adminEmail, Date.now() + maxAge);
  res.cookie(key, token, { ...options, maxAge });
}
export async function sessionExpiry(req) {
  return Number(
    (configured &&
      (
        await db
          .prepare('SELECT expires FROM sessions WHERE hash=? AND owner=? AND expires>?')
          .get(current(req), adminEmail, Date.now())
      )?.expires) ||
    0
  );
}
export async function authenticated(req) {
  return Boolean(await sessionExpiry(req));
}
export async function requireAdmin(req, res, next) {
  res.set('Cache-Control', 'private, no-store');
  if (!(await authenticated(req))) return res.status(401).json({ error: 'Sign in to continue.' });
  next();
}
