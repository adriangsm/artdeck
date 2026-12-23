// Cliente del catálogo Pokémon de TCGdex (https://tcgdex.dev): gratuito,
// de código abierto y multi-idioma. Incluye precios de Cardmarket y TCGplayer.

import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE = 'https://api.tcgdex.net/v2';

import { getOpCardDetail, isOnePiece } from './onepiece';
import { getServerUrl } from './server';

export { getServerUrl, setServerUrl } from './server';

/** Idiomas del catálogo. Los asiáticos pueden tener sets incompletos. */
export const LANGUAGES: { code: string; label: string }[] = [
  { code: 'es', label: 'Español' },
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'it', label: 'Italiano' },
  { code: 'pt-br', label: 'Português (BR)' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'zh-tw', label: '中文 (繁體)' },
  { code: 'zh-cn', label: '中文 (简体)' },
  { code: 'id', label: 'Bahasa Indonesia' },
  { code: 'th', label: 'ไทย' },
];

export function languageLabel(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.label ?? code;
}

export interface SetBrief {
  id: string;
  name: string;
  logo?: string;
  symbol?: string;
  cardCount: { total: number; official: number };
}

export interface CardBrief {
  id: string;
  localId: string;
  name: string;
  image?: string;
  /** true si la imagen es la de la edición en inglés. */
  imageFallback?: boolean;
}

export interface SetDetail extends SetBrief {
  releaseDate?: string;
  serie?: { id: string; name: string };
  cards: CardBrief[];
}

export interface CardmarketPricing {
  updated?: string;
  unit?: string;
  avg?: number;
  low?: number;
  trend?: number;
  avg1?: number;
  avg7?: number;
  avg30?: number;
  'avg-holo'?: number;
  'low-holo'?: number;
  'trend-holo'?: number;
  'avg1-holo'?: number;
  'avg7-holo'?: number;
  'avg30-holo'?: number;
}

export interface TcgplayerVariantPrice {
  lowPrice?: number;
  midPrice?: number;
  highPrice?: number;
  marketPrice?: number;
  directLowPrice?: number;
}

export interface CardDetail {
  id: string;
  localId: string;
  name: string;
  image?: string;
  category?: string;
  illustrator?: string;
  rarity?: string;
  hp?: number;
  types?: string[];
  set: SetBrief;
  variants?: Partial<Record<'normal' | 'holo' | 'reverse' | 'firstEdition' | 'wPromo', boolean>>;
  pricing?: {
    cardmarket?: CardmarketPricing | null;
    tcgplayer?: ({ updated?: string; unit?: string } & Record<string, TcgplayerVariantPrice | string | undefined>) | null;
  };
}

/** URL de imagen. TCGdex devuelve una base sin calidad ni extensión. */
export function imageUrl(base: string | undefined, quality: 'low' | 'high' = 'low'): string | undefined {
  if (!base) return undefined;
  // Foto propia guardada en el móvil.
  if (base.startsWith('data:')) return base;
  // Imagen de otra fuente con plantilla de calidad (ver externalImages).
  if (base.includes('{q}')) return base.replace('{q}', quality === 'high' ? '_hires' : '');
  if (base.includes('{sz}')) return base.replace('{sz}', quality === 'high' ? 'large' : 'small');
  if (/\.(png|jpe?g|webp)$/i.test(base)) return base;
  return `${base}/${quality}.webp`;
}

// Caché en memoria para no repetir peticiones durante la sesión.
const cache = new Map<string, { at: number; data: unknown }>();
const TTL_MS = 30 * 60 * 1000;

