import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { BarcodeCamera } from '@/components/BarcodeCamera';
import { liveCameraSupported } from '@/components/CameraViewfinder';
import { QuickAdd } from '@/components/SealedQuickAdd';
import { Button, Card, Chip, ChipRow, Field, Muted, styles } from '@/components/ui';
import { lookupBarcode, normalizeBarcode, type BarcodeMatch } from '@/lib/barcode';
import { usdPerEur } from '@/lib/onepiece';
import { eur } from '@/lib/pricing';
import {
  cardmarketTwin,
  catalogInfo,
  getSealedProducts,
  kindOf,
  refEur,
  refUsd,
  rememberPrice,
  type SealedProduct,
} from '@/lib/sealedPrices';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/lib/theme';
import type { SealedRef } from '@/lib/types';

interface Option {
  ref: SealedRef;
  product: SealedProduct;
  price?: number;
}

/** Escanear el código de barras de una caja, ETB, blíster… y añadirlo con su precio. */
export default function BarcodeScreen() {
  const { barcodes, addSealed, learnBarcode, settings } = useStore();
  const [camera, setCamera] = useState(liveCameraSupported());
  const [typed, setTyped] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const [match, setMatch] = useState<BarcodeMatch | null | undefined>(undefined);
  const [options, setOptions] = useState<Option[]>([]);
  const [pick, setPick] = useState(0);
  const [loading, setLoading] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onCode = useCallback((c: string) => {
    setCamera(false);
    setCode(c);
  }, []);

  useEffect(() => {
    if (!code) return;
    let alive = true;
    setMatch(undefined);
    setOptions([]);
    setPick(0);
    setAdded(null);
    setLoading(true);
    (async () => {
      const m = await lookupBarcode(code, barcodes);
      if (!alive) return;
      setMatch(m);
      if (!m?.link.ref) return;
      const ref = m.link.ref;
      const rate = await usdPerEur();
      const opts: Option[] = [];
      try {
        const products = await getSealedProducts(ref.cat, ref.group);
        const p = products.find((x) => x.id === ref.product);
        if (p) opts.push({ ref, product: p, price: refEur(p, rate) });
      } catch {
        /* sin precio de esta fuente */
      }
      // Si es de TCGplayer, el mismo producto en Cardmarket (euros) va primero: es el mercado de aquí.
      if (catalogInfo(ref.cat).source !== 'cardmarket') {
        const twin = await cardmarketTwin(ref.cat, m.link.name, ref.set).catch(() => null);
        if (twin) opts.unshift({ ref: twin.ref, product: twin.product, price: refEur(twin.product, rate) });
      }
      if (alive) setOptions(opts);
    })()
      .catch(() => alive && setError('No se pudo consultar el código. Revisa la conexión.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [code, barcodes]);

  const submitTyped = () => {
    const c = normalizeBarcode(typed);
    if (!c) {
      setError('Ese número no parece un código de barras válido (13 cifras, o 12 si es de EE. UU.).');
      return;
    }
    setError(null);
    onCode(c);
  };

  const chosen = options[pick];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Escanear código de barras' }} />
      {camera ? (
        <BarcodeCamera onCode={onCode} onCancel={() => setCamera(false)} />
      ) : !code ? (
        <Card>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>Código de barras del producto</Text>
          <Muted style={{ marginTop: 4 }}>Apunta con la cámara a las barras de la caja, el ETB o el blíster. Se lee solo.</Muted>
          {liveCameraSupported() ? (
            <View style={{ marginTop: spacing.md }}>
              <Button label="📷 Abrir la cámara" onPress={() => setCamera(true)} />
            </View>
          ) : null}
        </Card>
      ) : null}

      {!code ? (
        <View style={{ marginTop: spacing.lg }}>
          <Field
            label="…o escribe los números"
            value={typed}
            onChangeText={setTyped}
            keyboardType="number-pad"
            placeholder="0820650859526"
            onSubmitEditing={submitTyped}
          />
          <Button label="Buscar código" variant="secondary" onPress={submitTyped} />
        </View>
      ) : null}
      {error ? <Text style={{ color: colors.negative, marginTop: spacing.md }}>{error}</Text> : null}

      {code ? (
        <View style={{ marginTop: spacing.md }}>
          <Muted>Código {code}</Muted>
          {match === undefined || loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.lg }} /> : null}

          {match === null && !loading ? (
            <Card style={{ marginTop: spacing.md }}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>Aún no conozco este código</Text>
              <Muted style={{ marginTop: 4 }}>
                Búscalo una vez y la app lo recordará: la próxima vez que lo escanees saldrá directamente. Los productos europeos (en español)
                no suelen estar en la lista de EE. UU., por eso hay que enseñárselos la primera vez.
              </Muted>
              <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
                <Button
                  label="🔎 Buscarlo y recordarlo"
                  onPress={() => router.push({ pathname: '/sellado/buscar', params: { ean: code } })}
                />
              </View>
            </Card>
          ) : null}

          {match && !loading ? (
            <Card style={{ marginTop: spacing.md }}>
              <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
                <View
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: radius.sm,
                    backgroundColor: match.link.ref?.image ? '#fff' : colors.surfaceAlt,
                    overflow: 'hidden',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {match.link.ref?.image ? (
                    <Image source={{ uri: match.link.ref.image }} style={{ width: 72, height: 72 }} contentFit="contain" />
                  ) : (
                    <Text style={{ fontSize: 32 }}>📦</Text>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>{match.link.name}</Text>
                  <Muted>
                    {match.link.ref?.set ?? ''}
                    {match.from === 'aprendido' ? ' · lo reconozco porque ya lo escaneaste' : ''}
                  </Muted>
                </View>
              </View>

              {options.length > 1 ? (
                <>
                  <Muted style={{ marginTop: spacing.md }}>Precio de:</Muted>
                  <ChipRow>
                    {options.map((o, i) => (
                      <Chip
                        key={`${o.ref.cat}-${o.ref.product}`}
                        label={`${catalogInfo(o.ref.cat).source === 'cardmarket' ? 'Cardmarket' : 'TCGplayer (EE. UU.)'} · ${o.price !== undefined ? eur(o.price) : 'sin precio'}`}
                        active={pick === i}
                        onPress={() => setPick(i)}
                      />
                    ))}
                  </ChipRow>
                </>
              ) : null}
              {chosen ? (
                <>
                  <Text style={{ color: colors.text, fontSize: 26, fontWeight: '800', marginTop: spacing.md }}>
                    {chosen.price !== undefined ? eur(chosen.price) : 'Sin precio ahora mismo'}
                  </Text>
                  <Muted style={{ fontSize: 11 }}>{catalogInfo(chosen.ref.cat).note}</Muted>
                </>
              ) : match.link.ref ? (
                <Muted style={{ marginTop: spacing.md }}>No he encontrado su precio ahora mismo. Puedes añadirlo igual.</Muted>
              ) : null}

              {added ? (
                <Text style={{ color: colors.positive, marginTop: spacing.md }}>✓ {added}</Text>
              ) : (
                <QuickAdd
                  price={chosen?.price}
                  onAdd={(wanted, qty, amount) => {
                    const ref = chosen?.ref ?? match.link.ref;
                    const product = chosen?.product;
                    const source = product?.eur ? ('cardmarket' as const) : ('tcgplayer' as const);
                    if (ref && chosen?.price !== undefined) rememberPrice(ref, chosen.price);
                    const name = product?.nombre ?? match.link.name;
                    const game = match.link.game ?? (settings.game === 'onepiece' ? 'onepiece' : 'pokemon');
                    const lang = match.link.lang ?? (ref ? catalogInfo(ref.cat).lang : 'es');
                    addSealed({
                      name,
                      kind: kindOf(name, product?.categoria),
                      game,
                      lang,
                      quantity: qty,
                      purchasePrice: wanted ? undefined : amount,
                      target: wanted ? amount : undefined,
                      wanted: wanted || undefined,
                      marketPrice: chosen?.price,
                      usd: product && !product.eur ? refUsd(product.usd) : undefined,
                      priceSource: chosen?.price !== undefined ? source : undefined,
                      priceDate: chosen?.price !== undefined ? new Date().toISOString() : undefined,
                      tcg: ref,
                    });
                    // Recuerda el código con la fuente que has elegido.
                    learnBarcode(code, { ...match.link, name, ref, game, lang, kind: kindOf(name, product?.categoria) });
                    setAdded(`${name} añadido a ${wanted ? '«Quiero»' : 'tu sellado'}.`);
                  }}
                />
              )}
            </Card>
          ) : null}

          <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
            <Button
              label="Escanear otro"
              variant="secondary"
              onPress={() => {
                setCode(null);
                setTyped('');
                setMatch(undefined);
                setCamera(liveCameraSupported());
              }}
            />
            {added ? <Button label="Ver mi sellado" variant="secondary" onPress={() => router.push('/sellado')} /> : null}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
