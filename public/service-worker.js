// /public/service-worker.js
const PREFIX = 'milvayo-assets-__APP_VERSION__';
const SHELL = /* stamped shell */ ['/'];
const CACHE = PREFIX + '-__BUILD_ID__';
self.addEventListener('install', event => {
  // The previous guest HTML can still be fresh in the browser's HTTP cache.
  const requests = SHELL.map(url => url === '/' ? new Request(url, { cache: 'reload' }) : url);
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(requests)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('milvayo-assets-') && key !== CACHE)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin ||
      req.headers.has('authorization') || !SHELL.includes(url.pathname + url.search)) return;
  event.respondWith(caches.open(CACHE).then(cache => cache.match(req)).then(hit => hit || fetch(req)));
});
