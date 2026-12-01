// PBN Visitors: opens even with weak internet. Tries the newest version first.
const C = 'pbnv-v2';
const SHELL = ['./', 'index.html', 'extract.js', 'manifest.json', 'icon-192.png', 'apple-touch-icon.png', 'vendor/html2canvas.min.js', 'vendor/jspdf.umd.min.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const same = u.origin === location.origin, font = u.hostname.endsWith('gstatic.com') || u.hostname === 'fonts.googleapis.com';
  if (!same && !font) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); } return r; })
    .catch(() => caches.match(e.request).then((m) => m || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
