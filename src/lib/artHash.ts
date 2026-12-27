// Huella de la ilustración de una carta, para reconocerla por la imagen y no
// solo por el texto. Funciona igual con las imágenes oficiales (para crear el
// índice) y con una foto del móvil (para buscar en él), así que todo el cálculo
// parte de píxeles RGBA y no depende del navegador.
//
// La huella son tres partes:
//   - art:  256 bits del aspecto (DCT) de la zona de la ilustración.
//   - full: 256 bits del aspecto de la carta entera.
//   - col:  colores medios de la ilustración en una rejilla de 4×4, con el
//           balance de blancos corregido (gris medio), 48 bytes.

export interface Pixels {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface ArtPrint {
  art: Uint8Array; // 32 bytes
  full: Uint8Array; // 32 bytes
  col: Uint8Array; // 48 bytes
}

export const PRINT_BYTES = 112;
/** Tamaño de la carta normalizada sobre la que se calcula la huella. */
const NW = 63 * 2;
const NH = 88 * 2;
/** Zona de la ilustración en una carta Pokémon moderna (proporciones). */
const ART = { x0: 0.08, x1: 0.92, y0: 0.1, y1: 0.54 };

// ---------------------------------------------------------------------------
// Normalizar: llevar la carta (o un cuadrilátero de la foto) a NW×NH.

/** Muestra la imagen dentro del cuadrilátero tl,tr,br,bl en una rejilla NW×NH. */
export function warpQuad(src: Pixels, quad: [Point, Point, Point, Point]): Float32Array {
  const [tl, tr, br, bl] = quad;
  const H = homography(
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
    [tl, tr, br, bl],
  );
  // Promediar varias muestras por celda: la foto tiene mucha más resolución.
  const rough = Math.max(1, Math.min(4, Math.round(Math.hypot(tr.x - tl.x, tr.y - tl.y) / NW / 1.5)));
  const out = new Float32Array(NW * NH * 3);
  for (let j = 0; j < NH; j++) {
    for (let i = 0; i < NW; i++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sj = 0; sj < rough; sj++) {
        for (let si = 0; si < rough; si++) {
          const u = (i + (si + 0.5) / rough) / NW;
          const v = (j + (sj + 0.5) / rough) / NH;
          const w = H[6] * u + H[7] * v + 1;
          const x = (H[0] * u + H[1] * v + H[2]) / w;
          const y = (H[3] * u + H[4] * v + H[5]) / w;
          const p = bilinear(src, x, y);
          r += p[0];
          g += p[1];
          b += p[2];
        }
      }
      const k = (j * NW + i) * 3;
      const n = rough * rough;
      out[k] = r / n;
      out[k + 1] = g / n;
      out[k + 2] = b / n;
    }
  }
  return out;
}

/** La imagen oficial ya es la carta entera: basta con reescalarla. */
export function warpWhole(src: Pixels): Float32Array {
  return warpQuad(src, [
    { x: 0, y: 0 },
    { x: src.width, y: 0 },
    { x: src.width, y: src.height },
    { x: 0, y: src.height },
  ]);
}

function bilinear(src: Pixels, x: number, y: number): [number, number, number] {
  const { data, width, height } = src;
  const fx = Math.min(width - 1.001, Math.max(0, x - 0.5));
  const fy = Math.min(height - 1.001, Math.max(0, y - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const ax = fx - x0;
  const ay = fy - y0;
  const i00 = (y0 * width + x0) * 4;
  const i10 = i00 + 4;
  const i01 = i00 + width * 4;
  const i11 = i01 + 4;
  const res: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const top = data[i00 + c] * (1 - ax) + data[i10 + c] * ax;
    const bot = data[i01 + c] * (1 - ax) + data[i11 + c] * ax;
    res[c] = top * (1 - ay) + bot * ay;
  }
  return res;
}

/** Homografía que lleva los 4 puntos `from` a los 4 puntos `to` (h33 = 1). */
function homography(from: Point[], to: Point[]): number[] {
  const A: number[][] = [];
  const bv: number[] = [];
  for (let k = 0; k < 4; k++) {
    const { x, y } = from[k];
    const { x: X, y: Y } = to[k];
    A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]);
    bv.push(X);
    A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]);
    bv.push(Y);
  }
  return solve(A, bv);
}

