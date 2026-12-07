/* eslint-disable no-restricted-globals */
const CACHE_NAME = "vynora-shell-v2";
const DATA_CACHE = "vynora-data-v2";

const SHELL_ASSETS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/favicon.svg",
  "/favicon.ico",
  "/logo192.png",
  "/logo512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== DATA_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache WebSocket, Socket.IO polling, or Webpack HMR hot-update files.
  if (
    url.pathname.startsWith("/socket.io") ||
    url.pathname.includes(".hot-update.")
  ) {
    return;
  }

  // Cache read-only conversation/profile APIs network-first for offline viewing.
  if (url.pathname.startsWith("/api/")) {
    if (
      url.pathname.startsWith("/api/conversations") ||
      url.pathname === "/api/auth/me" ||
      url.pathname === "/api/notifications"
    ) {
      event.respondWith(
        fetch(request)
          .then((res) => {
            if (res.ok) {
              const clone = res.clone();
              caches.open(DATA_CACHE).then((c) => c.put(request, clone));
            }
            return res;
          })
          .catch(() => caches.match(request)),
      );
    }
    return;
  }

  // SPA navigation: network-first, fall back to cached index.html offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("/index.html")),
    );
    return;
  }

  // Bundles (JS/CSS): network-first so dev/updates are always fresh, falling back to cache offline.
  if (url.pathname.endsWith(".js") || url.pathname.endsWith(".css")) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok && !url.pathname.endsWith("/bundle.js")) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, clone));
          }
          return res;
        })
        .catch(() => caches.match(request)),
    );
    return;
  }

  // Static images/icons/fonts: cache-first with background refresh.
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    }),
  );
});

self.addEventListener("push", (event) => {
  let payload = { title: "Vynora", body: "You have a new notification." };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    if (event.data) payload.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || "Vynora", {
      body: payload.body,
      icon: "/logo192.png",
      badge: "/logo192.png",
      data: payload,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) return client.focus();
      }
      return self.clients.openWindow("/chat");
    }),
  );
});
