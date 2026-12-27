// Asistente IA de tu colección: arma un resumen de TODO lo que tienes (cartas,
// precios, tendencias, deseos, sellado, compras y ventas, expansiones y
// pregradeos) y se lo pasa a la IA de tu servidor junto con la conversación.
// No incluye datos personales: solo cartas, precios y fechas.

import { post } from './ai';
import type { AiProvider } from './ai';
import type { Report } from './analyst';
import { loadPrices } from './cardSort';
import { eur } from './pricing';
import { listPregrades } from './pregradeHistory';
import { ownedBySet, setOfCard } from './setProgress';
import { getSet, listSets, type SetBrief } from './tcgdex';
import type { SealedItem, Transaction, WishlistItem } from './types';
import { estimatePrice } from './pricing';
import type { CardDetail } from './tcgdex';

export interface ChatMessage {
  rol: 'usuario' | 'asistente';
  texto: string;
  fecha: string;
}

const KEY = 'artdeck:assistant:v1';
const MAX_SAVED = 40;

export function loadChat(): ChatMessage[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((m) => m && typeof m.texto === 'string') : [];
  } catch {
    return [];
  }
}

export function saveChat(list: ChatMessage[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX_SAVED)));
  } catch {
    /* sin espacio */
  }
}

export function clearChat() {
  localStorage.removeItem(KEY);
}

const pct = (n?: number) => (n === undefined ? 's/d' : `${n > 0 ? '+' : ''}${Math.round(n)}%`);
const day = (iso?: string) => (iso ? iso.slice(0, 10) : '');

export interface ContextInput {
  report: Report;
  wishlist: WishlistItem[];
  transactions: Transaction[];
  sealed: SealedItem[];
  details: Record<string, CardDetail>;
  lang: string;
}