function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      if (!f) continue;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / (row[i] || 1e-12));
}

// ---------------------------------------------------------------------------
// Huella

export function printOf(card: Float32Array): ArtPrint {
  const gray = new Float32Array(NW * NH);
  for (let i = 0, k = 0; i < NW * NH; i++, k += 3) gray[i] = 0.299 * card[k] + 0.587 * card[k + 1] + 0.114 * card[k + 2];
  const ax0 = Math.round(ART.x0 * NW);
  const ax1 = Math.round(ART.x1 * NW);
  const ay0 = Math.round(ART.y0 * NH);
  const ay1 = Math.round(ART.y1 * NH);
  return {
    art: dctHash(resample(gray, NW, ax0, ay0, ax1, ay1, 32, 32)),
    full: dctHash(resample(gray, NW, 0, 0, NW, NH, 32, 32)),
    col: colorGrid(card, ax0, ay0, ax1, ay1),
  };
}

/** Recorta la zona [x0,x1)×[y0,y1) y la reduce a ow×oh por promedio de áreas. */
function resample(g: Float32Array, W: number, x0: number, y0: number, x1: number, y1: number, ow: number, oh: number) {
  const out = new Float32Array(ow * oh);
  const sx = (x1 - x0) / ow;
  const sy = (y1 - y0) / oh;
  for (let j = 0; j < oh; j++) {
    for (let i = 0; i < ow; i++) {
      let s = 0;
      let n = 0;
      const xa = x0 + i * sx;
      const ya = y0 + j * sy;
      for (let y = Math.floor(ya); y < Math.ceil(ya + sy); y++) {
        for (let x = Math.floor(xa); x < Math.ceil(xa + sx); x++) {
          s += g[y * W + x];
          n++;
        }
      }
      out[j * ow + i] = s / n;
    }
  }
  return out;
}

const COS32 = (() => {
  const t = new Float32Array(32 * 32);
  for (let u = 0; u < 32; u++) for (let x = 0; x < 32; x++) t[u * 32 + x] = Math.cos(((2 * x + 1) * u * Math.PI) / 64);
  return t;
})();

/** DCT 32×32 y bits de los 16×16 coeficientes bajos (sin el DC) frente a su mediana. */
function dctHash(img: Float32Array): Uint8Array {
  const tmp = new Float32Array(16 * 32);
  for (let u = 0; u < 16; u++) {
    for (let y = 0; y < 32; y++) {
      let s = 0;
      for (let x = 0; x < 32; x++) s += img[y * 32 + x] * COS32[u * 32 + x];
      tmp[u * 32 + y] = s;
    }
  }
  const coef = new Float32Array(256);
  for (let v = 0; v < 16; v++) {
    for (let u = 0; u < 16; u++) {
      let s = 0;
      for (let y = 0; y < 32; y++) s += tmp[u * 32 + y] * COS32[v * 32 + y];
      coef[v * 16 + u] = s;
    }
  }
  coef[0] = 0;
  const sorted = Array.from(coef.subarray(1)).sort((a, b) => a - b);
  const med = sorted[sorted.length >> 1];
  const bits = new Uint8Array(32);
  for (let k = 0; k < 256; k++) if (coef[k] > med) bits[k >> 3] |= 1 << (k & 7);
  return bits;
}

function colorGrid(card: Float32Array, x0: number, y0: number, x1: number, y1: number): Uint8Array {
  // Balance de blancos: llevar la media de la ilustración a gris.
  const mean = [0, 0, 0];
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const k = (y * NW + x) * 3;
      mean[0] += card[k];
      mean[1] += card[k + 1];
      mean[2] += card[k + 2];
      n++;
    }
  }
  const avg = (mean[0] + mean[1] + mean[2]) / 3 / n || 1;
  const gain = mean.map((m) => avg / Math.max(1, m / n));
  const out = new Uint8Array(48);
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const xa = x0 + Math.floor(((x1 - x0) * gx) / 4);
      const xb = x0 + Math.floor(((x1 - x0) * (gx + 1)) / 4);
      const ya = y0 + Math.floor(((y1 - y0) * gy) / 4);
      const yb = y0 + Math.floor(((y1 - y0) * (gy + 1)) / 4);
      const s = [0, 0, 0];
      let m = 0;
      for (let y = ya; y < yb; y++) {
        for (let x = xa; x < xb; x++) {
          const k = (y * NW + x) * 3;
          for (let c = 0; c < 3; c++) s[c] += card[k + c] * gain[c];
          m++;
        }
      }
      // Relativo al brillo medio, para no depender de la exposición.
      for (let c = 0; c < 3; c++) out[(gy * 4 + gx) * 3 + c] = Math.max(0, Math.min(255, Math.round(((s[c] / m) * 128) / avg)));
    }
  }
  return out;
}

