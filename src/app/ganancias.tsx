import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { NumberField, parseAmount } from '@/components/NumberField';
import { Card, Chip, ChipRow, Muted, SectionTitle, styles } from '@/components/ui';
import { useAlerts } from '@/lib/alerts';
import { analyze } from '@/lib/analyst';
import { eur } from '@/lib/pricing';
import { DEFAULT_SELL_FEE, DEFAULT_SELL_FIXED, profitSummary, type ProfitLine } from '@/lib/profit';
import { useStore } from '@/lib/store';
import { colors, spacing } from '@/lib/theme';
import { useCardDetails } from '@/lib/useCardDetails';

const sign = (n: number) => `${n > 0 ? '+' : ''}${eur(n)}`;
const tone = (n: number) => (n > 0 ? colors.positive : n < 0 ? colors.negative : colors.text);

export default function ProfitScreen() {
  const { collection, wishlist, transactions, settings, updateSettings } = useStore();
  const { history } = useAlerts();
  const refs = useMemo(() => [...collection, ...wishlist], [collection, wishlist]);
  const { details, loading } = useCardDetails(refs);
  const report = useMemo(
    () => analyze(collection, wishlist, transactions, details, history),
    [collection, wishlist, transactions, details, history],
  );
  const feePct = settings.sellFeePct ?? DEFAULT_SELL_FEE;
  const fixed = settings.sellFixed ?? DEFAULT_SELL_FIXED;
  const s = useMemo(() => profitSummary(report, feePct, fixed), [report, feePct, fixed]);
  const [filter, setFilter] = useState<'todas' | 'ganando' | 'perdiendo' | 'sinCoste'>('todas');
  const [showFees, setShowFees] = useState(false);
  const lines = s.lines.filter((l) =>
    filter === 'ganando'
      ? (l.real ?? 0) > 0
      : filter === 'perdiendo'
        ? (l.real ?? 0) < 0
        : filter === 'sinCoste'
          ? l.cost === undefined
          : true,
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Card>
        <Muted>Tu ganancia real en total</Muted>
        <Text style={{ color: tone(s.total), fontSize: 30, fontWeight: '800', marginTop: 2 }}>{sign(s.total)}</Text>
        <Muted style={{ marginTop: 4 }}>{loading ? 'Cargando precios…' : 'Lo ya ganado con ventas + lo que ganarías vendiendo hoy.'}</Muted>
        <View style={{ height: 1, backgroundColor: colors.surfaceAlt, marginVertical: spacing.md }} />
        <Row label="Ya ganado con tus ventas" value={sign(s.realized)} color={tone(s.realized)} />
        <Row label="Si vendieras hoy (cartas con precio de compra)" value={sign(s.realIfSold)} color={tone(s.realIfSold)} />
        <Row label="  Te quedaría tras comisiones" value={eur(s.netIfSold)} />
        <Row label="  Pagaste (compra + gradeo)" value={eur(s.invested)} />
        {s.gradingTotal ? <Row label="  De eso, en gradeos" value={eur(s.gradingTotal)} /> : null}
      </Card>
      {s.withoutCost ? (
        <Muted style={{ marginTop: spacing.sm }}>
          {s.withoutCost} {s.withoutCost === 1 ? 'carta no tiene' : 'cartas no tienen'} apuntado lo que pagaste: no cuentan en la ganancia.
          Apúntalo tocando la carta.
        </Muted>
      ) : null}

      <Pressable onPress={() => setShowFees((v) => !v)} style={{ marginTop: spacing.md }}>
        <Text style={{ color: colors.accent, fontWeight: '600' }}>
          Comisión al vender: {String(feePct).replace('.', ',')} % + {eur(fixed)} por venta {showFees ? '▲' : '(cambiar)'}
        </Text>
      </Pressable>
      {showFees ? (
        <Card style={{ marginTop: spacing.sm }}>
          <NumberField
            label="Comisión de la tienda o web (%)"
            value={settings.sellFeePct}
            placeholder={`${DEFAULT_SELL_FEE} (Cardmarket, aprox.)`}
            onCommit={(t) => updateSettings({ sellFeePct: parseAmount(t) })}
          />
          <NumberField
            label="Coste fijo por venta (€): sobre, protector, envío que pagas tú"
            value={settings.sellFixed}
            placeholder={String(DEFAULT_SELL_FIXED)}
            onCommit={(t) => updateSettings({ sellFixed: parseAmount(t) })}
          />
          <Muted style={{ fontSize: 11 }}>
            Las comisiones cambian: comprueba las de tu cuenta. Lo que te costó gradear una carta se apunta en su ficha (Gradeada).
          </Muted>
        </Card>
      ) : null}

      <SectionTitle>Carta a carta</SectionTitle>
      <ChipRow>
        <Chip label="Todas" active={filter === 'todas'} onPress={() => setFilter('todas')} />
        <Chip label="Ganando" active={filter === 'ganando'} onPress={() => setFilter('ganando')} />
        <Chip label="Perdiendo" active={filter === 'perdiendo'} onPress={() => setFilter('perdiendo')} />
        <Chip label="Sin precio de compra" active={filter === 'sinCoste'} onPress={() => setFilter('sinCoste')} />
      </ChipRow>
      {lines.length === 0 ? <Muted style={{ marginTop: spacing.sm }}>Nada por aquí.</Muted> : null}
      {lines.slice(0, 200).map((l) => (
        <Line key={l.p.item.id} l={l} />
      ))}
    </ScrollView>
  );
}

function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
      <Muted style={{ flex: 1 }}>{label}</Muted>
      <Text style={{ color: color ?? colors.text, fontWeight: '700' }}>{value}</Text>
    </View>
  );
}

function Line({ l }: { l: ProfitLine }) {
  const it = l.p.item;
  return (
    <Pressable onPress={() => router.push(`/pieza/${it.id}`)}>
      <Card style={{ marginTop: spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {it.name}
              {it.quantity > 1 ? ` ×${it.quantity}` : ''}
            </Text>
            <Text style={styles.muted} numberOfLines={1}>
              {it.setName} · {it.localId}
              {it.graded ? ` · ${it.graded.company} ${it.graded.grade}` : ''}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            {l.real !== undefined ? (
              <>
                <Text style={{ color: tone(l.real), fontWeight: '800' }}>{sign(l.real)}</Text>
                {l.realPct !== undefined ? (
                  <Muted style={{ fontSize: 11 }}>
                    {l.realPct > 0 ? '+' : ''}
                    {Math.round(l.realPct)} %
                  </Muted>
                ) : null}
              </>
            ) : (
              <Muted>¿cuánto pagaste?</Muted>
            )}
          </View>
        </View>
        <Muted style={{ fontSize: 11, marginTop: 4 }}>
          Vale {eur(l.value)} − comisión {eur(l.fee)} − envío {eur(l.fixed)} = te quedan {eur(l.net)}
          {l.cost !== undefined ? ` · pagaste ${eur(l.cost)}` : ''}
          {l.grading ? ` + gradeo ${eur(l.grading)}` : ''}
        </Muted>
      </Card>
    </Pressable>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
