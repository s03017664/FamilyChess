const CACHE = 'family-chess-v3.3.0';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/theme.css',
  './js/vendor/peerjs.min.js',
  './js/vendor/qrcode.min.js',
  './js/core.js',
  './js/net-p2p.js',
  './js/audio.js',
  './js/render-fx.js',
  './js/games-classic.js',
  './js/games-board.js',
  './js/games-party.js',
  './js/games-party2.js',
  './js/games-hidden.js',
  './js/render-classic.js',
  './js/render-board.js',
  './js/render-party.js',
  './js/render-party2.js',
  './js/render-hidden.js',
  './js/p2p-controller.js',
  './js/app.js',
  './assets/lc_yellow.jpg',
  './assets/lc_blue.jpg',
  './assets/lc_white.jpg',
  './assets/lc_green.jpg',
  './assets/lc_red.jpg',
  './assets/j_1.jpg',
  './assets/j_2.jpg',
  './assets/j_3.jpg',
  './assets/j_4.jpg',
  './assets/j_5.jpg',
  './assets/j_6.jpg',
  './assets/j_7.jpg',
  './assets/j_8.jpg',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (!e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))
  );
});
