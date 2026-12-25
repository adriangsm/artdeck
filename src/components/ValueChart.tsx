import { useState } from 'react';
import { Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { Muted } from '@/components/ui';
import type { PricePoint } from '@/lib/history';
import { eur } from '@/lib/pricing';
import { colors, spacing } from '@/lib/theme';

const fmtDate = (d: string) => {
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y.slice(2)}`;
};

/** Gráfica de área del valor de la colección; desliza el dedo para ver cada día. */
export function ValueChart({ points, height = 150 }: { points: PricePoint[]; height?: number }) {
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const padX = 4;
  const padY = 10;
  if (points.length < 2) {
    return <Muted>La gráfica se irá dibujando según pasen los días y añadas cartas.</Muted>;
  }
  const vals = points.map((p) => p.p);
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  if (max === min) {
    max += 1;
    min = Math.max(0, min - 1);
  }
  const span = max - min;
  const x = (i: number) => padX + (i / (points.length - 1)) * (width - padX * 2);
  const y = (v: number) => padY + (1 - (v - min) / span) * (height - padY * 2);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.p).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)},${height} L${x(0).toFixed(1)},${height} Z`;
  const touch = (e: GestureResponderEvent) => {
    if (!width) return;
    const lx = e.nativeEvent.locationX;
    const i = Math.round(((lx - padX) / (width - padX * 2)) * (points.length - 1));
    setActive(Math.max(0, Math.min(points.length - 1, i)));
  };
  const shown = active ?? points.length - 1;
  const pt = points[shown];

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.xs }}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{eur(pt.p)}</Text>
        <Muted>{active === null ? 'Cartas, hoy' : fmtDate(pt.d)}</Muted>
      </View>
      <View
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={touch}
        onResponderMove={touch}
        onResponderRelease={() => setActive(null)}
        onResponderTerminate={() => setActive(null)}
        accessibilityLabel={`Valor de la colección: de ${eur(points[0].p)} el ${fmtDate(points[0].d)} a ${eur(points[points.length - 1].p)} hoy`}
      >
        {width > 0 ? (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id="vc" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.accent} stopOpacity={0.35} />
                <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={area} fill="url(#vc)" />
            <Path d={line} fill="none" stroke={colors.accent} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {active !== null ? (
              <Line x1={x(shown)} x2={x(shown)} y1={0} y2={height} stroke={colors.textMuted} strokeWidth={1} strokeDasharray="3,3" />
            ) : null}
            <Circle cx={x(shown)} cy={y(pt.p)} r={5} fill={colors.accent} stroke={colors.surface} strokeWidth={2} />
          </Svg>
        ) : (
          <View style={{ height }} />
        )}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs }}>
        <Muted style={{ fontSize: 11 }}>{fmtDate(points[0].d)}</Muted>
        <Muted style={{ fontSize: 11 }}>
          Mín. {eur(min)} · Máx. {eur(max)}
        </Muted>
      </View>
    </View>
  );
}
