import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { OptionBar } from '@/components/SortBar';
import { CardThumb, Chip, ChipRow, EmptyState, Loading, Muted, styles } from '@/components/ui';
import { cachedPrice, loadPrices, needsPrices, SORT_LABELS, sortCards, type SortKey } from '@/lib/cardSort';
import { eur } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { getOpSet, isOnePiece } from '@/lib/onepiece';
import { fillMissingImages, getSet, promoSetFor, type SetDetail } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';

export default function SetScreen() {
  const { lang, id } = useLocalSearchParams<{ lang: string; id: string }>();
  const { collection } = useStore();
  const [set, setSet] = useState<SetDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'todas' | 'tengo' | 'faltan'>('todas');
  const [sort, setSort] = useState<SortKey>('numero');
  const [prices, setPrices] = useState<Map<string, number | undefined>>(new Map());
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const run = useRef(0);
  const [promo, setPromo] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    setPromo(null);
    if (!set?.serie?.id || isOnePiece(id) || /promo/i.test(set.name ?? '')) return;
    let alive = true;
    promoSetFor(lang, set.serie.id, set.id).then(
      (p) => alive && setPromo(p),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [set?.serie?.id, set?.id, set?.name, lang, id]);

  useEffect(() => {
    let alive = true;
    if (isOnePiece(id)) {
      getOpSet(id.slice(3)).then(
        ({ set: s, cards }) => alive && setSet({ ...s, cards }),
        (e: Error) => alive && setError(e.message),
      );
      return () => {
        alive = false;
      };
    }
    getSet(lang, id).then(
      async (s) => {
        if (!alive) return;
        setSet(s);
        const cards = await fillMissingImages(lang, s.cards);
        if (alive && cards !== s.cards) setSet({ ...s, cards });
      },
      (e: Error) => alive && setError(e.message),
    );
    return () => {
      alive = false;
    };
  }, [lang, id]);

  useEffect(() => {
    const r = ++run.current;
    if (!set || !needsPrices(sort)) {
      setProgress(null);
      return;
    }
    const priceLang = isOnePiece(id) ? 'en' : lang;
    setProgress({ done: 0, total: set.cards.length });
    loadPrices(
      priceLang,
      set.cards,
      (done, total) => r === run.current && setProgress({ done, total }),
      () => r !== run.current,
    ).then((p) => {
      if (r !== run.current) return;
      setPrices(p);
      setProgress(null);
    });
    // Solo cuando cambia la expansión o el orden (no al rellenar imágenes).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set?.id, sort, lang]);

  const owned = useMemo(() => new Set(collection.filter((c) => c.lang === lang).map((c) => c.cardId)), [collection, lang]);

  if (error) return <EmptyState title="No se pudo cargar la expansión" hint={error} />;
  if (!set) return <Loading />;

  const filtered = set.cards.filter((c) => (filter === 'todas' ? true : filter === 'tengo' ? owned.has(c.id) : !owned.has(c.id)));
  const cards = progress ? filtered : sortCards(filtered, sort, { prices });
  const ownedCount = set.cards.filter((c) => owned.has(c.id)).length;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: set.name || set.id }} />
      <View style={{ padding: spacing.lg, paddingBottom: 0 }}>
        <Muted>
          {set.serie?.name ? `${set.serie.name} · ` : ''}
          {set.releaseDate ?? ''} · tienes {ownedCount}/{set.cards.length}
        </Muted>
        {promo ? (
          <Pressable
            onPress={() => router.push(`/set/${lang}/${promo.id}`)}
            style={{ marginTop: spacing.sm, padding: spacing.sm, borderRadius: 10, borderWidth: 1, borderColor: colors.border }}
          >
            <Text style={{ color: colors.accent, fontWeight: '700' }}>★ Promos de esta era: {promo.name} →</Text>
            <Muted style={{ fontSize: 11 }}>Las cartas promo de las ETB, colecciones y cajas especiales van en esta expansión.</Muted>
          </Pressable>
        ) : null}
        <View style={{ height: spacing.sm }} />
        <ChipRow>
          <Chip label="Todas" active={filter === 'todas'} onPress={() => setFilter('todas')} />
          <Chip label="Las tengo" active={filter === 'tengo'} onPress={() => setFilter('tengo')} />
          <Chip label="Me faltan" active={filter === 'faltan'} onPress={() => setFilter('faltan')} />
        </ChipRow>
        <OptionBar
          label="Ordenar"
          options={(['numero', 'precioDesc', 'precioAsc', 'nombre'] as SortKey[]).map((k) => ({ key: k, label: SORT_LABELS[k] }))}
          value={sort}
          onChange={setSort}
        />
        {progress ? (
          <Muted style={{ marginTop: 4 }}>
            Cargando precios {progress.done}/{progress.total}…
          </Muted>
        ) : null}
      </View>
      <FlatList
        data={cards}
        keyExtractor={(c) => c.id}
        numColumns={3}
        contentContainerStyle={{ padding: spacing.md }}
        renderItem={({ item }) => (
          <Pressable style={{ flex: 1 / 3, padding: spacing.xs }} onPress={() => router.push(`/card/${lang}/${item.id}`)}>
            <View style={{ opacity: filter === 'todas' && !owned.has(item.id) && ownedCount > 0 ? 0.55 : 1 }}>
              <CardThumb image={item.image} width={105} name={item.name} number={item.localId} />
            </View>
            <Text numberOfLines={1} style={[styles.muted, { marginTop: 4, color: owned.has(item.id) ? colors.accent : colors.textMuted }]}>
              {item.localId} · {item.name}
            </Text>
            {needsPrices(sort) && cachedPrice(isOnePiece(id) ? 'en' : lang, item.id) !== undefined ? (
              <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '600' }}>
                {eur(cachedPrice(isOnePiece(id) ? 'en' : lang, item.id))}
              </Text>
            ) : null}
          </Pressable>
        )}
      />
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
