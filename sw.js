/* Lumio service worker — PWA app-shell cache.
   Bump CACHE_VERSION on every deploy that changes index.html/kb.js,
   otherwise cache-first shell will keep serving the previous version. */
const CACHE_VERSION = 'lumio-v10';
const SHELL_CACHE = CACHE_VERSION + '-shell';
const RUNTIME_CACHE = CACHE_VERSION + '-runtime';
const APP_SHELL = [
  './',
  'index.html',
  'landing.html',
  'clinics.html',
  'kb.js',
  'manifest.json',
  'icon.svg',
  'icon.svg',
  'icon.svg',
  'icon.svg',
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
    '<body style="font-family:system-ui,sans-serif;background:#51033D;color:#fff;' +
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

  /* Navigations: cache-first shell, network refresh in background,
     offline fallback message if nothing is cached yet. */
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('index.html', { ignoreSearch: true }).then(function (cached) {
        const network = fetch(req).then(function (res) {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then(function (c) { c.put('index.html', copy); });
          }
          return res;
        }).catch(function () { return null; });
        if (cached) {
          event.waitUntil(network);
          return cached;
        }
        return network.then(function (res) { return res || offlinePage(); });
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

  /* Cross-origin CDN (pdf.js etc.): network-first, runtime-cache fallback.
     Tesseract language data is intentionally not precached. */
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
