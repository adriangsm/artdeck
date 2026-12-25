import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button, Card, Muted } from '@/components/ui';
import type { CompanyEstimate } from '@/lib/grading';
import { marketByLanguageAndGrade, ServerError, type GradedPrice, type LanguagePrice } from '@/lib/marketData';
import { isOnePiece, usdPerEur } from '@/lib/onepiece';
import { feeFor, FEES_DATE, shippingCost, verdict, type Verdict, type WorthIt } from '@/lib/gradingFees';
import type { Settings } from '@/lib/storage';
import { useStore } from '@/lib/store';
import { colors, spacing } from '@/lib/theme';

const eur = (n: number) => `${n.toFixed(2).replace('.', ',')} €`;

/** Nota de la estimación tal y como aparece en las ventas («10», «9.5»…). */
function gradeKey(e: CompanyEstimate): string {
  return String(e.grade > 10 ? 10 : e.grade);
}

interface Loaded {
  row?: LanguagePrice;
  rate: number;
}

/**
 * Cuánto vale la carta en la nota estimada por cada empresa (ventas reales en eBay,
 * pasadas a euros). Se consulta una vez al llegar al resultado.
 */
export interface GradeValuesResult {
  raw?: number;
  /** Valor en € a la nota estimada, por empresa. */
  values: Record<string, number>;
  best?: WorthIt;
  verdict: Verdict;
}

