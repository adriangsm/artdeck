import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PricePoint } from './history';
import { usdPerEur } from './onepiece';
import { round2 } from './pricing';
import { getServerUrl } from './server';
import type { Game, SealedCatalog, SealedItem, SealedKind, SealedRef } from './types';

// Precios de producto sellado, de dos fuentes gratuitas que lee tu servidor de Cloudflare:
//  - TCGplayer (mercado de EE. UU., en dólares, vía tcgcsv.com): inglés y japonés de Pokémon, inglés de One Piece.
//  - Cardmarket (Europa, en euros): GitHub Actions resume cada día su guía de precios pública y la envía a
//    tu servidor. Cardmarket no separa el sellado de los idiomas europeos (español, inglés, francés…): es
//    un mismo producto con un mismo precio. La edición japonesa sí va aparte.
// Nunca se enseña el precio de un idioma como si fuera de otro: si no hay precio para un idioma, se dice.

export const SEALED_SOURCE_NOTE = 'Precio de mercado en EE. UU. (TCGplayer), pasado a euros. Puede diferir de Cardmarket.';

export type SealedSource = 'tcgplayer' | 'cardmarket';

export interface CatalogInfo {
  code: SealedCatalog;
  label: string;
  game: Game;
  lang: string;
  source: SealedSource;
  /** Aviso corto sobre lo que significa este precio. */
  note: string;
}

const CM_EU_NOTE =
  'Precio de Cardmarket (Europa) en euros. Cardmarket vende el sellado en español, inglés, francés, alemán e italiano como un mismo producto: es un precio europeo con los idiomas mezclados, no uno solo del español.';

export const CATALOGS: CatalogInfo[] = [
  { code: 'pokemon', label: 'Pokémon (inglés)', game: 'pokemon', lang: 'en', source: 'tcgplayer', note: SEALED_SOURCE_NOTE },
  { code: 'pokemon-jp', label: 'Pokémon (japonés)', game: 'pokemon', lang: 'ja', source: 'tcgplayer', note: SEALED_SOURCE_NOTE },
  { code: 'onepiece', label: 'One Piece (inglés)', game: 'onepiece', lang: 'en', source: 'tcgplayer', note: SEALED_SOURCE_NOTE },
  { code: 'cm-pokemon-eu', label: 'Pokémon (europeo)', game: 'pokemon', lang: 'es', source: 'cardmarket', note: CM_EU_NOTE },
  {
    code: 'cm-pokemon-jp',
    label: 'Pokémon (japonés)',
    game: 'pokemon',
    lang: 'ja',
    source: 'cardmarket',
    note: 'Precio de Cardmarket (Europa) en euros de la edición japonesa.',
  },
  {
    code: 'cm-onepiece-en',
    label: 'One Piece (inglés)',
    game: 'onepiece',
    lang: 'en',
    source: 'cardmarket',
    note: 'Precio de Cardmarket (Europa) en euros de la edición inglesa.',
  },
  {
    code: 'cm-onepiece-jp',
    label: 'One Piece (japonés)',
    game: 'onepiece',
    lang: 'ja',
    source: 'cardmarket',
    note: 'Precio de Cardmarket (Europa) en euros de la edición japonesa (Cardmarket la llama «Non-English»).',
  },
];

/** Catálogos de TCGplayer (los que tienen fechas de salida, para el calendario de lanzamientos). */
export const TCG_CATALOGS = CATALOGS.filter((c) => c.source === 'tcgplayer');

export const catalogInfo = (code: SealedCatalog) => CATALOGS.find((c) => c.code === code)!;
export const isCm = (cat: SealedCatalog) => cat.startsWith('cm-');

/** Lo que eliges al buscar: juego e idioma. Cada idioma dice qué fuentes tienen su precio. */
export interface SealedChoice {
  game: Game;
  lang: string;
  label: string;
  /** Fuentes con precio de este idioma, la preferida primero. */
  sources: SealedCatalog[];
  /** Aviso extra, si el precio no es exactamente de ese idioma. */
  warning?: string;
}

