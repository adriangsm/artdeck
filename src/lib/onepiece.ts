// Catálogo de One Piece Card Game (optcgapi.com, gratuito, en inglés).
// Precios: mercado de TCGplayer en dólares, pasados a euros con el cambio del
// Banco Central Europeo (a través de tu servidor) o con un cambio aproximado.
//
// Para que todo lo demás (colección, alertas, historial, analista) funcione
// igual que con Pokémon, las cartas de One Piece usan ids con el prefijo "op:"
// (p. ej. "op:OP01-001_p1") y su precio se presenta con la misma forma que el
// de Cardmarket.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getServerUrl } from './server';
import type { CardBrief, CardDetail, SetBrief } from './tcgdex';

export const OP_PREFIX = 'op:';
export const isOnePiece = (cardId: string) => cardId.startsWith(OP_PREFIX);

const DIRECT = 'https://optcgapi.com/api';
const TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; data: unknown }>();

/** Carta tal y como la da optcgapi.com. */
export interface OpRawCard {
  card_set_id: string; // "OP01-001" (compartido por las versiones alternativas)
  card_image_id: string; // "OP01-001_p1" (único)
  card_name: string;
  set_name?: string;
  set_id?: string;
  rarity?: string;
  card_color?: string;
  card_type?: string;
  card_text?: string;
  card_cost?: string | null;
  card_power?: string | number | null;
  counter_amount?: number | null;
  life?: string | number | null;
  attribute?: string | null;
  sub_types?: string | null;
  market_price?: number | null;
  inventory_price?: number | null;
  date_scraped?: string;
  card_image?: string;
}

async function opGet<T>(path: string): Promise<T> {
  const server = getServerUrl();
  const url = server ? `${server}/onepiece/${path}` : `${DIRECT}/${path}/`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data as T;
  let res: Response | undefined;
  for (let i = 0; i < 2; i++) {
    try {
      res = await fetch(url);
      if (res.ok || res.status < 500) break;
    } catch {
      res = undefined;
    }
    await new Promise((r) => setTimeout(r, 700));
  }
  if (!res) {
    throw new Error(
      server
        ? 'No se pudo conectar con el catálogo de One Piece'
        : 'No se pudo conectar con el catálogo de One Piece. Si falla siempre, configura tu servidor en Ajustes.',
    );
  }
  if (!res.ok) throw new Error(res.status === 404 ? 'No encontrado' : `Error ${res.status} del catálogo de One Piece`);
  const data = (await res.json()) as T;
  cache.set(url, { at: Date.now(), data });
  return data;
}

// --- Cambio de moneda --------------------------------------------------------

const FX_KEY = 'artdeck:fx:v1';
/** Dólares por euro si no hay dato (aproximado). */
export const DEFAULT_USD_PER_EUR = 1.17;
let fx: { usd: number; fecha?: string; fuente: string } | null = null;
let fxLoading: Promise<number> | null = null;

/** Dólares por 1 euro. Se actualiza como mucho cada 12 h. */
export function usdPerEur(): Promise<number> {
  if (fx) return Promise.resolve(fx.usd);
  if (!fxLoading) {
    fxLoading = (async () => {
      try {
        const saved = JSON.parse((await AsyncStorage.getItem(FX_KEY)) ?? 'null') as { usd: number; at: number; fecha?: string } | null;
        if (saved && saved.usd > 0.3 && saved.usd < 3 && Date.now() - saved.at < 12 * 3600 * 1000) {
          fx = { usd: saved.usd, fecha: saved.fecha, fuente: 'BCE' };
          return saved.usd;
        }
        const server = getServerUrl();
        if (server) {
          const res = await fetch(`${server}/cambio`);
          if (res.ok) {
            const j = (await res.json()) as { usd?: number; fecha?: string };
            if (typeof j.usd === 'number' && j.usd > 0.3 && j.usd < 3) {
              fx = { usd: j.usd, fecha: j.fecha, fuente: 'BCE' };
              await AsyncStorage.setItem(FX_KEY, JSON.stringify({ usd: j.usd, fecha: j.fecha, at: Date.now() }));
              return j.usd;
            }
          }
        }
        if (saved && saved.usd > 0.3 && saved.usd < 3) {
          fx = { usd: saved.usd, fecha: saved.fecha, fuente: 'BCE (guardado)' };
          return saved.usd;
        }
      } catch {
        /* usamos el aproximado */
      }
      fx = { usd: DEFAULT_USD_PER_EUR, fuente: 'aproximado' };
      return DEFAULT_USD_PER_EUR;
    })().finally(() => {
      fxLoading = null;
    });
  }
  return fxLoading;
}

