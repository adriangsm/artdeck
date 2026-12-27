// Códigos de barras del producto sellado (EAN-13, UPC-A, EAN-8): leer con la cámara y reconocer el producto.
//
// Para leer: el lector del navegador (BarcodeDetector) si lo tiene; si no (Safari en iPhone), ZXing,
// una librería libre que va dentro de la app (no envía la imagen a ningún sitio).
// Para reconocer: primero los códigos que la app ya ha aprendido contigo; después la lista de códigos de
// TCGplayer que tu servidor recibe cada semana (paso G de la guía).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getServerUrl } from './server';
import type { BarcodeLink, SealedCatalog } from './types';

/** Deja solo los dígitos y lo pasa a 13 cifras si es un UPC de 12. Devuelve null si el código no es válido. */
export function normalizeBarcode(raw: string): string | null {
  const d = raw.replace(/\D/g, '');
  const code = d.length === 12 ? `0${d}` : d;
  if (code.length !== 13 && code.length !== 8) return null;
  // Dígito de control (EAN-13 y EAN-8).
  const digits = code.split('').map(Number);
  const check = digits.pop()!;
  const sum = digits
    .reverse()
    .reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check ? code : null;
}

// --- Lista de códigos de TCGplayer (desde tu servidor) -------------------------------

type CodeEntry = [SealedCatalog, number, number, string, string]; // catálogo, expansión, producto, nombre, expansión (nombre)
const CODES_KEY = 'artdeck:barcodes:index:v1';
const CODES_TTL = 3 * 24 * 3600 * 1000;
let codes: Promise<Record<string, CodeEntry> | null> | null = null;

async function loadCodes(): Promise<Record<string, CodeEntry> | null> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(CODES_KEY)) ?? 'null') as { at: number; c: Record<string, CodeEntry> } | null;
    if (saved && Date.now() - saved.at < CODES_TTL) return saved.c;
    const server = getServerUrl();
    if (!server) return saved?.c ?? null;
    try {
      const res = await fetch(`${server}/sellado/cm?juego=codigos`);
      if (!res.ok) return saved?.c ?? null;
      const data = (await res.json()) as { c?: Record<string, CodeEntry> };
      const c = data.c ?? {};
      AsyncStorage.setItem(CODES_KEY, JSON.stringify({ at: Date.now(), c })).catch(() => undefined);
      return c;
    } catch {
      return saved?.c ?? null;
    }
  } catch {
    return null;
  }
}

export interface BarcodeMatch {
  code: string;
  link: BarcodeLink;
  /** De dónde sale: lo aprendiste tú o la lista de TCGplayer. */
  from: 'aprendido' | 'tcgplayer';
}

/** Qué producto es un código: primero lo aprendido, luego la lista de TCGplayer. */
export async function lookupBarcode(code: string, learned: Record<string, BarcodeLink> | undefined): Promise<BarcodeMatch | null> {
  const mine = learned?.[code];
  if (mine) return { code, link: mine, from: 'aprendido' };
  codes ??= loadCodes();
  const list = await codes;
  if (!list) codes = null; // sin lista: lo intentará otra vez la próxima
  const e = list?.[code];
  if (!e) return null;
  const [cat, group, product, name, set] = e;
  return {
    code,
    from: 'tcgplayer',
    link: {
      name,
      ref: { cat, group, product, set },
      game: cat === 'onepiece' ? 'onepiece' : 'pokemon',
      lang: cat === 'pokemon-jp' ? 'ja' : 'en',
    },
  };
}

// --- Lectura con la cámara ---------------------------------------------------------

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Devuelve una función que busca un código en un fotograma (lienzo). Usa el lector del navegador si
 * existe y entiende EAN; si no, ZXing (se carga solo la primera vez que se usa).
 */
export async function makeBarcodeReader(): Promise<(canvas: HTMLCanvasElement) => Promise<string | null>> {
  const BD = (globalThis as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> } })
    .BarcodeDetector;
  if (BD) {
    try {
      const formats = (await BD.getSupportedFormats?.()) ?? [];
      if (formats.includes('ean_13')) {
        const det = new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter((f) => formats.includes(f)) });
        return async (canvas) => {
          const found = await det.detect(canvas);
          return found[0]?.rawValue ?? null;
        };
      }
    } catch {
      /* seguimos con ZXing */
    }
  }
  const zx = await import('@zxing/library');
  const hints = new Map();
  hints.set(zx.DecodeHintType.POSSIBLE_FORMATS, [zx.BarcodeFormat.EAN_13, zx.BarcodeFormat.EAN_8, zx.BarcodeFormat.UPC_A, zx.BarcodeFormat.UPC_E]);
  hints.set(zx.DecodeHintType.TRY_HARDER, true);
  const reader = new zx.MultiFormatReader();
  reader.setHints(hints);
  return async (canvas) => {
    try {
      const source = new zx.HTMLCanvasElementLuminanceSource(canvas);
      const bitmap = new zx.BinaryBitmap(new zx.HybridBinarizer(source));
      return reader.decodeWithState(bitmap).getText();
    } catch {
      return null; // en este fotograma no se ve ningún código
    } finally {
      reader.reset();
    }
  };
}
