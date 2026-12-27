import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { parseAmount } from '@/components/NumberField';
import { Button, Card, Chip, ChipRow, Field, Muted, styles } from '@/components/ui';
import { usdPerEur } from '@/lib/onepiece';
import { eur } from '@/lib/pricing';
import {
  CATALOGS,
  getSealedProducts,
  kindOf,
  listSealedGroups,
  refUsd,
  rememberPrice,
  SEALED_SOURCE_NOTE,
  toEur,
  type SealedGroup,
  type SealedProduct,
} from '@/lib/sealedPrices';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/lib/theme';
import { SEALED_KINDS, type SealedCatalog, type SealedKind } from '@/lib/types';

const isBulk = (name: string) => /\bcase\b|display/i.test(name);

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
  const params = useLocalSearchParams<{ cat?: string }>();
  const { settings, addSealed, ready } = useStore();
  const [cat, setCat] = useState<SealedCatalog>(
    params.cat === 'onepiece' || params.cat === 'pokemon-jp' ? params.cat : settings.game === 'onepiece' ? 'onepiece' : 'pokemon',
  );
  const [groups, setGroups] = useState<SealedGroup[] | null>(null);
  const [filter, setFilter] = useState('');
  const [group, setGroup] = useState<SealedGroup | null>(null);
  const [products, setProducts] = useState<SealedProduct[] | null>(null);
  const [kind, setKind] = useState<SealedKind | 'todo'>('todo');
  const [rate, setRate] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  useEffect(() => {
    usdPerEur().then(setRate);
  }, []);

  // En la web, los parámetros de la dirección pueden llegar después del primer dibujo.
  useEffect(() => {
    if (params.cat === 'onepiece' || params.cat === 'pokemon-jp' || params.cat === 'pokemon') setCat(params.cat);
  }, [params.cat]);

  useEffect(() => {
    setGroups(null);
    setGroup(null);
    setProducts(null);
    setError(null);
    if (!ready) return;
    listSealedGroups(cat)
      .then(setGroups)
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo cargar'));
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
        .filter((p) => kind === 'todo' || kindOf(p.nombre) === kind)
        .sort(
          // Primero los productos sueltos (de más caro a más barato); al final los «case» y expositores, que son cajas de cajas.
          (a, b) => Number(isBulk(a.nombre)) - Number(isBulk(b.nombre)) || (refUsd(b.usd) ?? 0) - (refUsd(a.usd) ?? 0),
        ),
    [products, kind],
  );

  const catalog = CATALOGS.find((c) => c.code === cat)!;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: group ? group.nombre : 'Buscar sellado' }} />
      <ChipRow>
        {CATALOGS.map((c) => (
          <Chip key={c.code} label={c.label} active={cat === c.code} onPress={() => setCat(c.code)} />
        ))}
      </ChipRow>
      <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>{SEALED_SOURCE_NOTE}</Muted>
      {added ? <Text style={{ color: colors.positive, marginTop: spacing.sm }}>✓ {added}</Text> : null}
      {error ? <Text style={{ color: colors.negative, marginTop: spacing.md }}>{error}</Text> : null}

      {!group ? (
        <>
          <View style={{ height: spacing.md }} />
          <Field label="Expansión" value={filter} onChangeText={setFilter} placeholder="Ej.: Surging Sparks, 151, OP09…" />
          {!groups && !error ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.lg }} /> : null}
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
            const usd = refUsd(p.usd);
            const price = rate ? toEur(usd, rate) : undefined;
            return (
              <View key={p.id} style={[styles.row, { paddingHorizontal: 0, flexDirection: 'column', alignItems: 'stretch' }]}>
                <Pressable
                  onPress={() => setOpen(open === p.id ? null : p.id)}
                  style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}
                >
                  <View style={{ width: 64, height: 64, borderRadius: radius.sm, backgroundColor: '#fff', overflow: 'hidden' }}>
                    {p.imagen ? <Image source={{ uri: p.imagen }} style={{ width: 64, height: 64 }} contentFit="contain" /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={3}>
                      {p.nombre}
                    </Text>
                    <Muted style={{ fontSize: 11 }}>
                      {SEALED_KINDS.find((k) => k.code === kindOf(p.nombre))?.label}
                      {usd !== undefined ? ` · ${usd.toFixed(2)} $${p.usd.mercado === undefined ? ' (más barato a la venta)' : ''}` : ''}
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
                      rememberPrice(ref, price);
                      addSealed({
                        name: p.nombre,
                        kind: kindOf(p.nombre),
                        game: catalog.game,
                        lang: catalog.lang,
                        quantity: qty,
                        purchasePrice: wanted ? undefined : amount,
                        target: wanted ? amount : undefined,
                        wanted: wanted || undefined,
                        marketPrice: price,
                        usd,
                        priceSource: price !== undefined ? 'tcgplayer' : undefined,
                        priceDate: price !== undefined ? new Date().toISOString() : undefined,
                        tcg: ref,
                      });
                      setOpen(null);
                      setAdded(`${p.nombre} añadido a ${wanted ? '«Quiero»' : 'tu sellado'}.`);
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

function QuickAdd({ price, onAdd }: { price?: number; onAdd: (wanted: boolean, qty: number, amount?: number) => void }) {
  const [wanted, setWanted] = useState(false);
  const [qty, setQty] = useState('1');
  const [amount, setAmount] = useState('');
  return (
    <Card style={{ marginTop: spacing.sm }}>
      <ChipRow>
        <Chip label="📦 Lo tengo" active={!wanted} onPress={() => setWanted(false)} />
        <Chip label="⭐ Lo quiero" active={wanted} onPress={() => setWanted(true)} />
      </ChipRow>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Field label="Cantidad" value={qty} onChangeText={setQty} keyboardType="number-pad" />
        </View>
        <View style={{ flex: 2 }}>
          <Field
            label={wanted ? 'Avísame si baja de (€/u)' : 'Pagado (€/u)'}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder={wanted && price ? `Ej.: ${Math.floor(price * 0.9)}` : 'Opcional'}
          />
        </View>
      </View>
      <Button
        label={wanted ? 'Añadir a «Quiero»' : 'Añadir a mi sellado'}
        onPress={() => onAdd(wanted, Math.max(1, Math.round(parseAmount(qty) ?? 1)), amount.trim() ? parseAmount(amount) : undefined)}
      />
    </Card>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
