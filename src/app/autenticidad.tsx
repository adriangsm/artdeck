import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';
import { ScrollView } from 'react-native';
import { Button, Card, Muted, SectionTitle, styles } from '@/components/ui';
import { aiAuthenticity, aiStatus, composeForAi, pickProvider, PROVIDER_LABEL, type AiAuth, type AiProvider } from '@/lib/ai';
import { loadPixels } from '@/lib/artIndex';
import { checkAuthenticity, MANUAL_TESTS, type AuthResult, type CheckState } from '@/lib/authenticity';
import { loadPhoto, pickImage, previewUrl } from '@/lib/imageInput';
import { isOnePiece } from '@/lib/onepiece';
import { takeScanPhoto } from '@/lib/photoHandoff';
import { useStore } from '@/lib/store';
import { imageUrl } from '@/lib/tcgdex';
import { colors, radius, spacing } from '@/lib/theme';

const ICON: Record<CheckState, string> = { ok: '✅', revisar: '🟡', mal: '🔴', sinDatos: '⚪' };
const OVERALL = {
  normal: { icon: '✅', title: 'No veo nada raro', detail: 'Lo que se puede ver en la foto encaja con la carta oficial.' },
  revisar: {
    icon: '🟡',
    title: 'Hay cosas que revisar',
    detail: 'No significa que sea falsa: mira de cerca lo marcado y haz las pruebas de abajo.',
  },
  sospechosa: {
    icon: '🔴',
    title: 'Desconfía',
    detail: 'Hay diferencias claras con la oficial. Revísala en persona antes de pagar o gradear.',
  },
  sinDatos: { icon: '⚪', title: 'No se puede comparar', detail: 'Haz las pruebas de abajo con la carta en la mano.' },
};
const AI_TEXT: Record<AiAuth['veredicto'], string> = {
  normal: '✅ Parece normal',
  revisar: '🟡 Conviene revisarla',
  sospechosa: '🔴 Parece sospechosa',
  no_se: '⚪ No lo puede saber por la foto',
};

/** Imagen (con CORS) a data URL JPEG, para enviarla a la IA. */
async function officialDataUrl(url: string): Promise<string> {
  const px = await loadPixels(url);
  const c = document.createElement('canvas');
  c.width = px.width;
  c.height = px.height;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px.data), px.width, px.height), 0, 0);
  return c.toDataURL('image/jpeg', 0.9);
}

