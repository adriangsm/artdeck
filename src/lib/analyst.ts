// Analista de mercado de ArtDeck. Trabaja con reglas transparentes sobre los
// precios de Cardmarket (tendencia y medias de 1, 7 y 30 días), tu historial
// guardado y tus compras y ventas. No es asesoramiento financiero: explica en
// lenguaje claro lo que dicen los datos para que decidas tú.

import { historyKey, priceDaysAgo, type PriceHistory } from './history';
import { cardmarketPrice, CONDITION_FACTOR, round2, type MarketPrice } from './pricing';
import type { CardDetail } from './tcgdex';
import type { CardRef, CollectionItem, Finish, Transaction, WishlistItem } from './types';

export type Signal = 'subida-fuerte' | 'subida' | 'estable' | 'bajada' | 'bajada-fuerte' | 'sin-datos';

export interface Momentum {
  signal: Signal;
  price?: number;
  /** Cambio a corto plazo (precio actual frente a media de 7 días o a tu precio de hace 7 días), %. */
  change7?: number;
  /** Cambio frente a la media de 30 días, %. */
  change30?: number;
  /** Volatilidad aproximada: diferencia entre medias de 1, 7 y 30 días, %. */
  volatility?: number;
}

const pct = (a: number | undefined, b: number | undefined) => (a !== undefined && b ? round2(((a - b) / b) * 100) : undefined);

export function momentum(
  p: MarketPrice | undefined,
  history?: PriceHistory,
  ref?: { lang: string; cardId: string; finish: Finish },
): Momentum {
  const price = p?.trend ?? p?.avg1 ?? p?.avg7;
  if (price === undefined) return { signal: 'sin-datos' };
  const past7 = ref && history ? priceDaysAgo(history[historyKey(ref.lang, ref.cardId, ref.finish)], 7)?.p : undefined;
  const change7 = pct(price, past7 ?? p?.avg7);
  const change30 = pct(price, p?.avg30);
  const values = [p?.avg1, p?.avg7, p?.avg30].filter((v): v is number => v !== undefined && v > 0);
  const volatility = values.length >= 2 ? round2(((Math.max(...values) - Math.min(...values)) / Math.min(...values)) * 100) : undefined;
  // Manda el cambio a 30 días (es el que se muestra); sin él, el de 7 días.
  const c = change30 ?? change7 ?? 0;
  let signal: Signal = 'estable';
  if (c >= 25) signal = 'subida-fuerte';
  else if (c >= 8) signal = 'subida';
  else if (c <= -25) signal = 'bajada-fuerte';
  else if (c <= -8) signal = 'bajada';
  return { signal, price, change7, change30, volatility };
}

export const SIGNAL_TEXT: Record<Signal, { label: string; color: 'positive' | 'negative' | 'muted' }> = {
  'subida-fuerte': { label: 'Subiendo con fuerza', color: 'positive' },
  subida: { label: 'Al alza', color: 'positive' },
  estable: { label: 'Estable', color: 'muted' },
  bajada: { label: 'A la baja', color: 'negative' },
  'bajada-fuerte': { label: 'Cayendo con fuerza', color: 'negative' },
  'sin-datos': { label: 'Sin datos', color: 'muted' },
};

export interface Insight {
  id: string;
  kind: 'vender' | 'comprar' | 'vigilar' | 'riesgo' | 'info';
  title: string;
  detail: string;
  card?: CardRef;
  /** Importancia, para ordenar. */
  weight: number;
}

export interface Position {
  item: CollectionItem;
  value?: number; // valor total de la línea (cantidad × precio estimado)
  unit?: number;
  cost?: number; // coste total, si se conoce
  pl?: number;
  plPct?: number;
  m: Momentum;
}

export interface Report {
  value: number;
  cost: number; // coste de las copias con precio de compra
  unrealized: number; // ganancia latente de las copias con precio de compra
  realized: number; // ganancia de ventas registradas (frente al coste medio de compras registradas)
  spent: number;
  income: number;
  copies: number;
  priced: number; // líneas con precio
  positions: Position[];
  gainers: Position[];
  losers: Position[];
  concentration?: { share: number; top: Position[] };
  insights: Insight[];
}

const key = (lang: string, cardId: string) => `${lang}:${cardId}`;

/** Ganancia realizada: ventas menos coste medio de las compras de la misma carta. */
export function realizedProfit(transactions: Transaction[]): { realized: number; spent: number; income: number } {
  const groups = new Map<string, Transaction[]>();
  let spent = 0;
  let income = 0;
  for (const t of transactions) {
    const k = `${t.lang}:${t.cardId}:${t.finish}`;
    groups.set(k, [...(groups.get(k) ?? []), t]);
    const total = t.unitPrice * t.quantity;
    if (t.kind === 'compra') spent += total + (t.fees ?? 0);
    else income += total - (t.fees ?? 0);
  }
  let realized = 0;
  for (const list of groups.values()) {
    const buys = list.filter((t) => t.kind === 'compra');
    const sells = list.filter((t) => t.kind === 'venta');
    if (!sells.length) continue;
    const qBuy = buys.reduce((n, t) => n + t.quantity, 0);
    const avgCost = qBuy ? buys.reduce((n, t) => n + t.unitPrice * t.quantity + (t.fees ?? 0), 0) / qBuy : undefined;
    for (const s of sells) {
      const net = s.unitPrice * s.quantity - (s.fees ?? 0);
      // Sin compra registrada no sabemos el coste: no cuenta como ganancia.
      if (avgCost !== undefined) realized += net - avgCost * s.quantity;
    }
  }
  return { realized: round2(realized), spent: round2(spent), income: round2(income) };
}

