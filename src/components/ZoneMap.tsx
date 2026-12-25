import { Text, View } from 'react-native';
import { Muted } from '@/components/ui';
import type { AiGrade, AiZone } from '@/lib/ai';
import { colors, radius, spacing } from '@/lib/theme';

const POS: Record<string, { x: number; y: number }> = {
  esquina_sup_izq: { x: 0.06, y: 0.05 },
  esquina_sup_der: { x: 0.94, y: 0.05 },
  esquina_inf_izq: { x: 0.06, y: 0.95 },
  esquina_inf_der: { x: 0.94, y: 0.95 },
  borde_sup: { x: 0.5, y: 0.02 },
  borde_inf: { x: 0.5, y: 0.98 },
  borde_izq: { x: 0.02, y: 0.5 },
  borde_der: { x: 0.98, y: 0.5 },
  superficie: { x: 0.5, y: 0.5 },
};

export const ZONE_TEXT: Record<string, string> = {
  esquina_sup_izq: 'esquina superior izquierda',
  esquina_sup_der: 'esquina superior derecha',
  esquina_inf_izq: 'esquina inferior izquierda',
  esquina_inf_der: 'esquina inferior derecha',
  borde_sup: 'borde superior',
  borde_inf: 'borde inferior',
  borde_izq: 'borde izquierdo',
  borde_der: 'borde derecho',
  superficie: 'superficie',
};

export function zoneText(z: AiZone): string {
  const [side, ...rest] = z.split('_');
  return `${side === 'anverso' ? 'Anverso' : 'Reverso'}, ${ZONE_TEXT[rest.join('_')] ?? rest.join(' ')}`;
}

const tone = (n: number) => (n >= 9.5 ? colors.positive : n >= 9 ? colors.accent : colors.negative);

/** Dibujo de la carta por delante y por detrás con los defectos marcados por zona. */
export function ZoneMap({ zones }: { zones: NonNullable<AiGrade['zonas']> }) {
  if (!zones.length) return null;
  const numbered = zones.map((z, i) => ({ ...z, n: i + 1 }));
  const side = (s: 'anverso' | 'reverso') => (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <View
        style={{
          width: '80%',
          aspectRatio: 63 / 88,
          borderRadius: radius.sm,
          borderWidth: 2,
          borderColor: colors.border,
          backgroundColor: s === 'anverso' ? colors.surfaceAlt : '#1d2a4a',
        }}
      >
        {numbered
          .filter((z) => z.zona.startsWith(s))
          .map((z) => {
            const p = POS[z.zona.slice(s.length + 1)];
            if (!p) return null;
            return (
              <View
                key={z.n}
                style={{
                  position: 'absolute',
                  left: `${p.x * 100}%`,
                  top: `${p.y * 100}%`,
                  width: 22,
                  height: 22,
                  marginLeft: -11,
                  marginTop: -11,
                  borderRadius: 11,
                  backgroundColor: tone(z.nota),
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: '#111', fontWeight: '800', fontSize: 11 }}>{z.n}</Text>
              </View>
            );
          })}
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>{s === 'anverso' ? 'Anverso' : 'Reverso'}</Text>
    </View>
  );
  return (
    <View style={{ marginTop: spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {side('anverso')}
        {side('reverso')}
      </View>
      {numbered.map((z) => (
        <Muted key={z.n} style={{ marginTop: 4 }}>
          <Text style={{ color: tone(z.nota), fontWeight: '800' }}>
            {z.n} · {z.nota}
          </Text>{' '}
          {zoneText(z.zona)}
          {z.defecto ? `: ${z.defecto}` : ''}
        </Muted>
      ))}
    </View>
  );
}
