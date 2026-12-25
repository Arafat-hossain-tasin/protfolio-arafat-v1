import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { seed } from '../server/seed.js';
import { exportSite, importSite } from '../scripts/transfer.js';

test('backup includes private files, profile, covers and inbox and refuses to overwrite a changed target', async (t) => {
  const base = mkdtempSync(join(tmpdir(), 'transfer-'));
  const engine = new PGlite();
  t.after(async () => {
    await engine.close();
    rmSync(base, { recursive: true, force: true });
  });
  const snapshot = {
    profile: { imageUrl: '/api/uploads/p', cvUrl: '/api/uploads/cv' },
    resources: [{ id: 'private', kind: 'file' }],
    content: [{ image: '/api/uploads/cover' }],
    todoTasks: [],
  };
  const folder = join(base, 'copy');
  await exportSite(folder, async (path) => {
    if (path === 'admin/data') return Response.json(snapshot);
    if (path === 'admin/messages')
      return Response.json([
        { id: '1', kind: 'hire', read: true, createdAt: 'today', name: 'N', email: 'e', body: 'test' },
      ]);
    return new Response(path, { headers: { 'content-type': 'image/png' } });
  });
  await engine.exec(
    'CREATE TABLE site_state(id int,body text); CREATE TABLE uploads(id text,original_name text,mime_type text,size int,disk_name text,bytes bytea); CREATE TABLE messages(id text,kind text,name text,email text,body text,read int,created_at text)',
  );
  await engine.query('INSERT INTO site_state VALUES(1,$1)', [JSON.stringify(seed)]);
  const transaction = (fn) => engine.transaction((tx) => fn(tx));
  await importSite(folder, transaction);
  assert.equal((await engine.query('select * from uploads')).rows.length, 4);
  assert.equal((await engine.query('select * from messages')).rows[0].read, 1);
  await assert.rejects(importSite(folder, transaction), /empty database/);
});