export const SEALED_CHOICES: SealedChoice[] = [
  {
    game: 'pokemon',
    lang: 'es',
    label: 'Español',
    sources: ['cm-pokemon-eu'],
    warning:
      'No existe un precio solo del sellado en español. Ves el de Cardmarket (en euros), que junta en un mismo producto el español, inglés, francés, alemán e italiano.',
  },
  { game: 'pokemon', lang: 'en', label: 'Inglés', sources: ['cm-pokemon-eu', 'pokemon'] },
  { game: 'pokemon', lang: 'ja', label: 'Japonés', sources: ['cm-pokemon-jp', 'pokemon-jp'] },
  { game: 'onepiece', lang: 'en', label: 'Inglés', sources: ['cm-onepiece-en', 'onepiece'] },
  { game: 'onepiece', lang: 'ja', label: 'Japonés', sources: ['cm-onepiece-jp'] },
];

const CAT_NUM: Record<string, number> = { pokemon: 3, onepiece: 68, 'pokemon-jp': 85 };
const CM_SET: Record<string, { juego: 'pokemon' | 'onepiece'; langs: string[] }> = {
  'cm-pokemon-eu': { juego: 'pokemon', langs: ['eu'] },
  'cm-pokemon-jp': { juego: 'pokemon', langs: ['ja'] },
  'cm-onepiece-en': { juego: 'onepiece', langs: ['en'] },
  'cm-onepiece-jp': { juego: 'onepiece', langs: ['ja'] },
};

export interface SealedGroup {
  id: number;
  nombre: string;
  abrev?: string;
  fecha?: string;
}

export interface SealedProduct {
  id: number;
  nombre: string;
  imagen?: string;
  usd: { mercado?: number; bajo?: number; medio?: number };
  /** Solo Cardmarket: precios en euros. */
  eur?: { tendencia?: number; media?: number; minimo?: number; media30?: number };
  /** Solo Cardmarket: su categoría (Booster, Display, Elite Trainer Boxes…). */
  categoria?: string;
}

/** Id que entiende tu servidor para vigilar el precio (avisos). */
export const sealedWatchId = (ref: SealedRef) =>
  isCm(ref.cat) ? `cm-${CM_SET[ref.cat].juego}-${ref.product}` : `sl-${CAT_NUM[ref.cat]}-${ref.group}-${ref.product}`;

/** Precio de referencia en dólares: el de mercado (ventas reales) o, si no hay, el más bajo a la venta. */
export const refUsd = (p: SealedProduct['usd']) => p.mercado ?? p.bajo ?? p.medio;

export const toEur = (usd: number | undefined, rate: number) => (usd !== undefined && usd > 0 ? round2(usd / rate) : undefined);

/** Precio de referencia en euros de cualquier fuente: tendencia de Cardmarket, o TCGplayer pasado a euros. */
export function refEur(p: SealedProduct, rate: number | null): number | undefined {
  if (p.eur) return p.eur.tendencia ?? p.eur.media ?? p.eur.minimo;
  return rate ? toEur(refUsd(p.usd), rate) : undefined;
}

// --- Lectura con caché ---------------------------------------------------------

const TTL = 12 * 3600 * 1000;
const CACHE_PREFIX = 'artdeck:sealedcache:v1:';
const mem = new Map<string, { at: number; data: unknown }>();

/** Tu servidor aún no recibe los precios de Cardmarket (falta el paso G de la guía). */
export class CardmarketMissing extends Error {}

