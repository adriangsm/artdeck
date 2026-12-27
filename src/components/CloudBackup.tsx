import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button, Card, Field, Muted, SectionTitle, styles } from '@/components/ui';
import { useAlerts } from '@/lib/alerts';
import { cloudDelete, cloudLoad, cloudSave, newCloudCode, normalizeCode } from '@/lib/cloud';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/lib/theme';

/** Firma de los datos, para saber si han cambiado desde la última copia. */
function signature(o: unknown): string {
  const s = JSON.stringify(o);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${h}`;
}
const SIG_KEY = 'artdeck:cloud:sig';

/**
 * Copia automática: si la copia en la nube está activada, guarda tus datos
 * cuando cambian (como mucho cada 10 minutos, y 20 s después del último cambio).
 */
export function CloudSync() {
  const { collection, wishlist, transactions, sealed, openings, submissions, barcodes, settings, updateSettings, ready } = useStore();
  const { history } = useAlerts();
  const last = useRef(0);
  useEffect(() => {
    if (!ready || !settings.cloudCode || !settings.priceServer) return;
    const data = { collection, wishlist, transactions, sealed, openings, submissions, barcodes, settings: { ...settings, cloudLast: undefined } };
    const sig = signature(data);
    if (localStorage.getItem(SIG_KEY) === sig) return;
    const wait = Math.max(20_000, last.current + 10 * 60_000 - Date.now());
    const t = setTimeout(() => {
      last.current = Date.now();
      cloudSave(settings.cloudCode!, data, history)
        .then((fecha) => {
          localStorage.setItem(SIG_KEY, sig);
          updateSettings({ cloudLast: fecha });
        })
        .catch(() => {});
    }, wait);
    return () => clearTimeout(t);
  }, [ready, collection, wishlist, transactions, sealed, openings, submissions, barcodes, settings, history, updateSettings]);
  return null;
}

export function CloudBackup() {
  const { collection, wishlist, transactions, sealed, openings, submissions, barcodes, settings, updateSettings, replaceAll } = useStore();
  const { history, mergeHistory } = useAlerts();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [restoreCode, setRestoreCode] = useState('');
  const [showRestore, setShowRestore] = useState(false);
  const code = settings.cloudCode;

  const run = async (f: () => Promise<string>) => {
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await f() });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'No se pudo' });
    } finally {
      setBusy(false);
    }
  };

  const saveNow = (c: string) =>
    run(async () => {
      const fecha = await cloudSave(c, { collection, wishlist, transactions, sealed, openings, submissions, barcodes, settings }, history);
      updateSettings({ cloudCode: c, cloudLast: fecha });
      return 'Copia guardada en tu nube.';
    });

  const restore = () =>
    run(async () => {
      const c = normalizeCode(restoreCode);
      if (!c) throw new Error('El código tiene 20 letras y números, en grupos de 4 (p. ej. ABCD-EFGH-…).');
      const { data, history: h, fecha } = await cloudLoad(c);
      const ok = globalThis.confirm?.(
        `La copia${fecha ? ` del ${fecha.slice(0, 10)}` : ''} tiene ${data.collection.length} entradas de colección, ${data.wishlist.length} deseos y ${data.transactions.length} movimientos. ¿Sustituir tus datos actuales?`,
      );
      if (ok === false) return 'No se ha cambiado nada.';
      replaceAll({
        ...data,
        settings: {
          ...data.settings,
          priceServer: settings.priceServer ?? data.settings.priceServer,
          cloudCode: c,
          cloudLast: fecha ?? undefined,
        },
      });
      if (h) await mergeHistory(h);
      setShowRestore(false);
      setRestoreCode('');
      return 'Copia recuperada. Desde ahora se sigue guardando con ese código.';
    });

  const disable = () =>
    run(async () => {
      if (globalThis.confirm?.('¿Desactivar la copia en la nube y borrarla de tu servidor?') === false) return 'No se ha cambiado nada.';
      if (code) await cloudDelete(code).catch(() => {});
      updateSettings({ cloudCode: undefined, cloudLast: undefined });
      localStorage.removeItem(SIG_KEY);
      return 'Copia en la nube desactivada y borrada.';
    });

  return (
    <>
      <SectionTitle>Copia en la nube</SectionTitle>
      <Card>
        <Muted>
          Guarda tus datos solos en tu servidor de Cloudflare, cifrados en el móvil con un código que solo tienes tú: ni el servidor puede
          leerlos. Si cambias de móvil, pones el código y vuelve todo. Las fotos de los pregradeos no van (pesan mucho).
        </Muted>
        {!settings.priceServer ? (
          <Muted style={{ marginTop: spacing.sm }}>Primero conecta tu servidor (arriba).</Muted>
        ) : code ? (
          <>
            <Text style={[styles.label, { marginTop: spacing.md }]}>Tu código (apúntalo o hazle captura: sin él no se puede abrir)</Text>
            <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md, marginTop: 4 }}>
              <Text selectable style={{ color: colors.accent, fontSize: 18, fontWeight: '800', letterSpacing: 1, textAlign: 'center' }}>
                {code}
              </Text>
            </View>
            <Muted style={{ marginTop: spacing.sm }}>
              {settings.cloudLast ? `Última copia: ${new Date(settings.cloudLast).toLocaleString('es-ES')}` : 'Aún sin copia.'} Se guarda
              sola cuando cambias algo.
            </Muted>
            <Button label="Guardar ahora" onPress={() => saveNow(code)} disabled={busy} />
            <Button label="Desactivar y borrar de la nube" variant="secondary" onPress={disable} disabled={busy} />
          </>
        ) : (
          <>
            <Button label="Activar copia en la nube" onPress={() => saveNow(newCloudCode())} disabled={busy} />
            <Button label="Recuperar con mi código" variant="secondary" onPress={() => setShowRestore((v) => !v)} disabled={busy} />
          </>
        )}
        {showRestore && !code ? (
          <View style={{ marginTop: spacing.sm }}>
            <Field
              label="Código de tu copia"
              value={restoreCode}
              onChangeText={setRestoreCode}
              placeholder="ABCD-EFGH-JKLM-NPQR-STUV"
              autoCapitalize="characters"
              autoCorrect={false}
            />
            <Button label="Recuperar" onPress={restore} disabled={busy || !restoreCode.trim()} />
          </View>
        ) : null}
        {busy ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.sm }} /> : null}
        {msg ? <Text style={{ color: msg.ok ? colors.positive : colors.negative, marginTop: spacing.sm }}>{msg.text}</Text> : null}
      </Card>
    </>
  );
}
