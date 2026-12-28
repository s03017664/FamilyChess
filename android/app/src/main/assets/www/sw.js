const CACHE = 'family-chess-v5.0.1';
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
  './js/games-solo.js',
  './js/games-v5.js',
  './js/render-classic.js',
  './js/render-board.js',
  './js/render-party.js',
  './js/render-party2.js',
  './js/render-hidden.js',
  './js/render-solo.js',
  './js/render-v5.js',
  './js/v5-features.js',
  './js/solo-controller.js',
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
  './assets/board_ludo.webp',
  './assets/board_snakes.webp',
  './assets/board_lostcities.webp',
  './assets/board_jungle.webp',
  './assets/tex_wood_kaya.webp',
  './assets/tex_felt_emerald.webp',
  './assets/tex_marble.webp',
  './assets/board_radar.webp',
  './assets/board_tactical.webp',
  './assets/cover_uno.webp',
  './assets/cover_quickdraw.webp',
  './assets/cover_minesweeper.webp',
  './assets/cover_battleship.webp',
  './assets/cover_guesswho.webp',
  './assets/cover_junqi.webp',
  './assets/cover_mastermind.webp',
  './assets/cover_lostcities.webp',
  './assets/cover_chinesecheckers.webp',
  './assets/cover_dotsboxes.webp',
  './assets/cover_snakesladders.webp',
  './assets/cover_ludo.webp',
  './assets/cover_gobblet.webp',
  './assets/cover_jungle.webp',
  './assets/cover_xiangqi.webp',
  './assets/cover_banqi.webp',
  './assets/cover_chess.webp',
  './assets/cover_go.webp',
  './assets/cover_othello.webp',
  './assets/cover_gomoku.webp',
  './assets/cover_connect4.webp',
  './assets/cover_checkers.webp',
  './assets/cover_solomine.webp',
  './assets/cover_solitaire.webp',
  './assets/cover_sudoku.webp',
  './assets/cover_game2048.webp',
  './assets/cover_klotski.webp',
  './assets/board_hkmonopoly.webp',
  './assets/cover_hkmonopoly.webp',
  './assets/cover_nonogram.webp',
  './assets/cover_pegsolitaire.webp',
  './assets/cover_memorymatch.webp',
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
  if (e.request.method !== 'GET') return;
  if (!e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))
  );
});