async function cached<T>(path: string, missing?: string): Promise<T> {
  const server = getServerUrl();
  if (!server) throw new Error('Para ver precios de sellado necesitas tu servidor (Ajustes → Servidor de precios).');
  const key = CACHE_PREFIX + path;
  const hit = mem.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data as T;
  let saved: { at: number; data: T } | null = null;
  try {
    saved = JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');
  } catch {
    saved = null;
  }
  if (saved && Date.now() - saved.at < TTL) {
    mem.set(key, saved);
    return saved.data;
  }
  try {
    const res = await fetch(`${server}${path}`);
    if (res.status === 404) {
      if (missing) throw new CardmarketMissing(missing);
      throw new Error('Tu servidor aún no tiene los precios de sellado: vuelve a pegar el código del servidor (guía, «Actualizar»).');
    }
    if (!res.ok) throw new Error(`No se pudieron leer los precios del sellado (error ${res.status}).`);
    const data = (await res.json()) as T;
    const entry = { at: Date.now(), data };
    mem.set(key, entry);
    AsyncStorage.setItem(key, JSON.stringify(entry)).catch(() => undefined);
    return data;
  } catch (e) {
    // Sin conexión: lo último guardado, aunque sea viejo.
    if (saved) return saved.data;
    throw e;
  }
}

// Cardmarket: un resumen por juego. exps: [id, nombre, fecha]; prods: [id, expansión, nombre, categoría,
// idioma, tendencia, media, mínimo, media 30 días].
type CmData = {
  fecha?: string;
  exps?: [number, string, string][];
  prods?: [number, number, string, string, string, number, number, number, number][];
};

const CM_MISSING =
  'Tu servidor aún no recibe los precios de Cardmarket. Sigue el paso G de la guía (unos 10 minutos, gratis). Mientras tanto, puedes añadirlo a mano.';

const loadCm = (juego: string) => cached<CmData>(`/sellado/cm?juego=${juego}`, CM_MISSING);

/** Fecha de los precios de Cardmarket que tiene tu servidor (o undefined si aún no hay). */
export async function cardmarketDate(juego: 'pokemon' | 'onepiece'): Promise<string | undefined> {
  try {
    return (await loadCm(juego)).fecha;
  } catch {
    return undefined;
  }
}

const pos = (v: number) => (typeof v === 'number' && v > 0 ? v : undefined);

export async function listSealedGroups(cat: SealedCatalog): Promise<SealedGroup[]> {
  if (isCm(cat)) {
    const { juego, langs } = CM_SET[cat];
    const d = await loadCm(juego);
    const has = new Set((d.prods ?? []).filter((p) => langs.includes(p[4])).map((p) => p[1]));
    return (d.exps ?? []).filter((e) => has.has(e[0])).map((e) => ({ id: e[0], nombre: e[1], fecha: e[2] || undefined }));
  }
  const d = await cached<{ grupos?: SealedGroup[] }>(`/sellado/grupos?juego=${cat}`);
  const today = new Date().toISOString().slice(0, 10);
  // Fuera lo que aún no ha salido y las cartas de eventos/promos (no tienen sellado).
  return (d.grupos ?? []).filter((g) => (!g.fecha || g.fecha <= today) && !/promo|event cards|prize pack cards|jumbo/i.test(g.nombre));
}

/** Expansiones que aún no han salido (para el calendario de lanzamientos). Solo TCGplayer tiene fechas futuras. */
export async function upcomingGroups(cat: SealedCatalog): Promise<SealedGroup[]> {
  if (isCm(cat)) return [];
  const d = await cached<{ grupos?: SealedGroup[] }>(`/sellado/grupos?juego=${cat}`);
  const today = new Date().toISOString().slice(0, 10);
  return (d.grupos ?? []).filter((g) => g.fecha && g.fecha > today).sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''));
}

export async function getSealedProducts(cat: SealedCatalog, group: number): Promise<SealedProduct[]> {
  if (isCm(cat)) {
    const { juego, langs } = CM_SET[cat];
    const d = await loadCm(juego);
    return (d.prods ?? [])
      .filter((p) => p[1] === group && langs.includes(p[4]))
      .map((p) => ({
        id: p[0],
        nombre: p[2],
        usd: {},
        categoria: p[3],
        eur: { tendencia: pos(p[5]), media: pos(p[6]), minimo: pos(p[7]), media30: pos(p[8]) },
      }));
  }
  const d = await cached<{ productos?: SealedProduct[] }>(`/sellado/productos?juego=${cat}&grupo=${group}`);
  return d.productos ?? [];
}