/** Resumen completo (como mucho ~36.000 caracteres). */
export async function buildContext(input: ContextInput, question: string): Promise<string> {
  const { report, wishlist, transactions, sealed, details, lang } = input;
  const out: string[] = [];
  out.push('## Resumen');
  out.push(
    `Valor de las cartas: ${eur(report.value)} · ${report.copies} copias · pagado (las que tienen precio de compra): ${eur(report.cost)} · ganancia latente ${eur(report.unrealized)} · ganancia realizada por ventas ${eur(report.realized)} · gastado ${eur(report.spent)} · ingresado ${eur(report.income)}`,
  );

  out.push('\n## Colección (carta | expansión nº | idioma | estado | cantidad | valor total | 7d | 30d | pagado | para cambio)');
  const pos = [...report.positions].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  for (const p of pos.slice(0, 350)) {
    const it = p.item;
    out.push(
      `- ${it.name} | ${it.setName} ${it.localId} | ${it.lang} | ${it.graded ? `${it.graded.company} ${it.graded.grade}` : `${it.condition} ${it.finish}`} | x${it.quantity} | ${p.value !== undefined ? eur(p.value) : 'sin precio'} | ${pct(p.m.change7)} | ${pct(p.m.change30)} | ${p.cost !== undefined ? eur(p.cost) : '-'}${it.forTrade ? ' | cambio' : ''}`,
    );
  }
  if (pos.length > 350) out.push(`(y ${pos.length - 350} cartas más de poco valor)`);

  if (wishlist.length) {
    out.push('\n## Lista de deseos (carta | expansión nº | idioma | precio objetivo | precio actual)');
    for (const w of wishlist.slice(0, 100)) {
      const now = estimatePrice(details[`${w.lang}:${w.cardId}`], 'normal', 'NM');
      out.push(
        `- ${w.name} | ${w.setName} ${w.localId} | ${w.lang} | ${w.maxPrice !== undefined ? eur(w.maxPrice) : '-'} | ${now !== undefined ? eur(now) : 's/d'}`,
      );
    }
  }

  if (sealed.length) {
    out.push('\n## Producto sellado (nombre | tipo | cantidad | pagado/u | valor/u | fuente del valor)');
    for (const s of sealed.filter((x) => !x.wanted).slice(0, 50))
      out.push(
        `- ${s.name} | ${s.kind} | x${s.quantity} | ${s.purchasePrice !== undefined ? eur(s.purchasePrice) : '-'} | ${s.marketPrice !== undefined ? eur(s.marketPrice) : '-'} | ${s.priceSource === 'tcgplayer' ? 'mercado EE. UU. (TCGplayer) en €' : s.priceSource === 'cardmarket' ? 'Cardmarket (Europa, idiomas europeos mezclados salvo japonés)' : 'a mano'}`,
      );
    const wantedSealed = sealed.filter((x) => x.wanted);
    if (wantedSealed.length) {
      out.push('\n## Sellado que quiere comprar (nombre | precio actual/u | su precio objetivo)');
      for (const s of wantedSealed.slice(0, 30))
        out.push(
          `- ${s.name} | ${s.marketPrice !== undefined ? eur(s.marketPrice) : '-'} | ${s.target !== undefined ? eur(s.target) : '-'}`,
        );
    }
  }

  if (transactions.length) {
    out.push('\n## Últimas compras y ventas (fecha | tipo | carta | cantidad | precio/u | comisiones)');
    for (const t of [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40))
      out.push(
        `- ${day(t.date)} | ${t.kind} | ${t.name} (${t.setName} ${t.localId}) | x${t.quantity} | ${eur(t.unitPrice)} | ${eur(t.fees ?? 0)}`,
      );
  }

  // Progreso por expansión.
  let sets: SetBrief[] = [];
  try {
    sets = await listSets(lang);
  } catch {
    /* sin conexión */
  }
  const owned = ownedBySet(
    report.positions.map((p) => p.item),
    lang,
  );
  if (owned.size && sets.length) {
    out.push('\n## Expansiones que coleccionas (expansión | tienes | total)');
    const byId = new Map(sets.map((s) => [s.id, s]));
    for (const [id, n] of [...owned.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25)) {
      const s = byId.get(id);
      if (s) out.push(`- ${s.name} (${s.id}) | ${n} | ${s.cardCount.total}`);
    }
  }

  // Si pregunta por una expansión concreta, las cartas que le faltan con su precio.
  const q = fold(question);
  const asked =
    sets.find((s) => s.name.length >= 4 && q.includes(fold(s.name))) ?? sets.find((s) => q.includes(fold(s.id)) && s.id.length >= 3);
  if (asked) {
    try {
      const detail = await getSet(lang, asked.id);
      const have = new Set(
        report.positions.filter((p) => p.item.lang === lang && setOfCard(p.item.cardId) === asked.id).map((p) => p.item.cardId),
      );
      const missing = detail.cards.filter((c) => !have.has(c.id));
      const prices = await loadPrices(
        lang,
        missing.slice(0, 160),
        () => {},
        () => false,
      );
      const total = [...prices.values()].reduce<number>((s, v) => s + (v ?? 0), 0);
      out.push(`\n## Te faltan de ${asked.name}: ${missing.length} de ${detail.cards.length} (unos ${eur(total)} en total)`);
      const list = missing
        .map((c) => ({ c, p: prices.get(c.id) }))
        .sort((a, b) => (b.p ?? 0) - (a.p ?? 0))
        .slice(0, 80);
      for (const { c, p } of list) out.push(`- ${c.localId} ${c.name} | ${p !== undefined ? eur(p) : 's/d'}`);
    } catch {
      /* sin conexión */
    }
  }

  // Pregradeos.
  try {
    const pg = (await listPregrades()).slice(0, 12);
    if (pg.length) {
      out.push('\n## Pregradeos hechos con la app (fecha | carta | nota estimada | compensa | nota real)');
      for (const r of pg) {
        const g = Object.entries(r.grades)
          .map(([k, v]) => `${k} ${v.text}`)
          .join(', ');
        out.push(`- ${day(r.date)} | ${r.name} | ${g} | ${r.verdict ?? '-'} | ${r.real ? `${r.real.company} ${r.real.grade}` : '-'}`);
      }
    }
  } catch {
    /* sin historial */
  }

  if (report.insights.length) {
    out.push('\n## Señales que ve la app');
    for (const i of report.insights.slice(0, 15)) out.push(`- [${i.kind}] ${i.title}: ${i.detail}`);
  }
  return out.join('\n').slice(0, 36000);
}

function fold(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export async function askAssistant(provider: AiProvider, chat: ChatMessage[], context: string): Promise<string> {
  const r = await post<{ respuesta: string }>('/ia/asistente', {
    proveedor: provider,
    mensajes: chat.slice(-12).map((m) => ({ rol: m.rol, texto: m.texto })),
    contexto: context,
  });
  return r.respuesta;
}
