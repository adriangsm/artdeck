import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, View, type ColorValue } from 'react-native';
import { AlertsBell } from '@/components/AlertsBell';
import { BrandTitle } from '@/components/BrandTitle';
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
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        // Siete secciones: letra algo más pequeña para que quepan en el iPhone.
        tabBarLabelStyle: { fontSize: 9.5, fontWeight: '600', letterSpacing: -0.3 },
        tabBarItemStyle: { paddingHorizontal: 0 },
        sceneStyle: { backgroundColor: colors.bg },
        headerRight: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <AlertsBell />
            <Pressable onPress={() => router.push('/ajustes')} hitSlop={10} style={{ paddingRight: 16 }} accessibilityLabel="Ajustes">
              <Ionicons name="settings-outline" size={22} color={colors.text} />
            </Pressable>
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
      {/* Ajustes se abre desde la rueda de la cabecera, no desde la barra inferior. */}
      <Tabs.Screen name="ajustes" options={{ title: 'Ajustes', href: null, headerLeft: back }} />
    </Tabs>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
