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
      <Tabs.Screen name="index" options={{ title: 'Catálogo', headerTitle: () => <BrandTitle />, tabBarIcon: icon('albums-outline') }} />
      <Tabs.Screen name="coleccion" options={{ title: 'Colección', tabBarIcon: icon('library-outline') }} />
      <Tabs.Screen name="deseos" options={{ title: 'Deseos', tabBarIcon: icon('heart-outline') }} />
      <Tabs.Screen name="mercado" options={{ title: 'Mercado', tabBarIcon: icon('trending-up-outline') }} />
      <Tabs.Screen
        name="movimientos"
        options={{ title: 'Compras y ventas', tabBarLabel: 'Movimientos', tabBarIcon: icon('swap-horizontal-outline') }}
      />
      {/* Ajustes se abre desde la rueda de la cabecera, no desde la barra inferior. */}
      <Tabs.Screen name="ajustes" options={{ title: 'Ajustes', href: null }} />
    </Tabs>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
