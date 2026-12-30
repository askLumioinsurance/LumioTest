/* Lumio service worker — PWA app-shell cache.
   Bump CACHE_VERSION on every deploy that changes index.html/kb.js,
   otherwise cache-first shell will keep serving the previous version.
   30 Dec 2026: navigations are network-first now, so a deploy is live on the
   next load instead of the load after that. */
const CACHE_VERSION = 'lumio-v20';
const SHELL_CACHE = CACHE_VERSION + '-shell';
const RUNTIME_CACHE = CACHE_VERSION + '-runtime';
const APP_SHELL = [
  './',
  'index.html',
  'chat.html',
  'landing.html',
  'clinics.html',
  'privacy.html',
  'kb.js',
  'lang.js',
  'manifest.json',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== SHELL_CACHE && key !== RUNTIME_CACHE) return caches.delete(key);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function offlinePage() {
  const html = '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Lumio — offline</title></head>' +
    '<body style="font-family:system-ui,sans-serif;background:#0E4D45;color:#fff;' +
    'display:flex;min-height:100dvh;align-items:center;justify-content:center;margin:0;padding:24px;text-align:center">' +
    '<div><h1>Lumio</h1>' +
    '<p>You are offline. Reconnect and try again.<br>' +
    '你目前離線，請重新連線後再試。<br>你目前离线，请重新连接后再试。</p>' +
    '<p style="opacity:.8;font-size:14px">Education only — not personal advice.</p></div></body></html>';
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET' && req.method !== 'POST') return;
  const url = new URL(req.url);
  /* Map tiles: let the browser load them directly. Intercepting tile
     requests (opaque/504 responses) left the clinic map grey. */
  if (/(^|\.)tile\.openstreetmap\.org$/.test(url.hostname)) return;

  /* API: network-first, NEVER cached (answers/feedback must not be replayed). */
  if (url.origin === self.location.origin && url.pathname.indexOf('/api/') !== -1) {
    event.respondWith(
      fetch(req).catch(function () {
        return new Response(JSON.stringify({ error: 'offline' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        });
      })
    );
    return;
  }
  if (req.method !== 'GET') return;

  /* Navigations: the network wins so a deploy lands immediately, with the
     cached page as the offline fallback. Never substitute another page. */
  if (req.mode === 'navigate') {
    const page = url.pathname.endsWith('/chat.html') ? 'chat.html'
      : url.pathname.endsWith('/clinics.html') ? 'clinics.html'
      : url.pathname.endsWith('/privacy.html') ? 'privacy.html'
      : url.pathname.endsWith('/landing.html') ? 'landing.html'
      : 'index.html';
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then(function (c) { c.put(page, copy); });
          return res;
        }
        return caches.match(page, { ignoreSearch: true }).then(function (cached) { return cached || offlinePage(); });
      }).catch(function () {
        return caches.match(page, { ignoreSearch: true }).then(function (cached) { return cached || offlinePage(); });
      })
    );
    return;
  }

  /* Same-origin static (kb.js, manifest, icons): cache-first,
     background revalidate so the next launch picks up new deploys. */
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then(function (cached) {
        const network = fetch(req).then(function (res) {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then(function (c) { c.put(req, copy); });
          }
          return res;
        }).catch(function () { return null; });
        if (cached) {
          event.waitUntil(network);
          return cached;
        }
        return network.then(function (res) {
          return res || new Response('', { status: 504, statusText: 'Offline' });
        });
      })
    );
    return;
  }

  /* Cross-origin CDN (pdf.js, Tesseract, Leaflet): network-first, runtime-cache
     fallback. Tesseract language data is intentionally not precached. */
  event.respondWith(
    fetch(req).then(function (res) {
      if (res && (res.ok || res.type === 'opaque')) {
        const copy = res.clone();
        caches.open(RUNTIME_CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (cached) {
        return cached || new Response('', { status: 504, statusText: 'Offline' });
      });
    })
  );
});
