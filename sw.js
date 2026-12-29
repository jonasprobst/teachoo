// Offline support. Everything is stored on the first visit. After that files come from the
// store at once and are refreshed in the background, so an update shows on the next start.
const CACHE = 'lantern-night-1';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css', 'js/strings.js',
  'js/engine/cards.js', 'js/engine/combos.js', 'js/engine/game.js', 'js/engine/driver.js',
  'js/bots/plan.js', 'js/bots/policy.js', 'js/bots/rollout.js', 'js/bots/expert.js', 'js/bots/bots.js', 'js/bots/worker.js',
  'js/ui/app.js', 'js/ui/art.js', 'js/ui/brain.js', 'js/ui/store.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lantern-night-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = request.mode === 'navigate' ? './' : request;
    const stored = await cache.match(key, { ignoreSearch: true });
    const fresh = fetch(request.mode === 'navigate' ? './' : request.url, { cache: 'no-cache' }).then(async (r) => {
      if (r.ok) await cache.put(key, r.clone());
      return r;
    });
    if (!stored) return fresh;
    e.waitUntil(fresh.catch(() => {}));
    return stored;
  })());
});
