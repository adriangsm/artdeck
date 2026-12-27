import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { PregradeListShort } from '@/components/PregradeList';
import { Card, Muted, SectionTitle, styles } from '@/components/ui';
import { colors, radius, spacing } from '@/lib/theme';
import { useStore } from '@/lib/store';

export default function GradeHubScreen() {
  const { submissions } = useStore();
  const sent = (submissions ?? []).filter((x) => x.status !== 'devuelto').length;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
      <Big
        icon="📷"
        title="Escanear y pregradear"
        text="Haz una foto: ArtDeck reconoce la carta exacta y después mides su estado. Al final ves la nota estimada en cada empresa y cuánto vale con esa nota."
        onPress={() => router.push({ pathname: '/escanear', params: { modo: 'gradear' } })}
        primary
      />
      <Big
        icon="🔍"
        title="Pregradear sin escanear"
        text="Si ya sabes qué carta es o solo quieres medir el centrado."
        onPress={() => router.push('/pregradeo')}
      />

      <Big
        icon="📦"
        title="Mis envíos a gradear"
        text={sent ? `${sent} en curso: mira por dónde va cada uno y cuándo debería volver.` : 'Apunta lo que mandas a PSA, Beckett, CGC… y sigue cada envío hasta que vuelva.'}
        onPress={() => router.push('/gradeos')}
      />

      <SectionTitle>Tus pregradeos</SectionTitle>
      <PregradeListShort />

      <Card style={{ marginTop: spacing.lg }}>
        <Muted>
          El pregradeo es una estimación: mide el centrado sobre tu foto, comprueba la calidad de las fotos y aplica los criterios públicos
          de cada empresa. Si activas la IA en tu servidor, además revisa esquinas, bordes y superficie zona por zona.
        </Muted>
      </Card>
    </ScrollView>
  );
}

function Big({
  icon,
  title,
  text,
  onPress,
  primary,
}: {
  icon: string;
  title: string;
  text: string;
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: spacing.md,
        padding: spacing.lg,
        borderRadius: radius.lg,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: primary ? colors.accent : colors.border,
        backgroundColor: primary ? 'rgba(245,197,66,0.10)' : colors.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ fontSize: 28 }}>{icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, primary && { color: colors.accent }]}>{title}</Text>
        <Muted style={{ marginTop: 4 }}>{text}</Muted>
      </View>
    </Pressable>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
