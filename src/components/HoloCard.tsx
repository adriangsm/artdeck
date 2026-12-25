// Carta a pantalla completa con brillo holográfico: se inclina siguiendo el
// giroscopio del iPhone (o el dedo, si no hay permiso) y un reflejo de luz y
// arcoíris se mueve por encima, como una carta de verdad.

import { createElement, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { colors, spacing } from '@/lib/theme';

type Tilt = { x: number; y: number }; // -1..1

/** ¿La rareza suele tener acabado holográfico? */
export function isShiny(rarity?: string): boolean {
  if (!rarity) return true;
  return !/^(common|uncommon|común|poco común|commune|peu commune|comune|non comune|c|uc)$/i.test(rarity.trim());
}

interface OrientationEventCtor {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function HoloCardViewer({ uri, name, shiny, onClose }: { uri: string; name: string; shiny: boolean; onClose: () => void }) {
  const [tilt, setTilt] = useState<Tilt>({ x: 0, y: 0 });
  const [gyro, setGyro] = useState<'off' | 'on' | 'denied'>('off');
  const base = useRef<{ beta: number; gamma: number } | null>(null);
  const frame = useRef<number | null>(null);

  const setSmooth = (t: Tilt) => {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setTilt(t));
  };

  useEffect(() => {
    if (gyro !== 'on') return;
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      // La posición en la que lo sujetas al empezar es la «recta».
      base.current ??= { beta: e.beta, gamma: e.gamma };
      const clamp = (v: number) => Math.max(-1, Math.min(1, v));
      setSmooth({ x: clamp((e.gamma - base.current.gamma) / 25), y: clamp((e.beta - base.current.beta) / 25) });
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, [gyro]);

  useEffect(() => () => (frame.current ? cancelAnimationFrame(frame.current) : undefined), []);

  async function enableGyro() {
    const Ctor = (typeof DeviceOrientationEvent !== 'undefined' ? DeviceOrientationEvent : undefined) as unknown as
      | OrientationEventCtor
      | undefined;
    try {
      // iPhone: hay que pedir permiso con un toque del usuario.
      if (Ctor?.requestPermission) {
        const r = await Ctor.requestPermission();
        if (r !== 'granted') return setGyro('denied');
      }
      base.current = null;
      setGyro('on');
    } catch {
      setGyro('denied');
    }
  }

  const onPointer = (e: { clientX: number; clientY: number; currentTarget: EventTarget }) => {
    if (gyro === 'on') return;
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    setSmooth({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 });
  };

  const rx = -tilt.y * 14;
  const ry = tilt.x * 18;
  const px = 50 + tilt.x * 40; // posición del brillo (%)
  const py = 50 + tilt.y * 40;

  const card = createElement(
    'div',
    {
      onPointerMove: onPointer,
      onPointerDown: onPointer,
      onPointerLeave: () => gyro !== 'on' && setSmooth({ x: 0, y: 0 }),
      style: {
        position: 'relative',
        width: 'min(86vw, 62vh)',
        aspectRatio: '63 / 88',
        borderRadius: '4.5% / 3.2%',
        overflow: 'hidden',
        transform: `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg)`,
        transition: 'transform 120ms ease-out',
        boxShadow: `${-ry * 1.2}px ${rx * 1.2 + 18}px 40px rgba(0,0,0,0.55)`,
        touchAction: 'none',
        background: '#111',
      },
    },
    createElement('img', {
      src: uri,
      alt: name,
      draggable: false,
      style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block', userSelect: 'none' },
    }),
    shiny
      ? createElement('div', {
          style: {
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            mixBlendMode: 'color-dodge',
            opacity: 0.4,
            background: `repeating-linear-gradient(${110 + tilt.x * 30}deg, rgba(255,0,132,0.35) 0%, rgba(252,164,0,0.3) 8%, rgba(255,255,0,0.25) 16%, rgba(0,255,138,0.3) 24%, rgba(0,207,255,0.35) 32%, rgba(204,76,250,0.35) 40%, rgba(255,0,132,0.35) 48%)`,
            backgroundSize: '300% 300%',
            backgroundPosition: `${px}% ${py}%`,
            filter: 'saturate(1.3) brightness(0.9)',
          },
        })
      : null,
    createElement('div', {
      style: {
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        mixBlendMode: shiny ? 'overlay' : 'soft-light',
        background: `radial-gradient(circle at ${px}% ${py}%, rgba(255,255,255,${shiny ? 0.75 : 0.45}) 0%, rgba(255,255,255,0.15) 25%, rgba(0,0,0,0.25) 70%)`,
      },
    }),
  );

  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(5,6,9,0.96)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg }}>
        {card}
        <View style={{ flexDirection: 'row', gap: spacing.lg, marginTop: spacing.xl, alignItems: 'center' }}>
          {gyro !== 'on' ? (
            <Pressable onPress={enableGyro} accessibilityRole="button" style={{ padding: spacing.sm }}>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>
                {gyro === 'denied' ? 'Sin permiso: mueve el dedo por la carta' : '✨ Inclinar con el móvil'}
              </Text>
            </Pressable>
          ) : (
            <Text style={{ color: colors.textMuted }}>Inclina el móvil para ver el brillo</Text>
          )}
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" style={{ padding: spacing.sm }}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>Cerrar ✕</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
