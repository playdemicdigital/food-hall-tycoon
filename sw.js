// Service worker: keeps the game playable offline once it has been opened from its own address.
// Bump VERSION whenever you publish changed files, so installed copies pick them up.
const VERSION = '1';
const CACHE = 'food-hall-tycoon-' + VERSION;

const SHELL = [
  './',
  'index.html',
  'manifest.json',
  'js/main.js',
  'js/config.js',
  'js/state.js',
  'js/util.js',
  'js/models.js',
  'js/world.js',
  'js/sim.js',
  'js/ui.js',
  'js/game.js',
  'js/audio.js',
  'vendor/three.module.min.js',
  'vendor/addons/loaders/GLTFLoader.js',
  'vendor/addons/utils/BufferGeometryUtils.js',
  'vendor/addons/utils/SkeletonUtils.js',
  'vendor/addons/environments/RoomEnvironment.js',
  'fonts/bungee-400.woff2',
  'fonts/barlow-semi-condensed-500.woff2',
  'fonts/barlow-semi-condensed-600.woff2',
  'fonts/barlow-semi-condensed-700.woff2',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'models/index.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('food-hall-tycoon-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Answer from the cache straight away and refresh the cached copy in the background.
// Model files in models/ are cached the first time they are fetched.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);
      if (cached) {
        event.waitUntil(fresh);
        return cached;
      }
      return (await fresh) || new Response('Offline', { status: 503, statusText: 'Offline' });
    }),
  );
});
