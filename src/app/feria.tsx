import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { NumberField, parseAmount } from '@/components/NumberField';
import { Button, Card, CardThumb, Chip, ChipRow, Muted, SectionTitle, styles } from '@/components/ui';
import { loadLot, onLotChange, saveLot, tradeVerdict, type FairLot, type FairSide, type LotCard } from '@/lib/fair';
import { estimatePrice, eur, round2 } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { colors, spacing } from '@/lib/theme';
import type { Condition } from '@/lib/types';
import { cardKey, useCardDetails } from '@/lib/useCardDetails';

const COND_CYCLE: Condition[] = ['NM', 'EX', 'GD', 'LP', 'PL'];
const PCTS = [50, 60, 70, 80, 90];

/** Modo feria: escanea un lote y mira cuánto ofrecer, o si un cambio es justo. */
export default function FairScreen() {
  const { collection, addToCollection } = useStore();
  const [lot, setLot] = useState<FairLot>(() => loadLot());
  const [mode, setMode] = useState<'compra' | 'cambio'>(() => (loadLot().yo.length ? 'cambio' : 'compra'));
  const [picking, setPicking] = useState(false);
  const [paid, setPaid] = useState<number | undefined>(undefined);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => onLotChange(setLot) as () => void, []);
  // Al volver del escáner, el lote puede haber cambiado.
  useFocusEffect(
    useCallback(() => {
      setLot(loadLot());
    }, []),
  );

  const refs = useMemo(() => [...lot.ellos, ...lot.yo].map((c) => ({ lang: c.lang, cardId: c.cardId })), [lot]);
  const { details, loading } = useCardDetails(refs);
  const priceOf = (c: LotCard) => c.manual ?? estimatePrice(details[cardKey(c.lang, c.cardId)], c.finish, c.condition);
  const sum = (list: LotCard[]) => round2(list.reduce((n, c) => n + (priceOf(c) ?? 0), 0));
  const missing = (list: LotCard[]) => list.filter((c) => priceOf(c) === undefined).length;

  const theirs = sum(lot.ellos);
  const mine = sum(lot.yo);
  const offer = round2((theirs * lot.pct) / 100);
  const verdict = tradeVerdict(mine, theirs);

  const update = (side: FairSide, key: string, patch: Partial<LotCard> | null) => {
    const next = {
      ...lot,
      [side]: patch ? lot[side].map((c) => (c.key === key ? { ...c, ...patch } : c)) : lot[side].filter((c) => c.key !== key),
    };
    saveLot(next);
  };

  const scan = (side: FairSide) => router.push({ pathname: '/escanear', params: { modo: 'feria', lado: side } });

  const clear = () => {
    // eslint-disable-next-line no-alert
    if (Platform.OS === 'web' && !globalThis.confirm?.('¿Vaciar el lote?')) return;
    saveLot({ ...lot, ellos: [], yo: [] });
    setPaid(undefined);
    setMsg(null);
  };

  /** Lo comprado o recibido pasa a tu colección, con el precio repartido según el valor de cada carta. */
  const keepAll = () => {
    const total = theirs || 1;
    const cost = mode === 'compra' ? paid : mine || undefined;
    for (const c of lot.ellos) {
      const v = priceOf(c) ?? 0;
      addToCollection({
        game: c.game,
        cardId: c.cardId,
        lang: c.lang,
        name: c.name,
        setName: c.setName ?? '',
        localId: c.localId ?? '',
        image: c.image,
        condition: c.condition,
        finish: c.finish,
        quantity: 1,
        purchasePrice: cost !== undefined ? round2((cost * (theirs ? v : 1)) / (theirs ? total : lot.ellos.length)) : undefined,
      });
    }
    setMsg(`${lot.ellos.length} cartas añadidas a tu colección${cost !== undefined ? ', con lo que te costaron repartido' : ''}.`);
    saveLot({ ...lot, ellos: [], yo: [] });
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'Modo feria' }} />
      <ChipRow>
        <Chip label="💶 Comprar un lote" active={mode === 'compra'} onPress={() => setMode('compra')} />
        <Chip label="🔁 Cambio" active={mode === 'cambio'} onPress={() => setMode('cambio')} />
      </ChipRow>

      {mode === 'compra' ? (
        <Card style={{ marginTop: spacing.md }}>
          <Muted>Valor del lote ({lot.ellos.length} cartas)</Muted>
          <Text style={{ color: colors.text, fontSize: 28, fontWeight: '800' }}>{eur(theirs)}</Text>
          <Text style={[styles.label, { marginTop: spacing.md }]}>¿Qué parte del valor quieres pagar?</Text>
          <ChipRow>
            {PCTS.map((p) => (
              <Chip key={p} label={`${p} %`} active={lot.pct === p} onPress={() => saveLot({ ...lot, pct: p })} />
            ))}
          </ChipRow>
          <Text style={{ color: colors.accent, fontSize: 20, fontWeight: '800', marginTop: spacing.md }}>Ofrece hasta {eur(offer)}</Text>
          <Muted style={{ fontSize: 11, marginTop: 4 }}>
            Las tiendas suelen pagar entre el 50 y el 70 % del valor; entre particulares, del 70 al 90 %. Precio de tendencia de Cardmarket
            según el estado de cada carta (One Piece: TCGplayer en €).
            {missing(lot.ellos) ? ` ${missing(lot.ellos)} sin precio: no cuentan.` : ''}
            {loading ? ' Cargando precios…' : ''}
          </Muted>
        </Card>
      ) : (
        <Card style={{ marginTop: spacing.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View>
              <Muted>Das ({lot.yo.length})</Muted>
              <Text style={{ color: colors.text, fontSize: 22, fontWeight: '800' }}>{eur(mine)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Muted>Recibes ({lot.ellos.length})</Muted>
              <Text style={{ color: colors.text, fontSize: 22, fontWeight: '800' }}>{eur(theirs)}</Text>
            </View>
          </View>
          {verdict ? (
            <>
              <Text style={{ color: colors.accent, fontSize: 18, fontWeight: '800', marginTop: spacing.md }}>
                {verdict.emoji} {verdict.title}
              </Text>
              <Text style={{ color: colors.text, marginTop: 4 }}>{verdict.text}</Text>
            </>
          ) : (
            <Muted style={{ marginTop: spacing.md }}>Añade lo que das y lo que recibes para comparar.</Muted>
          )}
          <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>
            Valor de mercado según el estado de cada carta. {loading ? 'Cargando precios…' : ''}
          </Muted>
        </Card>
      )}

      {msg ? <Text style={{ color: colors.positive, marginTop: spacing.md }}>✓ {msg}</Text> : null}

      {mode === 'cambio' ? (
        <>
          <SectionTitle>Lo que das</SectionTitle>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="📷 Escanear" variant="secondary" onPress={() => scan('yo')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="De mi colección" variant="secondary" onPress={() => setPicking(!picking)} />
            </View>
          </View>
          {picking ? (
            <Card>
              {collection.length === 0 ? <Muted>Tu colección está vacía.</Muted> : null}
              {collection.slice(0, 200).map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    const next = loadLot();
                    next.yo = [
                      {
                        key: `${Date.now()}-${c.id}`,
                        game: c.game,
                        cardId: c.cardId,
                        lang: c.lang,
                        name: c.name,
                        setName: c.setName,
                        localId: c.localId,
                        image: c.image,
                        finish: c.finish,
                        condition: c.condition,
                      },
                      ...next.yo,
                    ];
                    saveLot(next);
                    setPicking(false);
                  }}
                  style={[styles.row, { paddingHorizontal: 0 }]}
                >
                  <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={1}>
                    {c.name} · {c.localId}
                  </Text>
                  <Muted>{c.condition}</Muted>
                </Pressable>
              ))}
            </Card>
          ) : null}
          <LotList list={lot.yo} priceOf={priceOf} onChange={(k, p) => update('yo', k, p)} />
        </>
      ) : null}

      <SectionTitle>{mode === 'compra' ? 'Cartas del lote' : 'Lo que recibes'}</SectionTitle>
      <Button label="📷 Escanear cartas (una tras otra)" onPress={() => scan('ellos')} />
      <LotList list={lot.ellos} priceOf={priceOf} onChange={(k, p) => update('ellos', k, p)} />

      {lot.ellos.length || lot.yo.length ? (
        <View style={{ marginTop: spacing.lg }}>
          {mode === 'compra' && lot.ellos.length ? (
            <NumberField
              label="Lo que has pagado al final (€, opcional)"
              value={paid}
              onCommit={(t) => setPaid(parseAmount(t))}
              placeholder={`Ej.: ${Math.round(offer)}`}
            />
          ) : null}
          {lot.ellos.length ? (
            <Button
              label={mode === 'compra' ? '✓ Comprado: añadir a mi colección' : '✓ Hecho: añadir lo recibido a mi colección'}
              onPress={keepAll}
            />
          ) : null}
          <Button label="Vaciar lote" variant="secondary" onPress={clear} />
        </View>
      ) : (
        <Muted style={{ marginTop: spacing.lg, textAlign: 'center' }}>
          Escanea las cartas una detrás de otra: se suman solas. El lote se guarda aunque cierres la app.
        </Muted>
      )}
    </ScrollView>
  );
}

