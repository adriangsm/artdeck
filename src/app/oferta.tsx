import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { NumberField, parseAmount } from '@/components/NumberField';
import { Button, Card, CardThumb, Chip, ChipRow, Field, Muted, SectionTitle, styles } from '@/components/ui';
import { DEAL_TEXT, judgeDeal } from '@/lib/deal';
import { marketByLanguageAndGrade, type LanguagePrice } from '@/lib/marketData';
import { isOnePiece, usdPerEur } from '@/lib/onepiece';
import { cardmarketPrice, CONDITION_FACTOR, eur, round2 } from '@/lib/pricing';
import { findCandidates, parseNumbers, type ScanCandidate } from '@/lib/scan';
import { useStore } from '@/lib/store';
import { getCard, imageUrl, languageLabel, type CardDetail } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';
import { CONDITIONS, FINISHES, GRADING_COMPANIES, type Condition, type Finish } from '@/lib/types';

const GRADES = ['10', '9.5', '9', '8.5', '8', '7'];

export default function DealScreen() {
  const params = useLocalSearchParams<{ lang?: string; cardId?: string }>();
  const { settings } = useStore();
  const [lang, setLang] = useState(params.lang ?? settings.catalogLang);
  const [card, setCard] = useState<CardDetail | null>(null);
  const [loadingCard, setLoadingCard] = useState(false);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<ScanCandidate[] | null>(null);
  const [price, setPrice] = useState<number | undefined>();
  const [shipping, setShipping] = useState<number | undefined>();
  const [condition, setCondition] = useState<Condition>('NM');
  const [finish, setFinish] = useState<Finish>('normal');
  const [grader, setGrader] = useState<string | null>(null);
  const [grade, setGrade] = useState('10');
  const [graded, setGraded] = useState<{ loading?: boolean; data?: LanguagePrice[]; error?: string; usd?: number }>({});

  async function open(l: string, id: string) {
    setLoadingCard(true);
    try {
      const c = await getCard(l, id);
      setCard(c);
      setLang(l);
      const v = c.variants ?? {};
      setFinish(v.normal === false && v.holo ? 'holo' : 'normal');
    } catch {
      setCard(null);
    } finally {
      setLoadingCard(false);
    }
  }

  useEffect(() => {
    if (params.cardId) open(params.lang ?? settings.catalogLang, params.cardId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.cardId]);

  useEffect(() => {
    if (!grader || !card || isOnePiece(card.id) || !settings.priceServer || graded.data) return;
    setGraded({ loading: true });
    Promise.all([marketByLanguageAndGrade(lang, card.id), usdPerEur()])
      .then(([data, usd]) => setGraded({ data, usd }))
      .catch((e) => setGraded({ error: e instanceof Error ? e.message : 'No se pudo consultar' }));
  }, [grader, card, lang, settings.priceServer, graded.data]);

  async function search() {
    const q = query.trim();
    if (!q) return;
    const numbers = /\d/.test(q) ? (q.includes('/') ? parseNumbers(q).slice(0, 1) : [{ number: q.replace(/[^A-Za-z0-9]/g, '') }]) : [];
    const names = /\d/.test(q) ? [] : [q];
    setFound(null);
    const list = await findCandidates(lang, { names, numbers }).catch(() => []);
    setFound(list.slice(0, 18));
  }

  // Precio de referencia.
  let reference: number | undefined;
  let low: number | undefined;
  let refLabel = '';
  const cm = card ? cardmarketPrice(card, finish) : undefined;
  if (card && !grader) {
    const base = cm?.trend ?? cm?.avg30 ?? cm?.avg;
    if (base !== undefined) {
      reference = round2(base * CONDITION_FACTOR[condition]);
      low = cm?.low !== undefined ? round2(cm.low * CONDITION_FACTOR[condition]) : undefined;
      refLabel = `Tendencia de Cardmarket ${condition === 'NM' ? '' : `ajustada a ${condition} `}(${FINISHES.find((f) => f.code === finish)?.label})`;
    }
  } else if (card && grader && graded.data && graded.usd) {
    const rows = graded.data.flatMap((d) => d.graded.map((g) => ({ ...g, language: d.language })));
    const want = lang === 'ja' ? rows.filter((r) => r.language === 'Japonés') : rows.filter((r) => r.language === 'Inglés');
    const row = (want.length ? want : rows).find((r) => r.grader === grader && r.grade === grade);
    if (row) {
      reference = round2(row.price / graded.usd);
      refLabel = `Ventas reales de ${grader} ${grade}${row.sales ? ` (${row.sales} ventas)` : ''}, pasadas a euros`;
    }
  }
  const total = price !== undefined ? price + (shipping ?? 0) : undefined;
  const result = total !== undefined && reference ? judgeDeal(total, reference, low) : null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      {!card ? (
        <Card>
          <Text style={styles.rowTitle}>¿Qué carta te ofrecen?</Text>
          <Field
            label={`Nombre o número (${languageLabel(lang)})`}
            value={query}
            onChangeText={setQuery}
            placeholder="p. ej. Charizard ex o 199/165"
            onSubmitEditing={search}
            autoCorrect={false}
          />
          <Button label="Buscar" onPress={search} disabled={!query.trim()} />
          <Button label="📷 Escanearla" variant="secondary" onPress={() => router.push('/escanear')} />
          <Muted style={{ fontSize: 11 }}>También puedes abrir cualquier carta y pulsar «¿Es buena oferta?».</Muted>
          {loadingCard ? <ActivityIndicator color={colors.accent} /> : null}
        </Card>
      ) : (
        <Card>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <CardThumb image={imageUrl(card.image)} width={80} name={card.name} number={card.localId} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{card.name}</Text>
              <Muted>
                {card.set.name} · {card.localId} · {languageLabel(lang)}
              </Muted>
              <Pressable onPress={() => setCard(null)} style={{ marginTop: spacing.sm }}>
                <Text style={{ color: colors.accent, fontWeight: '600' }}>Cambiar de carta</Text>
              </Pressable>
            </View>
          </View>
        </Card>
      )}

      {!card && found ? (
        found.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.md, marginHorizontal: -spacing.xs }}>
            {found.map((c) => (
              <Pressable key={c.id} onPress={() => open(lang, c.id)} style={{ width: '33.33%', padding: spacing.xs }}>
                <CardThumb image={c.image} width={100} name={c.name} number={c.localId} />
                <Text numberOfLines={1} style={[styles.muted, { fontSize: 11 }]}>
                  {c.setName} · {c.localId}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <Muted style={{ marginTop: spacing.md }}>No he encontrado esa carta.</Muted>
        )
      ) : null}

      {card ? (
        <>
          <SectionTitle>Lo que te piden</SectionTitle>
          <NumberField label="Precio (€)" value={price} onCommit={(t) => setPrice(parseAmount(t))} placeholder="p. ej. 45" />
          <NumberField
            label="Envío (€, si lo pagas aparte)"
            value={shipping}
            onCommit={(t) => setShipping(parseAmount(t))}
            placeholder="0"
          />
          <Text style={styles.label}>¿Gradeada?</Text>
          <ChipRow>
            <Chip label="No" active={!grader} onPress={() => setGrader(null)} />
            {GRADING_COMPANIES.map((g) => (
              <Chip key={g} label={g} active={grader === g} onPress={() => setGrader(g)} />
            ))}
          </ChipRow>
          {grader ? (
            <ChipRow>
              {GRADES.map((g) => (
                <Chip key={g} label={g} active={grade === g} onPress={() => setGrade(g)} />
              ))}
            </ChipRow>
          ) : (
            <>
              <Text style={styles.label}>Estado</Text>
              <ChipRow>
                {CONDITIONS.map((c) => (
                  <Chip key={c.code} label={c.code} active={condition === c.code} onPress={() => setCondition(c.code)} />
                ))}
              </ChipRow>
              <Text style={styles.label}>Versión</Text>
              <ChipRow>
                {FINISHES.filter((f) => !card.variants || card.variants[f.code] !== false || f.code === finish).map((f) => (
                  <Chip key={f.code} label={f.label} active={finish === f.code} onPress={() => setFinish(f.code)} />
                ))}
              </ChipRow>
            </>
          )}

          <SectionTitle>Veredicto</SectionTitle>
          {graded.loading ? <ActivityIndicator color={colors.accent} /> : null}
          {grader && !settings.priceServer ? <Muted>Para cartas gradeadas hace falta tu servidor de precios (Ajustes).</Muted> : null}
          {grader && isOnePiece(card.id) ? <Muted>No hay precios de gradeadas de One Piece.</Muted> : null}
          {graded.error ? <Text style={{ color: colors.negative }}>{graded.error}</Text> : null}
          {!reference && !graded.loading ? (
            <Muted>
              {grader ? `No hay ventas recientes de ${grader} ${grade} para esta carta.` : 'Esta carta no tiene precio de referencia.'}
            </Muted>
          ) : null}
          {reference ? (
            <Card>
              <Muted>Precio de referencia</Muted>
              <Text style={{ color: colors.text, fontSize: 22, fontWeight: '800' }}>{eur(reference)}</Text>
              <Muted style={{ fontSize: 11 }}>{refLabel}</Muted>
              {!grader && cm ? (
                <Muted style={{ fontSize: 11, marginTop: 4 }}>
                  Más barata a la venta: {eur(cm.low)} · media 7 días {eur(cm.avg7)} · media 30 días {eur(cm.avg30)}
                </Muted>
              ) : null}
              {result ? (
                <View style={{ marginTop: spacing.md }}>
                  <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>
                    {DEAL_TEXT[result.verdict].icon} {DEAL_TEXT[result.verdict].title}
                  </Text>
                  <Text style={{ color: result.diff <= 0 ? colors.positive : colors.negative, fontWeight: '700', marginTop: 2 }}>
                    {result.diff <= 0 ? `Te ahorras ${eur(-result.diff)}` : `Pagas ${eur(result.diff)} de más`} (
                    {result.diffPct > 0 ? '+' : ''}
                    {Math.round(result.diffPct)} %){shipping ? ' con el envío' : ''}
                  </Text>
                  <Muted style={{ marginTop: 4 }}>{DEAL_TEXT[result.verdict].detail}</Muted>
                </View>
              ) : (
                <Muted style={{ marginTop: spacing.sm }}>Escribe el precio que te piden.</Muted>
              )}
            </Card>
          ) : null}
          <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>
            Los precios de Cardmarket son de la carta en general (casi siempre en inglés o del idioma más vendido). Orientativo.
          </Muted>
        </>
      ) : null}
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
