/* 앱 파일과 데이터만 저장한다. 외부 지도 타일은 저장하지 않는다(지도 서버 정책 준수). */
const CACHE = "eatmap-v3";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("eatmap-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.includes("/api/") || u.pathname.includes("/media/")) return; // 회원 정보와 큰 영상은 저장하지 않는다
  const put = (r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(e.request, c))); } return r; };
  // 이름에 해시가 있는 파일은 캐시 우선, 나머지는 새 버전을 먼저 받고 끊기면 캐시를 쓴다.
  if (u.pathname.includes("/assets/")) e.respondWith(caches.match(e.request).then((m) => m || fetch(e.request).then(put)));
  else e.respondWith(fetch(e.request).then(put).catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || (e.request.mode === "navigate" ? caches.match(new URL("./", location).href) : undefined) || Response.error())));
});
