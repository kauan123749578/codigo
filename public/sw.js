/* ZayonOTP — notificações de estoque no celular */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "STOCK_NOTIFY") return;

  event.waitUntil(
    self.registration.showNotification(data.title || "ZayonOTP", {
      body: data.body || "",
      tag: data.tag || "mf-stock",
      icon: "/zayon-logo.png",
      badge: "/zayon-logo.png",
      data: { url: data.url || "/app/comprar" },
      renotify: true,
    })
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "ZayonOTP", {
      body: data.body || "",
      tag: data.tag || undefined,
      icon: "/zayon-logo.png",
      badge: "/zayon-logo.png",
      data: { url: data.url || "/app" },
      renotify: Boolean(data.tag),
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/app/comprar";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