// --- Tipo de producto y número de sobres -----------------------------------------

/** Tipo de producto a partir del nombre en inglés (y de la categoría de Cardmarket, si la hay). */
export function kindOf(name: string, categoria?: string): SealedKind {
  const n = name.toLowerCase();
  if (categoria) {
    const c = categoria.toLowerCase();
    if (/elite trainer/.test(c)) return 'etb';
    if (/tins/.test(c)) return 'lata';
    if (/display|booster boxes/.test(c)) return /bundle/.test(n) ? 'coleccion' : 'caja';
    if (/blisters/.test(c)) return 'blister';
    if (c === 'booster') return 'sobre';
    if (/box set|theme decks|trainer kits|preconstructed|promo products/.test(c)) return 'coleccion';
  }
  if (/elite trainer box/.test(n)) return 'etb';
  if (/\btin\b|mini tin/.test(n)) return 'lata';
  if (/booster box|half booster|display|case/.test(n)) return 'caja';
  if (/blister|checklane/.test(n)) return 'blister';
  if (/booster pack|sleeved booster|\bpack\b/.test(n) && !/bundle|set of/.test(n)) return 'sobre';
  if (/collection|premium|box|bundle|deck|kit/.test(n)) return 'coleccion';
  return 'otro';
}

/** Cuántos sobres trae, si se puede saber por el nombre (orientativo). */
export function packsIn(name: string, catIn: SealedCatalog): number | undefined {
  const n = name.toLowerCase();
  const cat: SealedCatalog = catIn === 'cm-pokemon-eu' ? 'pokemon' : catIn === 'cm-pokemon-jp' ? 'pokemon-jp' : isCm(catIn) ? 'onepiece' : catIn;
  if (/case|display/.test(n)) return undefined; // cajas de cajas: no comparamos
  const explicit = /\((\d{1,2}) boosters?\)/.exec(n);
  if (explicit) return Number(explicit[1]);
  const setOf = /\[set of (\d+)\]/.exec(n);
  if (setOf && /pack/.test(n)) return Number(setOf[1]);
  if (/half booster box/.test(n)) return 18;
  if (/booster box/.test(n))
    return cat === 'onepiece'
      ? 24
      : cat === 'pokemon-jp'
        ? /high class|vstar universe|shiny treasure|terastal festival|151/.test(n)
          ? 10
          : 30
        : 36;
  if (/elite trainer box/.test(n)) return 9;
  if (/booster bundle/.test(n)) return 6;
  if (/build & battle box/.test(n)) return 4;
  if (/3 pack blister/.test(n)) return 3;
  if (/premium checklane/.test(n)) return 2;
  if (/sleeved booster pack|booster pack|single pack blister|1-pack blister/.test(n)) return 1;
  if (/ booster( \(non-english\))?$/.test(n) && !/\(\d+ cards\)/.test(n)) return 1; // nombre de Cardmarket
  return undefined;
}

/** El sobre suelto de la misma expansión, para comparar precio por sobre. */
export function loosePack(products: SealedProduct[]): SealedProduct | undefined {
  const name = (p: SealedProduct) => p.nombre.toLowerCase();
  const cm = products.filter((p) => p.eur);
  if (cm.length)
    return cm.find(
      (p) =>
        p.categoria === 'Booster' &&
        / booster( \(non-english\))?$/.test(name(p)) &&
        !/sleeved|promotion|box/.test(name(p)) &&
        refEur(p, null) !== undefined,
    );
  return (
    products.find((p) => / booster pack$/.test(name(p)) && !/sleeved/.test(name(p)) && refUsd(p.usd) !== undefined) ??
    products.find(
      (p) => /booster pack/.test(name(p)) && !/sleeved|bundle|set of|case|display|box/.test(name(p)) && refUsd(p.usd) !== undefined,
    )
  );
}

// --- Historial de precios del sellado (en el móvil) ------------------------------

const HIST_KEY = 'artdeck:sealedhist:v1';
const MAX_POINTS = 400;