export function packPrint(p: ArtPrint, out: Uint8Array, offset: number) {
  out.set(p.art, offset);
  out.set(p.full, offset + 32);
  out.set(p.col, offset + 64);
}

// ---------------------------------------------------------------------------
// Comparar

const POP = (() => {
  const t = new Uint8Array(256);
  for (let i = 0; i < 256; i++) t[i] = (i & 1) + t[i >> 1];
  return t;
})();

/**
 * Distancia entre una huella y la entrada `idx` del índice empaquetado.
 * 0 = idénticas; dos cartas distintas suelen quedar por encima de 0,4.
 */
export function distance(p: ArtPrint, index: Uint8Array, idx: number): number {
  const o = idx * PRINT_BYTES;
  let da = 0;
  let df = 0;
  for (let k = 0; k < 32; k++) {
    da += POP[p.art[k] ^ index[o + k]];
    df += POP[p.full[k] ^ index[o + 32 + k]];
  }
  let dc = 0;
  for (let k = 0; k < 48; k++) dc += Math.abs(p.col[k] - index[o + 64 + k]);
  return (da / 256) * 0.55 + (df / 256) * 0.25 + Math.min(1, dc / 48 / 60) * 0.2;
}

/** Distancias por partes entre dos huellas (0 = iguales): ilustración, carta entera y color. */
export function compareParts(a: ArtPrint, b: ArtPrint): { art: number; full: number; color: number } {
  let da = 0;
  let df = 0;
  let dc = 0;
  for (let k = 0; k < 32; k++) {
    da += POP[a.art[k] ^ b.art[k]];
    df += POP[a.full[k] ^ b.full[k]];
  }
  for (let k = 0; k < 48; k++) dc += Math.abs(a.col[k] - b.col[k]);
  return { art: da / 256, full: df / 256, color: dc / 48 };
}

/** Saturación media de la rejilla de color (0 = gris, 1 = muy saturado). */
export function saturation(p: ArtPrint): number {
  let s = 0;
  for (let k = 0; k < 16; k++) {
    const r = p.col[k * 3];
    const g = p.col[k * 3 + 1];
    const b = p.col[k * 3 + 2];
    const mx = Math.max(r, g, b);
    s += mx ? (mx - Math.min(r, g, b)) / mx : 0;
  }
  return s / 16;
}

export interface ArtHit {
  idx: number;
  d: number;
}

/** Las `k` entradas más parecidas. */
export function nearest(p: ArtPrint, index: Uint8Array, k = 8, only?: Iterable<number>): ArtHit[] {
  const best: ArtHit[] = [];
  const consider = (idx: number) => {
    const d = distance(p, index, idx);
    if (best.length < k || d < best[best.length - 1].d) {
      best.push({ idx, d });
      best.sort((a, b) => a.d - b.d);
      if (best.length > k) best.pop();
    }
  };
  if (only) for (const idx of only) consider(idx);
  else for (let idx = 0, n = index.length / PRINT_BYTES; idx < n; idx++) consider(idx);
  return best;
}

// ---------------------------------------------------------------------------
// Encontrar las 4 esquinas de la carta en una foto.

export type Quad = [Point, Point, Point, Point];

/**
 * Posibles posiciones de la carta en la foto (esquinas tl,tr,br,bl en píxeles
 * de la foto), de la más probable a la menos. Se prueban varios umbrales de
 * diferencia con el fondo porque no hay uno que valga para todas las mesas;
 * quien llama se queda con la que mejor coincida con el índice.
 */
