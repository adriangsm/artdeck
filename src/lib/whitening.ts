// Detector de blanqueo (gratuito, dentro del móvil). En el reverso de una carta
// el borde es de color (azul en Pokémon); el desgaste deja el cartón blanco a la
// vista. Contamos los píxeles «blancos» en una franja pegada al borde exterior,
// por esquina y por lado. Es una medición, no una opinión: depende de que la
// foto sea nítida, con luz uniforme y sin reflejos.

import type { CenteringLines } from './centering';

export type Zone = 'supIzq' | 'supDer' | 'infIzq' | 'infDer' | 'arriba' | 'abajo' | 'izquierda' | 'derecha';

export const ZONE_LABELS: Record<Zone, string> = {
  supIzq: 'Esquina superior izquierda',
  supDer: 'Esquina superior derecha',
  infIzq: 'Esquina inferior izquierda',
  infDer: 'Esquina inferior derecha',
  arriba: 'Canto superior',
  abajo: 'Canto inferior',
  izquierda: 'Canto izquierdo',
  derecha: 'Canto derecho',
};

export interface WhiteningResult {
  /** % de píxeles blancos por zona. */
  zones: Record<Zone, number>;
  /** Subnotas propuestas (misma escala que el checklist). */
  corners: number;
  edges: number;
  /** false si el borde no es de color oscuro/saturado y la medida no sirve. */
  usable: boolean;
  reason?: string;
}

/** Porcentaje de blanco → subnota (umbrales calibrados con pruebas sintéticas; orientativos). */
export function gradeFromWhite(pct: number, corner = false): number {
  // En las esquinas la franja medida es pequeña: un par de motas pesan más en %.
  if (corner) {
    if (pct < 0.5) return 10;
    if (pct < 1.5) return 9.5;
    if (pct < 4) return 9;
    if (pct < 8) return 8;
    if (pct < 15) return 7;
    return 5;
  }
  if (pct < 0.15) return 10;
  if (pct < 0.5) return 9.5;
  if (pct < 1) return 9;
  if (pct < 2) return 8;
  if (pct < 4) return 7;
  return 5;
}

/** Píxel «blanqueado»: muy claro y poco saturado. */
function isWhite(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max > 195 && max - min < 45;
}

