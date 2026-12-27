import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PricePoint } from './history';
import { usdPerEur } from './onepiece';
import { round2 } from './pricing';
import { getServerUrl } from './server';
import type { Game, SealedCatalog, SealedItem, SealedKind, SealedRef } from './types';

// Precios de producto sellado: datos diarios de TCGplayer (mercado de EE. UU., en dólares) que tu
// servidor de Cloudflare lee de tcgcsv.com. Se pasan a euros con el cambio del Banco Central Europeo.

export const SEALED_SOURCE_NOTE = 'Precio de mercado en EE. UU. (TCGplayer), pasado a euros. Puede diferir de Cardmarket.';

export const CATALOGS: { code: SealedCatalog; label: string; game: Game; lang: string }[] = [
  { code: 'pokemon', label: 'Pokémon (inglés)', game: 'pokemon', lang: 'en' },
  { code: 'pokemon-jp', label: 'Pokémon (japonés)', game: 'pokemon', lang: 'ja' },
  { code: 'onepiece', label: 'One Piece', game: 'onepiece', lang: 'en' },
];

const CAT_NUM: Record<SealedCatalog, number> = { pokemon: 3, onepiece: 68, 'pokemon-jp': 85 };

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
}

/** Id que entiende tu servidor para vigilar el precio (avisos): sl-<catálogo>-<expansión>-<producto>. */
export const sealedWatchId = (ref: SealedRef) => `sl-${CAT_NUM[ref.cat]}-${ref.group}-${ref.product}`;

/** Precio de referencia en dólares: el de mercado (ventas reales) o, si no hay, el más bajo a la venta. */
export const refUsd = (p: SealedProduct['usd']) => p.mercado ?? p.bajo ?? p.medio;

export const toEur = (usd: number | undefined, rate: number) => (usd !== undefined && usd > 0 ? round2(usd / rate) : undefined);

// --- Lectura con caché ---------------------------------------------------------

const TTL = 12 * 3600 * 1000;
const CACHE_PREFIX = 'artdeck:sealedcache:v1:';
const mem = new Map<string, { at: number; data: unknown }>();

async function cached<T>(path: string): Promise<T> {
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
    if (res.status === 404)
      throw new Error('Tu servidor aún no tiene los precios de sellado: vuelve a pegar el código del servidor (guía, «Actualizar»).');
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

export async function listSealedGroups(cat: SealedCatalog): Promise<SealedGroup[]> {
  const d = await cached<{ grupos?: SealedGroup[] }>(`/sellado/grupos?juego=${cat}`);
  const today = new Date().toISOString().slice(0, 10);
  // Fuera lo que aún no ha salido y las cartas de eventos/promos (no tienen sellado).
  return (d.grupos ?? []).filter((g) => (!g.fecha || g.fecha <= today) && !/promo|event cards|prize pack cards|jumbo/i.test(g.nombre));
}

/** Expansiones que aún no han salido (para el calendario de lanzamientos). */
export async function upcomingGroups(cat: SealedCatalog): Promise<SealedGroup[]> {
  const d = await cached<{ grupos?: SealedGroup[] }>(`/sellado/grupos?juego=${cat}`);
  const today = new Date().toISOString().slice(0, 10);
  return (d.grupos ?? []).filter((g) => g.fecha && g.fecha > today).sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''));
}

export async function getSealedProducts(cat: SealedCatalog, group: number): Promise<SealedProduct[]> {
  const d = await cached<{ productos?: SealedProduct[] }>(`/sellado/productos?juego=${cat}&grupo=${group}`);
  return d.productos ?? [];
}

// --- Tipo de producto y número de sobres -----------------------------------------

/** Tipo de producto a partir del nombre en inglés de TCGplayer. */
export function kindOf(name: string): SealedKind {
  const n = name.toLowerCase();
  if (/elite trainer box/.test(n)) return 'etb';
  if (/\btin\b|mini tin/.test(n)) return 'lata';
  if (/booster box|half booster|display|case/.test(n)) return 'caja';
  if (/blister|checklane/.test(n)) return 'blister';
  if (/booster pack|sleeved booster|\bpack\b/.test(n) && !/bundle|set of/.test(n)) return 'sobre';
  if (/collection|premium|box|bundle|deck|kit/.test(n)) return 'coleccion';
  return 'otro';
}

/** Cuántos sobres trae, si se puede saber por el nombre (orientativo). */
export function packsIn(name: string, cat: SealedCatalog): number | undefined {
  const n = name.toLowerCase();
  if (/case|display/.test(n)) return undefined; // cajas de cajas: no comparamos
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
  if (/sleeved booster pack|booster pack|single pack blister/.test(n)) return 1;
  return undefined;
}

/** El sobre suelto de la misma expansión, para comparar precio por sobre. */
export function loosePack(products: SealedProduct[]): SealedProduct | undefined {
  const name = (p: SealedProduct) => p.nombre.toLowerCase();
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
 * Pone al día el precio del sellado enlazado a TCGplayer (como mucho cada 12 h por producto).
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
        const usd = p ? refUsd(p.usd) : undefined;
        const value = toEur(usd, rate);
        if (value === undefined) continue;
        rememberPrice(s.tcg!, value);
        update(s.id, { marketPrice: value, usd, priceSource: 'tcgplayer', priceDate: new Date().toISOString() });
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
