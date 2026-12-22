// Guarda los archivos de la app para que abra aunque no haya señal. Los datos nunca se guardan aquí.
const CACHE = "pipajunta-__VERSION__";
const ARCHIVOS = __ARCHIVOS__;

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => k.startsWith("pipajunta-") && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/v/")) {
    e.respondWith(caches.match(e.request).then((r) => r ?? fetch(e.request)));
  } else if (e.request.mode === "navigate" && !/^\/(api|unirse)\//.test(url.pathname)) {
    e.respondWith(fetch(e.request).catch(() => caches.match("/")));
  }
});

// Al tocar un aviso se regresa a la pestaña de la demo.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((v) => (v[0] ? v[0].focus() : self.clients.openWindow("/viaje"))));
});
