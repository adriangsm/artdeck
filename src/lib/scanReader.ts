// Lee una foto de carta: número (abajo) y nombre (arriba).

import type { Rect } from './imageInput';
import { readRegion } from './ocr';
import { mergeNumbers, parseNames, parseNumbers, type NumberGuess, type ScanGuess } from './scan';

const NUMBER_CHARS = '0123456789/ABCDEFGHIJKLMNOPRSTUVWXYZ';

/** framed=true si la imagen es solo la carta (recortada con el visor de la cámara). */
export async function readCard(photo: HTMLCanvasElement, framed: boolean, onStatus: (s: string) => void): Promise<ScanGuess> {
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
    if (numbers.some((n) => n.total)) break;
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
