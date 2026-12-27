// Revisión orientativa de autenticidad: compara tu foto con la imagen oficial
// de la carta (ilustración, diseño y colores) y, si hay foto del reverso de una
// carta Pokémon, el tono azul del dorso. Una foto NUNCA confirma si una carta es
// auténtica: solo señala cosas que conviene mirar de cerca.

import { compareParts, findQuads, printOf, saturation, warpQuad, warpWhole, type ArtPrint, type Quad } from './artHash';
import { loadPixels, pixelsOf } from './artIndex';

export type CheckState = 'ok' | 'revisar' | 'mal' | 'sinDatos';

export interface AuthCheck {
  id: string;
  title: string;
  state: CheckState;
  detail: string;
}

export interface AuthResult {
  checks: AuthCheck[];
  overall: 'normal' | 'revisar' | 'sospechosa' | 'sinDatos';
}

/** La mejor huella de la carta en la foto frente a la oficial (prueba varias posiciones). */
function bestPrint(photo: HTMLCanvasElement, official: ArtPrint) {
  const px = pixelsOf(photo);
  const whole: Quad = [
    { x: 0, y: 0 },
    { x: px.width, y: 0 },
    { x: px.width, y: px.height },
    { x: 0, y: px.height },
  ];
  let best: { p: ArtPrint; parts: ReturnType<typeof compareParts>; score: number } | null = null;
  for (const q of [...findQuads(px).slice(0, 5), whole]) {
    for (const quad of [q, [q[2], q[3], q[0], q[1]] as Quad]) {
      const p = printOf(warpQuad(px, quad));
      const parts = compareParts(p, official);
      const score = parts.art * 0.6 + parts.full * 0.4;
      if (!best || score < best.score) best = { p, parts, score };
    }
  }
  return best!;
}

export async function checkAuthenticity(
  front: HTMLCanvasElement,
  officialUrl: string | undefined,
  back?: HTMLCanvasElement,
  pokemon = true,
): Promise<AuthResult> {
  const checks: AuthCheck[] = [];
  if (officialUrl) {
    const offPx = await loadPixels(officialUrl).catch(() => null);
    if (offPx) {
      const off = printOf(warpWhole(offPx));
      const { p, parts } = bestPrint(front, off);
      checks.push(
        parts.art < 0.2
          ? { id: 'arte', title: 'Ilustración', state: 'ok', detail: 'Coincide con la imagen oficial.' }
          : parts.art < 0.3
            ? {
                id: 'arte',
                title: 'Ilustración',
                state: 'revisar',
                detail: 'Se parece, pero con diferencias. Puede ser la luz o un reflejo: repite la foto de frente y sin brillos.',
              }
            : {
                id: 'arte',
                title: 'Ilustración',
                state: 'mal',
                detail: 'No coincide bien con la oficial. Comprueba que es esta carta exacta (expansión y número) y compárala de cerca.',
              },
      );
      if (parts.art < 0.3) {
        checks.push(
          parts.full < 0.24
            ? { id: 'diseno', title: 'Diseño y textos', state: 'ok', detail: 'La distribución de textos y marcos encaja con la oficial.' }
            : {
                id: 'diseno',
                title: 'Diseño y textos',
                state: 'revisar',
                detail:
                  'La ilustración encaja pero el resto de la carta no del todo. Si está en otro idioma es normal; si no, revisa la tipografía, los símbolos de energía y el número.',
              },
        );
        const ratio = saturation(p) / Math.max(0.05, saturation(off));
        checks.push(
          ratio > 1.45
            ? {
                id: 'color',
                title: 'Colores',
                state: 'revisar',
                detail:
                  'Más saturados que la oficial. Las falsas suelen tener colores chillones; compárala con otra carta de la misma expansión.',
              }
            : ratio < 0.6
              ? {
                  id: 'color',
                  title: 'Colores',
                  state: 'revisar',
                  detail: 'Más apagados que la oficial. Puede ser la luz; las falsas a veces se ven lavadas o borrosas.',
                }
              : { id: 'color', title: 'Colores', state: 'ok', detail: 'Tonos parecidos a los de la oficial.' },
        );
      }
    } else checks.push({ id: 'arte', title: 'Ilustración', state: 'sinDatos', detail: 'No se pudo cargar la imagen oficial.' });
  } else checks.push({ id: 'arte', title: 'Ilustración', state: 'sinDatos', detail: 'Esta carta no tiene imagen oficial para comparar.' });

  if (back && pokemon) checks.push(backCheck(back));

  const bad = checks.filter((c) => c.state === 'mal').length;
  const warn = checks.filter((c) => c.state === 'revisar').length;
  const known = checks.filter((c) => c.state !== 'sinDatos').length;
  return { checks, overall: !known ? 'sinDatos' : bad ? 'sospechosa' : warn ? 'revisar' : 'normal' };
}

/** El dorso Pokémon es azul intenso con el remolino; las falsas suelen tirar a morado o a azul claro. */
function backCheck(back: HTMLCanvasElement): AuthCheck {
  const px = pixelsOf(back, 500);
  const q = findQuads(px)[0];
  const card = q ? warpQuad(px, q) : warpWhole(px);
  // Zona exterior del dorso (el marco azul), sin el centro.
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  const W = 126;
  const H = 176;
  for (let y = 4; y < H - 4; y++) {
    for (let x = 4; x < W - 4; x++) {
      const inner = x > W * 0.2 && x < W * 0.8 && y > H * 0.2 && y < H * 0.8;
      if (inner) continue;
      const k = (y * W + x) * 3;
      r += card[k];
      g += card[k + 1];
      b += card[k + 2];
      n++;
    }
  }
  r /= n;
  g /= n;
  b /= n;
  if (b < r * 1.25 || b < g * 1.05) {
    return {
      id: 'dorso',
      title: 'Reverso',
      state: 'revisar',
      detail:
        'El marco del reverso no se ve del azul intenso habitual. Puede ser la luz (prueba con luz blanca); si tira a morado o a azul claro, desconfía.',
    };
  }
  if (r > g * 1.08) {
    return {
      id: 'dorso',
      title: 'Reverso',
      state: 'revisar',
      detail: 'El azul del reverso tira a morado, algo típico de las falsas. Compáralo con el reverso de una carta que sepas que es buena.',
    };
  }
  return { id: 'dorso', title: 'Reverso', state: 'ok', detail: 'El tono azul del reverso es el habitual.' };
}

/** Pruebas que solo puedes hacer tú con la carta en la mano. */
export const MANUAL_TESTS = [
  'Prueba de la luz: con la linterna del móvil detrás, una carta buena deja pasar poca luz (tiene una capa negra en medio); muchas falsas se transparentan.',
  'Tacto y grosor: compárala con otra carta buena de la misma época. Las falsas suelen ser más finas, más brillantes o más blandas.',
  'Tipografía: mira los textos pequeños, el símbolo de la expansión y el número. Letras gruesas, borrosas o mal alineadas son mala señal.',
  'Brillo holográfico: en las buenas el brillo sigue el dibujo; en las falsas suele ser un brillo general por toda la carta.',
  'Bordes: en una carta buena el corte es limpio y del mismo color por todos los lados.',
];
