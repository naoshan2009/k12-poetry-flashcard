const CACHE_NAME = 'k12-poetry-v20260624.ac470444';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/css/fonts.css',
  '/css/styles.css',
  '/js/constants.js',
  '/js/crypto.js',
  '/js/storage.js',
  '/js/srs.js',
  '/js/poems.js',
  '/js/ui.js',
  '/js/speech.js',
  '/js/azure-tts.js',
  '/js/webdav.js',
  '/js/app.js',
  '/poems.json',
  '/manifest.json',
  '/icon-192.svg',
  '/icon-512.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(STATIC_ASSETS))
      .catch(err => console.warn('SW install cache failed:', err))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'skipWaiting') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;

  e.respondWith(
    caches.match(e.request).then(cached => {
      const fetched = fetch(e.request).then(resp => {
        if (resp.ok) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(e.request, clone));
        }
        return resp;
      }).catch(() => cached || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } }));

      return cached || fetched;
    })
  );
});
