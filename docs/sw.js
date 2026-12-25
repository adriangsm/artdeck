/* ArtDeck · service worker: funciona sin conexión y recibe avisos push.
 * VERSION y PRECACHE los rellena scripts/prepare-pages.js al generar la web. */
const VERSION = "eb2a4c34f33e";
const PRECACHE = ["apple-touch-icon.png","assets/assets/logo-mark-clear.f7ed7a1eeb2bfb600cb60728b32aae06.png","assets/assets/logo-mark.a68c681898bcc6670fcb3e74db1fdfd5.png","assets/nm/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.b4eb097d35f44ed943676fd56f6bdc51.ttf","assets/nm/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png","assets/nm/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png","assets/nm/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png","assets/nm/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png","assets/nm/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png","assets/nm/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png","assets/nm/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@3x.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@4x.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@2x.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@3x.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@4x.png","assets/nm/expo-router/assets/react-navigation/elements/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png","assets/nm/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png","assets/nm/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png","expo/static/js/web/[id]-0a9fa89d97f74ebf0d2106b7635d5336.js","expo/static/js/web/[id]-18a33d050a1296bdfd4bd2ce606c9d80.js","expo/static/js/web/[id]-19901eb7f5c92d3aab28b349c3881780.js","expo/static/js/web/[id]-ff33b0f7ac4f259ed6e6ede7c7c0186c.js","expo/static/js/web/ajustes-bfc3f83b299e70576d726384af7dadd0.js","expo/static/js/web/alertas-7ad679c5bd38b9f435a04e4339378301.js","expo/static/js/web/catalogo-02d1a541e7a774b64768c4edb95eaf3f.js","expo/static/js/web/coleccion-c90b1a3000e6bba74751a0d1a9665c74.js","expo/static/js/web/deseos-49dd0ef537a88704b712f7b8c259d761.js","expo/static/js/web/entry-614ff360934e760ce01ef77b3593a63f.js","expo/static/js/web/escanear-cf5636e327402355c2293bd5392d80d1.js","expo/static/js/web/gradear-e985caea761192d912341a9904497f45.js","expo/static/js/web/index-7fc09c2d64a3c2cee716d68a01ee0379.js","expo/static/js/web/index-8dd5f7ba2b4bd7c272fdecb3f9938153.js","expo/static/js/web/mercado-c412dca193b5591f5209584477c79cdd.js","expo/static/js/web/movimientos-5edd7d850a0b887d697366cbfc3343e8.js","expo/static/js/web/pregradeo-043b9ae545f4dd79735335d7a5f01e15.js","expo/static/js/web/r-common-5ac7264d525f24f0f7bdd37cd07da39c.js","expo/static/js/web/r-expo-metro-runtime-6e3724ee93cf01d4fc4eda69f1d718fc.js","expo/static/js/web/r-layout-e3349e173cd897deaa284841a9be9f28.js","expo/static/js/web/r-layout-e7f1d14a5799a883e3b76ad8c73390de.js","expo/static/js/web/sellado-52d52bba9122f8845f43833e014e3aea.js","favicon.ico","favicon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","manifest.webmanifest","metadata.json"];
const SHELL = `artdeck-shell-${VERSION}`;
const DATA = 'artdeck-data-v1';
const IMAGES = 'artdeck-img-v1';
const OCR = 'artdeck-ocr-v1';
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
