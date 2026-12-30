/* Bewaart het dashboard op de tablet, zodat het ook zonder internet opent.
   Altijd eerst de versie van internet; lukt dat niet (of duurt het te lang), dan de bewaarde versie.
   Alleen de pagina zelf wordt bewaard: Homey, agenda, weer en camera gaan hier niet langs. */
const CACHE = 'thuis-dashboard', ROOT = new URL('./', self.registration.scope).href;
const good = async r => r && r.ok && !r.redirected && /var APP_VER = '/.test(await r.clone().text());   // geen foutpagina of wifi-inlogpagina bewaren
async function keep(r) { if (await good(r)) { const c = await caches.open(CACHE); await c.put(ROOT, r.clone()); return true; } return false; }

self.addEventListener('install', e => e.waitUntil((async () => {
  if (!await keep(await fetch(ROOT, { cache: 'reload' }))) throw new Error('dashboard niet opgehaald');
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.mode !== 'navigate' || ![ROOT, ROOT + 'index.html'].includes(u.origin + u.pathname)) return;
  const net = fetch(e.request).then(async r => { await keep(r).catch(() => {}); return r; });
  e.waitUntil(net.catch(() => {}));
  e.respondWith((async () => {
    const saved = await caches.open(CACHE).then(c => c.match(ROOT)).catch(() => null);
    if (!saved) return net;
    const r = await Promise.race([net.catch(() => null), new Promise(ok => setTimeout(ok, 5000, null))]);
    return r && (r.ok || r.type === 'opaqueredirect') ? r : saved;
  })());
});
