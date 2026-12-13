/* NURIELI service worker: the app opens fast and even without signal; data itself always comes live from the database. */
const CACHE = 'nurieli-v10';
const SHELL = ['./', 'index.html', 'app.css', 'ui.css', 'light.css', 'duo.css', 'i18n.js', 'demo.js', 'app.js', 'views1.js', 'views2.js', 'views3.js', 'views4.js', 'views5.js', 'views6.js', 'firebase.js', 'install.js', 'actions.js', 'logo.png', 'logo-lines.png', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* own files: network first (so updates arrive at once), cache when offline. Other hosts pass straight through. */
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});