export function analyze(
  collection: CollectionItem[],
  wishlist: WishlistItem[],
  transactions: Transaction[],
  details: Record<string, CardDetail>,
  history: PriceHistory,
): Report {
  const positions: Position[] = collection.map((item) => {
    const p = cardmarketPrice(details[key(item.lang, item.cardId)], item.finish);
    const m = momentum(p, history, item);
    const base = p?.trend ?? p?.avg30 ?? p?.avg;
    // Gradeada con valor actualizado: manda ese valor (el de Cardmarket es de la carta sin gradear).
    const unit =
      item.graded?.value !== undefined
        ? item.graded.value
        : base !== undefined
          ? round2(base * CONDITION_FACTOR[item.condition])
          : undefined;
    const value = unit !== undefined ? round2(unit * item.quantity) : undefined;
    const cost = item.purchasePrice !== undefined ? round2(item.purchasePrice * item.quantity) : undefined;
    const pl = value !== undefined && cost !== undefined ? round2(value - cost) : undefined;
    const plPct = pl !== undefined && cost ? round2((pl / cost) * 100) : undefined;
    return { item, unit, value, cost, pl, plPct, m };
  });

  const value = round2(positions.reduce((n, p) => n + (p.value ?? 0), 0));
  const withCost = positions.filter((p) => p.cost !== undefined && p.value !== undefined);
  const cost = round2(withCost.reduce((n, p) => n + (p.cost ?? 0), 0));
  const unrealized = round2(withCost.reduce((n, p) => n + (p.pl ?? 0), 0));
  const { realized, spent, income } = realizedProfit(transactions);

  const moving = positions.filter((p) => p.m.change30 !== undefined || p.m.change7 !== undefined);
  const ch = (p: Position) => p.m.change30 ?? p.m.change7 ?? 0;
  const gainers = [...moving]
    .filter((p) => ch(p) > 0)
    .sort((a, b) => ch(b) - ch(a))
    .slice(0, 5);
  const losers = [...moving]
    .filter((p) => ch(p) < 0)
    .sort((a, b) => ch(a) - ch(b))
    .slice(0, 5);

  const byValue = [...positions].filter((p) => p.value).sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const top = byValue.slice(0, 3);
  const concentration =
    value > 0 && byValue.length >= 4 ? { share: round2((top.reduce((n, p) => n + (p.value ?? 0), 0) / value) * 100), top } : undefined;

  const insights: Insight[] = [];
  const eurS = (n: number) => `${n.toFixed(2).replace('.', ',')} €`;

  for (const p of positions) {
    const { item, m } = p;
    if (m.signal === 'sin-datos') continue;
    // Recoger beneficios: fuerte subida y ganancia alta.
    if ((m.signal === 'subida-fuerte' && (p.plPct ?? 0) >= 50) || (p.plPct ?? 0) >= 150) {
      insights.push({
        id: `vender:${item.id}`,
        kind: 'vender',
        card: item,
        weight: 80 + Math.min(20, (p.plPct ?? 0) / 20),
        title: `${item.name}: buen momento para plantearte vender`,
        detail:
          `Vale unos ${eurS(p.unit ?? 0)} por copia` +
          (p.plPct !== undefined ? ` y ganas un ${Math.round(p.plPct)} % sobre lo que pagaste` : '') +
          (m.change30 !== undefined ? `. Ha subido un ${Math.round(m.change30)} % frente a su media de 30 días` : '') +
          (item.quantity > 1
            ? `. Tienes ${item.quantity}: vender una parte asegura ganancia sin quedarte sin ella.`
            : '. Las subidas rápidas a veces se corrigen.'),
      });
    } else if (m.signal === 'bajada-fuerte' && p.value && p.value >= 10) {
      insights.push({
        id: `riesgo:${item.id}`,
        kind: 'riesgo',
        card: item,
        weight: 60 + Math.min(20, Math.abs(m.change30 ?? 0) / 3),
        title: `${item.name} está cayendo`,
        detail:
          `Ha bajado un ${Math.abs(Math.round(m.change30 ?? m.change7 ?? 0))} % ` +
          `${m.change30 !== undefined ? 'frente a su media de 30 días' : 'en una semana'}. ` +
          'Puede ser una corrección tras una subida, una reimpresión o menos interés. Si la tienes por colección no hace falta hacer nada; si es inversión, vigílala.',
      });
    } else if ((m.volatility ?? 0) >= 40 && (p.value ?? 0) >= 20) {
      insights.push({
        id: `vigilar:${item.id}`,
        kind: 'vigilar',
        card: item,
        weight: 40,
        title: `${item.name}: precio muy movido`,
        detail: `Sus medias de 1, 7 y 30 días se separan un ${Math.round(m.volatility ?? 0)} %. En cartas así conviene no vender ni comprar con prisa y mirar las ventas reales.`,
      });
    }
  }

  // Oportunidades en la lista de deseos.
  for (const w of wishlist) {
    const p = cardmarketPrice(details[key(w.lang, w.cardId)], 'normal');
    const m = momentum(p, history, { lang: w.lang, cardId: w.cardId, finish: 'normal' });
    if (m.price === undefined) continue;
    if (w.maxPrice !== undefined && m.price <= w.maxPrice) {
      insights.push({
        id: `comprar-obj:${w.id}`,
        kind: 'comprar',
        card: w,
        weight: 95,
        title: `${w.name} está por debajo de tu precio objetivo`,
        detail: `Ahora ronda los ${eurS(m.price)} y tu objetivo era ${eurS(w.maxPrice)}.`,
      });
    } else if ((m.change30 ?? 0) <= -12) {
      insights.push({
        id: `comprar-dip:${w.id}`,
        kind: 'comprar',
        card: w,
        weight: 70 + Math.min(20, Math.abs(m.change30 ?? 0) / 3),
        title: `${w.name} está más barata que de costumbre`,
        detail: `Ronda los ${eurS(m.price)}, un ${Math.abs(Math.round(m.change30 ?? 0))} % por debajo de su media de 30 días. Puede ser buena ocasión si la querías.`,
      });
    } else if (m.signal === 'subida-fuerte') {
      insights.push({
        id: `deseo-sube:${w.id}`,
        kind: 'vigilar',
        card: w,
        weight: 50,
        title: `${w.name} se está encareciendo`,
        detail: `Ha subido un ${Math.round(m.change30 ?? m.change7 ?? 0)} %. Si la quieres de verdad, esperar podría salir más caro; si no, espera a que se calme.`,
      });
    }
  }

  if (concentration && concentration.share >= 60) {
    insights.push({
      id: 'concentracion',
      kind: 'info',
      weight: 30,
      title: 'Tu valor depende de pocas cartas',
      detail: `Tus 3 cartas más valiosas suponen el ${Math.round(concentration.share)} % del valor de la colección. Si una baja, se nota mucho en el total.`,
    });
  }
  const unpriced = collection.filter((c) => c.purchasePrice === undefined).length;
  if (collection.length && unpriced / collection.length > 0.5) {
    insights.push({
      id: 'sin-coste',
      kind: 'info',
      weight: 10,
      title: 'Apunta lo que pagaste',
      detail: `En ${unpriced} de tus ${collection.length} cartas no consta el precio de compra, así que no puedo calcular si ganas o pierdes con ellas.`,
    });
  }

  return {
    value,
    cost,
    unrealized,
    realized,
    spent,
    income,
    copies: collection.reduce((n, c) => n + c.quantity, 0),
    priced: positions.filter((p) => p.value !== undefined).length,
    positions,
    gainers,
    losers,
    concentration,
    insights: insights.sort((a, b) => b.weight - a.weight),
  };
}

