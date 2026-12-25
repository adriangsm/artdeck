// Localiza la carta dentro de una foto libre (hecha con la cámara del iPhone o
// de la galería) y la recorta, para leer el nombre y el número en su sitio.
// Método sencillo y rápido: el fondo es lo que se parece a los bordes de la
// foto; la carta, la mayor mancha distinta del fondo con forma de carta.

const CARD_RATIO = 88 / 63;

export interface CardBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function locateCard(src: HTMLCanvasElement): CardBox | null {
  const W = 320;
  const scale = W / src.width;
  const w = W;
  const h = Math.max(10, Math.round(src.height * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(src, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;

  // Color del fondo: mediana de una franja del borde de la foto.
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const edge = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x >= edge && x < w - edge && y >= edge && y < h - edge) continue;
      const i = (y * w + x) * 4;
      rs.push(px[i]);
      gs.push(px[i + 1]);
      bs.push(px[i + 2]);
    }
  }
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1];
  const bg = [med(rs), med(gs), med(bs)];

  // Píxeles que no son fondo.
  const mask = new Uint8Array(w * h);
  for (let j = 0, i = 0; j < w * h; j++, i += 4) {
    const d = Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]);
    mask[j] = d > 70 ? 1 : 0;
  }

  // Mayor mancha conectada (4 vecinos).
  const label = new Int32Array(w * h);
  let best: CardBox & { n: number } = { x: 0, y: 0, w: 0, h: 0, n: 0 };
  let next = 1;
  const stack: number[] = [];
  for (let start = 0; start < w * h; start++) {
    if (!mask[start] || label[start]) continue;
    let n = 0;
    let x0 = w;
    let y0 = h;
    let x1 = 0;
    let y1 = 0;
    label[start] = next;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w;
      const y = (p - x) / w;
      n++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of nb) {
        if (q >= 0 && mask[q] && !label[q]) {
          label[q] = next;
          stack.push(q);
        }
      }
    }
    if (n > best.n) best = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, n };
    next++;
  }

  if (!best.n) return null;
  const ratio = best.h / best.w;
  const fill = best.n / (best.w * best.h);
  // Tiene que parecer una carta: proporción, tamaño y relleno razonables.
  if (ratio < CARD_RATIO * 0.85 || ratio > CARD_RATIO * 1.15) return null;
  if (best.w < w * 0.2 || best.h < h * 0.2) return null;
  if (fill < 0.6) return null;
  // Si la carta ya ocupa casi toda la foto, no hace falta recortar.
  if (best.w > w * 0.97 && best.h > h * 0.97) return null;
  return { x: best.x / scale, y: best.y / scale, w: best.w / scale, h: best.h / scale };
}

/** Recorta la carta localizada (o null si no se encuentra con seguridad). */
export function cropCard(src: HTMLCanvasElement): HTMLCanvasElement | null {
  const box = locateCard(src);
  if (!box) return null;
  const out = document.createElement('canvas');
  const k = Math.min(1, 2000 / box.h);
  out.width = Math.round(box.w * k);
  out.height = Math.round(box.h * k);
  out.getContext('2d')!.drawImage(src, box.x, box.y, box.w, box.h, 0, 0, out.width, out.height);
  return out;
}
