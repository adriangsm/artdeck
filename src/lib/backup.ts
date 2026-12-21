import { Platform } from 'react-native';
import type { PriceHistory } from './history';
import { DEFAULT_DATA, type UserData } from './storage';

// Copia de seguridad en un archivo JSON. Importante en la versión web:
// los datos viven en el navegador del móvil y conviene guardarlos aparte.

interface BackupFile {
  app: 'artdeck';
  version: 1;
  exportedAt: string;
  data: UserData;
  history?: PriceHistory;
}

export const backupSupported = Platform.OS === 'web';

export async function exportBackup(data: UserData, history?: PriceHistory): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file: BackupFile = { app: 'artdeck', version: 1, exportedAt: new Date().toISOString(), data, history };
  const name = `artdeck-copia-${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const nav = globalThis.navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const f = new File([blob], name, { type: 'application/json' });
  // En iPhone, el menú Compartir permite guardarla en Archivos o iCloud.
  if (nav?.canShare?.({ files: [f] })) {
    try {
      await nav.share({ files: [f], title: 'Copia de ArtDeck' });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}

/** Abre el selector de archivos y devuelve los datos de la copia, o null si se cancela. */
export function pickBackup(): Promise<{ data: UserData; history?: PriceHistory } | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      try {
        const parsed = JSON.parse(await file.text()) as Partial<BackupFile>;
        if (parsed.app !== 'artdeck' || !parsed.data) throw new Error('El archivo no es una copia de ArtDeck');
        const d = parsed.data;
        resolve({
          data: {
            collection: cleanList(d.collection),
            wishlist: cleanList(d.wishlist),
            transactions: cleanList(d.transactions),
            settings: cleanSettings(d.settings),
          },
          history: cleanHistory(parsed.history),
        });
      } catch (e) {
        reject(e instanceof Error ? e : new Error('Archivo no válido'));
      }
    };
    input.click();
  });
}

// --- Validación de copias ------------------------------------------------------
// Una copia es un archivo que podría venir modificado: solo se aceptan entradas
// con la forma esperada y valores razonables.

const MAX_ITEMS = 50000;
const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e7 ? v : undefined);

function cleanList<T>(list: unknown): T[] {
  if (!Array.isArray(list)) return [];
  const out: T[] = [];
  for (const raw of list.slice(0, MAX_ITEMS)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const cardId = str(r.cardId, 80);
    const lang = str(r.lang, 10);
    const id = str(r.id, 60);
    if (!cardId || !lang || !id || !/^[A-Za-z0-9:._-]+$/.test(cardId) || !/^[a-z-]{2,6}$/.test(lang)) continue;
    const image = str(r.image, 500);
    const item: Record<string, unknown> = {
      ...r,
      id,
      cardId,
      lang,
      game: r.game === 'onepiece' ? 'onepiece' : 'pokemon',
      name: str(r.name) ?? '',
      setName: str(r.setName) ?? '',
      localId: str(r.localId, 40) ?? '',
      image: image && /^https:\/\//.test(image) ? image : undefined,
    };
    for (const k of ['quantity', 'purchasePrice', 'maxPrice', 'unitPrice', 'fees']) {
      if (k in r) item[k] = num(r[k]);
    }
    if ('quantity' in r) item.quantity = Math.max(1, Math.round(num(r.quantity) ?? 1));
    if ('notes' in r) item.notes = str(r.notes, 1000);
    if ('counterparty' in r) item.counterparty = str(r.counterparty, 120);
    out.push(item as T);
  }
  return out;
}

function cleanSettings(s: unknown): UserData['settings'] {
  const r = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
  return {
    ...DEFAULT_DATA.settings,
    catalogLang: str(r.catalogLang, 10) ?? DEFAULT_DATA.settings.catalogLang,
    priceServer: str(r.priceServer, 200),
    alertThreshold: num(r.alertThreshold),
    game: r.game === 'onepiece' ? 'onepiece' : 'pokemon',
  };
}

function cleanHistory(h: unknown): PriceHistory | undefined {
  if (!h || typeof h !== 'object') return undefined;
  const out: PriceHistory = {};
  for (const [k, list] of Object.entries(h as Record<string, unknown>).slice(0, MAX_ITEMS)) {
    if (!Array.isArray(list) || k.length > 120) continue;
    out[k] = list
      .filter(
        (p): p is { d: string; p: number } => !!p && typeof p.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.d) && num(p.p) !== undefined,
      )
      .slice(-730)
      .map((p) => ({ d: p.d, p: p.p }));
  }
  return out;
}
