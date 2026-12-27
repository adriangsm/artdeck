// Visor de cámara para leer códigos de barras (solo web/PWA). Mira una franja horizontal en el centro
// varias veces por segundo y avisa en cuanto lee un código válido.

import { createElement, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { makeBarcodeReader, normalizeBarcode } from '@/lib/barcode';
import { colors, radius, spacing } from '@/lib/theme';

export function BarcodeCamera({ onCode, onCancel }: { onCode: (code: string) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const track = s.getVideoTracks()[0];
        track?.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
        if (video.current) {
          video.current.srcObject = s;
          video.current.play().catch(() => {});
        }
      })
      .catch((e: unknown) => {
        const name = e instanceof Error ? e.name : '';
        setError(
          name === 'NotAllowedError'
            ? 'No hay permiso para usar la cámara. Actívalo en Ajustes del iPhone › Safari › Cámara, o escribe los números del código.'
            : 'No se pudo abrir la cámara. Escribe los números que hay debajo de las barras.',
        );
      });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    makeBarcodeReader()
      .then((read) => {
        const tick = async () => {
          if (stop || done.current) return;
          const v = video.current;
          if (v && v.videoWidth && ctx) {
            // Franja central: todo el ancho y el 40 % del alto, a 1000 px de ancho como mucho.
            const sw = v.videoWidth;
            const sh = Math.round(v.videoHeight * 0.4);
            const sy = Math.round((v.videoHeight - sh) / 2);
            const scale = Math.min(1, 1000 / sw);
            canvas.width = Math.round(sw * scale);
            canvas.height = Math.round(sh * scale);
            ctx.drawImage(v, 0, sy, sw, sh, 0, 0, canvas.width, canvas.height);
            const raw = await read(canvas).catch(() => null);
            const code = raw ? normalizeBarcode(raw) : null;
            if (code && !done.current) {
              done.current = true;
              navigator.vibrate?.(60);
              onCode(code);
              return;
            }
          }
          timer = setTimeout(tick, 180);
        };
        tick();
      })
      .catch(() => setError('No se pudo cargar el lector de códigos. Escribe los números del código.'));
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, [ready, onCode]);

  return (
    <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#000' }}>
      <View style={{ width: '100%', aspectRatio: 4 / 3 }}>
        {createElement('video', {
          ref: video,
          playsInline: true,
          muted: true,
          autoPlay: true,
          onLoadedMetadata: () => setReady(true),
          style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
        })}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: '6%',
            right: '6%',
            top: '32%',
            bottom: '32%',
            borderWidth: 3,
            borderColor: colors.accent,
            borderRadius: radius.md,
          }}
        >
          <View style={{ position: 'absolute', left: 8, right: 8, top: '50%', height: 2, backgroundColor: 'rgba(255,80,80,0.85)' }} />
        </View>
      </View>
      <View style={{ padding: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
        <Text style={{ color: error ? colors.negative : '#fff', flex: 1, fontSize: 14 }}>
          {error ?? (ready ? 'Pon el código de barras dentro del recuadro' : 'Abriendo la cámara…')}
        </Text>
        <Pressable onPress={onCancel} accessibilityRole="button" hitSlop={8} style={{ paddingVertical: 8, paddingHorizontal: 12 }}>
          <Text style={{ color: colors.accent, fontWeight: '700' }}>Cerrar</Text>
        </Pressable>
      </View>
    </View>
  );
}
