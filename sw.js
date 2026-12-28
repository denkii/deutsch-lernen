// Always tries the network first, so updates show at once; the saved copy is for being offline.
const CACHE = 'deutsch-lernen-5'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('deutsch-lernen-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())))
// The daily reminder. A tap opens the app at the ten minutes for today.
self.addEventListener('push', e => {
  let d = {}
  try { d = e.data.json() } catch { /* an empty message still says hello */ }
  e.waitUntil(self.registration.showNotification(d.title || 'D Learning', { body: d.body || 'Heute noch 5 Minuten Deutsch?', icon: 'icons/icon-192.png', tag: 'daily', lang: 'de', data: { url: d.url } }))
})
self.addEventListener('notificationclick', e => {
  e.notification.close()
  const hash = /^#\/[\w/-]*$/.test(e.notification.data?.url ?? '') ? e.notification.data.url : '#/today', url = self.registration.scope + hash
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async all => {
    const open = all.find(c => c.url.startsWith(self.registration.scope))
    if (!open) return self.clients.openWindow(url)
    await open.focus()
    return open.navigate(url).catch(() => {})
  }))
})
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  e.respondWith(fetch(e.request).then(res => {
    if (res.status === 200) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))) }
    return res
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? (e.request.mode === 'navigate' ? await caches.match('./') : null) ?? Response.error()))
})
