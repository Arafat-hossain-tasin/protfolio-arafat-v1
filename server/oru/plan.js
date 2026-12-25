import { Router } from 'express';
import {
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
  createCipheriv,
  createDecipheriv,
} from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { EventSourceParserStream } from 'eventsource-parser/stream';
import { db, adminEmail, configured } from '../db.js';
import { current } from '../middleware/auth.js';
import { fail } from './store.js';

const issuer = 'https://auth.openai.com';
const resource = 'https://api.openai.com/v1';
const auth = issuer + '/api/accounts/';
const keys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks.json'));
const local =
  !db.postgres && configured &&
  process.env.NODE_ENV !== 'production' &&
  !process.env.RENDER &&
  (process.env.HOST || '127.0.0.1') === '127.0.0.1';
const random = () => randomBytes(32).toString('base64url');
const dynamic = 'dynamic_agent_client';
const reconnect = 'Open Settings and reconnect ChatGPT.';
let connection = {},
  pending,
  refreshing,
  problem = '',
  locked = false;
let key;

// One local owner. Keep credentials out of site exports, logs and client storage.
if (local) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS chatgpt_plan (owner TEXT PRIMARY KEY, salt BLOB, iv BLOB, tag BLOB, payload BLOB)',
  );
  const row = db.prepare('SELECT * FROM chatgpt_plan WHERE owner=?').get(adminEmail);
  const salt = row?.salt || randomBytes(16);
  key = scryptSync(process.env.ADMIN_PASSWORD, salt, 32);
  if (row) {
    try {
      const cipher = createDecipheriv('aes-256-gcm', key, row.iv);
      cipher.setAuthTag(row.tag);
      connection = JSON.parse(Buffer.concat([cipher.update(row.payload), cipher.final()]).toString());
    } catch {
      locked = true;
      problem = 'Saved credentials could not be unlocked. Reconnect ChatGPT to replace them.';
    }
  }
  connection.salt = Buffer.from(salt).toString('base64');
}
function save(next) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const payload = Buffer.concat([cipher.update(JSON.stringify(next)), cipher.final()]);
  db.prepare('INSERT OR REPLACE INTO chatgpt_plan VALUES(?,?,?,?,?)').run(
    adminEmail,
    Buffer.from(next.salt, 'base64'),
    iv,
    cipher.getAuthTag(),
    payload,
  );
  connection = next;
  locked = false;
}
export function planStatus() {
  if (!local) return null;
  return {
    connected: !!connection.access_token,
    locked,
    email: connection.email,
    models: connection.models || [],
    model: connection.model,
    problem,
    first: connection.first,
  };
}
function direct(req) {
  const port = req.socket.localPort;
  return (
    local &&
    req.socket.remoteAddress === '127.0.0.1' &&
    ['127.0.0.1:' + port, 'localhost:' + port].includes(req.get('host')) &&
    !Object.keys(req.headers).some((h) => h === 'forwarded' || h.startsWith('x-forwarded-'))
  );
}
export const planRouter = Router();
planRouter.use((req, _res, next) => {
  if (!direct(req)) fail(403, 'Use the local ORU workspace.');
  next();
});
planRouter.post('/connect', (req, res) => {
  if (!connection.host) save({ ...connection, host: 'urn:uuid:' + randomUUID() });
  const client_id = connection.client_id || dynamic;
  const verifier = random();
  const state = random(),
    nonce = random();
  const redirect_uri = 'http://127.0.0.1:' + req.socket.localPort + '/auth/callback';
  pending = {
    state,
    nonce,
    verifier,
    redirect_uri,
    client_id,
    session: current(req),
    until: Date.now() + 600000,
    back: 'http://' + req.get('host') + '/admin#settings',
  };
  const query = new URLSearchParams({
    client_id,
    ext_agent_host_id: connection.host,
    ...(client_id === dynamic ? { agent_name_hint: 'ORU Workspace' } : {}),
    response_type: 'code',
    redirect_uri,
    resource,
    state,
    nonce,
    scope: 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct',
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  });
  res.json({ url: auth + 'authorize?' + query });
});

