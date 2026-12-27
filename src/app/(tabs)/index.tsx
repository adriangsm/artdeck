import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { PregradeListShort } from '@/components/PregradeList';
import { ValueChart } from '@/components/ValueChart';
import { Card, CardThumb, Chip, ChipRow, Muted, SectionTitle, styles } from '@/components/ui';
import { useAlerts } from '@/lib/alerts';
import { analyze, type Position } from '@/lib/analyst';
import { seriesChange, valueSeries } from '@/lib/portfolio';
import { eur } from '@/lib/pricing';
import { ownedBySet } from '@/lib/setProgress';
import { useStore } from '@/lib/store';
import { listSets, type SetBrief } from '@/lib/tcgdex';
import { colors, radius, spacing } from '@/lib/theme';
import { useCardDetails } from '@/lib/useCardDetails';

const RANGES = [
  { days: 30, label: '1 mes' },
  { days: 90, label: '3 meses' },
  { days: 365, label: '1 año' },
  { days: 3650, label: 'Todo' },
];

const pct = (n: number | undefined) => (n === undefined ? null : `${n >= 0 ? '▲' : '▼'} ${Math.abs(n).toFixed(1).replace('.', ',')} %`);

export default function HomeScreen() {
  const { collection, wishlist, transactions, sealed, settings } = useStore();
  const { history } = useAlerts();
  const refs = useMemo(() => [...collection, ...wishlist], [collection, wishlist]);
  const { details, loading } = useCardDetails(refs);
  const report = useMemo(
    () => analyze(collection, wishlist, transactions, details, history),
    [collection, wishlist, transactions, details, history],
  );
  const [range, setRange] = useState(90);
  const series = useMemo(() => valueSeries(report.positions, history, range), [report.positions, history, range]);
  const ch7 = seriesChange(series, 7);
  const chRange = seriesChange(series, range);
  const sealedValue = (sealed ?? []).reduce((s, x) => s + (x.marketPrice ?? x.purchasePrice ?? 0) * x.quantity, 0);
  const [sets, setSets] = useState<SetBrief[]>([]);
  const lang = settings.catalogLang;
  useEffect(() => {
    if (!collection.some((c) => c.game !== 'onepiece')) return;
    listSets(lang).then(setSets, () => undefined);
  }, [lang, collection]);
  const progress = useMemo(() => {
    const owned = ownedBySet(collection, lang);
    return sets
      .filter((st) => owned.get(st.id) && st.cardCount.total)
      .map((st) => ({ set: st, have: owned.get(st.id)!, pct: Math.min(100, Math.round((owned.get(st.id)! / st.cardCount.total) * 100)) }))
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 4);
  }, [sets, collection, lang]);
  const jewels = [...report.positions]
    .filter((p) => p.value)
    .sort((a, b) => (b.unit ?? 0) - (a.unit ?? 0))
    .slice(0, 8);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <View
        style={{
          borderRadius: radius.lg,
          padding: spacing.lg,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: 'rgba(245,197,66,0.35)',
        }}
      >
        <Muted>Tu colección vale</Muted>
        <Text style={{ color: colors.text, fontSize: 36, fontWeight: '800', marginTop: 2 }}>{eur(report.value + sealedValue)}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: 2, flexWrap: 'wrap' }}>
          {pct(ch7) ? (
            <Text style={{ color: (ch7 ?? 0) >= 0 ? colors.positive : colors.negative, fontWeight: '700' }}>{pct(ch7)} en 7 días</Text>
          ) : null}
          <Muted>
            {report.copies} {report.copies === 1 ? 'carta' : 'cartas'}
            {sealedValue ? ` · sellado ${eur(sealedValue)}` : ''}
            {loading ? ' · actualizando…' : ''}
          </Muted>
        </View>
        {report.cost ? (
          <Muted style={{ marginTop: 2 }}>
            Ganancia latente{' '}
            <Text style={{ color: report.unrealized >= 0 ? colors.positive : colors.negative, fontWeight: '700' }}>
              {report.unrealized >= 0 ? '+' : ''}
              {eur(report.unrealized)}
            </Text>{' '}
            sobre {eur(report.cost)} pagados
          </Muted>
        ) : null}
        {collection.length ? (
          <View style={{ marginTop: spacing.md }}>
            <ValueChart points={series} />
            <View style={{ marginTop: spacing.sm }}>
              <ChipRow>
                {RANGES.map((r) => (
                  <Chip key={r.days} label={r.label} active={range === r.days} onPress={() => setRange(r.days)} />
                ))}
              </ChipRow>
            </View>
            {pct(chRange) ? (
              <Muted style={{ fontSize: 11, marginTop: 4 }}>
                En el periodo: {pct(chRange)} (precio de las cartas y las que has ido añadiendo).
              </Muted>
            ) : null}
          </View>
        ) : (
          <Muted style={{ marginTop: spacing.sm }}>Escanea o busca tus cartas y aquí verás cuánto vale todo y cómo evoluciona.</Muted>
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
        <Quick icon="📷" label="Escanear" onPress={() => router.push('/escanear')} />
        <Quick icon="🔍" label="Pregradear" onPress={() => router.push({ pathname: '/escanear', params: { modo: 'gradear' } })} />
        <Quick icon="❤️" label={`Deseos${wishlist.length ? ` (${wishlist.length})` : ''}`} onPress={() => router.push('/deseos')} />
        <Quick icon="📦" label="Sellado" onPress={() => router.push('/sellado')} />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
        <Quick icon="🤖" label="Asistente" onPress={() => router.push('/asistente')} />
        <Quick icon="💶" label="Ganancias" onPress={() => router.push('/ganancias')} />
        <Quick icon="🏷️" label="¿Oferta?" onPress={() => router.push('/oferta')} />
        <Quick icon="📊" label="Tu semana" onPress={() => router.push('/informe')} />
      </View>

      {jewels.length ? (
        <>
          <SectionTitle>Tus joyas</SectionTitle>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -spacing.lg }}
            contentContainerStyle={{ paddingHorizontal: spacing.lg }}
          >
            {jewels.map((p) => (
              <Jewel key={p.item.id} p={p} />
            ))}
          </ScrollView>
        </>
      ) : null}

      {report.gainers.length || report.losers.length ? (
        <>
          <SectionTitle>Esta semana</SectionTitle>
          {[...report.gainers.slice(0, 3), ...report.losers.slice(0, 2)].map((p) => (
            <Pressable
              key={p.item.id}
              style={[styles.row, { paddingHorizontal: 0 }]}
              onPress={() => router.push(`/card/${p.item.lang}/${p.item.cardId}`)}
            >
              <CardThumb image={p.item.image} width={36} name={p.item.name} number={p.item.localId} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {p.item.name}
                </Text>
                <Text numberOfLines={1} style={styles.muted}>
                  {p.item.setName}
                </Text>
              </View>
              <Text style={{ color: (p.m.change7 ?? 0) >= 0 ? colors.positive : colors.negative, fontWeight: '700' }}>
                {pct(p.m.change7 ?? p.m.change30)}
              </Text>
            </Pressable>
          ))}
          <Text onPress={() => router.push('/mercado')} style={{ color: colors.accent, fontWeight: '600', marginTop: spacing.sm }}>
            Ver el análisis completo →
          </Text>
        </>
      ) : null}

      {progress.length ? (
        <>
          <SectionTitle>Tus expansiones</SectionTitle>
          {progress.map(({ set: st, have, pct: p }) => (
            <Pressable key={st.id} onPress={() => router.push(`/set/${lang}/${st.id}`)} style={{ paddingVertical: spacing.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {st.name}
                </Text>
                <Text style={{ color: p >= 100 ? colors.positive : colors.accent, fontWeight: '700' }}>
                  {have}/{st.cardCount.total} · {p} %
                </Text>
              </View>
              <View style={{ height: 5, borderRadius: 3, backgroundColor: colors.surfaceAlt, overflow: 'hidden', marginTop: 4 }}>
                <View style={{ width: `${p}%`, height: 5, backgroundColor: p >= 100 ? colors.positive : colors.accent }} />
              </View>
            </Pressable>
          ))}
        </>
      ) : null}

      <SectionTitle>Últimos pregradeos</SectionTitle>
      <PregradeListShort limit={3} />

      {!collection.length ? (
        <Card style={{ marginTop: spacing.lg }}>
          <Text style={styles.rowTitle}>Para empezar</Text>
          <Muted style={{ marginTop: 4 }}>
            1. Escanea tus cartas (o búscalas en el Catálogo). 2. Apunta lo que pagaste para ver tu ganancia. 3. Pregradea las buenas para
            saber si compensa mandarlas a PSA y compañía.
          </Muted>
        </Card>
      ) : null}
    </ScrollView>
  );
}

