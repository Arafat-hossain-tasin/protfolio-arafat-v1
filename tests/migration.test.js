import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

test('production migration preserves planner and restricts old accounts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'oru-upgrade-'));
  const email = 'current@example.test',
    password = randomUUID();
  Object.assign(process.env, {
    NODE_ENV: 'production', DATABASE_URL:'',RENDER:'',RENDER_SERVICE_ID:'',
    PORT: '0',
    HOST: '127.0.0.1',
    ADMIN_EMAIL: email,
    ADMIN_PASSWORD: password,
    DATA_DIR: dir,
    UPLOAD_DIR: dir,
  });
  const legacy = new DatabaseSync(join(dir, 'portfolio.sqlite'));
  legacy.exec(`CREATE TABLE site_state(id INTEGER PRIMARY KEY,body TEXT NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE admins(id INTEGER PRIMARY KEY,email TEXT UNIQUE,password_hash TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
 PRAGMA user_version=1;`);
  legacy
    .prepare('INSERT INTO site_state(id,body) VALUES(1,?)')
    .run(
      JSON.stringify({
        profile: { name: 'Owner' },
        todoTasks: [{ id: 'legacy', title: 'Legacy task', done: false }],
        resources: [],
        content: [],
        revision: 9,
      }),
    );
  legacy
    .prepare('INSERT INTO admins(email,password_hash) VALUES(?,?)')
    .run('former@example.test', bcrypt.hashSync(password, 4));
  legacy.close();
  const { server } = await import('../server/index.js');
  const { db } = await import('../server/db.js');
  if (!server.listening) await new Promise((resolve) => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const login = (address) =>
    fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-ORU': '1' },
      body: JSON.stringify({ email: address, password }),
    });
  try {
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 3);
    assert.equal((await login('former@example.test')).status, 401);
    const response = await login(email);
    assert.equal(response.status, 200);
    const header = response.headers.get('set-cookie');
    assert.match(header, /^__Host-oru=.*HttpOnly.*Secure.*SameSite=Strict/);
    const headers = { Cookie: header.split(';')[0] };
    const data = await (await fetch(base + '/api/oru', { headers })).json();
    assert.equal(data.tasks[0].title, 'Legacy task');
    assert.equal((await (await fetch(base + '/api/admin/data', { headers })).json()).revision, 9);
    assert.doesNotMatch(await (await fetch(base + '/api/site')).text(), /Legacy task/);
    db.exec('UPDATE sessions SET expires=0');
    assert.equal((await fetch(base + '/api/oru', { headers })).status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});
