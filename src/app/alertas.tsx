import { router } from 'expo-router';
import { useEffect } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { PushSettings } from '@/components/PushSettings';
import { Button, CardThumb, EmptyState, Muted, styles } from '@/components/ui';
import { DEFAULT_THRESHOLD, useAlerts, type PriceAlert } from '@/lib/alerts';
import { eur } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { languageLabel } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';

function describe(a: PriceAlert): { title: string; color: string } {
  if (a.kind === 'objetivo') return { title: `Ha bajado de tu precio objetivo (${eur(a.target)})`, color: colors.positive };
  const pct = `${Math.abs(a.changePct ?? 0)
    .toFixed(1)
    .replace('.', ',')} %`;
  return a.kind === 'subida'
    ? { title: `Ha subido un ${pct} en una semana (antes ${eur(a.reference)})`, color: colors.positive }
    : { title: `Ha bajado un ${pct} en una semana (antes ${eur(a.reference)})`, color: colors.negative };
}

export default function AlertsScreen() {
  const { alerts, checking, lastCheck, refresh, markAllSeen } = useAlerts();
  const { settings, collection, wishlist } = useStore();

  useEffect(() => {
    markAllSeen();
  }, [markAllSeen]);

  const header = (
    <View style={{ padding: spacing.lg }}>
      <Muted>
        Vigilando {collection.length} cartas de tu colección y {wishlist.length} deseos. Aviso si una carta de tu colección sube o baja más
        de un {settings.alertThreshold ?? DEFAULT_THRESHOLD} % en una semana, o si un deseo baja de tu precio objetivo.
      </Muted>
      <Muted style={{ marginTop: spacing.xs, fontSize: 11 }}>
        {checking ? 'Comprobando precios…' : lastCheck ? `Última comprobación: ${new Date(lastCheck).toLocaleString('es-ES')}` : ''}
      </Muted>
      <Button label={checking ? 'Comprobando…' : 'Comprobar ahora'} variant="secondary" onPress={refresh} disabled={checking} />
      <PushSettings />
    </View>
  );

  if (alerts.length === 0) {
    return (
      <View style={styles.screen}>
        {header}
        <EmptyState
          title="Sin alertas por ahora"
          hint="Pon un precio objetivo en tus deseos y te avisaré aquí cuando una carta lo alcance."
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={alerts}
        keyExtractor={(a) => a.id}
        ListHeaderComponent={header}
        renderItem={({ item }) => {
          const d = describe(item);
          return (
            <Pressable style={styles.row} onPress={() => router.push(`/card/${item.card.lang}/${item.card.cardId}`)}>
              <CardThumb image={item.card.image} width={48} number={item.card.localId} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {item.card.name}
                </Text>
                <Muted>
                  {item.card.setName} · {languageLabel(item.card.lang)}
                </Muted>
                <Text style={{ color: d.color, fontSize: 13, marginTop: 2 }}>{d.title}</Text>
              </View>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{eur(item.price)}</Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