export async function loadSealedHistory(): Promise<Record<string, PricePoint[]>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(HIST_KEY)) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

async function addSealedPoint(id: string, eurPrice: number) {
  const h = await loadSealedHistory();
  const d = new Date().toISOString().slice(0, 10);
  const list = h[id] ?? [];
  const last = list[list.length - 1];
  if (last?.d === d) last.p = eurPrice;
  else list.push({ d, p: eurPrice });
  if (list.length > MAX_POINTS) list.splice(0, list.length - MAX_POINTS);
  h[id] = list;
  await AsyncStorage.setItem(HIST_KEY, JSON.stringify(h));
}

/** Guarda el precio de hoy de un producto (también de los que solo miras). */
export function rememberPrice(ref: SealedRef, eurPrice: number | undefined) {
  if (eurPrice !== undefined) addSealedPoint(sealedWatchId(ref), eurPrice).catch(() => undefined);
}

// --- Actualización automática de tu sellado ---------------------------------------

let refreshing: Promise<number> | null = null;

/**
 * Pone al día el precio del sellado enlazado a TCGplayer o Cardmarket (como mucho cada 12 h por producto).
 * Devuelve cuántos productos cambiaron.
 */
export function refreshSealedPrices(items: SealedItem[], update: (id: string, patch: Partial<SealedItem>) => void): Promise<number> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const due = items.filter((s) => s.tcg && (!s.priceDate || Date.now() - Date.parse(s.priceDate) > TTL));
    if (!due.length || !getServerUrl()) return 0;
    const rate = await usdPerEur();
    const groups = new Map<string, SealedItem[]>();
    for (const s of due) {
      const k = `${s.tcg!.cat}:${s.tcg!.group}`;
      groups.set(k, [...(groups.get(k) ?? []), s]);
    }
    let changed = 0;
    for (const list of groups.values()) {
      const { cat, group } = list[0].tcg!;
      let products: SealedProduct[];
      try {
        products = await getSealedProducts(cat, group);
      } catch {
        continue;
      }
      for (const s of list) {
        const p = products.find((x) => x.id === s.tcg!.product);
        if (!p) continue;
        const usd = p.eur ? undefined : refUsd(p.usd);
        const value = refEur(p, rate);
        if (value === undefined) continue;
        rememberPrice(s.tcg!, value);
        update(s.id, { marketPrice: value, usd, priceSource: p.eur ? 'cardmarket' : 'tcgplayer', priceDate: new Date().toISOString() });
        changed++;
      }
    }
    return changed;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

// --- ¿Abrir o guardar? -------------------------------------------------------------

export interface OpenOrKeep {
  verdict: 'guardar' | 'abrir' | 'indiferente';
  title: string;
  reasons: string[];
  perPack?: number; // € por sobre dentro del producto
  loosePack?: number; // € del sobre suelto
}

/**
 * Orientación para decidir si abrir o guardar cerrado. Se basa en el precio por sobre comparado con el
 * sobre suelto, la tendencia de tu historial y la antigüedad de la expansión. No es asesoramiento financiero.
 */
