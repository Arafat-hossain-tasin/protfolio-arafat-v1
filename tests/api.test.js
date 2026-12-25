import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { owner, cleanup, request } from './setup.js';
after(cleanup);
let cookie = '';
const call = (p, body, method) => request('/api/oru' + p, body, method, cookie);
test('private routes, CSRF, session issuance', async () => {
  for (const p of ['/api/oru', '/api/admin/data', '/admin/portfolio'])
    assert.equal((await request(p)).status, 401);
  assert.equal((await request('/api/auth/login', owner, 'POST', '', { 'X-ORU': '' })).status, 403);
  assert.equal(
    (await request('/api/auth/login', { ...owner, password: 'wrong password' }, 'POST')).status,
    401,
  );
  const login = await request('/api/auth/login', owner, 'POST');
  assert.equal(login.status, 200);
  const header = login.headers.get('set-cookie');
  assert.match(header, /HttpOnly.*SameSite=Strict/i);
  cookie = header.split(';')[0];
});
test('shared planner, private projects, revisions and public isolation', async () => {
  assert.equal((await call('/items/note', { title: ' ' }, 'PUT')).status, 400);
  const { id } = await (await call('/items/project', { title: 'Private example' }, 'PUT')).json();
  assert.ok(id);
  const task = await (
    await call('/items/task', { title: 'My task', projectId: id, status: 'Done' }, 'PUT')
  ).json();
  assert.ok(task.id);
  const state = await (await request('/api/admin/data', undefined, 'GET', cookie)).json();
  assert.ok(state.todoTasks[0].completedAt);
  assert.equal((await call('/items/project/' + id, undefined, 'DELETE')).status, 409);
  assert.equal(
    (await call('/items/note', { title: 'Private example', pinned: true }, 'PUT')).status,
    200,
  );
  assert.equal((await call('')).status, 200);
  assert.doesNotMatch(await (await request('/api/site')).text(), /Private example|My task/);
  assert.equal((await call('/items/task/' + task.id, undefined, 'DELETE')).status, 200);
  assert.equal((await request('/api/admin/data', { data: state }, 'PUT', cookie)).status, 409);
});
test('private uploads, setup state and safe failures', async () => {
  const form = new FormData();
  form.append('id', 'private-file');
  form.append('file', new Blob(['test'], { type: 'text/plain' }), 'note.txt');
  assert.equal((await request('/api/admin/uploads', form, 'POST', cookie)).status, 201);
  assert.equal((await request('/api/uploads/private-file')).status, 401);
  assert.equal((await request('/api/uploads/private-file', undefined, 'GET', cookie)).status, 200);
  assert.equal((await call('/chat/voice', { sdp: 'v=0', language: 'Automatic' }, 'POST')).status, 503);
  assert.equal(
    (await call('/items/note', { title: 'Bad link', url: 'javascript:alert(1)' }, 'PUT')).status,
    400,
  );
  assert.equal(
    (await call('/items/task', { title: 'Invalid date', dueDate: '2026-02-30' }, 'PUT')).status,
    400,
  );
  const state = await (await call('')).text();
  assert.ok(!state.includes(owner.password));
  assert.match(state, /"configured":false/);
});
test('logout invalidates copied cookie', async () => {
  assert.equal((await request('/api/auth/logout', {}, 'POST', cookie)).status, 200);
  assert.equal((await call('')).status, 401);
});
