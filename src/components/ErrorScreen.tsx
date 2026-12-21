import type { ErrorBoundaryProps } from 'expo-router';
import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { Button, Muted, styles } from '@/components/ui';
import { colors, spacing } from '@/lib/theme';

// Si una pantalla falla, mostramos esto en lugar de dejar la app en negro.
export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: spacing.xl }}>
      <View style={{ alignItems: 'center' }}>
        <Text style={{ fontSize: 40 }}>⚠️</Text>
        <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700', marginTop: spacing.md, textAlign: 'center' }}>
          Algo ha fallado en esta pantalla
        </Text>
        <Muted style={{ textAlign: 'center', marginTop: spacing.sm }}>Tus datos están a salvo. Prueba de nuevo o vuelve al inicio.</Muted>
      </View>
      <Button label="Reintentar" onPress={retry} />
      <Button
        label="Volver al inicio"
        variant="secondary"
        onPress={() => {
          try {
            router.replace('/');
          } catch {
            retry();
          }
        }}
      />
      <Muted style={{ marginTop: spacing.xl, fontSize: 11, textAlign: 'center' }}>
        Detalle para soporte: {error?.message ?? 'desconocido'}
      </Muted>
    </ScrollView>
  );
}