function LotList({
  list,
  priceOf,
  onChange,
}: {
  list: LotCard[];
  priceOf: (c: LotCard) => number | undefined;
  onChange: (key: string, patch: Partial<LotCard> | null) => void;
}) {
  return (
    <View>
      {list.map((c) => {
        const p = priceOf(c);
        return (
          <View key={c.key} style={[styles.row, { paddingHorizontal: 0, gap: spacing.md }]}>
            <CardThumb image={c.image} width={40} name={c.name} number={c.localId} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {c.name}
              </Text>
              <Muted style={{ fontSize: 12 }}>
                {c.setName ? `${c.setName} · ` : ''}
                {c.localId}
              </Muted>
              <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: 4 }}>
                <Pressable
                  onPress={() => onChange(c.key, { condition: COND_CYCLE[(COND_CYCLE.indexOf(c.condition) + 1) % COND_CYCLE.length] })}
                  accessibilityLabel={`Estado ${c.condition}, toca para cambiar`}
                  style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: colors.border }}
                >
                  <Text style={{ color: colors.text, fontSize: 12 }}>{c.condition} ↻</Text>
                </Pressable>
                <Pressable onPress={() => onChange(c.key, null)} accessibilityLabel={`Quitar ${c.name}`}>
                  <Text style={{ color: colors.negative, fontSize: 12, paddingVertical: 2 }}>Quitar</Text>
                </Pressable>
              </View>
            </View>
            <Text style={{ color: p !== undefined ? colors.text : colors.textMuted, fontWeight: '700' }}>
              {p !== undefined ? eur(p) : 'Sin precio'}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
