import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { QuickAdd } from '@/components/SealedQuickAdd';
import { Button, Card, Chip, ChipRow, Field, Muted, styles } from '@/components/ui';
import { usdPerEur } from '@/lib/onepiece';
import { eur } from '@/lib/pricing';
import {
  CardmarketMissing,
  catalogInfo,
  getSealedProducts,
  kindOf,
  listSealedGroups,
  refEur,
  refUsd,
  rememberPrice,
  SEALED_CHOICES,
  type SealedChoice,
  type SealedGroup,
  type SealedProduct,
} from '@/lib/sealedPrices';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/lib/theme';
import { SEALED_CATALOG_CODES, SEALED_KINDS, type Game, type SealedCatalog, type SealedKind } from '@/lib/types';

const isBulk = (name: string) => /\bcase\b|display/i.test(name);

const KIND_EMOJI: Record<SealedKind, string> = { etb: '🎁', caja: '📦', sobre: '🎴', blister: '🧷', coleccion: '🗃️', lata: '🥫', otro: '📦' };

const KIND_FILTERS: { code: SealedKind | 'todo'; label: string }[] = [
  { code: 'todo', label: 'Todo' },
  { code: 'caja', label: 'Cajas' },
  { code: 'etb', label: 'ETB' },
  { code: 'sobre', label: 'Sobres' },
  { code: 'blister', label: 'Blísteres' },
  { code: 'coleccion', label: 'Colecciones' },
  { code: 'lata', label: 'Latas' },
];