export interface SetMover {
  id: string;
  localId: string;
  name: string;
  image?: string;
  price: number;
  m: Momentum;
}

/** Ordena las cartas de una expansión por valor y por movimiento. */
export function setMovers(cards: { id: string; localId: string; name: string; image?: string; detail?: CardDetail }[]): {
  top: SetMover[];
  rising: SetMover[];
  falling: SetMover[];
  total: number;
} {
  const list: SetMover[] = [];
  for (const c of cards) {
    const cm = c.detail?.pricing?.cardmarket;
    const finish: Finish = cm && !cm.trend && cm['trend-holo'] ? 'holo' : 'normal';
    const p = cardmarketPrice(c.detail, finish);
    const m = momentum(p);
    if (m.price === undefined) continue;
    list.push({ id: c.id, localId: c.localId, name: c.name, image: c.image, price: m.price, m });
  }
  const meaningful = list.filter((x) => x.price >= 1);
  return {
    top: [...list].sort((a, b) => b.price - a.price).slice(0, 10),
    rising: meaningful
      .filter((x) => (x.m.change30 ?? 0) > 5)
      .sort((a, b) => (b.m.change30 ?? 0) - (a.m.change30 ?? 0))
      .slice(0, 8),
    falling: meaningful
      .filter((x) => (x.m.change30 ?? 0) < -5)
      .sort((a, b) => (a.m.change30 ?? 0) - (b.m.change30 ?? 0))
      .slice(0, 8),
    total: round2(list.reduce((n, x) => n + x.price, 0)),
  };
}
