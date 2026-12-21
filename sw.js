/* Service worker del panel Shell's Bread — San Isidro.
   Objetivo doble: permitir instalar el panel como app y que siga abriendo sin internet.
   REGLA IMPORTANTE: las páginas (HTML) van SIEMPRE primero a la red. Así, cuando subes
   una versión nueva a GitHub, el personal la ve enseguida; la copia guardada solo se usa
   si no hay conexión. Las imágenes sí se sirven de la copia para que cargue rápido. */

const VERSION = 'shells-sanisidro-v1';
const CACHE    = VERSION;

// Lo mínimo para que el panel abra sin internet.
const ESENCIALES = [
  '/admin.html',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/log.png',
  '/logtiket.png',
  '/qrred.png'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // Uno por uno: si un archivo falta, no se cae la instalación completa.
    await Promise.all(ESENCIALES.map(u => c.add(u).catch(err => console.warn('[sw] no se guardó', u, err))));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const viejas = (await caches.keys()).filter(k => k.startsWith('shells-') && k !== CACHE);
    await Promise.all(viejas.map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // nunca tocar escrituras
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;        // Firebase, Tailwind, fuentes: directo a la red

  const esPagina = req.mode === 'navigate' ||
                   (req.headers.get('accept') || '').includes('text/html');

  if (esPagina) {
    // Red primero: la versión recién subida gana siempre.
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        const c = await caches.open(CACHE);
        c.put(req, r.clone());
        return r;
      } catch (_) {
        return (await caches.match(req)) || (await caches.match('/admin.html')) ||
               new Response('<h1>Sin conexión</h1><p>Abre el panel una vez con internet.</p>',
                            { headers: { 'content-type': 'text/html;charset=utf-8' } });
      }
    })());
    return;
  }

  // Imágenes y demás: copia primero, y de paso se refresca en segundo plano.
  e.respondWith((async () => {
    const guardada = await caches.match(req);
    const red = fetch(req).then(r => {
      if (r && r.status === 200) caches.open(CACHE).then(c => c.put(req, r.clone()));
      return r;
    }).catch(() => null);
    return guardada || (await red) || new Response('', { status: 504 });
  })());
});
