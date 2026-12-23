// Escáner de cartas: interpreta el texto leído de la foto (número de carta y
// nombre) y busca en el catálogo las cartas que encajan. El OCR comete errores
// (lee la barra «/» como 7 o 1, mezcla símbolos…), así que se generan varias
// interpretaciones y se validan contra el catálogo real.

import { getSet, listSets, searchCards, setIdOf, type CardBrief, type SetBrief } from './tcgdex';

export interface NumberGuess {
  /** Número de la carta tal y como se imprime, p. ej. "025", "TG12", "SWSH050". */
  number: string;
  /** Total oficial de la expansión (el "198" de "025/198"). */
  total?: number;
  /** Fiabilidad de la lectura (más alto, mejor). */
  score?: number;
}

/** Junta lecturas de varias pasadas, sin repetir y de la más fiable a la menos. */
export function mergeNumbers(...lists: NumberGuess[][]): NumberGuess[] {
  const out: NumberGuess[] = [];
  for (const g of lists.flat()) {
    const prev = out.find((n) => numberKey(n.number) === numberKey(g.number) && n.total === g.total);
    if (prev) prev.score = Math.max(prev.score ?? 0, g.score ?? 0);
    else out.push({ ...g });
  }
  return out.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
}

export interface ScanGuess {
  numbers: NumberGuess[];
  names: string[];
  /** Texto en bruto leído en la zona del nombre (para comparar de forma flexible). */
  nameText?: string;
}

export interface ScanCandidate extends CardBrief {
  setName: string;
  /** El número coincide con el leído. */
  numberMatch: boolean;
  /** El nombre coincide con el leído. */
  nameMatch: boolean;
  /** Total de la expansión (cuando se ha encontrado por número y total). */
  total?: number;
}

/** Número normalizado para comparar: "025" → "25", "TG07" → "tg7". */
export function numberKey(n: string): string {
  const s = String(n).trim().toLowerCase();
  const m = /^([a-z]*)0*(\d+)([a-z]?)$/.exec(s);
  return m ? `${m[1]}${m[2]}${m[3]}` : s;
}

const PREFIXES = ['SWSH', 'SVP', 'SM', 'XY', 'BW', 'HGSS', 'DP', 'SV', 'TG', 'GG', 'RC'];
const PREFIX_RE = new RegExp(`(${PREFIXES.join('|')})$`);

