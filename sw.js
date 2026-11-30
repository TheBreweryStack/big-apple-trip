// Caches the app shell so it opens offline, and serves the map pieces saved with "Save for offline" when there is no signal.
const C = 'bigapple-v28', OFF = 'trailhead-offline', MEDIA = 'trailhead-media'; // OFF is filled by the app and kept across updates
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'config.js', 'icon.svg', 'icon-192.png', 'apple-touch-icon.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && k !== OFF && k !== MEDIA).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname.endsWith('basemaps.cartocdn.com')) {
    // saved under server "a" at normal resolution, whichever server or sharpness the map asks for
    const key = `https://a.basemaps.cartocdn.com${u.pathname.replace('@2x', '')}`;
    e.respondWith(fetch(e.request).catch(() => caches.open(OFF).then(c => c.match(key)).then(r => r || Response.error())));
    return;
  }
  if (u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
// tapping a notification brings the app to the front
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => (cs[0] ? cs[0].focus() : clients.openWindow('./'))));
});
