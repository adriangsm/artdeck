import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { PushSync } from '@/components/PushSync';
import { PwaBanners } from '@/components/PwaBanners';
import { AlertsProvider } from '@/lib/alerts';
import { StoreProvider } from '@/lib/store';
import { colors } from '@/lib/theme';

export default function RootLayout() {
  // iPhone (web instalada): al cerrar el teclado, la página puede quedarse
  // desplazada y verse en negro. La devolvemos a su sitio.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const reset = () => setTimeout(() => window.scrollTo(0, 0), 50);
    window.addEventListener('focusout', reset);
    return () => window.removeEventListener('focusout', reset);
  }, []);

  return (
    <StoreProvider>
      <AlertsProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.bg },
            headerBackTitle: 'Atrás',
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="set/[lang]/[id]" options={{ title: 'Expansión' }} />
          <Stack.Screen name="card/[lang]/[id]" options={{ title: 'Carta' }} />
          <Stack.Screen name="alertas" options={{ title: 'Alertas de precio' }} />
          <Stack.Screen name="escanear" options={{ title: 'Escanear carta' }} />
          <Stack.Screen name="pregradeo" options={{ title: 'Pregradeo' }} />
          <Stack.Screen name="pieza/[id]" options={{ title: 'En tu colección' }} />
          <Stack.Screen name="sellado" options={{ title: 'Producto sellado' }} />
          <Stack.Screen name="pregradeos/index" options={{ title: 'Tus pregradeos' }} />
          <Stack.Screen name="pregradeos/[id]" options={{ title: 'Pregradeo' }} />
        </Stack>
        <PwaBanners />
        <PushSync />
      </AlertsProvider>
    </StoreProvider>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