/** Todas las lecturas plausibles de número de carta en el texto, la mejor primero. */
export function parseNumbers(raw: string): NumberGuess[] {
  // Fuera el año del copyright («©2024 Pokémon…», que el OCR lee como «02024P»): no es el número.
  const upper = raw.toUpperCase().replace(/(?:[©@]|\b[0O])?(?:19[89]\d|20[0-4]\d)(?=\s*[A-Z])/g, ' ');
  // También sin espacios: el OCR a veces parte "238/191" en "23 8/191".
  const text = `${upper}\n${upper.replace(/\s+/g, '')}`
    .replace(/[|\\]/g, '/')
    .replace(/\bO(?=\d)/g, '0')
    .replace(/(\d)O\b/g, '$10');
  const out: { g: NumberGuess; score: number }[] = [];
  const push = (number: string, total: number | undefined, score: number) => {
    const n = Number(number.replace(/\D/g, ''));
    if (!n) return;
    if (total !== undefined && (total < 5 || n > total + 150)) return;
    const key = `${numberKey(number)}/${total ?? ''}`;
    const prev = out.find((o) => `${numberKey(o.g.number)}/${o.g.total ?? ''}` === key);
    if (prev) prev.score = Math.max(prev.score, score);
    else out.push({ g: { number, total }, score });
  };

  // 1) Con barra: "025/198", "TG12/TG30", "W4/102" (la W es ruido).
  const slash = /([A-Z]{0,4})(\d{1,3})\s*\/\s*[A-Z]{0,4}(\d{2,3})/g;
  for (let m = slash.exec(text); m; m = slash.exec(text)) {
    const prefix = PREFIX_RE.exec(m[1])?.[1] ?? '';
    const n = Number(m[2]);
    const total = Number(m[3]);
    push(prefix + m[2], total, 10 + (n <= total ? 3 : 0) + (m[2].length === m[3].length ? 2 : 0));
  }

  // 2) Barra mal leída como 7, 1, I o L: "238719187" → 238/191.
  const runs = text.match(/\d[\dIL]{4,9}/g) ?? [];
  for (const run of runs) {
    const d = run.replace(/[IL]/g, '1');
    for (const nl of [3, 2, 1]) {
      for (const sep of [1, 0]) {
        for (const tl of [3, 2]) {
          if (nl + sep + tl > d.length) continue;
          if (sep && !'71'.includes(d[nl])) continue;
          const num = d.slice(0, nl);
          const total = Number(d.slice(nl + sep, nl + sep + tl));
          const n = Number(num);
          if (!n || total < 10) continue;
          // Lo normal: mismo número de cifras y el número no muy por encima del total.
          push(num, total, 4 + (nl === tl ? 2 : 0) + (sep ? 1 : 0) + (n <= total ? 1 : 0) - (nl + sep + tl < d.length ? 1 : 0));
        }
      }
    }
  }

  // 3) Promos sin total: "SWSH050", "SVP 012".
  const promo = new RegExp(`(${PREFIXES.join('|')})\\s?0*(\\d{1,3})\\b`, 'g');
  for (let m = promo.exec(text); m; m = promo.exec(text)) {
    push(m[1] + m[2].padStart(m[1] === 'TG' || m[1] === 'GG' ? 2 : 3, '0'), undefined, 3);
  }

  return out.sort((a, b) => b.score - a.score).map((o) => ({ ...o.g, score: o.score }));
}

const NOISE = new Set(
  [
    'Basic',
    'Básico',
    'Basico',
    'Base',
    'Stage',
    'Fase',
    'Etapa',
    'Stade',
    'Stufe',
    'Livello',
    'Evolves',
    'Evoluciona',
    'Evolution',
    'From',
    'Put',
    'Trainer',
    'Entrenador',
    'Pokemon',
    'Pokémon',
    'Item',
    'Objeto',
    'Tool',
    'Supporter',
    'Partidario',
    'Estadio',
    'Stadium',
    'Energy',
    'Energía',
    'Energia',
    'Tera',
    'Ace',
    'Spec',
    'The',
    'And',
    'Card',
    'Carta',
    'Rule',
    'When',
    'Your',
    'This',
    'Prize',
    'Knocked',
    'Out',
    'Retreat',
    'Weakness',
    'Resistance',
    'Illus',
    'Nintendo',
    'Creatures',
    'Game',
    'Freak',
    'Sobre',
    'Talent',
  ].map((w) => w.toLowerCase()),
);

