import type { CardDetail } from './tcgdex';
import type { Condition, Finish } from './types';

// Cardmarket no da acceso a su API a cuentas nuevas, así que el precio por
// estado es una ESTIMACIÓN: partimos del precio de tendencia (que corresponde
// sobre todo a copias en buen estado) y aplicamos un descuento por estado.
// Estos factores son un punto de partida y se calibrarán con datos reales.
export const CONDITION_FACTOR: Record<Condition, number> = {
  MT: 1.05,
  NM: 1.0,
  EX: 0.8,
  GD: 0.65,
  LP: 0.5,
  PL: 0.35,
  PO: 0.2,
};

export interface MarketPrice {
  trend?: number;
  avg1?: number;
  avg?: number;
  low?: number;
  avg7?: number;
  avg30?: number;
  updated?: string;
}

/** Precios de Cardmarket (EUR) para el acabado indicado. */
export function cardmarketPrice(card: CardDetail | undefined, finish: Finish): MarketPrice | undefined {
  const cm = card?.pricing?.cardmarket;
  if (!cm) return undefined;
  const holo = finish === 'holo' || finish === 'reverse';
  const pick = (base: number | undefined, h: number | undefined) => (holo && h ? h : base);
  return {
    trend: pick(cm.trend, cm['trend-holo']),
    avg: pick(cm.avg, cm['avg-holo']),
    low: pick(cm.low, cm['low-holo']),
    avg1: pick(cm.avg1, cm['avg1-holo']),
    avg7: pick(cm.avg7, cm['avg7-holo']),
    avg30: pick(cm.avg30, cm['avg30-holo']),
    updated: cm.updated,
  };
}

/** Precio estimado de una copia según su estado. */
export function estimatePrice(card: CardDetail | undefined, finish: Finish, condition: Condition): number | undefined {
  const p = cardmarketPrice(card, finish);
  const base = p?.trend ?? p?.avg30 ?? p?.avg;
  return base === undefined ? undefined : round2(base * CONDITION_FACTOR[condition]);
}

/** Variación de la media de 7 días respecto a la de 30 días, en %. */
export function shortTermChange(p: MarketPrice | undefined): number | undefined {
  if (!p?.avg7 || !p?.avg30) return undefined;
  return round2(((p.avg7 - p.avg30) / p.avg30) * 100);
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function eur(n: number | undefined): string {
  if (n === undefined || Number.isNaN(n)) return '—';
  return `${n.toFixed(2).replace('.', ',')} €`;
}
