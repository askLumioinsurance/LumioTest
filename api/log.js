// Lumio log endpoint — feedback/QA logging (fixes /api/log 404).
// Same-origin only, per-IP rate limit, strict field truncation. Logs only;
// no storage, no PII fields accepted beyond the question/feedback text sent.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > MAX_PER_WINDOW;
}

export default async function handler(request, response) {
  const origin = request.headers.origin || '';
  const host = request.headers.host || '';
  if (origin && !origin.endsWith(host)) {
    return response.status(403).json({ error: 'Forbidden origin' });
  }
  if (request.method !== 'POST') return response.status(405).json({ error: 'Method not allowed' });

  const ip = (request.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) return response.status(429).json({ error: 'Too many requests' });

  try {
    const body = request.body || {};
    const type = body.type === 'feedback' ? 'feedback' : body.type === 'qa' ? 'qa' : null;
    if (!type) return response.status(400).json({ error: 'Invalid type' });
    const entry = {
      type,
      q: typeof body.q === 'string' ? body.q.slice(0, 1000) : '',
      a: typeof body.a === 'string' ? body.a.slice(0, 500) : undefined,
      v: body.v === 'up' || body.v === 'down' ? body.v : undefined,
      t: Number.isFinite(body.t) ? body.t : Date.now()
    };
    console.log('LUMIO_LOG:', JSON.stringify(entry));
    return response.status(200).json({ ok: true });
  } catch (err) {
    console.error('Log error:', err);
    return response.status(200).json({ ok: true }); // logging must never break UX
  }
}
