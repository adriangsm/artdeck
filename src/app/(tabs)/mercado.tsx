import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { AnalystChat } from '@/components/AnalystChat';
import { Card, CardThumb, Chip, ChipRow, Muted, SectionTitle, styles } from '@/components/ui';
import { useAlerts } from '@/lib/alerts';
import { analyze, setMovers, SIGNAL_TEXT, type Insight, type Momentum, type Position, type SetMover } from '@/lib/analyst';
import { eur } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { getCard, getSet, listSets, type CardDetail, type SetBrief } from '@/lib/tcgdex';
import { colors, radius, spacing } from '@/lib/theme';
import { useCardDetails } from '@/lib/useCardDetails';

const KIND_STYLE: Record<Insight['kind'], { icon: string; color: string }> = {
  comprar: { icon: '🛒', color: colors.positive },
  vender: { icon: '💰', color: colors.accent },
  riesgo: { icon: '⚠️', color: colors.negative },
  vigilar: { icon: '👀', color: '#4FD1FF' },
  info: { icon: 'ℹ️', color: colors.textMuted },
};

function pctText(n: number | undefined) {
  if (n === undefined) return '—';
  return `${n > 0 ? '+' : ''}${Math.round(n)} %`;
}

function Change({ m }: { m: Momentum }) {
  const v = m.change30 ?? m.change7;
  const c = v === undefined ? colors.textMuted : v >= 0 ? colors.positive : colors.negative;
  return <Text style={{ color: c, fontWeight: '700' }}>{pctText(v)}</Text>;
}

export default function MarketScreen() {
  const { collection, wishlist, transactions, settings } = useStore();
  const { history } = useAlerts();
  const refs = useMemo(() => [...collection, ...wishlist], [collection, wishlist]);
  const { details, loading } = useCardDetails(refs);
  const report = useMemo(
    () => analyze(collection, wishlist, transactions, details, history),
    [collection, wishlist, transactions, details, history],
  );
  const empty = collection.length === 0 && wishlist.length === 0 && transactions.length === 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
      {empty ? (
        <Card>
          <Text style={styles.rowTitle}>Tu analista de mercado</Text>
          <Muted style={{ marginTop: 4 }}>
            Añade cartas a tu colección o a tu lista de deseos y aquí verás cuánto vale todo, qué sube y qué baja, cuándo te conviene
            comprar o vender y cómo van tus compras y ventas. Mientras, puedes analizar cualquier expansión más abajo.
          </Muted>
        </Card>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Stat label="Valor de tu colección" value={eur(report.value)} sub={loading ? 'calculando…' : `${report.copies} cartas`} />
            <Stat
              label="Ganancia latente"
              value={report.cost ? `${report.unrealized >= 0 ? '+' : ''}${eur(report.unrealized)}` : '—'}
              sub={report.cost ? `sobre ${eur(report.cost)} pagados` : 'apunta lo que pagaste'}
              color={report.cost ? (report.unrealized >= 0 ? colors.positive : colors.negative) : undefined}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
            <Stat
              label="Ganancia por ventas"
              value={`${report.realized >= 0 ? '+' : ''}${eur(report.realized)}`}
              sub="frente a lo que costaron"
              color={report.realized > 0 ? colors.positive : report.realized < 0 ? colors.negative : undefined}
            />
            <Stat label="Gastado en compras" value={eur(report.spent)} sub={`ingresado por ventas ${eur(report.income)}`} />
          </View>

          <SectionTitle>Recomendaciones</SectionTitle>
          {report.insights.length === 0 ? (
            <Muted>{loading ? 'Analizando precios…' : 'Nada destacable ahora mismo: tus cartas se mueven con normalidad.'}</Muted>
          ) : (
            report.insights.slice(0, 12).map((i) => <InsightRow key={i.id} insight={i} />)
          )}
          <AnalystChat report={report} />

          {report.gainers.length || report.losers.length ? (
            <>
              <SectionTitle>Tu colección: lo que más se mueve (30 días)</SectionTitle>
              {report.gainers.map((p) => (
                <PositionRow key={`g${p.item.id}`} p={p} />
              ))}
              {report.losers.map((p) => (
                <PositionRow key={`l${p.item.id}`} p={p} />
              ))}
            </>
          ) : null}

          {report.concentration ? (
            <Muted style={{ marginTop: spacing.sm }}>
              Tus 3 cartas más valiosas suman el {Math.round(report.concentration.share)} % del valor total.
            </Muted>
          ) : null}
        </>
      )}

      <SetExplorer lang={settings.catalogLang} />

      <SectionTitle>Producto sellado</SectionTitle>
      <Muted>
        Las fuentes gratuitas que usa ArtDeck no dan precios fiables de producto sellado (cajas, ETB, sobres). Puedes registrar tus compras
        y ventas de sellado en Movimientos como si fueran cartas; en cuanto haya una fuente gratuita fiable se añadirá su análisis.
      </Muted>

      <Card style={{ marginTop: spacing.lg }}>
        <Muted>
          El analista aplica reglas claras sobre los precios de Cardmarket (tendencia y medias de 1, 7 y 30 días), tu historial y tus
          movimientos. Te ayuda a decidir, pero no es asesoramiento financiero: el mercado de cartas puede cambiar rápido.
        </Muted>
      </Card>
    </ScrollView>
  );
}

