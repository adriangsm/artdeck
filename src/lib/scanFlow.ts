// Flujo completo del escáner: localizar la carta en la foto, leerla (Pokémon u
// One Piece), buscarla en el catálogo y, si no sale clara, pedir ayuda a la IA.

import { aiIdentify, photoForAi, type AiProvider } from './ai';
import type { Quad } from './artHash';
import { matchArt, type ArtEntry, type ArtMatch } from './artIndex';
import { cropCard } from './cardLocate';
import { warmUpOcr } from './ocr';
import { findCandidates, mergeNumbers, parseNames, parseNumbers, type ScanCandidate, type ScanGuess } from './scan';
import { hasGoodNumber, readCard, readOnePiece } from './scanReader';
import { getCard, LANGUAGES, listSets } from './tcgdex';

export type ScanGame = 'pokemon' | 'onepiece';

export interface ScanOutcome {
  game: ScanGame;
  lang: string;
  candidates: ScanCandidate[];
  /** Lo leído, para mostrarlo en los campos editables. */
  name: string;
  number: string;
  /** Cómo se identificó: ilustración, lector de texto o IA. */
  via: 'imagen' | 'ocr' | 'ia';
  /** Huella de la ilustración de la foto, para aprender si la corriges. */
  print?: string;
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
  // 1) La ilustración: rápida y no depende de leer letras pequeñas.
  let art: ArtMatch | null = null;
  o.onStatus('Mirando la ilustración…');
  art = await matchArt(photo, o.framed, o.lang, o.game).catch(() => null);
  check();
  // ¿Es en realidad del otro juego? Se compara con el índice del otro juego si este no lo tiene claro.
  const topD = art?.hits[0]?.d ?? 1;
  if (!(art?.sure && topD < 0.2)) {
    const other: ScanGame = o.game === 'onepiece' ? 'pokemon' : 'onepiece';
    const alt = await matchArt(photo, o.framed, o.lang, other).catch(() => null);
    check();
    if (alt?.sure && alt.group.length && (alt.hits[0]?.d ?? 1) < topD - 0.05) {
      const r = other === 'onepiece' ? await opArtOutcome(alt.group, true) : await artOutcome(alt.group, o.lang, true);
      check();
      if (r)
        return {
          ...r,
          print: alt.print,
          note: other === 'onepiece' ? 'Parece de One Piece: he cambiado de juego.' : 'Parece de Pokémon: he cambiado de juego.',
        };
    }
  }
  if (art?.sure && art.group.length === 1) {
    const r = o.game === 'onepiece' ? await opArtOutcome(art.group, true) : await artOutcome(art.group, o.lang, true);
    check();
    if (r) return { ...r, print: art.print };
  }
  const print = art?.print;

  o.onStatus('Preparando el lector…');
  await warmUpOcr((p) => o.onStatus(`Descargando el lector de texto (solo la primera vez)… ${Math.round(p * 100)} %`));
  check();

  // Foto libre: la carta enderezada con sus 4 esquinas (si la ilustración las
  // encontró) o, si no, recortada.
  let card = photo;
  let framed = o.framed;
  if (!framed) {
    o.onStatus('Buscando la carta en la foto…');
    const cropped = art?.quad && !isWhole(art.quad, photo) ? rectify(photo, art.quad) : cropCard(photo);
    if (cropped) {
      card = cropped;
      framed = true;
    }
  }

