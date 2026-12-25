import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import { url, request, cleanup, owner } from './setup.js';

test('owner connects over loopback, sends a Marketing request and disconnects', async (t) => {
  t.after(cleanup);
  const login = await request('/api/auth/login', owner, 'POST');
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const post = (path, body = {}, method = 'POST') => request('/api/oru/' + path, body, method, cookie);
  const connect = () => post('chatgpt/connect');
  assert.equal((await request('/api/oru/chatgpt/connect', {}, 'POST')).status, 401);
  assert.equal(
    (await request('/api/oru/chatgpt/connect', {}, 'POST', cookie, { 'X-Forwarded-For': '127.0.0.1' }))
      .status,
    403,
  );
  let params;
  const start = async () => {
    const result = await connect();
    assert.equal(result.status, 200);
    params = new URL((await result.json()).url).searchParams;
    assert.equal(params.get('redirect_uri'), url + '/auth/callback');
    assert.equal(params.get('code_challenge_method'), 'S256');
    return params.get('state');
  };
  const callback = (state) =>
    fetch(url + '/auth/callback?code=temporary&client_id=issued&state=' + state, { redirect: 'manual' });
  const state = await start();
  assert.equal(params.get('client_id'), 'dynamic_agent_client');
  const host = params.get('ext_agent_host_id');
  assert.equal((await callback('invalid')).status, 400);
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = await exportJWK(publicKey);
  const native = globalThis.fetch;
  let wrong = true,
    incomplete = false,
    sent,
    revoked = false,
    refreshes = 0;
  t.after(() => {
    globalThis.fetch = native;
  });
  globalThis.fetch = async (input, options) => {
    const uri = String(input);
    if (uri.startsWith(url)) return native(input, options);
    if (uri.endsWith('/jwks.json')) return Response.json({ keys: [{ ...jwk, kid: 'one' }] });
    if (uri.endsWith('/oauth/token')) {
      if (options.body.get('grant_type') === 'refresh_token') {
        refreshes++;
        return Response.json({ access_token: 'new-secret', refresh_token: 'rotated', expires_in: 3600 });
      }
      const id_token = await new SignJWT({
        nonce: wrong ? 'bad' : params.get('nonce'),
        email: 'owner@example.org',
      })
        .setSubject('123')
        .setProtectedHeader({ alg: 'RS256', kid: 'one' })
        .setIssuer('https://auth.openai.com')
        .setAudience('issued')
        .setExpirationTime('1h')
        .sign(privateKey);
      return Response.json({
        access_token: 'secret',
        refresh_token: 'renew',
        expires_in: 10,
        id_token,
        scope: params.get('scope'),
      });
    }
    if (uri.endsWith('/oauth/revoke')) {
      revoked = options.body.get('token') === 'rotated';
      return new Response('');
    }
    assert.equal(options.headers.Authorization, 'Bearer new-secret');
    if (uri.endsWith('/models'))
      return Response.json({ models: [{ slug: 'demo', display_name: 'Demo', visibility: 'list' }] });
    assert.equal(uri, 'https://api.openai.com/v1/responses');
    sent = JSON.parse(options.body);
    return new Response(
      'data: {"type":"response.output_text.delta","delta":"Here is a campaign."}\n\n' +
        (incomplete ? '' : 'data: {"type":"response.completed"}\n\n'),
    );
  };
  const status = async () => (await request('/api/oru', undefined, 'GET', cookie)).json();
  await callback(state);
  assert.equal((await status()).ai.chat, false);
  wrong = false;
  const good = await start();
  assert.equal(params.get('ext_agent_host_id'), host);
  assert.equal((await callback(good)).status, 302);
  assert.equal((await callback(good)).status, 400);
  const data = await status();
  assert.equal(data.ai.plan.model, 'demo');
  const { planStatus } = await import('../server/oru/plan.js?restart');
  assert.equal(planStatus().model, 'demo');
  const { db } = await import('../server/db.js');
  assert.ok(
    !Buffer.from(db.prepare('SELECT payload FROM chatgpt_plan').get().payload).includes('new-secret'),
  );
  process.env.NODE_ENV = 'production';
  const production = await import('../server/oru/plan.js?production');
  assert.equal(production.planStatus(), null);
  process.env.NODE_ENV = 'test';
  assert.doesNotMatch(JSON.stringify(data.ai), /secret|renew|rotated/);
  const thread = await (
    await post('items/thread', { title: 'Test', studio: 'marketing' }, 'PUT')
  ).json();
  const ask = () => post('chat/' + thread.id, { question: 'Campaign' });
  assert.equal((await ask()).status, 200);
  assert.equal(sent.store, false);
  assert.equal(sent.stream, true);
  assert.match(sent.instructions, /marketing/);
  assert.equal(refreshes, 1);
  incomplete = true;
  assert.ok(!(await ask()).ok);
  const turns = await (await request('/api/oru/chat/' + thread.id, undefined, 'GET', cookie)).json();
  assert.equal(turns.length, 1);
  assert.equal((await post('chatgpt/disconnect')).status, 200);
  assert.ok(revoked);
  assert.equal((await status()).ai.chat, false);
  await start();
  assert.equal(params.get('client_id'), 'issued');
  assert.equal(params.has('agent_name_hint'), false);
  const finalState = params.get('state');
  await request('/api/auth/logout', {}, 'POST', cookie);
  assert.equal((await callback(finalState)).status, 400);
});
