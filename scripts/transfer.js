import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { seed } from '../server/seed.js';

const checksum = (bytes) => createHash('sha256').update(bytes).digest('hex');
const valid = (id) => typeof id === 'string' && /^[\w-]{1,80}$/.test(id);
const json = async (response) => {
  if (!response.ok) throw new Error('Source request failed with status ' + response.status);
  return response.json();
};

export async function exportSite(folder, get) {
  const site = await json(await get('admin/data'));
  const messages = await json(await get('admin/messages'));
  const ids = new Set();
  for (const url of [site.profile.imageUrl, site.profile.cvUrl, ...site.content.map((item) => item.image)]) {
    const id = url?.match(/^\/api\/uploads\/([\w-]+)$/)?.[1];
    if (id) ids.add(id);
  }
  for (const file of site.resources) if (file.kind === 'file') ids.add(file.id);
  await mkdir(folder, { mode: 0o700 });
  const files = [];
  for (const id of ids) {
    if (!valid(id)) throw new Error('Invalid upload reference');
    const response = await get('uploads/' + id);
    if (!response.ok) throw new Error('Cannot read upload ' + id + '. Check the original before deployment.');
    const bytes = Buffer.from(await response.arrayBuffer());
    const type = response.headers.get('content-type')?.split(';')[0] || 'application/octet-stream';
    const name =
      response.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ||
      site.resources.find((item) => item.id === id)?.name ||
      id;
    await writeFile(join(folder, files.length + '.bin'), bytes, { mode: 0o600, flag: 'wx' });
    files.push({ id, type, name, sha256: checksum(bytes) });
  }
  if (
    JSON.stringify(site) !== JSON.stringify(await json(await get('admin/data'))) ||
    JSON.stringify(messages) !== JSON.stringify(await json(await get('admin/messages')))
  )
    throw new Error('Source changed during export. Repeat with a new folder.');
  await writeFile(join(folder, 'manifest.json'), JSON.stringify({ site, messages, files }), {
    mode: 0o600,
    flag: 'wx',
  });
  return { files: files.length, messages: messages.length };
}

export async function importSite(folder, transaction) {
  const { site, messages, files } = JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8'));
  await transaction(async (client) => {
    await client.query('LOCK TABLE site_state,uploads,messages IN EXCLUSIVE MODE');
    const result = await client.query(
      'SELECT body, EXISTS(SELECT 1 FROM uploads) OR EXISTS(SELECT 1 FROM messages) AS used FROM site_state WHERE id=1',
    );
    if (result.rows[0]?.body !== JSON.stringify(seed) || result.rows[0].used)
      throw new Error('Import requires an empty database.');
    for (const [index, file] of files.entries()) {
      const bytes = await readFile(join(folder, index + '.bin'));
      if (!valid(file.id) || checksum(bytes) !== file.sha256) throw new Error('Invalid file backup');
      await client.query(
        'INSERT INTO uploads(id,original_name,mime_type,size,disk_name,bytes) VALUES($1,$2,$3,$4,$5,$6)',
        [file.id, file.name, file.type, bytes.length, randomUUID(), bytes],
      );
    }
    for (const m of messages) {
      await client.query(
        'INSERT INTO messages(id,kind,name,email,body,read,created_at) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [m.id, m.kind, m.name, m.email, m.body, Number(m.read), m.createdAt],
      );
    }
    await client.query('UPDATE site_state SET body=$1 WHERE id=1', [JSON.stringify(site)]);
  });
  return { files: files.length, messages: messages.length };
}
