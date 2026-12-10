/* True Bearing service worker — cache name MUST match APP_VERSION in app.js (TEST v1) */
const CACHE = 'truebearing-TEST-v1';
const SHELL = ['./', './index.html', './app.js', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // one by one: addAll is all-or-nothing and would hide a single missing file
    for (const url of SHELL) {
      try { await c.add(new Request(url, { cache: 'reload' })); } catch (err) { console.warn('[sw] not cached:', url, err); }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const family = CACHE.replace(/\d+$/, '');   // 'truebearing-v' (live) or 'truebearing-TEST-v' (test): never touch the other copy
    for (const k of await caches.keys()) if (k !== CACHE && k.startsWith(family)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never cache the database, sign-in or server functions
  if (url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('googleapis.com') && !url.hostname.startsWith('fonts')) return;
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cached = await caches.match('./index.html');
      if (cached) return cached;
      try { return await fetch(req); } catch { return new Response('<h1>Offline</h1><p>Open True Bearing once with signal so it can save itself on your phone.</p>', { headers: { 'Content-Type': 'text/html' } }); }
    })());
    return;
  }
  e.respondWith((async () => {
    const cached = await caches.match(req);
    if (cached) return cached;
    try {
      const res = await fetch(req);
      // keep Google Fonts for offline use
      if (res.ok && (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com')) {
        const c = await caches.open(CACHE); c.put(req, res.clone());
      }
      return res;
    } catch {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});

/* ---- Lock-screen reminders ---- */
self.addEventListener('push', e => {
  let msg = { title: 'True Bearing', body: 'Open the app to see what needs doing.', tag: 'tb', url: './#today' };
  try { if (e.data) msg = { ...msg, ...e.data.json() }; } catch { /* always show something */ }
  e.waitUntil(self.registration.showNotification(msg.title, {
    body: msg.body, tag: msg.tag, renotify: true, icon: './icon-192.png', badge: './icon-192.png', data: { url: msg.url }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if (c.url.startsWith(self.registration.scope)) { await c.focus(); c.navigate(target); return; } }
    await self.clients.openWindow(target);
  })());
});
