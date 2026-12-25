// Control de calidad de una foto de carta, en el propio móvil: nitidez,
// luz y reflejos. No es perfecto, pero avisa antes de pregradear con una foto
// que no sirve.

export interface PhotoQuality {
  /** Nitidez relativa (varianza del laplaciano en la carta). */
  sharpness: number;
  /** Brillo medio, 0–255. */
  brightness: number;
  /** % de la carta quemada por un reflejo (blanco puro en manchas). */
  glare: number;
  blurry: boolean;
  dark: boolean;
  bright: boolean;
  glary: boolean;
  ok: boolean;
  /** Avisos para el usuario, vacío si la foto está bien. */
  issues: string[];
}

/**
 * area: zona de la foto a mirar (fracciones), por defecto el centro de la carta.
 * closeUp: primer plano (esquina o luz rasante): se exige más nitidez y se
 * toleran zonas oscuras (fondo).
 */
export function checkPhoto(
  src: HTMLCanvasElement,
  opts: { area?: { x: number; y: number; w: number; h: number }; closeUp?: boolean } = {},
) {
  const a = opts.area ?? { x: 0.08, y: 0.06, w: 0.84, h: 0.88 };
  const W = 480;
  const sw = src.width * a.w;
  const sh = src.height * a.h;
  const k = W / sw;
  const w = W;
  const h = Math.max(8, Math.round(sh * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(src, src.width * a.x, src.height * a.y, sw, sh, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);
  let sum = 0;
  let burnt = 0;
  for (let i = 0, j = 0; j < w * h; i += 4, j++) {
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    const y = r * 0.299 + g * 0.587 + b * 0.114;
    gray[j] = y;
    sum += y;
    // Reflejo: casi blanco en los tres canales (el blanco de una carta impresa
    // rara vez pasa de 245 en todos).
    if (r > 248 && g > 248 && b > 248) burnt++;
  }
  const brightness = sum / (w * h);

  // Nitidez: varianza del laplaciano por casillas; nos quedamos con las más
  // nítidas (una zona lisa de la carta no significa que la foto esté movida).
  const G = 6;
  const tiles: number[] = [];
  for (let ty = 0; ty < G; ty++) {
    for (let tx = 0; tx < G; tx++) {
      const x0 = Math.max(1, Math.floor((tx * w) / G));
      const x1 = Math.min(w - 1, Math.floor(((tx + 1) * w) / G));
      const y0 = Math.max(1, Math.floor((ty * h) / G));
      const y1 = Math.min(h - 1, Math.floor(((ty + 1) * h) / G));
      let ls = 0;
      let lq = 0;
      let n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * w + x;
          const l = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
          ls += l;
          lq += l * l;
          n++;
        }
      }
      if (n) tiles.push(lq / n - (ls / n) ** 2);
    }
  }
  tiles.sort((p, q) => q - p);
  const sharpness = tiles[Math.floor(tiles.length * 0.15)] ?? 0;

  // Reflejo en manchas: cuenta celdas de una rejilla con mucho blanco quemado.
  const glare = (burnt / (w * h)) * 100;

  const blurry = sharpness < (opts.closeUp ? 50 : 40);
  const dark = brightness < (opts.closeUp ? 45 : 60);
  const bright = brightness > 225;
  const glary = glare > (opts.closeUp ? 3 : 1.5);
  const issues: string[] = [];
  if (blurry) issues.push('Sale movida o desenfocada: apoya los codos y toca la pantalla para enfocar.');
  if (dark) issues.push('Está oscura: busca más luz (mejor luz de día, sin flash directo).');
  if (bright) issues.push('Está quemada de luz: aparta la lámpara o baja la exposición.');
  if (glary) issues.push('Hay un reflejo fuerte: inclina un poco el móvil o cambia la luz de sitio.');
  return { sharpness, brightness, glare, blurry, dark, bright, glary, ok: issues.length === 0, issues } satisfies PhotoQuality;
}

/**
 * Versión «realzada» de una foto con luz rasante: aumenta el contraste local
 * para que se vean mejor rayas, marcas y abolladuras.
 */
export function enhanceForDefects(src: HTMLCanvasElement, maxSide = 1400): string {
  const k = Math.min(1, maxSide / Math.max(src.width, src.height));
  const w = Math.round(src.width * k);
  const h = Math.round(src.height * k);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  const gray = new Float32Array(w * h);
  for (let i = 0, j = 0; j < w * h; i += 4, j++) gray[j] = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
  // Desenfoque de caja (integral) para quitar la iluminación de fondo.
  const r = Math.max(4, Math.round(Math.min(w, h) / 60));
  const integ = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x];
      integ[(y + 1) * (w + 1) + x + 1] = integ[y * (w + 1) + x + 1] + row;
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const s = integ[y1 * (w + 1) + x1] - integ[y0 * (w + 1) + x1] - integ[y1 * (w + 1) + x0] + integ[y0 * (w + 1) + x0];
      const local = s / ((x1 - x0) * (y1 - y0));
      const v = Math.max(0, Math.min(255, 128 + (gray[y * w + x] - local) * 5));
      const i = (y * w + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = v;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}
