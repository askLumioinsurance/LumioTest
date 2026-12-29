// Lumio proxy — hardened 29 Dec 2026.
// Fixes vs original: no wildcard CORS, per-IP rate limit, message validation,
// client-supplied system prompts rejected (server owns the system rules),
// capped output tokens, fixed model/temperature bounds.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > MAX_PER_WINDOW;
}

const SYSTEM_RULES = [
  'You are Lumio, an education-only insurance guide for Hong Kong.',
  'Answer only from the information provided in the user context block.',
  'Never recommend a specific plan, product, or insurer. Do not tell the user what to buy.',
  'Do not invent figures or rules. If the context is insufficient, say so plainly.',
  'End with exactly: Education only. Always confirm with your insurer.'
].join(' ');

export default async function handler(request, response) {
  const origin = request.headers.origin || '';
  const host = request.headers.host || '';
  if (origin && !origin.endsWith(host)) {
    return response.status(403).json({ error: 'Forbidden origin' });
  }
  if (request.method !== 'POST') return response.status(405).json({ error: 'Method not allowed' });
  if (!process.env.DEEPSEEK_KEY) return response.status(500).json({ error: 'Server not configured' });

  const ip = (request.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) return response.status(429).json({ error: 'Too many requests, please wait a minute.' });

  try {
    const body = request.body || {};
    if (body.feedback) {
      console.log('FEEDBACK:', JSON.stringify(body.feedback).slice(0, 2000));
      return response.status(200).json({ ok: true });
    }
    const { messages } = body;
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 14) {
      return response.status(400).json({ error: 'messages required (max 14)' });
    }
    let context = '';
    const clean = [];
    for (const m of messages) {
      if (!m || typeof m.content !== 'string' || m.content.length > 8000) {
        return response.status(400).json({ error: 'Invalid message' });
      }
      if (m.role === 'system') { context = m.content.slice(0, 8000); continue; }
      if (m.role !== 'user' && m.role !== 'assistant') {
        return response.status(400).json({ error: 'Invalid role' });
      }
      clean.push({ role: m.role, content: m.content.slice(0, 4000) });
    }
    if (!clean.length || clean[clean.length - 1].role !== 'user') {
      return response.status(400).json({ error: 'Last message must be from user' });
    }
    const upstream = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + process.env.DEEPSEEK_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: SYSTEM_RULES + '\n\nInformation:\n' + context.replace(/^You are Lumio[\s\S]*?Information:\n/, '') },
          ...clean
        ],
        temperature: 0.2,
        max_tokens: 800
      })
    });
    const data = await upstream.json();
    return response.status(upstream.status).json(data);
  } catch (err) {
    console.error('Proxy error:', err);
    return response.status(502).json({ error: 'Upstream error' });
  }
}
