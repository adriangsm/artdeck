// Ganancias reales: lo que te quedaría de verdad si vendieras hoy, restando la
// comisión de venta, el coste fijo por envío, lo que pagaste y lo que te costó
// gradearla. Y lo que ya ganaste con tus ventas (con sus comisiones).

import type { Position, Report } from './analyst';
import { round2 } from './pricing';

export const DEFAULT_SELL_FEE = 5; // % (Cardmarket, vendedor particular, aproximado)
export const DEFAULT_SELL_FIXED = 1; // € por venta (sobre, protector…)

export interface ProfitLine {
  p: Position;
  value: number;
  fee: number;
  fixed: number;
  net: number;
  cost?: number;
  grading: number;
  real?: number;
  realPct?: number;
}

export interface ProfitSummary {
  lines: ProfitLine[];
  /** Si vendieras hoy todo lo que tiene precio de compra. */
  netIfSold: number;
  invested: number;
  realIfSold: number;
  /** Ya ganado con ventas (con sus comisiones). */
  realized: number;
  total: number;
  /** Cartas con valor pero sin precio de compra apuntado. */
  withoutCost: number;
  gradingTotal: number;
}

export function profitSummary(report: Report, feePct = DEFAULT_SELL_FEE, fixed = DEFAULT_SELL_FIXED): ProfitSummary {
  const lines: ProfitLine[] = [];
  let netIfSold = 0;
  let invested = 0;
  let withoutCost = 0;
  let gradingTotal = 0;
  for (const p of report.positions) {
    if (p.value === undefined) continue;
    const value = p.value;
    const fee = (value * feePct) / 100;
    const fx = fixed; // una venta por línea
    const net = Math.max(0, value - fee - fx);
    const grading = p.item.graded?.cost ?? 0;
    gradingTotal += grading;
    const line: ProfitLine = { p, value, fee: round2(fee), fixed: fx, net: round2(net), cost: p.cost, grading };
    if (p.cost !== undefined) {
      const spent = p.cost + grading;
      line.real = round2(net - spent);
      line.realPct = spent > 0 ? (line.real / spent) * 100 : undefined;
      netIfSold += net;
      invested += spent;
    } else withoutCost++;
    lines.push(line);
  }
  lines.sort((a, b) => (b.real ?? -Infinity) - (a.real ?? -Infinity) || b.value - a.value);
  const realIfSold = round2(netIfSold - invested);
  return {
    lines,
    netIfSold: round2(netIfSold),
    invested: round2(invested),
    realIfSold,
    realized: report.realized,
    total: round2(realIfSold + report.realized),
    withoutCost,
    gradingTotal: round2(gradingTotal),
  };
}
