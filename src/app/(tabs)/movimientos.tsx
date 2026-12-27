import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Button, Card, CardThumb, Chip, ChipRow, EmptyState, Muted, styles } from '@/components/ui';
import { shareFile, transactionsCsv } from '@/lib/exportCsv';
import { eur, round2 } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { colors, spacing } from '@/lib/theme';
import type { TransactionKind } from '@/lib/types';

export default function TransactionsScreen() {
  const { transactions, removeTransaction } = useStore();
  const [filter, setFilter] = useState<'todas' | TransactionKind>('todas');

  const totals = useMemo(() => {
    let spent = 0;
    let earned = 0;
    for (const t of transactions) {
      const gross = t.unitPrice * t.quantity;
      if (t.kind === 'compra') spent += gross + (t.fees ?? 0);
      else earned += gross - (t.fees ?? 0);
    }
    return { spent: round2(spent), earned: round2(earned), balance: round2(earned - spent) };
  }, [transactions]);

  if (transactions.length === 0) {
    return <EmptyState title="Aún no hay compras ni ventas" hint="Regístralas desde la ficha de cada carta." />;
  }

  const list = filter === 'todas' ? transactions : transactions.filter((t) => t.kind === filter);

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={{ paddingBottom: 120 }}
        data={list}
        keyExtractor={(t) => t.id}
        ListHeaderComponent={
          <View style={{ padding: spacing.lg }}>
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View>
                  <Muted>Gastado</Muted>
                  <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{eur(totals.spent)}</Text>
                </View>
                <View>
                  <Muted>Ingresado</Muted>
                  <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{eur(totals.earned)}</Text>
                </View>
                <View>
                  <Muted>Balance</Muted>
                  <Text style={{ color: totals.balance >= 0 ? colors.positive : colors.negative, fontSize: 18, fontWeight: '700' }}>
                    {eur(totals.balance)}
                  </Text>
                </View>
              </View>
            </Card>
            <Button
              label="⬇ Exportar a Excel"
              variant="secondary"
              onPress={() => shareFile(`artdeck-movimientos-${new Date().toISOString().slice(0, 10)}.csv`, transactionsCsv(list))}
            />
            <View style={{ height: spacing.sm }} />
            <ChipRow>
              <Chip label="Todas" active={filter === 'todas'} onPress={() => setFilter('todas')} />
              <Chip label="Compras" active={filter === 'compra'} onPress={() => setFilter('compra')} />
              <Chip label="Ventas" active={filter === 'venta'} onPress={() => setFilter('venta')} />
            </ChipRow>
          </View>
        }
        renderItem={({ item: t }) => (
          <Pressable style={styles.row} onLongPress={() => removeTransaction(t.id)}>
            <CardThumb image={t.image} width={40} number={t.localId} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {t.name}
              </Text>
              <Muted>
                {new Date(t.date).toLocaleDateString('es-ES')} · {t.condition} · x{t.quantity}
                {t.counterparty ? ` · ${t.counterparty}` : ''}
              </Muted>
            </View>
            <Text style={{ color: t.kind === 'venta' ? colors.positive : colors.negative, fontWeight: '700' }}>
              {t.kind === 'venta' ? '+' : '−'}
              {eur(round2(t.unitPrice * t.quantity))}
            </Text>
          </Pressable>
        )}
        ListFooterComponent={
          <Muted style={{ textAlign: 'center', padding: spacing.lg }}>Mantén pulsado un movimiento para borrarlo.</Muted>
        }
      />
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
