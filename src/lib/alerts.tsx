import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { addSnapshot, historyKey, loadHistory, priceDaysAgo, saveHistory, today, type PriceHistory } from './history';
import { cardmarketPrice, round2 } from './pricing';
import { useStore } from './store';
import { getCard, type CardDetail } from './tcgdex';
import type { CardRef, Finish } from './types';

// Alertas de precio. Cada vez que abres la app (y como mucho cada pocas horas)
// se consultan las cartas de tu colección y deseos, se guarda el precio del día
// en tu historial y se comprueba si alguna cumple una alerta.

export type AlertKind = 'objetivo' | 'subida' | 'bajada';

export interface PriceAlert {
  id: string; // único por carta, tipo y día
  kind: AlertKind;
  card: CardRef;
  price: number;
  reference?: number; // precio con el que se compara
  changePct?: number;
  target?: number;
  date: string;
}

interface AlertsState {
  alerts: PriceAlert[];
  unseen: number;
  history: PriceHistory;
  checking: boolean;
  lastCheck?: string;
  details: Record<string, CardDetail>;
  refresh(): Promise<void>;
  markAllSeen(): void;
  /** Restaurar el historial desde una copia de seguridad (se combina con el actual). */
  mergeHistory(h: PriceHistory): Promise<void>;
}

const SEEN_KEY = 'artdeck:alerts:seen:v1';
const LAST_KEY = 'artdeck:alerts:last:v1';
const MIN_INTERVAL_MS = 3 * 3600 * 1000;
export const DEFAULT_THRESHOLD = 15;

const Ctx = createContext<AlertsState | null>(null);
const detailKey = (lang: string, cardId: string) => `${lang}:${cardId}`;

export function computeAlerts(
  tracked: { ref: CardRef; finish: Finish; target?: number; kind: 'coleccion' | 'deseo' }[],
  details: Record<string, CardDetail>,
  history: PriceHistory,
  threshold: number,
  date = today(),
): PriceAlert[] {
  const out = new Map<string, PriceAlert>();
  for (const t of tracked) {
    const card = details[detailKey(t.ref.lang, t.ref.cardId)];
    const cm = cardmarketPrice(card, t.finish);
    const price = cm?.trend;
    if (!card || price === undefined) continue;
    if (t.kind === 'deseo' && t.target !== undefined && price <= t.target) {
      const id = `objetivo:${t.ref.lang}:${t.ref.cardId}:${date}`;
      out.set(id, { id, kind: 'objetivo', card: t.ref, price, target: t.target, date });
    }
    if (t.kind === 'coleccion') {
      const past = priceDaysAgo(history[historyKey(t.ref.lang, t.ref.cardId, t.finish)], 7);
      const reference = past?.p ?? cm?.avg30;
      if (!reference) continue;
      const changePct = round2(((price - reference) / reference) * 100);
      if (Math.abs(changePct) >= threshold) {
        const kind: AlertKind = changePct > 0 ? 'subida' : 'bajada';
        const id = `${kind}:${t.ref.lang}:${t.ref.cardId}:${t.finish}:${date}`;
        out.set(id, { id, kind, card: t.ref, price, reference, changePct, date });
      }
    }
  }
  return [...out.values()].sort((a, b) => Math.abs(b.changePct ?? 100) - Math.abs(a.changePct ?? 100));
}

