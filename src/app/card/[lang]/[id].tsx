import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, ChipRow, EmptyState, Field, Loading, Muted, SectionTitle, styles } from '@/components/ui';
import { cardmarketPrice, eur, estimatePrice, shortTermChange } from '@/lib/pricing';
import { photoSupported, pickCardPhoto } from '@/lib/photo';
import { imageKey, useStore } from '@/lib/store';
import { cardImageFallback, getCard, imageUrl, languageLabel, type CardDetail, type TcgplayerVariantPrice } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';
import { CONDITIONS, FINISHES, type CardRef, type Condition, type Finish, type TransactionKind } from '@/lib/types';

type Mode = null | 'coleccion' | 'deseos' | 'compra' | 'venta';

function parseNum(s: string): number | undefined {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

export default function CardScreen() {
  const { lang, id } = useLocalSearchParams<{ lang: string; id: string }>();
  const store = useStore();
  const [card, setCard] = useState<CardDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>(null);
  const [condition, setCondition] = useState<Condition>('NM');
  const [finish, setFinish] = useState<Finish>('normal');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('');
  const [fees, setFees] = useState('');
  const [who, setWho] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [imageFromEn, setImageFromEn] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    getCard(lang, id).then(
      async (c) => {
        setCard(c);
        if (!c.image) {
          const img = await cardImageFallback(lang, c);
          if (img) {
            setCard({ ...c, image: img });
            setImageFromEn(true);
          }
        }
        // Acabado por defecto según las variantes que existen.
        if (c.variants && !c.variants.normal) {
          setFinish(c.variants.holo ? 'holo' : c.variants.reverse ? 'reverse' : 'normal');
        }
      },
      (e: Error) => setError(e.message),
    );
  }, [lang, id]);

  const availableFinishes = useMemo(
    () => {
      const v = card?.variants;
      const list = v ? FINISHES.filter((f) => v[f.code] === true) : FINISHES;
      return list.length > 0 ? list : FINISHES.slice(0, 1);
    },
    [card],
  );

  if (error) return <EmptyState title="No se pudo cargar la carta" hint={error} />;
  if (!card) return <Loading />;

  const ref: CardRef = {
    game: 'pokemon',
    cardId: card.id,
    lang,
    name: card.name,
    setName: card.set.name,
    localId: card.localId,
    image: card.image,
  };
  const custom = store.customImages[imageKey(lang, card.id)];
  const shownImage = custom ?? (imageFailed ? undefined : card.image);
  const onPickPhoto = async () => {
    try {
      const dataUrl = await pickCardPhoto();
      if (dataUrl) await store.setCustomImage(lang, card.id, dataUrl);
    } catch {
      // Foto no válida: no hacemos nada.
    }
  };
  const cm = cardmarketPrice(card, finish);
  const change = shortTermChange(cm);
  const estimate = estimatePrice(card, finish, condition);
  const owned = store.collection.filter((c) => c.cardId === card.id && c.lang === lang);
  const wished = store.isWished(card.id, lang);
  const tcg = card.pricing?.tcgplayer;
  const tcgVariant = tcg
    ? ((tcg[finish === 'reverse' ? 'reverse' : finish === 'holo' ? 'holo' : 'normal'] ?? tcg.normal) as TcgplayerVariantPrice | undefined)
    : undefined;

  const flash = (msg: string) => {
    setSaved(msg);
    setMode(null);
    setTimeout(() => setSaved(null), 2500);
  };

  const submit = () => {
    const quantity = Math.max(1, parseInt(qty, 10) || 1);
    if (mode === 'coleccion') {
      store.addToCollection({ ...ref, condition, finish, quantity, purchasePrice: parseNum(price) });
      flash('Añadida a tu colección');
    } else if (mode === 'deseos') {
      store.addToWishlist({ ...ref, maxPrice: parseNum(price) });
      flash('Añadida a tu lista de deseos');
    } else if (mode === 'compra' || mode === 'venta') {
      const unitPrice = parseNum(price);
      if (unitPrice === undefined) return;
      store.addTransaction({
        ...ref,
        kind: mode as TransactionKind,
        condition,
        finish,
        quantity,
        unitPrice,
        fees: parseNum(fees),
        counterparty: who.trim() || undefined,
        date: new Date().toISOString(),
      });
      if (mode === 'compra') {
        store.addToCollection({ ...ref, condition, finish, quantity, purchasePrice: unitPrice });
      }
      flash(mode === 'compra' ? 'Compra registrada y añadida a tu colección' : 'Venta registrada');
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: card.name }} />
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: 260, height: 362, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surfaceAlt }}>
          {shownImage ? (
            <Image
              source={{ uri: imageUrl(shownImage, 'high') }}
              style={{ flex: 1 }}
              contentFit="contain"
              transition={200}
              onError={() => !custom && setImageFailed(true)}
            />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg }}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 18, textAlign: 'center' }}>{card.name}</Text>
              <Muted style={{ marginTop: spacing.sm }}>{card.localId}</Muted>
              <Muted style={{ marginTop: spacing.md, textAlign: 'center' }}>Esta carta aún no tiene imagen en ninguna base de datos</Muted>
            </View>
          )}
        </View>
        {custom ? (
          <Muted style={{ marginTop: spacing.xs, fontSize: 11 }}>Tu foto</Muted>
        ) : imageFromEn && !imageFailed ? (
          <Muted style={{ marginTop: spacing.xs, fontSize: 11 }}>Imagen de la edición en inglés</Muted>
        ) : null}
        {photoSupported ? (
          <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm }}>
            {!shownImage || custom ? (
              <Text onPress={onPickPhoto} style={{ color: colors.accent, fontWeight: '600' }}>
                {custom ? 'Cambiar mi foto' : '📷 Poner mi foto'}
              </Text>
            ) : (
              <Text onPress={onPickPhoto} style={{ color: colors.textMuted, fontSize: 12 }}>
                Usar mi propia foto
              </Text>
            )}
            {custom ? (
              <Text onPress={() => store.setCustomImage(lang, card.id, undefined)} style={{ color: colors.textMuted }}>
                Quitar mi foto
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '800', marginTop: spacing.lg }}>{card.name}</Text>
      <Muted>
        {card.set.name} · {card.localId}/{card.set.cardCount.official} · {languageLabel(lang)}
      </Muted>
      <Muted>
        {[card.rarity, card.illustrator ? `Ilustr. ${card.illustrator}` : null].filter(Boolean).join(' · ')}
      </Muted>
      {owned.length > 0 ? (
        <Text style={{ color: colors.accent, marginTop: spacing.sm }}>
          Tienes {owned.reduce((n, c) => n + c.quantity, 0)} copia(s) en este idioma
        </Text>
      ) : null}

      <SectionTitle>Acabado</SectionTitle>
      <ChipRow>
        {availableFinishes.map((f) => (
          <Chip key={f.code} label={f.label} active={finish === f.code} onPress={() => setFinish(f.code)} />
        ))}
      </ChipRow>

      <SectionTitle>Precio de mercado</SectionTitle>
      <Card>
        {cm ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <View>
                <Muted>Tendencia Cardmarket</Muted>
                <Text style={{ color: colors.text, fontSize: 28, fontWeight: '800' }}>{eur(cm.trend)}</Text>
              </View>
              {change !== undefined ? (
                <Text style={{ color: change >= 0 ? colors.positive : colors.negative, fontWeight: '700' }}>
                  {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(1).replace('.', ',')} % (7d vs 30d)
                </Text>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.md }}>
              <PriceCell label="Desde" value={eur(cm.low)} />
              <PriceCell label="Media" value={eur(cm.avg)} />
              <PriceCell label="Media 7d" value={eur(cm.avg7)} />
              <PriceCell label="Media 30d" value={eur(cm.avg30)} />
            </View>
            {tcgVariant?.marketPrice ? (
              <Muted style={{ marginTop: spacing.md }}>TCGplayer (EE. UU.): {tcgVariant.marketPrice.toFixed(2).replace('.', ',')} $</Muted>
            ) : null}
            <Muted style={{ marginTop: spacing.sm, fontSize: 11 }}>
              Precio agregado de Cardmarket (todos los idiomas){cm.updated ? ` · act. ${cm.updated.slice(0, 10)}` : ''}
            </Muted>
          </>
        ) : (
          <Muted>Sin precio disponible para esta carta todavía.</Muted>
        )}
      </Card>

      <SectionTitle>Precio estimado por estado</SectionTitle>
      <ChipRow>
        {CONDITIONS.map((c) => (
          <Chip key={c.code} label={c.code} active={condition === c.code} onPress={() => setCondition(c.code)} />
        ))}
      </ChipRow>
      <Card style={{ marginTop: spacing.sm }}>
        <Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>{eur(estimate)}</Text>
        <Muted>
          {CONDITIONS.find((c) => c.code === condition)?.label} · estimación a partir de la tendencia
        </Muted>
      </Card>

      {saved ? <Text style={{ color: colors.positive, marginTop: spacing.lg, fontWeight: '600' }}>✓ {saved}</Text> : null}

      {mode === null ? (
        <View style={{ marginTop: spacing.lg }}>
          <Button label="Añadir a mi colección" onPress={() => { setPrice(''); setMode('coleccion'); }} />
          <Button
            label={wished ? 'Ya está en tu lista de deseos' : 'Añadir a deseos'}
            variant="secondary"
            disabled={wished}
            onPress={() => { setPrice(''); setMode('deseos'); }}
          />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button label="Registrar compra" variant="secondary" onPress={() => { setPrice(estimate?.toFixed(2) ?? ''); setMode('compra'); }} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Registrar venta" variant="secondary" onPress={() => { setPrice(estimate?.toFixed(2) ?? ''); setMode('venta'); }} />
            </View>
          </View>
        </View>
      ) : (
        <Card style={{ marginTop: spacing.lg }}>
          <Text style={[styles.rowTitle, { marginBottom: spacing.md }]}>
            {mode === 'coleccion' ? 'Añadir a mi colección' : mode === 'deseos' ? 'Añadir a deseos' : mode === 'compra' ? 'Registrar compra' : 'Registrar venta'}
          </Text>
          {mode !== 'deseos' ? (
            <>
              <Muted>
                Estado: {condition} · Acabado: {FINISHES.find((f) => f.code === finish)?.label} · Idioma: {languageLabel(lang)}
              </Muted>
              <View style={{ height: spacing.md }} />
              <Field label="Cantidad" value={qty} onChangeText={setQty} keyboardType="number-pad" />
            </>
          ) : null}
          <Field
            label={
              mode === 'coleccion'
                ? 'Precio pagado por unidad (€, opcional)'
                : mode === 'deseos'
                  ? 'Avisar si baja de (€, opcional)'
                  : 'Precio por unidad (€)'
            }
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            placeholder="0,00"
          />
          {mode === 'compra' || mode === 'venta' ? (
            <>
              <Field label="Comisiones y envío (€, opcional)" value={fees} onChangeText={setFees} keyboardType="decimal-pad" placeholder="0,00" />
              <Field label={mode === 'compra' ? 'Vendedor (opcional)' : 'Comprador (opcional)'} value={who} onChangeText={setWho} />
            </>
          ) : null}
          <Button label="Guardar" onPress={submit} disabled={(mode === 'compra' || mode === 'venta') && parseNum(price) === undefined} />
          <Button label="Cancelar" variant="secondary" onPress={() => setMode(null)} />
        </Card>
      )}
    </ScrollView>
  );
}

function PriceCell({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Muted style={{ fontSize: 11 }}>{label}</Muted>
      <Text style={{ color: colors.text, fontWeight: '600' }}>{value}</Text>
    </View>
  );
}
