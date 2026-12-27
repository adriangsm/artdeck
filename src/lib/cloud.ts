// Copia en la nube cifrada de extremo a extremo.
//
// Tus datos se cifran EN EL MÓVIL con un código que solo tienes tú (AES-GCM de
// 256 bits con una clave derivada del código con PBKDF2) y así se guardan en el
// espacio KV de tu propio servidor de Cloudflare. Ni el servidor ni nadie que
// mire el repositorio puede leerlos. Para recuperarlos en otro móvil basta con
// el código. Si lo pierdes, la copia no se puede abrir.

import { getServerUrl } from './server';
import { backupPayload, parseBackup } from './backup';
import type { PriceHistory } from './history';
import type { UserData } from './storage';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin 0/O ni 1/I
const ITERATIONS = 210_000;

export function newCloudCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const chars = [...bytes].map((b) => ALPHABET[b % 32]).join('');
  return chars.match(/.{4}/g)!.join('-');
}

/** «abcd efgh…» → «ABCD-EFGH-…», o null si no tiene la forma de un código. */
export function normalizeCode(input: string): string | null {
  const c = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== 20 || [...c].some((ch) => !ALPHABET.includes(ch))) return null;
  return c.match(/.{4}/g)!.join('-');
}

const enc = new TextEncoder();

async function sha256hex(text: string) {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function ids(code: string) {
  return { id: (await sha256hex(`artdeck-id:${code}`)).slice(0, 32), token: await sha256hex(`artdeck-w:${code}`) };
}

async function keyFor(code: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

const b64 = (u: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function gzip(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function gunzip(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function encryptBackup(code: string, plain: string): Promise<string> {
  const raw = enc.encode(plain);
  const z = await gzip(raw);
  const body = new Uint8Array(1 + (z ?? raw).length);
  body[0] = z ? 1 : 0;
  body.set(z ?? raw, 1);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFor(code, salt);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, body));
  return `v1.${b64(salt)}.${b64(iv)}.${b64(ct)}`;
}

export async function decryptBackup(code: string, blob: string): Promise<string> {
  const [v, s, i, c] = blob.split('.');
  if (v !== 'v1' || !s || !i || !c) throw new Error('Copia en un formato desconocido');
  const key = await keyFor(code, unb64(s));
  let body: Uint8Array;
  try {
    body = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(i) }, key, unb64(c)));
  } catch {
    throw new Error('El código no abre esta copia');
  }
  const data = body[0] === 1 ? await gunzip(body.subarray(1)) : body.subarray(1);
  return new TextDecoder().decode(data);
}

async function call<T>(path: string, body: unknown): Promise<T> {
  const url = getServerUrl();
  if (!url) throw new Error('Configura tu servidor en Ajustes');
  let res: Response;
  try {
    res = await fetch(`${url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('Sin conexión con tu servidor');
  }
  const j = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(j.error ?? `Error ${res.status}`);
  return j;
}

export async function cloudSave(code: string, data: UserData, history?: PriceHistory): Promise<string> {
  const { id, token } = await ids(code);
  const datos = await encryptBackup(code, JSON.stringify(backupPayload(data, history)));
  const r = await call<{ fecha: string }>('/copia/guardar', { id, token, datos });
  return r.fecha;
}

export async function cloudLoad(code: string): Promise<{ data: UserData; history?: PriceHistory; fecha: string | null }> {
  const { id } = await ids(code);
  const r = await call<{ datos: string; fecha: string | null }>('/copia/leer', { id });
  const parsed = parseBackup(JSON.parse(await decryptBackup(code, r.datos)));
  return { ...parsed, fecha: r.fecha };
}

export async function cloudDelete(code: string): Promise<void> {
  const { id, token } = await ids(code);
  await call('/copia/borrar', { id, token });
}
