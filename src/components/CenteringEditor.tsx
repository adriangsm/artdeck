// Editor de centrado: muestra la foto con 8 líneas (borde de la carta y marco
// interior de cada lado). Se elige una línea, se toca la foto para colocarla y
// se afina con las flechas mirando la lupa.

import { useState } from 'react';
import { Image, Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import { styles } from '@/components/ui';
import { isVertical, LINE_KEYS, LINE_LABELS, measure, type CenteringLines, type LineKey } from '@/lib/centering';
import { formatCentering } from '@/lib/grading';
import { colors, radius, spacing } from '@/lib/theme';

const ZOOM = 5;
const STEP = 0.0012;

export function CenteringEditor({
  uri,
  aspect,
  lines,
  onChange,
}: {
  uri: string;
  /** alto / ancho de la foto. */
  aspect: number;
  lines: CenteringLines;
  onChange: (l: CenteringLines) => void;
}) {
  const [width, setWidth] = useState(0);
  const [boxW, setBoxW] = useState(0);
  const [sel, setSel] = useState<LineKey>('outerLeft');
  const height = width * aspect;
  const m = measure(lines, aspect);

  const set = (k: LineKey, v: number) => {
    const next = { ...lines, [k]: Math.min(1, Math.max(0, v)) };
    onChange(next);
  };

  function tap(e: GestureResponderEvent) {
    if (!width) return;
    const { locationX, locationY } = e.nativeEvent;
    set(sel, isVertical(sel) ? locationX / width : locationY / height);
  }

  // Punto donde mirar con la lupa: sobre la línea elegida, a media altura/anchura.
  const fx = isVertical(sel) ? lines[sel] : (lines.innerLeft + lines.innerRight) / 2;
  const fy = isVertical(sel) ? (lines.innerTop + lines.innerBottom) / 2 : lines[sel];
  const boxH = 130;

  return (
    <View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%' }}>
        {width ? (
          <Pressable onPress={tap} style={{ width, height }} accessibilityLabel="Foto de la carta: toca para colocar la línea elegida">
            <View pointerEvents="none" style={{ width, height }}>
              <Image source={{ uri }} style={{ width, height, borderRadius: radius.sm }} resizeMode="stretch" />
              {LINE_KEYS.map((k) => {
                const v = isVertical(k);
                const outer = k.startsWith('outer');
                const active = k === sel;
                const color = active ? '#FF4FD8' : outer ? colors.accent : '#4FD1FF';
                return (
                  <View
                    key={k}
                    style={
                      v
                        ? {
                            position: 'absolute',
                            top: 0,
                            bottom: 0,
                            left: lines[k] * width - (active ? 1 : 0.5),
                            width: active ? 2 : 1,
                            backgroundColor: color,
                          }
                        : {
                            position: 'absolute',
                            left: 0,
                            right: 0,
                            top: lines[k] * height - (active ? 1 : 0.5),
                            height: active ? 2 : 1,
                            backgroundColor: color,
                          }
                    }
                  />
                );
              })}
            </View>
          </Pressable>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: spacing.sm }}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>Izq./Der. {formatCentering(m.lr)}</Text>
        <Text style={{ color: colors.text, fontWeight: '700' }}>Arriba/Abajo {formatCentering(m.tb)}</Text>
      </View>

      <Text style={[styles.label, { marginTop: spacing.md }]}>Línea que estás colocando</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {LINE_KEYS.map((k) => (
          <Pressable
            key={k}
            onPress={() => setSel(k)}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: k === sel ? '#FF4FD8' : colors.border,
              backgroundColor: k === sel ? 'rgba(255,79,216,0.15)' : colors.surfaceAlt,
            }}
          >
            <Text style={{ color: k.startsWith('outer') ? colors.accent : '#4FD1FF', fontSize: 12, fontWeight: '600' }}>
              {LINE_LABELS[k]}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Lupa */}
      <View
        onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}
        style={{
          height: boxH,
          marginTop: spacing.md,
          borderRadius: radius.md,
          overflow: 'hidden',
          backgroundColor: '#000',
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        {boxW && width ? (
          <>
            <Image
              source={{ uri }}
              resizeMode="stretch"
              style={{
                position: 'absolute',
                width: width * ZOOM,
                height: height * ZOOM,
                left: boxW / 2 - fx * width * ZOOM,
                top: boxH / 2 - fy * height * ZOOM,
              }}
            />
            <View
              pointerEvents="none"
              style={
                isVertical(sel)
                  ? { position: 'absolute', top: 0, bottom: 0, left: boxW / 2 - 1, width: 2, backgroundColor: '#FF4FD8' }
                  : { position: 'absolute', left: 0, right: 0, top: boxH / 2 - 1, height: 2, backgroundColor: '#FF4FD8' }
              }
            />
          </>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
        {[
          { l: isVertical(sel) ? '◀◀' : '▲▲', d: -STEP * 6 },
          { l: isVertical(sel) ? '◀' : '▲', d: -STEP },
          { l: isVertical(sel) ? '▶' : '▼', d: STEP },
          { l: isVertical(sel) ? '▶▶' : '▼▼', d: STEP * 6 },
        ].map((b) => (
          <Pressable
            key={b.l}
            onPress={() => set(sel, lines[sel] + b.d)}
            accessibilityLabel={`Mover ${LINE_LABELS[sel]} ${b.d < 0 ? 'atrás' : 'adelante'}`}
            style={{
              flex: 1,
              paddingVertical: 10,
              borderRadius: radius.md,
              alignItems: 'center',
              backgroundColor: colors.surfaceAlt,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Text style={{ color: colors.text, fontWeight: '700' }}>{b.l}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
