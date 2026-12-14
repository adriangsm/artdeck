// Cliente del catálogo Pokémon de TCGdex (https://tcgdex.dev): gratuito,
// de código abierto y multi-idioma. Incluye precios de Cardmarket y TCGplayer.

const BASE = 'https://api.tcgdex.net/v2';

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
  if (/\.(png|jpe?g|webp)$/i.test(base)) return base;
  return `${base}/${quality}.webp`;
}

// Caché en memoria para no repetir peticiones durante la sesión.
const cache = new Map<string, { at: number; data: unknown }>();
const TTL_MS = 30 * 60 * 1000;

async function get<T>(lang: string, path: string): Promise<T> {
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

export async function listSets(lang: string): Promise<SetBrief[]> {
  const sets = await get<SetBrief[]>(lang, '/sets');
  // La API los da del más antiguo al más reciente: mostramos primero lo nuevo.
  return [...sets].reverse();
}

export function getSet(lang: string, id: string): Promise<SetDetail> {
  return get<SetDetail>(lang, `/sets/${encodeURIComponent(id)}`);
}

export function getCard(lang: string, id: string): Promise<CardDetail> {
  return get<CardDetail>(lang, `/cards/${encodeURIComponent(id)}`);
}

export function searchCards(lang: string, name: string, page = 1): Promise<CardBrief[]> {
  const q = new URLSearchParams({
    name: name.trim(),
    'pagination:page': String(page),
    'pagination:itemsPerPage': '60',
  });
  return get<CardBrief[]>(lang, `/cards?${q.toString()}`);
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

/** Rellena las imágenes que faltan: primero con la edición en inglés de TCGdex
 *  y, si tampoco existe, con la Pokémon TCG API (pokemontcg.io). */
export async function fillMissingImages<T extends CardBrief>(lang: string, cards: T[]): Promise<T[]> {
  let missing = cards.filter((c) => !c.image);
  if (missing.length === 0) return cards;
  const images = new Map<string, string>();
  const setIds = [...new Set(missing.map((c) => setIdOf(c.id)))].slice(0, 8);

  if (lang !== FALLBACK_LANG) {
    await Promise.all(
      setIds.map(async (sid) => {
        try {
          const en = await get<SetDetail>(FALLBACK_LANG, `/sets/${encodeURIComponent(sid)}`);
          for (const c of en.cards) if (c.image) images.set(c.id, c.image);
        } catch {
          // La expansión no existe en inglés (p. ej. exclusivas asiáticas).
        }
      }),
    );
    missing = missing.filter((c) => !images.has(c.id));
  }

  if (missing.length > 0) {
    const stillMissingSets = [...new Set(missing.map((c) => setIdOf(c.id)))].slice(0, 4);
    await Promise.all(
      stillMissingSets.map(async (sid) => {
        try {
          const set = await get<SetDetail>(lang, `/sets/${encodeURIComponent(sid)}`);
          const ext = await externalImages(set);
          for (const c of set.cards) {
            const img = ext.get(normNumber(c.localId));
            if (img) images.set(c.id, img);
          }
        } catch {
          // Sin respaldo: se mostrará el nombre y el número.
        }
      }),
    );
  }

  if (images.size === 0) return cards;
  return cards.map((c) => (c.image || !images.has(c.id) ? c : { ...c, image: images.get(c.id), imageFallback: true }));
}

/** Imagen de una carta concreta, con los mismos respaldos. */
export async function cardImageFallback(lang: string, card: CardDetail): Promise<string | undefined> {
  if (card.image) return card.image;
  const brief: CardBrief = { id: card.id, localId: card.localId, name: card.name };
  const [filled] = await fillMissingImages(lang, [brief]);
  return filled.image;
}

// --- Respaldo: Pokémon TCG API (pokemontcg.io, solo inglés) ----------------
// Se busca la expansión equivalente por fecha de salida y número de cartas,
// y se emparejan las cartas por su número.

const PTCG = 'https://api.pokemontcg.io/v2';
const externalCache = new Map<string, Promise<Map<string, string>>>();

export function normNumber(n: string): string {
  return n.trim().toLowerCase().replace(/^0+(?=\w)/, '');
}

interface PtcgSet {
  id: string;
  name: string;
  printedTotal: number;
  total: number;
  releaseDate: string; // "2026/09/16"
}

async function ptcg<T>(path: string): Promise<T> {
  const res = await fetch(`${PTCG}${path}`);
  if (!res.ok) throw new Error(`pokemontcg.io ${res.status}`);
  return (await res.json()) as T;
}

export function externalImages(set: SetDetail): Promise<Map<string, string>> {
  const key = `${set.id}|${set.releaseDate ?? ''}`;
  let p = externalCache.get(key);
  if (!p) {
    p = loadExternalImages(set).catch(() => new Map<string, string>());
    externalCache.set(key, p);
  }
  return p;
}

async function loadExternalImages(set: SetDetail): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!set.releaseDate) return out;
  const date = set.releaseDate.slice(0, 10).replace(/-/g, '/');
  const { data: candidates } = await ptcg<{ data: PtcgSet[] }>(`/sets?q=${encodeURIComponent(`releaseDate:"${date}"`)}`);
  if (!candidates?.length) return out;
  const official = set.cardCount?.official;
  const total = set.cards.length;
  const match =
    candidates.find((c) => c.printedTotal === official && c.total === total) ??
    candidates.find((c) => c.printedTotal === official || c.total === total) ??
    (candidates.length === 1 ? candidates[0] : undefined);
  if (!match) return out;
  const { data: cards } = await ptcg<{ data: { number: string; images?: { small?: string; large?: string } }[] }>(
    `/cards?q=${encodeURIComponent(`set.id:${match.id}`)}&pageSize=250&select=number,images`,
  );
  for (const c of cards ?? []) {
    const small = c.images?.small;
    if (!small) continue;
    const large = c.images?.large;
    const tpl = large && large === small.replace(/\.png$/, '_hires.png') ? small.replace(/\.png$/, '{q}.png') : small;
    out.set(normNumber(c.number), tpl);
  }
  return out;
}
