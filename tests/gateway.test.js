import { test } from 'node:test';
import assert from 'node:assert/strict';
import { owner, request, cleanup } from './setup.js';

test('online chat requires the owner, keeps credentials private, and only saves completed turns', async (t) => {
  t.after(cleanup);
  const native = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = native;
    delete process.env.ORU_VERCEL_GATEWAY;
  });
  const login = await request('/api/auth/login', owner, 'POST');
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const send = (path, body, method = body ? 'POST' : 'GET') =>
    request('/api/oru/' + path, body, method, cookie);
  process.env.ORU_VERCEL_GATEWAY = 'true';
  const status = await (await request('/api/oru', undefined, 'GET', cookie)).json();
  assert.equal(status.ai.chat, true);
  assert.equal(status.ai.provider, 'Vercel AI Gateway');
  const { id } = await (
    await send('items/thread', { title: 'Online', studio: 'marketing' }, 'PUT')
  ).json();
  assert.equal((await request('/api/oru/chat/' + id, { question: 'private' }, 'POST')).status, 401);
  assert.equal((await request('/api/gateway/claim', { ticket: 'invalid' }, 'POST')).status, 403);
  const { infer } = await import('../server/gateway-function.js');
  let paid = false,
    stopped = false,
    received;
  globalThis.fetch = async (input, options) => {
    const uri = String(input);
    if (uri.startsWith('http://127.0.0.1:')) return native(input, options);
    if (uri === 'https://protfolio-arafat.vercel.app/api/oru-inference') {
      const { ticket } = JSON.parse(options.body);
      assert.doesNotMatch(options.body, /campaign/);
      const result = await infer(ticket, async () => 'fixture-only');
      assert.equal((await request('/api/gateway/claim', { ticket }, 'POST')).status, 403);
      return result;
    }
    if (uri === 'https://arafat-portfolio-api.onrender.com/api/gateway/claim') {
      return request('/api/gateway/claim', JSON.parse(options.body), 'POST');
    }
    if (uri === 'https://ai-gateway.vercel.sh/v1/models') {
      return Response.json({
        data: [
          {
            id: 'nvidia/nemotron-3.5-lightning-free',
            pricing: { input: paid ? '0.002' : '0', output: '0' },
          },
        ],
      });
    }
    assert.equal(uri, 'https://ai-gateway.vercel.sh/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer fixture-only');
    received = JSON.parse(options.body);
    if (stopped) return new Response('private error', { status: 402 });
    return Response.json({
      choices: [{ message: { content: 'A marketing draft.' }, finish_reason: 'stop' }],
    });
  };
  assert.equal(
    (
      await infer('bad', () => {
        throw Error('no access');
      })
    ).status,
    403,
  );
  const ask = () => send('chat/' + id, { question: 'campaign' });
  const answer = await ask();
  assert.equal(answer.status, 200);
  assert.equal((await answer.json()).reply, 'A marketing draft.');
  assert.equal(received.model, 'nvidia/nemotron-3.5-lightning-free');
  assert.equal(status.ai.vision, false);
  assert.match(received.messages[0].content, /marketing/);
  assert.equal(received.messages.at(-1).content, 'campaign');
  paid = true;
  received = null;
  assert.equal((await ask()).status, 402);
  assert.equal(received, null);
  paid = false;
  stopped = true;
  const error = await ask();
  assert.equal(error.status, 402);
  assert.doesNotMatch(await error.text(), /private error/);
  assert.equal((await (await send('chat/' + id)).json()).length, 1);
});
