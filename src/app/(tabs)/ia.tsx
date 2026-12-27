import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Card, Muted, SectionTitle, styles } from '@/components/ui';
import { aiStatus, pickProvider, PROVIDER_LABEL, type AiProvider } from '@/lib/ai';
import { loadChat } from '@/lib/assistant';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/lib/theme';

/** Pestaña IA: todo lo que usa inteligencia artificial, en un sitio. */
export default function AiHub() {
  const { settings } = useStore();
  const [provider, setProvider] = useState<AiProvider | null | undefined>(undefined);
  const last = loadChat()
    .filter((m) => m.rol === 'usuario')
    .slice(-1)[0];

  useEffect(() => {
    if (!settings.priceServer) return setProvider(null);
    aiStatus()
      .then((s) => setProvider(pickProvider(s, settings.aiProvider)))
      .catch(() => setProvider(null));
  }, [settings.priceServer, settings.aiProvider]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
      <Card>
        <Text style={styles.rowTitle}>{provider ? `✨ IA activada · ${PROVIDER_LABEL[provider]}` : '✨ Inteligencia artificial'}</Text>
        <Muted style={{ marginTop: 4 }}>
          {provider === null
            ? 'Tu servidor aún no tiene IA. Es gratis con Cloudflare (paso D de la guía). Lo marcado con ⚡ funciona también sin IA.'
            : 'Todo es orientativo: la IA puede equivocarse y no es asesoramiento financiero. Tus datos personales no se envían.'}
        </Muted>
      </Card>

      <Tile
        icon="🤖"
        title="Asistente de tu colección"
        text={last ? `Última pregunta: «${last.texto.slice(0, 70)}»` : 'Pregúntale qué vender, qué te falta, cuánto has ganado…'}
        onPress={() => router.push('/asistente')}
        primary
        needsAi
        provider={provider}
      />
      <Tile
        icon="📊"
        title="Tu semana"
        text="Qué ha subido, qué ha bajado y qué vigilar, con análisis de la IA."
        onPress={() => router.push('/informe')}
      />
      <Tile
        icon="🔍"
        title="Pregradeo con segunda opinión"
        text="Fotos de la carta, nota por empresa y la IA marcando defectos zona por zona."
        onPress={() => router.push({ pathname: '/escanear', params: { modo: 'gradear' } })}
      />
      <Tile
        icon="🛡️"
        title="¿Es auténtica?"
        text="Escanea la carta y compárala con la oficial (con opinión de la IA si la tienes)."
        onPress={() => router.push('/escanear')}
      />
      <Tile icon="🏷️" title="¿Es buena oferta?" text="Mira si el precio que te piden compensa." onPress={() => router.push('/oferta')} />
      <Tile
        icon="📷"
        title="Escáner con ayuda de la IA"
        text="Si el escáner duda, le enseña la foto a la IA para identificar la carta."
        onPress={() => router.push('/escaner')}
      />

      <SectionTitle>Cómo funciona</SectionTitle>
      <Muted>
        La IA vive en tu servidor de Cloudflare: la gratuita (Gemma 4, con un límite diario) o Claude con tu clave. La app solo le envía las
        fotos y el resumen de cartas y precios que hace falta para cada pregunta. ⚡ = funciona también sin IA.
      </Muted>
    </ScrollView>
  );
}

function Tile({
  icon,
  title,
  text,
  onPress,
  primary,
  needsAi,
  provider,
}: {
  icon: string;
  title: string;
  text: string;
  onPress: () => void;
  primary?: boolean;
  needsAi?: boolean;
  provider?: AiProvider | null;
}) {
  const off = needsAi && provider === null;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: spacing.md,
        padding: spacing.lg,
        borderRadius: radius.lg,
        marginTop: spacing.md,
        borderWidth: 1,
        borderColor: primary ? colors.accent : colors.border,
        backgroundColor: primary ? 'rgba(245,197,66,0.10)' : colors.surface,
        opacity: pressed ? 0.7 : off ? 0.6 : 1,
      })}
    >
      <Text style={{ fontSize: 28 }}>{icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, primary && { color: colors.accent }]}>
          {title}
          {needsAi ? '' : ' ⚡'}
        </Text>
        <Muted style={{ marginTop: 4 }}>{off ? 'Necesita la IA de tu servidor (paso D de la guía).' : text}</Muted>
      </View>
    </Pressable>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
