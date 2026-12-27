import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { NumberField, parseAmount } from '@/components/NumberField';
import { Button, Card, CardThumb, Muted, SectionTitle, styles } from '@/components/ui';
import { loadPrices } from '@/lib/cardSort';
import { getOpSet, isOnePiece } from '@/lib/onepiece';
import { eur, round2 } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { getSet, type CardBrief } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';

type Goal = { lang: string; setId: string; setName: string; budget: number };

/** Objetivos: completar una expansión con un presupuesto, y qué comprar primero. */
export default function GoalsScreen() {
  const params = useLocalSearchParams<{ lang?: string; set?: string; name?: string }>();
  const { settings, updateSettings } = useStore();
  const goals = settings.goals ?? [];
  const [budget, setBudget] = useState<number | undefined>(undefined);
  const pending = params.set && !goals.some((g) => g.setId === params.set && g.lang === (params.lang ?? 'en')) ? params : null;

  const add = () => {
    if (!pending?.set || !budget) return;
    updateSettings({
      goals: [...goals, { lang: pending.lang ?? 'en', setId: pending.set, setName: pending.name ?? pending.set, budget }].slice(-20),
    });
    router.setParams({ set: undefined, lang: undefined, name: undefined });
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'Objetivos' }} />
      {pending ? (
        <Card>
          <Text style={styles.rowTitle}>🎯 Nuevo objetivo: completar {pending.name ?? pending.set}</Text>
          <NumberField
            label="¿Cuánto quieres gastar como mucho? (€)"
            value={budget}
            onCommit={(t) => setBudget(parseAmount(t))}
            placeholder="Ej.: 100"
          />
          <Button label="Crear objetivo" onPress={add} disabled={!budget} />
        </Card>
      ) : null}
      {goals.length === 0 && !pending ? (
        <Card>
          <Text style={styles.rowTitle}>🎯 Aún no tienes objetivos</Text>
          <Muted style={{ marginTop: 4 }}>
            Abre una expansión en el Catálogo y pulsa «🎯 Ponerme un objetivo». Te diré qué cartas comprar primero para avanzar lo máximo
            con tu presupuesto.
          </Muted>
          <Button label="Ir al Catálogo" variant="secondary" onPress={() => router.push('/catalogo')} />
        </Card>
      ) : null}
      {goals.map((g) => (
        <GoalCard
          key={`${g.lang}:${g.setId}`}
          goal={g}
          onBudget={(b) => updateSettings({ goals: goals.map((x) => (x === g ? { ...x, budget: b } : x)) })}
          onRemove={() => updateSettings({ goals: goals.filter((x) => x !== g) })}
        />
      ))}
    </ScrollView>
  );
}

