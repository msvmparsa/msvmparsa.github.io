// वेबसाइट को फ़ोन में ऐप की तरह और कमज़ोर इंटरनेट में भी चलाने के लिए।
// पेज और data/*.json हमेशा पहले इंटरनेट से लिए जाते हैं, ताकि नई सूचनाएँ तुरंत दिखें।
const VERSION = 'msvm-v4';
const SHELL = ['./', 'index.html', 'css/style.css', 'js/site.js', 'images/logo.png', 'images/hero.jpg', 'images/icons/icon-192.png', 'images/icons/avatar.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'api.github.com' || /\/videos\//.test(url.pathname)) return;                 // एडमिन का प्रकाशन — कभी कैश नहीं
  if (url.origin === location.origin && /\/(admin|manage)\.html$|\/js\/(admin|manage|common)\.js$/.test(url.pathname)) return;
  const fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  const img = url.origin === location.origin && /\.(jpg|jpeg|png|svg|webp)$/i.test(url.pathname);
  if (fonts || img) {                                             // फ़ोटो और फ़ॉन्ट: पहले फ़ोन से
    e.respondWith(caches.open(VERSION).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      const res = await fetch(req); if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res;
    }));
    return;
  }
  if (url.origin === location.origin) {                           // पेज और डेटा: पहले इंटरनेट से
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
  }
});
