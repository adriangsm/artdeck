/* ArtDeck · service worker: funciona sin conexión y recibe avisos push.
 * VERSION y PRECACHE los rellena scripts/prepare-pages.js al generar la web. */
const VERSION = '__VERSION__';
const PRECACHE = self.__PRECACHE || [];
const SHELL = `artdeck-shell-${VERSION}`;
const DATA = 'artdeck-data-v1';
const IMAGES = 'artdeck-img-v1';
const OCR = 'artdeck-ocr-v1';
const ART = 'artdeck-art-v1';
const BASE = '/artdeck/';
const MAX_DATA = 600;
const MAX_IMAGES = 1500;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(PRECACHE.map((p) => BASE + p)))
      .catch(() => undefined),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith('artdeck-shell-') && k !== SHELL) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

// La app pide activar la versión nueva cuando el usuario pulsa «Actualizar».
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

/** Primero la red (con límite de tiempo) y, si no hay, lo guardado. */
async function networkFirst(req, cacheName, ms, max) {
  const cache = await caches.open(cacheName);
  try {
    const res = await Promise.race([fetch(req), timeout(ms)]);
    if (res && res.ok) {
      cache.put(req, res.clone()).then(() => trim(cacheName, max));
    }
    return res;
  } catch {
    const hit = await cache.match(req);
    if (hit) return hit;
    throw new Error('sin conexión');
  }
}

/** Primero lo guardado; si no está, la red (y se guarda). */
async function cacheFirst(req, cacheName, max) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).then(() => max && trim(cacheName, max));
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Pantallas de la app: red primero; sin conexión, la app guardada.
  if (req.mode === 'navigate' && url.origin === self.location.origin && url.pathname.startsWith(BASE)) {
    event.respondWith(
      (async () => {
        try {
          return await Promise.race([fetch(req), timeout(4000)]);
        } catch {
          const c = await caches.open(SHELL);
          return (await c.match(BASE + 'index.html')) || (await c.match(BASE)) || Response.error();
        }
      })(),
    );
    return;
  }

  if (url.origin === self.location.origin && url.pathname.startsWith(BASE)) {
    // El lector de texto pesa varios megas: se guarda la primera vez que se usa.
    if (url.pathname.startsWith(BASE + 'ocr/')) return event.respondWith(cacheFirst(req, OCR));
    // Índice de ilustraciones (unos 3 MB, con la versión en el nombre): igual.
    if (url.pathname.startsWith(BASE + 'art/')) return event.respondWith(cacheFirst(req, ART));
    if (url.pathname === BASE + 'sw.js') return;
    // Código de la app (con nombre único por versión): primero lo guardado.
    return event.respondWith(cacheFirst(req, SHELL));
  }

  // Catálogo y precios de TCGdex: lo último de la red; sin conexión, lo guardado.
  if (url.hostname === 'api.tcgdex.net') return event.respondWith(networkFirst(req, DATA, 6000, MAX_DATA));
  // Imágenes de cartas: no cambian, se guardan.
  if (
    url.hostname === 'assets.tcgdex.net' ||
    url.hostname === 'images.pokemontcg.io' ||
    url.hostname === 'images.scrydex.com' ||
    url.hostname === 'tcgplayer-cdn.tcgplayer.com' ||
    url.pathname.startsWith('/media/static/Card_Images/')
  ) {
    return event.respondWith(cacheFirst(req, IMAGES, MAX_IMAGES));
  }
  // One Piece y tu servidor (precios por idioma, gradeadas): red primero, guardado si no hay.
  if (
    url.hostname === 'optcgapi.com' ||
    (url.hostname.endsWith('.workers.dev') && !url.pathname.startsWith('/push/') && !url.pathname.startsWith('/ia/'))
  ) {
    return event.respondWith(networkFirst(req, DATA, 8000, MAX_DATA));
  }
});

// --- Avisos push -------------------------------------------------------------

self.addEventListener('push', (event) => {
  let msg = { title: 'ArtDeck', body: 'Tienes un aviso de precio.', url: BASE };
  try {
    if (event.data) msg = { ...msg, ...event.data.json() };
  } catch {
    /* aviso sin formato: usamos el texto por defecto */
  }
  const url = typeof msg.url === 'string' && msg.url.startsWith(BASE) ? msg.url : BASE;
  event.waitUntil(
    self.registration.showNotification(String(msg.title).slice(0, 80), {
      body: String(msg.body).slice(0, 400),
      icon: BASE + 'icons/icon-192.png',
      badge: BASE + 'icons/icon-192.png',
      tag: 'artdeck-precios',
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || BASE;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of all) {
        if (c.url.includes(BASE) && 'focus' in c) {
          await c.focus();
          if ('navigate' in c) await c.navigate(url).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
