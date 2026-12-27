import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { OptionBar } from '@/components/SortBar';
import { CardThumb, Chip, EmptyState, Loading, Muted, styles } from '@/components/ui';
import { cachedPrice, loadPrices, needsPrices, PRICE_SORT_LIMIT, SORT_LABELS, sortCards, type SortKey } from '@/lib/cardSort';
import { eur } from '@/lib/pricing';
import { ownedBySet } from '@/lib/setProgress';
import { useStore } from '@/lib/store';
import { listOpSets, searchOp } from '@/lib/onepiece';
import {
  cardTypeNames,
  fillMissingImages,
  LANGUAGES,
  languageLabel,
  listSets,
  searchCards,
  type CardBrief,
  type CardType,
  type SetBrief,
} from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';

export default function CatalogScreen() {
  const { settings, ready, updateSettings, collection } = useStore();
  const game = settings.game ?? 'pokemon';
  const op = game === 'onepiece';
  // One Piece: catálogo en inglés.
  const lang = op ? 'en' : settings.catalogLang;
  const [sets, setSets] = useState<SetBrief[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CardBrief[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [sort, setSort] = useState<SortKey>('relevancia');
  const [type, setType] = useState<CardType | 'todas'>('todas');
  const [typeNames, setTypeNames] = useState<Partial<Record<CardType, string>>>({});
  const [prices, setPrices] = useState<Map<string, number | undefined>>(new Map());
  const [priceProgress, setPriceProgress] = useState<{ done: number; total: number } | null>(null);
  const [setsOrder, setSetsOrder] = useState<'nuevas' | 'antiguas' | 'nombre'>('nuevas');
  const priceRun = useRef(0);

  useEffect(() => {
    setType('todas');
    if (!op) cardTypeNames(lang).then(setTypeNames, () => setTypeNames({}));
  }, [lang, op]);

  useEffect(() => {
    if (!ready) return;
    setSets(null);
    setError(null);
    (op ? listOpSets() : listSets(lang)).then(setSets, (e: Error) => setError(e.message));
  }, [lang, ready, op]);

  // Búsqueda por nombre con un pequeño retardo mientras escribes.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    setSearching(true);
    const t = setTimeout(() => {
      (op ? searchOp(q) : searchCards(lang, q, type === 'todas' ? undefined : typeNames[type]))
        .then(async (r) => {
          setResults(r);
          if (op) return;
          const filled = await fillMissingImages(lang, r);
          if (filled !== r) setResults((cur) => (cur === r ? filled : cur));
        })
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 350);
    return () => clearTimeout(t);
  }, [query, lang, op, type, typeNames]);

  // Precio de cada resultado, solo si se ordena por precio.
  useEffect(() => {
    const run = ++priceRun.current;
    if (!results || !needsPrices(sort)) {
      setPriceProgress(null);
      return;
    }
    setPriceProgress({ done: 0, total: Math.min(results.length, PRICE_SORT_LIMIT) });
    loadPrices(
      lang,
      results,
      (done, total) => run === priceRun.current && setPriceProgress({ done, total }),
      () => run !== priceRun.current,
    ).then((p) => {
      if (run !== priceRun.current) return;
      setPrices(p);
      setPriceProgress(null);
    });
  }, [results, sort, lang]);

  // Posición de cada expansión por fecha de salida (la lista viene de la más nueva a la más antigua).
  const setOrder = useMemo(() => new Map((sets ?? []).map((x, i) => [x.id, (sets?.length ?? 0) - i])), [sets]);
  const shown = useMemo(
    () => (results && !priceProgress ? sortCards(results, sort, { setOrder, prices }) : results),
    [results, sort, setOrder, prices, priceProgress],
  );
  const sortedSets = useMemo(() => {
    if (!sets) return sets;
    if (setsOrder === 'nuevas') return sets;
    if (setsOrder === 'nombre') return [...sets].sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id, 'es'));
    return [...sets].reverse();
  }, [sets, setsOrder]);
  const sortOptions = (
    op ? (['relevancia', 'numero', 'nombre', 'precioDesc', 'precioAsc'] as SortKey[]) : (Object.keys(SORT_LABELS) as SortKey[])
  ).map((k) => ({ key: k, label: SORT_LABELS[k] }));
  const typeOptions = [
    { key: 'todas' as const, label: 'Todas' },
    ...(['pokemon', 'trainer', 'energy'] as CardType[])
      .filter((t) => typeNames[t])
      .map((t) => ({ key: t, label: t === 'pokemon' ? 'Pokémon' : t === 'trainer' ? 'Entrenador' : 'Energía' })),
  ];

  const ownedSets = useMemo(() => ownedBySet(collection, op ? 'en' : lang), [collection, lang, op]);
  return (
    <View style={styles.screen}>
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm }}>
        <View style={{ flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: 10, padding: 3, marginBottom: spacing.md }}>
          {(['pokemon', 'onepiece'] as const).map((g) => (
            <Pressable
              key={g}
              onPress={() => {
                setQuery('');
                updateSettings({ game: g });
              }}
              accessibilityLabel={g === 'pokemon' ? 'Catálogo Pokémon' : 'Catálogo One Piece'}
              style={{
                flex: 1,
                paddingVertical: 7,
                borderRadius: 8,
                alignItems: 'center',
                backgroundColor: game === g ? colors.accent : 'transparent',
              }}
            >
              <Text style={{ color: game === g ? '#111' : colors.text, fontWeight: '700' }}>
                {g === 'pokemon' ? 'Pokémon' : 'One Piece'}
              </Text>
            </Pressable>
          ))}
        </View>
        {!op ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: spacing.sm }}
            contentContainerStyle={{ gap: 6 }}
          >
            {LANGUAGES.map((l) => (
              <Chip
                key={l.code}
                label={l.code === 'pt-br' ? 'PT' : l.code.toUpperCase()}
                active={settings.catalogLang === l.code}
                onPress={() => updateSettings({ catalogLang: l.code })}
              />
            ))}
          </ScrollView>
        ) : null}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar carta por nombre…"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { flex: 1 }]}
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          {!op ? (
            <Pressable
              onPress={() => router.push('/escanear')}
              accessibilityLabel="Escanear carta con la cámara"
              style={{ width: 46, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="scan-outline" size={22} color="#111" />
            </Pressable>
          ) : null}
        </View>
        <Muted style={{ marginTop: spacing.sm }}>
          {op ? 'One Piece · catálogo en inglés · precios de TCGplayer en €' : `Pokémon · catálogo en ${languageLabel(lang)}`}
        </Muted>
        {results === null ? (
          <Pressable
            onPress={() =>
              router.push({ pathname: '/sellado/buscar', params: { cat: op ? 'onepiece' : lang === 'ja' ? 'pokemon-jp' : 'pokemon' } })
            }
            accessibilityLabel="Producto sellado con precios"
            style={{
              marginTop: spacing.sm,
              padding: spacing.md,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <Text style={{ color: colors.text, fontWeight: '600', flex: 1 }}>📦 Producto sellado: cajas, ETB, sobres… con precio</Text>
            <Text style={{ color: colors.textMuted, fontSize: 18 }}>›</Text>
          </Pressable>
        ) : null}
        {results !== null ? (
          <>
            <OptionBar label="Ordenar" options={sortOptions} value={sort} onChange={setSort} />
            {!op && typeOptions.length > 1 ? <OptionBar label="Tipo" options={typeOptions} value={type} onChange={setType} /> : null}
            {priceProgress ? (
              <Muted style={{ marginTop: 4 }}>
                Cargando precios {priceProgress.done}/{priceProgress.total}…
              </Muted>
            ) : results.length > 0 ? (
              <Muted style={{ marginTop: 4, fontSize: 11 }}>
                {results.length} cartas
                {needsPrices(sort) && results.length > PRICE_SORT_LIMIT ? ` · precio de las ${PRICE_SORT_LIMIT} primeras` : ''}
              </Muted>
            ) : null}
          </>
        ) : sets ? (
          <OptionBar
            label="Ordenar"
            options={[
              { key: 'nuevas', label: 'Más nuevas' },
              { key: 'antiguas', label: 'Más antiguas' },
              { key: 'nombre', label: 'A–Z' },
            ]}
            value={setsOrder}
            onChange={setSetsOrder}
          />
        ) : null}
      </View>

      {results !== null ? (
        searching && results.length === 0 ? (
          <Loading />
        ) : results.length === 0 ? (
          <EmptyState title="Sin resultados" hint="Prueba con otro nombre, otro tipo o cambia el idioma de arriba." />
        ) : (
          <FlatList
            key="resultados"
            data={shown ?? []}
            keyExtractor={(c) => c.id}
            numColumns={3}
            contentContainerStyle={{ padding: spacing.md, paddingBottom: 120 }}
            renderItem={({ item }) => (
              <Pressable style={{ flex: 1 / 3, padding: spacing.xs }} onPress={() => router.push(`/card/${lang}/${item.id}`)}>
                <CardThumb image={item.image} width={105} name={item.name} number={item.localId} />
                <Text numberOfLines={1} style={[styles.muted, { marginTop: 4 }]}>
                  {item.name} · {op ? item.localId : item.id}
                </Text>
                {needsPrices(sort) && cachedPrice(lang, item.id) !== undefined ? (
                  <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '600' }}>{eur(cachedPrice(lang, item.id))}</Text>
                ) : null}
              </Pressable>
            )}
          />
        )
      ) : error ? (
        <EmptyState title="No se pudo cargar el catálogo" hint={`${error}. Comprueba tu conexión.`} />
      ) : !sets ? (
        <Loading />
      ) : (
        <FlatList
          contentContainerStyle={{ paddingBottom: 120 }}
          key="expansiones"
          data={sortedSets ?? []}
          keyExtractor={(s) => s.id}
          renderItem={({ item }) => (
            <Pressable style={styles.row} onPress={() => router.push(`/set/${lang}/${op ? `op:${item.id}` : item.id}`)}>
              <View style={{ width: 72, height: 36, justifyContent: 'center' }}>
                {item.logo ? <Image source={{ uri: `${item.logo}.webp` }} style={{ width: 72, height: 36 }} contentFit="contain" /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Muted>{op ? item.id : `${item.id} · ${item.cardCount.total} cartas`}</Muted>
                <SetBar have={ownedSets.get(item.id) ?? 0} total={op ? 0 : item.cardCount.total} />
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

function SetBar({ have, total }: { have: number; total: number }) {
  if (!have) return null;
  const pct = total ? Math.min(100, Math.round((have / total) * 100)) : 0;
  return (
    <View style={{ marginTop: 4 }}>
      {total ? (
        <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}>
          <View style={{ width: `${pct}%`, height: 4, backgroundColor: pct >= 100 ? colors.positive : colors.accent }} />
        </View>
      ) : null}
      <Text style={{ color: pct >= 100 ? colors.positive : colors.accent, fontSize: 11, marginTop: 2 }}>
        Tienes {have}
        {total ? `/${total} · ${pct} %` : ' cartas'}
      </Text>
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
