// FILES and VERSION are generated from the production build.
const prefix = 'ministry:' + self.registration.scope + ':';
const cacheName = prefix + VERSION;
const entry = new URL('index.html', self.registration.scope).href;
const urls = new Set(FILES.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  // addAll commits atomically. An incomplete update never replaces the working cache.
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...urls].map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const previous = (await caches.keys()).filter(name => name.startsWith(prefix) && name !== cacheName);
    await Promise.all(previous.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data !== 'apply-update') return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.some(tab => tab.id !== event.source?.id && tab.url.startsWith(self.registration.scope))) {
      event.source?.postMessage('other-window');
      return;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Only the two entry URLs accept arbitrary query parameters (for example ?lang=ru).
  if (request.mode === 'navigate') url.search = '';
  const key = url.href === self.registration.scope ? entry : url.href;
  if (!urls.has(key)) return;
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(key)) || fetch(request)));
});
