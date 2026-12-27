/* ArtDeck · service worker: funciona sin conexión y recibe avisos push.
 * VERSION y PRECACHE los rellena scripts/prepare-pages.js al generar la web. */
const VERSION = "8d56616ae36d";
const PRECACHE = ["apple-touch-icon.png","assets/assets/logo-mark-clear.f7ed7a1eeb2bfb600cb60728b32aae06.png","assets/assets/logo-mark.a68c681898bcc6670fcb3e74db1fdfd5.png","assets/nm/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.b4eb097d35f44ed943676fd56f6bdc51.ttf","assets/nm/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png","assets/nm/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png","assets/nm/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png","assets/nm/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png","assets/nm/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png","assets/nm/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png","assets/nm/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@3x.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@4x.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@2x.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@3x.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@4x.png","assets/nm/expo-router/assets/react-navigation/elements/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png","assets/nm/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png","assets/nm/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png","expo/static/js/web/[id]-10d7322b6e9e9fa5e454f4fac82d58e6.js","expo/static/js/web/[id]-78a5f68d11315eb78f178526f82229bd.js","expo/static/js/web/[id]-dbf2b73783f67196d8e8a7ed3a3d0e8d.js","expo/static/js/web/[id]-f8f8bef7c89d20b174098af3955aee00.js","expo/static/js/web/ajustes-49fe29f5581c0c754eb849b9eb2bd43d.js","expo/static/js/web/alertas-f62244ecd0dee83e43d90d8e33b0a201.js","expo/static/js/web/asistente-ed7a9d6171ef47ff34ab91c61c863a54.js","expo/static/js/web/autenticidad-8d37982387ce061a33d83a48be3afe58.js","expo/static/js/web/catalogo-4f0df8876bf70514bd17e00e78df0200.js","expo/static/js/web/coleccion-ef3dde62e21ff31cfe6425c22a68c2cf.js","expo/static/js/web/deseos-262685a8c63dea40c453971a42c27cc3.js","expo/static/js/web/entry-a0105d977cfc553e967d46260a7ee088.js","expo/static/js/web/escanear-813f30b4ba0cb50ac4725b189f4ac688.js","expo/static/js/web/ganancias-c0159249735d4ec2a648abfffe92a7bf.js","expo/static/js/web/gradear-5f2b1b6fad672e08481dc010e827c001.js","expo/static/js/web/index-8d44b8586904e9ef9765b7b57da368c9.js","expo/static/js/web/index-922070b80a983bb1d371db2fb5021ae9.js","expo/static/js/web/informe-9c89fcbf718447a9086dc80c7ca752d8.js","expo/static/js/web/mercado-76dca8e9dfa4ed75c8e09bd4f3d33538.js","expo/static/js/web/movimientos-a66206553e4fa3999dbdc7a468b943e8.js","expo/static/js/web/oferta-11a5627ebcf697f8bcb7599233a0ca3a.js","expo/static/js/web/pregradeo-46e930a40af18b29ffbb4d766d2bf294.js","expo/static/js/web/r-common-75a333bad7fd7df6581fe36e287e9a60.js","expo/static/js/web/r-expo-metro-runtime-6e3724ee93cf01d4fc4eda69f1d718fc.js","expo/static/js/web/r-layout-0b5936f38c1feb681189b371c719ceed.js","expo/static/js/web/r-layout-61162015c5cfae98d417937e7c560181.js","expo/static/js/web/sellado-2cff46fe8e5e376a0f97db7a78dccf7f.js","favicon.ico","favicon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","manifest.webmanifest","metadata.json"];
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
