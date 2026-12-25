import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { owner, cleanup, request } from './setup.js';
const login = await request('/api/auth/login', owner, 'POST');
const cookie = login.headers.get('set-cookie').split(';')[0];
const send = (path, body, method = 'POST') => request('/api/oru/' + path, body, method, cookie);
let messages = [];
const provider = createServer(async (req, res) => {
  let text = '';
  for await (const chunk of req) text += chunk;
  messages = JSON.parse(text).messages;
  res.end(JSON.stringify({ choices: [{ message: { content: 'test response' } }] }));
});
after(async () => {
  provider.close();
  await cleanup();
});
test('setup state, chat context, private attachments and deletion', async () => {
  const t = await (await send('items/thread', { title: 'Test session' }, 'PUT')).json();
  const path = 'chat/' + t.id;
  assert.equal((await send(path, { question: 'Hello' })).status, 503);
  const form = new FormData();
  form.append('file', new Blob(['Private contents']), 'note.txt');
  const doc = await (await send('files', form)).json();
  assert.ok(doc.id);
  assert.equal((await request('/api/oru/files/' + doc.id)).status, 401);
  assert.equal(
    (await send('files/' + doc.id, undefined, 'GET')).headers.get('content-type'),
    'application/octet-stream',
  );
  await new Promise((resolve) => provider.listen(0, '127.0.0.1', resolve));
  Object.assign(process.env, {
    ORU_URL: 'http://127.0.0.1:' + provider.address().port,
    ORU_MODEL: 'fixture',
    ORU_API_KEY: owner.password,
  });
  assert.equal((await send(path, { question: 'পড়ো', file: doc.id })).status, 200);
  assert.match(messages.at(-1).content, /Private contents/);
  assert.equal((await send(path, { question: 'Explain' })).status, 200);
  assert.equal(messages[2].content, 'test response');
  assert.doesNotMatch(JSON.stringify(messages), /Private contents/);
  assert.equal((await send('files/' + doc.id, undefined, 'DELETE')).status, 200);
  assert.equal((await send('files/' + doc.id, undefined, 'GET')).status, 404);
  assert.equal((await send('items/thread/' + t.id, undefined, 'DELETE')).status, 200);
  assert.equal((await send(path, undefined, 'GET')).status, 404);
});

test('reject disguised binaries and extract a PDF text layer', async () => {
  const upload = (text, name) => {
    const form = new FormData();
    form.append('file', new Blob([text]), name);
    return send('files', form);
  };
  for (const name of ['a.pdf', 'a.png', 'a.exe', 'a.csv'])
    assert.equal((await upload('not a document\x00', name)).status, 400);
  const stream = 'BT /F1 12 Tf 12 50 Td (ORU Sample) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ];
  let pdf = '%PDF-1.4\n',
    table = 'xref\n0 6\n0000000000 65535 f \n';
  objects.forEach((obj, i) => {
    table += String(pdf.length).padStart(10, '0') + ' 00000 n \n';
    pdf += i + 1 + ' 0 obj\n' + obj + '\nendobj\n';
  });
  pdf += table + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + pdf.length + '\n%%EOF';
  const result = await upload(pdf, 'document.pdf');
  assert.equal(result.status, 201);
  const { id } = await result.json();
  const preview = await (await send('files/' + id + '?preview=text', undefined, 'GET')).json();
  assert.match(preview.text, /ORU Sample/);
  assert.deepEqual((await (await send('search', { query: 'oru sample' })).json()).ids, [id]);
});
