const CACHE_NAME = 'energy-can-v4.4.0';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles/theme.css',
  './styles/app.css',
  './js/icon-kit.js',
  './js/time-formatter.js',
  './js/dynamic-pricing.js',
  './js/achievements.js',
  './js/sound-engine.js',
  './js/cloud-sync.js',
  './js/store.js',
  './js/energy-jar.js',
  './js/app.js',
  './assets/brand-avatar.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './assets/icon.svg',
  './assets/jar-clay.png',
  './assets/jar-pixel.png',
  './assets/jar-notion.png',
  './assets/jar-cyber.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-First：联网时始终获取最新版本，断网时回退离线缓存
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
