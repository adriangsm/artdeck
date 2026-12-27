import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, View, type ColorValue } from 'react-native';
import { AlertsBell } from '@/components/AlertsBell';
import { BrandTitle } from '@/components/BrandTitle';
import { FabMenu } from '@/components/FabMenu';
import { colors } from '@/lib/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const icon =
  (name: IconName) =>
  ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={name} color={color as string} size={size} />;

// Pantallas que no están en la barra inferior: flecha para volver.
const back = () => (
  <Pressable
    onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    hitSlop={10}
    style={{ paddingLeft: 12 }}
    accessibilityLabel="Volver"
  >
    <Ionicons name="chevron-back" size={24} color={colors.text} />
  </Pressable>
);

export default function TabsLayout() {
  return (
    <Tabs
      // En vez de la barra de abajo, un botón redondo en la esquina que despliega todas las secciones.
      tabBar={(props) => <FabMenu {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.bg },
        // La cabecera, limpia: solo la campana de avisos (Ajustes está en el menú).
        headerRight: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 8 }}>
            <AlertsBell />
          </View>
        ),
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Inicio', headerTitle: () => <BrandTitle />, tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="catalogo" options={{ title: 'Catálogo', tabBarIcon: icon('albums-outline') }} />
      <Tabs.Screen name="coleccion" options={{ title: 'Colección', tabBarIcon: icon('library-outline') }} />
      {/* Deseos se abre desde Inicio y Colección. */}
      <Tabs.Screen name="deseos" options={{ title: 'Deseos', href: null, headerLeft: back }} />
      <Tabs.Screen name="escaner" options={{ title: 'Escáner', tabBarIcon: icon('scan-outline') }} />
      <Tabs.Screen name="gradear" options={{ title: 'Pregradeo', tabBarIcon: icon('ribbon-outline') }} />
      <Tabs.Screen name="mercado" options={{ title: 'Mercado', tabBarIcon: icon('trending-up-outline') }} />
      <Tabs.Screen name="ia" options={{ title: 'IA', tabBarIcon: icon('sparkles-outline') }} />
      {/* Compras y ventas se abre desde Colección. */}
      <Tabs.Screen name="movimientos" options={{ title: 'Compras y ventas', href: null, headerLeft: back }} />
      {/* Ajustes se abre desde el menú. */}
      <Tabs.Screen name="ajustes" options={{ title: 'Ajustes', href: null, headerLeft: back }} />
    </Tabs>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
