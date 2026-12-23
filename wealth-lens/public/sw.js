/* Keeps the app usable offline. Pages: network first. Build files never change once published, so cache first. */
const CACHE = "wealth-lens-v1";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/icon.svg", "/icon-192.png", "/manifest.webmanifest"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
/* Files loaded before this worker took control are handed over by the page. */
self.addEventListener("message", (e) => { if (Array.isArray(e.data?.cache)) e.waitUntil(caches.open(CACHE).then(async (c) => { for (const u of e.data.cache) if (new URL(u).origin === location.origin && !(await c.match(u))) await c.add(u).catch(() => {}); })); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (e.request.mode === "navigate") { e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put("/", c))); } return r; }).catch(() => caches.match("/"))); return; }
  if (u.pathname.startsWith("/_next/static/") || /\.(svg|png|woff2|webmanifest)$/.test(u.pathname)) e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(e.request, c))); } return r; })));
});
