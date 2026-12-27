// Reconocer una carta por su ilustración.
//
// La app trae un índice con la huella (ver artHash.ts) de unas 24.000 cartas
// Pokémon con imagen en TCGdex: inglés (vale también para español, francés,
// alemán, italiano y portugués, que comparten ilustración e identificador),
// japonés y chino. Se descarga la primera vez que escaneas (unos 3 MB) y se
// queda en el móvil. Las expansiones que salgan después se añaden solas desde
// el propio móvil (actualizarIndice). Si corriges al escáner, la app recuerda
// esa foto para la próxima vez (aprender).

import {
  distance,
  findQuads,
  nearest,
  PRINT_BYTES,
  printOf,
  warpQuad,
  warpWhole,
  type ArtHit,
  type ArtPrint,
  type Pixels,
  type Quad,
} from './artHash';
import { getSet, listSets } from './tcgdex';

/** Cartas con la misma ilustración (reimpresiones) quedan a menos de esto entre sí. */
const SAME_ART = 0.07;
/** Por debajo de esto, la ilustración coincide. */
const SURE = 0.27;
/** Por debajo de esto, puede ser (se usa como pista, no como respuesta). */
const MAYBE = 0.34;

export interface ArtEntry {
  /** Id de la carta en TCGdex. */
  id: string;
  /** Idioma del catálogo de esa entrada ('en' vale para los idiomas con alfabeto latino). */
  lang: string;
  d: number;
}

export interface ArtMatch {
  /** Mejores coincidencias, de la más parecida a la menos, sin repetir carta. */
  hits: ArtEntry[];
  /** La ilustración coincide claramente con una (o varias reimpresiones de la misma). */
  sure: boolean;
  /** Las cartas con esa misma ilustración (si sure). */
  group: ArtEntry[];
  /** Huella de la foto, para aprender si la corriges. */
  print: string;
  /** Esquinas de la carta en la foto (para recortarla bien). */
  quad?: Quad;
}

interface LoadedIndex {
  data: Uint8Array;
  ids: string[];
  date: string;
  known: Set<string>;
}

export type ArtGame = 'pokemon' | 'onepiece';
const loading: Partial<Record<ArtGame, Promise<LoadedIndex>>> = {};

function baseUrl(): string {
  const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href;
  if (manifest) return new URL('art/', manifest).href;
  return new URL('/art/', location.origin).href;
}

/** Descarga (o lee de la caché) el índice de ilustraciones (Pokémon o One Piece). */
export function loadArtIndex(game: ArtGame = 'pokemon'): Promise<LoadedIndex> {
  if (!loading[game]) {
    const prefix = game === 'onepiece' ? 'op-' : '';
    const p = (async () => {
      const base = baseUrl();
      const [meta, bin] = await Promise.all([
        fetch(base + prefix + 'ids-v1.json').then((r) => {
          if (!r.ok) throw new Error('índice no disponible');
          return r.json() as Promise<{ date: string; ids: string[] }>;
        }),
        fetch(base + prefix + 'index-v1.bin').then((r) => {
          if (!r.ok) throw new Error('índice no disponible');
          return r.arrayBuffer();
        }),
      ]);
      const data = new Uint8Array(bin);
      if (data.length !== meta.ids.length * PRINT_BYTES) throw new Error('índice dañado');
      return { data, ids: meta.ids, date: meta.date, known: new Set(meta.ids) };
    })();
    loading[game] = p;
    p.catch(() => {
      delete loading[game];
    });
  }
  return loading[game]!;
}

// ---------------------------------------------------------------------------
// Entradas añadidas en el móvil: expansiones nuevas y correcciones.

const EXTRA_KEY = 'artdeck:artextra:v1';
const LEARN_KEY = 'artdeck:artlearn:v1';
const MAX_LEARN = 300;

