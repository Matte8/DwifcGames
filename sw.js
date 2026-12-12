// Service worker: cache-first per uso completamente offline (PWA).
// Aggiornare CACHE_VERSION quando cambiano gli asset per invalidare la cache.
const CACHE_VERSION = 'twd-v5';
const ASSETS = [
  './',
  'index.html',
  'css/style.css',
  'js/game.js',
  'js/solitaire.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'assets/sprites/tardis.png',
  'assets/cards/back-blu.webp',
  'assets/cards/back-rosso.webp',
];
// Le 52 carte del Solitario (es. assets/cards/12H.webp = donna di cuori)
for (const suit of ['H', 'D', 'C', 'S']) {
  for (let rank = 1; rank <= 13; rank++) ASSETS.push(`assets/cards/${rank}${suit}.webp`);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy));
          return response;
        })
        .catch(() => caches.match('index.html'));
    })
  );
});
