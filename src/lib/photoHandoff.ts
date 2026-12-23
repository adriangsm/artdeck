// Pasa la foto del escáner al pregradeo sin volver a hacerla.
// Solo vive en memoria: nunca se guarda ni sale del móvil.

let last: { canvas: HTMLCanvasElement; cardId: string; at: number } | null = null;

export function keepScanPhoto(canvas: HTMLCanvasElement, cardId: string) {
  last = { canvas, cardId, at: Date.now() };
}

/** Foto del escáner para esta carta, si se hizo hace menos de 15 minutos. */
export function takeScanPhoto(cardId: string): HTMLCanvasElement | null {
  if (!last || last.cardId !== cardId || Date.now() - last.at > 15 * 60 * 1000) return null;
  return last.canvas;
}

export function clearScanPhoto() {
  last = null;
}

/** Recorta la parte central de una captura hecha con margen alrededor del marco. */
export function innerCard(src: HTMLCanvasElement, margin: number, ratio: number): HTMLCanvasElement {
  const ox = margin / (1 + 2 * margin);
  const oy = margin / (ratio + 2 * margin);
  const x = Math.round(src.width * ox);
  const y = Math.round(src.height * oy);
  const w = Math.max(1, src.width - 2 * x);
  const h = Math.max(1, src.height - 2 * y);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(src, x, y, w, h, 0, 0, w, h);
  return c;
}
