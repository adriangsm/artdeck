// Utilidades de imagen para la versión web (PWA): elegir/hacer una foto y
// trabajar con ella en un <canvas>. Las fotos nunca salen del dispositivo.

import { Platform } from 'react-native';

export const cameraSupported = Platform.OS === 'web' && typeof document !== 'undefined';

const MAX_BYTES = 25 * 1024 * 1024;

/** Abre la cámara (camera=true) o la galería y devuelve la foto elegida. */
export function pickImage(camera: boolean): Promise<File | null> {
  return new Promise((resolve) => {
    if (!cameraSupported) return resolve(null);
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (camera) input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    let done = false;
    const finish = (f: File | null) => {
      if (done) return;
      done = true;
      input.remove();
      resolve(f);
    };
    input.addEventListener('change', () => {
      const f = input.files?.[0] ?? null;
      finish(f && f.type.startsWith('image/') && f.size <= MAX_BYTES ? f : null);
    });
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

/** Carga la foto y la reduce a un tamaño manejable (lado mayor ≤ maxSide). */
export async function loadPhoto(file: File, maxSide = 2000): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new window.Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('No se pudo leer la foto. Prueba con otra.'));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Tu navegador no permite procesar imágenes.');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Recorta una zona (en fracciones 0–1 de la imagen), la escala y la pasa a
 *  escala de grises con contraste estirado: así el OCR lee mejor la letra pequeña. */
export function cropForOcr(src: HTMLCanvasElement, r: Rect, targetHeight: number, invert = false): HTMLCanvasElement {
  const sx = Math.round(r.x * src.width);
  const sy = Math.round(r.y * src.height);
  const sw = Math.max(1, Math.round(r.w * src.width));
  const sh = Math.max(1, Math.round(r.h * src.height));
  const scale = Math.min(4, Math.max(1, targetHeight / sh));
  const c = document.createElement('canvas');
  c.width = Math.round(sw * scale);
  c.height = Math.round(sh * scale);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  let min = 255;
  let max = 0;
  const gray = new Uint8Array(px.length / 4);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const g = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
    gray[j] = g;
    if (g < min) min = g;
    if (g > max) max = g;
  }
  const range = Math.max(1, max - min);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    let v = ((gray[j] - min) * 255) / range;
    if (invert) v = 255 - v;
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

/** Miniatura JPEG para mostrar la foto en pantalla (data: URL). */
export function previewUrl(src: HTMLCanvasElement, maxSide = 900): string {
  const scale = Math.min(1, maxSide / Math.max(src.width, src.height));
  const c = document.createElement('canvas');
  c.width = Math.round(src.width * scale);
  c.height = Math.round(src.height * scale);
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
