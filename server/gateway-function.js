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
  const model = 'nvidia/nemotron-3.5-lightning-free';
  const catalog = await fetch('https://ai-gateway.vercel.sh/v1/models', {
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
    cache: 'no-store',
  });
  if (!catalog.ok) return reject(503);
  const pricing = (await catalog.json()).data?.find((item) => item.id === model)?.pricing;
  const zero = (p) => p === '0' || p === 0;
  if (!zero(pricing?.input) || !zero(pricing?.output)) return reject(402);
  const token = await getToken();
  if (!token) return reject(503);
  const response = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(70000),
    body: JSON.stringify({ model, messages, max_tokens: 4096, stream: false }),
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
