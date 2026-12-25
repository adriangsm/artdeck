// Lo que cuesta gradear en cada empresa y si compensa. Las tarifas cambian a
// menudo (y a veces se pausan niveles), así que son editables en Ajustes.

import type { Settings } from './storage';

export interface FeeInfo {
  /** Precio por carta en euros (aprox.). */
  fee: number;
  /** Nivel de servicio al que corresponde. */
  tier: string;
}

/**
 * Tarifas de referencia (diciembre de 2026), del nivel más barato abierto, pasadas
 * a euros de forma aproximada. Fuentes: webs de cada empresa y comparativas.
 */
export const DEFAULT_FEES: Record<string, FeeInfo> = {
  PSA: { fee: 35, tier: 'Value (hasta 500 $ de valor)' },
  BGS: { fee: 69, tier: 'Express (los niveles baratos están pausados)' },
  CGC: { fee: 15, tier: 'Bulk (mín. 25 cartas; si no, Economy ≈ 17 €)' },
  SGC: { fee: 43, tier: 'Standard' },
  TAG: { fee: 128, tier: 'Priority (los niveles baratos están pausados)' },
  ACE: { fee: 14, tier: 'Basic (12 £)' },
};

/** Envío y seguro, repartido por carta (ida y vuelta, aprox.). */
export const DEFAULT_SHIPPING = 12;

export const FEES_DATE = 'diciembre de 2026';

export function feeFor(settings: Settings, company: string): number {
  const own = settings.gradingFees?.[company];
  return typeof own === 'number' && own >= 0 ? own : (DEFAULT_FEES[company]?.fee ?? 30);
}

export function shippingCost(settings: Settings): number {
  const s = settings.gradingShipping;
  return typeof s === 'number' && s >= 0 ? s : DEFAULT_SHIPPING;
}

export interface WorthIt {
  company: string;
  /** Valor gradeada a la nota estimada (€). */
  value: number;
  /** Valor si saca una nota menos (€), si hay ventas. */
  valueLower?: number;
  cost: number;
  /** Ganancia frente a venderla sin gradear, ya restado lo que cuesta gradear. */
  net: number;
  netLower?: number;
}

export type Verdict = 'si' | 'justo' | 'no' | 'sinDatos';

/** Mejor empresa para gradear y si compensa. */
export function verdict(list: WorthIt[]): { verdict: Verdict; best?: WorthIt } {
  if (!list.length) return { verdict: 'sinDatos' };
  const best = [...list].sort((a, b) => b.net - a.net)[0];
  if (best.net <= 0) return { verdict: 'no', best };
  // Compensa de verdad si gana algo claro y no pierde dinero con una nota menos.
  const safe = best.netLower === undefined || best.netLower >= 0;
  if (best.net >= Math.max(15, best.cost * 0.5) && safe) return { verdict: 'si', best };
  return { verdict: 'justo', best };
}
