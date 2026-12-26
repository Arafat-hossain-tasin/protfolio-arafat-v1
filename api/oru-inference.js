import { getVercelOidcToken } from '@vercel/oidc';
import { infer } from '../server/gateway-function.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (process.env.VERCEL_ENV !== 'production') return res.status(403).end();
  try {
    const result = await infer(req.body?.ticket, () => getVercelOidcToken());
    if (!result.ok) {
      res.setHeader('x-oru-check', result.headers.get('x-oru-check') || 'inference');
      return res.status(result.status).end();
    }
    return res.status(200).json(await result.json());
  } catch (error) {
    console.error('AI request unavailable', error.name);
    res.setHeader('x-oru-check', 'function');
    return res.status(503).end();
  }
}