function GoalCard({ goal, onBudget, onRemove }: { goal: Goal; onBudget: (b: number) => void; onRemove: () => void }) {
  const { collection } = useStore();
  const op = isOnePiece(goal.setId);
  const [cards, setCards] = useState<CardBrief[] | null>(null);
  const [prices, setPrices] = useState<Map<string, number | undefined> | null>(null);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const owned = useMemo(
    () => new Set(collection.filter((c) => c.lang === goal.lang || isOnePiece(c.cardId)).map((c) => c.cardId)),
    [collection, goal.lang],
  );

  useEffect(() => {
    let alive = true;
    (op ? getOpSet(goal.setId.slice(3)).then((r) => r.cards) : getSet(goal.lang, goal.setId).then((s) => s.cards))
      .then((list) => alive && setCards(list))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [goal.lang, goal.setId, op]);

  const missing = useMemo(() => (cards ?? []).filter((c) => !owned.has(c.id)), [cards, owned]);
  const missingSig = missing.map((c) => c.id).join(',');

  useEffect(() => {
    if (!cards || !missing.length) return;
    let alive = true;
    loadPrices(
      op ? 'en' : goal.lang,
      missing,
      (d, t) => alive && setProgress(`Mirando precios ${d}/${t}…`),
      () => !alive,
    ).then((p) => {
      if (alive) {
        setPrices(p);
        setProgress('');
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingSig, goal.lang, op]);

  // Plan: de la más barata a la más cara, hasta gastar el presupuesto (así completas lo máximo).
  const plan = useMemo(() => {
    if (!prices) return null;
    const priced = missing.filter((c) => prices.get(c.id) !== undefined).sort((a, b) => prices.get(a.id)! - prices.get(b.id)!);
    let spent = 0;
    const buy: { c: CardBrief; p: number }[] = [];
    for (const c of priced) {
      const p = prices.get(c.id)!;
      if (spent + p > goal.budget) break;
      spent += p;
      buy.push({ c, p });
    }
    const total = priced.reduce((n, c) => n + prices.get(c.id)!, 0);
    const later = priced
      .slice(buy.length)
      .reverse()
      .slice(0, 3)
      .map((c) => ({ c, p: prices.get(c.id)! }));
    return { buy, spent: round2(spent), total: round2(total), unpriced: missing.length - priced.length, later };
  }, [prices, missing, goal.budget]);

  const have = (cards?.length ?? 0) - missing.length;
  const pct = cards?.length ? Math.round((have / cards.length) * 100) : 0;
  const after = cards?.length && plan ? Math.round(((have + plan.buy.length) / cards.length) * 100) : pct;

  return (
    <Card style={{ marginBottom: spacing.md }}>
      <Pressable onPress={() => router.push(`/set/${goal.lang}/${goal.setId}`)}>
        <Text style={[styles.rowTitle, { fontSize: 16 }]}>🎯 {goal.setName}</Text>
      </Pressable>
      {error ? <Text style={{ color: colors.negative }}>{error}</Text> : null}
      {cards ? (
        <>
          <Muted style={{ marginTop: 4 }}>
            Tienes {have} de {cards.length} ({pct} %)
          </Muted>
          <View
            style={{
              height: 8,
              borderRadius: 4,
              backgroundColor: colors.surfaceAlt,
              overflow: 'hidden',
              marginTop: 6,
              flexDirection: 'row',
            }}
          >
            <View style={{ width: `${pct}%`, backgroundColor: colors.positive }} />
            <View style={{ width: `${Math.max(0, after - pct)}%`, backgroundColor: colors.accent }} />
          </View>
        </>
      ) : (
        <Muted>Cargando la expansión…</Muted>
      )}
      <View style={{ marginTop: spacing.sm }}>
        <NumberField
          label="Presupuesto (€)"
          value={goal.budget}
          onCommit={(t) => {
            const b = parseAmount(t);
            if (b) onBudget(b);
          }}
          placeholder="Ej.: 100"
        />
      </View>
      {progress ? <Muted>{progress}</Muted> : null}
      {missing.length === 0 && cards ? <Text style={{ color: colors.positive, fontWeight: '700' }}>🏆 ¡Expansión completa!</Text> : null}
      {plan ? (
        <>
          <Text style={{ color: colors.text, marginTop: spacing.sm, lineHeight: 20 }}>
            Con {eur(goal.budget)} puedes conseguir <Text style={{ fontWeight: '800', color: colors.accent }}>{plan.buy.length}</Text> de
            las {missing.length} que te faltan ({eur(plan.spent)}) y llegarías al {after} %. Completarla entera cuesta unos{' '}
            {eur(plan.total)}
            {plan.unpriced ? ` (${plan.unpriced} sin precio)` : ''}.
          </Text>
          {plan.buy.length ? <SectionTitle>Compra primero</SectionTitle> : null}
          {(showAll ? plan.buy : plan.buy.slice(0, 8)).map(({ c, p }) => (
            <Pressable
              key={c.id}
              onPress={() => router.push(`/card/${op ? 'en' : goal.lang}/${c.id}`)}
              style={[styles.row, { paddingHorizontal: 0, gap: spacing.md }]}
            >
              <CardThumb image={c.image} width={36} name={c.name} number={c.localId} />
              <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={1}>
                {c.name} · {c.localId}
              </Text>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{eur(p)}</Text>
            </Pressable>
          ))}
          {plan.buy.length > 8 ? (
            <Button label={showAll ? 'Ver menos' : `Ver las ${plan.buy.length}`} variant="secondary" onPress={() => setShowAll(!showAll)} />
          ) : null}
          {plan.later.length ? (
            <Muted style={{ marginTop: spacing.sm, fontSize: 12 }}>
              Deja para el final las más caras ({plan.later.map((l) => `${l.c.name} ${eur(l.p)}`).join(', ')}): a veces sale más barato
              comprarlas en un lote o cambiarlas por tus repetidas.
            </Muted>
          ) : null}
          <Muted style={{ marginTop: spacing.sm, fontSize: 11 }}>
            Precios de tendencia de Cardmarket (One Piece: TCGplayer en €). Orientativo.
          </Muted>
        </>
      ) : null}
      <Button label="Quitar objetivo" variant="secondary" onPress={onRemove} />
    </Card>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
