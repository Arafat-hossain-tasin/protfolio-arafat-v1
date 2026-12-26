import { randomBytes } from 'node:crypto';
import { fail } from './store.js';

// The portfolio runs one Render instance. An owner-authorized chat creates a
// short-lived, single-use ticket. Only the production function gets this ticket.
const jobs = new Map();
export function claim(req, res) {
  const ticket = req.body?.ticket;
  const job = jobs.get(ticket);
  res.set('Cache-Control', 'private, no-store');
  if (!job || job.expiry < Date.now() || job.signal.aborted) return res.sendStatus(403);
  jobs.delete(ticket);
  res.json({ messages: job.messages });
}

export async function gatewayChat(messages, signal) {
  const ticket = randomBytes(32).toString('hex');
  jobs.set(ticket, { messages, signal, expiry: Date.now() + 30000 });
  let response;
  try {
    response = await fetch('https://protfolio-arafat.vercel.app/api/oru-inference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket }),
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
    });
  } catch {
    fail(409, 'The AI service did not respond. Please retry.');
  } finally {
    jobs.delete(ticket);
  }
  if (response.status === 402)
    fail(402, 'Free AI is unavailable right now. No paid model will be used.');
  if (response.status === 429) fail(429, 'The AI model is busy. Please retry in a minute.');
  if (response.status === 422) fail(409, 'The free model did not finish. Try a shorter question.');
  if (!response.ok) {
    const detail = response.headers.get('x-oru-check');
    const code = detail && /^[a-z0-9-]{1,48}$/.test(detail) ? detail : 'gateway-' + response.status;
    fail(409, 'Free AI is unavailable (' + code + '). Try again later.');
  }
  const { reply } = await response.json();
  if (typeof reply !== 'string' || !reply.trim() || reply.length > 40000)
    fail(409, 'No complete answer. Try a shorter request.');
  return reply;
}
