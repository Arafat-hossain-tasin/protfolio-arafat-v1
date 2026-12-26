// Never accept prompts, model choices or provider endpoints from callers.
// Claim the exact messages assembled by the authenticated workspace API.
export async function infer(ticket, getToken) {
  const reject = (status) => new Response(null, { status });
  if (typeof ticket !== 'string' || !/^[a-f0-9]{64}$/.test(ticket)) return reject(403);
  const source = await fetch('https://arafat-portfolio-api.onrender.com/api/gateway/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket }),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (!source.ok) return reject(403);
  const { messages } = await source.json();
  if (!Array.isArray(messages) || !messages.length) return reject(403);
  const token = await getToken();
  if (!token) return reject(503);
  const response = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(70000),
    body: JSON.stringify({ model: 'openai/gpt-4.1-mini', messages, max_tokens: 2400, stream: false }),
  });
  if (!response.ok) {
    console.error('AI Gateway HTTP status', response.status);
    return reject([402, 429].includes(response.status) ? response.status : 502);
  }
  const choice = (await response.json()).choices?.[0];
  const reply = choice?.message?.content;
  if (choice?.finish_reason !== 'stop' || typeof reply !== 'string' || !reply.trim()) return reject(422);
  return Response.json({ reply });
}
