import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { Button, Card, Chip, ChipRow, Field, Muted, SectionTitle, styles } from '@/components/ui';
import { backupSupported, exportBackup, pickBackup } from '@/lib/backup';
import { DEFAULT_THRESHOLD, useAlerts } from '@/lib/alerts';
import { aiStatus, pickProvider, PROVIDER_LABEL, type AiProvider, type AiStatus } from '@/lib/ai';
import { testServer } from '@/lib/marketData';
import { useStore } from '@/lib/store';
import { LANGUAGES } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';

export default function SettingsScreen() {
  const { settings, updateSettings, collection, wishlist, transactions, replaceAll, sealed } = useStore();
  const { history, mergeHistory } = useAlerts();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [server, setServer] = useState(settings.priceServer ?? '');
  const [test, setTest] = useState<{ ok: boolean; message: string; sample?: string } | null>(null);
  const [testing, setTesting] = useState(false);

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
    const r = await exportBackup({ collection, wishlist, transactions, sealed, settings }, history);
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

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}>
      <SectionTitle>Idioma del catálogo</SectionTitle>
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

      <SectionTitle>Alertas de precio</SectionTitle>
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

      <SectionTitle>Servidor de precios</SectionTitle>
      <Card>
        <Muted style={{ marginBottom: spacing.md }}>
          Tu servidor gratuito de Cloudflare: da precios por idioma y de cartas gradeadas, hace más fiable el catálogo de One Piece y las
          imágenes de respaldo, y trae el cambio euro-dólar oficial. La guía (LEEME) explica cómo crearlo.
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
      </Card>

      {settings.priceServer ? <AiSettings /> : null}

      <SectionTitle>Tus datos</SectionTitle>
      <Card>
        <Text style={{ color: colors.text }}>
          {collection.length} entradas en la colección · {wishlist.length} deseos · {transactions.length} movimientos · {sealed.length}{' '}
          productos sellados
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
      </Card>

      <SectionTitle>Sobre los precios</SectionTitle>
      <Muted>
        Pokémon: catálogo y precios de TCGdex (tcgdex.dev), con datos de Cardmarket y TCGplayer actualizados a diario. One Piece:
        optcgapi.com, con precios de mercado de TCGplayer pasados a euros. El precio por estado es una estimación de ArtDeck a partir de la
        tendencia. El lector del escáner es Tesseract.js y funciona dentro de tu móvil.
      </Muted>
      <Muted style={{ marginTop: spacing.xl, textAlign: 'center' }}>ArtDeck · versión 1.1</Muted>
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
      <SectionTitle>Inteligencia artificial (opcional)</SectionTitle>
      <Card>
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
      </Card>
    </>
  );
}
