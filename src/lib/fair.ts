// Modo feria: un lote de cartas (lo que te ofrecen y, si es un cambio, lo que das tú),
// guardado en el móvil mientras negocias.

import type { Condition, Finish, Game } from './types';

export type FairSide = 'ellos' | 'yo';

export interface LotCard {
  key: string;
  game: Game;
  cardId: string;
  lang: string;
  name: string;
  setName?: string;
  localId?: string;
  image?: string;
  finish: Finish;
  condition: Condition;
  /** Precio puesto a mano (€), si no te vale el de mercado. */
  manual?: number;
}

export interface FairLot {
  ellos: LotCard[];
  yo: LotCard[];
  /** % del valor de mercado que quieres ofrecer al comprar. */
  pct: number;
}

const KEY = 'artdeck:feria:v1';
const EMPTY: FairLot = { ellos: [], yo: [], pct: 70 };

export function loadLot(): FairLot {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as FairLot | null;
    if (v && Array.isArray(v.ellos) && Array.isArray(v.yo)) return { ...EMPTY, ...v };
  } catch {
    /* lote vacío */
  }
  return { ...EMPTY, ellos: [], yo: [] };
}

export function saveLot(lot: FairLot) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lot));
  } catch {
    /* sin espacio */
  }
  listeners.forEach((l) => l(lot));
}

const listeners = new Set<(lot: FairLot) => void>();
export function onLotChange(fn: (lot: FairLot) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function addToLot(side: FairSide, card: Omit<LotCard, 'key' | 'condition'> & { condition?: Condition }) {
  const lot = loadLot();
  lot[side] = [
    { ...card, condition: card.condition ?? 'NM', key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` },
    ...lot[side],
  ].slice(0, 300);
  saveLot(lot);
}

export interface TradeVerdict {
  emoji: string;
  title: string;
  text: string;
}

/** ¿Es justo el cambio? Comparando el valor de mercado de lo que das y lo que recibes. */
export function tradeVerdict(give: number, get: number): TradeVerdict | null {
  if (give <= 0 || get <= 0) return null;
  const diff = get - give;
  const pct = (diff / Math.max(give, get)) * 100;
  const amount = Math.abs(diff).toFixed(2).replace('.', ',');
  if (Math.abs(pct) <= 10)
    return {
      emoji: '🤝',
      title: 'Cambio justo',
      text: `La diferencia es de ${amount} € (${Math.round(Math.abs(pct))} %): está equilibrado.`,
    };
  if (diff > 0) return { emoji: '✅', title: 'Sales ganando', text: `Recibes ${amount} € más de lo que das (${Math.round(pct)} %).` };
  return {
    emoji: '⚠️',
    title: 'Sales perdiendo',
    text: `Das ${amount} € más de lo que recibes (${Math.round(-pct)} %). Pide que compensen con dinero o con otra carta.`,
  };
}
