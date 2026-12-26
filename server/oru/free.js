import { Router } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { CompactEncrypt, compactDecrypt } from 'jose';
import { db, adminEmail } from '../db.js';
import { current } from '../middleware/auth.js';
import { fail } from './store.js';

const secret = process.env.ORU_CONNECTION_SECRET || '';
const enabled = /^[0-9a-f]{64}$/i.test(secret) && (db.postgres || process.env.NODE_ENV === 'test');
const openRouter = 'https://openrouter.ai/api/v1';
const grexLabs = 'https://www.grexlabs.in/api/v1';
const random = () => randomBytes(32).toString('base64url');
const encryptionKey = Buffer.from(secret, 'hex');
const pending = new Map();
let connected = false;
if (enabled) {
  await db.run(
    'CREATE TABLE IF NOT EXISTS oru_connections(owner TEXT PRIMARY KEY,secret TEXT NOT NULL)',
  );
  connected = Boolean(await db.get('SELECT owner FROM oru_connections WHERE owner=?', adminEmail));
}
export function freeStatus() {
  if (!enabled) return null;
  return connected
    ? { connected, provider: 'OpenRouter', model: 'Nemotron 3.5 Lightning Free' }
    : { connected, provider: 'GrexLabs', model: 'Gemma 4 31B Free' };
}
export const freeRouter = Router();
freeRouter.use((req, res, next) => {
  if (!enabled) return res.sendStatus(404);
  next();
});
freeRouter.post('/start', (req, res) => {
  const verifier = random(),
    state = random();
  for (const [key, entry] of pending) if (entry.until < Date.now()) pending.delete(key);
  pending.set(current(req), { verifier, state, until: Date.now() + 900000 });
  const query = new URLSearchParams({
    callback_url: 'https://protfolio-arafat.vercel.app/admin',
    state,
    code_challenge_method: 'S256',
    key_label: 'ORU Workspace',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  });
  res.json({ url: 'https://openrouter.ai/auth?' + query });
});
freeRouter.post('/finish', async (req, res) => {
  const { code, state } = req.body || {};
  const session = current(req),
    entry = pending.get(session);
  if (
    !entry ||
    entry.state !== state ||
    entry.until < Date.now() ||
    typeof code !== 'string' ||
    !code ||
    code.length > 2048
  )
    fail(400, 'This approval expired. Connect OpenRouter again.');
  pending.delete(session);
  const result = await fetch(openRouter + '/auth/keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ code, code_verifier: entry.verifier, code_challenge_method: 'S256' }),
  });
  if (!result.ok) fail(409, 'OpenRouter could not verify this sign-in. Connect again.');
  const { key } = await result.json();
  if (typeof key !== 'string' || !key) fail(409, 'OpenRouter did not complete sign-in.');
  const sealed = await new CompactEncrypt(Buffer.from(JSON.stringify({ owner: adminEmail, key })))
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .encrypt(encryptionKey);
  await db.run(
    'INSERT INTO oru_connections(owner,secret) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET secret=excluded.secret',
    adminEmail,
    sealed,
  );
  connected = true;
  res.json({ ok: true });
});
freeRouter.post('/disconnect', async (req, res) => {
  pending.clear();
  await db.run('DELETE FROM oru_connections WHERE owner=?', adminEmail);
  connected = false;
  res.json({ ok: true });
});

async function openRouterHeaders() {
  const row = await db.get('SELECT secret FROM oru_connections WHERE owner=?', adminEmail);
  if (!row) fail(409, 'Connect OpenRouter in Settings.');
  const opened = await compactDecrypt(row.secret, encryptionKey).catch(() => null);
  if (!opened) fail(409, 'Reconnect OpenRouter in Settings.');
  const credential = JSON.parse(Buffer.from(opened.plaintext).toString());
  if (credential.owner !== adminEmail) fail(409, 'Connect your own OpenRouter account in Settings.');
  return {
    Authorization: 'Bearer ' + credential.key,
    'HTTP-Referer': 'https://protfolio-arafat.vercel.app',
    'X-OpenRouter-Title': 'ORU Workspace',
  };
}

export async function freeChat(messages, signal) {
  if (!enabled) fail(409, 'Free chat is not enabled.');
  // Pick one provider for the entire turn. Never forward a failed prompt elsewhere.
  const useAccount = connected;
  const endpoint = useAccount ? openRouter : grexLabs;
  const model = useAccount ? 'nvidia/nemotron-3.5-lightning:free' : 'google/gemma-4-31b-it:free';
  const catalog = await fetch(endpoint + '/models', {
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  });
  if (!catalog.ok) fail(409, 'Unable to check free pricing. Try again.');
  const price = (await catalog.json()).data?.find((m) => m.id === model)?.pricing;
  const zero = (value) => value === '0' || value === 0;
  if (
    !model.endsWith(':free') ||
    !zero(price?.prompt) ||
    !zero(price?.completion) ||
    !zero(price?.request ?? 0)
  )
    fail(409, 'This model is unavailable for free. No paid request was made.');
  const result = await fetch(endpoint + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(useAccount ? await openRouterHeaders() : {}),
    },
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
    body: JSON.stringify({
      model,
      messages,
      max_tokens: 4096,
      stream: false,
      ...(useAccount ? { provider: { max_price: { prompt: 0, completion: 0, request: 0 } } } : {}),
    }),
  });
  if (result.status === 429) fail(429, 'Free model limit reached. Please try later.');
  if (useAccount && result.status === 401) fail(409, 'Reconnect OpenRouter in Settings.');
  if (useAccount && result.status === 403)
    fail(409, 'OpenRouter blocked this request. Review your model privacy settings.');
  if (!result.ok) fail(409, 'Free AI is unavailable right now. No paid fallback is configured.');
  const choice = (await result.json()).choices?.[0];
  const text = choice?.message?.content;
  if (
    choice?.finish_reason !== 'stop' ||
    typeof text !== 'string' ||
    !text.trim() ||
    text.length > 40000
  )
    fail(409, 'No complete reply from the free model. Try a shorter request.');
  return text;
}
