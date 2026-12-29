// Lumio log endpoint - counts only, no text (30 Dec 2026).
//
// The old version accepted the question and the first 500 characters of the
// answer, which meant policy-derived text left the device even though the page
// said it was not saved. It now takes a signal and a rating, never content:
//   { type: "rating", v: "up" | "down", lang: "en" | "tc" | "sc" }
//   { type: "no-info", lang }
//   { type: "error", status: 502, lang }
// Same-origin only, per-IP rate limit, and it never breaks the page.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > MAX_PER_WINDOW;
}

const TYPES = new Set(['rating', 'no-info', 'error']);

export default async function handler(request, response) {
  const origin = (request.headers.origin || '').replace(/\/$/, '');
  const host = request.headers.host || '';
  const ok = !!origin && (origin === 'https://' + host || origin === 'http://' + host);
  if (!ok) return response.status(403).json({ error: 'Forbidden origin' });
  if (request.method !== 'POST') return response.status(405).json({ error: 'Method not allowed' });

  const ip = (request.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) return response.status(429).json({ error: 'Too many requests' });

  try {
    const body = request.body || {};
    const type = TYPES.has(body.type) ? body.type : null;
    if (!type) return response.status(400).json({ error: 'Invalid type' });
    const entry = {
      type,
      v: body.v === 'up' || body.v === 'down' ? body.v : undefined,
      lang: ['en', 'tc', 'sc'].includes(body.lang) ? body.lang : undefined,
      status: Number.isFinite(body.status) ? Math.trunc(body.status) : undefined
    };
    console.log('LUMIO_LOG:', JSON.stringify(entry));
    return response.status(200).json({ ok: true });
  } catch (err) {
    console.error('Log error:', err);
    return response.status(200).json({ ok: true }); // logging must never break UX
  }
}
