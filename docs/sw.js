/* ArtDeck · service worker: funciona sin conexión y recibe avisos push.
 * VERSION y PRECACHE los rellena scripts/prepare-pages.js al generar la web. */
const VERSION = "89d1d29bf755";
const PRECACHE = ["apple-touch-icon.png","assets/assets/logo-mark-clear.f7ed7a1eeb2bfb600cb60728b32aae06.png","assets/assets/logo-mark.a68c681898bcc6670fcb3e74db1fdfd5.png","assets/nm/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.b4eb097d35f44ed943676fd56f6bdc51.ttf","assets/nm/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png","assets/nm/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png","assets/nm/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png","assets/nm/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png","assets/nm/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png","assets/nm/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png","assets/nm/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@2x.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@3x.png","assets/nm/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55@4x.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@2x.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@3x.png","assets/nm/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7@4x.png","assets/nm/expo-router/assets/react-navigation/elements/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png","assets/nm/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png","assets/nm/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png","expo/static/js/web/[id]-1bdec3340743515297a51d0c111656c5.js","expo/static/js/web/[id]-6e0d623707f0908119fe2b293f8deb1b.js","expo/static/js/web/[id]-8e444881aa7f5a02589df4bafe5b5f30.js","expo/static/js/web/[id]-9396ff5cba72e58548ac62bf9a499523.js","expo/static/js/web/[id]-a660d166a3d89b46ea7630a32be36f80.js","expo/static/js/web/ajustes-df904abf5d2ec0f1cbfabc1151d0e29d.js","expo/static/js/web/alertas-a2ec2ee6fffae509bad73344b4c00e5f.js","expo/static/js/web/anuncio-a065c55a0fda64a2a523d9d23a19c9c8.js","expo/static/js/web/asistente-33260e39e8d2d5cebe5ea616fb18f652.js","expo/static/js/web/autenticidad-7e29900fe2b2c32e98d130e8954904d3.js","expo/static/js/web/buscar-c70c1a42dde16355b9b519bfb78b2b87.js","expo/static/js/web/catalogo-f1b9aa2170559578c87a4ae6b46dfd25.js","expo/static/js/web/coleccion-5ae72c2d08a4d0e39d0a5fd2ba1f5678.js","expo/static/js/web/deseos-37d72d0b8d9dcca041895032ea6fc15b.js","expo/static/js/web/entry-973f6fe497eac0cdea487abffaad85e8.js","expo/static/js/web/escaner-466bf6d2aa2e972b1116b109ad006726.js","expo/static/js/web/escaparate-05235d8efe20f0ef81b479634e4fb68d.js","expo/static/js/web/feria-0e134f8c63d8954a0270b34f7631c681.js","expo/static/js/web/ganancias-ed3b13b3b0b6ebf145720aeb32247e91.js","expo/static/js/web/gradear-73719ec6661431305f1ba76702b80460.js","expo/static/js/web/ia-9dbb8bdc3915e98935c6e3192767d19b.js","expo/static/js/web/index-6203567e65f213ba646d256473457973.js","expo/static/js/web/index-a25366575acebbfbc4bd0e5159536ff4.js","expo/static/js/web/index-ce2eb78426b4a9333c37c3117b350b66.js","expo/static/js/web/informe-4bfa0f744e1ed187eacdb99f91e0214e.js","expo/static/js/web/lanzamientos-edabbb3b341538aa941a9681c6dbe7d1.js","expo/static/js/web/mercado-47b5227af5c2f43656702c4ec622f052.js","expo/static/js/web/movimientos-393ff62a4a49a0ba2aa1a5aa3b3ecdc6.js","expo/static/js/web/objetivos-90c5844d59d5ed98fe2986455ed5f0c9.js","expo/static/js/web/oferta-8aa9bdd4d73ae5a26b80f237ce439f62.js","expo/static/js/web/pregradeo-7067136dbfccf6dfeee9b763c54e89cd.js","expo/static/js/web/r-common-af2c71328c73edec2befff041f5a0184.js","expo/static/js/web/r-expo-metro-runtime-6e3724ee93cf01d4fc4eda69f1d718fc.js","expo/static/js/web/r-layout-18bf884a52c37a7e7337627fcaf54096.js","expo/static/js/web/r-layout-cd2541b9e8325c7e55012577a05a0baf.js","favicon.ico","favicon.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","manifest.webmanifest","metadata.json"];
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
