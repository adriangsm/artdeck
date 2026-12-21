import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button, Card, Muted } from '@/components/ui';
import { marketByLanguageAndGrade, ServerError, type LanguagePrice } from '@/lib/marketData';
import { useStore } from '@/lib/store';
import { colors, spacing } from '@/lib/theme';

const usd = (n?: number) => (n === undefined ? '—' : `${n.toFixed(2).replace('.', ',')} $`);

/** Precio por idioma y por grado (bajo demanda, para ahorrar consultas). */
export function MarketPanel({ lang, cardId }: { lang: string; cardId: string }) {
  const { settings } = useStore();
  const [state, setState] = useState<{ loading: boolean; data?: LanguagePrice[]; error?: string }>({ loading: false });

  if (!settings.priceServer) {
    return (
      <Card>
        <Muted>Para ver el precio por idioma y por grado (PSA, BGS, CGC…), configura tu servidor de precios.</Muted>
        <Text onPress={() => router.push('/ajustes')} style={{ color: colors.accent, fontWeight: '600', marginTop: spacing.sm }}>
          Ir a Ajustes →
        </Text>
      </Card>
    );
  }

  const load = async () => {
    setState({ loading: true });
    try {
      setState({ loading: false, data: await marketByLanguageAndGrade(lang, cardId) });
    } catch (e) {
      setState({ loading: false, error: e instanceof ServerError ? e.message : 'No se pudo consultar ahora. Prueba más tarde.' });
    }
  };

  if (!state.data && !state.loading && !state.error) {
    return <Button label="Ver precio por idioma y grado" variant="secondary" onPress={load} />;
  }

  return (
    <Card>
      {state.loading ? <ActivityIndicator color={colors.accent} /> : null}
      {state.error ? (
        <>
          <Text style={{ color: colors.negative }}>{state.error}</Text>
          <Button label="Reintentar" variant="secondary" onPress={load} />
        </>
      ) : null}
      {state.data && state.data.length === 0 ? <Muted>No se ha encontrado esta carta en la base de datos de precios.</Muted> : null}
      {state.data?.map((l) => (
        <View key={l.language} style={{ marginBottom: spacing.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>{l.language}</Text>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>{usd(l.price)}</Text>
          </View>
          <Muted style={{ fontSize: 11 }}>Sin gradear · mercado TCGplayer · {l.matched}</Muted>
          {l.graded.length > 0 ? (
            <View style={{ marginTop: spacing.sm }}>
              {l.graded.map((g) => (
                <View key={`${g.grader}-${g.grade}`} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                  <Text style={{ color: colors.text }}>
                    {g.grader} {g.grade}
                    {g.sales ? <Text style={{ color: colors.textMuted, fontSize: 11 }}> ({g.sales} ventas)</Text> : null}
                  </Text>
                  <Text style={{ color: colors.accent, fontWeight: '600' }}>{usd(g.price)}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Muted style={{ marginTop: spacing.xs }}>Sin ventas recientes de cartas gradeadas.</Muted>
          )}
        </View>
      ))}
      {state.data && state.data.length > 0 ? (
        <Muted style={{ fontSize: 11 }}>
          Gradeadas: media de ventas reales en eBay (dólares). El precio de Cardmarket de arriba agrupa todas las ediciones europeas.
        </Muted>
      ) : null}
    </Card>
  );
}
