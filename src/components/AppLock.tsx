import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { checkPin, loadLock, verifyFaceId, type LockConfig } from '@/lib/lock';
import { colors, radius, spacing } from '@/lib/theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];

/** Pantalla de bloqueo (si lo activaste en Ajustes): Face ID o tu código. Tapa todo mientras está cerrada. */
export function AppLock() {
  const [config, setConfig] = useState<LockConfig | null>(() => (Platform.OS === 'web' ? loadLock() : null));
  const [locked, setLocked] = useState(() => !!config);
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const fails = useRef(0);
  const hiddenAt = useRef<number | null>(null);

  // Al volver a la app tras el tiempo elegido, se vuelve a bloquear. Con «siempre», se bloquea al salir
  // (así la vista previa del selector de apps del iPhone tampoco enseña nada).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onVis = () => {
      const c = loadLock();
      setConfig(c);
      if (!c) return setLocked(false);
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now();
        if (c.after === 0) setLocked(true);
      } else if (hiddenAt.current !== null && Date.now() - hiddenAt.current >= c.after * 60000) {
        setLocked(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    // Ajustes avisa cuando lo activas o desactivas.
    const onChange = () => setConfig(loadLock());
    window.addEventListener('artdeck-lock', onChange);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('artdeck-lock', onChange);
    };
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const unlock = useCallback(() => {
    setLocked(false);
    setPin('');
    setMsg(null);
    fails.current = 0;
  }, []);

  const tryFace = useCallback(async () => {
    if (!config?.credId) return;
    setMsg(null);
    if (await verifyFaceId(config.credId)) unlock();
    else setMsg('No se ha podido comprobar. Prueba otra vez o usa tu código.');
  }, [config, unlock]);

  const press = async (k: string) => {
    if (!config || wait > 0) return;
    if (k === '⌫') return setPin((p) => p.slice(0, -1));
    if (!k) return;
    const len = config.pinLen || 4;
    const next = (pin + k).slice(0, len);
    setPin(next);
    if (next.length < len) return;
    if (await checkPin(next, config)) return unlock();
    {
      fails.current++;
      setPin('');
      if (fails.current >= 5) {
        setWait(30);
        fails.current = 0;
        setMsg('Demasiados intentos. Espera 30 segundos.');
      } else setMsg('Código incorrecto.');
    }
  };

  if (!locked || !config) return null;

  return (
    <View
      accessibilityViewIsModal
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 1000,
        backgroundColor: colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
        padding: spacing.lg,
      }}
    >
      <Image source={require('../../assets/logo-mark.png')} style={{ width: 64, height: 64, borderRadius: 16 }} />
      <Text style={{ color: colors.text, fontSize: 22, fontWeight: '800', marginTop: spacing.md }}>ArtDeck está bloqueada</Text>
      {config.credId ? (
        <Pressable
          onPress={tryFace}
          accessibilityRole="button"
          style={({ pressed }) => ({
            marginTop: spacing.lg,
            backgroundColor: colors.accent,
            borderRadius: 999,
            paddingVertical: 14,
            paddingHorizontal: 28,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Text style={{ color: colors.bg, fontWeight: '800', fontSize: 16 }}>Desbloquear con Face ID</Text>
        </Pressable>
      ) : null}
      <Text style={{ color: colors.textMuted, marginTop: spacing.lg }}>{config.credId ? 'o escribe tu código' : 'Escribe tu código'}</Text>
      <View style={{ flexDirection: 'row', gap: 12, marginTop: spacing.md, height: 16 }} accessibilityLabel={`${pin.length} cifras escritas`}>
        {Array.from({ length: config.pinLen || 4 }).map((_, i) => (
          <View
            key={i}
            style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.accent, backgroundColor: i < pin.length ? colors.accent : 'transparent' }}
          />
        ))}
      </View>
      {msg ? <Text style={{ color: colors.negative, marginTop: spacing.md, textAlign: 'center' }}>{wait > 0 ? `Espera ${wait} s.` : msg}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: 264, marginTop: spacing.lg }}>
        {KEYS.map((k, i) => (
          <View key={i} style={{ width: 88, alignItems: 'center', paddingVertical: 6 }}>
            {k ? (
              <Pressable
                onPress={() => press(k)}
                accessibilityRole="button"
                accessibilityLabel={k === '⌫' ? 'Borrar' : k}
                style={({ pressed }) => ({
                  width: 70,
                  height: 70,
                  borderRadius: 35,
                  backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: colors.border,
                })}
              >
                <Text style={{ color: colors.text, fontSize: 26, fontWeight: '600' }}>{k}</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: spacing.lg, textAlign: 'center', maxWidth: 320, borderRadius: radius.sm }}>
        ¿Has olvidado el código? Borra la app de la pantalla de inicio, vuelve a añadirla y restaura tu copia de seguridad.
      </Text>
    </View>
  );
}
