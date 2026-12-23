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
 *  - PPT_API_KEY       (Secret) clave de https://www.pokemonpricetracker.com
 *  - ALLOWED_ORIGIN    (Text)   p. ej. https://tu-usuario.github.io
 *
 * IA opcional (la app funciona igual sin ella):
 *  - Binding «AI» (Settings → Bindings → Workers AI, nombre AI): IA gratuita de Cloudflare
 *    (cuota diaria gratis). La primera vez hay que aceptar la licencia de Meta desde la app.
 *  - ANTHROPIC_API_KEY (Secret) clave de la API de Claude (de pago por uso, aparte de Claude Pro).
 *  - CLAUDE_MODEL      (Text, opcional) modelo de Claude; por defecto claude-opus-5-6.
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
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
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

// --- IA opcional -------------------------------------------------------------

const CF_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
const CLAUDE_URL = 'https://api.anthropic.com/v1/messages';
const MAX_BODY = 3 * 1024 * 1024; // 3 MB
const IMAGE_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

// Límite diario aproximado por instancia (Cloudflare puede tener varias): evita sustos.
const DAILY_LIMIT = { cloudflare: 300, claude: 60 };
const usage = { day: '', cloudflare: 0, claude: 0 };
function allowUse(provider) {
  const day = new Date().toISOString().slice(0, 10);
  if (usage.day !== day) Object.assign(usage, { day, cloudflare: 0, claude: 0 });
  if (usage[provider] >= DAILY_LIMIT[provider]) return false;
  usage[provider]++;
  return true;
}

const GRADE_PROMPT = `Eres un evaluador experto de cartas coleccionables (Pokémon, One Piece) como los de PSA o Beckett.
La imagen muestra la carta: a la izquierda el anverso y, si hay, a la derecha el reverso.
Evalúa SOLO lo que se ve en la foto: esquinas (blanqueo, puntas redondeadas o dobladas), bordes (blanqueo, muescas),
superficie (rayas, marcas, abolladuras, pliegues, manchas). No evalúes el centrado.
Usa la escala de subnotas: 10 perfecto, 9.5 casi perfecto, 9 defecto leve, 8 varios defectos leves, 7 defectos visibles, 5 dañada.
Si la foto no permite ver algo (reflejos, desenfoque, poca resolución), dilo en "comentario" y baja la confianza.
Escribe defectos y comentario en español, breves y concretos (dónde está cada defecto).`;

const GRADE_SCHEMA = {
  type: 'object',
  properties: {
    esquinas: { type: 'number' },
    bordes: { type: 'number' },
    superficie: { type: 'number' },
    defectos: { type: 'array', items: { type: 'string' } },
    confianza: { type: 'string', enum: ['baja', 'media', 'alta'] },
    comentario: { type: 'string' },
  },
  required: ['esquinas', 'bordes', 'superficie', 'defectos', 'confianza', 'comentario'],
  additionalProperties: false,
};

const ANALYST_PROMPT = `Eres el analista de mercado de ArtDeck, una app de colección de cartas (Pokémon y One Piece).
Respondes en español, claro y breve (máximo 180 palabras), basándote en el resumen de la colección que te da la app
(precios de Cardmarket en euros, tendencias a 7 y 30 días, compras y ventas). Si los datos no bastan, dilo.
No prometas rentabilidades: habla de señales y riesgos. Esto no es asesoramiento financiero.`;

/** Ajusta una nota a la escala que usa la app. */
function snap(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return undefined;
  const steps = [10, 9.5, 9, 8, 7, 5];
  return steps.reduce((best, s) => (Math.abs(s - n) < Math.abs(best - n) ? s : best), 10);
}

function cleanGrade(o, provider) {
  if (!o || typeof o !== 'object') throw new Error('respuesta sin formato');
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const out = {
    esquinas: snap(o.esquinas),
    bordes: snap(o.bordes),
    superficie: snap(o.superficie),
    defectos: Array.isArray(o.defectos)
      ? o.defectos
          .filter((d) => typeof d === 'string')
          .slice(0, 8)
          .map((d) => d.slice(0, 160))
      : [],
    confianza: ['baja', 'media', 'alta'].includes(o.confianza) ? o.confianza : 'baja',
    comentario: str(o.comentario, 400),
    proveedor: provider,
  };
  if (out.esquinas === undefined || out.bordes === undefined || out.superficie === undefined) throw new Error('faltan notas');
  return out;
}

/** El modelo gratuito no garantiza JSON: buscamos el primer objeto en el texto. */
function firstJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('sin JSON');
  return JSON.parse(text.slice(start, end + 1));
}

async function cloudflareRun(env, input) {
  try {
    return await env.AI.run(CF_MODEL, input);
  } catch (e) {
    const msg = String(e && e.message ? e.message : e);
    if (/agree|licen[cs]e|acceptable use/i.test(msg)) {
      const err = new Error('licencia');
      err.code = 'licencia';
      throw err;
    }
    throw e;
  }
}

