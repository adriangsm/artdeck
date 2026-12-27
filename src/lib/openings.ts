import { estimatePrice, round2 } from './pricing';
import { getCard } from './tcgdex';
import type { Finish, Opening } from './types';

/** Lo que vale todo lo que salió (cartas apuntadas + el resto, si lo cuentas). */
export const pulledValue = (o: Opening) => round2(o.pulls.reduce((n, p) => n + (p.value ?? 0), 0) + (o.bulkValue ?? 0));

/** Ganancia o pérdida de una apertura (undefined si no sabes lo que costó). */
export const openingBalance = (o: Opening) => (o.cost === undefined ? undefined : round2(pulledValue(o) - o.cost));

/** Valor de mercado de una carta (casi nueva) y su expansión, para apuntarla en una apertura. */
export async function cardValue(lang: string, cardId: string, finish: Finish = 'normal'): Promise<{ value?: number; setName?: string }> {
  try {
    const d = await getCard(lang, cardId);
    return { value: estimatePrice(d, finish, 'NM'), setName: d.set?.name };
  } catch {
    return {};
  }
}

/** Resumen de todas tus aperturas. */
export function openingsSummary(list: Opening[]) {
  const withCost = list.filter((o) => o.cost !== undefined);
  const spent = round2(withCost.reduce((n, o) => n + (o.cost ?? 0), 0));
  const got = round2(withCost.reduce((n, o) => n + pulledValue(o), 0));
  let best: { name: string; value: number; product: string } | undefined;
  for (const o of list) for (const p of o.pulls) if (p.value !== undefined && (!best || p.value > best.value)) best = { name: p.name, value: p.value, product: o.productName };
  return { spent, got, balance: round2(got - spent), count: list.length, best };
}
