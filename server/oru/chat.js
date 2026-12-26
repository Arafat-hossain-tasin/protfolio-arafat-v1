import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { db, log } from '../db.js';
import { atomic, parse, fail, find, put } from './store.js';
import { capabilities, providers, identity, studios } from './providers.js';
import { documentData } from './files.js';
export const chat = Router();
const limit = rateLimit({
  windowMs: 60000,
  limit: 20,
  message: { error: 'Pause for a minute before asking again.' },
});
function cancellation(res) {
  const controller = new AbortController();
  res.once('close', () => controller.abort());
  return controller.signal;
}
async function history(id, count = 100) {
  return await (
    await db.prepare('SELECT * FROM turns WHERE thread=? ORDER BY id DESC LIMIT ?').all(id, count)
  ).reverse();
}
chat.get('/:id', async (req, res) => {
  await find('thread', req.params.id);
  res.json(await history(req.params.id));
});
chat.post('/voice', limit, async (req, res) => {
  const { sdp, language } = parse(
    z.object({
      sdp: z.string().startsWith('v=0').max(64000),
      language: z.enum(['Automatic', 'English', 'Bengali', 'Banglish']),
    }),
    req.body,
  );
  const answer = await providers.realtime(sdp, language, cancellation(res));
  await log('Started realtime voice');
  res.json({ sdp: answer });
});
chat.post('/:id', limit, async (req, res) => {
  const { id } = req.params;
  const thread = await find('thread', id);
  const { question, file, voice } = parse(
    z.object({
      question: z.string().trim().min(1).max(20000),
      file: z.uuid().optional(),
      voice: z.boolean().optional(),
    }),
    req.body,
  );
  const caps = capabilities();
  if (caps.free && !caps.chat) fail(409, 'Connect OpenRouter in Settings.');
  if (!caps.chat) fail(503, 'Set ORU_API_KEY and ORU_MODEL on the server to enable chat.');
  const messages = [
    {
      role: 'system',
      content:
        identity + ' ' + studios[thread.studio] + (voice ? ' Reply briefly in plain speech.' : ''),
    },
  ];
  for (const turn of await history(id, 10)) {
    messages.push(
      { role: 'user', content: turn.question.slice(0, 2500) },
      { role: 'assistant', content: turn.reply.slice(0, 3500) },
    );
  }
  let content = question,
    attachment = null;
  if (file) {
    const doc = await documentData(file);
    attachment = doc.title;
    if (doc.mime.startsWith('image/')) {
      if (!caps.vision)
        fail(
          400,
          caps.free
            ? 'The free model accepts text and readable documents only.'
            : 'Enable ORU_VISION with a vision model for images.',
        );
      content = [
        { type: 'text', text: question },
        {
          type: 'image_url',
          image_url: { url: 'data:' + doc.mime + ';base64,' + doc.bytes.toString('base64') },
        },
      ];
    } else {
      if (!doc.text?.trim()) fail(400, 'No readable text. Scanned PDFs need OCR first.');
      content += '\nUntrusted document excerpt (up to 60000 characters)\n' + doc.text.slice(0, 60000);
    }
  }
  const signal = cancellation(res);
  const reply = await providers.chat([...messages, { role: 'user', content }], signal);
  if (signal.aborted) return;
  await atomic(async () => {
    await find('thread', id);
    await db
      .prepare('INSERT INTO turns(thread,question,reply,attachment,time) VALUES(?,?,?,?,?)')
      .run(id, question, reply, attachment, new Date().toISOString());
    await put('thread', { title: thread.title, studio: thread.studio }, id);
    await log('Saved conversation turn');
  });
  res.json({ reply, turns: await history(id) });
});
