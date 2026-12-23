import { getCard, getServerUrl, getSet, normNumber, setIdOf } from './tcgdex';

// Precios por idioma y de cartas gradeadas, a través del servidor de ArtDeck
// (que consulta PokemonPriceTracker con tu clave privada).
// La respuesta del servicio externo se lee de forma tolerante: si cambia de
// formato, la app sigue funcionando y simplemente muestra menos datos.

export interface GradedPrice {
  grader: string; // PSA, BGS, CGC, SGC, TAG, ACE
  grade: string; // "10", "9.5", "9"…
  price: number; // USD
  sales?: number;
}

export interface LanguagePrice {
  language: 'Inglés' | 'Japonés';
  price?: number; // USD, mercado TCGplayer
  matched: string; // carta encontrada, para que veas qué se ha comparado
  graded: GradedPrice[];
}

export class ServerError extends Error {}

const GRADERS = ['psa', 'bgs', 'cgc', 'sgc', 'tag', 'ace'];
const PRICE_KEYS = [
  'avg',
  'average',
  'averagePrice',
  'avgPrice',
  'median',
  'medianPrice',
  'marketPrice',
  'market',
  'smartMarketPrice',
  'price',
  'value',
];
const COUNT_KEYS = ['count', 'sales', 'salesCount', 'totalSales', 'volume', 'n'];

function num(v: unknown): number | undefined {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function priceOf(o: unknown): number | undefined {
  if (typeof o === 'number') return num(o);
  if (!o || typeof o !== 'object') return undefined;
  const rec = o as Record<string, unknown>;
  for (const k of PRICE_KEYS) {
    const v = num(rec[k]);
    if (v !== undefined) return v;
  }
  return undefined;
}

function countOf(o: unknown): number | undefined {
  if (!o || typeof o !== 'object') return undefined;
  const rec = o as Record<string, unknown>;
  for (const k of COUNT_KEYS) {
    const v = num(rec[k]);
    if (v !== undefined) return Math.round(v);
  }
  return undefined;
}

/** Busca precios por grado en cualquier forma: {psa10:{avg}}, {psa:{"10":{avg}}}, [{grader,grade,avg}]… */
export function extractGraded(root: unknown): GradedPrice[] {
  const found = new Map<string, GradedPrice>();
  const add = (grader: string, grade: string, node: unknown) => {
    const price = priceOf(node);
    if (price === undefined) return;
    grade = grade.replace('_', '.');
    const key = `${grader}-${grade}`;
    if (!found.has(key)) found.set(key, { grader: grader.toUpperCase(), grade, price, sales: countOf(node) });
  };
  const walk = (node: unknown, path: string[], depth: number) => {
    if (!node || typeof node !== 'object' || depth > 6) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (item && typeof item === 'object') {
          const r = item as Record<string, unknown>;
          const g = String(r.grader ?? r.company ?? '').toLowerCase();
          const gr = r.grade ?? r.gradeValue;
          if (GRADERS.includes(g) && gr !== undefined) add(g, String(gr), r);
          // Filas tipo {grade: "psa10"} o {grade: "PSA 10"} (formato de la exportación de PokemonPriceTracker).
          const combined = String(gr ?? '')
            .toLowerCase()
            .match(/^(psa|bgs|cgc|sgc|tag|ace)[\s_-]?(10|9[._]5|9|8[._]5|8|7|6|5|4|3|2|1)$/);
          if (combined) add(combined[1], combined[2], r);
        }
        walk(item, path, depth + 1);
      }
      return;
    }
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      const joined = [...path.slice(-1), k].join(' ').toLowerCase();
      const m =
        joined.match(/\b(psa|bgs|cgc|sgc|tag|ace)[\s_-]?(10|9[._]5|9|8[._]5|8|7|6|5|4|3|2|1)\b/) ??
        k.toLowerCase().match(/^(psa|bgs|cgc|sgc|tag|ace)[_-]?(10|9[._]5|9|8[._]5|8|7|6|5|4|3|2|1)$/);
      if (m) add(m[1], m[2], v);
      walk(v, [...path, k], depth + 1);
    }
  };
  walk(root, [], 0);
  return [...found.values()].sort((a, b) => a.grader.localeCompare(b.grader) || parseFloat(b.grade) - parseFloat(a.grade));
}

interface PptCard {
  name?: string;
  setName?: string;
  set?: string | { name?: string };
  cardNumber?: string;
  number?: string;
  prices?: { market?: number | string };
  [k: string]: unknown;
}

function listOf(body: unknown): PptCard[] {
  if (Array.isArray(body)) return body as PptCard[];
  const b = body as { data?: unknown; cards?: unknown };
  if (Array.isArray(b?.data)) return b.data as PptCard[];
  if (Array.isArray(b?.cards)) return b.cards as PptCard[];
  return [];
}

const setNameOf = (c: PptCard) => (typeof c.set === 'string' ? c.set : (c.set?.name ?? c.setName ?? ''));
const numberOf = (c: PptCard) => normNumber(String(c.cardNumber ?? c.number ?? '').split('/')[0]);
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