/** Nombres candidatos leídos de la cabecera de la carta, el más probable primero. */
export function parseNames(raw: string): string[] {
  const count = new Map<string, { n: number; pos: number }>();
  raw.split(/\n+/).forEach((line, li) => {
    // Palabras con mayúscula inicial: "FLugiaVE" → "Lugia", "Charizard@X" → "Charizard".
    const words = line.match(/[A-ZÀ-Ý][a-zà-ÿ'’.\-]{2,}/g) ?? [];
    for (const w of words) {
      const clean = w.replace(/[.'’\-]+$/, '');
      if (clean.length < 3 || NOISE.has(clean.toLowerCase())) continue;
      const c = count.get(clean) ?? { n: 0, pos: li };
      c.n += 1;
      c.pos = Math.max(c.pos, li);
      count.set(clean, c);
    }
  });
  return [...count.entries()]
    .sort((a, b) => b[1].n - a[1].n || b[1].pos - a[1].pos || b[0].length - a[0].length)
    .map(([w]) => w)
    .slice(0, 4);
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Cartas del catálogo que encajan con lo leído, las más probables primero. */
export async function findCandidates(lang: string, guess: ScanGuess): Promise<ScanCandidate[]> {
  const keys = new Set(guess.numbers.map((g) => numberKey(g.number)));
  const names = guess.names.map(fold).filter((n) => n.length >= 3);
  // Texto leído solo con letras: "Pikachuloids" contiene "pikachu".
  const letters = fold(`${guess.nameText ?? ''} ${guess.names.join(' ')}`).replace(/[^a-z]/g, '');
  const nameMatches = (cardName: string) => {
    const tokens = fold(cardName)
      .split(/[^a-z]+/)
      .filter((t) => t.length >= 3 && t !== 'ex');
    return tokens.length > 0 && tokens.some((t) => letters.includes(t)) ? true : names.some((n) => fold(cardName).includes(n));
  };
  let sets: SetBrief[] = [];
  try {
    sets = await listSets(lang);
  } catch {
    /* sin lista de expansiones seguimos solo con el nombre */
  }
  const setName = new Map(sets.map((s) => [s.id, s.name]));
  const out = new Map<string, ScanCandidate>();
  const add = (c: CardBrief, sn?: string) => {
    if (out.has(c.id)) return;
    out.set(c.id, {
      ...c,
      setName: sn ?? setName.get(setIdOf(c.id)) ?? setIdOf(c.id),
      numberMatch: keys.has(numberKey(c.localId)),
      nameMatch: nameMatches(c.name),
    });
  };

  // 1) Por número y total de la expansión (vale en cualquier idioma, también japonés).
  const totals = new Set(sets.map((s) => s.cardCount.official));
  // Las lecturas van de la más fiable a la menos: en cuanto una encaja con el
  // catálogo, no se prueban las demás (evita falsos positivos).
  const withTotal = guess.numbers.filter((g) => g.total && totals.has(g.total)).slice(0, 4);
  for (const g of withTotal) {
    const key = numberKey(g.number);
    const bySet = await mapLimit(sets.filter((s) => s.cardCount.official === g.total).slice(0, 10), 4, async (s) => {
      try {
        const detail = await getSet(lang, s.id);
        return detail.cards.filter((c) => numberKey(c.localId) === key).map((c) => ({ c, sn: s.name }));
      } catch {
        return [];
      }
    });
    const hits = bySet.flat();
    hits.forEach(({ c, sn }) => add({ ...c, total: g.total } as CardBrief, sn));
    if (hits.length) {
      keys.clear();
      keys.add(key);
      for (const c of out.values()) c.numberMatch = numberKey(c.localId) === key;
      break;
    }
  }

  // 2) Por nombre: confirma o completa lo anterior. Si el OCR pegó letras de más
  // ("Pikachuloids"), se prueba también con el principio de la palabra.
  const queries: string[] = [];
  for (const n of guess.names.slice(0, 3)) {
    queries.push(n);
    if (n.length >= 7) queries.push(n.slice(0, Math.max(4, n.length - 3)), n.slice(0, Math.max(4, n.length - 5)));
  }
  let searches = 0;
  for (const q of [...new Set(queries)]) {
    if (searches >= 5) break;
    if ([...out.values()].some((c) => c.nameMatch)) {
      if ([...out.values()].some((c) => c.numberMatch && c.nameMatch) || !keys.size) break;
    }
    searches++;
    if ([...out.values()].some((c) => c.numberMatch && c.nameMatch)) break;
    let found: CardBrief[] = [];
    try {
      found = await searchCards(lang, q);
    } catch {
      found = [];
    }
    const exact = found.filter((c) => keys.has(numberKey(c.localId)));
    (exact.length ? exact : found.slice(0, 24)).forEach((c) => add(c));
  }

  const rank = (c: ScanCandidate) => (c.numberMatch ? 2 : 0) + (c.nameMatch ? 1.5 : 0);
  const list = [...out.values()].sort((a, b) => rank(b) - rank(a));
  // Si algo encaja en nombre y número, sobran las coincidencias sueltas de número.
  const best = list.filter((c) => c.numberMatch && c.nameMatch);
  if (best.length) return [...best, ...list.filter((c) => !c.numberMatch && c.nameMatch).slice(0, 12)];
  return list;
}
