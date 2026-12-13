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
  const res = await fetch(url);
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
