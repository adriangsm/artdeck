// Lectura de texto (OCR) con Tesseract.js, alojado dentro de la propia app
// (carpeta /ocr): no se usa ningún servicio externo y las fotos no salen del
// móvil. La primera vez descarga ~7 MB, que el navegador guarda en caché.

import { cropForOcr, type Rect } from './imageInput';

interface TesseractWorker {
  setParameters(p: Record<string, string>): Promise<unknown>;
  recognize(img: HTMLCanvasElement): Promise<{ data: { text: string; confidence: number } }>;
  terminate(): Promise<unknown>;
}
interface TesseractGlobal {
  createWorker(lang: string, oem: number, options: Record<string, unknown>): Promise<TesseractWorker>;
}

/** Carpeta /ocr junto a la app (respeta la ruta /artdeck/ de GitHub Pages). */
function ocrBase(): string {
  const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href;
  if (manifest) return new URL('ocr/', manifest).href;
  return new URL('/ocr/', location.origin).href;
}

let scriptPromise: Promise<TesseractGlobal> | null = null;
function loadScript(): Promise<TesseractGlobal> {
  const g = window as unknown as { Tesseract?: TesseractGlobal };
  if (g.Tesseract) return Promise.resolve(g.Tesseract);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = ocrBase() + 'tesseract.min.js';
      s.async = true;
      s.onload = () => (g.Tesseract ? resolve(g.Tesseract) : reject(new Error('No se pudo iniciar el lector de texto')));
      s.onerror = () => {
        scriptPromise = null;
        s.remove();
        reject(new Error('No se pudo descargar el lector de texto. Comprueba tu conexión.'));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

let workerPromise: Promise<TesseractWorker> | null = null;

/** Prepara el lector (se puede llamar antes para adelantar la descarga). */
export function warmUpOcr(onProgress?: (p: number) => void): Promise<TesseractWorker> {
  if (!workerPromise) {
    workerPromise = loadScript()
      .then((T) => {
        const base = ocrBase();
        return T.createWorker('eng', 1, {
          workerPath: base + 'worker.min.js',
          corePath: base,
          langPath: base.replace(/\/$/, ''),
          gzip: true,
          workerBlobURL: false,
          logger: (m: { status?: string; progress?: number }) => {
            if (onProgress && typeof m.progress === 'number' && m.status?.includes('load')) onProgress(m.progress);
          },
        });
      })
      .catch((e: unknown) => {
        workerPromise = null;
        throw e instanceof Error ? e : new Error('No se pudo iniciar el lector de texto');
      });
  }
  return workerPromise;
}

let queue: Promise<unknown> = Promise.resolve();

/** Lee el texto de una zona de la imagen. Las lecturas se hacen de una en una. */
export function readRegion(
  src: HTMLCanvasElement,
  rect: Rect,
  opts: { targetHeight: number; whitelist?: string; psm?: '6' | '7' | '11'; invert?: boolean },
): Promise<{ text: string; confidence: number }> {
  const job = queue.then(async () => {
    const worker = await warmUpOcr();
    await worker.setParameters({
      tessedit_char_whitelist: opts.whitelist ?? '',
      tessedit_pageseg_mode: opts.psm ?? '6',
    });
    const canvas = cropForOcr(src, rect, opts.targetHeight, opts.invert);
    const { data } = await worker.recognize(canvas);
    return { text: data.text ?? '', confidence: data.confidence ?? 0 };
  });
  queue = job.catch(() => undefined);
  return job;
}
