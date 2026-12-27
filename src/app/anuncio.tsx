import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, ChipRow, EmptyState, Muted, SectionTitle, styles } from '@/components/ui';
import { estimatePrice, eur, round2 } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { getCard, languageLabel, type CardDetail } from '@/lib/tcgdex';
import { colors, radius, spacing } from '@/lib/theme';
import { CONDITIONS, type CollectionItem } from '@/lib/types';

type Platform = 'cardmarket' | 'wallapop' | 'vinted' | 'ebay';

const PLATFORMS: { code: Platform; label: string; fee: number; fixed: number; note: string }[] = [
  { code: 'cardmarket', label: 'Cardmarket', fee: 5, fixed: 0, note: 'Cardmarket cobra un 5 % al vendedor.' },
  {
    code: 'wallapop',
    label: 'Wallapop',
    fee: 0,
    fixed: 0,
    note: 'En Wallapop la comisión la paga quien compra (si usa el envío de Wallapop).',
  },
  { code: 'vinted', label: 'Vinted', fee: 0, fixed: 0, note: 'En Vinted la comisión la paga quien compra.' },
  { code: 'ebay', label: 'eBay', fee: 13, fixed: 0.35, note: 'eBay cobra en torno al 13 % más una pequeña cantidad fija por venta.' },
];

const LANG_EN: Record<string, string> = {
  es: 'Spanish',
  en: 'English',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  'pt-br': 'Portuguese',
  ja: 'Japanese',
  ko: 'Korean',
  'zh-tw': 'Chinese',
  'zh-cn': 'Chinese',
  id: 'Indonesian',
  th: 'Thai',
};

/** Recorta sin partir palabras. */
function fit(t: string, max: number): string {
  const clean = t.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max + 1);
  return cut.slice(0, cut.lastIndexOf(' ') > max * 0.6 ? cut.lastIndexOf(' ') : max).trim();
}

/** Textos de anuncio listos para copiar: título, descripción y precio. */
function buildListing(item: CollectionItem, platform: Platform) {
  const game = item.game === 'onepiece' ? 'One Piece' : 'Pokémon';
  const cond = CONDITIONS.find((c) => c.code === item.condition)?.label ?? item.condition;
  const finish =
    item.finish === 'holo' ? ' Holo' : item.finish === 'reverse' ? ' Reverse Holo' : item.finish === 'firstEdition' ? ' 1ª Edición' : '';
  const grade = item.graded ? `${item.graded.company} ${item.graded.grade}` : '';
  const number = item.localId ? ` ${item.localId}` : '';
  if (platform === 'ebay') {
    const t = `${item.name}${number} ${item.setName ?? ''}${finish.replace('1ª Edición', '1st Edition')} ${grade || cond} ${LANG_EN[item.lang] ?? item.lang} ${game} TCG`;
    const d = [
      `${game} TCG card: ${item.name}${number} from ${item.setName ?? ''}.`,
      `Language: ${LANG_EN[item.lang] ?? item.lang}.`,
      item.graded ? `Graded ${grade}${item.graded.cert ? ` (cert. ${item.graded.cert})` : ''}.` : `Condition: ${cond} (see photos).`,
      'Shipped in a sleeve + toploader, inside a rigid envelope. Combined shipping available.',
      'The photos show the actual card you will receive.',
    ].join('\n');
    return { title: fit(t, 80), text: d };
  }
  const t =
    platform === 'cardmarket'
      ? `${item.name}${number} · ${item.setName ?? ''}`
      : `${game} ${item.name}${number} ${item.setName ?? ''}${finish} ${grade || item.condition} ${languageLabel(item.lang)}`;
  const d = [
    `Carta ${game}: ${item.name}${number} de ${item.setName ?? ''}${finish ? ` (${finish.trim()})` : ''}.`,
    `Idioma: ${languageLabel(item.lang)}.`,
    item.graded ? `Gradeada ${grade}${item.graded.cert ? ` (certificado ${item.graded.cert})` : ''}.` : `Estado: ${cond} (mira las fotos).`,
    'Envío con funda y toploader, dentro de sobre rígido. Hago descuento si compras varias.',
    'Las fotos son de la carta real que recibirás.',
  ].join('\n');
  return { title: fit(t, platform === 'wallapop' ? 50 : 100), text: d };
}

