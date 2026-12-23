import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button, Card, Muted } from '@/components/ui';
import type { CompanyEstimate } from '@/lib/grading';
import { marketByLanguageAndGrade, ServerError, type GradedPrice, type LanguagePrice } from '@/lib/marketData';
import { isOnePiece, usdPerEur } from '@/lib/onepiece';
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
export function GradeValues({ lang, cardId, estimates }: { lang: string; cardId: string; estimates: CompanyEstimate[] }) {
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
  const toEur = (usd: number) => usd / rate;
  const raw = row.price !== undefined ? toEur(row.price) : undefined;
  const byCompany = (id: string) => row.graded.filter((g) => g.grader === id);

  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>Sin gradear ({row.language.toLowerCase()})</Text>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{raw !== undefined ? eur(raw) : '—'}</Text>
      </View>
      <Muted style={{ fontSize: 11, marginBottom: spacing.sm }}>{row.matched}</Muted>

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

      <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>
        Media de ventas reales en eBay (en dólares, pasada a euros al cambio del BCE). No incluye lo que cuesta gradear ni el envío: réstalo
        antes de decidir si te compensa.
      </Muted>
    </Card>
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
