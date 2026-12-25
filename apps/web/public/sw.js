// Minimal service worker: makes the app installable and caches the app shell.
// API/Firestore calls are never cached (data must always be live; punches are never queued offline).
const CACHE = "biglitz-shell-v23";
const SHELL = ["/", "/manifest.webmanifest", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // iOS home-screen apps go blank if the service worker caches scripts. Let the browser load those itself.
  if (req.destination === "script" || req.destination === "style" || url.pathname.startsWith("/assets/")) return;
  if (req.mode === "navigate") {
    // Network first so a new deploy is picked up; fall back to the cached shell.
    event.respondWith(fetch(req).catch(() => caches.match("/")));
    return;
  }
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
