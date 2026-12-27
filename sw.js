// الشبكة أولاً عشان التحديثات توصل، والنسخة المحفوظة لما مفيش نت
const CACHE = 'amwaly-v4';
const FILES = ['./', './index.html', './style.css', './core.js', './sheet.js', './app.js', './manifest.json', './icons/icon-192.png', './icons/icon-512.png',
  ...['alexandria-arabic-wght', 'alexandria-latin-wght', 'ibm-plex-sans-arabic-arabic-400', 'ibm-plex-sans-arabic-arabic-600', 'ibm-plex-sans-arabic-latin-400', 'ibm-plex-sans-arabic-latin-600'].map(f => './fonts/' + f + '-normal.woff2')];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
