const shell = "kuule-page-__VERSION__";
const files = __FILES__;
const root = self.registration.scope;
const known = new Set(files.map((f) => root + f));
self.oninstall = (event) =>
  event.waitUntil(
    caches
      .open(shell)
      .then((cache) =>
        cache.addAll(
          files.map((f) => new Request(root + f, { cache: "reload" })),
        ),
      ),
  );
self.onactivate = (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("kuule-page-") && key !== shell)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  );
self.onfetch = (event) => {
  if (event.request.method !== "GET") return;
  let url = event.request.url.split("?")[0];
  if (url === root) url += "index.html";
  if (known.has(url))
    event.respondWith(
      caches
        .open(shell)
        .then(
          async (cache) => (await cache.match(url)) ?? fetch(event.request),
        ),
    );
};
