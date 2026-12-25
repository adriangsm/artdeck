// Historial de pregradeos: la carta, las fotos, la nota estimada, el valor
// esperado y, cuando lo sepas, la nota real (para calibrar). Las fotos pesan
// demasiado para el almacenamiento normal, así que van en IndexedDB, que en el
// iPhone guarda bastantes megas por app instalada.

import type { AiGrade } from './ai';

export interface PregradeRecord {
  id: string;
  date: string;
  updated: string;
  cardId?: string;
  lang?: string;
  name: string;
  /** Imagen oficial de la carta, si se conoce. */
  image?: string;
  itemId?: string;
  /** Miniatura de tu foto del anverso (data URL pequeño). */
  thumb?: string;
  centering: { front: string; back?: string };
  condition: { corners: number; edges: number; surface: number };
  /** Nota estimada por empresa: número (11 = 10 especial) y texto. */
  grades: Record<string, { grade: number; text: string }>;
  /** Valor en € a la nota estimada, por empresa (ventas reales). */
  values?: Record<string, number>;
  raw?: number;
  best?: { company: string; net: number };
  verdict?: 'si' | 'justo' | 'no' | 'sinDatos';
  ai?: Pick<AiGrade, 'esquinas' | 'bordes' | 'superficie' | 'confianza' | 'peorDefecto' | 'proveedor'>;
  /** Nota real cuando la carta vuelve gradeada. */
  real?: { company: string; grade: number; date: string };
  photoCount: number;
}

export interface PregradePhotos {
  id: string;
  /** Fotos en JPEG (data URL), con su nombre: anverso, reverso, esquinas… */
  photos: { label: string; uri: string }[];
}

const DB = 'artdeck';
const VERSION = 1;
const META = 'pregrades';
const PHOTOS = 'pregradePhotos';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('Este navegador no permite guardar fotos'));
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(PHOTOS)) db.createObjectStore(PHOTOS, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('No se pudo abrir el almacenamiento'));
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        let result: T | undefined;
        if (req) req.onsuccess = () => (result = req.result);
        t.oncomplete = () => resolve(result);
        t.onerror = () => reject(t.error ?? new Error('Error del almacenamiento'));
        t.onabort = () => reject(t.error ?? new Error('No hay espacio para guardar'));
      }),
  );
}

type Listener = () => void;
const listeners = new Set<Listener>();
export function onHistoryChange(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
const notify = () => listeners.forEach((l) => l());

export async function listPregrades(): Promise<PregradeRecord[]> {
  const all = (await tx<PregradeRecord[]>(META, 'readonly', (s) => s.getAll())) ?? [];
  return all.sort((a, b) => b.date.localeCompare(a.date));
}

export function getPregrade(id: string): Promise<PregradeRecord | undefined> {
  return tx<PregradeRecord>(META, 'readonly', (s) => s.get(id));
}

export function getPregradePhotos(id: string): Promise<PregradePhotos | undefined> {
  return tx<PregradePhotos>(PHOTOS, 'readonly', (s) => s.get(id));
}

export async function savePregrade(rec: PregradeRecord, photos?: PregradePhotos['photos']): Promise<void> {
  await tx(META, 'readwrite', (s) => s.put({ ...rec, updated: new Date().toISOString() }));
  if (photos) await tx(PHOTOS, 'readwrite', (s) => s.put({ id: rec.id, photos }));
  notify();
}

export async function updatePregrade(id: string, patch: Partial<PregradeRecord>): Promise<void> {
  const rec = await getPregrade(id);
  if (!rec) return;
  await savePregrade({ ...rec, ...patch, id });
}

export async function deletePregrade(id: string): Promise<void> {
  await tx(META, 'readwrite', (s) => s.delete(id));
  await tx(PHOTOS, 'readwrite', (s) => s.delete(id));
  notify();
}

/** Foto reducida a JPEG para guardarla (lado mayor ≤ maxSide). */
export function photoToStore(src: HTMLCanvasElement, maxSide = 1400, quality = 0.82): string {
  const k = Math.min(1, maxSide / Math.max(src.width, src.height));
  const c = document.createElement('canvas');
  c.width = Math.round(src.width * k);
  c.height = Math.round(src.height * k);
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', quality);
}

export interface Calibration {
  company: string;
  count: number;
  /** Cuántas veces la nota real fue la estimada. */
  hits: number;
  /** Diferencia media (real − estimada): negativo = la app se pasa. */
  bias: number;
}

/** Compara las notas reales con las estimadas, por empresa. */
export function calibrate(list: PregradeRecord[]): Calibration[] {
  const by = new Map<string, { n: number; hits: number; diff: number }>();
  for (const r of list) {
    if (!r.real) continue;
    const est = r.grades[r.real.company];
    if (!est) continue;
    const e = Math.min(10, est.grade);
    const acc = by.get(r.real.company) ?? { n: 0, hits: 0, diff: 0 };
    acc.n++;
    acc.diff += r.real.grade - e;
    if (Math.abs(r.real.grade - e) < 0.01) acc.hits++;
    by.set(r.real.company, acc);
  }
  return [...by.entries()].map(([company, a]) => ({ company, count: a.n, hits: a.hits, bias: a.diff / a.n }));
}
