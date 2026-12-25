// keeps the whole arcade on the phone, so it also runs without internet
const CACHE = 'dads-arcade-a851137e67';
const FILES = ["./", "engine.js", "games/bricks.js", "games/crawler.js", "games/girder.js", "games/hop.js", "games/maze.js", "games/rocks.js", "games/shield.js", "games/siege.js", "games/swarm.js", "games/tower.js", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "index.html", "manifest.webmanifest", "music.js", "show.js"];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('dads-arcade-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
