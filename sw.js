/* OKAA CUTS — service worker
   بيخزن قشرة التطبيق عشان يفتح من الشاشة الرئيسية حتى لو النت ضعيف.
   طلبات السيرفر (Apps Script) مش بتتعرض له هنا، بتفضل على الشبكة. */

const CACHE = 'okaa-v3';
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'i18n.js',
  'assets/bg-welcome.jpg',
  'admin.html',
  'admin.css',
  'admin.js',
  'manifest.webmanifest',
  'assets/bg-emblem.jpg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // الـ API على script.google.com

  // الصور والأيقونات: من الكاش الأول (بتتغيرش كتير)
  const isImage = /\.(png|jpe?g|webp|svg|ico)$/i.test(url.pathname);

  if (isImage) {
    e.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => cached))
    );
    return;
  }

  // الصفحات والستايل والسكريبت: من الشبكة الأول، والكاش لو النت قطع
  // cache:'reload' عشان نتخطى كاش المتصفح نفسه (GitHub Pages بيخزن ١٠ دقايق)
  e.respondWith(
    fetch(new Request(req.url, { cache: 'reload', credentials: 'same-origin' }))
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('index.html')))
  );
});
