// Visor de cámara con un marco del tamaño de una carta (solo web/PWA).
// Al pulsar «Capturar» devuelve únicamente lo que hay dentro del marco.

import { createElement, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors, radius, spacing } from '@/lib/theme';

export const CARD_RATIO = 88 / 63; // alto / ancho de una carta estándar
const FRAME_WIDTH = 0.78; // el marco ocupa este ancho del visor

export function liveCameraSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

export function CameraViewfinder({
  onCapture,
  onCancel,
  hint = 'Coloca la carta dentro del marco',
  guides,
  margin = 0,
  keepOpen,
}: {
  onCapture: (card: HTMLCanvasElement) => void;
  onCancel: () => void;
  hint?: string;
  /** Muestra las guías de centrado (pregradeo). */
  guides?: boolean;
  /** Captura también un margen alrededor del marco (fracción del ancho), para ver bien los bordes. */
  margin?: number;
  /** Escaneo en serie: el visor sigue abierto tras cada foto (con un destello de aviso). */
  keepOpen?: boolean;
}) {
  const video = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        // Enfoque continuo donde el navegador lo permita (Safari ignora lo que no conoce).
        const track = s.getVideoTracks()[0];
        track?.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
        const v = video.current;
        if (v) {
          v.srcObject = s;
          v.play().catch(() => {});
        }
      })
      .catch((e: unknown) => {
        const name = e instanceof Error ? e.name : '';
        setError(
          name === 'NotAllowedError'
            ? 'No hay permiso para usar la cámara. Actívalo en Ajustes del iPhone › Safari › Cámara, o usa «Galería».'
            : 'No se pudo abrir la cámara. Usa «Galería» para elegir una foto.',
        );
      });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function capture() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    // El vídeo se muestra con object-fit: cover; calculamos qué parte del
    // fotograma real corresponde al marco que ve el usuario.
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    const dw = v.clientWidth;
    const dh = v.clientHeight;
    const scale = Math.max(dw / vw, dh / vh);
    const offX = (vw * scale - dw) / 2;
    const offY = (vh * scale - dh) / 2;
    const fw = dw * FRAME_WIDTH;
    const fh = fw * CARD_RATIO;
    const fx = (dw - fw) / 2;
    const fy = (dh - fh) / 2;
    const pad = fw * margin;
    const sx = Math.max(0, (fx - pad + offX) / scale);
    const sy = Math.max(0, (fy - pad + offY) / scale);
    const sw = Math.min(vw - sx, (fw + 2 * pad) / scale);
    const sh = Math.min(vh - sy, (fh + 2 * pad) / scale);
    const out = document.createElement('canvas');
    const k = Math.min(1, 2000 / sh);
    out.width = Math.round(sw * k);
    out.height = Math.round(sh * k);
    out.getContext('2d')!.drawImage(v, sx, sy, sw, sh, 0, 0, out.width, out.height);
    if (keepOpen) {
      setFlash(true);
      setTimeout(() => setFlash(false), 180);
    }
    onCapture(out);
  }

  if (error) {
    return (
      <View style={{ padding: spacing.lg, backgroundColor: colors.surface, borderRadius: radius.lg, marginTop: spacing.md }}>
        <Text style={{ color: colors.negative }}>{error}</Text>
        <Pressable onPress={onCancel} style={{ marginTop: spacing.md }}>
          <Text style={{ color: colors.accent, fontWeight: '700' }}>Cerrar</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ marginTop: spacing.md }}>
      <View
        style={{ width: '100%', aspectRatio: 3 / 4, maxHeight: 560, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#000' }}
      >
        {createElement('video', {
          ref: video,
          playsInline: true,
          muted: true,
          autoPlay: true,
          onLoadedMetadata: () => setReady(true),
          style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
        })}
        {flash ? (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.6)', zIndex: 2 }}
          />
        ) : null}
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}
        >
          <View
            style={{
              width: `${FRAME_WIDTH * 100}%`,
              aspectRatio: 63 / 88,
              borderWidth: 2,
              borderColor: colors.accent,
              borderRadius: 10,
              // Oscurece lo que queda fuera del marco.
              boxShadow: '0 0 0 2000px rgba(0,0,0,0.45)',
            }}
          >
            {guides ? (
              <>
                <View style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(245,197,66,0.5)' }} />
                <View style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: 1, backgroundColor: 'rgba(245,197,66,0.5)' }} />
              </>
            ) : (
              <>
                <View
                  style={{
                    position: 'absolute',
                    left: 6,
                    right: 6,
                    top: '2%',
                    height: '9%',
                    borderWidth: 1,
                    borderColor: 'rgba(245,197,66,0.6)',
                    borderStyle: 'dashed',
                    borderRadius: 4,
                  }}
                />
                <View
                  style={{
                    position: 'absolute',
                    left: 6,
                    right: 6,
                    bottom: '1%',
                    height: '10%',
                    borderWidth: 1,
                    borderColor: 'rgba(245,197,66,0.6)',
                    borderStyle: 'dashed',
                    borderRadius: 4,
                  }}
                />
              </>
            )}
          </View>
        </View>
        <Text
          style={{ position: 'absolute', top: 10, left: 0, right: 0, textAlign: 'center', color: '#fff', fontSize: 13, fontWeight: '600' }}
        >
          {hint}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
        <Pressable
          onPress={onCancel}
          style={{
            flex: 1,
            paddingVertical: spacing.md,
            borderRadius: radius.md,
            alignItems: 'center',
            backgroundColor: colors.surfaceAlt,
          }}
        >
          <Text style={{ color: colors.text, fontWeight: '600' }}>Cancelar</Text>
        </Pressable>
        <Pressable
          onPress={capture}
          disabled={!ready}
          accessibilityLabel="Capturar"
          style={{
            flex: 2,
            paddingVertical: spacing.md,
            borderRadius: radius.md,
            alignItems: 'center',
            backgroundColor: colors.accent,
            opacity: ready ? 1 : 0.5,
          }}
        >
          <Text style={{ color: '#111', fontWeight: '800' }}>Capturar</Text>
        </Pressable>
      </View>
    </View>
  );
}
