import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';

test('Render cannot start with temporary storage', async () => {
  process.env.RENDER = 'true';
  delete process.env.DATABASE_URL;
  await assert.rejects(import('../server/db.js?guard'), /DATABASE_URL/);
});

const remote = !process.env.TEST_SQLITE;
test(remote ? 'PostgreSQL survives disk replacement' : 'SQLite survives restart', async (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'portfolio-'));
  const engine = remote && new PGlite();
  const original = pg.Pool;
  if (remote)
    pg.Pool = class {
      on() {}
      async connect() {
        return this;
      }
      release() {}
      constructor(options) {
        assert.equal(options.ssl.rejectUnauthorized, true);
      }
      async query(sql, args) {
        const r = await engine.query(sql, args);
        return { ...r, rowCount: r.affectedRows };
      }
      end() {}
    };
  Object.assign(process.env, {
    PORT: '0',
    ADMIN_EMAIL: 'me@example.org',
    ADMIN_PASSWORD: 'test-owner-123',
    JWT_SECRET: 'test-only',
    RENDER: String(remote),
    DATABASE_URL: remote ? 'postgres://test:test@localhost/test?sslmode=require' : '',
    DATA_DIR: root,
    UPLOAD_DIR: root,
    SMTP_HOST: '',
  });
  const { server } = await import('../server/index.js?' + remote);
  await once(server, 'listening');
  const { db } = await import('../server/db.js');
  t.after(async () => {
    server.close();
    await db.close();
    pg.Pool = original;
    if (engine) await engine.close();
    rmSync(root, { recursive: true, force: true });
  });
  const call = (url, body, method = body ? 'POST' : 'GET', auth = true) =>
    fetch('http://127.0.0.1:' + server.address().port + '/api/' + url, {
      method,
      headers: {
        'X-ORU': '1',
        ...(auth ? { Cookie: token } : {}),
        ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body instanceof FormData ? body : JSON.stringify(body),
    });
  const token = (
    await call(
      'auth/login',
      { email: 'me@example.org', password: process.env.ADMIN_PASSWORD },
      'POST',
      false,
    )
  ).headers
    .get('set-cookie')
    ?.split(';')[0];
  assert.ok(token);
  assert.equal((await call('oru')).status, 200);
  const note = await call('oru/items/note', { title: 'Neon test note' }, 'PUT');
  assert.equal(note.status, 200);
  const doc = new FormData();
  doc.set('file', new Blob(['Find me after restart']), 'private.txt');
  assert.equal((await call('oru/files', doc)).status, 201);
  assert.equal((await (await call('oru/search', { query: 'after restart' })).json()).ids.length, 1);
  const form = new FormData();
  form.append('id', 'photo');
  form.append('file', new Blob([new Uint8Array([0, 255, 33])], { type: 'image/png' }), 'test.png');
  assert.equal((await call('admin/uploads', form)).status, 201);
  assert.equal((await call('uploads/photo', undefined, 'GET', false)).status, 401);
  const data = await (await call('admin/data')).json();
  data.profile.imageUrl = '/api/uploads/photo';
  data.todoTasks ||= [];
  assert.equal((await call('admin/data', { data }, 'PUT')).status, 200);
  const stale = { ...data, profile: { ...data.profile, imageUrl: '' } };
  assert.equal((await call('admin/data', { data: stale }, 'PUT')).status, 409);
  assert.equal(
    (
      await call('contact', {
        type: 'hire',
        name: 'Owner',
        email: 'owner@example.org',
        details: { message: 'Hello' },
      })
    ).status,
    201,
  );
  if (remote) rmSync(root, { recursive: true, force: true });
  const { getSiteState, findUpload, db: second } = await import('../server/db.js?restart=' + remote);
  assert.equal((await getSiteState()).profile.imageUrl, '/api/uploads/photo');
  assert.equal((await findUpload('photo')).size, 3);
  if (remote) assert.deepEqual([...(await second.file('photo'))], [0, 255, 33]);
  assert.equal(
    (await second.prepare('SELECT CAST(COUNT(*) AS INTEGER) AS n FROM documents').get()).n,
    1,
  );
  await second.close();
  assert.deepEqual(
    [...new Uint8Array(await (await call('uploads/photo', undefined, 'GET', false)).arrayBuffer())],
    [0, 255, 33],
  );
  const [message] = await (await call('admin/messages')).json();
  assert.ok(message.createdAt);
  assert.equal((await call('admin/messages/' + message.id, { read: true }, 'PATCH')).status, 200);
  assert.equal((await call('admin/uploads/photo', undefined, 'DELETE')).status, 409);
  const latest = await (await call('admin/data')).json();
  latest.profile.imageUrl = '';
  assert.equal((await call('admin/data', { data: latest }, 'PUT')).status, 200);
  assert.equal((await call('uploads/photo')).status, 404);
});