export function fxInfo(): { usd: number; fecha?: string; fuente: string } | null {
  return fx;
}

// --- Expansiones y cartas -----------------------------------------------------

export interface OpSet extends SetBrief {
  kind: 'set' | 'deck' | 'promo';
}

const toBrief = (c: OpRawCard): CardBrief => ({
  id: OP_PREFIX + c.card_image_id,
  localId: c.card_set_id,
  name: c.card_name,
  image: c.card_image,
});

function clean(list: unknown): OpRawCard[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: OpRawCard[] = [];
  for (const c of list as OpRawCard[]) {
    if (!c || typeof c.card_image_id !== 'string' || typeof c.card_set_id !== 'string' || seen.has(c.card_image_id)) continue;
    // Solo ids con formato de carta (evita inyectar rutas en las peticiones).
    if (!/^[A-Za-z0-9_-]{3,30}$/.test(c.card_image_id)) continue;
    seen.add(c.card_image_id);
    out.push({ ...c, card_name: typeof c.card_name === 'string' ? c.card_name : c.card_set_id });
  }
  return out;
}

export async function listOpSets(): Promise<OpSet[]> {
  const [sets, decks] = await Promise.all([
    opGet<{ set_id: string; set_name: string }[]>('allSets'),
    opGet<{ structure_deck_id: string; structure_deck_name: string }[]>('allDecks').catch(() => []),
  ]);
  const out: OpSet[] = [];
  for (const s of Array.isArray(sets) ? sets : []) {
    if (s && /^[A-Z]{2,4}-\d{2,3}$/.test(s.set_id))
      out.push({ id: s.set_id, name: s.set_name ?? s.set_id, kind: 'set', cardCount: { total: 0, official: 0 } });
  }
  for (const d of Array.isArray(decks) ? decks : []) {
    if (d && /^ST-\d{2,3}$/.test(d.structure_deck_id)) {
      out.push({
        id: d.structure_deck_id,
        name: d.structure_deck_name ?? d.structure_deck_id,
        kind: 'deck',
        cardCount: { total: 0, official: 0 },
      });
    }
  }
  out.push({ id: 'PROMO', name: 'Promos', kind: 'promo', cardCount: { total: 0, official: 0 } });
  // Más recientes primero dentro de cada tipo.
  return [
    ...out.filter((s) => s.kind === 'set').reverse(),
    ...out.filter((s) => s.kind === 'deck').reverse(),
    ...out.filter((s) => s.kind === 'promo'),
  ];
}

export async function getOpSetCards(setId: string): Promise<OpRawCard[]> {
  if (setId === 'PROMO') return clean(await opGet('allPromoCards'));
  if (/^ST-\d{2,3}$/.test(setId)) return clean(await opGet(`decks/${setId}`));
  if (/^[A-Z]{2,4}-\d{2,3}$/.test(setId)) return clean(await opGet(`sets/${setId}`));
  throw new Error('Expansión no válida');
}

export async function getOpSet(setId: string): Promise<{ set: OpSet; cards: CardBrief[]; raw: OpRawCard[] }> {
  const [sets, raw] = await Promise.all([listOpSets().catch(() => [] as OpSet[]), getOpSetCards(setId)]);
  const set = sets.find((s) => s.id === setId) ?? {
    id: setId,
    name: raw[0]?.set_name ?? setId,
    kind: 'set' as const,
    cardCount: { total: 0, official: 0 },
  };
  const sorted = [...raw].sort((a, b) => a.card_image_id.localeCompare(b.card_image_id, 'en', { numeric: true }));
  return {
    set: { ...set, cardCount: { total: sorted.length, official: new Set(sorted.map((c) => c.card_set_id)).size } },
    cards: sorted.map(toBrief),
    raw: sorted,
  };
}

/** Todas las versiones de una carta ("OP01-001" y sus alternativas). */
async function versionsOf(cardSetId: string): Promise<OpRawCard[]> {
  if (!/^[A-Z0-9-]{3,20}$/.test(cardSetId)) throw new Error('Carta no válida');
  if (/^ST\d/.test(cardSetId)) return clean(await opGet(`decks/card/${cardSetId}`));
  if (/^P-/.test(cardSetId)) return clean(await opGet('allPromoCards')).filter((c) => c.card_set_id === cardSetId);
  return clean(await opGet(`sets/card/${cardSetId}`));
}