interface ExtraStore {
  checked?: string;
  sets: Record<string, { ids: string[]; b64: string }>;
}
interface Learned {
  id: string;
  lang: string;
  p: string;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

const toB64 = (u: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
};
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function packOne(p: ArtPrint): Uint8Array {
  const u = new Uint8Array(PRINT_BYTES);
  u.set(p.art, 0);
  u.set(p.full, 32);
  u.set(p.col, 64);
  return u;
}
function unpackOne(u: Uint8Array): ArtPrint {
  return { art: u.subarray(0, 32), full: u.subarray(32, 64), col: u.subarray(64, 112) };
}

function extraEntries(): { data: Uint8Array; ids: string[] } {
  const store = readJson<ExtraStore>(EXTRA_KEY, { sets: {} });
  const ids: string[] = [];
  const parts: Uint8Array[] = [];
  for (const s of Object.values(store.sets)) {
    const d = fromB64(s.b64);
    if (d.length !== s.ids.length * PRINT_BYTES) continue;
    ids.push(...s.ids);
    parts.push(d);
  }
  const data = new Uint8Array(ids.length * PRINT_BYTES);
  let o = 0;
  for (const p of parts) (data.set(p, o), (o += p.length));
  return { data, ids };
}

/** Recuerda que esta foto (su huella) era esta carta. */
export function learnArt(print: string, id: string, lang: string) {
  if (!print) return;
  const list = readJson<Learned[]>(LEARN_KEY, []).filter((l) => l.p !== print);
  list.unshift({ id, lang: /^(ja|zh)/.test(lang) ? lang : 'en', p: print });
  try {
    localStorage.setItem(LEARN_KEY, JSON.stringify(list.slice(0, MAX_LEARN)));
  } catch {
    /* sin espacio: no pasa nada */
  }
}

export function learnedCount(): number {
  return readJson<Learned[]>(LEARN_KEY, []).length;
}

export function forgetLearned() {
  localStorage.removeItem(LEARN_KEY);
}

/**
 * Añade al índice las expansiones nuevas que aún no tiene (una vez al día como
 * mucho). Se calcula en el móvil a partir de las imágenes de TCGdex.
 */
export async function refreshArtIndex(onProgress?: (msg: string) => void): Promise<number> {
  const store = readJson<ExtraStore>(EXTRA_KEY, { sets: {} });
  const today = new Date().toISOString().slice(0, 10);
  if (store.checked === today) return 0;
  const index = await loadArtIndex();
  const sets = (await listSets('en')).slice(0, 8); // las más nuevas primero
  let added = 0;
  for (const s of sets) {
    if (store.sets[s.id]) continue;
    const detail = await getSet('en', s.id).catch(() => null);
    if (!detail) continue;
    const missing = detail.cards.filter((c) => c.image && !index.known.has(c.id));
    if (missing.length < Math.max(3, detail.cards.length * 0.2)) continue;
    onProgress?.(`Aprendiendo las cartas de ${s.name}…`);
    const ids: string[] = [];
    const data = new Uint8Array(missing.length * PRINT_BYTES);
    for (const c of missing) {
      const px = await loadPixels(`${c.image}/low.webp`).catch(() => null);
      if (!px) continue;
      data.set(packOne(printOf(warpWhole(px))), ids.length * PRINT_BYTES);
      ids.push(c.id);
    }
    if (ids.length) {
      store.sets[s.id] = { ids, b64: toB64(data.subarray(0, ids.length * PRINT_BYTES)) };
      added += ids.length;
    }
  }
  store.checked = today;
  // Como mucho 24 expansiones guardadas así (las más recientes).
  const keys = Object.keys(store.sets);
  for (const k of keys.slice(0, Math.max(0, keys.length - 24))) delete store.sets[k];
  try {
    localStorage.setItem(EXTRA_KEY, JSON.stringify(store));
  } catch {
    /* sin espacio */
  }
  return added;
}

export function loadPixels(url: string): Promise<Pixels> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return reject(new Error('canvas'));
      ctx.drawImage(img, 0, 0);
      resolve(ctx.getImageData(0, 0, c.width, c.height));
    };
    img.onerror = () => reject(new Error('imagen'));
    img.src = url;
  });
}

// ---------------------------------------------------------------------------
// Buscar