async function claudeRun(env, content, system, schema, maxTokens) {
  const body = {
    model: env.CLAUDE_MODEL || 'claude-opus-5-6',
    max_tokens: maxTokens,
    system,
    output_config: { effort: 'medium', ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
    // Si el modelo rechaza la petición por seguridad, Claude la repite con otro modelo.
    fallbacks: 'default',
    messages: [{ role: 'user', content }],
  };
  const res = await fetch(CLAUDE_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2026-10-21',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const e = new Error('claude');
    e.code =
      res.status === 401 || res.status === 403 ? 'clave' : res.status === 429 ? 'limite' : res.status === 400 ? 'peticion' : 'servicio';
    throw e;
  }
  const data = await res.json();
  if (data.stop_reason === 'refusal' || data.stop_reason === 'schema_enforcement_failed') {
    const e = new Error('sin respuesta');
    e.code = 'rechazo';
    throw e;
  }
  return (data.content || [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');
}

async function readJsonBody(request) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BODY) return null;
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const AI_ERRORS = {
  licencia: [409, 'Falta aceptar la licencia de Meta para usar la IA gratuita de Cloudflare.'],
  clave: [502, 'La clave de Claude no es válida o no tiene saldo.'],
  limite: [429, 'Se ha alcanzado el límite de uso. Prueba más tarde.'],
  rechazo: [502, 'La IA no ha podido evaluar esta foto. Prueba con otra.'],
  peticion: [502, 'La IA no ha aceptado la petición. Prueba con otra foto.'],
};

async function handleAi(request, env, pathname, headers) {
  const hasCf = !!env.AI;
  const hasClaude = !!env.ANTHROPIC_API_KEY;
  if (!hasCf && !hasClaude) return json({ error: 'La IA no está configurada en el servidor' }, 501, headers);

  if (pathname === '/ia/licencia') {
    if (!hasCf) return json({ error: 'La IA de Cloudflare no está activada' }, 501, headers);
    // Aceptación expresa de la licencia de Llama 3.2 (Meta), pulsada por ti en la app.
    try {
      await env.AI.run(CF_MODEL, { prompt: 'agree' });
    } catch {
      /* si ya estaba aceptada, el modelo puede responder con un error: no importa */
    }
    return json({ ok: true }, 200, headers);
  }

  const body = await readJsonBody(request);
  if (!body || typeof body !== 'object') return json({ error: 'Petición no válida' }, 400, headers);
  const provider = body.proveedor === 'claude' ? 'claude' : 'cloudflare';
  if (provider === 'claude' && !hasClaude) return json({ error: 'Claude no está configurado en el servidor' }, 501, headers);
  if (provider === 'cloudflare' && !hasCf) return json({ error: 'La IA de Cloudflare no está activada' }, 501, headers);
  if (!allowUse(provider)) return json({ error: AI_ERRORS.limite[1] }, 429, headers);

  try {
    if (pathname === '/ia/pregradeo') {
      const image = typeof body.imagen === 'string' ? body.imagen : '';
      if (!IMAGE_RE.test(image)) return json({ error: 'Imagen no válida' }, 400, headers);
      let result;
      if (provider === 'claude') {
        const text = await claudeRun(
          env,
          [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image.slice(image.indexOf(',') + 1) } },
            { type: 'text', text: 'Evalúa el estado de esta carta.' },
          ],
          GRADE_PROMPT,
          GRADE_SCHEMA,
          16000,
        );
        result = cleanGrade(JSON.parse(text), 'claude');
      } else {
        const out = await cloudflareRun(env, {
          messages: [
            { role: 'system', content: GRADE_PROMPT },
            {
              role: 'user',
              content:
                'Evalúa el estado de esta carta. Responde SOLO con un objeto JSON con las claves esquinas, bordes, superficie (números), defectos (lista de textos), confianza ("baja", "media" o "alta") y comentario (texto).',
            },
          ],
          image,
          max_tokens: 600,
          temperature: 0.2,
        });
        result = cleanGrade(firstJson(String(out && out.response ? out.response : '')), 'cloudflare');
      }
      return json(result, 200, headers);
    }

    if (pathname === '/ia/analista') {
      const question = typeof body.pregunta === 'string' ? body.pregunta.trim().slice(0, 500) : '';
      const context = typeof body.contexto === 'string' ? body.contexto.slice(0, 8000) : '';
      if (!question) return json({ error: 'Escribe una pregunta' }, 400, headers);
      const prompt = `Resumen de mi colección:\n${context}\n\nPregunta: ${question}`;
      let answer;
      if (provider === 'claude') {
        answer = await claudeRun(env, [{ type: 'text', text: prompt }], ANALYST_PROMPT, null, 8000);
      } else {
        const out = await cloudflareRun(env, {
          messages: [
            { role: 'system', content: ANALYST_PROMPT },
            { role: 'user', content: prompt },
          ],
          max_tokens: 500,
        });
        answer = String(out && out.response ? out.response : '');
      }
      return json({ respuesta: answer.slice(0, 3000), proveedor: provider }, 200, headers);
    }
  } catch (e) {
    const known = AI_ERRORS[e && e.code];
    if (known) return json({ error: known[1], codigo: e.code }, known[0], headers);
    return json({ error: 'La IA no responde ahora. Prueba más tarde.' }, 502, headers);
  }
  return json({ error: 'Ruta no encontrada' }, 404, headers);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGIN || '').replace(/\/$/, '');
    const headers = cors(origin, allowed);

    if (url.pathname === '/' || url.pathname === '/estado') {
      return json(
        {
          ok: true,
          servicio: 'ArtDeck',
          origenConfigurado: !!allowed,
          claveConfigurada: !!env.PPT_API_KEY,
          ia: { cloudflare: !!env.AI, claude: !!env.ANTHROPIC_API_KEY },
        },
        200,
        headers,
      );
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const isAi = url.pathname.startsWith('/ia/');
    if (request.method !== 'GET' && !(isAi && request.method === 'POST')) return json({ error: 'Método no permitido' }, 405, headers);
    if (!allowed || origin !== allowed) return json({ error: 'Origen no permitido' }, 403, headers);
    if (isAi) {
      if (request.method !== 'POST') return json({ error: 'Método no permitido' }, 405, headers);
      if (!/^application\/json/.test(request.headers.get('content-type') || '')) return json({ error: 'Petición no válida' }, 415, headers);
      return handleAi(request, env, url.pathname, headers);
    }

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
