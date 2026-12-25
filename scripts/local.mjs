import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { chromium } from 'playwright';

// Dedicated single-user installation. Keep the same owner and files between launches.
const home = join(process.env.LOCALAPPDATA || homedir(), 'ORU Workspace');
mkdirSync(home, { recursive: true, mode: 0o700 });
const file = join(home, 'owner.json');
try {
  writeFileSync(
    file,
    JSON.stringify({ email: 'owner@oru.local', password: randomBytes(32).toString('base64url') }),
    { flag: 'wx', mode: 0o600 },
  );
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}
const { email, password } = JSON.parse(readFileSync(file, 'utf8'));
Object.assign(process.env, {
  ADMIN_EMAIL: email,
  ADMIN_PASSWORD: password,
  HOST: '127.0.0.1',
  PORT: '4001',
  NODE_ENV: 'development', DATABASE_URL:'',
  DATA_DIR: home,
  UPLOAD_DIR: join(home, 'uploads'),
  ORU_API_KEY: '',
  ORU_REALTIME_KEY: '',
  SMTP_HOST: '',
});
const { server } = await import('../server/index.js');
if (!server.listening) await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
console.log('Local workspace', base + '/admin#settings');
try {
  const browser = await chromium.launch({
    headless: false,
    channel: 'chrome',
    args: ['--start-maximized'],
  });
  const ctx = await browser.newContext({ viewport: null });
  const signed = await ctx.request.post(base + '/api/auth/login', {
    data: { email, password },
    headers: { 'X-ORU': '1' },
    maxRedirects: 0,
  });
  if (!signed.ok()) throw new Error('Local sign in failed');
  const page = await ctx.newPage();
  await page.goto(base + '/admin#settings');
  await page
    .getByRole('button', { name: /Continue with ChatGPT|Reconnect ChatGPT/ })
    .waitFor({ timeout: 15000 });
  console.log('Settings ready.');
} catch {
  console.log('Open the local workspace in your browser. The local owner login is stored in', file);
}
