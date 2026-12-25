import { ScrollView, Text, View } from 'react-native';
import { PregradeRow, usePregrades } from '@/components/PregradeList';
import { Card, Loading, Muted, SectionTitle, styles } from '@/components/ui';
import { calibrate } from '@/lib/pregradeHistory';
import { colors, spacing } from '@/lib/theme';

export default function PregradeHistoryScreen() {
  const { list, error } = usePregrades();
  if (!list) return <Loading />;
  const calib = calibrate(list);
  const withReal = list.filter((r) => r.real).length;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      {error ? <Text style={{ color: colors.negative }}>{error}</Text> : null}
      <Card>
        <Text style={styles.rowTitle}>¿Acierta la app?</Text>
        {calib.length === 0 ? (
          <Muted style={{ marginTop: 4 }}>
            Cuando te devuelvan una carta gradeada, ábrela aquí y apunta su nota real. Con unas cuantas, la app te dirá si tiende a pasarse
            o a quedarse corta con cada empresa, y te lo recordará junto a las próximas estimaciones.
          </Muted>
        ) : (
          <View style={{ marginTop: 4 }}>
            {calib.map((c) => {
              const b = Math.round(c.bias * 10) / 10;
              return (
                <Muted key={c.company}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{c.company}</Text>: {c.hits} de {c.count} exactas
                  {Math.abs(b) >= 0.25
                    ? ` · la real sale de media ${String(Math.abs(b)).replace('.', ',')} ${b < 0 ? 'por debajo' : 'por encima'}`
                    : ' · sin desvío claro'}
                </Muted>
              );
            })}
            <Muted style={{ fontSize: 11, marginTop: 4 }}>{withReal} cartas con nota real.</Muted>
          </View>
        )}
      </Card>
      <SectionTitle>
        {list.length} {list.length === 1 ? 'pregradeo' : 'pregradeos'}
      </SectionTitle>
      {list.length === 0 ? <Muted>Todavía no has pregradeado ninguna carta.</Muted> : list.map((r) => <PregradeRow key={r.id} r={r} />)}
      <Muted style={{ fontSize: 11, marginTop: spacing.lg }}>
        Las fotos se guardan solo en este móvil (no van en la copia de seguridad, que sería enorme). Si borras la app o los datos de Safari,
        se pierden.
      </Muted>
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
