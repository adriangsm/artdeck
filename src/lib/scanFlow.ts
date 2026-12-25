// Flujo completo del escáner: localizar la carta en la foto, leerla (Pokémon u
// One Piece), buscarla en el catálogo y, si no sale clara, pedir ayuda a la IA.

import { aiIdentify, photoForAi, type AiProvider } from './ai';
import { cropCard } from './cardLocate';
import { warmUpOcr } from './ocr';
import { findCandidates, mergeNumbers, parseNames, parseNumbers, type ScanCandidate, type ScanGuess } from './scan';
import { hasGoodNumber, readCard, readOnePiece } from './scanReader';
import { LANGUAGES, listSets } from './tcgdex';

export type ScanGame = 'pokemon' | 'onepiece';

export interface ScanOutcome {
  game: ScanGame;
  lang: string;
  candidates: ScanCandidate[];
  /** Lo leído, para mostrarlo en los campos editables. */
  name: string;
  number: string;
  /** Cómo se identificó: lector de texto o IA. */
  via: 'ocr' | 'ia';
  /** Aviso para el usuario (p. ej. la IA no respondió). */
  note?: string;
}

export interface ScanOptions {
  game: ScanGame;
  lang: string;
  /** true si la imagen ya es solo la carta (visor en directo). */
  framed: boolean;
  onStatus: (s: string) => void;
  /** Proveedor de IA disponible para identificar, o null si no hay. */
  ai: AiProvider | null;
  cancelled: () => boolean;
}

class Cancelled extends Error {}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export const isCancelled = (e: unknown) => e instanceof Cancelled;

export async function scanPhoto(photo: HTMLCanvasElement, o: ScanOptions): Promise<ScanOutcome> {
  const check = () => {
    if (o.cancelled()) throw new Cancelled();
  };
  o.onStatus('Preparando el lector…');
  await warmUpOcr((p) => o.onStatus(`Descargando el lector de texto (solo la primera vez)… ${Math.round(p * 100)} %`));
  check();

  // Foto libre: buscamos la carta dentro de la foto y la recortamos.
  let card = photo;
  let framed = o.framed;
  if (!framed) {
    o.onStatus('Buscando la carta en la foto…');
    const cropped = cropCard(photo);
    if (cropped) {
      card = cropped;
      framed = true;
    }
  }

  const out =
    o.game === 'onepiece' ? await scanOnePiece(photo, card, framed, o, check) : await scanPokemon(photo, card, framed, o.lang, o, check);
  check();
  if (confident(out)) return out;

  // ¿Es en realidad del otro juego? Una carta de One Piece escaneada en modo
  // Pokémon (o al revés) se reconoce por su código o por su número.
  if (o.game === 'pokemon') {
    o.onStatus('¿Será de One Piece?…');
    const { parseOpCodes } = await import('./onepiece');
    const g = await readOnePiece(card, framed, () => {});
    check();
    if (g.codes.length && parseOpCodes(g.codes.join(' ')).length) {
      const op = await scanOnePiece(photo, card, framed, o, check);
      if (op.candidates.some((c) => c.numberMatch)) return { ...op, note: 'Parece de One Piece: he cambiado de juego.' };
    }
  }
  if (!o.ai) return out;

  // El lector no ha dado con la carta exacta: probamos con la IA.
  o.onStatus('No la veo clara: se la enseño a la IA…');
  try {
    const id = await aiIdentify(o.ai, photoForAi(card));
    check();
    const game: ScanGame = id.juego === 'onepiece' ? 'onepiece' : id.juego === 'pokemon' ? 'pokemon' : o.game;
    if (game === 'onepiece') {
      const { opCardsByCode, parseOpCodes, searchOp } = await import('./onepiece');
      const codes = parseOpCodes(id.numero);
      const candidates = await opCandidates(codes, `${id.nombre} ${id.nombreIngles}`, opCardsByCode, searchOp, [
        id.nombreIngles,
        id.nombre,
      ]);
      if (candidates.length)
        return withOcr(out, { game, lang: 'en', candidates, name: id.nombreIngles || id.nombre, number: codes[0] ?? id.numero, via: 'ia' });
    } else {
      const lang = LANGUAGES.some((l) => l.code === id.idioma) ? id.idioma : o.lang;
      const numbers = id.numero ? (id.numero.includes('/') ? parseNumbers(id.numero) : [{ number: id.numero.toUpperCase() }]) : [];
      const names = [id.nombre, ...(lang === 'en' || lang === 'ja' ? [id.nombreIngles] : [])].filter(Boolean);
      o.onStatus('Buscando en el catálogo lo que dice la IA…');
      const candidates = await findCandidates(lang, { numbers, names, nameText: names.join(' ') });
      if (candidates.length)
        return withOcr(out, {
          game,
          lang,
          candidates,
          name: candidates[0]?.nameMatch ? candidates[0].name : id.nombre,
          number: id.numero,
          via: 'ia',
        });
    }
    return { ...out, note: 'La IA tampoco ha dado con ella.' };
  } catch (e) {
    if (isCancelled(e)) throw e;
    return { ...out, note: 'La IA no ha podido ayudar ahora mismo.' };
  }
}

/**
 * Junta la respuesta de la IA con lo que leyó el lector: si coinciden en una
 * carta, esa es; si no, primero lo de la IA y después lo del lector.
 */