function Quick({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        alignItems: 'center',
        paddingVertical: spacing.md,
        borderRadius: radius.md,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ fontSize: 22 }}>{icon}</Text>
      <Text numberOfLines={1} style={{ color: colors.text, fontSize: 12, marginTop: 4, fontWeight: '600' }}>
        {label}
      </Text>
    </Pressable>
  );
}

function Jewel({ p }: { p: Position }) {
  return (
    <Pressable onPress={() => router.push(`/pieza/${p.item.id}`)} style={{ width: 118, marginRight: spacing.sm }}>
      {p.item.image ? (
        <Image
          source={{ uri: p.item.image }}
          style={{ width: 118, height: 165, borderRadius: 7 }}
          resizeMode="cover"
          accessibilityLabel={p.item.name}
        />
      ) : (
        <CardThumb image={undefined} width={118} name={p.item.name} number={p.item.localId} />
      )}
      <Text numberOfLines={1} style={{ color: colors.text, fontWeight: '700', fontSize: 13, marginTop: 4 }}>
        {p.unit !== undefined ? eur(p.unit) : '—'}
      </Text>
      <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 11 }}>
        {p.item.name}
        {p.item.graded ? ` · ${p.item.graded.company} ${p.item.graded.grade}` : ''}
      </Text>
    </Pressable>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
