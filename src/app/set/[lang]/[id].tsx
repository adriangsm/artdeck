import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { CardThumb, Chip, ChipRow, EmptyState, Loading, Muted, styles } from '@/components/ui';
import { useStore } from '@/lib/store';
import { getSet, type SetDetail } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';

export default function SetScreen() {
  const { lang, id } = useLocalSearchParams<{ lang: string; id: string }>();
  const { collection } = useStore();
  const [set, setSet] = useState<SetDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'todas' | 'tengo' | 'faltan'>('todas');

  useEffect(() => {
    getSet(lang, id).then(setSet, (e: Error) => setError(e.message));
  }, [lang, id]);

  const owned = useMemo(
    () => new Set(collection.filter((c) => c.lang === lang).map((c) => c.cardId)),
    [collection, lang],
  );

  if (error) return <EmptyState title="No se pudo cargar la expansión" hint={error} />;
  if (!set) return <Loading />;

  const cards = set.cards.filter((c) =>
    filter === 'todas' ? true : filter === 'tengo' ? owned.has(c.id) : !owned.has(c.id),
  );
  const ownedCount = set.cards.filter((c) => owned.has(c.id)).length;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: set.name }} />
      <View style={{ padding: spacing.lg, paddingBottom: 0 }}>
        <Muted>
          {set.serie?.name ? `${set.serie.name} · ` : ''}
          {set.releaseDate ?? ''} · tienes {ownedCount}/{set.cards.length}
        </Muted>
        <View style={{ height: spacing.sm }} />
        <ChipRow>
          <Chip label="Todas" active={filter === 'todas'} onPress={() => setFilter('todas')} />
          <Chip label="Las tengo" active={filter === 'tengo'} onPress={() => setFilter('tengo')} />
          <Chip label="Me faltan" active={filter === 'faltan'} onPress={() => setFilter('faltan')} />
        </ChipRow>
      </View>
      <FlatList
        data={cards}
        keyExtractor={(c) => c.id}
        numColumns={3}
        contentContainerStyle={{ padding: spacing.md }}
        renderItem={({ item }) => (
          <Pressable style={{ flex: 1 / 3, padding: spacing.xs }} onPress={() => router.push(`/card/${lang}/${item.id}`)}>
            <View style={{ opacity: filter === 'todas' && !owned.has(item.id) && ownedCount > 0 ? 0.55 : 1 }}>
              <CardThumb image={item.image} width={105} />
            </View>
            <Text numberOfLines={1} style={[styles.muted, { marginTop: 4, color: owned.has(item.id) ? colors.accent : colors.textMuted }]}>
              {item.localId} · {item.name}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}