export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { collection } = useStore();
  const item = collection.find((c) => c.id === id);
  const [platform, setPlatform] = useState<Platform>('wallapop');
  const [detail, setDetail] = useState<CardDetail | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (item) getCard(item.lang, item.cardId).then(setDetail, () => setDetail(null));
  }, [item]);

  const listing = useMemo(() => (item ? buildListing(item, platform) : null), [item, platform]);
  if (!item || !listing) return <EmptyState title="Esta carta ya no está en tu colección" />;

  const market = item.graded?.value ?? estimatePrice(detail ?? undefined, item.finish, item.condition);
  const p = PLATFORMS.find((x) => x.code === platform)!;
  const asking = market !== undefined ? round2(market * 1.05) : undefined;
  const quick = market !== undefined ? round2(market * 0.9) : undefined;
  const net = (price: number) => round2(price * (1 - p.fee / 100) - p.fixed);

  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied('No se pudo copiar: mantén pulsado el texto para seleccionarlo.');
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'Anuncio para vender' }} />
      <Text style={[styles.rowTitle, { fontSize: 17 }]}>
        {item.name} · {item.localId}
      </Text>
      <Muted>
        {item.setName} · {languageLabel(item.lang)} · {item.graded ? `${item.graded.company} ${item.graded.grade}` : item.condition}
      </Muted>
      <View style={{ height: spacing.md }} />
      <ChipRow>
        {PLATFORMS.map((x) => (
          <Chip key={x.code} label={x.label} active={platform === x.code} onPress={() => setPlatform(x.code)} />
        ))}
      </ChipRow>

      <Card style={{ marginTop: spacing.md }}>
        <Muted>Precio recomendado</Muted>
        {market !== undefined ? (
          <>
            <Text style={{ color: colors.text, fontSize: 26, fontWeight: '800' }}>{eur(asking)}</Text>
            <Muted>
              Para vender rápido: {eur(quick)} · valor de mercado {eur(market)}
              {item.graded?.value ? ' (tu valor de gradeada)' : ''}
            </Muted>
            <Text style={{ color: colors.text, marginTop: spacing.sm }}>
              Te quedarían unos {eur(net(asking!))} (o {eur(net(quick!))} si lo bajas). {p.note}
            </Text>
            {item.purchasePrice !== undefined ? (
              <Muted style={{ marginTop: 4 }}>
                Pagaste {eur(item.purchasePrice)}: ganarías {eur(round2(net(asking!) - item.purchasePrice))}.
              </Muted>
            ) : null}
            <Pressable onPress={() => copy('Precio copiado', String(asking).replace('.', ','))} style={copyBtn}>
              <Text style={copyText}>Copiar precio</Text>
            </Pressable>
          </>
        ) : (
          <Muted>Sin precio de mercado para esta carta: mira ventas parecidas antes de poner el tuyo.</Muted>
        )}
        <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>
          Comisiones aproximadas: compruébalas en la plataforma antes de publicar.
        </Muted>
      </Card>

      <SectionTitle>Título</SectionTitle>
      <Card>
        <Text selectable style={{ color: colors.text }}>
          {listing.title}
        </Text>
        <Pressable onPress={() => copy('Título copiado', listing.title)} style={copyBtn}>
          <Text style={copyText}>Copiar título</Text>
        </Pressable>
      </Card>

      <SectionTitle>Descripción</SectionTitle>
      <Card>
        <Text selectable style={{ color: colors.text, lineHeight: 20 }}>
          {listing.text}
        </Text>
        <Pressable onPress={() => copy('Descripción copiada', listing.text)} style={copyBtn}>
          <Text style={copyText}>Copiar descripción</Text>
        </Pressable>
      </Card>
      {copied ? <Text style={{ color: colors.positive, marginTop: spacing.sm, textAlign: 'center' }}>✓ {copied}</Text> : null}

      <SectionTitle>Fotos</SectionTitle>
      <Muted>
        Haz fotos tuyas de la carta real: delante, detrás y un primer plano de las esquinas, con luz de día y fondo liso. Las imágenes
        oficiales no valen para vender: quien compra quiere ver el estado. Si la pregradeaste, ya tienes esas fotos en tu historial.
      </Muted>
      <Button label="Ver mis pregradeos" variant="secondary" onPress={() => router.push('/pregradeos')} />
    </ScrollView>
  );
}

const copyBtn = {
  marginTop: spacing.sm,
  alignSelf: 'flex-start' as const,
  paddingHorizontal: 12,
  paddingVertical: 6,
  borderRadius: radius.sm,
  backgroundColor: colors.accent,
};
const copyText = { color: '#111', fontWeight: '700' as const, fontSize: 13 };

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