export function detectWhitening(src: HTMLCanvasElement, lines: CenteringLines): WhiteningResult {
  const W = 900;
  const scale = W / src.width;
  const w = W;
  const h = Math.round(src.height * scale);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;

  const L = lines.outerLeft * w;
  const R = lines.outerRight * w;
  const T = lines.outerTop * h;
  const B = lines.outerBottom * h;
  const cw = Math.max(10, R - L);
  const ch = Math.max(10, B - T);
  const band = Math.max(3, cw * 0.018); // franja de ~1,8 % del ancho de la carta
  const inset = Math.max(1, cw * 0.003); // no contar el fondo justo en la línea
  const corner = cw * 0.07;

  // Comprueba que el borde es de color (si es claro, el blanqueo no se distingue).
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let n = 0;
  const sample = (x0: number, y0: number, x1: number, y1: number, fn: (r: number, g: number, b: number) => void) => {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(h, Math.ceil(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(w, Math.ceil(x1)); x++) {
        const i = (y * w + x) * 4;
        fn(px[i], px[i + 1], px[i + 2]);
      }
    }
  };
  sample(L + band * 2, T + ch * 0.3, L + band * 4, T + ch * 0.7, (r, g, b) => {
    sumR += r;
    sumG += g;
    sumB += b;
    n++;
  });
  const avgMax = n ? Math.max(sumR, sumG, sumB) / n : 255;
  const avgMin = n ? Math.min(sumR, sumG, sumB) / n : 255;
  const colorful = avgMax - avgMin > 40 || avgMax < 150;
  // Fondo justo fuera de la carta: si es claro, se confundiría con blanqueo.
  let bgLight = 0;
  let bgTotal = 0;
  const gap = cw * 0.02;
  const countBg = (r: number, g: number, b: number) => {
    bgTotal++;
    if (isWhite(r, g, b)) bgLight++;
  };
  sample(L - gap * 2, T + ch * 0.3, L - gap, T + ch * 0.7, countBg);
  sample(R + gap, T + ch * 0.3, R + gap * 2, T + ch * 0.7, countBg);
  const lightBackground = bgTotal > 0 && bgLight / bgTotal > 0.2;

  const pct = (x0: number, y0: number, x1: number, y1: number, inside: (x: number, y: number) => boolean) => {
    let white = 0;
    let total = 0;
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(h, Math.ceil(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(w, Math.ceil(x1)); x++) {
        if (!inside(x, y)) continue;
        const i = (y * w + x) * 4;
        total++;
        if (isWhite(px[i], px[i + 1], px[i + 2])) white++;
      }
    }
    return total ? (white / total) * 100 : 0;
  };

  // Las esquinas de las cartas son redondeadas: lo que queda fuera es fondo, no carta.
  const rad = cw * 0.048;
  const insideCard = (x: number, y: number) => {
    if (x < L + inset || x > R - inset || y < T + inset || y > B - inset) return false;
    const cx = x < L + rad ? L + rad : x > R - rad ? R - rad : x;
    const cy = y < T + rad ? T + rad : y > B - rad ? B - rad : y;
    return (x - cx) ** 2 + (y - cy) ** 2 <= (rad - inset) ** 2 || cx === x || cy === y;
  };
  // Franja que sigue el contorno redondeado de la carta: dentro de la carta y fuera del rectángulo interior.
  const inBand = (x: number, y: number) => insideCard(x, y) && !insideInner(x, y);
  function insideInner(x: number, y: number) {
    const r2 = Math.max(1, rad - band - inset);
    const l = L + inset + band;
    const rr = R - inset - band;
    const t = T + inset + band;
    const b = B - inset - band;
    if (x <= l || x >= rr || y <= t || y >= b) return false;
    const cx = x < l + r2 ? l + r2 : x > rr - r2 ? rr - r2 : x;
    const cy = y < t + r2 ? t + r2 : y > b - r2 ? b - r2 : y;
    return (x - cx) ** 2 + (y - cy) ** 2 <= r2 ** 2;
  }
  const zones: Record<Zone, number> = {
    supIzq: pct(L, T, L + corner, T + corner, inBand),
    supDer: pct(R - corner, T, R, T + corner, inBand),
    infIzq: pct(L, B - corner, L + corner, B, inBand),
    infDer: pct(R - corner, B - corner, R, B, inBand),
    arriba: pct(L + corner, T + inset, R - corner, T + inset + band, () => true),
    abajo: pct(L + corner, B - inset - band, R - corner, B - inset, () => true),
    izquierda: pct(L + inset, T + corner, L + inset + band, B - corner, () => true),
    derecha: pct(R - inset - band, T + corner, R - inset, B - corner, () => true),
  };
  const round = (v: number) => Math.round(v * 100) / 100;
  for (const k of Object.keys(zones) as Zone[]) zones[k] = round(zones[k]);

  const cornerVals = [zones.supIzq, zones.supDer, zones.infIzq, zones.infDer];
  const edgeVals = [zones.arriba, zones.abajo, zones.izquierda, zones.derecha];
  // Manda la peor zona, suavizada con la segunda peor (un evaluador mira el conjunto).
  const worst = (v: number[]) => {
    const s = [...v].sort((a, b) => b - a);
    return s[0] * 0.75 + s[1] * 0.25;
  };
  return {
    zones,
    corners: gradeFromWhite(worst(cornerVals), true),
    edges: gradeFromWhite(worst(edgeVals)),
    usable: colorful && !lightBackground,
    reason: !colorful
      ? 'El borde de esta foto es claro: el blanqueo no se puede medir. Usa la foto del reverso.'
      : lightBackground
        ? 'El fondo es claro y se confunde con el blanqueo. Repite la foto del reverso sobre una superficie oscura.'
        : undefined,
  };
}