function form(endpoint, params) {
  return fetch(auth + 'oauth/' + endpoint, {
    method: 'POST',
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(20000),
    redirect: 'error',
  });
}
async function tokens(grant, previous) {
  const result = await form('token', { ...grant, resource });
  if (!result.ok) fail(409, reconnect);
  const data = await result.json();
  const scope = data.scope ?? previous?.scope;
  const permissions = scope?.split(/\s+/) || [];
  if (
    !data.access_token ||
    !(data.refresh_token || previous?.refresh_token) ||
    !Number.isFinite(data.expires_in) ||
    !permissions.includes('chatgpt.tokens.use.direct') ||
    !permissions.includes('resource.invoke')
  )
    fail(409, 'ChatGPT plan use was not authorized. ' + reconnect);
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token || previous.refresh_token,
    scope,
    expires: Date.now() + data.expires_in * 1000,
    id_token: data.id_token || previous?.id_token,
  };
}
function valid(attempt) {
  return (
    pending === attempt &&
    attempt.until > Date.now() &&
    db
      .prepare('SELECT 1 FROM sessions WHERE hash=? AND owner=? AND expires>?')
      .get(attempt.session, adminEmail, Date.now())
  );
}
export async function callback(req, res) {
  res.set('Cache-Control', 'no-store');
  const attempt = pending;
  if (!direct(req) || !attempt || attempt.used || !valid(attempt) || req.query.state !== attempt.state)
    return res.status(400).send('Invalid or expired request. Return to ORU Settings.');
  attempt.used = true;
  const { client_id, code, error } = req.query;
  const id = client_id ?? attempt.client_id;
  try {
    if (
      error ||
      typeof code !== 'string' ||
      !code ||
      typeof id !== 'string' ||
      !id ||
      id === dynamic ||
      (attempt.client_id !== dynamic && id !== attempt.client_id)
    )
      throw new Error();
    const grant = await tokens({
      client_id: id,
      grant_type: 'authorization_code',
      code,
      redirect_uri: attempt.redirect_uri,
      code_verifier: attempt.verifier,
    });
    const { payload } = await jwtVerify(grant.id_token, keys, {
      issuer,
      audience: id,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'sub', 'nonce'],
    });
    if (
      payload.nonce !== attempt.nonce ||
      !payload.sub ||
      (connection.sub && connection.sub !== payload.sub) ||
      !valid(attempt)
    )
      throw new Error();
    save({
      salt: connection.salt,
      host: connection.host,
      client_id: id,
      sub: payload.sub,
      email: payload.email,
      first: true,
      ...grant,
    });
    problem = '';
    try {
      await loadModels();
    } catch {
      problem = 'Connected. Refresh the model list to start chatting.';
    }
  } catch {
    problem =
      error === 'access_denied'
        ? 'ChatGPT plan access was declined.'
        : 'ChatGPT sign-in could not be verified. Try again.';
  }
  if (pending === attempt) pending = null;
  res.redirect(attempt.back);
}
async function access() {
  if (!connection.access_token) fail(409, reconnect);
  if (connection.expires > Date.now() + 60000) return connection.access_token;
  if (!refreshing) {
    const before = connection;
    refreshing = tokens(
      { grant_type: 'refresh_token', refresh_token: before.refresh_token, client_id: before.client_id },
      before,
    )
      .then((updated) => {
        if (connection.refresh_token !== before.refresh_token) fail(409, reconnect);
        save({ ...connection, ...updated });
        return updated.access_token;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}
async function call(path, options = {}) {
  const token = await access();
  const result = await fetch(resource + path, {
    ...options,
    headers: {
      Authorization: 'Bearer ' + token,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    redirect: 'error',
  });
  if (result.status === 429)
    fail(429, 'ChatGPT usage limit reached. Check Manage usage or try again later.');
  if ([401, 403].includes(result.status)) fail(409, reconnect);
  if (!result.ok) fail(409, 'ChatGPT could not complete this request. Check your model in Settings.');
  return result;
}
async function loadModels() {
  const client = connection.client_id;
  const result = await call('/models', { signal: AbortSignal.timeout(20000) });
  const { models: items } = await result.json();
  const models = items
    .filter((m) => m.visibility === 'list' && typeof m.slug === 'string')
    .map((m) => ({ slug: m.slug, name: m.display_name || m.slug }));
  if (!connection.access_token || connection.client_id !== client || !models.length)
    fail(409, 'No ChatGPT models available.');
  save({
    ...connection,
    models,
    model: models.find((m) => m.slug === connection.model)?.slug || models[0].slug,
  });
  problem = '';
}
planRouter.post('/models', async (_req, res) => {
  await loadModels();
  res.json({ ok: true });
});
planRouter.post('/model', (req, res) => {
  if (!connection.models?.some((m) => m.slug === req.body.model))
    fail(400, 'Select an available model.');
  save({ ...connection, model: req.body.model });
  res.json({ ok: true });
});
planRouter.post('/confirm', (_req, res) => {
  if (connection.first) save({ ...connection, first: false });
  res.json({ ok: true });
});
planRouter.post('/disconnect', async (_req, res) => {
  pending = null;
  if (refreshing) await refreshing.catch(() => {});
  const { host, salt, client_id, sub, refresh_token } = connection;
  save({ host, salt, client_id, sub });
  problem = '';
  if (refresh_token) {
    const revoked = await form('revoke', {
      client_id,
      token: refresh_token,
      token_type_hint: 'refresh_token',
    }).catch(() => null);
    if (!revoked?.ok) problem = 'Disconnected locally. Check Manage usage to revoke remaining access.';
  }
  res.json({ ok: true });
});

export async function planChat([system, ...messages], signal) {
  if (!connection.model) fail(409, 'Refresh ChatGPT models in Settings.');
  const input = messages.map(({ role, content }) => ({
    role,
    content:
      typeof content === 'string'
        ? content
        : content.map((part) =>
            part.type === 'text'
              ? { type: 'input_text', text: part.text }
              : { type: 'input_image', image_url: part.image_url.url },
          ),
  }));
  const response = await call('/responses', {
    method: 'POST',
    signal: AbortSignal.any([signal, AbortSignal.timeout(120000)]),
    body: JSON.stringify({
      model: connection.model,
      instructions: system.content,
      input,
      store: false,
      stream: true,
    }),
  });
  const stream = response.body
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(new EventSourceParserStream());
  let text = '';
  for await (const { data } of stream) {
    if (data === '[DONE]') break;
    const event = JSON.parse(data);
    if (event.type === 'response.output_text.delta') text += event.delta;
    if (text.length > 40000) fail(409, 'Ask for a shorter response.');
    if (event.type === 'response.completed' && text.trim()) return text;
    if (['error', 'response.failed', 'response.incomplete'].includes(event.type)) break;
  }
  fail(409, 'ChatGPT did not finish. Try again.');
}