  const out =
    o.game === 'onepiece' ? await scanOnePiece(photo, card, framed, o, check) : await scanPokemon(photo, card, framed, o.lang, o, check);
  check();
  const combined = art ? await combineArt(out, art, o.lang) : out;
  check();
  if (confident(combined)) return { ...combined, print };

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
  const fallback = { ...combined, print };
  if (!o.ai) return fallback;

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
        return withOcr(fallback, {
          game,
          lang: 'en',
          print,
          candidates,
          name: id.nombreIngles || id.nombre,
          number: codes[0] ?? id.numero,
          via: 'ia',
        });
    } else {
      const lang = LANGUAGES.some((l) => l.code === id.idioma) ? id.idioma : o.lang;
      const numbers = id.numero ? (id.numero.includes('/') ? parseNumbers(id.numero) : [{ number: id.numero.toUpperCase() }]) : [];
      const names = [id.nombre, ...(lang === 'en' || lang === 'ja' ? [id.nombreIngles] : [])].filter(Boolean);
      o.onStatus('Buscando en el catálogo lo que dice la IA…');
      const candidates = await findCandidates(lang, { numbers, names, nameText: names.join(' ') });
      if (candidates.length)
        return withOcr(fallback, {
          game,
          lang,
          print,
          candidates,
          name: candidates[0]?.nameMatch ? candidates[0].name : id.nombre,
          number: id.numero,
          via: 'ia',
        });
    }
    return { ...fallback, note: fallback.candidates.length ? fallback.note : 'La IA tampoco ha dado con ella.' };
  } catch (e) {
    if (isCancelled(e)) throw e;
    return { ...fallback, note: fallback.candidates.length ? fallback.note : 'La IA no ha podido ayudar ahora mismo.' };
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
  if (out.via === 'imagen') return out.candidates.filter((c) => c.numberMatch && c.nameMatch).length === 1;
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

// ---------------------------------------------------------------------------
// Ilustración

const nonLatinLang = (l: string) => /^(ja|ko|zh|th)/.test(l);

/** Candidatas a partir de entradas del índice de ilustraciones. */
async function artOutcome(entries: ArtEntry[], lang: string, sure: boolean): Promise<ScanOutcome | null> {
  const found = await Promise.all(
    entries.slice(0, 8).map(async (e) => {
      // Las entradas en inglés valen para los idiomas con alfabeto latino.
      const want = e.lang === 'en' && !nonLatinLang(lang) ? lang : e.lang;
      for (const l of want === 'en' ? ['en'] : [want, 'en']) {
        try {
          const c = await getCard(l, e.id);
          return { lang: l, c };
        } catch {
          /* probar el siguiente idioma */
        }
      }
      return null;
    }),
  );
  const ok = found.filter((f): f is NonNullable<typeof f> => !!f);
  if (!ok.length) return null;
  const outLang = ok[0].lang;
  const candidates: ScanCandidate[] = ok
    .filter((f) => f.lang === outLang)
    .map(({ c }) => ({
      id: c.id,
      localId: c.localId,
      name: c.name,
      image: c.image,
      setName: c.set?.name ?? '',
      total: c.set?.cardCount?.official,
      numberMatch: true,
      nameMatch: sure && entries.length === 1,
    }));
  const top = candidates[0];
  return {
    game: 'pokemon',
    lang: outLang,
    candidates,
    name: top.name,
    number: top.total ? `${top.localId}/${top.total}` : top.localId,
    via: 'imagen',
    note: candidates.length > 1 ? 'Esta ilustración sale en varias expansiones: elige la tuya (mira el número de abajo).' : undefined,
  };
}

/**
 * Junta lo leído con la ilustración:
 *  - si la ilustración es segura (reimpresiones), el número decide entre ellas;
 *  - si el lector dudaba y una de sus candidatas tiene esa ilustración, es esa;
 *  - si el lector no encontró nada exacto, se proponen las de la ilustración.
 */
async function combineArt(out: ScanOutcome, art: ArtMatch, lang: string): Promise<ScanOutcome> {
  if (out.game === 'onepiece') return combineOpArt(out, art);
  const ids = new Set(art.hits.map((h) => h.id));
  if (art.sure && art.group.length) {
    const groupIds = new Set(art.group.map((g) => g.id));
    const exact = out.candidates.filter((c) => groupIds.has(c.id) && c.numberMatch);
    if (exact.length === 1) return { ...out, via: 'ocr', candidates: [{ ...exact[0], nameMatch: true }] };
    const r = await artOutcome(art.group, lang, true);
    return r ?? out;
  }
  if (confident(out)) {
    // Si el lector y la ilustración apuntan a la misma, mejor; si no, se fía del lector.
    return out;
  }
  const agreed = out.candidates.filter((c) => ids.has(c.id));
  if (agreed.length === 1)
    return { ...out, candidates: [{ ...agreed[0], numberMatch: true, nameMatch: true }, ...out.candidates.filter((c) => c !== agreed[0])] };
  if (!out.candidates.some((c) => c.numberMatch) && art.hits.length) {
    const r = await artOutcome(art.hits.slice(0, 4), lang, false);
    if (r) {
      const extra = out.candidates.filter((c) => !r.candidates.some((x) => x.id === c.id));
      return {
        ...r,
        lang: r.lang,
        name: out.name || r.name,
        number: out.number || r.number,
        candidates: [...r.candidates, ...(r.lang === out.lang ? extra : [])],
        note: 'Por la ilustración, puede ser una de estas.',
      };
    }
  }
  return out;
}

/** Candidatas de One Piece a partir de entradas del índice de ilustraciones (ids «op:…»). */
async function opArtOutcome(entries: ArtEntry[], sure: boolean): Promise<ScanOutcome | null> {
  const { getOpRaw } = await import('./onepiece');
  const found = await Promise.all(entries.slice(0, 8).map((e) => getOpRaw(e.id).catch(() => null)));
  const candidates: ScanCandidate[] = found
    .filter((f): f is NonNullable<typeof f> => !!f)
    .map(({ card }) => ({
      id: `op:${card.card_image_id}`,
      localId: card.card_set_id,
      name: card.card_name,
      image: card.card_image,
      setName: card.set_name ?? card.set_id ?? '',
      numberMatch: true,
      nameMatch: sure && entries.length === 1,
    }));
  if (!candidates.length) return null;
  const top = candidates[0];
  return {
    game: 'onepiece',
    lang: 'en',
    candidates,
    name: top.name,
    number: top.localId,
    via: 'imagen',
    note: candidates.length > 1 ? 'Esta ilustración sale en varias versiones: elige la tuya (mira el código de abajo).' : undefined,
  };
}

/** One Piece: el código leído decide entre versiones con la misma ilustración; la ilustración, entre versiones del mismo código. */
async function combineOpArt(out: ScanOutcome, art: ArtMatch): Promise<ScanOutcome> {
  const hitIds = new Set(art.hits.map((h) => h.id));
  if (art.sure && art.group.length) {
    const groupIds = new Set(art.group.map((g) => g.id));
    const exact = out.candidates.filter((c) => groupIds.has(c.id) && c.numberMatch);
    if (exact.length === 1) return { ...out, via: 'ocr', candidates: [{ ...exact[0], nameMatch: true }] };
    return (await opArtOutcome(art.group, true)) ?? out;
  }
  // Mismo código con varias versiones (normal, alternativas): la ilustración elige.
  const agreed = out.candidates.filter((c) => hitIds.has(c.id));
  if (agreed.length) {
    const best = [...agreed].sort(
      (a, b) => (art.hits.find((h) => h.id === a.id)?.d ?? 1) - (art.hits.find((h) => h.id === b.id)?.d ?? 1),
    )[0];
    return { ...out, candidates: [{ ...best, numberMatch: true, nameMatch: true }, ...out.candidates.filter((c) => c !== best)] };
  }
  if (!out.candidates.some((c) => c.numberMatch) && art.hits.length) {
    const r = await opArtOutcome(art.hits.slice(0, 4), false);
    if (r)
      return {
        ...r,
        candidates: [...r.candidates, ...out.candidates.filter((c) => !r.candidates.some((x) => x.id === c.id))],
        note: 'Por la ilustración, puede ser una de estas.',
      };
  }
  return out;
}

function isWhole(q: Quad, c: HTMLCanvasElement) {
  return q[0].x <= 1 && q[0].y <= 1 && Math.abs(q[2].x - c.width) <= 2 && Math.abs(q[2].y - c.height) <= 2;
}

/** La carta enderezada (sin perspectiva ni giro), a buena resolución para leerla. */
export function rectify(photo: HTMLCanvasElement, q: Quad, height = 1400): HTMLCanvasElement | null {
  const sideLen = Math.hypot(q[3].x - q[0].x, q[3].y - q[0].y);
  const H = Math.round(Math.min(height, Math.max(400, sideLen)));
  const W = Math.round((H * 63) / 88);
  const sctx = photo.getContext('2d', { willReadFrequently: true });
  if (!sctx) return null;
  const src = sctx.getImageData(0, 0, photo.width, photo.height);
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const octx = out.getContext('2d')!;
  const dst = octx.createImageData(W, H);
  // Homografía bilineal sencilla: interpolación en el cuadrilátero.
  const [tl, tr, br, bl] = q;
  const sw = src.width;
  const sh = src.height;
  for (let j = 0; j < H; j++) {
    const v = (j + 0.5) / H;
    const lx = tl.x + (bl.x - tl.x) * v;
    const ly = tl.y + (bl.y - tl.y) * v;
    const rx = tr.x + (br.x - tr.x) * v;
    const ry = tr.y + (br.y - tr.y) * v;
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W;
      const x = Math.min(sw - 1, Math.max(0, Math.round(lx + (rx - lx) * u)));
      const y = Math.min(sh - 1, Math.max(0, Math.round(ly + (ry - ly) * u)));
      const si = (y * sw + x) * 4;
      const di = (j * W + i) * 4;
      dst.data[di] = src.data[si];
      dst.data[di + 1] = src.data[si + 1];
      dst.data[di + 2] = src.data[si + 2];
      dst.data[di + 3] = 255;
    }
  }
  octx.putImageData(dst, 0, 0);
  return out;
}
