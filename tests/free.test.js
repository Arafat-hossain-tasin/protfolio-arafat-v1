import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
process.env.ORU_CONNECTION_SECRET = randomBytes(32).toString('hex');
const { owner, cleanup, url, request } = await import('./setup.js');

test('owner authorizes OpenRouter once, only free requests can run and disconnect clears access', async (t) => {
  t.after(cleanup);
  const cookie = (await request('/api/auth/login', owner, 'POST')).headers
    .get('set-cookie')
    .split(';')[0];
  const post = (path, body = {}, method = 'POST') => request('/api/oru/' + path, body, method, cookie);
  const status = async () => (await (await request('/api/oru', undefined, 'GET', cookie)).json()).ai;
  assert.equal((await request('/api/oru/free/start', {}, 'POST')).status, 401);
  const start = await post('free/start');
  assert.equal(start.status, 200);
  const params = new URL((await start.json()).url).searchParams;
  assert.equal(params.get('code_challenge_method'), 'S256');
  const native = globalThis.fetch;
  t.after(() => (globalThis.fetch = native));
  let calls = 0,
    paid = false;
  globalThis.fetch = async (u, opt) => {
    const uri = String(u);
    if (uri.startsWith(url)) return native(u, opt);
    if (uri.endsWith('/auth/keys')) {
      const body = JSON.parse(opt.body);
      assert.equal(
        createHash('sha256').update(body.code_verifier).digest('base64url'),
        params.get('code_challenge'),
      );
      return Response.json({ key: 'private-fixture' });
    }
    if (uri.endsWith('/models'))
      return Response.json({
        data: [
          {
            id: 'nvidia/nemotron-3.5-lightning:free',
            pricing: { prompt: paid ? '1' : '0', completion: '0' },
          },
        ],
      });
    calls++;
    assert.equal(uri, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(opt.headers.Authorization, 'Bearer private-fixture');
    const body = JSON.parse(opt.body);
    assert.match(body.model, /:free$/);
    assert.equal(body.provider.max_price.prompt, 0);
    assert.equal(body.provider.max_price.completion, 0);
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: 'Free answer' } }] });
  };
  const data = { state: params.get('state'), code: 'temporary' };
  assert.equal((await post('free/finish', { ...data, state: 'wrong' })).status, 400);
  assert.equal((await post('free/finish', data)).status, 200);
  assert.equal((await post('free/finish', data)).status, 400);
  const ai = await status();
  assert.equal(ai.chat, true);
  assert.doesNotMatch(JSON.stringify(ai), /private-fixture/);
  const { db } = await import('../server/db.js');
  assert.doesNotMatch(JSON.stringify(await db.all('SELECT * FROM oru_connections')), /private-fixture/);
  const id = (await (await post('items/thread', { studio: 'marketing', title: 'Test' }, 'PUT')).json())
    .id;
  const ask = () => post('chat/' + id, { question: 'Test' });
  assert.equal((await ask()).status, 200);
  paid = true;
  assert.equal((await ask()).status, 409);
  assert.equal(calls, 1);
  assert.equal((await post('free/disconnect')).status, 200);
  const online = await status();
  assert.equal(online.chat, true);
  assert.equal(online.free.provider, 'GrexLabs');
  assert.equal(online.free.connected, false);
  let keylessCalls = 0;
  globalThis.fetch = async (u, opt) => {
    const uri = String(u);
    if (uri.startsWith(url)) return native(u, opt);
    assert.equal(opt?.headers?.Authorization, undefined);
    assert.equal(opt?.redirect, 'error');
    if (uri === 'https://www.grexlabs.in/api/v1/models') {
      return Response.json({
        data: [
          { id: 'google/gemma-4-31b-it:free', pricing: { prompt: paid ? '1' : '0', completion: '0' } },
        ],
      });
    }
    assert.equal(uri, 'https://www.grexlabs.in/api/v1/chat/completions');
    const body = JSON.parse(opt.body);
    assert.equal(body.model, 'google/gemma-4-31b-it:free');
    assert.match(body.messages[0].content, /marketing/);
    assert.doesNotMatch(JSON.stringify(opt), /private-fixture/);
    keylessCalls++;
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: 'বাংলা উত্তর' } }] });
  };
  assert.equal((await ask()).status, 409);
  assert.equal(keylessCalls, 0);
  paid = false;
  assert.equal((await (await ask()).json()).reply, 'বাংলা উত্তর');
  assert.equal(keylessCalls, 1);
  assert.equal((await request('/api/oru/chat/' + id, { question: 'Test' }, 'POST')).status, 401);
  assert.equal(keylessCalls, 1);
  assert.equal((await db.all('SELECT * FROM oru_connections')).length, 0);
});
