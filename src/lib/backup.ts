import { Platform } from 'react-native';
import type { PriceHistory } from './history';
import { DEFAULT_DATA, type UserData } from './storage';
import {
  GRADING_COMPANIES,
  SEALED_CATALOG_CODES,
  SEALED_KINDS,
  SUBMISSION_STATUSES,
  type BarcodeLink,
  type Opening,
  type OpeningPull,
  type SealedItem,
  type SealedRef,
  type Submission,
  type SubmissionCard,
} from './types';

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
  // El código de la copia en la nube no va en el archivo (quien lo tuviera podría leer tu copia).
  const file: BackupFile = {
    app: 'artdeck',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { ...data, settings: { ...data.settings, cloudCode: undefined, cloudLast: undefined } },
    history,
  };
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
        resolve(parseBackup(JSON.parse(await file.text())));
      } catch (e) {
        reject(e instanceof Error ? e : new Error('Archivo no válido'));
      }
    };
    input.click();
  });
}

/** Valida una copia (archivo o nube) y devuelve solo lo que tiene la forma esperada. */
export function parseBackup(raw: unknown): { data: UserData; history?: PriceHistory } {
  const parsed = (raw ?? {}) as Partial<BackupFile>;
  if (parsed.app !== 'artdeck' || !parsed.data) throw new Error('No es una copia de ArtDeck');
  const d = parsed.data;
  return {
    data: {
      collection: cleanList(d.collection),
      wishlist: cleanList(d.wishlist),
      transactions: cleanList(d.transactions),
      sealed: cleanSealed(d.sealed),
      openings: cleanOpenings(d.openings),
      submissions: cleanSubmissions(d.submissions),
      barcodes: cleanBarcodes(d.barcodes),
      settings: cleanSettings(d.settings),
    },
    history: cleanHistory(parsed.history),
  };
}

/** Contenido de una copia (para la nube), sin el código de la nube. */
export function backupPayload(data: UserData, history?: PriceHistory): BackupFile {
  return {
    app: 'artdeck',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { ...data, settings: { ...data.settings, cloudCode: undefined, cloudLast: undefined } },
    history,
  };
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
    if ('binder' in r) item.binder = str(r.binder, 60);
    if ('forTrade' in r) item.forTrade = r.forTrade === true;
    if ('graded' in r) item.graded = cleanGraded(r.graded);
    if ('pregrade' in r) item.pregrade = cleanPregrade(r.pregrade);
    out.push(item as T);
  }
  return out;
}

function cleanGraded(g: unknown) {
  if (!g || typeof g !== 'object') return undefined;
  const r = g as Record<string, unknown>;
  const company = str(r.company, 10);
  const grade = str(r.grade, 6);
  if (!company || !(GRADING_COMPANIES as readonly string[]).includes(company) || !grade || !/^\d{1,2}(\.5)?$/.test(grade)) return undefined;
  const cert = str(r.cert, 20);
  return {
    company,
    grade,
    cert: cert && /^[A-Za-z0-9-]+$/.test(cert) ? cert : undefined,
    value: num(r.value),
    valueDate: str(r.valueDate, 30),
    cost: num(r.cost),
  };
}

function cleanPregrade(p: unknown) {
  if (!p || typeof p !== 'object') return undefined;
  const r = p as Record<string, unknown>;
  const grades: Record<string, string> = {};
  if (r.grades && typeof r.grades === 'object') {
    for (const [k, v] of Object.entries(r.grades as Record<string, unknown>).slice(0, 10)) {
      const t = str(v, 30);
      if (/^[A-Z]{2,4}$/.test(k) && t) grades[k] = t;
    }
  }
  const date = str(r.date, 30);
  const front = str(r.front, 10);
  if (!date || !front) return undefined;
  return { date, front, back: str(r.back, 10), grades };
}

function cleanSealedRef(raw: unknown): SealedRef | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const cat = SEALED_CATALOG_CODES.find((c) => c === r.cat);
  const int = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v > 0 && v < max ? v : undefined);
  const group = int(r.group, 1e7);
  const product = int(r.product, 1e9);
  if (!cat || !group || !product) return undefined;
  const image =
    typeof r.image === 'string' && /^https:\/\/tcgplayer-cdn\.tcgplayer\.com\/product\/\d+_\d+w\.jpg$/.test(r.image) ? r.image : undefined;
  return { cat, group, product, set: str(r.set, 100), image };
}

