// Service worker scanner gate (scope /scanner).
//  - /_next/static/* : cache-first (berkas ber-hash, aman disimpan lama)
//  - halaman /scanner*: network-first, fallback cache → aplikasi tetap terbuka saat offline
//  - /api/*          : tidak pernah di-cache (data tiket hanya di IndexedDB terenkripsi)
//  - pesan "precache": halaman mengirim daftar berkas JS/CSS/font yang sudah dimuat → langsung disimpan.
//    Tanpa ini, berkas yang dimuat pada kunjungan PERTAMA (sebelum SW aktif) tidak ikut tersimpan, dan
//    aplikasi bisa kosong saat dibuka offline begitu cache HTTP browser kedaluwarsa.
const VERSION = "scanner-v2";
const SHELL = ["/scanner", "/scanner/login", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {}))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      // Hanya cache milik scanner — cache situs peserta (site-*) bukan urusan SW ini.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("scanner-") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.type !== "precache" || !Array.isArray(d.urls)) return;
  const urls = d.urls.filter((u) => {
    try {
      const p = new URL(u, self.location.origin);
      return p.origin === self.location.origin && (p.pathname.startsWith("/_next/static/") || p.pathname.startsWith("/scanner") || p.pathname.startsWith("/icons/"));
    } catch {
      return false;
    }
  });
  event.waitUntil(
    caches.open(VERSION).then(async (c) => {
      let ok = 0;
      await Promise.all(
        urls.map(async (u) => {
          if (await c.match(u)) return ok++;
          try {
            const res = await fetch(u, { credentials: "same-origin" });
            if (res.ok) {
              await c.put(u, res);
              ok++;
            }
          } catch {}
        }),
      );
      event.source?.postMessage({ type: "precached", ok, total: urls.length });
    }),
  );
});

async function cacheFirst(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function networkFirst(req, fallbackUrl) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") cache.put(req, res.clone());
    return res;
  } catch (e) {
    const hit = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
    if (hit) return hit;
    if (fallbackUrl) {
      const fb = await cache.match(fallbackUrl);
      if (fb) return fb;
    }
    throw e;
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if (url.pathname.startsWith("/scanner")) {
    event.respondWith(networkFirst(req, req.mode === "navigate" ? "/scanner" : undefined));
    return;
  }
  if (url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest" || url.pathname.startsWith("/_next/")) {
    event.respondWith(networkFirst(req));
  }
});