/** Buscar producto sellado por expansión, con su precio de mercado, y añadirlo a tu colección. */
export default function SealedSearch() {
  const params = useLocalSearchParams<{ cat?: string; lang?: string; q?: string; ean?: string }>();
  const { settings, addSealed, ready, learnBarcode } = useStore();
  const ean = params.ean && /^\d{8,14}$/.test(params.ean) ? params.ean : undefined;
  const asCat = (v?: string) => SEALED_CATALOG_CODES.find((c) => c === v);
  const startCat = asCat(params.cat);
  const [game, setGame] = useState<Game>(startCat ? catalogInfo(startCat).game : settings.game === 'onepiece' ? 'onepiece' : 'pokemon');
  const [lang, setLang] = useState<string>(startCat ? catalogInfo(startCat).lang : game === 'onepiece' ? 'en' : 'es');
  const choice: SealedChoice =
    SEALED_CHOICES.find((c) => c.game === game && c.lang === lang) ?? SEALED_CHOICES.find((c) => c.game === game)!;
  const [cat, setCat] = useState<SealedCatalog>(startCat ?? choice.sources[0]);
  const [groups, setGroups] = useState<SealedGroup[] | null>(null);
  const [filter, setFilter] = useState(params.q ?? '');
  const [group, setGroup] = useState<SealedGroup | null>(null);
  const [products, setProducts] = useState<SealedProduct[] | null>(null);
  const [kind, setKind] = useState<SealedKind | 'todo'>('todo');
  const [rate, setRate] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [fellBack, setFellBack] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  useEffect(() => {
    usdPerEur().then(setRate);
  }, []);

  // En la web, los parámetros de la dirección pueden llegar después del primer dibujo.
  useEffect(() => {
    const c = asCat(params.cat);
    if (!c) return;
    setGame(catalogInfo(c).game);
    setLang(catalogInfo(c).lang);
    setCat(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.cat]);
  useEffect(() => {
    if (params.q) setFilter(params.q);
  }, [params.q]);

  const pickChoice = (g: Game, l: string) => {
    const c = SEALED_CHOICES.find((x) => x.game === g && x.lang === l) ?? SEALED_CHOICES.find((x) => x.game === g)!;
    setGame(c.game);
    setLang(c.lang);
    setFellBack(false);
    setCat(c.sources[0]);
  };

  useEffect(() => {
    setGroups(null);
    setGroup(null);
    setProducts(null);
    setError(null);
    setMissing(null);
    if (!ready) return;
    listSealedGroups(cat)
      .then(setGroups)
      .catch((e) => {
        if (e instanceof CardmarketMissing) {
          // Sin Cardmarket: si este idioma tiene otra fuente, se usa esa (y se dice). Si no, se avisa.
          const other = choice.sources.find((s) => s !== cat);
          if (other) {
            setFellBack(true);
            setCat(other);
          } else setMissing(e.message);
          return;
        }
        setError(e instanceof Error ? e.message : 'No se pudo cargar');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat, ready, settings.priceServer]);

  useEffect(() => {
    if (!group) return;
    setProducts(null);
    setError(null);
    setOpen(null);
    getSealedProducts(cat, group.id)
      .then(setProducts)
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo cargar'));
  }, [cat, group]);

  const shownGroups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (groups ?? []).filter((g) => !q || g.nombre.toLowerCase().includes(q) || (g.abrev ?? '').toLowerCase().includes(q));
  }, [groups, filter]);

  const shownProducts = useMemo(
    () =>
      (products ?? [])
        .filter((p) => kind === 'todo' || kindOf(p.nombre, p.categoria) === kind)
        .sort(
          // Primero los productos sueltos (de más caro a más barato); al final los «case» y expositores, que son cajas de cajas.
          (a, b) => Number(isBulk(a.nombre)) - Number(isBulk(b.nombre)) || (refEur(b, rate) ?? 0) - (refEur(a, rate) ?? 0),
        ),
    [products, kind, rate],
  );

  const catalog = catalogInfo(cat);
  const langs = SEALED_CHOICES.filter((c) => c.game === game);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: group ? group.nombre : 'Buscar sellado' }} />
      <ChipRow>
        <Chip label="Pokémon" active={game === 'pokemon'} onPress={() => pickChoice('pokemon', 'es')} />
        <Chip label="One Piece" active={game === 'onepiece'} onPress={() => pickChoice('onepiece', 'en')} />
      </ChipRow>
      <View style={{ height: spacing.sm }} />
      <ChipRow>
        {langs.map((c) => (
          <Chip key={c.lang} label={c.label} active={lang === c.lang} onPress={() => pickChoice(c.game, c.lang)} />
        ))}
      </ChipRow>
      {choice.sources.length > 1 ? (
        <>
          <View style={{ height: spacing.sm }} />
          <ChipRow>
            {choice.sources.map((s) => (
              <Chip
                key={s}
                label={catalogInfo(s).source === 'cardmarket' ? 'Cardmarket · €' : 'TCGplayer · EE. UU.'}
                active={cat === s}
                onPress={() => {
                  setFellBack(false);
                  setCat(s);
                }}
              />
            ))}
          </ChipRow>
        </>
      ) : null}
      {choice.warning && catalog.source === 'cardmarket' ? (
        <Text style={{ color: colors.accent, fontSize: 12, marginTop: spacing.sm }}>⚠️ {choice.warning}</Text>
      ) : null}
      {fellBack ? (
        <Text style={{ color: colors.accent, fontSize: 12, marginTop: spacing.sm }}>
          Tu servidor aún no recibe los precios de Cardmarket (paso G de la guía), así que ves los de TCGplayer (EE. UU.).
        </Text>
      ) : null}
      {choice.warning && catalog.source === 'cardmarket' ? null : (
        <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>{catalog.note}</Muted>
      )}
      {missing ? (
        <Card style={{ marginTop: spacing.md }}>
          <Text style={{ color: colors.text, fontWeight: '700' }}>Aún no hay precios de este idioma</Text>
          <Muted style={{ marginTop: 4 }}>{missing}</Muted>
          <View style={{ marginTop: spacing.md }}>
            <Button label="+ Añadir a mano" variant="secondary" onPress={() => router.push('/sellado?manual=1')} />
          </View>
        </Card>
      ) : null}
      {ean && !added ? (
        <Text style={{ color: colors.accent, marginTop: spacing.sm, fontSize: 13 }}>
          Elige el producto del código {ean} y lo recordaré para la próxima vez.
        </Text>
      ) : null}
      {added ? <Text style={{ color: colors.positive, marginTop: spacing.sm }}>✓ {added}</Text> : null}
      {error ? <Text style={{ color: colors.negative, marginTop: spacing.md }}>{error}</Text> : null}

      {missing ? null : !group ? (
        <>
          <View style={{ height: spacing.md }} />
          <Field label="Expansión" value={filter} onChangeText={setFilter} placeholder="Ej.: Surging Sparks, 151, OP09…" />
          {!groups && !error && !missing ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.lg }} /> : null}
          {shownGroups.slice(0, 120).map((g) => (
            <Pressable key={g.id} onPress={() => setGroup(g)} style={[styles.row, { paddingHorizontal: 0 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{g.nombre}</Text>
                <Muted>{g.fecha ? `Salida: ${g.fecha.split('-').reverse().join('/')}` : ''}</Muted>
              </View>
              <Text style={{ color: colors.textMuted, fontSize: 18 }}>›</Text>
            </Pressable>
          ))}
          {groups && shownGroups.length > 120 ? <Muted style={{ marginTop: spacing.sm }}>Escribe para ver más expansiones.</Muted> : null}
        </>
      ) : (
        <>
          <View style={{ marginTop: spacing.md }}>
            <Button label="‹ Otras expansiones" variant="secondary" onPress={() => setGroup(null)} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: spacing.sm }}>
            {KIND_FILTERS.map((k) => (
              <Chip key={k.code} label={k.label} active={kind === k.code} onPress={() => setKind(k.code)} />
            ))}
          </ScrollView>
          {!products && !error ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.lg }} /> : null}
          {products && shownProducts.length === 0 ? (
            <Muted style={{ textAlign: 'center', marginTop: spacing.xl }}>No hay producto sellado de este tipo en esta expansión.</Muted>
          ) : null}
          {shownProducts.map((p) => {
            const usd = p.eur ? undefined : refUsd(p.usd);
            const price = refEur(p, rate);
            const pkind = kindOf(p.nombre, p.categoria);
            return (
              <View key={p.id} style={[styles.row, { paddingHorizontal: 0, flexDirection: 'column', alignItems: 'stretch' }]}>
                <Pressable
                  onPress={() => setOpen(open === p.id ? null : p.id)}
                  style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}
                >
                  <View
                    style={{ width: 64, height: 64, borderRadius: radius.sm, backgroundColor: p.imagen ? '#fff' : colors.surfaceAlt, overflow: 'hidden' }}
                  >
                    {p.imagen ? (
                      <Image source={{ uri: p.imagen }} style={{ width: 64, height: 64 }} contentFit="contain" />
                    ) : (
                      <Text style={{ fontSize: 30, textAlign: 'center', lineHeight: 64 }}>{KIND_EMOJI[pkind]}</Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={3}>
                      {p.nombre}
                    </Text>
                    <Muted style={{ fontSize: 11 }}>
                      {SEALED_KINDS.find((k) => k.code === pkind)?.label}
                      {usd !== undefined ? ` · ${usd.toFixed(2)} $${p.usd.mercado === undefined ? ' (más barato a la venta)' : ''}` : ''}
                      {p.eur && p.eur.tendencia === undefined && price !== undefined ? ' · media de ventas' : ''}
                    </Muted>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: colors.text, fontWeight: '800' }}>{price !== undefined ? eur(price) : 'Sin precio'}</Text>
                    <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '600' }}>{open === p.id ? 'Cerrar' : '+ Añadir'}</Text>
                  </View>
                </Pressable>
                {open === p.id ? (
                  <QuickAdd
                    price={price}
                    onAdd={(wanted, qty, amount) => {
                      const ref = { cat, group: group.id, product: p.id, set: group.nombre, image: p.imagen };
                      const source = p.eur ? ('cardmarket' as const) : ('tcgplayer' as const);
                      rememberPrice(ref, price);
                      addSealed({
                        name: p.nombre,
                        kind: pkind,
                        game: catalog.game,
                        lang: choice.lang,
                        quantity: qty,
                        purchasePrice: wanted ? undefined : amount,
                        target: wanted ? amount : undefined,
                        wanted: wanted || undefined,
                        marketPrice: price,
                        usd,
                        priceSource: price !== undefined ? source : undefined,
                        priceDate: price !== undefined ? new Date().toISOString() : undefined,
                        tcg: ref,
                      });
                      if (ean) learnBarcode(ean, { name: p.nombre, ref, kind: pkind, game: catalog.game, lang: choice.lang });
                      setOpen(null);
                      setAdded(
                        `${p.nombre} añadido a ${wanted ? '«Quiero»' : 'tu sellado'}.${ean ? ' La próxima vez que escanees su código, saldrá directamente.' : ''}`,
                      );
                    }}
                  />
                ) : null}
              </View>
            );
          })}
          {products && products.length > 0 ? (
            <View style={{ marginTop: spacing.lg }}>
              <Button label="Ver mi sellado" variant="secondary" onPress={() => router.push('/sellado')} />
            </View>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