export async function getOpRaw(cardId: string): Promise<{ card: OpRawCard; versions: OpRawCard[] }> {
  const imageId = cardId.replace(OP_PREFIX, '');
  const setCardId = imageId.replace(/_.*$/, '');
  const versions = await versionsOf(setCardId);
  const card = versions.find((v) => v.card_image_id === imageId);
  if (!card) throw new Error('Carta no encontrada');
  return { card, versions };
}

/** Detalle con la misma forma que una carta Pokémon (precio en EUR). */
export async function getOpCardDetail(cardId: string): Promise<CardDetail> {
  const [{ card }, rate] = await Promise.all([getOpRaw(cardId), usdPerEur()]);
  return opToDetail(card, rate);
}

export function opToDetail(card: OpRawCard, usdPerEurRate: number): CardDetail {
  const eur = (usd: number | null | undefined) =>
    typeof usd === 'number' && usd > 0 ? Math.round((usd / usdPerEurRate) * 100) / 100 : undefined;
  const market = eur(card.market_price);
  return {
    id: OP_PREFIX + card.card_image_id,
    localId: card.card_set_id,
    name: card.card_name,
    image: card.card_image,
    category: card.card_type,
    rarity: card.rarity,
    set: { id: card.set_id ?? '', name: card.set_name ?? '', cardCount: { total: 0, official: 0 } },
    pricing: {
      cardmarket:
        market !== undefined
          ? { updated: card.date_scraped, unit: 'EUR', trend: market, avg: market, low: eur(card.inventory_price) ?? market }
          : null,
    },
  };
}

let allCards: Promise<OpRawCard[]> | null = null;

/** Búsqueda por nombre en todo el catálogo (se descarga una vez por sesión). */
export async function searchOp(name: string): Promise<CardBrief[]> {
  const q = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (q.length < 2) return [];
  if (!allCards) {
    allCards = Promise.all([
      opGet('allSetCards').then(clean),
      opGet('allSTCards')
        .then(clean)
        .catch(() => []),
      opGet('allPromoCards')
        .then(clean)
        .catch(() => []),
    ])
      .then((lists) => clean(lists.flat()))
      .catch((e: unknown) => {
        allCards = null;
        throw e;
      });
  }
  const list = await allCards;
  const fold = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  return list
    .filter((c) => fold(c.card_name).includes(q) || c.card_set_id.toLowerCase() === q)
    .slice(0, 90)
    .map(toBrief);
}

// --- Escáner -------------------------------------------------------------------

/** Código impreso abajo a la derecha: OP01-001, ST10-005, EB01-012, PRB01-001, P-034. */
export function parseOpCodes(raw: string): string[] {
  const text = raw
    .toUpperCase()
    .replace(/[–—_~]/g, '-')
    // El OCR confunde la O con el 0 y la B con el 8 en el prefijo.
    .replace(/\b0P(?=\s?\d)/g, 'OP')
    .replace(/\bPR8(?=\s?\d)/g, 'PRB')
    .replace(/\bE8(?=\s?\d)/g, 'EB')
    .replace(/\b5T(?=\s?\d)/g, 'ST');
  const out: string[] = [];
  const push = (c: string) => {
    if (!out.includes(c)) out.push(c);
  };
  const fixDigits = (s: string) => s.replace(/O/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
  for (const m of text.matchAll(/\b(OP|ST|EB|PRB)\s?([0-9OIL]{2})\s?-\s?([0-9OILSB]{3})\b/g)) {
    push(`${m[1]}${fixDigits(m[2])}-${fixDigits(m[3])}`);
  }
  for (const m of text.matchAll(/\bP\s?-\s?([0-9OILSB]{3})\b/g)) push(`P-${fixDigits(m[1])}`);
  return out;
}

/** Todas las versiones (normal y alternativas) de un código, para el escáner. */
export async function opCardsByCode(code: string): Promise<(CardBrief & { setName: string; rarity?: string })[]> {
  const versions = await versionsOf(code).catch(() => [] as OpRawCard[]);
  return versions
    .sort((a, b) => a.card_image_id.localeCompare(b.card_image_id, 'en', { numeric: true }))
    .map((c) => ({ ...toBrief(c), setName: c.set_name ?? c.set_id ?? '', rarity: c.rarity }));
}
