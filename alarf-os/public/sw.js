// Shows the nightly reminder and opens the app when it is tapped. It keeps no copies of pages.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* an empty message still has to show something */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(m.title || "Al-Arf OS", { body: m.body || "Open the app to see your records.", icon: "/app-192.png", badge: "/app-192.png", tag: "reminder", data: { url: m.url || "/" } }),
    self.navigator.setAppBadge && typeof m.count === "number" ? self.navigator.setAppBadge(m.count).catch(() => {}) : null,
  ]));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (all) => {
    const open = all.find((c) => new URL(c.url).origin === url.origin);
    if (!open) return self.clients.openWindow(url.href);
    await open.focus(); return open.navigate(url.href).catch(() => self.clients.openWindow(url.href));
  }));
});
