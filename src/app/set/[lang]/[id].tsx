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

  const owned = useMemo(
    () => new Set(collection.filter((c) => c.lang === lang || isOnePiece(c.cardId)).map((c) => c.cardId)),
    [collection, lang],
  );
  const [missingCost, setMissingCost] = useState<{ total: number; priced: number; missing: number } | 'loading' | null>(null);

  async function costToComplete() {
    if (!set) return;
    const missing = set.cards.filter((c) => !owned.has(c.id));
    setMissingCost('loading');
    const p = await loadPrices(
      isOnePiece(id) ? 'en' : lang,
      missing,
      () => {},
      () => false,
    );
    let total = 0;
    let priced = 0;
    for (const c of missing) {
      const v = p.get(c.id);
      if (v !== undefined) {
        total += v;
        priced++;
      }
    }
    setMissingCost({ total, priced, missing: missing.length });
  }

  if (error) return <EmptyState title="No se pudo cargar la expansión" hint={error} />;
  if (!set) return <Loading />;

  const filtered = set.cards.filter((c) => (filter === 'todas' ? true : filter === 'tengo' ? owned.has(c.id) : !owned.has(c.id)));
  const cards = progress ? filtered : sortCards(filtered, sort, { prices });
  const ownedCount = set.cards.filter((c) => owned.has(c.id)).length;
  const pct = set.cards.length ? Math.round((ownedCount / set.cards.length) * 100) : 0;
  const official = set.cardCount?.official;
  const officialOwned =
    !isOnePiece(id) && official && official < set.cards.length
      ? set.cards.filter((c) => owned.has(c.id) && /^\d+$/.test(c.localId) && Number(c.localId) <= official).length
      : undefined;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: set.name || set.id }} />
      <View style={{ padding: spacing.lg, paddingBottom: 0 }}>
        <Muted>
          {set.serie?.name ? `${set.serie.name} · ` : ''}
          {set.releaseDate ?? ''}
        </Muted>
        <View style={{ marginTop: spacing.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>
              Tienes {ownedCount} de {set.cards.length}
            </Text>
            <Text style={{ color: pct >= 100 ? colors.positive : colors.accent, fontWeight: '800' }}>{pct} %</Text>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt, overflow: 'hidden', marginTop: 4 }}>
            <View style={{ width: `${pct}%`, height: 6, backgroundColor: pct >= 100 ? colors.positive : colors.accent }} />
          </View>
          {officialOwned !== undefined ? (
            <Muted style={{ fontSize: 11, marginTop: 2 }}>
              Set base (sin secretas): {officialOwned}/{set.cardCount.official}
            </Muted>
          ) : null}
          {ownedCount < set.cards.length ? (
            missingCost === null ? (
              <Text onPress={costToComplete} style={{ color: colors.accent, fontWeight: '600', marginTop: 4 }}>
                ¿Cuánto me cuesta completarla? →
              </Text>
            ) : missingCost === 'loading' ? (
              <Muted style={{ marginTop: 4 }}>Sumando precios de las que te faltan…</Muted>
            ) : (
              <Muted style={{ marginTop: 4 }}>
                Te faltan {missingCost.missing}: unos{' '}
                <Text style={{ color: colors.text, fontWeight: '700' }}>{eur(missingCost.total)}</Text>
                {missingCost.priced < missingCost.missing ? ` (sin precio: ${missingCost.missing - missingCost.priced})` : ''}
              </Muted>
            )
          ) : (
            <Text style={{ color: colors.positive, fontWeight: '700', marginTop: 4 }}>🏆 ¡Expansión completa!</Text>
          )}
          {ownedCount < set.cards.length ? (
            <Text
              onPress={() => router.push({ pathname: '/objetivos', params: { lang, set: id, name: set.name || set.id } })}
              style={{ color: colors.accent, fontWeight: '600', marginTop: 4 }}
            >
              🎯 Ponerme un objetivo (con presupuesto) →
            </Text>
          ) : null}
        </View>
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
