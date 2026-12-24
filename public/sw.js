// Gemmer appen og de seneste tilbud på telefonen, så indkøbslisten kan ses uden forbindelse til computeren.
// Nettet bruges altid først. Det gemte vises kun, når der ikke kommer svar inden for 4 sekunder.
const CACHE = 'studiemad-2';
const FILES = ['./', 'app.js', 'style.css', 'manifest.json', 'icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function answer(event) {
  const { request } = event;
  const cache = await caches.open(CACHE);
  const network = fetch(request).then(async (res) => {
    if (res.ok) {
      // Kun det seneste sæt tilbud gemmes
      if (request.url.includes('/api/offers')) for (const old of await cache.keys()) if (old.url.includes('/api/offers') && old.url !== request.url) await cache.delete(old);
      await cache.put(request, res.clone());
    }
    return res;
  });
  event.waitUntil(network.catch(() => {}));
  const slow = new Promise((resolve) => setTimeout(resolve, 4000));
  const res = await Promise.race([network.catch(() => null), slow]);
  // En proxyfejl (502-504) betyder, at appen på computeren ikke kører
  if (res && res.status < 502) return res;
  const saved = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
  if (!saved) return res ?? network;
  const headers = new Headers(saved.headers);
  headers.set('X-Gemt', '1');
  return new Response(await saved.blob(), { status: saved.status, headers });
}

self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET' && !e.request.url.endsWith('/api/push') && new URL(e.request.url).origin === location.origin) e.respondWith(answer(e));
});

self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data.json(); } catch { /* vis standardteksten */ }
  e.waitUntil(self.registration.showNotification(data.title ?? 'Studiemad', { body: data.body ?? '', icon: 'icon.png', data: { url: data.url ?? './' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (open) => {
    if (!open.length) return self.clients.openWindow(url);
    await open[0].navigate(url).catch(() => {});
    return open[0].focus();
  }));
});
