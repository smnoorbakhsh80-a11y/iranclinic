"use strict";
// نصب روی گوشی: فقط فایل‌های ثابتِ نسخه‌دار (اسکریپت و استایل با ?v=، فونت، آیکون) نگه داشته می‌شوند تا باز شدن سریع‌تر شود.
// صفحهٔ اصلی، /api و هر دادهٔ بیمار هرگز ذخیره نمی‌شود و همیشه از سرور می‌آید.
const CACHE = "portal-static-v2";
const isStatic = url => url.origin === self.location.origin && !url.pathname.startsWith("/api/") &&
  ((/\.(js|css)$/.test(url.pathname) && url.searchParams.has("v")) || /^\/(fonts|icons)\//.test(url.pathname));
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url); if (!isStatic(url)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(e.request); if (hit) return hit;
    const r = await fetch(e.request);
    if (r.ok) {
      // نسخه‌های قدیمی همین فایل (همان مسیر با ?v= دیگر) پاک می‌شوند تا کش بزرگ نشود.
      for (const old of await c.keys()) { const u = new URL(old.url); if (u.pathname === url.pathname && u.search !== url.search) await c.delete(old); }
      await c.put(e.request, r.clone());
    }
    return r;
  })());
});
