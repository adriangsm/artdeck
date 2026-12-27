import { Stack } from 'expo-router';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { Button, Muted, SectionTitle, styles } from '@/components/ui';
import { DEFAULT_SHORTCUTS, HOME_BLOCKS, homeLayout, SHORTCUTS } from '@/lib/home';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/lib/theme';

/** Inicio a tu gusto: atajos (hasta 8) y bloques (cuáles ves y en qué orden). */
export default function CustomizeHome() {
  const { settings, updateSettings } = useStore();
  const { order, hidden, shortcuts } = homeLayout(settings);
  const save = (patch: Partial<{ order: string[]; hidden: string[]; shortcuts: string[] }>) =>
    updateSettings({ home: { order, hidden: [...hidden], shortcuts, ...patch } });

  const move = (id: string, dir: -1 | 1) => {
    const i = order.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    save({ order: next });
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: 'Personalizar Inicio' }} />
      <SectionTitle>Atajos</SectionTitle>
      <Muted style={{ marginBottom: spacing.sm }}>Toca para ponerlos o quitarlos (hasta 8). Todo lo demás sigue en el menú y en el buscador.</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
        {SHORTCUTS.map((s) => {
          const on = shortcuts.includes(s.id);
          return (
            <View key={s.id} style={{ width: '25%', padding: 4 }}>
              <Pressable
                onPress={() => save({ shortcuts: on ? shortcuts.filter((x) => x !== s.id) : shortcuts.length < 8 ? [...shortcuts, s.id] : shortcuts })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={s.label}
                style={{
                  alignItems: 'center',
                  paddingVertical: spacing.md,
                  borderRadius: radius.md,
                  backgroundColor: on ? 'rgba(245,197,66,0.14)' : colors.surface,
                  borderWidth: 1,
                  borderColor: on ? colors.accent : colors.border,
                }}
              >
                <Text style={{ fontSize: 22 }}>{s.icon}</Text>
                <Text numberOfLines={1} style={{ color: on ? colors.accent : colors.text, fontSize: 12, marginTop: 4, fontWeight: '600' }}>
                  {s.label}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      <SectionTitle>Bloques</SectionTitle>
      <Muted style={{ marginBottom: spacing.sm }}>Elige cuáles ves y súbelos o bájalos. El valor de tu colección siempre va arriba.</Muted>
      {order.map((id, i) => {
        const b = HOME_BLOCKS.find((x) => x.id === id)!;
        return (
          <View key={id} style={[styles.row, { paddingHorizontal: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, hidden.has(id) && { color: colors.textMuted }]}>{b.label}</Text>
              <Muted>{b.hint}</Muted>
            </View>
            <Pressable onPress={() => move(id, -1)} disabled={i === 0} accessibilityLabel={`Subir ${b.label}`} hitSlop={6} style={{ padding: 8, opacity: i === 0 ? 0.3 : 1 }}>
              <Text style={{ color: colors.text, fontSize: 18 }}>↑</Text>
            </Pressable>
            <Pressable
              onPress={() => move(id, 1)}
              disabled={i === order.length - 1}
              accessibilityLabel={`Bajar ${b.label}`}
              hitSlop={6}
              style={{ padding: 8, opacity: i === order.length - 1 ? 0.3 : 1 }}
            >
              <Text style={{ color: colors.text, fontSize: 18 }}>↓</Text>
            </Pressable>
            <Switch
              value={!hidden.has(id)}
              onValueChange={(v) => save({ hidden: v ? [...hidden].filter((x) => x !== id) : [...hidden, id] })}
              trackColor={{ true: colors.accent, false: colors.surfaceAlt }}
              accessibilityLabel={`Ver ${b.label}`}
            />
          </View>
        );
      })}

      <View style={{ marginTop: spacing.xl }}>
        <Button label="Volver a como venía" variant="secondary" onPress={() => updateSettings({ home: { order: [], hidden: [], shortcuts: DEFAULT_SHORTCUTS } })} />
      </View>
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
