// Ordenar listas de cartas (búsqueda y expansiones). El orden por precio
// necesita el detalle de cada carta: se carga poco a poco y queda en caché.

import { cardmarketPrice } from './pricing';
import { getCard, setIdOf, type CardBrief, type CardDetail } from './tcgdex';

export type SortKey = 'relevancia' | 'nuevas' | 'antiguas' | 'numero' | 'nombre' | 'precioDesc' | 'precioAsc';

export const SORT_LABELS: Record<SortKey, string> = {
  relevancia: 'Relevancia',
  nuevas: 'Más nuevas',
  antiguas: 'Más antiguas',
  numero: 'Número',
  nombre: 'Nombre',
  precioDesc: 'Precio ↓',
  precioAsc: 'Precio ↑',
};

export const needsPrices = (k: SortKey) => k === 'precioDesc' || k === 'precioAsc';

/** Hasta cuántas cartas se cargan precios para ordenar (para no saturar el móvil). */
export const PRICE_SORT_LIMIT = 250;

/** Precio de referencia en euros: tendencia de Cardmarket (o la holo si es la única). */
export function referencePrice(d: CardDetail | undefined): number | undefined {
  if (!d) return undefined;
  const normal = cardmarketPrice(d, 'normal')?.trend;
  const holo = cardmarketPrice(d, 'holo')?.trend;
  const v = normal && normal > 0 ? normal : holo;
  return v && v > 0 ? v : undefined;
}

/** Número de la carta para ordenar: «025» → 25, «TG05» → 5 (tras las normales), «SWSH001» → 1. */
export function numberKey(localId: string): [number, number, string] {
  const m = localId.match(/^(\D*)(\d+)(.*)$/);
  if (!m) return [2, 0, localId];
  return [m[1] ? 1 : 0, parseInt(m[2], 10), m[1] + m[3]];
}

function byNumber(a: CardBrief, b: CardBrief): number {
  const x = numberKey(a.localId);
  const y = numberKey(b.localId);
  return x[0] - y[0] || x[2].localeCompare(y[2]) || x[1] - y[1];
}

export interface SortContext {
  /** Posición de cada expansión en orden de salida (de la más antigua a la más nueva). */
  setOrder?: Map<string, number>;
  prices?: Map<string, number | undefined>;
}

export function sortCards<T extends CardBrief>(cards: T[], key: SortKey, ctx: SortContext = {}): T[] {
  if (key === 'relevancia') return cards;
  const list = [...cards];
  const order = (c: CardBrief) => ctx.setOrder?.get(setIdOf(c.id)) ?? -1;
  switch (key) {
    case 'nuevas':
      return list.sort((a, b) => order(b) - order(a) || byNumber(a, b));
    case 'antiguas':
      return list.sort((a, b) => order(a) - order(b) || byNumber(a, b));
    case 'numero':
      return list.sort(byNumber);
    case 'nombre':
      return list.sort((a, b) => a.name.localeCompare(b.name, 'es') || byNumber(a, b));
    case 'precioDesc':
    case 'precioAsc': {
      const dir = key === 'precioDesc' ? -1 : 1;
      // Las que no tienen precio van siempre al final.
      return list.sort((a, b) => {
        const pa = ctx.prices?.get(a.id);
        const pb = ctx.prices?.get(b.id);
        if (pa === undefined && pb === undefined) return byNumber(a, b);
        if (pa === undefined) return 1;
        if (pb === undefined) return -1;
        return (pa - pb) * dir;
      });
    }
  }
}

const priceCache = new Map<string, number | undefined>();

/**
 * Carga el precio de referencia de cada carta (6 a la vez). Llama a onProgress
 * a medida que avanza; si cancelled() devuelve true, se detiene.
 */
export async function loadPrices(
  lang: string,
  cards: CardBrief[],
  onProgress: (done: number, total: number) => void,
  cancelled: () => boolean,
): Promise<Map<string, number | undefined>> {
  const list = cards.slice(0, PRICE_SORT_LIMIT);
  const out = new Map<string, number | undefined>();
  let i = 0;
  let done = 0;
  const worker = async () => {
    while (i < list.length && !cancelled()) {
      const c = list[i++];
      const key = `${lang}:${c.id}`;
      if (priceCache.has(key)) {
        out.set(c.id, priceCache.get(key));
      } else {
        try {
          const p = referencePrice(await getCard(lang, c.id));
          priceCache.set(key, p);
          out.set(c.id, p);
        } catch {
          out.set(c.id, undefined);
        }
      }
      done++;
      if (done % 4 === 0 || done === list.length) onProgress(done, list.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return out;
}

/** Precio ya cargado (para mostrarlo bajo la carta). */
export function cachedPrice(lang: string, id: string): number | undefined {
  return priceCache.get(`${lang}:${id}`);
}
