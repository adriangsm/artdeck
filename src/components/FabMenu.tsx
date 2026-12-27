import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { SHORTCUTS } from '@/lib/home';
import type { ComponentProps } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/lib/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Lo que necesita del navegador de pestañas (las props del «tabBar» propio). */
interface TabsProps {
  state: { index: number; routes: { key: string; name: string }[] };
  navigateToTab: (routeKey: string) => void;
  insets: { bottom: number; left: number; right: number };
}

interface Item {
  label: string;
  icon: IconName;
  /** Pestaña del navegador, o ruta de la app. */
  tab?: string;
  href?: '/sellado' | '/buscar';
}

const ITEMS: Item[] = [
  { label: 'Inicio', icon: 'home-outline', tab: 'index' },
  { label: 'Catálogo', icon: 'albums-outline', tab: 'catalogo' },
  { label: 'Colección', icon: 'library-outline', tab: 'coleccion' },
  { label: 'Escáner', icon: 'scan-outline', tab: 'escaner' },
  { label: 'Pregradeo', icon: 'ribbon-outline', tab: 'gradear' },
  { label: 'Mercado', icon: 'trending-up-outline', tab: 'mercado' },
  { label: 'IA', icon: 'sparkles-outline', tab: 'ia' },
  { label: 'Sellado', icon: 'cube-outline', href: '/sellado' },
  { label: 'Ajustes', icon: 'settings-outline', tab: 'ajustes' },
];

const FAB = 60;

/**
 * Menú de la app: un botón redondo en una esquina de abajo. Al tocarlo se despliega un panel con todas
 * las secciones en grande (y el buscador). Sustituye a la barra de pestañas, que se veía pequeña.
 */
export function FabMenu({ state, navigateToTab, insets }: TabsProps) {
  const { settings } = useStore();
  const left = settings.menuSide === 'left';
  const [open, setOpen] = useState(false);
  const anim = useRef(new Animated.Value(0)).current;
  const current = state.routes[state.index]?.name;
  const currentItem = ITEMS.find((i) => i.tab === current);

  useEffect(() => {
    Animated.timing(anim, {
      toValue: open ? 1 : 0,
      duration: open ? 180 : 130,
      easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [open, anim]);

  // En la web (iPhone con teclado o PC), la tecla Escape cierra el menú.
  useEffect(() => {
    if (Platform.OS !== 'web' || !open || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const go = (item: Item) => {
    setOpen(false);
    if (item.href) router.push(item.href);
    else if (item.tab) {
      const route = state.routes.find((r) => r.name === item.tab);
      if (route) navigateToTab(route.key);
    }
  };

  const bottom = Math.max(insets.bottom, 12) + 12;
  const side = (left ? insets.left : insets.right) + 16;
  const sidePos = left ? { left: side } : { right: side };

  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50 }}
    >
      {open ? (
        <Pressable
          onPress={() => setOpen(false)}
          accessibilityLabel="Cerrar menú"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <Animated.View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', opacity: anim }} />
        </Pressable>
      ) : null}

      {open ? (
        <Animated.View
          accessibilityRole="menu"
          accessibilityLabel="Secciones de ArtDeck"
          style={[
            {
              position: 'absolute',
              bottom: bottom + FAB + 12,
              left: 12 + insets.left,
              right: 12 + insets.right,
              maxWidth: 440,
              ...(left ? {} : { marginLeft: 'auto' }),
              backgroundColor: colors.surface,
              borderRadius: radius.lg + 8,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.md,
              shadowColor: '#000',
              shadowOpacity: 0.4,
              shadowRadius: 24,
              shadowOffset: { width: 0, height: 8 },
              opacity: anim,
              transform: [
                { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
                { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
              ],
              transformOrigin: left ? 'bottom left' : 'bottom right',
            },
          ]}
        >
          <Pressable
            onPress={() => go({ label: 'Buscar', icon: 'search', href: '/buscar' })}
            accessibilityRole="search"
            accessibilityLabel="Buscar en toda la app"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: colors.surfaceAlt,
              borderRadius: 999,
              paddingHorizontal: 16,
              height: 48,
              marginBottom: spacing.md,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="search" size={20} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 16, flex: 1 }} numberOfLines={1}>Buscar cartas, sellado, expansiones…</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
            {ITEMS.map((item) => {
              const active = item.tab !== undefined && item.tab === current;
              return (
                <View key={item.label} style={{ width: '33.333%', padding: 4 }}>
                  <Pressable
                    onPress={() => go(item)}
                    accessibilityRole="menuitem"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected: active }}
                    style={({ pressed }) => ({
                      height: 84,
                      borderRadius: radius.lg,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      backgroundColor: active ? 'rgba(245,197,66,0.14)' : colors.surfaceAlt,
                      borderWidth: 1,
                      borderColor: active ? colors.accent : 'transparent',
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <Ionicons name={item.icon} size={28} color={active ? colors.accent : colors.text} />
                    <Text style={{ color: active ? colors.accent : colors.text, fontSize: 14, fontWeight: '600' }} numberOfLines={1}>
                      {item.label}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: spacing.md, marginBottom: 6, marginLeft: 4 }}>Más</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 2 }}>
            {SHORTCUTS.filter((x) => x.id !== 'sellado').map((x) => (
              <Pressable
                key={x.id}
                onPress={() => {
                  setOpen(false);
                  router.push(x.href);
                }}
                accessibilityRole="link"
                accessibilityLabel={x.label}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  height: 40,
                  paddingHorizontal: 14,
                  borderRadius: 999,
                  backgroundColor: colors.surfaceAlt,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ fontSize: 15 }}>{x.icon}</Text>
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{x.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Animated.View>
      ) : null}

      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={open ? 'Cerrar menú' : `Menú${currentItem ? ` (estás en ${currentItem.label})` : ''}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({
          position: 'absolute',
          bottom,
          ...sidePos,
          width: FAB,
          height: FAB,
          borderRadius: FAB / 2,
          backgroundColor: colors.accent,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: '#000',
          shadowOpacity: 0.45,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          elevation: 8,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        })}
      >
        <Animated.View
          style={{ transform: [{ rotate: anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) }] }}
        >
          <Ionicons name={open ? 'close' : 'grid'} size={26} color={colors.bg} />
        </Animated.View>
      </Pressable>
    </View>
  );
}

/** Espacio que conviene dejar al final de las pantallas para que el botón no tape lo último. */
export const FAB_CLEARANCE = FAB + 40;
