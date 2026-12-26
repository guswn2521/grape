const { build, files } = self.offlineManifest;
const home = self.registration.scope;
const prefix = "one-grape:" + home + ":";
const version = prefix + build;
const assets = new Set(files.map((file) => new URL(file, home).href));

self.addEventListener("install", (event) => {
  // Keep the previous version available if any new file fails to download.
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await cache.addAll([...assets].map((url) => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(prefix) && key !== version)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.search = "";
  if (request.mode === "navigate" && (url.href === home || url.href === home + "index.html")) {
    // Let online visitors see the latest deployment immediately.
    event.respondWith(fetch(request).catch(async () =>
      (await caches.match(home, { cacheName: version })) || Response.error()
    ));
  } else if (url.href !== home && assets.has(url.href)) {
    event.respondWith(caches.match(url.href, { cacheName: version })
      .then((cached) => cached || fetch(request)));
  }
});