export function AlertsProvider({ children }: { children: ReactNode }) {
  const { ready, collection, wishlist, settings } = useStore();
  const [history, setHistory] = useState<PriceHistory>({});
  const [details, setDetails] = useState<Record<string, CardDetail>>({});
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [checking, setChecking] = useState(false);
  const [lastCheck, setLastCheck] = useState<string>();
  const historyRef = useRef<PriceHistory>({});
  const running = useRef(false);

  useEffect(() => {
    loadHistory().then((h) => {
      historyRef.current = h;
      setHistory(h);
    });
    AsyncStorage.getItem(SEEN_KEY).then((raw) => {
      try {
        setSeen(new Set(raw ? (JSON.parse(raw) as string[]) : []));
      } catch {
        // ignorar
      }
    });
    AsyncStorage.getItem(LAST_KEY).then((v) => v && setLastCheck(v));
  }, []);

  const tracked = useMemo(
    () => [
      ...collection.map((c) => ({ ref: c as CardRef, finish: c.finish, kind: 'coleccion' as const })),
      ...wishlist.map((w) => ({ ref: w as CardRef, finish: 'normal' as Finish, target: w.maxPrice, kind: 'deseo' as const })),
    ],
    [collection, wishlist],
  );

  const refresh = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setChecking(true);
    try {
      const keys = [...new Set(tracked.map((t) => detailKey(t.ref.lang, t.ref.cardId)))];
      const got: Record<string, CardDetail> = {};
      let i = 0;
      const worker = async () => {
        while (i < keys.length) {
          const k = keys[i++];
          const sep = k.indexOf(':');
          try {
            got[k] = await getCard(k.slice(0, sep), k.slice(sep + 1));
          } catch {
            // seguimos con las demás
          }
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      const h = { ...historyRef.current };
      let changed = false;
      for (const t of tracked) {
        const d = got[detailKey(t.ref.lang, t.ref.cardId)];
        // Para deseos guardamos el acabado principal de la carta.
        const finish: Finish = t.kind === 'deseo' && d?.variants?.normal === false ? 'holo' : t.finish;
        if (d && addSnapshot(h, t.ref.lang, d, finish)) changed = true;
      }
      if (changed) {
        historyRef.current = h;
        setHistory(h);
        await saveHistory(h);
      }
      setDetails((prev) => ({ ...prev, ...got }));
      const now = new Date().toISOString();
      setLastCheck(now);
      await AsyncStorage.setItem(LAST_KEY, now);
    } finally {
      running.current = false;
      setChecking(false);
    }
  }, [tracked]);

  // Comprobación automática al abrir la app.
  useEffect(() => {
    if (!ready || tracked.length === 0) return;
    const last = lastCheck ? Date.parse(lastCheck) : 0;
    if (Date.now() - last > MIN_INTERVAL_MS || Object.keys(details).length === 0) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, tracked.length]);

  const threshold = settings.alertThreshold ?? DEFAULT_THRESHOLD;
  const trackedForAlerts = useMemo(
    () =>
      tracked.map((t) => {
        const d = details[detailKey(t.ref.lang, t.ref.cardId)];
        return t.kind === 'deseo' && d?.variants?.normal === false ? { ...t, finish: 'holo' as Finish } : t;
      }),
    [tracked, details],
  );
  const alerts = useMemo(
    () => computeAlerts(trackedForAlerts, details, history, threshold),
    [trackedForAlerts, details, history, threshold],
  );
  const unseen = alerts.filter((a) => !seen.has(a.id)).length;

  const markAllSeen = useCallback(() => {
    setSeen((prev) => {
      const next = new Set(prev);
      for (const a of alerts) next.add(a.id);
      // Guardamos solo los últimos 500 para que no crezca sin límite.
      AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...next].slice(-500))).catch(() => {});
      return next;
    });
  }, [alerts]);

  const mergeHistory = useCallback(async (incoming: PriceHistory) => {
    const merged: PriceHistory = { ...historyRef.current };
    for (const [key, list] of Object.entries(incoming ?? {})) {
      if (!Array.isArray(list)) continue;
      const byDate = new Map((merged[key] ?? []).map((pt) => [pt.d, pt.p]));
      for (const pt of list) if (pt && typeof pt.d === 'string' && typeof pt.p === 'number' && pt.p > 0) byDate.set(pt.d, pt.p);
      merged[key] = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([d, p]) => ({ d, p }));
    }
    historyRef.current = merged;
    setHistory(merged);
    await saveHistory(merged);
  }, []);

  const value = useMemo<AlertsState>(
    () => ({ alerts, unseen, history, checking, lastCheck, details, refresh, markAllSeen, mergeHistory }),
    [alerts, unseen, history, checking, lastCheck, details, refresh, markAllSeen, mergeHistory],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAlerts(): AlertsState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAlerts debe usarse dentro de AlertsProvider');
  return v;
}
