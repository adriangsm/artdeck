import AsyncStorage from '@react-native-async-storage/async-storage';
import { cardmarketPrice } from './pricing';
import type { CardDetail } from './tcgdex';
import type { Finish } from './types';

// Historial de precios propio: cada día que abres la app se guarda el precio
// de tendencia de Cardmarket de las cartas de tu colección y deseos.
// Se guarda en el móvil (y en la copia de seguridad) y crece con el tiempo.

export interface PricePoint {
  d: string; // fecha "AAAA-MM-DD"
  p: number; // precio en EUR
}

export type PriceHistory = Record<string, PricePoint[]>; // clave "idioma:idCarta:acabado"

const KEY = 'artdeck:history:v1';
const MAX_POINTS = 730; // dos años por carta

export const historyKey = (lang: string, cardId: string, finish: Finish) =>
  `${lang}:${cardId}:${finish === 'holo' || finish === 'reverse' ? 'holo' : 'normal'}`;

export const today = () => new Date().toISOString().slice(0, 10);

export async function loadHistory(): Promise<PriceHistory> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as PriceHistory) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveHistory(h: PriceHistory): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(h));
}

/** Añade el precio de hoy (si no estaba ya). Devuelve true si cambió algo. */
export function addSnapshot(h: PriceHistory, lang: string, card: CardDetail, finish: Finish, date = today()): boolean {
  const price = cardmarketPrice(card, finish)?.trend;
  if (price === undefined || !(price > 0)) return false;
  const key = historyKey(lang, card.id, finish);
  const list = h[key] ?? [];
  const last = list[list.length - 1];
  if (last?.d === date) {
    if (last.p === price) return false;
    last.p = price;
  } else {
    list.push({ d: date, p: price });
    if (list.length > MAX_POINTS) list.splice(0, list.length - MAX_POINTS);
  }
  h[key] = list;
  return true;
}

/** Puntos para la gráfica: tu historial y, si aún es corto, las medias de Cardmarket como referencia. */
export function chartPoints(h: PriceHistory, lang: string, card: CardDetail, finish: Finish): { points: PricePoint[]; estimated: boolean } {
  const own = h[historyKey(lang, card.id, finish)] ?? [];
  if (own.length >= 5) return { points: own, estimated: false };
  const cm = cardmarketPrice(card, finish);
  const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
  const ref: PricePoint[] = [];
  if (cm?.avg30) ref.push({ d: day(30), p: cm.avg30 });
  if (cm?.avg7) ref.push({ d: day(7), p: cm.avg7 });
  if (cm?.avg1) ref.push({ d: day(1), p: cm.avg1 });
  const merged = new Map<string, number>();
  for (const pt of [...ref, ...own]) merged.set(pt.d, pt.p);
  const points = [...merged.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([d, p]) => ({ d, p }));
  return { points, estimated: own.length < 5 };
}

/** Precio de hace N días o más (el punto más cercano), para comparar. */
export function priceDaysAgo(list: PricePoint[] | undefined, days: number): PricePoint | undefined {
  if (!list?.length) return undefined;
  const limit = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  let found: PricePoint | undefined;
  for (const pt of list) if (pt.d <= limit) found = pt;
  return found;
}
