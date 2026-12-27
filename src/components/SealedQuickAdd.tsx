import { useState } from 'react';
import { View } from 'react-native';
import { parseAmount } from '@/components/NumberField';
import { Button, Card, Chip, ChipRow, Field } from '@/components/ui';
import { spacing } from '@/lib/theme';

/** Añadir rápido un producto sellado: lo tengo / lo quiero, cantidad y precio. */
export function QuickAdd({ price, onAdd }: { price?: number; onAdd: (wanted: boolean, qty: number, amount?: number) => void }) {
  const [wanted, setWanted] = useState(false);
  const [qty, setQty] = useState('1');
  const [amount, setAmount] = useState('');
  return (
    <Card style={{ marginTop: spacing.sm }}>
      <ChipRow>
        <Chip label="📦 Lo tengo" active={!wanted} onPress={() => setWanted(false)} />
        <Chip label="⭐ Lo quiero" active={wanted} onPress={() => setWanted(true)} />
      </ChipRow>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Field label="Cantidad" value={qty} onChangeText={setQty} keyboardType="number-pad" />
        </View>
        <View style={{ flex: 2 }}>
          <Field
            label={wanted ? 'Avísame si baja de (€/u)' : 'Pagado (€/u)'}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder={wanted && price ? `Ej.: ${Math.floor(price * 0.9)}` : 'Opcional'}
          />
        </View>
      </View>
      <Button
        label={wanted ? 'Añadir a «Quiero»' : 'Añadir a mi sellado'}
        onPress={() => onAdd(wanted, Math.max(1, Math.round(parseAmount(qty) ?? 1)), amount.trim() ? parseAmount(amount) : undefined)}
      />
    </Card>
  );
}

