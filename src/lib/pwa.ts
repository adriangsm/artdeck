// Service worker (uso sin conexión y avisos push) y avisos de versión nueva.

import { Platform } from 'react-native';
import { getServerUrl } from './server';

const BASE = '/artdeck/';
type Listener = () => void;
let waiting: ServiceWorker | null = null;
const updateListeners = new Set<Listener>();

export const swSupported = () => Platform.OS === 'web' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

/** Registra el service worker (solo en la web publicada en /artdeck/). */
export function registerServiceWorker() {
  if (!swSupported() || !location.pathname.startsWith(BASE)) return;
  navigator.serviceWorker
    .register(`${BASE}sw.js`, { scope: BASE })
    .then((reg) => {
      const track = (w: ServiceWorker | null) => {
        if (!w) return;
        w.addEventListener('statechange', () => {
          // Hay una versión nueva lista y ya había otra funcionando: avisamos.
          if (w.state === 'installed' && navigator.serviceWorker.controller) {
            waiting = w;
            updateListeners.forEach((l) => l());
          }
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) {
        waiting = reg.waiting;
        updateListeners.forEach((l) => l());
      }
      track(reg.installing);
      reg.addEventListener('updatefound', () => track(reg.installing));
      // Al volver a la app, mira si has subido una versión nueva.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => undefined);
      });
    })
    .catch(() => undefined);
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded || !waiting) return;
    reloaded = true;
    location.reload();
  });
}

export function onUpdateReady(l: Listener): () => void {
  updateListeners.add(l);
  return () => updateListeners.delete(l);
}
export const updateReady = () => !!waiting;
export function applyUpdate() {
  waiting?.postMessage('SKIP_WAITING');
}

// --- Avisos push ---------------------------------------------------------------

export type PushState = 'unsupported' | 'needsInstall' | 'denied' | 'off' | 'on';

/** iPhone: los avisos solo funcionan con la app añadida a la pantalla de inicio (iOS 16.4 o posterior). */
export async function pushState(): Promise<PushState> {
  if (!swSupported() || typeof window === 'undefined') return 'unsupported';
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!('PushManager' in window) || !('Notification' in window)) return standalone ? 'unsupported' : 'needsInstall';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration(BASE);
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

export interface WatchItem {
  lang: string;
  cardId: string;
  holo: boolean;
  name: string;
  kind: 'coleccion' | 'deseo';
  target?: number;
}

async function post(path: string, body: unknown) {
  const url = getServerUrl();
  if (!url) throw new Error('Configura primero tu servidor de precios en Ajustes.');
  const res = await fetch(`${url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = (await res.json().catch(() => ({}))) as { error?: string; ok?: boolean; estado?: number };
  if (!res.ok) throw new Error(j.error ?? 'El servidor no ha podido activar los avisos');
  return j;
}

function keyBytes(b64: string): Uint8Array {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration(BASE);
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Pide permiso (debe llamarse al pulsar un botón), se suscribe y manda la lista de cartas a vigilar. */
export async function enablePush(watch: WatchItem[], threshold: number): Promise<void> {
  const url = getServerUrl();
  if (!url) throw new Error('Configura primero tu servidor de precios en Ajustes.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Sin permiso para avisos. Puedes darlo en Ajustes del iPhone › Notificaciones › ArtDeck.');
  const keyRes = await fetch(`${url}/push/clave`);
  const k = (await keyRes.json().catch(() => ({}))) as { clave?: string; error?: string };
  if (!keyRes.ok || !k.clave) throw new Error(k.error ?? 'Tu servidor no tiene los avisos activados.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(k.clave) as BufferSource });
  await post('/push/suscribir', { suscripcion: sub.toJSON(), cartas: watch, umbral: threshold });
}

/** Actualiza en el servidor la lista de cartas vigiladas (si los avisos están activos). */
export async function syncPush(watch: WatchItem[], threshold: number, releases: { name: string; date: string }[] = []): Promise<boolean> {
  if (!swSupported() || !getServerUrl()) return false;
  const sub = await currentSubscription();
  if (!sub) return false;
  await post('/push/suscribir', { suscripcion: sub.toJSON(), cartas: watch, umbral: threshold, lanzamientos: releases });
  return true;
}

export async function testPush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) throw new Error('Los avisos no están activados');
  const r = await post('/push/prueba', { suscripcion: sub.toJSON() });
  if (!r.ok) throw new Error('El servicio de avisos de Apple no aceptó el mensaje. Prueba a desactivar y activar los avisos.');
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await post('/push/baja', { suscripcion: sub.toJSON() }).catch(() => undefined);
  await sub.unsubscribe();
}
