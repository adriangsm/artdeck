import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Button, Card, Chip, ChipRow, Muted } from '@/components/ui';
import { marketByLanguageAndGrade, ServerError, type LanguagePrice } from '@/lib/marketData';
import { usdPerEur } from '@/lib/onepiece';
import { useStore } from '@/lib/store';
import { colors, spacing } from '@/lib/theme';

const money = (n: number, sym: '€' | '$') => `${n.toFixed(2).replace('.', ',')} ${sym}`;
const COMPANY_ORDER = ['PSA', 'BGS', 'CGC', 'SGC', 'TAG', 'ACE'];

/**
 * Precio por idioma y por nota (bajo demanda, para ahorrar consultas).
 * Eliges idioma, empresa y nota y ves el precio al momento, en euros.
 */
export function MarketPanel({ lang, cardId }: { lang: string; cardId: string }) {
  const { settings } = useStore();
  const [state, setState] = useState<{ loading: boolean; data?: LanguagePrice[]; rate?: number; error?: string }>({ loading: false });
  const [language, setLanguage] = useState<string | null>(null);
  const [company, setCompany] = useState<string | null>(null);
  const [grade, setGrade] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  if (!settings.priceServer) {
    return (
      <Card>
        <Muted>Para ver el precio por nota (PSA, BGS, CGC…) y en inglés o japonés, configura tu servidor de precios.</Muted>
        <Text onPress={() => router.push('/ajustes')} style={{ color: colors.accent, fontWeight: '600', marginTop: spacing.sm }}>
          Ir a Ajustes →
        </Text>
      </Card>
    );
  }

  const load = async () => {
    setState({ loading: true });
    try {
      const [data, rate] = await Promise.all([marketByLanguageAndGrade(lang, cardId), usdPerEur()]);
      setState({ loading: false, data, rate });
      const first = (lang === 'ja' && data.find((d) => d.language === 'Japonés')) || data[0];
      setLanguage(first?.language ?? null);
      pickDefaults(first);
    } catch (e) {
      setState({ loading: false, error: e instanceof ServerError ? e.message : 'No se pudo consultar ahora. Prueba más tarde.' });
    }
  };

  const pickDefaults = (row?: LanguagePrice) => {
    const companies = row ? COMPANY_ORDER.filter((c) => row.graded.some((g) => g.grader === c)) : [];
    const c = companies[0] ?? null;
    setCompany(c);
    setGrade(c ? (row!.graded.find((g) => g.grader === c)?.grade ?? null) : null);
  };

  if (!state.data && !state.loading && !state.error) {
    return <Button label="Ver precio por idioma y nota" variant="secondary" onPress={load} />;
  }
  if (state.loading) {
    return (
      <Card>
        <ActivityIndicator color={colors.accent} />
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
  const data = state.data!;
  if (data.length === 0) {
    return (
      <Card>
        <Muted>No se ha encontrado esta carta en la base de datos de precios.</Muted>
      </Card>
    );
  }

  const rate = state.rate ?? 1.17;
  const row = data.find((d) => d.language === language) ?? data[0];
  const companies = COMPANY_ORDER.filter((c) => row.graded.some((g) => g.grader === c));
  const grades = row.graded.filter((g) => g.grader === company);
  const selected = grades.find((g) => g.grade === grade);

  return (
    <Card>
      {data.length > 1 ? (
        <ChipRow>
          {data.map((d) => (
            <Chip
              key={d.language}
              label={d.language}
              active={d.language === row.language}
              onPress={() => {
                setLanguage(d.language);
                pickDefaults(d);
              }}
            />
          ))}
        </ChipRow>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          marginTop: data.length > 1 ? spacing.sm : 0,
        }}
      >
        <Text style={{ color: colors.text, fontWeight: '700' }}>Sin gradear · {row.language.toLowerCase()}</Text>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{row.price !== undefined ? money(row.price / rate, '€') : '—'}</Text>
      </View>
      <Muted style={{ fontSize: 11 }}>Mercado TCGplayer · {row.matched}</Muted>

      {companies.length === 0 ? (
        <Muted style={{ marginTop: spacing.md }}>Sin ventas recientes de cartas gradeadas.</Muted>
      ) : (
        <>
          <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700', marginTop: spacing.md, marginBottom: 4 }}>EMPRESA</Text>
          <ChipRow>
            {companies.map((c) => (
              <Chip
                key={c}
                label={c}
                active={c === company}
                onPress={() => {
                  setCompany(c);
                  setGrade(row.graded.find((g) => g.grader === c)?.grade ?? null);
                }}
              />
            ))}
          </ChipRow>
          <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700', marginTop: spacing.sm, marginBottom: 4 }}>NOTA</Text>
          <ChipRow>
            {grades.map((g) => (
              <Chip key={g.grade} label={g.grade} active={g.grade === grade} onPress={() => setGrade(g.grade)} />
            ))}
          </ChipRow>
          {selected ? (
            <View style={{ marginTop: spacing.md }}>
              <Text style={{ color: colors.accent, fontSize: 26, fontWeight: '800' }}>{money(selected.price / rate, '€')}</Text>
              <Muted>
                {selected.grader} {selected.grade} · {money(selected.price, '$')}
                {selected.sales ? ` · ${selected.sales} ventas` : ''}
                {row.price !== undefined ? ` · ×${(selected.price / row.price).toFixed(1).replace('.', ',')} sobre sin gradear` : ''}
              </Muted>
            </View>
          ) : null}

          <Text onPress={() => setShowAll((v) => !v)} style={{ color: colors.accent, fontWeight: '600', marginTop: spacing.md }}>
            {showAll ? 'Ocultar tabla' : 'Ver todas las notas'}
          </Text>
          {showAll
            ? row.graded.map((g) => (
                <View key={`${g.grader}-${g.grade}`} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
                  <Text style={{ color: colors.text }}>
                    {g.grader} {g.grade}
                    {g.sales ? <Text style={{ color: colors.textMuted, fontSize: 11 }}> ({g.sales} ventas)</Text> : null}
                  </Text>
                  <Text style={{ color: colors.accent, fontWeight: '600' }}>{money(g.price / rate, '€')}</Text>
                </View>
              ))
            : null}
        </>
      )}
      <Muted style={{ fontSize: 11, marginTop: spacing.md }}>
        Gradeadas: media de ventas reales en eBay en dólares, pasada a euros al cambio del BCE. Ningún servicio gratuito separa el precio de
        las ediciones española, francesa o alemana: el de Cardmarket de arriba las agrupa.
      </Muted>
    </Card>
  );
}