async function server(params: Record<string, string>): Promise<unknown> {
  const base = getServerUrl();
  if (!base) throw new ServerError('Configura tu servidor de precios en Ajustes');
  const res = await fetch(`${base}/precios/cartas?${new URLSearchParams(params).toString()}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = body as { error?: string; estado?: number };
    if (e.estado === 401 || e.estado === 403) throw new ServerError('La clave de PokemonPriceTracker no es válida');
    if (res.status === 429 || e.estado === 429) throw new ServerError('Has agotado las consultas de hoy. Mañana se renuevan.');
    throw new ServerError(e.error ?? `Error ${res.status} del servidor`);
  }
  return body;
}

/** Nombres de expansión parecidos: «30th Classic Collection» ≈ «30th Celebration: Classic Collection». */
function similarSet(a: string, b: string): boolean {
  const ta = norm(a).split(' ').filter(Boolean);
  const tb = new Set(norm(b).split(' ').filter(Boolean));
  if (ta.length === 0 || tb.size === 0) return false;
  const shared = ta.filter((t) => tb.has(t)).length;
  return shared / ta.length >= 0.75 || shared / tb.size >= 0.75;
}

function pick(cards: PptCard[], name: string, setName: string, localId: string): PptCard | undefined {
  const n = norm(name);
  const sameName = cards.filter((c) => norm(c.name ?? '').startsWith(n));
  const pool = sameName.length ? sameName : cards;
  const sameSet = pool.filter((c) => similarSet(setName, setNameOf(c)));
  const num = normNumber(localId);
  return (
    sameSet.find((c) => numberOf(c) === num) ??
    (sameSet.length === 1 ? sameSet[0] : undefined) ??
    pool.find((c) => numberOf(c) === num && sameSet.length === 0) ??
    (pool.length === 1 ? pool[0] : undefined)
  );
}

async function lookup(
  language: 'english' | 'japanese',
  name: string,
  setName: string,
  localId: string,
): Promise<LanguagePrice | undefined> {
  const base = { search: name, language, includeEbay: 'true', limit: '10' };
  let cards = listOf(await server({ ...base, set: setName }));
  if (cards.length === 0) cards = listOf(await server(base));
  const c = pick(cards, name, setName, localId);
  if (!c) return undefined;
  return {
    language: language === 'english' ? 'Inglés' : 'Japonés',
    price: num(c.prices?.market),
    matched: [c.name, setNameOf(c), c.cardNumber ?? c.number].filter(Boolean).join(' · '),
    graded: extractGraded(c),
  };
}

/** Precios por idioma (inglés y, si es una carta japonesa, japonés) y por grado. */
export async function marketByLanguageAndGrade(lang: string, cardId: string): Promise<LanguagePrice[]> {
  // Nombres en inglés: así los busca el servicio externo.
  const en = await getCard('en', cardId).catch(() => undefined);
  const enSet = en ? undefined : await getSet('en', setIdOf(cardId)).catch(() => undefined);
  const local = await getCard(lang, cardId);
  const name = en?.name || enSet?.cards.find((c) => c.id === cardId)?.name || local.name;
  const setName = en?.set.name || enSet?.name || local.set.name;
  const out: LanguagePrice[] = [];
  const english = await lookup('english', name, setName, local.localId);
  if (english) out.push(english);
  if (lang === 'ja') {
    const japanese = await lookup('japanese', name, setName, local.localId).catch(() => undefined);
    if (japanese) out.push(japanese);
  }
  return out;
}

/** Comprobación desde Ajustes: estado del servidor y una consulta de ejemplo. */
/** Solo se aceptan Workers de Cloudflare (es lo que permite la política de seguridad de la web). */
export function isValidServerUrl(url: string): boolean {
  return /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.workers\.dev$/i.test(url);
}

export async function testServer(url: string): Promise<{ ok: boolean; message: string; sample?: string }> {
  const base = url.trim().replace(/\/+$/, '');
  if (!isValidServerUrl(base)) {
    return { ok: false, message: 'La dirección debe ser la de tu Worker: https://algo.tu-usuario.workers.dev' };
  }
  try {
    const st = (await (await fetch(`${base}/estado`)).json()) as { ok?: boolean; claveConfigurada?: boolean; origenConfigurado?: boolean };
    if (!st.ok) return { ok: false, message: 'El servidor no responde como esperaba' };
    if (!st.origenConfigurado) return { ok: false, message: 'Falta ALLOWED_ORIGIN en Cloudflare' };
    if (!st.claveConfigurada) {
      // El servidor sirve igualmente para One Piece, imágenes y el cambio de moneda.
      return { ok: true, message: 'Conectado. Falta la clave PPT_API_KEY: sin ella no hay precios por idioma y por grado.' };
    }
    const res = await fetch(`${base}/precios/cartas?${new URLSearchParams({ search: 'Charizard', limit: '1', includeEbay: 'true' })}`);
    const text = await res.text();
    if (res.status === 403) return { ok: false, message: 'ALLOWED_ORIGIN no coincide con la dirección de tu web' };
    if (!res.ok) return { ok: false, message: `Error ${res.status}: ${text.slice(0, 160)}` };
    return { ok: true, message: 'Conectado correctamente', sample: text.slice(0, 1500) };
  } catch {
    return { ok: false, message: 'No se puede conectar con esa dirección' };
  }
}
