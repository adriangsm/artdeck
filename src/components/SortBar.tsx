import { ScrollView, Text, View } from 'react-native';
import { Chip } from '@/components/ui';
import { colors, spacing } from '@/lib/theme';

/** Fila de opciones (ordenar o filtrar) que se desliza en horizontal. */
export function OptionBar<K extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.xs }}>
      <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700', width: 58 }}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {options.map((o) => (
          <Chip key={o.key} label={o.label} active={o.key === value} onPress={() => onChange(o.key)} />
        ))}
      </ScrollView>
    </View>
  );
}