/** Píxeles de la foto reducida (no hace falta más para la huella). */
export function pixelsOf(photo: HTMLCanvasElement, max = 1100): Pixels {
  const k = Math.min(1, max / Math.max(photo.width, photo.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(photo.width * k));
  c.height = Math.max(1, Math.round(photo.height * k));
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(photo, 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  return { data: data.data, width: c.width, height: c.height, scale: 1 / k } as Pixels & { scale: number };
}

const parseId = (raw: string): { id: string; lang: string } => {
  if (raw.startsWith('op:')) return { lang: 'en', id: raw };
  const m = /^(ja|zh-tw)\/(.+)$/.exec(raw);
  return m ? { lang: m[1], id: m[2] } : { lang: 'en', id: raw };
};

/**
 * Busca la carta de la foto en el índice. `framed` = la foto ya es solo la
 * carta (visor con marco). `lang` = idioma elegido en el escáner: con japonés
 * o chino se prefieren esas versiones si la ilustración es la misma.
 */
export async function matchArt(photo: HTMLCanvasElement, framed: boolean, lang: string, game: ArtGame = 'pokemon'): Promise<ArtMatch> {
  const index = await loadArtIndex(game);
  const op = game === 'onepiece';
  const extra = op ? { data: new Uint8Array(0), ids: [] as string[] } : extraEntries();
  const learned = readJson<Learned[]>(LEARN_KEY, []).filter((l) => l.id.startsWith('op:') === op);
  const px = pixelsOf(photo);
  const whole: Quad = [
    { x: 0, y: 0 },
    { x: px.width, y: 0 },
    { x: px.width, y: px.height },
    { x: 0, y: px.height },
  ];
  const quads = findQuads(px);
  const tries = framed ? [whole, ...quads] : [...quads, whole];
  let best: { hits: { raw: string; d: number }[]; print: ArtPrint; quad: Quad } | null = null;
  for (const q of tries.slice(0, 6)) {
    // Probar también la carta al revés (girada 180°).
    for (const quad of [q, [q[2], q[3], q[0], q[1]] as Quad]) {
      const p = printOf(warpQuad(px, quad));
      const list: { raw: string; d: number }[] = nearest(p, index.data, 10).map((h: ArtHit) => ({ raw: index.ids[h.idx], d: h.d }));
      if (extra.ids.length) for (const h of nearest(p, extra.data, 5)) list.push({ raw: extra.ids[h.idx], d: h.d });
      for (const l of learned) {
        const d = distance(p, fromB64(l.p), 0);
        // Lo que tú corregiste pesa un poco más.
        if (d < MAYBE) list.push({ raw: l.lang === 'en' ? l.id : `${l.lang}/${l.id}`, d: Math.max(0, d - 0.04) });
      }
      list.sort((a, b) => a.d - b.d);
      if (!best || list[0]?.d < best.hits[0]?.d) best = { hits: list, print: p, quad };
    }
    if (best && best.hits[0]?.d < 0.2) break;
  }
  if (!best || !best.hits.length) return { hits: [], sure: false, group: [], print: '' };

  const seen = new Set<string>();
  const hits: ArtEntry[] = [];
  for (const h of best.hits) {
    if (seen.has(h.raw)) continue;
    seen.add(h.raw);
    hits.push({ ...parseId(h.raw), d: h.d });
  }
  const top = hits[0].d;
  let group = hits.filter((h) => h.d <= top + SAME_ART);
  const nextOther = hits.find((h) => h.d > top + SAME_ART);
  const sure = top < SURE && (!nextOther || nextOther.d - top > 0.09);
  // Con japonés o chino, si esa ilustración está en ese idioma, mejor esas versiones.
  if (/^(ja|zh)/.test(lang)) {
    const local = group.filter((g) => g.lang === lang);
    if (local.length) group = local;
  } else {
    const latin = group.filter((g) => g.lang === 'en');
    if (latin.length) group = latin;
  }
  const scale = (px as Pixels & { scale?: number }).scale ?? 1;
  return {
    hits: hits.filter((h) => h.d < MAYBE).slice(0, 8),
    sure,
    group: sure ? group.slice(0, 8) : [],
    print: toB64(packOne(best.print)),
    quad: best.quad.map((p) => ({ x: p.x * scale, y: p.y * scale })) as Quad,
  };
}