function cleanSealed(list: unknown): SealedItem[] {
  if (!Array.isArray(list)) return [];
  const kinds = SEALED_KINDS.map((k) => k.code as string);
  const out: SealedItem[] = [];
  for (const raw of list.slice(0, MAX_ITEMS)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const id = str(r.id, 60);
    const name = str(r.name, 200);
    if (!id || !name) continue;
    out.push({
      id,
      name,
      game: r.game === 'onepiece' ? 'onepiece' : 'pokemon',
      lang: str(r.lang, 10) && /^[a-z-]{2,6}$/.test(String(r.lang)) ? String(r.lang) : 'es',
      kind: (kinds.includes(String(r.kind)) ? r.kind : 'otro') as SealedItem['kind'],
      quantity: Math.max(1, Math.round(num(r.quantity) ?? 1)),
      purchasePrice: num(r.purchasePrice),
      marketPrice: num(r.marketPrice),
      priceDate: str(r.priceDate, 30),
      priceSource:
        r.priceSource === 'tcgplayer' || r.priceSource === 'cardmarket' || r.priceSource === 'manual' ? r.priceSource : undefined,
      usd: num(r.usd),
      tcg: cleanSealedRef(r.tcg),
      wanted: r.wanted === true ? true : undefined,
      target: num(r.target),
      notes: str(r.notes, 1000),
      addedAt: str(r.addedAt, 30) ?? new Date().toISOString(),
    });
  }
  return out;
}

