// Service Worker para Pulse Tracker — v2
// Estrategia híbrida:
// - index.html: NETWORK-FIRST (siempre intenta versión fresca, cache solo offline fallback)
// - manifest, otros assets: STALE-WHILE-REVALIDATE
// - Supabase: NEVER cache (siempre red directa)
//
// Para forzar actualización: cambia CACHE_VERSION cuando subas cambios mayores.

const CACHE_VERSION = 'pulse-v3-2026-05-13-save-fab';  // 🔧 cambia esta fecha cuando subas nueva versión
const CACHE = CACHE_VERSION;
const APP_SHELL = ['./', './index.html', './manifest.json'];

// === INSTALL ===
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

// === ACTIVATE: borra caches viejos ===
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE)
          .map((k) => {
            console.log('[SW] Borrando cache viejo:', k);
            return caches.delete(k);
          })
      )
    )
  );
  self.clients.claim();
});

// === FETCH ===
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Nunca cachear llamadas a Supabase ni APIs externas
  if (
    url.hostname.endsWith('.supabase.co') ||
    url.hostname.endsWith('.supabase.in') ||
    url.hostname.endsWith('.anthropic.com') ||
    url.hostname.endsWith('.jsdelivr.net')
  ) {
    return;
  }

  if (event.request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;

  // 🔑 HTML: NETWORK-FIRST
  const isHtml =
    event.request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('.html');

  if (isHtml) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE).then((c) => c.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./')))
    );
    return;
  }

  // Resto: stale-while-revalidate
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE).then((c) => c.put(event.request, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});

// === MESSAGE: permite SKIP_WAITING desde la app si lo necesitamos ===
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
