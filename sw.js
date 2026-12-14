/* Treino — offline cache
   Bump CACHE when index.html changes so phones pick up the new version. */
const CACHE = 'treino-v8';

/* Cached one by one, not with addAll: a single missing file must not
   abort the whole install and leave the worker unactivated. */
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(ASSETS.map(u => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Network-first for the page so updates land, cache fallback so it works
   with no signal at the gym. Cache-first for everything else.
   Every path must end in a Response: respondWith(undefined) renders blank. */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const isPage = req.mode === 'navigate' ||
                 (req.headers.get('accept') || '').includes('text/html');

  if (isPage) {
    e.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put('./index.html', copy));
          return res;
        })
        .catch(async () => {
          return (await caches.match('./index.html')) ||
                 (await caches.match('./')) ||
                 new Response(
                   '<!DOCTYPE html><meta charset="utf-8"><body style="background:#131313;color:#F0F0F0;font:16px -apple-system;padding:24px">Sem conexão e sem cópia guardada. Abre com internet uma vez.</body>',
                   { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
                 );
        })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req)
        .then(res => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached || new Response('', { status: 504 }));
    })
  );
});
