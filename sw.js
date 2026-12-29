// الشبكة أولاً عشان التحديثات توصل، والنسخة المحفوظة لما مفيش نت
const CACHE = 'amwaly-v11';
const FILES = ['./', './index.html', './style.css', './core.js', './sheet.js', './config.js', './google.js', './ocr.js', './excel.js', './privacy.html', './app.js', './manifest.json', './icons/icon-192.png', './icons/icon-512.png',
  ...['alexandria-arabic-wght', 'alexandria-latin-wght', 'ibm-plex-sans-arabic-arabic-400', 'ibm-plex-sans-arabic-arabic-600', 'ibm-plex-sans-arabic-latin-400', 'ibm-plex-sans-arabic-latin-600'].map(f => './fonts/' + f + '-normal.woff2')];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE && !['amwaly-share', 'amwaly-ocr-1'].includes(x)).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // مشاركة اسكرين شوت أو رسالة من الموبايل للتطبيق: بتتحفظ لحظياً لحد ما الصفحة تفتح وتقراها وتمسحها
  if (e.request.method === 'POST' && u.origin === location.origin && u.pathname.endsWith('/share')) {
    e.respondWith((async () => {
      const f = await e.request.formData(), c = await caches.open('amwaly-share'), s = f.get('shot'), t = f.get('text');
      await Promise.all((await c.keys()).map(k => c.delete(k)));
      if (s && s.size) await c.put('./shared-image', new Response(s)); else if (t) await c.put('./shared-text', new Response(t));
      return Response.redirect('./index.html#shared', 303);
    })());
    return;
  }
  if (e.request.method === 'GET' && u.origin === location.origin && u.pathname.includes('/ocr/')) {
    // ملفات القراءة كبيرة وما بتتغيرش: بتتحمّل مرة واحدة
    e.respondWith(caches.open('amwaly-ocr-1').then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
    return;
  }
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
