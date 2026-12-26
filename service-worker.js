const CACHE_NAME = "dalzon-enterprise-v6";
const OFFLINE_URL = "/offline.html",
  "/dalzon-assistant.js";

const CORE_ASSETS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/favicon.svg",
  "/offline.html"
];

/* Installation */
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

/* Activation + nettoyage des anciennes versions */
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(cacheNames => Promise.all(
      cacheNames
        .filter(name => name !== CACHE_NAME)
        .map(name => caches.delete(name))
    )).then(() => self.clients.claim())
  );
});

/* Gestion des requêtes */
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  const requestURL = new URL(event.request.url);
  if (requestURL.origin !== self.location.origin) return;

  /* La configuration Supabase doit toujours venir du serveur, jamais d'un ancien cache. */
  if (requestURL.pathname === "/supabase-config.js") {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .catch(() => new Response(
          "/* Configuration Supabase indisponible : connexion Internet requise. */",
          { status: 503, headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store" } }
        ))
    );
    return;
  }

  /* Navigation : réseau d'abord, puis cache, puis page hors ligne. */
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then(cached => cached || caches.match(OFFLINE_URL)))
    );
    return;
  }

  /* Autres fichiers : cache d'abord, puis réseau. */
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        if (response && response.status === 200 && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => caches.match(OFFLINE_URL));
    })
  );
});