export function findQuads(src: Pixels): Quad[] {
  const W = 320;
  const scale = W / src.width;
  const w = W;
  const h = Math.max(10, Math.round(src.height * scale));
  const small = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = bilinear(src, (x + 0.5) / scale, (y + 0.5) / scale);
      const k = (y * w + x) * 3;
      small[k] = p[0];
      small[k + 1] = p[1];
      small[k + 2] = p[2];
    }
  }
  const edge = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  const ch: number[][] = [[], [], []];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x >= edge && x < w - edge && y >= edge && y < h - edge) continue;
      const k = (y * w + x) * 3;
      for (let c = 0; c < 3; c++) ch[c].push(small[k + c]);
    }
  }
  const bg = ch.map((a) => a.sort((p, q) => p - q)[a.length >> 1]);
  const diff = new Uint16Array(w * h);
  for (let j = 0, k = 0; j < w * h; j++, k += 3) {
    diff[j] = Math.abs(small[k] - bg[0]) + Math.abs(small[k + 1] - bg[1]) + Math.abs(small[k + 2] - bg[2]);
  }
  const out: { q: Quad; score: number }[] = [];
  for (const thr of [70, 45, 110]) {
    for (const open of [0, 2, 4]) {
      let mask = new Uint8Array(w * h);
      for (let j = 0; j < w * h; j++) mask[j] = diff[j] > thr ? 1 : 0;
      if (open) mask = dilate(erode(mask, w, h, open), w, h, open);
      const r = quadOfMask(mask, w, h);
      if (!r) continue;
      const q = r.q.map((p) => ({ x: (p.x + 0.5) / scale, y: (p.y + 0.5) / scale })) as Quad;
      if (out.some((o) => o.q.every((p, i) => Math.hypot(p.x - q[i].x, p.y - q[i].y) < src.width * 0.015))) continue;
      out.push({ q, score: r.score });
    }
  }
  return out.sort((a, b) => b.score - a.score).map((o) => o.q);
}

/** La más probable, o null. */
export function findQuad(src: Pixels): Quad | null {
  return findQuads(src)[0] ?? null;
}

function erode(m: Uint8Array, w: number, h: number, r: number) {
  return boxMorph(m, w, h, r, 1);
}
function dilate(m: Uint8Array, w: number, h: number, r: number) {
  return boxMorph(m, w, h, r, 0);
}
/** Erosión (all=1) o dilatación (all=0) con un cuadrado de lado 2r+1, separable. */
function boxMorph(m: Uint8Array, w: number, h: number, r: number, all: number) {
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = all;
      for (let d = -r; d <= r; d++) {
        const xx = Math.min(w - 1, Math.max(0, x + d));
        const b = m[y * w + xx];
        if (all ? !b : b) {
          v = 1 - all;
          break;
        }
      }
      tmp[y * w + x] = v;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = all;
      for (let d = -r; d <= r; d++) {
        const yy = Math.min(h - 1, Math.max(0, y + d));
        const b = tmp[yy * w + x];
        if (all ? !b : b) {
          v = 1 - all;
          break;
        }
      }
      out[y * w + x] = v;
    }
  }
  return out;
}

