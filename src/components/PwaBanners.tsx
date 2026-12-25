import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { applyUpdate, onUpdateReady, registerServiceWorker, updateReady } from '@/lib/pwa';
import { colors, spacing } from '@/lib/theme';

/** Avisos flotantes: versión nueva disponible y sin conexión. */
export function PwaBanners() {
  const [update, setUpdate] = useState(false);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    registerServiceWorker();
    setUpdate(updateReady());
    const off = onUpdateReady(() => setUpdate(true));
    const net = () => setOffline(!navigator.onLine);
    net();
    window.addEventListener('online', net);
    window.addEventListener('offline', net);
    return () => {
      off();
      window.removeEventListener('online', net);
      window.removeEventListener('offline', net);
    };
  }, []);

  if (!update && !offline) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 84, alignItems: 'center', zIndex: 50 }}>
      {offline ? (
        <View
          style={{
            backgroundColor: colors.surfaceAlt,
            borderRadius: 20,
            paddingVertical: 6,
            paddingHorizontal: spacing.md,
            marginBottom: 6,
          }}
        >
          <Text style={{ color: colors.text, fontSize: 13 }}>📴 Sin conexión: ves los datos guardados</Text>
        </View>
      ) : null}
      {update ? (
        <Pressable
          onPress={applyUpdate}
          accessibilityRole="button"
          style={{ backgroundColor: colors.accent, borderRadius: 20, paddingVertical: 8, paddingHorizontal: spacing.lg }}
        >
          <Text style={{ color: '#111', fontWeight: '800' }}>✨ Hay una versión nueva · Actualizar</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
