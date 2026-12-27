import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { parseAmount } from '@/components/NumberField';
import { Button, Card, Chip, ChipRow, EmptyState, Field, Muted, styles } from '@/components/ui';
import { openingBalance, openingsSummary, pulledValue } from '@/lib/openings';
import { eur } from '@/lib/pricing';
import { packsIn } from '@/lib/sealedPrices';
import { useStore } from '@/lib/store';
import { colors, spacing } from '@/lib/theme';
import type { SealedItem } from '@/lib/types';

/** Diario de aperturas: lo que abres, lo que te cuesta y lo que te sale. */
export default function OpeningsScreen() {
  const { openings = [], sealed = [], addOpening, updateSealed, removeSealed, settings } = useStore();
  const { desde } = useLocalSearchParams<{ desde?: string }>();
  const preset = desde ? sealed.find((x) => x.id === desde && !x.wanted) : undefined;
  const [creating, setCreating] = useState(!!preset);
  const sum = openingsSummary(openings);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Diario de aperturas' }} />
      {openings.length ? (
        <Card>
          <Muted>{sum.balance >= 0 ? 'Vas ganando' : 'Vas perdiendo'}</Muted>
          <Text style={{ color: sum.balance >= 0 ? colors.positive : colors.negative, fontSize: 28, fontWeight: '800' }}>
            {sum.balance >= 0 ? '+' : ''}
            {eur(sum.balance)}
          </Text>
          <Muted>
            {sum.count} apertura(s) · gastado {eur(sum.spent)} · te ha salido {eur(sum.got)}
          </Muted>
          {sum.best ? (
            <Text style={{ color: colors.text, marginTop: spacing.sm }}>
              ⭐ Tu mejor carta: {sum.best.name} ({eur(sum.best.value)})
            </Text>
          ) : null}
        </Card>
      ) : null}

      <View style={{ marginTop: spacing.md }}>
        {creating ? (
          <NewOpening
            sealed={sealed.filter((s) => !s.wanted && s.quantity > 0)}
            defaultGame={settings.game === 'onepiece' ? 'onepiece' : 'pokemon'}
            preset={preset}
            onCancel={() => setCreating(false)}
            onCreate={(o, fromSealed, units) => {
              const id = addOpening(o);
              // Lo abierto deja de estar en tu sellado.
              if (fromSealed) {
                if (fromSealed.quantity > units) updateSealed(fromSealed.id, { quantity: fromSealed.quantity - units });
                else removeSealed(fromSealed.id);
              }
              setCreating(false);
              router.push(`/aperturas/${id}`);
            }}
          />
        ) : (
          <Button label="+ He abierto algo" onPress={() => setCreating(true)} />
        )}
      </View>

      {openings.length === 0 && !creating ? (
        <EmptyState
          title="Aún no has apuntado ninguna apertura"
          hint="Cuando abras una caja, un ETB o unos sobres, apúntalo: verás si has ganado o perdido y cuál ha sido tu mejor carta."
        />
      ) : null}

      {openings.map((o) => {
        const bal = openingBalance(o);
        return (
          <Pressable key={o.id} style={[styles.row, { paddingHorizontal: 0 }]} onPress={() => router.push(`/aperturas/${o.id}`)}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{o.productName}</Text>
              <Muted>
                {o.date.slice(0, 10).split('-').reverse().join('/')} · {o.pulls.length} carta(s) apuntada(s) · {eur(pulledValue(o))}
              </Muted>
            </View>
            {bal !== undefined ? (
              <Text style={{ color: bal >= 0 ? colors.positive : colors.negative, fontWeight: '700' }}>
                {bal >= 0 ? '+' : ''}
                {eur(bal)}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function NewOpening({
  sealed,
  defaultGame,
  preset,
  onCreate,
  onCancel,
}: {
  sealed: SealedItem[];
  preset?: SealedItem;
  defaultGame: 'pokemon' | 'onepiece';
  onCreate: (o: Parameters<ReturnType<typeof useStore>['addOpening']>[0], fromSealed: SealedItem | undefined, units: number) => void;
  onCancel: () => void;
}) {
  const presetCost = preset ? (preset.purchasePrice ?? preset.marketPrice) : undefined;
  const [from, setFrom] = useState<SealedItem | undefined>(preset);
  const [name, setName] = useState(preset?.name ?? '');
  const [units, setUnits] = useState('1');
  const [cost, setCost] = useState(presetCost !== undefined ? String(presetCost).replace('.', ',') : '');
  const [game, setGame] = useState<'pokemon' | 'onepiece'>(preset?.game ?? defaultGame);

  const choose = (s: SealedItem | undefined) => {
    setFrom(s);
    if (s) {
      setName(s.name);
      setGame(s.game);
      const unit = s.purchasePrice ?? s.marketPrice;
      setCost(unit !== undefined ? String(unit).replace('.', ',') : '');
      setUnits('1');
    }
  };

  const n = Math.max(1, Math.round(parseAmount(units) ?? 1));
  const unitCost = cost.trim() ? parseAmount(cost) : undefined;

  return (
    <Card>
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>¿Qué has abierto?</Text>
      {sealed.length ? (
        <>
          <Muted style={{ marginTop: 4 }}>De tu sellado:</Muted>
          <ChipRow>
            {sealed.slice(0, 12).map((s) => (
              <Chip key={s.id} label={s.name.length > 34 ? `${s.name.slice(0, 32)}…` : s.name} active={from?.id === s.id} onPress={() => choose(from?.id === s.id ? undefined : s)} />
            ))}
          </ChipRow>
          <View style={{ height: spacing.md }} />
        </>
      ) : null}
      {!from ? (
        <>
          <Field label="Producto" value={name} onChangeText={setName} placeholder="Ej.: 3 sobres de 151, ETB de Surging Sparks…" />
          <ChipRow>
            <Chip label="Pokémon" active={game === 'pokemon'} onPress={() => setGame('pokemon')} />
            <Chip label="One Piece" active={game === 'onepiece'} onPress={() => setGame('onepiece')} />
          </ChipRow>
          <View style={{ height: spacing.md }} />
        </>
      ) : null}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Field label="Cuántos" value={units} onChangeText={setUnits} keyboardType="number-pad" />
        </View>
        <View style={{ flex: 2 }}>
          <Field label="Coste de cada uno (€)" value={cost} onChangeText={setCost} placeholder="Lo que pagaste" keyboardType="decimal-pad" />
        </View>
      </View>
      <Button
        label="Empezar a apuntar lo que sale"
        onPress={() => {
          const productName = (from?.name ?? name).trim();
          if (!productName) return;
          const packs = packsIn(productName, from?.tcg?.cat ?? (game === 'onepiece' ? 'onepiece' : 'pokemon'));
          onCreate(
            {
              date: new Date().toISOString(),
              productName: n > 1 ? `${n} × ${productName}` : productName,
              game,
              lang: from?.lang,
              packs: packs ? packs * n : undefined,
              cost: unitCost !== undefined ? Math.round(unitCost * n * 100) / 100 : undefined,
              sealedId: from?.id,
              pulls: [],
            },
            from,
            n,
          );
        }}
      />
      <View style={{ height: spacing.sm }} />
      <Button label="Cancelar" variant="secondary" onPress={onCancel} />
      {from ? <Muted style={{ marginTop: spacing.sm, fontSize: 12 }}>Se quitará de tu sellado ({n} de {from.quantity}).</Muted> : null}
    </Card>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
