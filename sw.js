/* spas1 exPress — Service Worker (offline-first app shell) */
const VERSION = 'spas1-v1.3.16';
const SHELL = [
  './', './index.html', './styles.css?v=spas1-v1.3.16', './manifest.webmanifest?v=spas1-v1.3.14',
  './data/regions.js?v=spas1-v1.3.14',
  './js/config.js?v=spas1-v1.3.14', './js/util.js?v=spas1-v1.3.14', './js/theme.js?v=spas1-v1.3.14',
  './js/data.js?v=spas1-v1.3.14', './js/regions.js?v=spas1-v1.3.14', './js/security.js?v=spas1-v1.3.14',
  './js/backend.js?v=spas1-v1.3.14', './js/auth.js?v=spas1-v1.3.14', './js/face.js?v=spas1-v1.3.14',
  './js/views-public.js?v=spas1-v1.3.14', './js/views-app.js?v=spas1-v1.3.14',
  './js/views-ops.js?v=spas1-v1.3.14', './js/views-admin.js?v=spas1-v1.3.14',
  './js/app.js?v=spas1-v1.3.14',
  './assets/hero.jpg', './assets/hacker-vector.jpg',
  './icons/icon-192.png?v=spas1-v1.3.14', './icons/icon-512.png?v=spas1-v1.3.14',
  './icons/maskable-512.png?v=spas1-v1.3.14',
  './icons/favicon.svg?v=spas1-v1.3.14', './icons/favicon-32.png?v=spas1-v1.3.14',
  './icons/apple-touch-icon.png?v=spas1-v1.3.14', './icons/logo.svg?v=spas1-v1.3.14'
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
