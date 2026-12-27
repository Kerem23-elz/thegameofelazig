// Dev-only pass-through worker: satisfies the installability check without caching anything (keeps HMR intact).
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})
