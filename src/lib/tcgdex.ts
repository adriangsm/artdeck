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
  return base ? `${base}/${quality}.webp` : undefined;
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

/** Rellena las imágenes que faltan con las de la edición en inglés. */
export async function fillMissingImages<T extends CardBrief>(lang: string, cards: T[]): Promise<T[]> {
  if (lang === FALLBACK_LANG) return cards;
  const missing = cards.filter((c) => !c.image);
  if (missing.length === 0) return cards;
  const setIds = [...new Set(missing.map((c) => setIdOf(c.id)))].slice(0, 8);
  const images = new Map<string, string>();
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
  return cards.map((c) => (c.image || !images.has(c.id) ? c : { ...c, image: images.get(c.id), imageFallback: true }));
}

/** Imagen de una carta concreta, con respaldo en inglés. */
export async function cardImageFallback(lang: string, card: CardDetail): Promise<string | undefined> {
  if (card.image || lang === FALLBACK_LANG) return card.image;
  try {
    return (await getCard(FALLBACK_LANG, card.id)).image;
  } catch {
    return undefined;
  }
}
