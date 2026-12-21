// Detección automática (aproximada) de los bordes de la carta y del marco
// interior en una foto, para medir el centrado. El usuario siempre puede
// ajustar las líneas a mano.

/** Posiciones en fracción (0–1) de la imagen. */
export interface CenteringLines {
  outerLeft: number;
  innerLeft: number;
  innerRight: number;
  outerRight: number;
  outerTop: number;
  innerTop: number;
  innerBottom: number;
  outerBottom: number;
}

export type LineKey = keyof CenteringLines;

export const LINE_LABELS: Record<LineKey, string> = {
  outerLeft: 'Borde izq.',
  innerLeft: 'Marco izq.',
  innerRight: 'Marco der.',
  outerRight: 'Borde der.',
  outerTop: 'Borde sup.',
  innerTop: 'Marco sup.',
  innerBottom: 'Marco inf.',
  outerBottom: 'Borde inf.',
};

export const LINE_KEYS = Object.keys(LINE_LABELS) as LineKey[];

export function isVertical(k: LineKey): boolean {
  return k.endsWith('Left') || k.endsWith('Right');
}

/** Márgenes medidos (en fracción) y centrado de cada eje (lado mayor en %). */
export function measure(
  l: CenteringLines,
  aspect: number,
): { lr: number; tb: number; left: number; right: number; top: number; bottom: number } {
  const left = Math.max(0, l.innerLeft - l.outerLeft);
  const right = Math.max(0, l.outerRight - l.innerRight);
  // Los márgenes verticales se pasan a la misma escala que los horizontales.
  const top = Math.max(0, l.innerTop - l.outerTop) * aspect;
  const bottom = Math.max(0, l.outerBottom - l.innerBottom) * aspect;
  const pct = (a: number, b: number) => (a + b > 0 ? (Math.max(a, b) / (a + b)) * 100 : 50);
  return { lr: pct(left, right), tb: pct(top, bottom), left, right, top, bottom };
}

/** Coloca las líneas en posiciones razonables por defecto. */
export function defaultLines(margin = 0.06): CenteringLines {
  const m = margin;
  return {
    outerLeft: m,
    innerLeft: m + 0.045,
    innerRight: 1 - m - 0.045,
    outerRight: 1 - m,
    outerTop: m * 0.75,
    innerTop: m * 0.75 + 0.035,
    innerBottom: 1 - m * 0.75 - 0.035,
    outerBottom: 1 - m * 0.75,
  };
}

function profile(gray: Float32Array, w: number, h: number, axis: 'x' | 'y', from: number, to: number): Float32Array {
  // Media del gradiente a lo largo de una banda central (from–to en fracción).
  const n = axis === 'x' ? w : h;
  const out = new Float32Array(n);
  const a = Math.floor((axis === 'x' ? h : w) * from);
  const b = Math.ceil((axis === 'x' ? h : w) * to);
  for (let i = 1; i < n - 1; i++) {
    let sum = 0;
    for (let j = a; j < b; j++) {
      const p = axis === 'x' ? gray[j * w + i + 1] - gray[j * w + i - 1] : gray[(i + 1) * w + j] - gray[(i - 1) * w + j];
      sum += Math.abs(p);
    }
    out[i] = sum / Math.max(1, b - a);
  }
  return out;
}

function peak(p: Float32Array, from: number, to: number): number {
  let best = -1;
  let at = Math.round((from + to) / 2);
  for (let i = Math.max(1, Math.round(from)); i <= Math.min(p.length - 2, Math.round(to)); i++) {
    if (p[i] > best) {
      best = p[i];
      at = i;
    }
  }
  return at;
}

/** Primer pico claro recorriendo desde el exterior hacia dentro (dir = 1 o -1). */
function firstPeak(p: Float32Array, from: number, to: number, dir: 1 | -1, ratio = 0.45): number {
  const a = Math.max(1, Math.round(Math.min(from, to)));
  const b = Math.min(p.length - 2, Math.round(Math.max(from, to)));
  let max = 0;
  for (let i = a; i <= b; i++) max = Math.max(max, p[i]);
  if (max <= 0) return Math.round((a + b) / 2);
  const start = dir === 1 ? a : b;
  for (let i = start; dir === 1 ? i <= b : i >= a; i += dir) {
    if (p[i] >= max * ratio && p[i] >= p[i - 1] && p[i] >= p[i + 1]) {
      // Sube por la pendiente hasta la cima local.
      let j = i;
      while (j + dir >= a && j + dir <= b && p[j + dir] > p[j]) j += dir;
      return j;
    }
  }
  return peak(p, a, b);
}

/** Intenta encontrar el borde de la carta y el marco interior en cada lado. */
export function autoDetect(src: HTMLCanvasElement): CenteringLines {
  const W = 500;
  const scale = W / src.width;
  const w = W;
  const h = Math.max(10, Math.round(src.height * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return defaultLines();
  ctx.drawImage(src, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) gray[j] = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;

  const px_ = profile(gray, w, h, 'x', 0.3, 0.7);
  const py = profile(gray, w, h, 'y', 0.3, 0.7);

  const oL = firstPeak(px_, 2, w * 0.25, 1);
  const oR = firstPeak(px_, w * 0.75, w - 3, -1);
  const cardW = Math.max(10, oR - oL);
  const iL = firstPeak(px_, oL + cardW * 0.02, oL + cardW * 0.12, 1, 0.5);
  const iR = firstPeak(px_, oR - cardW * 0.12, oR - cardW * 0.02, -1, 0.5);

  const oT = firstPeak(py, 2, h * 0.25, 1);
  const oB = firstPeak(py, h * 0.75, h - 3, -1);
  const cardH = Math.max(10, oB - oT);
  const iT = firstPeak(py, oT + cardH * 0.015, oT + cardH * 0.09, 1, 0.5);
  const iB = firstPeak(py, oB - cardH * 0.09, oB - cardH * 0.015, -1, 0.5);

  return {
    outerLeft: oL / w,
    innerLeft: iL / w,
    innerRight: iR / w,
    outerRight: oR / w,
    outerTop: oT / h,
    innerTop: iT / h,
    innerBottom: iB / h,
    outerBottom: oB / h,
  };
}
