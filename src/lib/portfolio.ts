// Evolución del valor de tu colección, a partir del historial de precios que
// la app guarda cada día y de cuándo añadiste cada carta.

import type { Position } from './analyst';
import { historyKey, type PriceHistory, type PricePoint } from './history';

const DAY = 86400000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Valor total de la colección día a día durante los últimos `days` días. */
export function valueSeries(positions: Position[], history: PriceHistory, days: number): PricePoint[] {
  const end = Date.parse(iso(Date.now()));
  let start = end - days * DAY;
  // No empezamos antes de la primera carta añadida.
  const firstAdded = Math.min(...positions.map((p) => Date.parse(p.item.addedAt.slice(0, 10))).filter(Number.isFinite), end);
  start = Math.max(start, firstAdded);
  const lines = positions
    .filter((p) => p.value !== undefined && p.value > 0)
    .map((p) => {
      const graded = p.item.graded?.value !== undefined;
      const list = graded ? undefined : history[historyKey(p.item.lang, p.item.cardId, p.item.finish)];
      const last = list?.[list.length - 1]?.p;
      return { added: p.item.addedAt.slice(0, 10), value: p.value!, list, last };
    });
  const out: PricePoint[] = [];
  const step = Math.max(1, Math.round((end - start) / DAY / 120)) * DAY; // como mucho ~120 puntos
  for (let t = start; t <= end; t += step) {
    const d = iso(t);
    let total = 0;
    for (const l of lines) {
      if (l.added > d) continue;
      let ratio = 1;
      if (l.list?.length && l.last) {
        let at: number | undefined;
        for (const pt of l.list) if (pt.d <= d) at = pt.p;
        if (at !== undefined) ratio = at / l.last;
      }
      total += l.value * ratio;
    }
    out.push({ d, p: Math.round(total * 100) / 100 });
  }
  // El último punto es siempre hoy con el valor actual.
  const todayValue = lines.reduce((s, l) => s + l.value, 0);
  const today = iso(end);
  if (out[out.length - 1]?.d === today) out[out.length - 1].p = Math.round(todayValue * 100) / 100;
  else out.push({ d: today, p: Math.round(todayValue * 100) / 100 });
  return out;
}

/** Cambio en % entre el valor de hace `days` días y hoy, si hay datos. */
export function seriesChange(series: PricePoint[], days: number): number | undefined {
  if (series.length < 2) return undefined;
  const limit = iso(Date.now() - days * DAY);
  let from: PricePoint | undefined;
  for (const pt of series) if (pt.d <= limit) from = pt;
  from ??= series[0];
  const to = series[series.length - 1];
  if (!from.p || from === to) return undefined;
  return ((to.p - from.p) / from.p) * 100;
}
