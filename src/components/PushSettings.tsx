import { useEffect, useMemo, useRef, useState } from 'react';
import { Text } from 'react-native';
import { Button, Card, Muted, styles } from '@/components/ui';
import { DEFAULT_THRESHOLD } from '@/lib/alerts';
import { isOnePiece } from '@/lib/onepiece';
import { disablePush, enablePush, pushState, syncPush, testPush, type PushState, type WatchItem } from '@/lib/pwa';
import { useStore } from '@/lib/store';
import { colors, spacing } from '@/lib/theme';
import { sealedWatchId } from '@/lib/sealedPrices';
import type { CollectionItem, SealedItem, WishlistItem } from '@/lib/types';

/** Cartas que vigila el servidor: las de tu colección y los deseos con precio objetivo (Pokémon y One Piece). */
export function buildWatch(collection: CollectionItem[], wishlist: WishlistItem[], sealed: SealedItem[] = []): WatchItem[] {
  const out = new Map<string, WatchItem>();
  for (const c of collection) {
    if (c.graded) continue;
    // One Piece: un solo precio por carta (en inglés), sin holo.
    const op = c.game === 'onepiece' || isOnePiece(c.cardId);
    const lang = op ? 'en' : c.lang;
    const holo = !op && (c.finish === 'holo' || c.finish === 'reverse');
    out.set(`${lang}:${c.cardId}:${holo}`, { lang, cardId: c.cardId, holo, name: c.name, kind: 'coleccion' });
  }
  for (const w of wishlist) {
    if (w.maxPrice === undefined) continue;
    const op = isOnePiece(w.cardId);
    out.set(`deseo:${w.lang}:${w.cardId}`, {
      lang: op ? 'en' : w.lang,
      cardId: w.cardId,
      holo: false,
      name: w.name,
      kind: 'deseo',
      target: w.maxPrice,
    });
  }
  // Sellado enlazado a TCGplayer o Cardmarket: lo que tienes (subidas/bajadas) y lo que quieres (aviso si baja de tu precio).
  for (const s of sealed) {
    if (!s.tcg) continue;
    const cardId = sealedWatchId(s.tcg);
    if (s.wanted) {
      if (s.target !== undefined)
        out.set(`deseo:${cardId}`, { lang: 'en', cardId, holo: false, name: s.name.slice(0, 60), kind: 'deseo', target: s.target });
    } else out.set(`en:${cardId}:false`, { lang: 'en', cardId, holo: false, name: s.name.slice(0, 60), kind: 'coleccion' });
  }
  return [...out.values()];
}

const SIG_KEY = 'artdeck:push:sig';

/** Mantiene al día en el servidor la lista de cartas vigiladas (si los avisos están activos). */
export function usePushSync() {
  const { ready, collection, wishlist, sealed, settings } = useStore();
  const watch = useMemo(() => buildWatch(collection, wishlist, sealed), [collection, wishlist, sealed]);
  const threshold = settings.alertThreshold ?? DEFAULT_THRESHOLD;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!ready || !settings.priceServer || typeof localStorage === 'undefined') return;
    const releases = (settings.releaseAlerts ?? []).filter((r) => r.date >= new Date().toISOString().slice(0, 10));
    const sig = JSON.stringify([threshold, watch, releases]);
    if (localStorage.getItem(SIG_KEY) === sig) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      syncPush(watch, threshold, releases)
        .then((done) => done && localStorage.setItem(SIG_KEY, sig))
        .catch(() => undefined);
    }, 4000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [ready, watch, threshold, settings.priceServer, settings.releaseAlerts]);
}

export function PushSettings() {
  const { collection, wishlist, sealed, settings } = useStore();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const watch = useMemo(() => buildWatch(collection, wishlist, sealed), [collection, wishlist, sealed]);
  const threshold = settings.alertThreshold ?? DEFAULT_THRESHOLD;

  useEffect(() => {
    pushState()
      .then(setState)
      .catch(() => setState('unsupported'));
  }, []);

  const act = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      setState(await pushState());
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'No se pudo' });
    } finally {
      setBusy(false);
    }
  };

  if (!state) return null;
  return (
    <Card style={{ marginTop: spacing.md }}>
      <Text style={styles.rowTitle}>🔔 Avisos en el iPhone</Text>
      {state === 'needsInstall' ? (
        <Muted style={{ marginTop: 4 }}>
          Para recibir avisos aunque la app esté cerrada, ábrela desde el icono de la pantalla de inicio (Safari › Compartir › Añadir a
          pantalla de inicio). Necesita iOS 16.4 o posterior.
        </Muted>
      ) : state === 'unsupported' ? (
        <Muted style={{ marginTop: 4 }}>Este navegador no admite avisos push.</Muted>
      ) : state === 'denied' ? (
        <Muted style={{ marginTop: 4 }}>Has bloqueado los avisos. Actívalos en Ajustes del iPhone › Notificaciones › ArtDeck.</Muted>
      ) : !settings.priceServer ? (
        <Muted style={{ marginTop: 4 }}>Necesitas tu servidor de precios (Ajustes) con los avisos activados.</Muted>
      ) : (
        <>
          <Muted style={{ marginTop: 4 }}>
            Tu servidor revisa {watch.length} cartas por turnos varias veces al día y te avisa aunque no abras la app: si una de tu
            colección se mueve más de un {threshold} % o un deseo baja de tu precio objetivo.
          </Muted>
          {state === 'on' ? (
            <>
              <Text style={{ color: colors.positive, marginTop: spacing.sm, fontWeight: '700' }}>✓ Avisos activados en este iPhone</Text>
              <Button
                label="Enviarme un aviso de prueba"
                variant="secondary"
                disabled={busy}
                onPress={() => act(testPush, 'Aviso enviado: te llegará en unos segundos.')}
              />
              <Button
                label="Actualizar cartas vigiladas"
                variant="secondary"
                disabled={busy}
                onPress={() => act(() => syncPush(watch, threshold).then(() => undefined), `Lista actualizada: ${watch.length} cartas.`)}
              />
              <Button label="Desactivar avisos" variant="danger" disabled={busy} onPress={() => act(disablePush, 'Avisos desactivados.')} />
            </>
          ) : (
            <Button
              label={busy ? 'Activando…' : 'Activar avisos'}
              disabled={busy}
              onPress={() => act(() => enablePush(watch, threshold), '¡Listo! Te avisaré cuando haya cambios.')}
            />
          )}
        </>
      )}
      {msg ? <Text style={{ color: msg.ok ? colors.positive : colors.negative, marginTop: spacing.sm }}>{msg.text}</Text> : null}
    </Card>
  );
}
