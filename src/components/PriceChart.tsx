import { useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { Muted } from '@/components/ui';
import type { PricePoint } from '@/lib/history';
import { eur } from '@/lib/pricing';
import { colors, spacing } from '@/lib/theme';

const fmtDate = (d: string) => {
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y.slice(2)}`;
};

/** Gráfica de línea sencilla y ligera para el historial de precios. */
export function PriceChart({ points, estimated }: { points: PricePoint[]; estimated: boolean }) {
  const [width, setWidth] = useState(0);
  const height = 120;
  const pad = 8;
  if (points.length < 2) {
    return <Muted>Aún no hay suficientes datos para la gráfica. Se irá completando cada día que abras la app.</Muted>;
  }
  const prices = points.map((p) => p.p);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const t0 = Date.parse(points[0].d);
  const t1 = Date.parse(points[points.length - 1].d);
  const tspan = t1 - t0 || 1;
  const xy = points.map((p) => {
    const x = pad + ((Date.parse(p.d) - t0) / tspan) * (width - pad * 2);
    const y = pad + (1 - (p.p - min) / span) * (height - pad * 2);
    return [x, y] as const;
  });
  const first = prices[0];
  const last = prices[prices.length - 1];
  const up = last >= first;
  const color = up ? colors.positive : colors.negative;
  const change = ((last - first) / first) * 100;

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.xs }}>
        <Muted>Máx. {eur(max)}</Muted>
        <Text style={{ color, fontWeight: '700' }}>
          {up ? '▲' : '▼'} {Math.abs(change).toFixed(1).replace('.', ',')} %
        </Text>
      </View>
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Line x1={pad} x2={width - pad} y1={height - pad} y2={height - pad} stroke={colors.border} strokeWidth={1} />
          <Polyline
            points={xy.map(([x, y]) => `${x},${y}`).join(' ')}
            fill="none"
            stroke={color}
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <Circle cx={xy[xy.length - 1][0]} cy={xy[xy.length - 1][1]} r={4} fill={color} />
        </Svg>
      ) : (
        <View style={{ height }} />
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs }}>
        <Muted style={{ fontSize: 11 }}>{fmtDate(points[0].d)}</Muted>
        <Muted style={{ fontSize: 11 }}>Mín. {eur(min)}</Muted>
        <Muted style={{ fontSize: 11 }}>{fmtDate(points[points.length - 1].d)}</Muted>
      </View>
      {estimated ? (
        <Muted style={{ fontSize: 11, marginTop: spacing.xs }}>
          Incluye las medias de 30, 7 y 1 día de Cardmarket mientras se completa tu historial.
        </Muted>
      ) : null}
    </View>
  );
}
