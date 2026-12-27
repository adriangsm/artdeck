import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { parseAmount } from '@/components/NumberField';
import { Button, Card, CardThumb, Chip, ChipRow, EmptyState, Field, Muted, SectionTitle, styles } from '@/components/ui';
import { searchOp } from '@/lib/onepiece';
import { cardValue, openingBalance, pulledValue } from '@/lib/openings';
import { eur, round2 } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { searchCards, type CardBrief } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';

/** Una apertura: lo que costó, lo que salió (con su valor) y si has ganado o perdido. */
export default function OpeningDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { openings = [], updateOpening, removeOpening, addPull, removePull, addToCollection, settings } = useStore();
  const o = openings.find((x) => x.id === id);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<CardBrief[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [toCollection, setToCollection] = useState(true);
  const [adding, setAdding] = useState<string | null>(null);
  const [bulk, setBulk] = useState(o?.bulkValue !== undefined ? String(o.bulkValue).replace('.', ',') : '');

  const lang = o?.game === 'onepiece' ? 'en' : (o?.lang ?? settings.catalogLang);

  useEffect(() => {
    setFound(null);
    const term = q.trim();
    if (term.length < 3 || !o) return;
    let alive = true;
    const t = setTimeout(() => {
      setSearching(true);
      (o.game === 'onepiece' ? searchOp(term) : searchCards(lang, term))
        .then((r) => alive && setFound(r.slice(0, 15)))
        .catch(() => alive && setFound([]))
        .finally(() => alive && setSearching(false));
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, lang, o?.game]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!o) return <EmptyState title="Esta apertura ya no existe" />;
  const bal = openingBalance(o);
  const value = pulledValue(o);

  const pick = async (c: CardBrief) => {
    setAdding(c.id);
    const { value: v, setName = '' } = await cardValue(lang, c.id);
    let collectionId: string | undefined;
    if (toCollection) {
      collectionId = addToCollection({
        game: o.game,
        cardId: c.id,
        lang,
        name: c.name,
        setName,
        localId: c.localId,
        image: c.image,
        condition: 'NM',
        finish: 'normal',
        quantity: 1,
      });
    }
    addPull(o.id, { name: c.name, cardId: c.id, lang, setName, localId: c.localId, image: c.image, value: v, collectionId });
    setAdding(null);
    setQ('');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Apertura' }} />
      <Card>
        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 18 }}>{o.productName}</Text>
        <Muted>
          {o.date.slice(0, 10).split('-').reverse().join('/')}
          {o.packs ? ` · ${o.packs} sobres` : ''}
        </Muted>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.md }}>
          <View>
            <Muted>Te costó</Muted>
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{o.cost !== undefined ? eur(o.cost) : '—'}</Text>
          </View>
          <View>
            <Muted>Te ha salido</Muted>
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{eur(value)}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Muted>{bal === undefined ? 'Resultado' : bal >= 0 ? 'Ganas' : 'Pierdes'}</Muted>
            <Text style={{ color: bal === undefined ? colors.textMuted : bal >= 0 ? colors.positive : colors.negative, fontSize: 18, fontWeight: '800' }}>
              {bal === undefined ? '—' : `${bal >= 0 ? '+' : ''}${eur(bal)}`}
            </Text>
          </View>
        </View>
        {o.packs && o.cost !== undefined ? (
          <Muted style={{ marginTop: spacing.sm, fontSize: 12 }}>
            {eur(round2(value / o.packs))} por sobre de media (pagaste {eur(round2(o.cost / o.packs))} por sobre).
          </Muted>
        ) : null}
      </Card>

      <SectionTitle>Lo que te ha salido</SectionTitle>
      <Muted style={{ marginBottom: spacing.sm }}>Apunta las cartas buenas. Las comunes puedes sumarlas abajo como «el resto».</Muted>
      {Platform.OS === 'web' ? (
        <Button
          label="📷 Escanear lo que ha salido"
          onPress={() => router.push({ pathname: '/escanear', params: { modo: 'apertura', apertura: o.id } })}
        />
      ) : null}
      <View style={{ marginTop: spacing.md }}>
        <Field label="…o busca la carta" value={q} onChangeText={setQ} placeholder={o.game === 'onepiece' ? 'Ej.: Luffy, OP09-118' : 'Ej.: Pikachu ex'} />
      </View>
      <ChipRow>
        <Chip label="Añadir también a mi colección" active={toCollection} onPress={() => setToCollection((v) => !v)} />
      </ChipRow>
      {searching ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.md }} /> : null}
      {(found ?? []).map((c) => (
        <Pressable key={c.id} onPress={() => pick(c)} disabled={!!adding} style={[styles.row, { paddingHorizontal: 0 }]}>
          <CardThumb image={c.image} width={40} />
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{c.name}</Text>
            <Muted>{o.game === 'onepiece' ? c.localId : c.id}</Muted>
          </View>
          {adding === c.id ? <ActivityIndicator color={colors.accent} /> : <Text style={{ color: colors.accent, fontWeight: '700' }}>+ Apuntar</Text>}
        </Pressable>
      ))}

      {o.pulls.length ? <View style={{ height: spacing.md }} /> : null}
      {o.pulls.map((p, i) => (
        <View key={`${p.cardId ?? p.name}-${i}`} style={[styles.row, { paddingHorizontal: 0 }]}>
          <CardThumb image={p.image} width={40} />
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{p.name}</Text>
            <Muted>
              {p.localId ?? ''}
              {p.collectionId ? ' · en tu colección' : ''}
            </Muted>
          </View>
          <Text style={{ color: colors.text, fontWeight: '700' }}>{p.value !== undefined ? eur(p.value) : 'Sin precio'}</Text>
          <Pressable onPress={() => removePull(o.id, i)} accessibilityLabel={`Quitar ${p.name}`} hitSlop={8} style={{ paddingLeft: spacing.sm }}>
            <Text style={{ color: colors.textMuted, fontSize: 18 }}>✕</Text>
          </Pressable>
        </View>
      ))}

      <View style={{ marginTop: spacing.lg }}>
        <Field
          label="Valor del resto (comunes, inversas…), si quieres contarlo (€)"
          value={bulk}
          onChangeText={setBulk}
          onBlur={() => updateOpening(o.id, { bulkValue: bulk.trim() ? parseAmount(bulk) : undefined })}
          keyboardType="decimal-pad"
          placeholder="Ej.: 3"
        />
      </View>

      <View style={{ marginTop: spacing.xl }}>
        <Button
          label="Borrar esta apertura"
          variant="secondary"
          onPress={() => {
            removeOpening(o.id);
            router.back();
          }}
        />
        <Muted style={{ marginTop: spacing.sm, fontSize: 12 }}>Las cartas que añadiste a tu colección se quedan en ella.</Muted>
      </View>
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
