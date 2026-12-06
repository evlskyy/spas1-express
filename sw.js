/* spas1 exPress — Service Worker (offline-first app shell) */
const VERSION = 'spas1-v1.3.12';
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './data/regions.js',
  './js/config.js', './js/util.js', './js/theme.js', './js/data.js', './js/regions.js', './js/security.js',
  './js/backend.js', './js/auth.js', './js/face.js',
  './js/views-public.js', './js/views-app.js', './js/views-ops.js', './js/views-admin.js', './js/app.js',
  './assets/hero.jpg', './assets/hacker-vector.jpg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
  './icons/favicon.svg', './icons/favicon-32.png', './icons/apple-touch-icon.png', './icons/logo.svg?v=spas1-v1.3.12'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put('./index.html', copy));
      return res;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(res => {
      if (res && res.status === 200) {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
