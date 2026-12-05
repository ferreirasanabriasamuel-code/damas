// Service worker de Damas: caché del shell para jugar incluso sin conexión.
// Usa rutas relativas para funcionar en cualquier base (raíz o /damas en GitHub Pages).
const CACHE = 'damas-v2';
const SHELL = ['./', './manifest.json', './icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Nunca interceptar Supabase ni otros orígenes.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/_next/webpack-hmr')) return;

  // Navegación: red primero, caché de la portada como respaldo offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          void caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./'))),
    );
    return;
  }

  // Estáticos: caché primero, completar desde la red.
  if (
    url.pathname.includes('/_next/static/') ||
    url.pathname.includes('/icon') ||
    url.pathname.endsWith('/manifest.json') ||
    /\.(svg|png|jpg|jpeg|webp|woff2?|css|js)$/.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              void caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
