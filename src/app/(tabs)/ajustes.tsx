import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { PushSettings } from '@/components/PushSettings';
import { LockSettings } from '@/components/LockSettings';
import { Button, Chip, ChipRow, Field, Group, Muted, styles } from '@/components/ui';
import { router } from 'expo-router';
import { loadLock } from '@/lib/lock';
import { backupSupported, exportBackup, pickBackup } from '@/lib/backup';
import { DEFAULT_THRESHOLD, useAlerts } from '@/lib/alerts';
import { aiStatus, pickProvider, PROVIDER_LABEL, type AiProvider, type AiStatus } from '@/lib/ai';
import { testServer } from '@/lib/marketData';
import { DEFAULT_FEES, DEFAULT_SHIPPING, FEES_DATE } from '@/lib/gradingFees';
import { CloudBackup } from '@/components/CloudBackup';
import { NumberField } from '@/components/NumberField';
import { useStore } from '@/lib/store';
import { GRADING_COMPANIES } from '@/lib/types';
import { LANGUAGES } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';

export default function SettingsScreen() {
  const { settings, updateSettings, collection, wishlist, transactions, replaceAll, sealed, openings, submissions, barcodes } = useStore();
  const { history, mergeHistory } = useAlerts();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [server, setServer] = useState(settings.priceServer ?? '');
  const [test, setTest] = useState<{ ok: boolean; message: string; sample?: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [lockOn, setLockOn] = useState(false);
  useEffect(() => {
    const read = () => setLockOn(!!loadLock()?.enabled);
    read();
    window.addEventListener?.('artdeck-lock', read);
    return () => window.removeEventListener?.('artdeck-lock', read);
  }, []);

  const onSaveServer = async () => {
    const url = server.trim().replace(/\/+$/, '');
    if (!url) {
      updateSettings({ priceServer: undefined });
      setTest({ ok: true, message: 'Servidor quitado' });
      return;
    }
    setTesting(true);
    const r = await testServer(url);
    setTesting(false);
    setTest(r);
    if (r.ok) updateSettings({ priceServer: url });
  };

  const onExport = async () => {
    const r = await exportBackup({ collection, wishlist, transactions, sealed, openings, submissions, barcodes, settings }, history);
    if (r !== 'cancelled') setMsg({ ok: true, text: 'Copia creada. Guárdala en Archivos o iCloud.' });
  };

  const onImport = async () => {
    try {
      const picked = await pickBackup();
      if (!picked) return;
      const { data, history: h } = picked;
      const ok = globalThis.confirm?.(
        `La copia tiene ${data.collection.length} entradas de colección, ${data.wishlist.length} deseos y ${data.transactions.length} movimientos. ¿Sustituir tus datos actuales?`,
      );
      if (ok === false) return;
      replaceAll(data);
      if (h) await mergeHistory(h);
      setMsg({ ok: true, text: 'Copia restaurada.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'No se pudo leer el archivo' });
    }
  };

  const langLabel = LANGUAGES.find((l) => l.code === settings.catalogLang)?.label ?? 'Inglés';
  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
      <Group title="Idioma del catálogo" summary={langLabel}>
        <Muted style={{ marginBottom: spacing.sm }}>
          Las cartas que añadas se guardan con este idioma. Los idiomas asiáticos pueden tener expansiones incompletas.
        </Muted>
        <ChipRow>
          {LANGUAGES.map((l) => (
            <Chip
              key={l.code}
              label={l.label}
              active={settings.catalogLang === l.code}
              onPress={() => updateSettings({ catalogLang: l.code })}
            />
          ))}
        </ChipRow>
      </Group>

      <Group title="Aspecto" summary={`Menú ${settings.menuSide === 'left' ? 'a la izquierda' : 'a la derecha'} · Inicio a tu gusto`}>
        <Text style={{ color: colors.text, fontWeight: '600', marginBottom: spacing.sm }}>Botón del menú</Text>
        <ChipRow>
          <Chip label="Abajo a la derecha" active={settings.menuSide !== 'left'} onPress={() => updateSettings({ menuSide: undefined })} />
          <Chip label="Abajo a la izquierda" active={settings.menuSide === 'left'} onPress={() => updateSettings({ menuSide: 'left' })} />
        </ChipRow>
        <Button label="Personalizar Inicio" variant="secondary" onPress={() => router.push('/personalizar')} />
      </Group>

      <Group title="Bloqueo con Face ID" summary={lockOn ? 'Activado' : 'Desactivado'}>
        <LockSettings />
      </Group>

      <Group title="Alertas de precio" summary={`Avisar si cambia más de un ${settings.alertThreshold ?? DEFAULT_THRESHOLD} % en una semana`}>
        <Muted style={{ marginBottom: spacing.sm }}>Avisarme si una carta de mi colección sube o baja en una semana más de:</Muted>
        <ChipRow>
          {[5, 10, 15, 25, 50].map((n) => (
            <Chip
              key={n}
              label={`${n} %`}
              active={(settings.alertThreshold ?? DEFAULT_THRESHOLD) === n}
              onPress={() => updateSettings({ alertThreshold: n })}
            />
          ))}
        </ChipRow>
        <PushSettings />
      </Group>

      <Group title="Servidor de precios" summary={settings.priceServer ? 'Conectado' : 'Sin servidor (opcional)'}>
        <Muted style={{ marginBottom: spacing.md }}>
          Tu servidor gratuito de Cloudflare: da precios por idioma, de cartas gradeadas y del sellado en euros, hace más fiable el catálogo
          de One Piece y trae el cambio euro-dólar oficial. La guía (LEEME) explica cómo crearlo.
        </Muted>
        <Field
          label="Dirección del servidor"
          value={server}
          onChangeText={setServer}
          placeholder="https://artdeck-precios.tu-usuario.workers.dev"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <Button label={testing ? 'Comprobando…' : 'Guardar y comprobar'} onPress={onSaveServer} disabled={testing} />
        {test ? <Text style={{ color: test.ok ? colors.positive : colors.negative, marginTop: spacing.md }}>{test.message}</Text> : null}
        {test?.sample ? (
          <Text selectable style={{ color: colors.textMuted, fontSize: 10, marginTop: spacing.sm, fontFamily: 'monospace' }}>
            {test.sample}
          </Text>
        ) : null}
      </Group>

      {settings.priceServer ? (
        <Group title="Inteligencia artificial" summary="Opcional">
          <AiSettings />
        </Group>
      ) : null}

      <Group title="Tarifas de gradeo" summary={`Referencia de ${FEES_DATE}`}>
        <FeeSettings />
      </Group>

      <Group
        title="Tus datos"
        summary={`${collection.length} ${collection.length === 1 ? "carta" : "cartas"} · ${sealed.length} ${sealed.length === 1 ? "sellado" : "sellados"} · ${settings.cloudCode ? 'copia en la nube activa' : 'solo en este móvil'}`}
      >
        <Text style={{ color: colors.text }}>
          {collection.length} entradas en la colección · {wishlist.length} deseos · {transactions.length} movimientos · {sealed.length}{' '}
          productos sellados · {openings?.length ?? 0} aperturas · {submissions?.length ?? 0} envíos a gradear
        </Text>
        <Muted style={{ marginTop: spacing.sm }}>
          Se guardan solo en este dispositivo. Haz una copia de vez en cuando para no perderlos si borras la app.
        </Muted>
        {backupSupported ? (
          <>
            <Button label="Exportar copia de seguridad" onPress={onExport} />
            <Button label="Restaurar desde una copia" variant="secondary" onPress={onImport} />
          </>
        ) : (
          <Muted style={{ marginTop: spacing.sm }}>Las copias de seguridad están disponibles en la versión web.</Muted>
        )}
        {msg ? <Text style={{ color: msg.ok ? colors.positive : colors.negative, marginTop: spacing.md }}>{msg.text}</Text> : null}
        {backupSupported ? <CloudBackup /> : null}
        <Button label="📄 Informe para el seguro (PDF)" variant="secondary" onPress={() => router.push('/informe-seguro')} />
      </Group>

      <Group title="Sobre los precios">
        <Muted>
          Pokémon: catálogo y precios de TCGdex (tcgdex.dev), con datos de Cardmarket y TCGplayer actualizados a diario. One Piece:
          optcgapi.com, con precios de mercado de TCGplayer pasados a euros. Sellado: guía de precios pública de Cardmarket (en euros) y
          TCGplayer vía tcgcsv.com. El precio por estado es una estimación de ArtDeck a partir de la tendencia. El lector del escáner es
          Tesseract.js y el de códigos de barras ZXing; los dos funcionan dentro de tu móvil. Los PDF se crean con jsPDF.
        </Muted>
      </Group>
      <Muted style={{ marginTop: spacing.xl, textAlign: 'center' }}>ArtDeck · versión 1.5</Muted>
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';

function AiSettings() {
  const { settings, updateSettings } = useStore();
  const [status, setStatus] = useState<AiStatus | null>(null);
  useEffect(() => {
    aiStatus().then(setStatus);
  }, [settings.priceServer]);
  if (!status) return null;
  const any = status.cloudflare || status.claude;
  const current = pickProvider(status, settings.aiProvider);
  return (
    <>
      <View>
        {any ? (
          <>
            <Muted style={{ marginBottom: spacing.sm }}>
              Tu servidor tiene IA: verás «Segunda opinión con IA» en el pregradeo y «Pregunta al analista» en Mercado. Elige cuál usar:
            </Muted>
            <ChipRow>
              {(['cloudflare', 'claude'] as AiProvider[])
                .filter((p) => status[p])
                .map((p) => (
                  <Chip key={p} label={PROVIDER_LABEL[p]} active={current === p} onPress={() => updateSettings({ aiProvider: p })} />
                ))}
            </ChipRow>
          </>
        ) : (
          <Muted>
            Tu servidor no tiene IA activada. Es opcional: la app funciona igual. La guía (LEEME) explica cómo activar la IA gratuita de
            Cloudflare o tu clave de Claude.
          </Muted>
        )}
      </View>
    </>
  );
}

function FeeSettings() {
  const { settings, updateSettings } = useStore();
  const fees = settings.gradingFees ?? {};
  const setFee = (c: string, text: string) => {
    const v = parseFloat(text.replace(',', '.'));
    const next = { ...fees };
    if (Number.isFinite(v) && v >= 0) next[c] = v;
    else delete next[c];
    updateSettings({ gradingFees: Object.keys(next).length ? next : undefined });
  };
  return (
    <>
      <View>
        <Muted>
          Para decidir si compensa gradear, ArtDeck resta lo que cuesta cada empresa más el envío. Las de referencia son de {FEES_DATE};
          cambian a menudo, así que pon las tuyas si las sabes.
        </Muted>
        {(
          <View style={{ marginTop: spacing.md }}>
            {GRADING_COMPANIES.map((c) => (
              <View key={c} style={{ marginBottom: spacing.sm }}>
                <NumberField
                  label={`${c} · € por carta (referencia ${DEFAULT_FEES[c].fee} €, ${DEFAULT_FEES[c].tier})`}
                  value={fees[c]}
                  onCommit={(t) => setFee(c, t)}
                  placeholder={String(DEFAULT_FEES[c].fee)}
                />
              </View>
            ))}
            <NumberField
              label={`Envío y seguro por carta (referencia ${DEFAULT_SHIPPING} €)`}
              value={settings.gradingShipping}
              onCommit={(t) => {
                const v = parseFloat(t.replace(',', '.'));
                updateSettings({ gradingShipping: Number.isFinite(v) && v >= 0 ? v : undefined });
              }}
              placeholder={String(DEFAULT_SHIPPING)}
            />
            <Muted style={{ fontSize: 11 }}>Déjalo vacío para usar la tarifa de referencia.</Muted>
          </View>
        )}
      </View>
    </>
  );
}