async function get<T>(lang: string, path: string): Promise<T> {
  // El idioma llega a veces desde la dirección de la página: solo valores conocidos.
  if (!LANGUAGES.some((l) => l.code === lang)) throw new Error('Idioma no válido');
  const url = `${BASE}/${lang}${path}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data as T;
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    // Un fallo de red puntual (muy común con datos móviles): reintentamos una vez.
    await new Promise((r) => setTimeout(r, 800));
    res = await fetch(url);
  }
  if (!res.ok) {
    throw new Error(res.status === 404 ? 'No encontrado en este idioma' : `Error ${res.status} del catálogo`);
  }
  const data = (await res.json()) as T;
  cache.set(url, { at: Date.now(), data });
  return data;
}

// --- Solo TCG físico ------------------------------------------------------
// TCGdex incluye también Pokémon TCG Pocket (juego digital), en la serie "tcgp".
// Las quitamos del catálogo y de la búsqueda.

const DIGITAL_SERIES = 'tcgp';
// Respaldo por si no se puede consultar la serie: ids de Pocket como A1, A1a, A2b, B1, P-A, P-B.
// (Solo A y B, para no confundirlas con sets japoneses físicos como S12a o SV1a.)
const POCKET_ID = /^(?:[AB]\d+[a-z]?|P-[AB])$/;
let digitalSetIds: Promise<Set<string>> | null = null;

function loadDigitalSetIds(): Promise<Set<string>> {
  if (!digitalSetIds) {
    digitalSetIds = get<{ sets?: { id: string }[] }>('en', `/series/${DIGITAL_SERIES}`)
      .then((s) => new Set((s.sets ?? []).map((x) => x.id)))
      .catch(() => {
        digitalSetIds = null; // reintentar la próxima vez
        return new Set<string>();
      });
  }
  return digitalSetIds;
}

export async function isPhysicalSetFilter(): Promise<(setId: string) => boolean> {
  const digital = await loadDigitalSetIds();
  return (id) => !digital.has(id) && !POCKET_ID.test(id);
}

export async function listSets(lang: string): Promise<SetBrief[]> {
  const [raw, isPhysical] = await Promise.all([get<SetBrief[]>(lang, '/sets'), isPhysicalSetFilter()]);
  const sets = (Array.isArray(raw) ? raw : []).filter((x) => x && typeof x.id === 'string' && isPhysical(x.id));
  // Expansiones sin nombre en este idioma: usamos el nombre inglés.
  if (lang !== FALLBACK_LANG && sets.some((x) => !x.name)) {
    try {
      const en = await get<SetBrief[]>(FALLBACK_LANG, '/sets');
      const names = new Map((Array.isArray(en) ? en : []).map((x) => [x.id, x.name]));
      for (const x of sets) if (!x.name) x.name = names.get(x.id) ?? x.id;
    } catch {
      for (const x of sets) if (!x.name) x.name = x.id;
    }
  }
  // La API los da del más antiguo al más reciente: mostramos primero lo nuevo.
  return sets.map((x) => ({ ...x, cardCount: x.cardCount ?? { total: 0, official: 0 } })).reverse();
}

export async function getSet(lang: string, id: string): Promise<SetDetail> {
  const set = await get<SetDetail>(lang, `/sets/${encodeURIComponent(id)}`);
  if (!set || typeof set !== 'object' || !set.id) throw new Error('Respuesta no válida del catálogo');
  return { ...set, cardCount: set.cardCount ?? { total: 0, official: 0 }, cards: cleanBriefs(set.cards) };
}

/** Quita entradas incompletas que podrían romper las pantallas. */
function cleanBriefs(list: unknown): CardBrief[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((c): c is CardBrief => !!c && typeof c === 'object' && typeof (c as CardBrief).id === 'string')
    .map((c) => ({ ...c, localId: String(c.localId ?? ''), name: typeof c.name === 'string' ? c.name : '' }));
}

export async function getCard(lang: string, id: string): Promise<CardDetail> {
  if (isOnePiece(id)) return getOpCardDetail(id);
  const card = await get<CardDetail>(lang, `/cards/${encodeURIComponent(id)}`);
  if (!card || typeof card !== 'object' || !card.id) throw new Error('Respuesta no válida del catálogo');
  return {
    ...card,
    name: typeof card.name === 'string' ? card.name : '',
    localId: String(card.localId ?? ''),
    set: {
      ...card.set,
      id: card.set?.id ?? setIdOf(card.id),
      name: card.set?.name ?? '',
      cardCount: card.set?.cardCount ?? { total: 0, official: 0 },
    },
  };
}

/** Máximo de resultados por búsqueda (las muy genéricas, como «Pikachu», pasan de 200). */
export const SEARCH_LIMIT = 400;

export async function searchCards(lang: string, name: string, category?: string): Promise<CardBrief[]> {
  const q = new URLSearchParams({ name: name.trim() });
  if (category) q.set('category', category);
  const [raw, isPhysical] = await Promise.all([get<CardBrief[]>(lang, `/cards?${q.toString()}`), isPhysicalSetFilter()]);
  return cleanBriefs(raw)
    .filter((c) => isPhysical(setIdOf(c.id)))
    .slice(0, SEARCH_LIMIT);
}

export type CardType = 'pokemon' | 'trainer' | 'energy';

/** Nombre de cada tipo de carta en este idioma («Entrenador», «Dresseur»…), tal y como filtra el catálogo. */
export async function cardTypeNames(lang: string): Promise<Partial<Record<CardType, string>>> {
  const list = await get<string[]>(lang, '/categories').catch(() => [] as string[]);
  const out: Partial<Record<CardType, string>> = {};
  const plain = (v: string) =>
    v
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  for (const v of Array.isArray(list) ? list : []) {
    if (typeof v !== 'string') continue;
    const p = plain(v);
    if (p.startsWith('pok')) out.pokemon = v;
    else if (p.startsWith('ener')) out.energy = v;
    else out.trainer = v;
  }
  return out;
}

// --- Imágenes que faltan -------------------------------------------------
// Muchas cartas no tienen imagen escaneada en algunos idiomas (sobre todo en
// expansiones antiguas o recién salidas). Como la ilustración es la misma,
// usamos la imagen de la versión en inglés cuando existe.

const FALLBACK_LANG = 'en';

/** Id de la expansión a partir del id de carta ("sv03.5-025" -> "sv03.5"). */
export function setIdOf(cardId: string): string {
  const i = cardId.lastIndexOf('-');
  return i > 0 ? cardId.slice(0, i) : cardId;
}

/** Rellena imágenes y nombres que faltan: primero con la edición en inglés de
 *  TCGdex y, para imágenes, después con la Pokémon TCG API (pokemontcg.io). */
export async function fillMissingImages<T extends CardBrief>(lang: string, cards: T[]): Promise<T[]> {
  let missing = cards.filter((c) => !c.image || !c.name);
  if (missing.length === 0) return cards;
  const images = new Map<string, string>();
  const names = new Map<string, string>();
  const setIds = [...new Set(missing.map((c) => setIdOf(c.id)))].slice(0, 8);

  if (lang !== FALLBACK_LANG) {
    await Promise.all(
      setIds.map(async (sid) => {
        try {
          const en = await getSet(FALLBACK_LANG, sid);
          for (const c of en.cards) {
            if (c.image) images.set(c.id, c.image);
            if (c.name) names.set(c.id, c.name);
          }
        } catch {
          // La expansión no existe en inglés (p. ej. exclusivas asiáticas).
        }
      }),
    );
    missing = missing.filter((c) => !c.image && !images.has(c.id));
  } else {
    missing = missing.filter((c) => !c.image);
  }

  if (missing.length > 0) {
    const stillMissingSets = [...new Set(missing.map((c) => setIdOf(c.id)))].slice(0, 4);
    await Promise.all(
      stillMissingSets.map(async (sid) => {
        try {
          const set = await getSet(lang, sid);
          const enSet = lang === FALLBACK_LANG ? set : await getSet(FALLBACK_LANG, sid).catch(() => undefined);
          const enNames = new Map((enSet?.cards ?? []).map((c) => [c.id, c.name]));
          const ext = await externalImages(set);
          for (const c of set.cards) {
            const img = ext.lookup(enNames.get(c.id), c.localId);
            if (img) images.set(c.id, img);
          }
        } catch {
          // Sin respaldo: se mostrará la carta «Imagen próximamente».
        }
      }),
    );
  }

  if (images.size === 0 && names.size === 0) return cards;
  return cards.map((c) => {
    const img = !c.image ? images.get(c.id) : undefined;
    const name = !c.name ? names.get(c.id) : undefined;
    if (!img && !name) return c;
    return { ...c, ...(img ? { image: img, imageFallback: true } : null), ...(name ? { name } : null) };
  });
}

/** Imagen y nombre de una carta concreta, con los mismos respaldos. */
export async function cardFallbacks(lang: string, card: CardDetail): Promise<{ image?: string; name?: string; imageFallback: boolean }> {
  const brief: CardBrief = { id: card.id, localId: card.localId, name: card.name, image: card.image };
  const [filled] = await fillMissingImages(lang, [brief]);
  return { image: filled.image, name: filled.name, imageFallback: !!filled.imageFallback };
}

// --- Respaldo: Pokémon TCG API (pokemontcg.io, solo inglés) ----------------
// Se busca la expansión equivalente por fecha de salida y número de cartas.
// Las cartas se emparejan por nombre inglés (si es único) o por número, porque
// algunas colecciones (p. ej. las «clásicas») usan una numeración distinta.
// Si hay servidor propio, se consulta a través de él (más fiable y con caché).

const PTCG = 'https://api.pokemontcg.io/v2';

export function normNumber(n: string): string {
  return String(n)
    .trim()
    .toLowerCase()
    .replace(/^0+(?=\w)/, '');
}

function normName(n: string): string {
  return n
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface PtcgSet {
  id: string;
  name: string;
  printedTotal?: number;
  total?: number;
  releaseDate: string; // "2026/09/16"
}

interface ExternalImages {
  lookup(enName: string | undefined, localId: string): string | undefined;
}

const EMPTY: ExternalImages = { lookup: () => undefined };
const externalCache = new Map<string, Promise<ExternalImages>>();

async function ptcg<T>(route: 'expansiones' | 'cartas', params: Record<string, string>): Promise<T> {
  const qs = new URLSearchParams(params).toString();
  const serverUrl = getServerUrl();
  const url = serverUrl ? `${serverUrl}/imagenes/${route}?${qs}` : `${PTCG}/${route === 'expansiones' ? 'sets' : 'cards'}?${qs}`;
  let lastErr: unknown;
  for (let i = 0; i < (serverUrl ? 2 : 3); i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return (await res.json()) as T;
      lastErr = new Error(`imágenes ${res.status}`);
    } catch (e) {
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, 500 * (i + 1)));
  }
  throw lastErr;
}

export function externalImages(set: SetDetail): Promise<ExternalImages> {
  const key = `${set.id}|${set.releaseDate ?? ''}`;
  let p = externalCache.get(key);
  if (!p) {
    p = loadExternalImagesCached(set).catch(() => {
      externalCache.delete(key); // reintentar más tarde
      return EMPTY;
    });
    externalCache.set(key, p);
  }
  return p;
}

// Las imágenes encontradas se guardan en el móvil: ese servicio falla a menudo
// y así solo hace falta acertar una vez por expansión.
interface ExternalTable {
  byNumber: [string, string][];
  byName: [string, string | null][];
}
const EXT_KEY = (id: string) => `artdeck:extimg:v2:${id}`;

async function loadExternalImagesCached(set: SetDetail): Promise<ExternalImages> {
  try {
    const raw = await AsyncStorage.getItem(EXT_KEY(set.id));
    if (raw) return tableToLookup(JSON.parse(raw) as ExternalTable);
  } catch {
    // caché dañada: se vuelve a pedir
  }
  const table = await loadExternalImages(set);
  if (!table) return EMPTY;
  if (table.byNumber.length > 0) AsyncStorage.setItem(EXT_KEY(set.id), JSON.stringify(table)).catch(() => {});
  return tableToLookup(table);
}

function tableToLookup(t: ExternalTable): ExternalImages {
  const byNumber = new Map(t.byNumber);
  const byName = new Map(t.byName);
  return {
    lookup(enName, localId) {
      const named = enName ? byName.get(normName(enName)) : undefined;
      if (named) return named;
      return byNumber.get(normNumber(localId));
    },
  };
}

/** Devuelve la tabla de imágenes, o null si esa expansión no existe en la otra fuente. */
async function loadExternalImages(set: SetDetail): Promise<ExternalTable | null> {
  if (!set.releaseDate) return null;
  const date = set.releaseDate.slice(0, 10).replace(/-/g, '/');
  const { data: candidates } = await ptcg<{ data: PtcgSet[] }>('expansiones', { q: `releaseDate:"${date}"` });
  if (!candidates?.length) return null;
  const official = set.cardCount?.official;
  const total = set.cards.length;
  const match =
    candidates.find((c) => c.printedTotal === official && c.total === total) ??
    candidates.find((c) => c.total === total) ??
    candidates.find((c) => c.printedTotal === official) ??
    (candidates.length === 1 ? candidates[0] : undefined);
  if (!match) return null;
  const { data: cards } = await ptcg<{ data: { name: string; number: string; images?: { small?: string; large?: string } }[] }>('cartas', {
    q: `set.id:${match.id}`,
    pageSize: '250',
  });
  const byNumber = new Map<string, string>();
  const byName = new Map<string, string | null>(); // null = nombre repetido
  for (const c of cards ?? []) {
    const small = c.images?.small;
    if (!small) continue;
    const large = c.images?.large;
    let tpl = small;
    if (large && /\/small$/.test(small) && large === small.replace(/\/small$/, '/large')) tpl = small.replace(/\/small$/, '/{sz}');
    else if (large && large === small.replace(/\.png$/, '_hires.png')) tpl = small.replace(/\.png$/, '{q}.png');
    byNumber.set(normNumber(c.number), tpl);
    const n = normName(c.name ?? '');
    byName.set(n, byName.has(n) ? null : tpl);
  }
  return { byNumber: [...byNumber], byName: [...byName] };
}

// --- Promos de cada era --------------------------------------------------
// Las promos de las ETB, colecciones y cajas especiales van en la expansión
// «Black Star Promos» de su serie (p. ej. SVP para Escarlata y Púrpura).

/** Expansión de promos de la serie a la que pertenece esta expansión (si existe en este idioma). */
export async function promoSetFor(lang: string, serieId: string, currentSetId: string): Promise<{ id: string; name: string } | null> {
  const serie = await get<{ sets?: { id: string; name?: string }[] }>(lang, `/series/${encodeURIComponent(serieId)}`).catch(() => null);
  const sets = Array.isArray(serie?.sets) ? serie.sets : [];
  const promo = sets.find((x) => x && typeof x.id === 'string' && /promo/i.test(x.name ?? '') && x.id !== currentSetId);
  return promo ? { id: promo.id, name: promo.name ?? promo.id } : null;
}