export function GradeValues({
  lang,
  cardId,
  estimates,
  onValues,
}: {
  lang: string;
  cardId: string;
  estimates: CompanyEstimate[];
  /** Se llama cuando hay datos, para guardarlos con el pregradeo. */
  onValues?: (r: GradeValuesResult) => void;
}) {
  const { settings } = useStore();
  const [state, setState] = useState<{ loading: boolean; data?: Loaded; error?: string }>({ loading: false });
  const enabled = !!settings.priceServer && !isOnePiece(cardId);

  const load = async () => {
    setState({ loading: true });
    try {
      const [rows, rate] = await Promise.all([marketByLanguageAndGrade(lang, cardId), usdPerEur()]);
      const row = (lang === 'ja' && rows.find((r) => r.language === 'Japonés')) || rows.find((r) => r.language === 'Inglés') || rows[0];
      setState({ loading: false, data: { row, rate } });
    } catch (e) {
      setState({ loading: false, error: e instanceof ServerError ? e.message : 'No se pudo consultar ahora. Prueba más tarde.' });
    }
  };

  useEffect(() => {
    if (enabled) load();
    // Solo al abrir el resultado de esta carta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, lang, cardId]);

  if (isOnePiece(cardId)) {
    return (
      <Card>
        <Muted>Los precios de cartas gradeadas solo están disponibles para Pokémon.</Muted>
      </Card>
    );
  }
  if (!settings.priceServer) {
    return (
      <Card>
        <Muted>Para ver cuánto vale en cada nota (PSA, BGS, CGC…), configura tu servidor de precios.</Muted>
        <Text onPress={() => router.push('/ajustes')} style={{ color: colors.accent, fontWeight: '600', marginTop: spacing.sm }}>
          Ir a Ajustes →
        </Text>
      </Card>
    );
  }
  if (state.loading || (!state.data && !state.error)) {
    return (
      <Card>
        <ActivityIndicator color={colors.accent} />
        <Muted style={{ textAlign: 'center', marginTop: spacing.xs }}>Buscando ventas de cartas gradeadas…</Muted>
      </Card>
    );
  }
  if (state.error) {
    return (
      <Card>
        <Text style={{ color: colors.negative }}>{state.error}</Text>
        <Button label="Reintentar" variant="secondary" onPress={load} />
      </Card>
    );
  }

  const { row, rate } = state.data!;
  if (!row) {
    return (
      <Card>
        <Muted>No se ha encontrado esta carta en la base de datos de precios.</Muted>
      </Card>
    );
  }
  return <Values row={row} rate={rate} estimates={estimates} settings={settings} onValues={onValues} />;
}

function Values({
  row,
  rate,
  estimates,
  settings,
  onValues,
}: {
  row: LanguagePrice;
  rate: number;
  estimates: CompanyEstimate[];
  settings: Settings;
  onValues?: (r: GradeValuesResult) => void;
}) {
  const toEur = (usd: number) => usd / rate;
  const raw = row.price !== undefined ? toEur(row.price) : undefined;
  const byCompany = (id: string) => row.graded.filter((g) => g.grader === id);
  const worth: WorthIt[] = [];
  const values: Record<string, number> = {};
  for (const e of estimates) {
    const all = byCompany(e.company.id);
    const exact = all.find((g) => g.grade === gradeKey(e));
    if (!exact) continue;
    const value = toEur(exact.price);
    values[e.company.id] = value;
    const lower = nearest(all, e.grade > 10 ? 10 : e.grade).find((g) => parseFloat(g.grade) < (e.grade > 10 ? 10 : e.grade));
    const cost = feeFor(settings, e.company.id) + shippingCost(settings);
    const base = raw ?? 0;
    worth.push({
      company: e.company.id,
      value,
      valueLower: lower ? toEur(lower.price) : undefined,
      cost,
      net: value - base - cost,
      netLower: lower ? toEur(lower.price) - base - cost : undefined,
    });
  }
  const v = verdict(worth);
  const key = JSON.stringify([raw, values]);
  useEffect(() => {
    onValues?.({ raw, values, best: v.best, verdict: v.verdict });
    // Solo cuando cambian los datos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <>
      <WorthCard v={v} raw={raw} worth={worth} />
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={{ color: colors.text, fontWeight: '700' }}>Sin gradear ({row.language.toLowerCase()})</Text>
          <Text style={{ color: colors.text, fontWeight: '700' }}>{raw !== undefined ? eur(raw) : '—'}</Text>
        </View>
        <Muted style={{ fontSize: 11, marginBottom: spacing.sm }}>{row.matched}</Muted>
        <Rows estimates={estimates} raw={raw} byCompany={byCompany} toEur={toEur} />
        <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>
          Media de ventas reales en eBay (en dólares, pasada a euros al cambio del BCE).
        </Muted>
      </Card>
    </>
  );
}

function WorthCard({ v, raw, worth }: { v: ReturnType<typeof verdict>; raw?: number; worth: WorthIt[] }) {
  const b = v.best;
  const title =
    v.verdict === 'si'
      ? `✅ Compensa gradearla, mejor en ${b!.company}`
      : v.verdict === 'justo'
        ? `🤏 Compensa poco${b ? ` (lo mejor: ${b.company})` : ''}`
        : v.verdict === 'no'
          ? '❌ No compensa gradearla'
          : 'Sin ventas suficientes para decidir';
  return (
    <Card style={{ marginBottom: spacing.sm }}>
      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>{title}</Text>
      {b ? (
        <Muted style={{ marginTop: 4 }}>
          {b.company}: vale {eur(b.value)} gradeada{raw !== undefined ? ` frente a ${eur(raw)} sin gradear` : ''}. Gradear y enviar cuesta
          unos {eur(b.cost)}, así que {b.net >= 0 ? 'ganas' : 'pierdes'} {eur(Math.abs(b.net))}
          {b.netLower !== undefined
            ? `. Si saca una nota menos: ${b.netLower >= 0 ? 'ganas' : 'pierdes'} ${eur(Math.abs(b.netLower))}.`
            : '.'}
        </Muted>
      ) : (
        <Muted style={{ marginTop: 4 }}>No hay ventas de esta carta a las notas estimadas.</Muted>
      )}
      {worth.length > 1 ? (
        <View style={{ marginTop: spacing.sm }}>
          {[...worth]
            .sort((a, c) => c.net - a.net)
            .map((w) => (
              <View key={w.company} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: colors.textMuted }}>{w.company}</Text>
                <Text style={{ color: w.net >= 0 ? colors.positive : colors.negative, fontWeight: '700' }}>{diffText(w.net)}</Text>
              </View>
            ))}
        </View>
      ) : null}
      <Muted style={{ marginTop: spacing.sm, fontSize: 11 }}>
        Con tarifas de referencia de {FEES_DATE} más envío y seguro. Puedes poner las tuyas en Ajustes › Tarifas de gradeo.
      </Muted>
    </Card>
  );
}

function Rows({
  estimates,
  raw,
  byCompany,
  toEur,
}: {
  estimates: CompanyEstimate[];
  raw?: number;
  byCompany: (id: string) => GradedPrice[];
  toEur: (usd: number) => number;
}) {
  return (
    <>
      {estimates.map((e) => {
        const all = byCompany(e.company.id);
        const exact = all.find((g) => g.grade === gradeKey(e));
        const near = exact ? [] : nearest(all, e.grade > 10 ? 10 : e.grade);
        return (
          <View key={e.company.id} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>
                {e.company.id} {e.grade > 10 ? '10★' : e.grade}
              </Text>
              <Text style={{ color: exact ? colors.accent : colors.textMuted, fontWeight: '700' }}>
                {exact ? eur(toEur(exact.price)) : 'Sin ventas a esa nota'}
              </Text>
            </View>
            {exact ? (
              <Muted style={{ fontSize: 11 }}>
                {exact.sales ? `${exact.sales} ventas recientes` : 'Media de ventas recientes'}
                {raw !== undefined ? ` · ${diffText(toEur(exact.price) - raw)} frente a sin gradear` : ''}
                {e.grade > 10 ? ' · precio de un 10 normal (las Pristine/Black Label se pagan más)' : ''}
              </Muted>
            ) : near.length > 0 ? (
              <Muted style={{ fontSize: 11 }}>
                Referencia: {near.map((g) => `${g.grader} ${g.grade} ${eur(toEur(g.price))}`).join(' · ')}
              </Muted>
            ) : null}
          </View>
        );
      })}
    </>
  );
}

/** Las notas vendidas más cercanas por encima y por debajo. */
function nearest(list: GradedPrice[], grade: number): GradedPrice[] {
  const below = list.filter((g) => parseFloat(g.grade) < grade).sort((a, b) => parseFloat(b.grade) - parseFloat(a.grade))[0];
  const above = list.filter((g) => parseFloat(g.grade) > grade).sort((a, b) => parseFloat(a.grade) - parseFloat(b.grade))[0];
  return [below, above].filter((g): g is GradedPrice => !!g);
}

function diffText(d: number): string {
  return `${d >= 0 ? '+' : '−'}${eur(Math.abs(d))}`;
}
