import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Card, CardThumb, Muted, SectionTitle, styles } from '@/components/ui';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/lib/theme';

export default function GradeHubScreen() {
  const { collection } = useStore();
  const graded = collection.filter((c) => c.pregrade).sort((a, b) => (b.pregrade!.date > a.pregrade!.date ? 1 : -1));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Big
        icon="📷"
        title="Escanear y pregradear"
        text="Haz una foto: ArtDeck reconoce la carta exacta y después mides su estado. Al final ves la nota estimada en cada empresa y cuánto vale con esa nota."
        onPress={() => router.push({ pathname: '/escanear', params: { modo: 'gradear' } })}
        primary
      />
      <Big
        icon="➕"
        title="Solo escanear para añadir a la colección"
        text="Para meter cartas rápido, una detrás de otra."
        onPress={() => router.push('/escanear')}
      />
      <Big
        icon="🔍"
        title="Pregradear sin escanear"
        text="Si ya sabes qué carta es o solo quieres medir el centrado."
        onPress={() => router.push('/pregradeo')}
      />

      <SectionTitle>Tus pregradeos</SectionTitle>
      {graded.length === 0 ? (
        <Muted>Cuando pregradees una carta de tu colección y la guardes, aparecerá aquí.</Muted>
      ) : (
        graded.map((c) => (
          <Pressable key={c.id} style={[styles.row, { paddingHorizontal: 0 }]} onPress={() => router.push(`/card/${c.lang}/${c.cardId}`)}>
            <CardThumb image={c.image} width={40} name={c.name} number={c.localId} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {c.name}
              </Text>
              <Muted>
                Centrado {c.pregrade!.front}
                {c.pregrade!.back ? ` · detrás ${c.pregrade!.back}` : ''} · {new Date(c.pregrade!.date).toLocaleDateString('es-ES')}
              </Muted>
              <Muted style={{ color: colors.accent }}>
                {Object.entries(c.pregrade!.grades)
                  .map(([k, v]) => `${k} ${v.replace(/^\D*(\d+(\.5)?)$/, '$1')}`)
                  .join(' · ')}
              </Muted>
            </View>
          </Pressable>
        ))
      )}

      <Card style={{ marginTop: spacing.lg }}>
        <Muted>
          El pregradeo es una estimación: mide el centrado sobre tu foto y aplica los criterios públicos de cada empresa. Si activas la IA
          en tu servidor, además revisa esquinas, bordes y superficie en la foto.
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
