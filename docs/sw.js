/* ArtDeck · service worker: funciona sin conexión y recibe avisos push.
 * VERSION y PRECACHE los rellena scripts/prepare-pages.js al generar la web. */
const VERSION = "b9d22778450b";
const PRECACHE = ["apple-touch-icon.png","assets/assets/logo-mark-clear.f7ed7a1eeb2bfb600cb60728b32aae06.png","assets/assets/logo-mark.a68c681898bcc6670fcb3e74db1fdfd5.png","assets/nm/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.b4eb097d35f44ed943676fd56f6bdc51.ttf","assets/nm/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png","assets/nm/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png","assets/nm/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png","assets/nm/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png","assets/nm/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png","assets/nm/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png","assets/nm/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@3x.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@4x.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@2x.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@3x.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@4x.png","assets/nm/expo-router/assets/react-navigation/elements/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png","assets/nm/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png","assets/nm/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png","expo/static/js/web/[id]-0634c694c8dbefe1e6828ebdcc9c0a6f.js","expo/static/js/web/[id]-0f32697a365f2f3b4f212231cf5e0a4e.js","expo/static/js/web/[id]-270e91a75f43586c610b8208136661c0.js","expo/static/js/web/[id]-3fd1e6cc7f57523fd4333444b71f1090.js","expo/static/js/web/[id]-510d5cdd0e12ac3e95ce98768dfcfa1e.js","expo/static/js/web/[id]-f03ebbc7d0fb40ba320346a7b36f42ae.js","expo/static/js/web/[id]-f219ad43922abfb3c08be30a56ef4de9.js","expo/static/js/web/ajustes-c5ab4614d53176e7cbac77605b0e16ea.js","expo/static/js/web/alertas-e2119207b6717b16647aaa0409ee194e.js","expo/static/js/web/anuncio-d821eeb1d2558e2a1b85c0be15ed7a76.js","expo/static/js/web/asistente-8f66748dea5fe68a8444d3fcdec14eba.js","expo/static/js/web/autenticidad-5fbd6c054090a90ccda6ee9f5cdc6d12.js","expo/static/js/web/buscar-441cd77e98ba85e74cddb34d09e123cd.js","expo/static/js/web/buscar-5630393a3bb60f1343ae9cde257f46bf.js","expo/static/js/web/catalogo-0d28376412753dee6a2dd64678551367.js","expo/static/js/web/codigo-75872d2a323cbe717a825ed0818fdc18.js","expo/static/js/web/coleccion-ac00908ff2088e8507852c166342736e.js","expo/static/js/web/deseos-effefecc61eff6417902ca64a39524f9.js","expo/static/js/web/entry-6c03bfe69471adb38746b8c8b5140894.js","expo/static/js/web/escaner-e7f1c3965e82c8aa7526b928580298ee.js","expo/static/js/web/escaparate-9c04a90209878e3c76b5bd072931c584.js","expo/static/js/web/feria-c6b3f5125bf5f398ba38fe20e391b78c.js","expo/static/js/web/ganancias-22de6b5527693598c81306ba1fc30695.js","expo/static/js/web/gradear-01af1feed7640f9145a649a63f5199b2.js","expo/static/js/web/html2canvas-3a13d609599ce71a6a633a7c319835f7.js","expo/static/js/web/ia-631c42409303133d9bf11975caaee911.js","expo/static/js/web/index-0d1ba514cdd56ddf5384430cab90763f.js","expo/static/js/web/index-1faa43aeddc8b177784216b89af41d95.js","expo/static/js/web/index-403ea383b9d22b682239f1c5ead5ef60.js","expo/static/js/web/index-4d4519991e6e2a7c712370b7f90dedfd.js","expo/static/js/web/index-717d4c28f01c248fd745730ac8891170.js","expo/static/js/web/index-ceef983564c250de07d216e9eccb2ee5.js","expo/static/js/web/index-d6e905730b47e646712e82efc2ee1a13.js","expo/static/js/web/informe-c0df566e94fcf5009e208c458b48b53b.js","expo/static/js/web/informe-seguro-17363098def98d986dbd82277610fa6c.js","expo/static/js/web/jspdf.es-bd65d8ee53b97bb6c2289b801b723f36.js","expo/static/js/web/lanzamientos-ba12845560d27d7e16b360a9fa6a5b45.js","expo/static/js/web/mercado-75c12e8c4238302f8c2a5c3f3061e22f.js","expo/static/js/web/movimientos-864548911a2cc3d036d5414fac6780ea.js","expo/static/js/web/objetivos-8467024894c845c970b0b1b6e9dfade3.js","expo/static/js/web/oferta-031d8b1e2b8f8e84cc3a0c6c2af6807e.js","expo/static/js/web/personalizar-21c987d721e6be5c9a7c8a51e1a74040.js","expo/static/js/web/pregradeo-dc9541ddc205948690cc88054b2e79c3.js","expo/static/js/web/purify-4674b66b3dbec9a6a2e3700866c7987d.js","expo/static/js/web/r-common-a4cbeb0e004bae8de7ba9e6e391d7fe6.js","expo/static/js/web/r-expo-metro-runtime-6e3724ee93cf01d4fc4eda69f1d718fc.js","expo/static/js/web/r-layout-0b72a8305a5bb75f6ed09ba1bf2f9d03.js","expo/static/js/web/r-layout-531a35642d9dd727ce0a76f1163c86b5.js","favicon.ico","favicon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","manifest.webmanifest","metadata.json"];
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