function Stat({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <View style={[styles.card, { flex: 1, padding: spacing.md }]}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={{ color: color ?? colors.text, fontSize: 19, fontWeight: '800', marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {sub ? (
        <Text style={[styles.muted, { fontSize: 11 }]} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

function InsightRow({ insight }: { insight: Insight }) {
  const k = KIND_STYLE[insight.kind];
  const card = insight.card;
  return (
    <Pressable
      disabled={!card}
      onPress={() => card && router.push(`/card/${card.lang}/${card.cardId}`)}
      style={[
        styles.card,
        { marginBottom: spacing.sm, flexDirection: 'row', gap: spacing.md, borderLeftWidth: 3, borderLeftColor: k.color },
      ]}
    >
      {card ? (
        <CardThumb image={card.image} width={40} name={card.name} number={card.localId} />
      ) : (
        <Text style={{ fontSize: 22 }}>{k.icon}</Text>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>
          {card ? `${k.icon} ` : ''}
          {insight.title}
        </Text>
        <Muted style={{ marginTop: 2 }}>{insight.detail}</Muted>
      </View>
    </Pressable>
  );
}

function PositionRow({ p }: { p: Position }) {
  return (
    <Pressable style={[styles.row, { paddingHorizontal: 0 }]} onPress={() => router.push(`/card/${p.item.lang}/${p.item.cardId}`)}>
      <CardThumb image={p.item.image} width={36} name={p.item.name} number={p.item.localId} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {p.item.name}
        </Text>
        <Muted>
          {SIGNAL_TEXT[p.m.signal].label} · {eur(p.unit)}
        </Muted>
      </View>
      <Change m={p.m} />
    </Pressable>
  );
}

// --- Explorar una expansión -------------------------------------------------

const cache = new Map<string, ReturnType<typeof setMovers>>();

function SetExplorer({ lang }: { lang: string }) {
  const [sets, setSets] = useState<SetBrief[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ReturnType<typeof setMovers> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const run = useRef(0);

  useEffect(() => {
    listSets(lang)
      .then((s) => setSets(s.filter((x) => x.cardCount.total > 0)))
      .catch(() => setSets([]));
  }, [lang]);

  useEffect(() => () => void run.current++, []);

  async function analyzeSet(id: string) {
    const r = ++run.current;
    setSel(id);
    setError(null);
    const cached = cache.get(`${lang}:${id}`);
    if (cached) {
      setResult(cached);
      setProgress(null);
      return;
    }
    setResult(null);
    try {
      const set = await getSet(lang, id);
      const cards = set.cards;
      setProgress({ done: 0, total: cards.length });
      const details: Record<string, CardDetail> = {};
      let i = 0;
      let done = 0;
      const worker = async () => {
        while (i < cards.length && r === run.current) {
          const c = cards[i++];
          try {
            details[c.id] = await getCard(lang, c.id);
          } catch {
            /* seguimos con las demás */
          }
          done++;
          if (done % 5 === 0 || done === cards.length) setProgress({ done, total: cards.length });
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      if (r !== run.current) return;
      const res = setMovers(cards.map((c) => ({ ...c, detail: details[c.id] })));
      cache.set(`${lang}:${id}`, res);
      setResult(res);
      setProgress(null);
    } catch (e) {
      if (r !== run.current) return;
      setProgress(null);
      setError(e instanceof Error ? e.message : 'No se pudo analizar la expansión');
    }
  }

  const shown = showAll ? sets : sets.slice(0, 8);
  const name = sets.find((s) => s.id === sel)?.name;

  return (
    <>
      <SectionTitle>Analizar una expansión</SectionTitle>
      <Muted style={{ marginBottom: spacing.sm }}>Cartas más valiosas y las que más suben o bajan en Cardmarket.</Muted>
      <ChipRow>
        {shown.map((s) => (
          <Chip key={s.id} label={s.name} active={s.id === sel} onPress={() => analyzeSet(s.id)} />
        ))}
        {sets.length > 8 ? <Chip label={showAll ? 'Menos' : `Ver todas (${sets.length})`} onPress={() => setShowAll((v) => !v)} /> : null}
      </ChipRow>
      {progress ? (
        <View style={{ marginTop: spacing.md }}>
          <Muted>
            Consultando precios de {name}: {progress.done} de {progress.total}…
          </Muted>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt, marginTop: 6, overflow: 'hidden' }}>
            <View style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%`, height: 6, backgroundColor: colors.accent }} />
          </View>
        </View>
      ) : null}
      {error ? <Text style={{ color: colors.negative, marginTop: spacing.sm }}>{error}</Text> : null}
      {result && sel ? (
        <View style={{ marginTop: spacing.md }}>
          <Muted>Suma de precios de todas las cartas sueltas: {eur(result.total)}</Muted>
          <MoverList title="Las más valiosas" list={result.top} lang={lang} />
          <MoverList title="Las que más suben" list={result.rising} lang={lang} empty="Ninguna sube de forma destacable." />
          <MoverList title="Las que más bajan" list={result.falling} lang={lang} empty="Ninguna baja de forma destacable." />
        </View>
      ) : null}
    </>
  );
}

function MoverList({ title, list, lang, empty }: { title: string; list: SetMover[]; lang: string; empty?: string }) {
  return (
    <View style={{ marginTop: spacing.md }}>
      <Text style={[styles.rowTitle, { marginBottom: 4 }]}>{title}</Text>
      {list.length === 0 ? <Muted>{empty ?? 'Sin datos.'}</Muted> : null}
      {list.map((x) => (
        <Pressable
          key={x.id}
          onPress={() => router.push(`/card/${lang}/${x.id}`)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 6, borderRadius: radius.sm }}
        >
          <CardThumb image={x.image} width={32} name={x.name} number={x.localId} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text }} numberOfLines={1}>
              {x.name} <Text style={styles.muted}>· {x.localId}</Text>
            </Text>
            <Muted>{SIGNAL_TEXT[x.m.signal].label}</Muted>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{eur(x.price)}</Text>
            <Change m={x.m} />
          </View>
        </Pressable>
      ))}
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
