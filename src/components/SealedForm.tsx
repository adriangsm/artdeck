import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, ChipRow, Field, SectionTitle, styles } from '@/components/ui';
import { parseAmount } from '@/components/NumberField';
import { LANGUAGES } from '@/lib/tcgdex';
import { spacing } from '@/lib/theme';
import { SEALED_KINDS, type Game, type SealedItem, type SealedKind } from '@/lib/types';

const fmt = (n?: number) => (n !== undefined ? String(n).replace('.', ',') : '');

export type SealedDraft = Omit<SealedItem, 'id' | 'addedAt'>;

/** Formulario de producto sellado (nuevo a mano o edición). Si está enlazado a TCGplayer, el valor es automático. */
export function SealedForm({
  initial,
  onSave,
  onCancel,
  onRemove,
}: {
  initial?: SealedItem;
  onSave: (item: SealedDraft) => void;
  onCancel: () => void;
  onRemove?: () => void;
}) {
  const auto = !!initial?.tcg;
  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<SealedKind>(initial?.kind ?? 'etb');
  const [game, setGame] = useState<Game>(initial?.game ?? 'pokemon');
  const [lang, setLang] = useState(initial?.lang ?? 'es');
  const [qty, setQty] = useState(String(initial?.quantity ?? 1));
  const [paid, setPaid] = useState(fmt(initial?.purchasePrice));
  const [value, setValue] = useState(auto ? '' : fmt(initial?.marketPrice));
  const [wanted, setWanted] = useState(initial?.wanted === true);
  const [target, setTarget] = useState(fmt(initial?.target));
  const [notes, setNotes] = useState(initial?.notes ?? '');

  const save = () => {
    if (!name.trim()) return;
    const manualValue = !auto && value.trim() ? parseAmount(value) : undefined;
    onSave({
      ...(initial ?? {}),
      name: name.trim().slice(0, 200),
      kind,
      game,
      lang,
      quantity: Math.max(1, Math.round(parseAmount(qty) ?? 1)),
      purchasePrice: !wanted && paid.trim() ? parseAmount(paid) : undefined,
      marketPrice: auto ? initial?.marketPrice : manualValue,
      priceSource: auto ? (initial?.priceSource ?? 'tcgplayer') : manualValue !== undefined ? 'manual' : undefined,
      priceDate: auto
        ? initial?.priceDate
        : manualValue !== undefined && manualValue !== initial?.marketPrice
          ? new Date().toISOString()
          : initial?.priceDate,
      wanted: wanted || undefined,
      target: wanted && target.trim() ? parseAmount(target) : undefined,
      notes: notes.trim() ? notes.trim().slice(0, 1000) : undefined,
    });
  };

  return (
    <Card style={{ marginTop: spacing.md }}>
      <SectionTitle>{initial ? 'Editar producto' : 'Nuevo producto (a mano)'}</SectionTitle>
      <ChipRow>
        <Chip label="📦 Lo tengo" active={!wanted} onPress={() => setWanted(false)} />
        <Chip label="⭐ Lo quiero" active={wanted} onPress={() => setWanted(true)} />
      </ChipRow>
      <View style={{ height: spacing.md }} />
      <Field label="Nombre" value={name} onChangeText={setName} placeholder="Ej.: ETB Evoluciones Prismáticas" maxLength={200} />
      <Text style={styles.label}>Tipo</Text>
      <ChipRow>
        {SEALED_KINDS.map((k) => (
          <Chip key={k.code} label={k.label} active={kind === k.code} onPress={() => setKind(k.code)} />
        ))}
      </ChipRow>
      {!auto ? (
        <>
          <Text style={[styles.label, { marginTop: spacing.md }]}>Juego</Text>
          <ChipRow>
            <Chip label="Pokémon" active={game === 'pokemon'} onPress={() => setGame('pokemon')} />
            <Chip label="One Piece" active={game === 'onepiece'} onPress={() => setGame('onepiece')} />
          </ChipRow>
        </>
      ) : null}
      <Text style={[styles.label, { marginTop: spacing.md }]}>Idioma</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {LANGUAGES.map((l) => (
          <Chip
            key={l.code}
            label={l.code === 'pt-br' ? 'PT' : l.code.toUpperCase()}
            active={lang === l.code}
            onPress={() => setLang(l.code)}
          />
        ))}
      </ScrollView>
      <View style={{ height: spacing.md }} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Field label="Cantidad" value={qty} onChangeText={setQty} keyboardType="number-pad" />
        </View>
        {wanted ? (
          <View style={{ flex: 2 }}>
            <Field
              label="Avísame si baja de (€/u)"
              value={target}
              onChangeText={setTarget}
              keyboardType="decimal-pad"
              placeholder="Opcional"
            />
          </View>
        ) : (
          <>
            <View style={{ flex: 1 }}>
              <Field label="Pagado (€/u)" value={paid} onChangeText={setPaid} keyboardType="decimal-pad" placeholder="Opcional" />
            </View>
            {!auto ? (
              <View style={{ flex: 1 }}>
                <Field label="Vale hoy (€/u)" value={value} onChangeText={setValue} keyboardType="decimal-pad" placeholder="Opcional" />
              </View>
            ) : null}
          </>
        )}
      </View>
      <Field label="Notas" value={notes} onChangeText={setNotes} placeholder="Opcional" maxLength={1000} />
      <Button label="Guardar" onPress={save} disabled={!name.trim()} />
      {onRemove ? <Button label="Quitar" variant="danger" onPress={onRemove} /> : null}
      <Button label="Cancelar" variant="secondary" onPress={onCancel} />
    </Card>
  );
}
