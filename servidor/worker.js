/**
 * ArtDeck · servidor de precios (Cloudflare Worker)
 *
 * Hace de intermediario seguro entre la app y los servicios externos:
 *  - Guarda en secreto la clave de PokemonPriceTracker (nunca llega al móvil ni a GitHub).
 *  - Solo atiende peticiones que vienen de tu web (ALLOWED_ORIGIN).
 *  - Solo permite las consultas que usa la app, con límites, para que nadie gaste tus créditos.
 *  - Guarda las respuestas en caché para ahorrar créditos y acelerar la app.
 *
 * Variables (Settings → Variables and Secrets):
 *  - PPT_API_KEY     (Secret) clave de https://www.pokemonpricetracker.com
 *  - ALLOWED_ORIGIN  (Text)   p. ej. https://tu-usuario.github.io
 */

const PPT_BASE = 'https://www.pokemonpricetracker.com/api/v2';
const PTCG_BASE = 'https://api.pokemontcg.io/v2';
const OPTCG_BASE = 'https://optcgapi.com/api';
const ECB_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';

// One Piece (optcgapi.com, gratuito): solo estas rutas de lectura.
const OP_PATH =
  /^\/onepiece\/(allSets|allDecks|allSetCards|allSTCards|allPromoCards|sets\/[A-Z]{2,4}-\d{2,3}|decks\/ST-\d{2,3}|sets\/card\/[A-Z0-9-]{3,20}|decks\/card\/[A-Z0-9-]{3,20})$/;

/** Rutas con partes variables. */
function dynamicRoute(pathname) {
  const m = OP_PATH.exec(pathname);
  if (m) return { upstream: `${OPTCG_BASE}/${m[1]}/`, ttl: 12 * 3600, params: {}, tries: 3 };
  if (pathname === '/cambio') return { upstream: ECB_URL, ttl: 12 * 3600, params: {}, tries: 3, transform: ecbToJson };
  return undefined;
}

/** Cambio euro-dólar del Banco Central Europeo (dólares por 1 euro). */
function ecbToJson(xml) {
  const m = /currency=['"]USD['"]\s+rate=['"]([\d.]+)['"]/.exec(xml);
  const time = /time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml);
  const usd = m ? Number(m[1]) : NaN;
  if (!(usd > 0.3 && usd < 3)) throw new Error('cambio no válido');
  return JSON.stringify({ usd, fecha: time ? time[1] : undefined, fuente: 'BCE' });
}

// Parámetros permitidos por ruta, con su validación.
const ROUTES = {
  '/precios/cartas': {
    upstream: `${PPT_BASE}/cards`,
    ttl: 12 * 3600, // 12 horas
    auth: true,
    params: {
      search: (v) => v.length <= 80,
      set: (v) => v.length <= 80,
      language: (v) => v === 'english' || v === 'japanese',
      limit: (v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 20,
      includeEbay: (v) => v === 'true',
      days: (v) => /^\d+$/.test(v) && Number(v) <= 90,
    },
  },
  '/imagenes/expansiones': {
    upstream: `${PTCG_BASE}/sets`,
    ttl: 30 * 24 * 3600, // 30 días
    tries: 6, // este servicio falla a menudo: insistimos
    params: { q: (v) => /^releaseDate:"\d{4}\/\d{2}\/\d{2}"$/.test(v) },
  },
  '/imagenes/cartas': {
    upstream: `${PTCG_BASE}/cards`,
    ttl: 30 * 24 * 3600,
    tries: 6,
    params: {
      q: (v) => /^set\.id:[a-z0-9.-]{1,20}$/i.test(v),
      pageSize: (v) => /^\d+$/.test(v) && Number(v) <= 250,
    },
  },
};

function cors(origin, allowed) {
  return {
    'Access-Control-Allow-Origin': origin === allowed ? origin : 'null',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

async function fetchWithRetry(url, init, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, init);
      if (res.status < 500) return res;
      last = res;
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, 300 * (i + 1)));
  }
  if (last instanceof Response) return last;
  throw last;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGIN || '').replace(/\/$/, '');
    const headers = cors(origin, allowed);

    if (url.pathname === '/' || url.pathname === '/estado') {
      return json({ ok: true, servicio: 'ArtDeck', origenConfigurado: !!allowed, claveConfigurada: !!env.PPT_API_KEY }, 200, headers);
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'GET') return json({ error: 'Método no permitido' }, 405, headers);
    if (!allowed || origin !== allowed) return json({ error: 'Origen no permitido' }, 403, headers);

    const route = ROUTES[url.pathname] ?? dynamicRoute(url.pathname);
    if (!route) return json({ error: 'Ruta no encontrada' }, 404, headers);

    // Solo los parámetros permitidos y válidos pasan al servicio externo.
    const upstream = new URL(route.upstream);
    for (const [key, value] of url.searchParams) {
      const check = route.params[key];
      if (!check || !check(value)) return json({ error: `Parámetro no válido: ${key}` }, 400, headers);
      upstream.searchParams.set(key, value);
    }
    if (route.auth && !env.PPT_API_KEY) return json({ error: 'Falta la clave PPT_API_KEY en el servidor' }, 500, headers);

    // Caché compartida de Cloudflare: la clave de caché no incluye la clave secreta.
    const cache = caches.default;
    const cacheKey = new Request(`https://cache.artdeck${url.pathname}?${upstream.searchParams.toString()}`);
    const hit = await cache.match(cacheKey);
    if (hit) {
      const body = await hit.text();
      return new Response(body, {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Cache': 'HIT', ...headers },
      });
    }

    let res;
    try {
      res = await fetchWithRetry(
        upstream.toString(),
        {
          headers: route.auth
            ? { Authorization: `Bearer ${env.PPT_API_KEY}`, Accept: 'application/json' }
            : { Accept: route.transform ? 'application/xml' : 'application/json', 'User-Agent': 'ArtDeck/1.0' },
        },
        route.tries ?? 3,
      );
    } catch {
      return json({ error: 'El servicio externo no responde' }, 502, headers);
    }
    let body = await res.text();
    if (res.ok && route.transform) {
      try {
        body = route.transform(body);
      } catch {
        return json({ error: 'Respuesta no válida del servicio externo' }, 502, headers);
      }
    }
    if (!res.ok) {
      // No reenviamos el detalle del servicio externo (podría incluir datos de la cuenta).
      return json({ error: 'El servicio externo devolvió un error', estado: res.status }, res.status === 429 ? 429 : 502, headers);
    }
    const toCache = new Response(body, {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${route.ttl}` },
    });
    ctx.waitUntil(cache.put(cacheKey, toCache));
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Cache': 'MISS', ...headers },
    });
  },
};
