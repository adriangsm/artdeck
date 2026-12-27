import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, Muted, SectionTitle, styles } from '@/components/ui';
import { aiStatus, pickProvider, type AiProvider } from '@/lib/ai';
import { useAlerts } from '@/lib/alerts';
import { analyze, type Position } from '@/lib/analyst';
import { askAssistant, buildContext } from '@/lib/assistant';
import { seriesChange, valueSeries } from '@/lib/portfolio';
import { listPregrades, type PregradeRecord } from '@/lib/pregradeHistory';
import { estimatePrice, eur } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { colors, spacing } from '@/lib/theme';
import { useCardDetails } from '@/lib/useCardDetails';

const WEEK = 7 * 86400000;
const pct = (n?: number) => (n === undefined ? '—' : `${n > 0 ? '+' : ''}${Math.round(n)} %`);
const tone = (n?: number) => (n === undefined || n === 0 ? colors.text : n > 0 ? colors.positive : colors.negative);
const AI_KEY = 'artdeck:informe:ia';

export default function WeeklyReport() {
  const { collection, wishlist, transactions, sealed, settings } = useStore();
  const { history } = useAlerts();
  const refs = useMemo(() => [...collection, ...wishlist], [collection, wishlist]);
  const { details, loading } = useCardDetails(refs);
  const report = useMemo(
    () => analyze(collection, wishlist, transactions, details, history),
    [collection, wishlist, transactions, details, history],
  );
  const series = useMemo(() => valueSeries(report.positions, history, 14), [report.positions, history]);
  const ch7 = seriesChange(series, 7);
  const weekAgo = Date.now() - WEEK;
  const movers = report.positions
    .filter((p) => p.m.change7 !== undefined && p.value)
    .map((p) => ({ p, eurChange: ((p.value ?? 0) * (p.m.change7 ?? 0)) / (100 + (p.m.change7 ?? 0)) }));
  const up = [...movers]
    .filter((m) => m.eurChange > 0)
    .sort((a, b) => b.eurChange - a.eurChange)
    .slice(0, 5);
  const down = [...movers]
    .filter((m) => m.eurChange < 0)
    .sort((a, b) => a.eurChange - b.eurChange)
    .slice(0, 5);
  const newCards = collection.filter((c) => Date.parse(c.addedAt) >= weekAgo);
  const weekTx = transactions.filter((t) => Date.parse(t.date) >= weekAgo);
  const near = wishlist
    .map((w) => ({ w, now: estimatePrice(details[`${w.lang}:${w.cardId}`], 'normal', 'NM') }))
    .filter((x) => x.w.maxPrice !== undefined && x.now !== undefined && x.now <= x.w.maxPrice * 1.1)
    .sort((a, b) => (a.now ?? 0) / (a.w.maxPrice ?? 1) - (b.now ?? 0) / (b.w.maxPrice ?? 1));
  const [pregrades, setPregrades] = useState<PregradeRecord[]>([]);
  useEffect(() => {
    listPregrades()
      .then((l) => setPregrades(l.filter((r) => Date.parse(r.date) >= weekAgo)))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [provider, setProvider] = useState<AiProvider | null>(null);
  const [ai, setAi] = useState<{ loading?: boolean; text?: string; error?: string }>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(AI_KEY) ?? 'null');
      return v && Date.now() - Date.parse(v.date) < WEEK ? { text: v.text } : {};
    } catch {
      return {};
    }
  });
  useEffect(() => {
    if (!settings.priceServer) return;
    aiStatus()
      .then((s) => setProvider(pickProvider(s, settings.aiProvider)))
      .catch(() => {});
  }, [settings.priceServer, settings.aiProvider]);

  const summary = [
    `Cambio del valor de la colección en 7 días: ${pct(ch7)} (hoy ${eur(report.value)})`,
    `Lo que más ha subido: ${up.map((m) => `${m.p.item.name} ${m.p.item.setName} ${m.p.item.localId} ${pct(m.p.m.change7)}`).join('; ') || 'nada'}`,
    `Lo que más ha bajado: ${down.map((m) => `${m.p.item.name} ${m.p.item.setName} ${m.p.item.localId} ${pct(m.p.m.change7)}`).join('; ') || 'nada'}`,
    `Deseos cerca de su precio objetivo: ${near.map((x) => `${x.w.name} ${eur(x.now)} (objetivo ${eur(x.w.maxPrice)})`).join('; ') || 'ninguno'}`,
  ].join('\n');

  async function explain() {
    if (!provider) return;
    setAi({ loading: true });
    try {
      const q = `Hazme el informe de mi semana. Datos de esta semana:\n${summary}\n\nExplica en pocas frases qué ha pasado, por qué PUEDE ser (posibles causas generales del mercado de cartas: nuevas expansiones, reimpresiones, torneos, temporada… dilo como hipótesis, no lo sabes seguro) y dame 3 cosas concretas que vigilar o hacer la semana que viene.`;
      const context = await buildContext({ report, wishlist, transactions, sealed, details, lang: settings.catalogLang }, '');
      const text = await askAssistant(provider, [{ rol: 'usuario', texto: q, fecha: new Date().toISOString() }], context);
      localStorage.setItem(AI_KEY, JSON.stringify({ date: new Date().toISOString(), text }));
      setAi({ text });
    } catch (e) {
      setAi({ error: e instanceof Error ? e.message : 'No se pudo' });
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Card>
        <Muted>Tu colección esta semana</Muted>
        <Text style={{ color: tone(ch7), fontSize: 30, fontWeight: '800' }}>{pct(ch7)}</Text>
        <Muted>{loading ? 'Cargando precios…' : `Vale ${eur(report.value)} · ${report.copies} cartas`}</Muted>
        <Muted style={{ marginTop: spacing.sm }}>
          Esta semana: {newCards.length} {newCards.length === 1 ? 'carta nueva' : 'cartas nuevas'} · {weekTx.length}{' '}
          {weekTx.length === 1 ? 'compra o venta' : 'compras y ventas'} · {pregrades.length}{' '}
          {pregrades.length === 1 ? 'pregradeo' : 'pregradeos'}
        </Muted>
      </Card>

      {provider ? (
        <Card style={{ marginTop: spacing.md }}>
          <Text style={styles.rowTitle}>🤖 ¿Por qué puede ser y qué vigilar?</Text>
          {ai.text ? <Text style={{ color: colors.text, marginTop: spacing.sm, lineHeight: 21 }}>{ai.text}</Text> : null}
          {ai.loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.sm }} /> : null}
          {ai.error ? <Text style={{ color: colors.negative, marginTop: spacing.sm }}>{ai.error}</Text> : null}
          <Button label={ai.text ? 'Volver a analizar' : 'Analizar mi semana con la IA'} onPress={explain} disabled={ai.loading} />
          <Muted style={{ fontSize: 11 }}>Las causas son hipótesis: la IA no lee noticias. Orientativo.</Muted>
        </Card>
      ) : null}

      <SectionTitle>Lo que más ha subido</SectionTitle>
      {up.length ? up.map((m) => <Mover key={m.p.item.id} p={m.p} eurChange={m.eurChange} />) : <Muted>Nada ha subido esta semana.</Muted>}
      <SectionTitle>Lo que más ha bajado</SectionTitle>
      {down.length ? (
        down.map((m) => <Mover key={m.p.item.id} p={m.p} eurChange={m.eurChange} />)
      ) : (
        <Muted>Nada ha bajado esta semana.</Muted>
      )}

      <SectionTitle>Deseos a buen precio</SectionTitle>
      {near.length ? (
        near.slice(0, 8).map(({ w, now }) => (
          <Pressable key={w.id} onPress={() => router.push(`/card/${w.lang}/${w.cardId}`)}>
            <Card style={{ marginTop: spacing.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={1}>
                  {now !== undefined && w.maxPrice !== undefined && now <= w.maxPrice ? '🎯 ' : '👀 '}
                  {w.name}
                </Text>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{eur(now)}</Text>
              </View>
              <Muted>
                {w.setName} · {w.localId} · tu objetivo {eur(w.maxPrice)}
              </Muted>
            </Card>
          </Pressable>
        ))
      ) : (
        <Muted>Ningún deseo está cerca de tu precio objetivo (ponle precio objetivo en Deseos).</Muted>
      )}

      {report.insights.length ? (
        <>
          <SectionTitle>Qué vigilar</SectionTitle>
          {report.insights.slice(0, 5).map((i) => (
            <Card key={i.id} style={{ marginTop: spacing.sm }}>
              <Text style={styles.rowTitle}>{i.title}</Text>
              <Muted>{i.detail}</Muted>
            </Card>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

function Mover({ p, eurChange }: { p: Position; eurChange: number }) {
  return (
    <Pressable onPress={() => router.push(`/pieza/${p.item.id}`)}>
      <Card style={{ marginTop: spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
          <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={1}>
            {p.item.name}
          </Text>
          <Text style={{ color: tone(eurChange), fontWeight: '800' }}>
            {eurChange > 0 ? '+' : ''}
            {eur(eurChange)} · {pct(p.m.change7)}
          </Text>
        </View>
        <Muted>
          {p.item.setName} · {p.item.localId} · vale {eur(p.value)}
        </Muted>
      </Card>
    </Pressable>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
