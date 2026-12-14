// Nodra Service Worker: macht die App offline startbar.
// Statischer Export: beim Installieren werden die Startseite und alle ihre Dateien vorab geladen.
const VERSION = "nodra-0.13.15";
const CORE = ["/", "/icon.svg", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png"];

async function precache() {
  const cache = await caches.open(VERSION);
  await cache.addAll(CORE);
  const html = await (await cache.match("/")).text();
  const assets = new Set(html.match(/\/_next\/static\/[^"'\\\s)<>]+/g) ?? []);
  const extra = new Set();
  for (const url of assets) {
    try {
      await cache.add(url);
      if (url.endsWith(".css")) {
        const css = await (await cache.match(url)).text();
        for (const m of css.matchAll(/url\(([^)]+)\)/g)) {
          const ref = m[1].replace(/["']/g, "");
          if (ref.startsWith("/_next/")) extra.add(ref);
          else if (ref.startsWith("../")) extra.add("/_next/static/" + ref.replace(/^(\.\.\/)+/, ""));
        }
      }
    } catch {}
  }
  for (const url of extra) {
    try {
      await cache.add(url);
    } catch {}
  }
}

self.addEventListener("install", (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Seitenaufrufe: erst Netz (aktuelle Version), ohne Netz die gespeicherte Startseite
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          void caches.open(VERSION).then((c) => c.put("/", copy));
          return res;
        })
        .catch(() => caches.match("/").then((r) => r ?? Response.error())),
    );
    return;
  }

  // Dateien: erst Speicher, sonst Netz und merken
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ??
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            void caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
