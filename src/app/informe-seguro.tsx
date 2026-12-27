import { Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { Button, Card, Field, Muted, styles } from '@/components/ui';
import { useAlerts } from '@/lib/alerts';
import { analyze } from '@/lib/analyst';
import { shareFile } from '@/lib/exportCsv';
import { buildInsurancePdf } from '@/lib/insurancePdf';
import { eur } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { colors, spacing } from '@/lib/theme';
import { useCardDetails } from '@/lib/useCardDetails';

/** Informe para el seguro: PDF con foto, estado, lo pagado y el valor de hoy de cada carta y del sellado. */
export default function InsuranceReport() {
  const { collection, wishlist, transactions, sealed = [] } = useStore();
  const { history } = useAlerts();
  const { details, loading } = useCardDetails(collection);
  const report = useMemo(() => analyze(collection, wishlist, transactions, details, history), [collection, wishlist, transactions, details, history]);
  const [owner, setOwner] = useState('');
  const [photos, setPhotos] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const sealedValue = sealed.filter((s) => !s.wanted).reduce((n, s) => n + (s.marketPrice ?? s.purchasePrice ?? 0) * s.quantity, 0);

  const create = async () => {
    setMsg(null);
    setBusy('Preparando…');
    try {
      const blob = await buildInsurancePdf({
        positions: report.positions,
        sealed,
        owner,
        photos,
        onProgress: (d, t) => setBusy(`Añadiendo fotos ${d} de ${t}…`),
      });
      setBusy(null);
      const r = await shareFile(`inventario-artdeck-${new Date().toISOString().slice(0, 10)}.pdf`, blob, 'application/pdf');
      if (r !== 'cancelled') setMsg({ ok: true, text: r === 'shared' ? 'PDF listo: guárdalo en Archivos o mándalo por correo.' : 'PDF descargado.' });
    } catch {
      setBusy(null);
      setMsg({ ok: false, text: 'No se pudo crear el PDF. Prueba sin fotos.' });
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Informe para el seguro' }} />
      <Card>
        <Muted>Tu colección hoy</Muted>
        <Text style={{ color: colors.text, fontSize: 28, fontWeight: '800' }}>{eur(report.value + sealedValue)}</Text>
        <Muted>
          {report.copies} carta(s) · sellado {eur(sealedValue)}
          {loading ? ' · actualizando precios…' : ''}
        </Muted>
      </Card>
      <Muted style={{ marginTop: spacing.md }}>
        Un PDF con cada carta (foto, expansión, estado o nota de gradeo, lo que pagaste y lo que vale hoy) y tu producto sellado. Sirve para tu
        seguro de hogar o por si te roban: guárdalo en un sitio seguro. Se crea en tu móvil y no se envía a ningún sitio.
      </Muted>
      <View style={{ marginTop: spacing.md }}>
        <Field label="Titular (opcional, sale en la portada)" value={owner} onChangeText={setOwner} placeholder="Tu nombre" />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md }}>
        <Text style={{ color: colors.text, flex: 1 }}>Con fotos de las cartas</Text>
        <Switch value={photos} onValueChange={setPhotos} trackColor={{ true: colors.accent, false: colors.surfaceAlt }} accessibilityLabel="Con fotos de las cartas" />
      </View>
      <Button label={busy ?? '📄 Crear PDF'} onPress={busy ? () => undefined : create} />
      {loading ? <Muted style={{ marginTop: spacing.sm, fontSize: 12 }}>Espera a que terminen de cargar los precios para que salgan todos.</Muted> : null}
      {msg ? <Text style={{ color: msg.ok ? colors.positive : colors.negative, marginTop: spacing.md }}>{msg.text}</Text> : null}
      <Muted style={{ marginTop: spacing.lg, fontSize: 12 }}>
        Los valores son orientativos de mercado (Cardmarket y TCGplayer), no una tasación oficial. El nombre que escribas no se guarda.
      </Muted>
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
