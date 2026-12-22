// Service worker : met l'application en cache pour qu'elle fonctionne hors ligne.
// À chaque mise à jour, augmenter CACHE_VERSION (même valeur que js/version.js).
const CACHE_VERSION = '1.6.0';
const CACHE = 'journal-' + CACHE_VERSION;

const FILES = [
  './',
  './index.html',
  './confidentialite.html',
  './manifest.webmanifest',
  './config.js',
  './js/google/auth.js',
  './js/google/sheets.js',
  './css/app.css',
  './js/app.js',
  './js/db.js',
  './js/model.js',
  './js/text.js',
  './js/ui.js',
  './js/sync.js',
  './js/export.js',
  './js/version.js',
  './js/summary.js',
  './js/screens/today.js',
  './js/screens/history.js',
  './js/screens/charts.js',
  './js/screens/settings.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('journal-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Google : jamais mis en cache
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).catch(() => {
      if (req.mode === 'navigate') return caches.match('./index.html');
      return Response.error();
    }))
  );
});