const httpsImage = (v: unknown) => {
  const s = str(v, 500);
  return s && /^https:\/\/[^\s"'<>]+$/.test(s) ? s : undefined;
};
const isoDate = (v: unknown) => {
  const s = str(v, 30);
  return s && /^\d{4}-\d{2}-\d{2}/.test(s) && !Number.isNaN(Date.parse(s)) ? s : undefined;
};
const safeId = (v: unknown, max = 80) => {
  const s = str(v, max);
  return s && /^[A-Za-z0-9:._-]+$/.test(s) ? s : undefined;
};

function cleanOpenings(list: unknown): Opening[] {
  if (!Array.isArray(list)) return [];
  const out: Opening[] = [];
  for (const raw of list.slice(0, 5000)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const id = safeId(r.id, 60);
    const date = isoDate(r.date);
    const productName = str(r.productName, 200);
    if (!id || !date || !productName) continue;
    const pulls: OpeningPull[] = (Array.isArray(r.pulls) ? r.pulls : [])
      .slice(0, 500)
      .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object' && typeof (p as Record<string, unknown>).name === 'string')
      .map((p) => ({
        name: String(p.name).slice(0, 200),
        cardId: safeId(p.cardId),
        lang: typeof p.lang === 'string' && /^[a-z-]{2,6}$/.test(p.lang) ? p.lang : undefined,
        setName: str(p.setName, 100),
        localId: str(p.localId, 40),
        image: httpsImage(p.image),
        value: num(p.value),
        collectionId: safeId(p.collectionId, 60),
      }));
    out.push({
      id,
      date,
      productName,
      game: r.game === 'onepiece' ? 'onepiece' : 'pokemon',
      lang: typeof r.lang === 'string' && /^[a-z-]{2,6}$/.test(r.lang) ? r.lang : undefined,
      packs: num(r.packs),
      cost: num(r.cost),
      sealedId: safeId(r.sealedId, 60),
      pulls,
      bulkValue: num(r.bulkValue),
      notes: str(r.notes, 1000),
    });
  }
  return out;
}

function cleanSubmissions(list: unknown): Submission[] {
  if (!Array.isArray(list)) return [];
  const statuses = SUBMISSION_STATUSES.map((x) => x.code as string);
  const out: Submission[] = [];
  for (const raw of list.slice(0, 2000)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const id = safeId(r.id, 60);
    const company = str(r.company, 30);
    const sentDate = isoDate(r.sentDate);
    if (!id || !company || !sentDate) continue;
    const cards: SubmissionCard[] = (Array.isArray(r.cards) ? r.cards : [])
      .slice(0, 300)
      .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object' && typeof (c as Record<string, unknown>).name === 'string')
      .map((c) => ({
        collectionId: safeId(c.collectionId, 60),
        name: String(c.name).slice(0, 200),
        image: httpsImage(c.image),
        declared: num(c.declared),
        grade: str(c.grade, 10),
        cert: str(c.cert, 40),
      }));
    out.push({
      id,
      company,
      service: str(r.service, 60),
      sentDate,
      expectedDays: num(r.expectedDays),
      cost: num(r.cost),
      status: (statuses.includes(String(r.status)) ? r.status : 'preparando') as Submission['status'],
      tracking: str(r.tracking, 80),
      cards,
      returnedDate: isoDate(r.returnedDate),
      notes: str(r.notes, 1000),
    });
  }
  return out;
}

function cleanBarcodes(raw: unknown): Record<string, BarcodeLink> {
  const out: Record<string, BarcodeLink> = {};
  if (!raw || typeof raw !== 'object') return out;
  const kinds = SEALED_KINDS.map((k) => k.code as string);
  for (const [code, v] of Object.entries(raw as Record<string, unknown>).slice(0, 5000)) {
    if (!/^\d{8,14}$/.test(code) || !v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>;
    const name = str(r.name, 200);
    if (!name) continue;
    out[code] = {
      name,
      ref: cleanSealedRef(r.ref),
      kind: kinds.includes(String(r.kind)) ? (r.kind as BarcodeLink['kind']) : undefined,
      game: r.game === 'onepiece' ? 'onepiece' : r.game === 'pokemon' ? 'pokemon' : undefined,
      lang: typeof r.lang === 'string' && /^[a-z-]{2,6}$/.test(r.lang) ? r.lang : undefined,
    };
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
    menuSide: r.menuSide === 'left' ? 'left' : undefined,
    aiProvider: r.aiProvider === 'claude' ? 'claude' : r.aiProvider === 'cloudflare' ? 'cloudflare' : undefined,
    gradingFees: cleanFees(r.gradingFees),
    gradingShipping: num(r.gradingShipping),
    sellFeePct: num(r.sellFeePct),
    sellFixed: num(r.sellFixed),
    cloudCode: typeof r.cloudCode === 'string' && /^[A-Z2-9-]{20,40}$/.test(r.cloudCode) ? r.cloudCode : undefined,
    cloudLast: str(r.cloudLast, 30),
    releaseAlerts: Array.isArray(r.releaseAlerts)
      ? r.releaseAlerts
          .filter(
            (x): x is { name: string; date: string } =>
              !!x && typeof x.name === 'string' && typeof x.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date),
          )
          .slice(0, 30)
          .map((x) => ({ name: x.name.slice(0, 100), date: x.date }))
      : undefined,
    goals: Array.isArray(r.goals)
      ? r.goals
          .filter(
            (g): g is { lang: string; setId: string; setName: string; budget: number } =>
              !!g &&
              typeof g.lang === 'string' &&
              typeof g.setId === 'string' &&
              /^[A-Za-z0-9._:-]{1,40}$/.test(g.setId) &&
              num(g.budget) !== undefined,
          )
          .slice(0, 20)
          .map((g) => ({ lang: g.lang.slice(0, 10), setId: g.setId, setName: String(g.setName ?? '').slice(0, 100), budget: g.budget }))
      : undefined,
    home:
      r.home && typeof r.home === 'object'
        ? {
            order: (Array.isArray((r.home as Record<string, unknown>).order) ? ((r.home as Record<string, unknown>).order as unknown[]) : [])
              .filter((x): x is string => typeof x === 'string' && /^[a-z]{2,20}$/.test(x))
              .slice(0, 30),
            hidden: (Array.isArray((r.home as Record<string, unknown>).hidden) ? ((r.home as Record<string, unknown>).hidden as unknown[]) : [])
              .filter((x): x is string => typeof x === 'string' && /^[a-z]{2,20}$/.test(x))
              .slice(0, 30),
            shortcuts: Array.isArray((r.home as Record<string, unknown>).shortcuts)
              ? ((r.home as Record<string, unknown>).shortcuts as unknown[])
                  .filter((x): x is string => typeof x === 'string' && /^[a-z]{2,20}$/.test(x))
                  .slice(0, 12)
              : undefined,
          }
        : undefined,
    showcase:
      r.showcase &&
      typeof r.showcase === 'object' &&
      /^[a-f0-9]{24}$/.test(String((r.showcase as Record<string, unknown>).id)) &&
      /^[a-f0-9]{48}$/.test(String((r.showcase as Record<string, unknown>).token))
        ? {
            id: String((r.showcase as Record<string, unknown>).id),
            token: String((r.showcase as Record<string, unknown>).token),
            published: str((r.showcase as Record<string, unknown>).published, 30) ?? '',
          }
        : undefined,
  };
}

function cleanFees(f: unknown): Record<string, number> | undefined {
  if (!f || typeof f !== 'object') return undefined;
  const out: Record<string, number> = {};
  for (const c of GRADING_COMPANIES) {
    const v = (f as Record<string, unknown>)[c];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 100000) out[c] = v;
  }
  return Object.keys(out).length ? out : undefined;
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
