/* Keeps a copy of the studio's own pages, so that a playtest can be logged where there is no connection. */
const COPY = 'studio-pages';
const PAGE = '/studio';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('message', (event) => {
  const files = event.data?.keep;
  if (!Array.isArray(files)) return;
  event.waitUntil(
    (async () => {
      const copy = await caches.open(COPY);
      const wanted = [PAGE, ...files].map((file) => new URL(file, self.location.origin).href);
      // Files of an older build are of no use to this one.
      for (const old of await copy.keys()) if (!wanted.includes(old.url)) await copy.delete(old);
      await Promise.all(wanted.map((file) => copy.add(file).catch(() => {})));
    })(),
  );
});

/** The server always comes first. The copy is only for when it does not answer. */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin || pathname.startsWith('/api/')) return;
  const kept = request.mode === 'navigate' ? PAGE : request.url;
  event.respondWith(
    fetch(request).catch(async () => {
      const copy = await caches.open(COPY);
      return (await copy.match(kept)) ?? Response.error();
    }),
  );
});
