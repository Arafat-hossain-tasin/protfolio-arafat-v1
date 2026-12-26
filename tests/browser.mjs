import { chromium } from 'playwright';
import { owner, url, cleanup } from './setup.js';
import assert from 'node:assert/strict';
const b = await chromium.launch({
  args: [
    '--allow-loopback-in-peer-connection',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
  ],
});
try {
  const p = await b.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(4500);
  const click = (name) => p.getByRole('button', { name, exact: true }).first().click();
  const fill = (name, value) => p.locator('[name="' + name + '"]').fill(value);
  await p.goto(url + '/admin#overview');
  await p.locator('.gate .world canvas').waitFor();
  await p.locator('.entry .wash').waitFor();
  await fill('email', owner.email);
  await fill('password', owner.password);
  await click('Sign in');
  await p.locator('.hero .world canvas').waitFor();
  const localGlobe = p.locator('.hero .atlas');
  if (await localGlobe.count()) {
    const tag = localGlobe.getByText('Dhaka');
    const before = await tag.boundingBox();
    const globe = await localGlobe.boundingBox();
    const x = globe.x + globe.width * 0.5,
      y = globe.y + globe.height * 0.35;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 50, y, { steps: 6 });
    await p.mouse.up();
    assert.ok((await tag.boundingBox()).x > before.x + 10);
    await p.mouse.dblclick(x, y);
    await p.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(
      await p
        .locator('.hero .flowing')
        .first()
        .evaluate((e) => getComputedStyle(e).animationName),
      'none',
    );
    await p.emulateMedia({ reducedMotion: 'no-preference' });
  }
  await click('Voice mode');
  await p.getByText('Start voice conversation').waitFor();
  assert.ok(await p.getByText('Start voice conversation').isDisabled());
  await click('Back to chat');
  await p.getByText('Chat setup required').waitFor();
  const fromChat = p.url();
  await p.getByRole('link', { name: 'Connect ChatGPT in Settings' }).click();
  await p.getByRole('button', { name: 'Continue with ChatGPT' }).waitFor();
  await p.route('https://auth.openai.com/api/accounts/authorize?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const back = new URL(params.get('redirect_uri'));
    assert.equal(back.origin, url);
    back.searchParams.set('state', params.get('state'));
    back.searchParams.set('error', 'access_denied');
    return route.fulfill({ status: 302, headers: { location: back.href } });
  });
  await click('Continue with ChatGPT');
  await p.getByText('ChatGPT plan access was declined.').waitFor();
  await p.goto(fromChat);
  await click('Coding Studio');
  await click('Debug an error');
  assert.match(await p.locator('.composer textarea').inputValue(), /Analyze/);
  await click('Research Lab');
  await click('New source');
  await fill('title', 'Primary source');
  await fill('url', 'https://example.org');
  await click('Save note');
  await p.getByText('Primary source', { exact: true }).last().waitFor();
  await click('Marketing Studio');
  await click('New campaign');
  await fill('title', 'Launch plan');
  await fill('channel', 'Web');
  await fill('visits', '200');
  await fill('conversions', '12');
  await click('Save campaign');
  await click('Growth Engine');
  await p.getByText(/6.00%/).waitFor();
  await click('Automation Center');
  await click('New workflow');
  await fill('title', 'Checkpoint');
  await fill('detail', 'Saved notification');
  await click('Save workflow');
  await click('Run');
  await click('Approve');
  await p
    .getByText(/Completed/)
    .first()
    .waitFor();
  await click('Overview');
  await click('New project');
  await fill('title', 'Launch');
  await click('Save project');
  await click('Add task');
  await fill('title', 'First step');
  await p.locator('[name=projectId]').selectOption({ label: 'Launch' });
  await click('Save task');
  await click('Write note');
  await fill('title', 'বাংলা');
  await click('Save note');
  await p.getByRole('checkbox', { name: 'Complete First step' }).click();
  await p.getByText('Your task list is clear.').waitFor();
  await click('Upload file');
  await p
    .locator('input[type=file]')
    .setInputFiles({ name: 'test.py', mimeType: 'text/plain', buffer: Buffer.from('print("sample")') });
  await p.locator('dialog').getByText('Upload file', { exact: true }).last().click();
  await p.getByText('test.py', { exact: true }).click();
  await p.getByText(/print\("sample"\)/).waitFor();
  await click('Ask ORU');
  await p.getByText('Chat setup required').waitFor();
  await click('Search workspace');
  await p.locator('dialog input[type=search]').fill('sample');
  await p.locator('dialog').getByText('test.py').click();
  await click('Close');
  await p.goto(url + '/admin/portfolio');
  await p.locator('#workspace').waitFor();
  await p.locator('button[data-tab=tasks]').click();
  await p.getByRole('button', { name: 'List', exact: true }).click();
  await p.getByText('First step', { exact: true }).waitFor();
  await p.goto(url + '/admin');
  await p.getByText('Launch', { exact: true }).waitFor();
  for (const width of [1280, 768, 375]) {
    await p.setViewportSize({ width, height: 800 });
    for (const page of [
      'overview',
      'ai',
      'projects',
      'coding',
      'research',
      'marketing',
      'automation',
      'files',
      'notes',
      'tasks',
      'settings',
    ]) {
      await p.evaluate((key) => (location.hash = key), page);
      await p.waitForFunction(
        (key) =>
          location.hash === '#' + key &&
          document.querySelector('nav [aria-current]')?.title ===
            document.querySelector('header h2')?.textContent &&
          document.querySelector('main').children.length > 0,
        page,
      );
      await p.waitForTimeout(90);
      if (width === 375 && ['overview', 'ai', 'marketing'].includes(page))
        await p.screenshot({ path: 'dist/' + page + '.png', fullPage: true });
      assert.ok(
        await p.evaluate(() => document.body.scrollWidth <= innerWidth),
        'overflow ' + width + ' ' + page,
      );
    }
    console.log('All routes fit', width);
  }
  await p.setViewportSize({ width: 390, height: 800 });
  await p.route('**/api/oru', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.ai.chat = true;
    await route.fulfill({ response, json: body });
  });
  await p.route('**/api/oru/chat/*', (route) =>
    route.fulfill({ json: { reply: 'Speech fixture', turns: [] } }),
  );
  await p.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        window.speechTest = this;
      }
      stop() {}
      abort() {}
    };
    window.speechSynthesis.speak = (utterance) => {
      window.utterance = utterance;
    };
  });
  await p.goto(url + '/admin');
  await p.reload();
  await click('Voice mode');
  await click('Start voice conversation');
  await p.getByText('Listening', { exact: true }).waitFor();
  await p.evaluate(() => window.speechTest.onresult({ results: [[{ transcript: 'hello' }]] }));
  await p.getByText('Speaking', { exact: true }).waitFor();
  await click('Interrupt');
  await click('Mute');
  await click('Unmute');
  await click('Stop');
  await click('Resume');
  await p.getByText('Listening', { exact: true }).waitFor();
  await click('Stop');
  // Exercise real local WebRTC negotiation with a second peer and synthetic microphone.
  await p.unroute('**/api/oru');
  await p.route('**/api/oru', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.ai.realtime = true;
    await route.fulfill({ response, json: body });
  });
  await p.unroute('**/api/oru/chat/*');
  await p.route('**/api/oru/chat/voice', async (route) => {
    const sdp = await p.evaluate(async (offer) => {
      const peer = (window.testPeer = new RTCPeerConnection());
      // Keep ICE traffic local even on hosts without multicast DNS.
      const loopback = (sdp) => sdp.replace(/(candidate:\S+ \d+ udp \d+ )\S+/gi, '$1127.0.0.1');
      peer.ondatachannel = ({ channel }) => {
        window.testChannel = channel;
        channel.onopen = () =>
          channel.send(
            JSON.stringify({
              type: 'conversation.item.input_audio_transcription.completed',
              transcript: 'local voice test',
            }),
          );
        channel.onmessage = (e) => (window.command = JSON.parse(e.data).type);
      };
      await peer.setRemoteDescription({ type: 'offer', sdp: offer });
      for (const line of window.testClient.localDescription.sdp.split('\r\n'))
        if (line.startsWith('a=candidate:'))
          await peer.addIceCandidate({ sdpMLineIndex: 0, candidate: loopback(line.slice(2)) });
      const ready = new Promise(
        (resolve) =>
          (peer.onicecandidate = (e) => {
            if (!e.candidate) resolve();
          }),
      );
      await peer.setLocalDescription(await peer.createAnswer());
      await ready;
      return loopback(peer.localDescription.sdp);
    }, route.request().postDataJSON().sdp);
    await route.fulfill({ json: { sdp } });
  });
  await p.reload();
  await p.evaluate(() => {
    const rtc = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends rtc {
      constructor(...args) {
        super(...args);
        window.testClient ??= this;
      }
    };
  });
  await click('Voice mode');
  await click('Start voice conversation');
  await p.getByText('Listening', { exact: true }).waitFor();
  await p.getByText(/local voice test/).waitFor();
  assert.equal(await p.evaluate(() => window.testClient.connectionState), 'connected');
  await click('Mute');
  await click('Unmute');
  await click('Interrupt');
  await p.waitForFunction(() => window.command === 'output_audio_buffer.clear');
  await click('Stop');
  assert.equal(await p.evaluate(() => window.testClient.connectionState), 'closed');
  await p.evaluate(() => window.testPeer.close());
  await click('Toggle sidebar');
  await click('Settings');
  await p.locator('main').getByText('Sign out').click();
  await p.getByText('Welcome back').waitFor();
  assert.deepEqual(errors, []);
  console.log('Browser smoke passed');
} finally {
  await b.close();
  await cleanup();
}