function withOcr(ocr: ScanOutcome, ia: ScanOutcome): ScanOutcome {
  const ocrExact = ocr.game === ia.game && ocr.lang === ia.lang ? ocr.candidates.filter((c) => c.numberMatch) : [];
  const agreed = ia.candidates.filter((c) => c.numberMatch && ocrExact.some((o) => o.id === c.id));
  if (agreed.length) {
    const rest = ia.candidates.filter((c) => !agreed.includes(c)).map((c) => ({ ...c, numberMatch: false }));
    return { ...ia, via: 'ocr', candidates: [...agreed.map((c) => ({ ...c, nameMatch: true })), ...rest] };
  }
  const extra = ocrExact.filter((o) => !ia.candidates.some((c) => c.id === o.id)).map((c) => ({ ...c, numberMatch: false }));
  return { ...ia, candidates: [...ia.candidates, ...extra] };
}

/**
 * Lectura segura: número y nombre coinciden con la misma carta. En idiomas con
 * otra escritura (japonés, coreano, chino, tailandés) el nombre no se puede
 * comparar, así que basta con el número y el total.
 */
function confident(out: ScanOutcome): boolean {
  const nonLatin = out.game === 'pokemon' && /^(ja|ko|zh|th)/.test(out.lang);
  return out.candidates.some((c) => c.numberMatch && (c.nameMatch || (nonLatin && c.total !== undefined) || out.game === 'onepiece'));
}

async function scanPokemon(
  photo: HTMLCanvasElement,
  card: HTMLCanvasElement,
  framed: boolean,
  lang: string,
  o: ScanOptions,
  check: () => void,
): Promise<ScanOutcome> {
  // Totales de expansión reales, para no dar por buena una lectura imposible.
  const totals = new Set<number>();
  try {
    for (const set of await listSets(lang)) totals.add(set.cardCount.official);
  } catch {
    /* sin lista seguimos sin validar */
  }
  const good = (g: ScanGuess) => hasGoodNumber(g.numbers, totals);
  let guess = await readCard(card, framed, o.onStatus, totals);
  check();
  // Si en la zona del número no sale «número/total», leemos zonas más amplias
  // (la carta puede no estar del todo dentro del recorte).
  if (!good(guess)) {
    const wide = await readCard(framed ? card : photo, !framed, o.onStatus, totals);
    check();
    guess = merge(guess, wide);
  }
  // Recorte automático dudoso: última oportunidad con la foto entera.
  if (!good(guess) && card !== photo) {
    guess = merge(guess, await readCard(photo, false, o.onStatus, totals));
    check();
  }
  const best = guess.numbers[0];
  const name = guess.names[0] ?? '';
  const number = best ? (best.total ? `${best.number}/${best.total}` : best.number) : '';
  if (!guess.names.length && !guess.numbers.length) return { game: 'pokemon', lang, candidates: [], name, number, via: 'ocr' };
  o.onStatus('Buscando en el catálogo…');
  const candidates = await findCandidates(lang, guess);
  const top = candidates[0];
  return {
    game: 'pokemon',
    lang,
    candidates,
    name: top && (top.numberMatch || top.nameMatch) ? top.name : name,
    number: top?.numberMatch ? (top.total ? `${top.localId}/${top.total}` : top.localId) : number,
    via: 'ocr',
  };
}

function merge(a: ScanGuess, b: ScanGuess): ScanGuess {
  return {
    numbers: mergeNumbers(a.numbers, b.numbers),
    names: [...new Set([...a.names, ...b.names])],
    nameText: `${a.nameText ?? ''}\n${b.nameText ?? ''}`,
  };
}

async function scanOnePiece(
  photo: HTMLCanvasElement,
  card: HTMLCanvasElement,
  framed: boolean,
  o: ScanOptions,
  check: () => void,
): Promise<ScanOutcome> {
  const { opCardsByCode, searchOp } = await import('./onepiece');
  let g = await readOnePiece(card, framed, o.onStatus);
  check();
  if (!g.codes.length) {
    const wide = await readOnePiece(framed ? (card !== photo ? photo : card) : photo, false, o.onStatus);
    check();
    g = { codes: [...new Set([...g.codes, ...wide.codes])], nameText: `${g.nameText}\n${wide.nameText}` };
  }
  o.onStatus('Buscando en el catálogo de One Piece…');
  const names = parseNames(g.nameText);
  const candidates = await opCandidates(g.codes, g.nameText, opCardsByCode, searchOp, names);
  const top = candidates[0];
  return {
    game: 'onepiece',
    lang: 'en',
    candidates,
    name: top?.nameMatch ? top.name : (names[0] ?? ''),
    number: g.codes[0] ?? '',
    via: 'ocr',
  };
}

async function opCandidates(
  codes: string[],
  nameText: string,
  byCode: (code: string) => Promise<(ScanCandidate | Omit<ScanCandidate, 'numberMatch' | 'nameMatch'>)[]>,
  byName: (name: string) => Promise<{ id: string; localId: string; name: string; image?: string }[]>,
  names: string[],
): Promise<ScanCandidate[]> {
  const letters = fold(nameText).replace(/[^a-z]/g, '');
  const nameMatches = (cardName: string) =>
    fold(cardName)
      .split(/[^a-z]+/)
      .filter((t) => t.length >= 3)
      .some((t) => letters.includes(t));
  const out = new Map<string, ScanCandidate>();
  for (const code of codes.slice(0, 3)) {
    const found = await byCode(code).catch(() => []);
    for (const c of found) out.set(c.id, { ...c, numberMatch: true, nameMatch: nameMatches(c.name) });
    if (found.length) break;
  }
  if (!out.size) {
    for (const n of names.filter((x) => x && x.length >= 3).slice(0, 3)) {
      const found = await byName(n).catch(() => []);
      for (const c of found.slice(0, 24))
        if (!out.has(c.id)) out.set(c.id, { ...c, setName: '', numberMatch: false, nameMatch: nameMatches(c.name) });
      if (found.length) break;
    }
  }
  return [...out.values()].sort((a, b) => Number(b.numberMatch) - Number(a.numberMatch) || Number(b.nameMatch) - Number(a.nameMatch));
}
