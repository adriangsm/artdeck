// Lee una foto de carta: número (abajo) y nombre (arriba).

import type { Rect } from './imageInput';
import { readRegion } from './ocr';
import { mergeNumbers, parseNames, parseNumbers, type NumberGuess, type ScanGuess } from './scan';

const NUMBER_CHARS = '0123456789/ABCDEFGHIJKLMNOPRSTUVWXYZ';

/** framed=true si la imagen es solo la carta (recortada con el visor de la cámara). */
export async function readCard(
  photo: HTMLCanvasElement,
  framed: boolean,
  onStatus: (s: string) => void,
  /** Totales de expansión que existen: una lectura con otro total no cuenta como buena. */
  totals?: Set<number>,
): Promise<ScanGuess> {
  const numberAreas: Rect[] = framed
    ? [
        { x: 0.02, y: 0.885, w: 0.52, h: 0.105 }, // abajo a la izquierda (cartas modernas)
        { x: 0.46, y: 0.885, w: 0.52, h: 0.105 }, // abajo a la derecha (cartas antiguas)
      ]
    : [
        { x: 0, y: 0.78, w: 0.55, h: 0.22 },
        { x: 0.45, y: 0.78, w: 0.55, h: 0.22 },
      ];
  const nameArea: Rect = framed ? { x: 0.03, y: 0.022, w: 0.76, h: 0.085 } : { x: 0, y: 0, w: 1, h: 0.22 };

  onStatus('Leyendo el número de la carta…');
  let numbers: NumberGuess[] = [];
  const addNumbers = (text: string) => {
    numbers = mergeNumbers(numbers, parseNumbers(text));
  };
  const h = framed ? 230 : 600;
  // Varias pasadas: bloque de texto, texto disperso y, si hace falta, colores invertidos
  // (texto claro sobre fondo oscuro en algunas full art).
  const passes: { psm: '6' | '11'; invert?: boolean }[] = [{ psm: '6' }, { psm: '11' }, { psm: '6', invert: true }];
  for (const pass of passes) {
    for (const area of numberAreas) addNumbers((await readRegion(photo, area, { targetHeight: h, whitelist: NUMBER_CHARS, ...pass })).text);
    if (hasGoodNumber(numbers, totals)) break;
  }

  onStatus('Leyendo el nombre…');
  let nameText = '';
  for (const pass of [{ psm: '7' as const }, { psm: '6' as const }, { psm: '7' as const, invert: true }]) {
    nameText +=
      '\n' +
      (
        await readRegion(photo, nameArea, {
          targetHeight: framed ? 130 : 500,
          ...(framed ? pass : { psm: '11' as const, invert: pass.invert }),
        })
      ).text;
    if (parseNames(nameText).length && pass.psm === '6') break;
  }

  return { numbers: numbers.slice(0, 10), names: parseNames(nameText), nameText };
}

/** Hay una lectura «número/total» con un total que existe en el catálogo. */
export function hasGoodNumber(numbers: NumberGuess[], totals?: Set<number>): boolean {
  // Solo cuenta si es la lectura más fiable (o empata con ella): una lectura
  // dudosa que casualmente existe no debe cortar las demás pasadas.
  const best = numbers[0]?.score ?? 0;
  return numbers.some((n) => n.total && (n.score ?? 0) >= best && (!totals || !totals.size || totals.has(n.total)));
}

export interface OpGuess {
  codes: string[];
  nameText: string;
}

/**
 * One Piece: el código (OP01-001) va abajo a la derecha y el nombre en la franja
 * inferior central. framed=true si la imagen es solo la carta.
 */
export async function readOnePiece(photo: HTMLCanvasElement, framed: boolean, onStatus: (s: string) => void): Promise<OpGuess> {
  const { parseOpCodes } = await import('./onepiece');
  onStatus('Leyendo el código de la carta…');
  const codeAreas: Rect[] = framed
    ? [
        { x: 0.5, y: 0.88, w: 0.48, h: 0.1 },
        { x: 0.3, y: 0.82, w: 0.68, h: 0.17 },
      ]
    : [{ x: 0.3, y: 0.7, w: 0.7, h: 0.3 }];
  let codes: string[] = [];
  const passes: { psm: '6' | '11'; invert?: boolean }[] = [{ psm: '11' }, { psm: '6' }, { psm: '11', invert: true }];
  outer: for (const pass of passes) {
    for (const area of codeAreas) {
      const { text } = await readRegion(photo, area, { targetHeight: framed ? 260 : 700, whitelist: 'ABEOPRST0123456789-', ...pass });
      codes = [...new Set([...codes, ...parseOpCodes(text)])];
      if (codes.length) break outer;
    }
  }
  onStatus('Leyendo el nombre…');
  const nameArea: Rect = framed ? { x: 0.1, y: 0.8, w: 0.8, h: 0.09 } : { x: 0, y: 0.6, w: 1, h: 0.35 };
  const { text: nameText } = await readRegion(photo, nameArea, { targetHeight: framed ? 140 : 500, psm: framed ? '7' : '11' });
  return { codes, nameText };
}
