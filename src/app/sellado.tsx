import { Stack } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, ChipRow, Field, Muted, SectionTitle, styles } from '@/components/ui';
import { sealedCsv, shareFile } from '@/lib/exportCsv';
import { eur, round2 } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { LANGUAGES, languageLabel } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';
import { SEALED_KINDS, type Game, type SealedItem, type SealedKind } from '@/lib/types';

function parseNum(s: string): number | undefined {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

const fmt = (n?: number) => (n !== undefined ? String(n).replace('.', ',') : '');

interface Draft {
  id?: string;
  name: string;
  kind: SealedKind;
  game: Game;
  lang: string;
  qty: string;
  paid: string;
  value: string;
  notes: string;
}

const EMPTY: Draft = { name: '', kind: 'etb', game: 'pokemon', lang: 'es', qty: '1', paid: '', value: '', notes: '' };

/** Producto sellado: ETB, cajas, sobres… No hay precios gratuitos de sellado, así que el valor lo pones tú. */
export default function SealedScreen() {
  const { sealed = [], addSealed, updateSealed, removeSealed } = useStore();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const value = round2(sealed.reduce((n, s) => n + (s.marketPrice ?? s.purchasePrice ?? 0) * s.quantity, 0));
  const invested = round2(sealed.reduce((n, s) => n + (s.purchasePrice ?? 0) * s.quantity, 0));
  const pl = round2(value - invested);

  const edit = (s: SealedItem) =>
    setDraft({
      id: s.id,
      name: s.name,
      kind: s.kind,
      game: s.game,
      lang: s.lang,
      qty: String(s.quantity),
      paid: fmt(s.purchasePrice),
      value: fmt(s.marketPrice),
      notes: s.notes ?? '',
    });

  const save = () => {
    if (!draft || !draft.name.trim()) return;
    const prev = draft.id ? sealed.find((s) => s.id === draft.id) : undefined;
    const marketPrice = draft.value.trim() ? parseNum(draft.value) : undefined;
    const item = {
      name: draft.name.trim().slice(0, 200),
      kind: draft.kind,
      game: draft.game,
      lang: draft.lang,
      quantity: Math.max(1, Math.round(parseNum(draft.qty) ?? 1)),
      purchasePrice: draft.paid.trim() ? parseNum(draft.paid) : undefined,
      marketPrice,
      priceDate: marketPrice !== undefined && marketPrice !== prev?.marketPrice ? new Date().toISOString() : prev?.priceDate,
      notes: draft.notes.trim() ? draft.notes.trim().slice(0, 1000) : undefined,
    };
    if (draft.id) updateSealed(draft.id, item);
    else addSealed(item);
    setDraft(null);
  };

  const remove = (id: string, name: string) => {
    // eslint-disable-next-line no-alert
    if (Platform.OS === 'web' && !globalThis.confirm?.(`¿Quitar ${name}?`)) return;
    removeSealed(id);
    setDraft(null);
  };

  const exportCsv = async () => {
    const r = await shareFile(`artdeck-sellado-${new Date().toISOString().slice(0, 10)}.csv`, sealedCsv(sealed));
    if (r !== 'cancelled') setMsg('Archivo creado: ábrelo con Excel o Numbers.');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'Producto sellado' }} />
      <Card>
        <Muted>Valor de tu sellado</Muted>
        <Text style={{ color: colors.text, fontSize: 28, fontWeight: '800' }}>{eur(value)}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm }}>
          <Muted>{sealed.reduce((n, s) => n + s.quantity, 0)} productos</Muted>
          <Muted>Invertido {eur(invested)}</Muted>
          {invested > 0 ? (
            <Text style={{ color: pl >= 0 ? colors.positive : colors.negative, fontWeight: '700' }}>
              {pl >= 0 ? '+' : ''}
              {eur(pl)}
            </Text>
          ) : null}
        </View>
        <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>
          No existe una fuente gratuita de precios de sellado: pon tú el valor actual (por ejemplo, mirando Cardmarket) y la fecha queda
          guardada. Sin valor, se cuenta lo que pagaste.
        </Muted>
      </Card>

      {draft ? (
        <Card style={{ marginTop: spacing.md }}>
          <SectionTitle>{draft.id ? 'Editar producto' : 'Nuevo producto'}</SectionTitle>
          <Field
            label="Nombre"
            value={draft.name}
            onChangeText={(t) => setDraft({ ...draft, name: t })}
            placeholder="Ej.: ETB Evoluciones Prismáticas"
            maxLength={200}
          />
          <Text style={styles.label}>Tipo</Text>
          <ChipRow>
            {SEALED_KINDS.map((k) => (
              <Chip key={k.code} label={k.label} active={draft.kind === k.code} onPress={() => setDraft({ ...draft, kind: k.code })} />
            ))}
          </ChipRow>
          <Text style={[styles.label, { marginTop: spacing.md }]}>Juego</Text>
          <ChipRow>
            <Chip label="Pokémon" active={draft.game === 'pokemon'} onPress={() => setDraft({ ...draft, game: 'pokemon' })} />
            <Chip label="One Piece" active={draft.game === 'onepiece'} onPress={() => setDraft({ ...draft, game: 'onepiece' })} />
          </ChipRow>
          <Text style={[styles.label, { marginTop: spacing.md }]}>Idioma</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {LANGUAGES.map((l) => (
              <Chip
                key={l.code}
                label={l.code === 'pt-br' ? 'PT' : l.code.toUpperCase()}
                active={draft.lang === l.code}
                onPress={() => setDraft({ ...draft, lang: l.code })}
              />
            ))}
          </ScrollView>
          <View style={{ height: spacing.md }} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Field label="Cantidad" value={draft.qty} onChangeText={(t) => setDraft({ ...draft, qty: t })} keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Pagado (€/u)"
                value={draft.paid}
                onChangeText={(t) => setDraft({ ...draft, paid: t })}
                keyboardType="decimal-pad"
                placeholder="Opcional"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Vale hoy (€/u)"
                value={draft.value}
                onChangeText={(t) => setDraft({ ...draft, value: t })}
                keyboardType="decimal-pad"
                placeholder="Opcional"
              />
            </View>
          </View>
          <Field
            label="Notas"
            value={draft.notes}
            onChangeText={(t) => setDraft({ ...draft, notes: t })}
            placeholder="Opcional"
            maxLength={1000}
          />
          <Button label="Guardar" onPress={save} disabled={!draft.name.trim()} />
          {draft.id ? <Button label="Quitar" variant="danger" onPress={() => remove(draft.id!, draft.name)} /> : null}
          <Button label="Cancelar" variant="secondary" onPress={() => setDraft(null)} />
        </Card>
      ) : (
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Button label="+ Añadir producto" onPress={() => setDraft({ ...EMPTY })} />
          </View>
          {sealed.length > 0 ? (
            <View style={{ flex: 1 }}>
              <Button label="Exportar a Excel" variant="secondary" onPress={exportCsv} />
            </View>
          ) : null}
        </View>
      )}
      {msg ? <Text style={{ color: colors.positive, marginTop: spacing.sm }}>✓ {msg}</Text> : null}

      {sealed.length === 0 && !draft ? (
        <Muted style={{ textAlign: 'center', marginTop: spacing.xl }}>Aún no has añadido producto sellado.</Muted>
      ) : null}
      {sealed.map((s) => {
        const unit = s.marketPrice ?? s.purchasePrice;
        const diff = s.marketPrice !== undefined && s.purchasePrice !== undefined ? s.marketPrice - s.purchasePrice : undefined;
        return (
          <Pressable key={s.id} onPress={() => edit(s)} style={[styles.row, { paddingHorizontal: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={2}>
                {s.name}
              </Text>
              <Muted>
                {SEALED_KINDS.find((k) => k.code === s.kind)?.label} · {s.game === 'onepiece' ? 'One Piece' : 'Pokémon'} ·{' '}
                {languageLabel(s.lang)} · x{s.quantity}
              </Muted>
              <Muted style={{ fontSize: 11 }}>
                {s.purchasePrice !== undefined ? `Pagado ${eur(s.purchasePrice)}` : 'Sin precio de compra'}
                {s.priceDate ? ` · valor del ${s.priceDate.slice(0, 10)}` : s.marketPrice === undefined ? ' · sin valor actual' : ''}
              </Muted>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{eur(unit !== undefined ? unit * s.quantity : undefined)}</Text>
              {diff !== undefined && s.purchasePrice ? (
                <Text style={{ color: diff >= 0 ? colors.positive : colors.negative, fontSize: 12, fontWeight: '600' }}>
                  {diff >= 0 ? '+' : ''}
                  {Math.round((diff / s.purchasePrice) * 100)} %
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
