const CACHE_NAME = "diepcustom-offline-v1-v4";
const ASSET_PATHS = [
    "./index.html",
    "./offline.js",
    "./offline/OfflineEntry.mjs",
    "./manifest.webmanifest",
    "./offline-icon.svg"
];
const assetUrl = path => new URL(path, self.registration.scope).href;

self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(ASSET_PATHS.map(assetUrl)))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET") return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    event.respondWith(
        caches.match(request).then(cached => {
            if (cached) return cached;
            return fetch(request).then(response => {
                if (response.ok && (url.pathname.endsWith("/index.html") || url.pathname.endsWith("/offline.js") || url.pathname.includes("/offline/"))) {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
                }
                return response;
            }).catch(() => {
                if (request.mode === "navigate") return caches.match(assetUrl("./index.html"));
                throw new Error("Offline asset is not cached");
            });
        })
    );
});
