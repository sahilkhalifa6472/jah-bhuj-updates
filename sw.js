/* JAH-Bhuj service worker: app shell offline, images cached, data network-first. */
const V = 'jah-v2';
const SHELL = ['./', 'index.html', 'style.css?v=2', 'app.js?v=2', 'config.js', 'manifest.webmanifest', 'calendar-2027.json',
  'icons/logo.png', 'icons/hero.jpg', 'icons/icon-180.png', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'jah-img').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.hostname === 'firestore.googleapis.com') {
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(req, c)); return r; }).catch(() => caches.match(req)));
    return;
  }
  if (u.hostname.includes('youtube') || u.pathname.includes('/preview')) return;
  const isImg = req.destination === 'image' || /fonts\.(googleapis|gstatic)\.com/.test(u.hostname);
  if (isImg) {
    e.respondWith(caches.open('jah-img').then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (u.origin === location.origin) {
    e.respondWith(caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then(hit => {
      const net = fetch(req).then(r => { if (r.ok) caches.open(V).then(c => c.put(req, r.clone())); return r; }).catch(() => hit || caches.match('index.html'));
      return hit || net;
    }));
  }
});
