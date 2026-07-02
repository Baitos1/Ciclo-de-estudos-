// ============================================================
// SERVICE WORKER — Study Cycle Manager PWA
// Estratégia: Cache First para assets, Network First para HTML
// ============================================================

const CACHE_NAME = 'study-cycle-v1';
const ASSETS_CACHE = 'study-cycle-assets-v1';

// Assets que serão pré-cacheados no install
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './sounds/session-end.wav',
  './sounds/pause.wav',
  './sounds/tick.wav',
];

// ---- Install: pré-cache dos assets essenciais ----
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(PRECACHE_URLS.filter(url => {
        // Não falhar se algum asset não existir ainda
        return true;
      })).catch(() => {});
    }).then(() => self.skipWaiting())
  );
});

// ---- Activate: limpar caches antigos ----
self.addEventListener('activate', (event) => {
  const validCaches = [CACHE_NAME, ASSETS_CACHE];
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(k => !validCaches.includes(k)).map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// ---- Fetch: estratégias de cache ----
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Ignorar extensões de browser e requests não-GET
  if (event.request.method !== 'GET') return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.hostname !== self.location.hostname) return;

  // HTML principal: Network First com fallback para cache
  const scopePath = self.registration.scope;
  if (event.request.mode === 'navigate' || event.request.url === scopePath) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(async () => {
          return (await caches.match('./index.html')) || (await caches.match('./'));
        })
    );
    return;
  }

  // Assets (JS, CSS, imagens, sons): Cache First
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;

      return fetch(event.request).then(response => {
        if (response.ok && response.status === 200) {
          const clone = response.clone();
          caches.open(ASSETS_CACHE).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        // Fallback para assets de imagem
        if (event.request.destination === 'image') {
          return new Response('', { status: 404 });
        }
        throw new Error('Network error and no cache available');
      });
    })
  );
});

// ---- Mensagens do cliente ----
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