export default function AuthenticityScreen() {
  const {
    lang = 'en',
    cardId = '',
    name = '',
    image,
  } = useLocalSearchParams<{ lang?: string; cardId?: string; name?: string; image?: string }>();
  const { settings } = useStore();
  const [front, setFront] = useState<HTMLCanvasElement | null>(() => (cardId ? takeScanPhoto(cardId) : null));
  const [back, setBack] = useState<HTMLCanvasElement | null>(null);
  const [result, setResult] = useState<AuthResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [provider, setProvider] = useState<AiProvider | null>(null);
  const [ai, setAi] = useState<{ loading?: boolean; r?: AiAuth; error?: string }>({});
  const official = imageUrl(image, 'high');
  const pokemon = !isOnePiece(cardId);

  useEffect(() => {
    if (!settings.priceServer) return;
    aiStatus()
      .then((s) => setProvider(pickProvider(s, settings.aiProvider)))
      .catch(() => {});
  }, [settings.priceServer, settings.aiProvider]);

  useEffect(() => {
    if (!front) return;
    setBusy(true);
    setResult(null);
    checkAuthenticity(front, official, back ?? undefined, pokemon)
      .then(setResult)
      .catch(() => setResult(null))
      .finally(() => setBusy(false));
  }, [front, back, official, pokemon]);

  async function take(side: 'front' | 'back') {
    const file = await pickImage(true);
    if (!file) return;
    const photo = await loadPhoto(file, 2000);
    if (side === 'front') setFront(photo);
    else setBack(photo);
    setAi({});
  }

  async function askAi() {
    if (!provider || !front || !official) return;
    setAi({ loading: true });
    try {
      const r = await aiAuthenticity(provider, await officialDataUrl(official), composeForAi(front, back ?? undefined), name);
      setAi({ r });
    } catch (e) {
      setAi({ error: e instanceof Error ? e.message : 'No se pudo consultar' });
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Card>
        <Text style={styles.rowTitle}>{name || 'Tu carta'}</Text>
        <Muted style={{ marginTop: 4 }}>
          Compara tu foto con la imagen oficial. Es solo una orientación: una foto nunca confirma si una carta es auténtica.
        </Muted>
        <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.md }}>
          {official ? <Photo uri={official} label="Oficial" /> : null}
          {front ? <Photo uri={previewUrl(front, 400)} label="Tu foto" /> : null}
          {back ? <Photo uri={previewUrl(back, 400)} label="Reverso" /> : null}
        </View>
        <Button label={front ? 'Repetir foto de delante' : '📷 Foto de delante'} onPress={() => take('front')} />
        {pokemon ? (
          <Button
            label={back ? 'Repetir foto del reverso' : 'Foto del reverso (recomendada)'}
            variant="secondary"
            onPress={() => take('back')}
          />
        ) : null}
        <Muted style={{ fontSize: 11 }}>De frente, con luz blanca y sin reflejos. Mejor sin funda.</Muted>
      </Card>

      {busy ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.lg }} /> : null}
      {result ? (
        <>
          <Card style={{ marginTop: spacing.md }}>
            <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>
              {OVERALL[result.overall].icon} {OVERALL[result.overall].title}
            </Text>
            <Muted style={{ marginTop: 4 }}>{OVERALL[result.overall].detail}</Muted>
          </Card>
          {result.checks.map((c) => (
            <Card key={c.id} style={{ marginTop: spacing.sm }}>
              <Text style={styles.rowTitle}>
                {ICON[c.state]} {c.title}
              </Text>
              <Muted style={{ marginTop: 2 }}>{c.detail}</Muted>
            </Card>
          ))}
        </>
      ) : null}

      {provider && front && official ? (
        <Card style={{ marginTop: spacing.md }}>
          <Text style={styles.rowTitle}>🤖 Segunda opinión con IA</Text>
          <Muted style={{ fontSize: 11 }}>{PROVIDER_LABEL[provider]} · mira tipografía, colores, símbolos y reverso.</Muted>
          {ai.r ? (
            <>
              <Text style={{ color: colors.text, fontWeight: '800', marginTop: spacing.sm }}>{AI_TEXT[ai.r.veredicto]}</Text>
              {ai.r.senales.map((s, i) => (
                <Muted key={i} style={{ marginTop: 2 }}>
                  • {s}
                </Muted>
              ))}
              {ai.r.consejo ? <Text style={{ color: colors.text, marginTop: spacing.sm }}>{ai.r.consejo}</Text> : null}
            </>
          ) : null}
          {ai.loading ? <ActivityIndicator color={colors.accent} /> : null}
          {ai.error ? <Text style={{ color: colors.negative }}>{ai.error}</Text> : null}
          <Button label={ai.r ? 'Volver a preguntar' : 'Preguntar a la IA'} variant="secondary" onPress={askAi} disabled={ai.loading} />
        </Card>
      ) : null}

      <SectionTitle>Pruebas con la carta en la mano</SectionTitle>
      {MANUAL_TESTS.map((t, i) => (
        <Muted key={i} style={{ marginBottom: spacing.sm }}>
          {i + 1}. {t}
        </Muted>
      ))}
      <Muted style={{ fontSize: 11 }}>Si es una carta cara, cómprala gradeada o en una tienda con garantía.</Muted>
    </ScrollView>
  );
}

function Photo({ uri, label }: { uri: string; label: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Image
        source={{ uri }}
        style={{ width: 90, height: 125, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt }}
        resizeMode="contain"
      />
      <Muted style={{ fontSize: 11 }}>{label}</Muted>
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
