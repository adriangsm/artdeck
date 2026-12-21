import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Platform, Pressable, Text, View } from 'react-native';
import { Button, Card, CardThumb, Chip, ChipRow, EmptyState, Muted, styles } from '@/components/ui';
import { estimatePrice, eur, round2 } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { languageLabel } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';
import type { CollectionItem } from '@/lib/types';
import { cardKey, useCardDetails } from '@/lib/useCardDetails';

type Sort = 'recientes' | 'valor' | 'nombre';

function confirm(msg: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (globalThis.confirm?.(msg)) onYes();
    return;
  }
  Alert.alert(msg, undefined, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Quitar', style: 'destructive', onPress: onYes },
  ]);
}

export default function CollectionScreen() {
  const { collection, removeFromCollection } = useStore();
  const { details, loading } = useCardDetails(collection);
  const [sort, setSort] = useState<Sort>('recientes');

  const valueOf = (c: CollectionItem) => estimatePrice(details[cardKey(c.lang, c.cardId)], c.finish, c.condition);

  const totals = useMemo(() => {
    let value = 0;
    let invested = 0;
    let copies = 0;
    for (const c of collection) {
      copies += c.quantity;
      value += (valueOf(c) ?? 0) * c.quantity;
      invested += (c.purchasePrice ?? 0) * c.quantity;
    }
    return { value: round2(value), invested: round2(invested), copies };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collection, details]);

  const sorted = useMemo(() => {
    const list = [...collection];
    if (sort === 'valor') list.sort((a, b) => (valueOf(b) ?? 0) - (valueOf(a) ?? 0));
    if (sort === 'nombre') list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collection, details, sort]);

  if (collection.length === 0) {
    return (
      <View style={styles.screen}>
        <EmptyState
          title="Tu colección está vacía"
          hint="Escanea una carta con la cámara o búscala en el Catálogo y pulsa «Añadir a mi colección»."
        />
        <View style={{ padding: spacing.lg }}>
          <Button label="📷 Escanear una carta" onPress={() => router.push('/escanear')} />
        </View>
      </View>
    );
  }

  const pl = totals.value - totals.invested;

  return (
    <View style={styles.screen}>
      <FlatList
        data={sorted}
        keyExtractor={(c) => c.id}
        ListHeaderComponent={
          <View style={{ padding: spacing.lg }}>
            <Card>
              <Muted>Valor estimado {loading ? '(calculando…)' : ''}</Muted>
              <Text style={{ color: colors.text, fontSize: 30, fontWeight: '800' }}>{eur(totals.value)}</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm }}>
                <Muted>{totals.copies} cartas</Muted>
                <Muted>Invertido {eur(totals.invested)}</Muted>
                {totals.invested > 0 ? (
                  <Text style={{ color: pl >= 0 ? colors.positive : colors.negative, fontWeight: '700' }}>
                    {pl >= 0 ? '+' : ''}
                    {eur(round2(pl))}
                  </Text>
                ) : null}
              </View>
            </Card>
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Button label="📷 Escanear" variant="secondary" onPress={() => router.push('/escanear')} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="🔍 Pregradear" variant="secondary" onPress={() => router.push('/pregradeo')} />
              </View>
            </View>
            <View style={{ height: spacing.md }} />
            <ChipRow>
              <Chip label="Recientes" active={sort === 'recientes'} onPress={() => setSort('recientes')} />
              <Chip label="Más valiosas" active={sort === 'valor'} onPress={() => setSort('valor')} />
              <Chip label="Nombre" active={sort === 'nombre'} onPress={() => setSort('nombre')} />
            </ChipRow>
          </View>
        }
        renderItem={({ item }) => {
          const v = valueOf(item);
          return (
            <Pressable
              style={styles.row}
              onPress={() => router.push(`/card/${item.lang}/${item.cardId}`)}
              onLongPress={() => confirm(`¿Quitar ${item.name} de tu colección?`, () => removeFromCollection(item.id))}
            >
              <CardThumb image={item.image} width={48} number={item.localId} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {item.name}
                </Text>
                <Muted>
                  {item.setName} · {item.localId} · {languageLabel(item.lang)}
                </Muted>
                <Muted>
                  {item.condition} · {item.finish} · x{item.quantity}
                  {item.purchasePrice !== undefined ? ` · pagado ${eur(item.purchasePrice)}` : ''}
                </Muted>
                {item.pregrade ? (
                  <Muted style={{ color: colors.accent }}>
                    Pregradeo: PSA {item.pregrade.grades.PSA?.replace(/\D*(\d+).*/, '$1') ?? '?'}
                  </Muted>
                ) : null}
              </View>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{eur(v)}</Text>
            </Pressable>
          );
        }}
        ListFooterComponent={<Muted style={{ textAlign: 'center', padding: spacing.lg }}>Mantén pulsada una carta para quitarla.</Muted>}
      />
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
