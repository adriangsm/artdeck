import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AppLock } from '@/components/AppLock';
import { CloudSync } from '@/components/CloudBackup';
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
          <Stack.Screen name="sellado/index" options={{ title: 'Producto sellado' }} />
          <Stack.Screen name="sellado/buscar" options={{ title: 'Buscar sellado' }} />
          <Stack.Screen name="sellado/[id]" options={{ title: 'Tu sellado' }} />
          <Stack.Screen name="sellado/codigo" options={{ title: 'Código de barras' }} />
          <Stack.Screen name="buscar" options={{ title: 'Buscar' }} />
          <Stack.Screen name="aperturas/index" options={{ title: 'Diario de aperturas' }} />
          <Stack.Screen name="aperturas/[id]" options={{ title: 'Apertura' }} />
          <Stack.Screen name="gradeos/index" options={{ title: 'Gradeos enviados' }} />
          <Stack.Screen name="gradeos/[id]" options={{ title: 'Envío a gradear' }} />
          <Stack.Screen name="informe-seguro" options={{ title: 'Informe para el seguro' }} />
          <Stack.Screen name="personalizar" options={{ title: 'Personalizar Inicio' }} />
          <Stack.Screen name="pregradeos/index" options={{ title: 'Tus pregradeos' }} />
          <Stack.Screen name="asistente" options={{ title: 'Asistente' }} />
          <Stack.Screen name="ganancias" options={{ title: 'Ganancias reales' }} />
          <Stack.Screen name="informe" options={{ title: 'Tu semana' }} />
          <Stack.Screen name="oferta" options={{ title: '¿Es buena oferta?' }} />
          <Stack.Screen name="autenticidad" options={{ title: '¿Es auténtica?' }} />
          <Stack.Screen name="feria" options={{ title: 'Modo feria' }} />
          <Stack.Screen name="lanzamientos" options={{ title: 'Lanzamientos' }} />
          <Stack.Screen name="objetivos" options={{ title: 'Objetivos' }} />
          <Stack.Screen name="anuncio" options={{ title: 'Anuncio para vender' }} />
          <Stack.Screen name="escaparate" options={{ title: 'Escaparate' }} />
          <Stack.Screen name="pregradeos/[id]" options={{ title: 'Pregradeo' }} />
        </Stack>
        <PwaBanners />
        <AppLock />
        <PushSync />
        <CloudSync />
      </AlertsProvider>
    </StoreProvider>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
