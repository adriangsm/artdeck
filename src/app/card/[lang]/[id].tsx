import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { HoloCardViewer, isShiny } from '@/components/HoloCard';
import { Button, Card, Chip, ChipRow, EmptyState, Field, Loading, Muted, SectionTitle, styles } from '@/components/ui';
import { cardmarketPrice, eur, estimatePrice, shortTermChange } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { CardPlaceholder } from '@/components/CardPlaceholder';
import { MarketPanel } from '@/components/MarketPanel';
import { PriceChart } from '@/components/PriceChart';
import { useAlerts } from '@/lib/alerts';
import { chartPoints } from '@/lib/history';
import { fxInfo, getOpRaw, isOnePiece, type OpRawCard } from '@/lib/onepiece';
import { cardFallbacks, getCard, imageUrl, languageLabel, LANGUAGES, type CardDetail, type TcgplayerVariantPrice } from '@/lib/tcgdex';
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
  const { history } = useAlerts();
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
  const [viewer, setViewer] = useState(false);
  const [opInfo, setOpInfo] = useState<{ card: OpRawCard; versions: OpRawCard[] } | null>(null);
  const op = isOnePiece(id ?? '');

  useEffect(() => {
    if (op) getOpRaw(id).then(setOpInfo, () => setOpInfo(null));
  }, [id, op]);

  useEffect(() => {
    getCard(lang, id).then(
      async (c) => {
        setCard(c);
        if (!op && (!c.image || !c.name)) {
          const fb = await cardFallbacks(lang, c);
          setCard({ ...c, image: fb.image ?? c.image, name: c.name || fb.name || `${c.set.name} ${c.localId}` });
          setImageFromEn(fb.imageFallback);
        }
        // Acabado por defecto según las variantes que existen.
        if (c.variants && !c.variants.normal) {
          setFinish(c.variants.holo ? 'holo' : c.variants.reverse ? 'reverse' : 'normal');
        }
      },
      (e: Error) => setError(e.message),
    );
  }, [lang, id, op]);

  const availableFinishes = useMemo(() => {
    const v = card?.variants;
    const list = v ? FINISHES.filter((f) => v[f.code] === true) : FINISHES;
    return list.length > 0 ? list : FINISHES.slice(0, 1);
  }, [card]);

  if (error) return <EmptyState title="No se pudo cargar la carta" hint={error} />;
  if (!card) return <Loading />;

  const ref: CardRef = {
    game: op ? 'onepiece' : 'pokemon',
    cardId: card.id,
    lang,
    name: card.name,
    setName: card.set.name,
    localId: card.localId,
    image: card.image,
  };
  const shownImage = imageFailed ? undefined : card.image;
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
        <Pressable
          onPress={() => shownImage && setViewer(true)}
          accessibilityLabel={shownImage ? 'Ver la carta en grande' : undefined}
          style={{ width: 260, height: 362, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surfaceAlt }}
        >
          {shownImage ? (
            <Image
              source={{ uri: imageUrl(shownImage, 'high') }}
              style={{ flex: 1 }}
              contentFit="contain"
              transition={200}
              onError={() => setImageFailed(true)}
            />
          ) : (
            <CardPlaceholder
              name={card.name}
              number={card.set.cardCount.official ? `${card.localId}/${card.set.cardCount.official}` : card.localId}
              setName={card.set.name}
              rarity={card.rarity}
              size="large"
            />
          )}
        </Pressable>
        {shownImage ? (
          <Muted style={{ marginTop: spacing.xs, fontSize: 11 }}>Toca la carta para verla en grande con su brillo</Muted>
        ) : null}
        {viewer && shownImage ? (
          <HoloCardViewer
            uri={imageUrl(shownImage, 'high') ?? shownImage}
            name={card.name}
            shiny={isShiny(card.rarity)}
            onClose={() => setViewer(false)}
          />
        ) : null}
        {imageFromEn && !imageFailed ? <Muted style={{ marginTop: spacing.xs, fontSize: 11 }}>Imagen de la edición en inglés</Muted> : null}
      </View>

      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '800', marginTop: spacing.lg }}>{card.name}</Text>
      <Muted>
        {card.set.name} · {card.localId}
        {card.set.cardCount.official ? `/${card.set.cardCount.official}` : ''} · {languageLabel(lang)}
      </Muted>
      <Muted>{[card.rarity, card.illustrator ? `Ilustr. ${card.illustrator}` : null].filter(Boolean).join(' · ')}</Muted>
      {owned.length > 0 ? (
        <Text style={{ color: colors.accent, marginTop: spacing.sm }}>
          Tienes {owned.reduce((n, c) => n + c.quantity, 0)} copia(s) en este idioma
        </Text>
      ) : null}
      {owned.find((c) => c.pregrade)?.pregrade ? (
        <Muted style={{ marginTop: 2 }}>
          Pregradeo:{' '}
          {Object.entries(owned.find((c) => c.pregrade)!.pregrade!.grades)
            .map(([k, v]) => `${k} ${v.replace(/^[^\d]*(\d+(\.5)?)$/, '$1')}`)
            .join(' · ')}
        </Muted>
      ) : null}

      {!op ? <LanguageSwitch lang={lang} cardId={card.id} /> : null}

      {op && opInfo ? <OnePieceInfo info={opInfo} /> : null}

      {!op ? (
        <>
          <SectionTitle>Acabado</SectionTitle>
          <ChipRow>
            {availableFinishes.map((f) => (
              <Chip key={f.code} label={f.label} active={finish === f.code} onPress={() => setFinish(f.code)} />
            ))}
          </ChipRow>
        </>
      ) : null}

      <SectionTitle>Precio de mercado</SectionTitle>
      <Card>
        {cm ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <View>
                <Muted>{op ? 'Precio de mercado (TCGplayer)' : 'Tendencia Cardmarket'}</Muted>
                <Text style={{ color: colors.text, fontSize: 28, fontWeight: '800' }}>{eur(cm.trend)}</Text>
              </View>
              {change !== undefined ? (
                <Text style={{ color: change >= 0 ? colors.positive : colors.negative, fontWeight: '700' }}>
                  {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(1).replace('.', ',')} % (7d vs 30d)
                </Text>
              ) : null}
            </View>
            {op ? (
              <View style={{ flexDirection: 'row', gap: spacing.xl, marginTop: spacing.md }}>
                <PriceCell label="Desde (en venta)" value={eur(cm.low)} />
                {opInfo?.card.market_price ? (
                  <PriceCell label="En dólares" value={`${opInfo.card.market_price.toFixed(2).replace('.', ',')} $`} />
                ) : null}
              </View>
            ) : (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.md }}>
                <PriceCell label="Desde" value={eur(cm.low)} />
                <PriceCell label="Media" value={eur(cm.avg)} />
                <PriceCell label="Media 7d" value={eur(cm.avg7)} />
                <PriceCell label="Media 30d" value={eur(cm.avg30)} />
              </View>
            )}
            {tcgVariant?.marketPrice ? (
              <Muted style={{ marginTop: spacing.md }}>TCGplayer (EE. UU.): {tcgVariant.marketPrice.toFixed(2).replace('.', ',')} $</Muted>
            ) : null}
            <Muted style={{ marginTop: spacing.sm, fontSize: 11 }}>
              {op
                ? `Mercado de TCGplayer (EE. UU.) pasado a euros · cambio ${fxInfo()?.fuente === 'aproximado' ? 'aproximado' : 'del BCE'}${cm.updated ? ` · act. ${cm.updated.slice(0, 10)}` : ''}`
                : `Precio agregado de Cardmarket (todos los idiomas)${cm.updated ? ` · act. ${cm.updated.slice(0, 10)}` : ''}`}
            </Muted>
          </>
        ) : (
          <Muted>Sin precio disponible para esta carta todavía.</Muted>
        )}
      </Card>

      {cm ? (
        <>
          <SectionTitle>Evolución del precio</SectionTitle>
          <Card>
            <PriceChart {...chartPoints(history, lang, card, finish)} />
          </Card>
        </>
      ) : null}

      <SectionTitle>Precio por estado (sin gradear)</SectionTitle>
      <ChipRow>
        {CONDITIONS.map((c) => (
          <Chip key={c.code} label={c.code} active={condition === c.code} onPress={() => setCondition(c.code)} />
        ))}
      </ChipRow>
      <Card style={{ marginTop: spacing.sm }}>
        <Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>{eur(estimate)}</Text>
        <Muted>{CONDITIONS.find((c) => c.code === condition)?.label} · estimación a partir de la tendencia</Muted>
      </Card>

      {!op ? (
        <>
          <SectionTitle>Precio por nota (gradeada)</SectionTitle>
          <MarketPanel lang={lang} cardId={card.id} />
        </>
      ) : null}

      {saved ? <Text style={{ color: colors.positive, marginTop: spacing.lg, fontWeight: '600' }}>✓ {saved}</Text> : null}

      {mode === null ? (
        <View style={{ marginTop: spacing.lg }}>
          <Button
            label="Añadir a mi colección"
            onPress={() => {
              setPrice('');
              setMode('coleccion');
            }}
          />
          <Button
            label={wished ? 'Ya está en tu lista de deseos' : 'Añadir a deseos'}
            variant="secondary"
            disabled={wished}
            onPress={() => {
              setPrice('');
              setMode('deseos');
            }}
          />
          <Button
            label="🛡️ ¿Es auténtica?"
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: '/autenticidad',
                params: { lang, cardId: card.id, name: card.name, ...(card.image ? { image: card.image } : {}) },
              })
            }
          />
          <Button
            label="🏷️ ¿Es buena oferta?"
            variant="secondary"
            onPress={() => router.push({ pathname: '/oferta', params: { lang, cardId: card.id } })}
          />
          <Button
            label="🔍 Pregradear esta carta"
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: '/pregradeo',
                params: {
                  lang,
                  cardId: card.id,
                  name: card.name,
                  ...(card.image ? { image: card.image } : {}),
                  ...(owned[0] ? { itemId: owned[0].id } : {}),
                },
              })
            }
          />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                label="Registrar compra"
                variant="secondary"
                onPress={() => {
                  setPrice(estimate?.toFixed(2) ?? '');
                  setMode('compra');
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label="Registrar venta"
                variant="secondary"
                onPress={() => {
                  setPrice(estimate?.toFixed(2) ?? '');
                  setMode('venta');
                }}
              />
            </View>
          </View>
        </View>
      ) : (
        <Card style={{ marginTop: spacing.lg }}>
          <Text style={[styles.rowTitle, { marginBottom: spacing.md }]}>
            {mode === 'coleccion'
              ? 'Añadir a mi colección'
              : mode === 'deseos'
                ? 'Añadir a deseos'
                : mode === 'compra'
                  ? 'Registrar compra'
                  : 'Registrar venta'}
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
              <Field
                label="Comisiones y envío (€, opcional)"
                value={fees}
                onChangeText={setFees}
                keyboardType="decimal-pad"
                placeholder="0,00"
              />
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

function versionLabel(v: OpRawCard): string {
  const last = /\(([^)]*)\)\s*$/.exec(v.card_name)?.[1];
  return last && !/^\d+$/.test(last) ? last : 'Normal';
}

function OnePieceInfo({ info }: { info: { card: OpRawCard; versions: OpRawCard[] } }) {
  const c = info.card;
  const facts = [
    c.card_type,
    c.card_color,
    c.rarity,
    c.card_cost ? `Coste ${c.card_cost}` : null,
    c.card_power ? `Poder ${c.card_power}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const others = info.versions.filter((v) => v.card_image_id !== c.card_image_id);
  return (
    <>
      {facts ? <Muted style={{ marginTop: 4 }}>{facts}</Muted> : null}
      {c.card_text ? (
        <Card style={{ marginTop: spacing.md }}>
          <Text style={{ color: colors.text, lineHeight: 20 }}>{c.card_text}</Text>
        </Card>
      ) : null}
      {others.length ? (
        <>
          <SectionTitle>Otras versiones</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {others.map((v) => (
              <Text
                key={v.card_image_id}
                onPress={() => router.replace(`/card/en/op:${v.card_image_id}`)}
                style={[styles.chip, { color: colors.text, marginRight: spacing.sm }]}
              >
                {versionLabel(v)}
                {v.market_price ? ` · ${v.market_price.toFixed(0)} $` : ''}
              </Text>
            ))}
          </ScrollView>
        </>
      ) : null}
    </>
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

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';

const SHORT: Record<string, string> = { 'pt-br': 'PT', 'zh-tw': 'ZH-TW', 'zh-cn': 'ZH-CN' };

/** Cambia el idioma de esta carta sin tocar Ajustes. Si no existe en ese idioma, lo dice. */
function LanguageSwitch({ lang, cardId }: { lang: string; cardId: string }) {
  const [checking, setChecking] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const go = async (code: string) => {
    if (code === lang || checking) return;
    setChecking(code);
    try {
      await getCard(code, cardId);
      router.replace(`/card/${code}/${encodeURIComponent(cardId)}`);
    } catch {
      setMissing((m) => [...m, code]);
    } finally {
      setChecking(null);
    }
  };
  const lastMissing = missing[missing.length - 1];
  return (
    <View style={{ marginTop: spacing.md }}>
      <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700', marginBottom: 4 }}>IDIOMA DE LA CARTA</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {LANGUAGES.filter((l) => !missing.includes(l.code)).map((l) => (
          <Chip
            key={l.code}
            label={checking === l.code ? '…' : (SHORT[l.code] ?? l.code.toUpperCase())}
            active={l.code === lang}
            onPress={() => go(l.code)}
          />
        ))}
      </ScrollView>
      {lastMissing ? (
        <Muted style={{ marginTop: 4, fontSize: 11 }}>Esta carta no existe en {languageLabel(lastMissing)} con este número.</Muted>
      ) : null}
    </View>
  );
}