function quadOfMask(mask: Uint8Array, w: number, h: number): { q: Quad; score: number } | null {
  // Mayor mancha conectada.
  const label = new Int32Array(w * h);
  let bestLabel = 0;
  let bestN = 0;
  let next = 1;
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || label[s]) continue;
    let n = 0;
    label[s] = next;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop()!;
      n++;
      const x = p % w;
      if (x > 0 && mask[p - 1] && !label[p - 1]) ((label[p - 1] = next), stack.push(p - 1));
      if (x < w - 1 && mask[p + 1] && !label[p + 1]) ((label[p + 1] = next), stack.push(p + 1));
      if (p >= w && mask[p - w] && !label[p - w]) ((label[p - w] = next), stack.push(p - w));
      if (p < w * (h - 1) && mask[p + w] && !label[p + w]) ((label[p + w] = next), stack.push(p + w));
    }
    if (n > bestN) ((bestN = n), (bestLabel = next));
    next++;
  }
  if (!bestN || bestN < w * h * 0.04) return null;
  // Rellenar huecos interiores no hace falta: las esquinas salen del contorno.
  let tl = { s: Infinity, x: 0, y: 0 };
  let br = { s: -Infinity, x: 0, y: 0 };
  let tr = { s: -Infinity, x: 0, y: 0 };
  let bl = { s: -Infinity, x: 0, y: 0 };
  const border: Point[] = [];
  for (let p = 0; p < w * h; p++) {
    if (label[p] !== bestLabel) continue;
    const x = p % w;
    const y = (p - x) / w;
    if (x + y < tl.s) tl = { s: x + y, x, y };
    if (x + y > br.s) br = { s: x + y, x, y };
    if (x - y > tr.s) tr = { s: x - y, x, y };
    if (y - x > bl.s) bl = { s: y - x, x, y };
    if (
      x === 0 ||
      y === 0 ||
      x === w - 1 ||
      y === h - 1 ||
      label[p - 1] !== bestLabel ||
      label[p + 1] !== bestLabel ||
      label[p - w] !== bestLabel ||
      label[p + w] !== bestLabel
    )
      border.push({ x, y });
  }
  let pts: Point[] = [tl, tr, br, bl].map((q) => ({ x: q.x, y: q.y }));
  // Afinar: recta por los puntos del contorno de cada lado y cruzarlas.
  const refined = refineByLines(pts, border);
  if (refined) pts = refined;
  const len = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const top = (len(pts[0], pts[1]) + len(pts[3], pts[2])) / 2;
  const side = (len(pts[0], pts[3]) + len(pts[1], pts[2])) / 2;
  if (!top || !side) return null;
  const area = polyArea(pts);
  const fill = bestN / area;
  if (fill < 0.8 || fill > 1.2) return null;
  // Lados opuestos parecidos (como mucho algo de perspectiva).
  const skew = Math.max(len(pts[0], pts[1]) / len(pts[3], pts[2]), len(pts[0], pts[3]) / len(pts[1], pts[2]));
  if (skew > 1.35 || skew < 0.74) return null;
  let ratio = side / top;
  let q = pts as Quad;
  if (ratio < 1) {
    // Girada 90°: empieza en otra esquina para que la carta quede de pie.
    q = [pts[3], pts[0], pts[1], pts[2]];
    ratio = 1 / ratio;
  }
  if (ratio < 1.15 || ratio > 1.65) return null;
  const score = -Math.abs(Math.log(ratio / CARD_RATIO)) - Math.abs(1 - fill) + Math.min(0.3, area / (w * h));
  return { q, score };
}

const CARD_RATIO = 88 / 63;

function refineByLines(c: Point[], border: Point[]): Point[] | null {
  const lines: [number, number, number][] = [];
  for (let s = 0; s < 4; s++) {
    const a = c[s];
    const b = c[(s + 1) % 4];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 8) return null;
    const nx = -(b.y - a.y) / L;
    const ny = (b.x - a.x) / L;
    // Puntos cerca de este lado, lejos de las esquinas (redondeadas).
    const sel: Point[] = [];
    for (const p of border) {
      const t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (L * L);
      if (t < 0.12 || t > 0.88) continue;
      const d = Math.abs((p.x - a.x) * nx + (p.y - a.y) * ny);
      if (d < Math.max(3, L * 0.04)) sel.push(p);
    }
    if (sel.length < 10) return null;
    lines.push(fitLine(sel));
  }
  const out: Point[] = [];
  for (let k = 0; k < 4; k++) {
    const p = intersect(lines[(k + 3) % 4], lines[k]);
    if (!p || Math.hypot(p.x - c[k].x, p.y - c[k].y) > 40) return null;
    out.push(p);
  }
  return out;
}

/** Recta a·x + b·y = c (a²+b²=1) por mínimos cuadrados totales. */
function fitLine(p: Point[]): [number, number, number] {
  let mx = 0;
  let my = 0;
  for (const q of p) ((mx += q.x), (my += q.y));
  mx /= p.length;
  my /= p.length;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const q of p) {
    const dx = q.x - mx;
    const dy = q.y - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy); // dirección de la recta
  const a = -Math.sin(ang);
  const b = Math.cos(ang);
  return [a, b, a * mx + b * my];
}

function intersect(l1: [number, number, number], l2: [number, number, number]): Point | null {
  const det = l1[0] * l2[1] - l2[0] * l1[1];
  if (Math.abs(det) < 1e-6) return null;
  return { x: (l1[2] * l2[1] - l2[2] * l1[1]) / det, y: (l1[0] * l2[2] - l2[0] * l1[2]) / det };
}

function polyArea(p: Point[]) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}
