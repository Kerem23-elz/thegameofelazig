// Service worker: offline-capable, but always picks up new builds.
// - navigations: network first (fresh index.html), cache fallback
// - hashed /assets/*: cache first (immutable)
// - everything else (map data, icons): stale-while-revalidate
const V = 'elazig-v2'
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(['/play/', '/manifest.webmanifest', '/icons/icon-192.png'])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  const r = e.request
  if (r.method !== 'GET') return
  const u = new URL(r.url)
  if (u.origin !== location.origin) return
  if (u.pathname.startsWith('/trailer/') || r.headers.has('range')) return // big videos: let the network handle them
  if (u.pathname === '/admin' || u.pathname.startsWith('/admin/')) return // behind a login: never stored
  const put = (res) => { if (res.ok) { const c = res.clone(); caches.open(V).then((x) => x.put(r, c)) } return res }
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(put).catch(() => caches.match(r).then((m) => m || caches.match('/play/'))))
    return
  }
  if (u.pathname.includes('/assets/')) {
    e.respondWith(caches.match(r).then((m) => m || fetch(r).then(put)))
    return
  }
  e.respondWith(caches.match(r).then((m) => { const n = fetch(r).then(put).catch(() => m); return m || n }))
})