export function openOrKeep(input: {
  name: string;
  cat: SealedCatalog;
  price?: number; // € del producto
  loose?: number; // € del sobre suelto
  history?: PricePoint[];
  released?: string; // fecha de la expansión
}): OpenOrKeep {
  const reasons: string[] = [];
  let keep = 0;
  const packs = packsIn(input.name, input.cat);
  const perPack = input.price !== undefined && packs ? round2(input.price / packs) : undefined;
  if (perPack !== undefined && input.loose !== undefined && packs && packs > 1) {
    const ratio = perPack / input.loose;
    if (ratio > 1.1) {
      keep += 2;
      reasons.push(
        `Cerrado vale más: sale a ${perPack.toFixed(2).replace('.', ',')} € por sobre y el sobre suelto está a ${input.loose.toFixed(2).replace('.', ',')} €. Al abrirlo pierdes ese extra.`,
      );
    } else if (ratio < 0.9) {
      keep -= 1;
      reasons.push(
        `Sale barato por sobre (${perPack.toFixed(2).replace('.', ',')} € frente a ${input.loose.toFixed(2).replace('.', ',')} € el suelto): si te apetece abrir, es una buena forma de hacerlo.`,
      );
    } else reasons.push(`El precio por sobre (${perPack.toFixed(2).replace('.', ',')} €) es parecido al del sobre suelto.`);
  }
  const h = input.history ?? [];
  if (h.length >= 2) {
    const first = h[0].p;
    const last = h[h.length - 1].p;
    const days = Math.max(1, Math.round((Date.parse(h[h.length - 1].d) - Date.parse(h[0].d)) / 86400000));
    const pct = ((last - first) / first) * 100;
    if (days >= 7 && pct >= 8) {
      keep += 1;
      reasons.push(`Ha subido un ${Math.round(pct)} % en ${days} días.`);
    } else if (days >= 7 && pct <= -8) {
      keep -= 1;
      reasons.push(`Ha bajado un ${Math.round(-pct)} % en ${days} días.`);
    }
  }
  if (input.released) {
    const years = (Date.now() - Date.parse(input.released)) / (365.25 * 86400000);
    if (years >= 2) {
      keep += 1;
      reasons.push('La expansión tiene más de 2 años: ya casi no se reimprime y el sellado suele revalorizarse.');
    } else if (years < 0.5) {
      reasons.push('La expansión es muy reciente: los precios aún se están asentando (pueden bajar con las reimpresiones).');
    }
  }
  reasons.push('Abrir para vender las cartas casi nunca compensa: de media, lo que sale en un sobre vale menos que el sobre.');
  const verdict = keep >= 2 ? 'guardar' : keep <= -1 ? 'abrir' : 'indiferente';
  const title =
    verdict === 'guardar'
      ? '📦 Mejor guardarlo cerrado'
      : verdict === 'abrir'
        ? '✂️ Si te apetece, ábrelo: cerrado no gana mucho'
        : '⚖️ Da un poco igual: decide por lo que disfrutes';
  return { verdict, title, reasons, perPack, loosePack: input.loose };
}

// --- El mismo producto en Cardmarket ----------------------------------------------------

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[a-z0-9]{1,6}:\s*/, '') // «SV08: Surging Sparks» → «surging sparks»
    .replace(/pok[eé]mon center/g, 'pokemoncenter')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w && !['the', 'and', 'of', 'tcg', 'pack', 'packs'].includes(w));

/**
 * Busca en Cardmarket el mismo producto que uno de TCGplayer (por expansión y nombre), para tener su
 * precio en euros. Devuelve null si no hay uno claramente igual.
 */
export async function cardmarketTwin(
  tcgCat: SealedCatalog,
  name: string,
  setName: string | undefined,
): Promise<{ ref: SealedRef; product: SealedProduct } | null> {
  const cat: SealedCatalog | undefined = tcgCat === 'pokemon' ? 'cm-pokemon-eu' : tcgCat === 'pokemon-jp' ? 'cm-pokemon-jp' : tcgCat === 'onepiece' ? 'cm-onepiece-en' : undefined;
  if (!cat || !setName) return null;
  const setWords = words(setName).join(' ');
  const groups = await listSealedGroups(cat);
  const group = groups.find((g) => {
    const gw = words(g.nombre).join(' ');
    return gw.length >= 4 && (setWords === gw || setWords.endsWith(gw) || gw.endsWith(setWords));
  });
  if (!group) return null;
  const products = await getSealedProducts(cat, group.id);
  const target = new Set(words(name));
  let best: { p: SealedProduct; score: number } | null = null;
  for (const p of products) {
    const w = new Set(words(p.nombre));
    const common = [...target].filter((x) => w.has(x)).length;
    const score = common / Math.max(target.size, w.size);
    if (!best || score > best.score) best = { p, score };
  }
  if (!best || best.score < 0.75) return null;
  return { ref: { cat, group: group.id, product: best.p.id, set: group.nombre }, product: best.p };
}
