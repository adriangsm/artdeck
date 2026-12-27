import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, Switch, Text, View } from 'react-native';
import { Button, Card, CardThumb, Chip, ChipRow, EmptyState, Field, Muted, SectionTitle, styles } from '@/components/ui';
import { marketByLanguageAndGrade, ServerError } from '@/lib/marketData';
import { isOnePiece, usdPerEur } from '@/lib/onepiece';
import { eur } from '@/lib/pricing';
import { NumberField, parseAmount } from '@/components/NumberField';
import { useStore } from '@/lib/store';
import { languageLabel } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';
import { CONDITIONS, FINISHES, GRADING_COMPANIES, type CollectionItem } from '@/lib/types';

const GRADES = ['10', '9.5', '9', '8.5', '8', '7', '6', '5', '4', '3', '2', '1'];

function parseNum(s: string): number | undefined {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function confirmDelete(msg: string): boolean {
  // eslint-disable-next-line no-alert
  return Platform.OS === 'web' ? !!globalThis.confirm?.(msg) : true;
}

/** Editar una carta de tu colección: estado, cantidad, carpeta, para cambio y si está gradeada. */
export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { collection, updateCollectionItem, removeFromCollection, settings } = useStore();
  const item = collection.find((c) => c.id === id);
  const [qty, setQty] = useState('');
  const [paid, setPaid] = useState('');
  const [notes, setNotes] = useState('');
  const [binder, setBinder] = useState('');
  const [cert, setCert] = useState('');
  const [valueState, setValueState] = useState<{ loading?: boolean; msg?: string; error?: boolean }>({});
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    setQty(String(item.quantity));
    setPaid(item.purchasePrice !== undefined ? String(item.purchasePrice).replace('.', ',') : '');
    setNotes(item.notes ?? '');
    setBinder(item.binder ?? '');
    setCert(item.graded?.cert ?? '');
    // Solo al abrir esta carta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  if (!item) return <EmptyState title="Esta carta ya no está en tu colección" />;

  const patch = (p: Partial<CollectionItem>) => updateCollectionItem(item.id, p);
  const binders = [...new Set(collection.map((c) => c.binder).filter((b): b is string => !!b))].sort();

  const saveTexts = () => {
    const q = Math.max(1, Math.round(parseNum(qty) ?? item.quantity));
    const cleanCert = cert
      .trim()
      .replace(/[^A-Za-z0-9-]/g, '')
      .slice(0, 20);
    patch({
      quantity: q,
      purchasePrice: paid.trim() ? parseNum(paid) : undefined,
      notes: notes.trim() ? notes.trim().slice(0, 1000) : undefined,
      binder: binder.trim() ? binder.trim().slice(0, 60) : undefined,
      graded: item.graded ? { ...item.graded, cert: cleanCert || undefined } : undefined,
    });
    setQty(String(q));
    setSavedMsg('Cambios guardados');
    setTimeout(() => setSavedMsg(null), 2000);
  };

  const refreshValue = async () => {
    if (!item.graded) return;
    setValueState({ loading: true });
    try {
      const [rows, rate] = await Promise.all([marketByLanguageAndGrade(item.lang, item.cardId), usdPerEur()]);
      const row =
        (item.lang === 'ja' && rows.find((r) => r.language === 'Japonés')) || rows.find((r) => r.language === 'Inglés') || rows[0];
      const g = row?.graded.find((x) => x.grader === item.graded!.company && x.grade === item.graded!.grade);
      if (!g) {
        setValueState({ msg: `No hay ventas recientes de ${item.graded.company} ${item.graded.grade} para esta carta.`, error: true });
        return;
      }
      const value = Math.round((g.price / rate) * 100) / 100;
      patch({ graded: { ...item.graded, value, valueDate: new Date().toISOString() } });
      setValueState({ msg: `Actualizado: ${eur(value)}${g.sales ? ` (media de ${g.sales} ventas)` : ''}.` });
    } catch (e) {
      setValueState({ msg: e instanceof ServerError ? e.message : 'No se pudo consultar ahora.', error: true });
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'En tu colección' }} />
      <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
        <CardThumb image={item.image} width={70} number={item.localId} name={item.name} />
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>{item.name}</Text>
          <Muted>
            {item.setName} · {item.localId} · {languageLabel(item.lang)}
          </Muted>
          <Text
            onPress={() => router.push(`/card/${item.lang}/${item.cardId}`)}
            style={{ color: colors.accent, fontWeight: '600', marginTop: 4 }}
          >
            Ver ficha y precios →
          </Text>
        </View>
      </View>

      <SectionTitle>Estado</SectionTitle>
      <ChipRow>
        {CONDITIONS.map((c) => (
          <Chip key={c.code} label={c.code} active={item.condition === c.code} onPress={() => patch({ condition: c.code })} />
        ))}
      </ChipRow>
      {!isOnePiece(item.cardId) ? (
        <>
          <SectionTitle>Acabado</SectionTitle>
          <ChipRow>
            {FINISHES.map((f) => (
              <Chip key={f.code} label={f.label} active={item.finish === f.code} onPress={() => patch({ finish: f.code })} />
            ))}
          </ChipRow>
        </>
      ) : null}

      <SectionTitle>Datos</SectionTitle>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Field label="Cantidad" value={qty} onChangeText={setQty} keyboardType="number-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Pagado por unidad (€)" value={paid} onChangeText={setPaid} keyboardType="decimal-pad" placeholder="Opcional" />
        </View>
      </View>
      <Field label="Carpeta (binder)" value={binder} onChangeText={setBinder} placeholder="Ej.: Carpeta roja, Favoritas…" maxLength={60} />
      {binders.length > 0 ? (
        <View style={{ marginTop: -spacing.sm, marginBottom: spacing.md }}>
          <ChipRow>
            {binders.map((b) => (
              <Chip key={b} label={b} active={binder === b} onPress={() => setBinder(b)} />
            ))}
          </ChipRow>
        </View>
      ) : null}
      <Field label="Notas" value={notes} onChangeText={setNotes} placeholder="Opcional" multiline maxLength={1000} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>Para cambio o venta</Text>
          <Muted>Aparece en «Para cambio» y en la lista que puedes compartir.</Muted>
        </View>
        <Switch value={!!item.forTrade} onValueChange={(v) => patch({ forTrade: v || undefined })} />
      </View>

      <SectionTitle>Gradeada</SectionTitle>
      <ChipRow>
        <Chip label="No" active={!item.graded} onPress={() => patch({ graded: undefined })} />
        {GRADING_COMPANIES.map((c) => (
          <Chip
            key={c}
            label={c}
            active={item.graded?.company === c}
            onPress={() => patch({ graded: { company: c, grade: item.graded?.grade ?? '10', cert: item.graded?.cert } })}
          />
        ))}
      </ChipRow>
      {item.graded ? (
        <Card style={{ marginTop: spacing.sm }}>
          <Text style={styles.label}>Nota</Text>
          <ChipRow>
            {GRADES.map((g) => (
              <Chip
                key={g}
                label={g}
                active={item.graded?.grade === g}
                onPress={() => patch({ graded: { ...item.graded!, grade: g, value: undefined, valueDate: undefined } })}
              />
            ))}
          </ChipRow>
          <View style={{ height: spacing.md }} />
          <Field
            label="Nº de certificado"
            value={cert}
            onChangeText={setCert}
            placeholder="Opcional"
            autoCapitalize="none"
            maxLength={20}
          />
          {item.graded.company === 'PSA' && cert.trim() ? (
            <Text
              onPress={() => Linking.openURL(`https://www.psacard.com/cert/${encodeURIComponent(cert.trim())}`)}
              style={{ color: colors.accent, fontWeight: '600', marginTop: -spacing.sm, marginBottom: spacing.md }}
            >
              Comprobar el certificado en la web de PSA →
            </Text>
          ) : null}
          <NumberField
            label="Lo que te costó gradearla (€, con envío)"
            value={item.graded.cost}
            onCommit={(t) => patch({ graded: { ...item.graded!, cost: parseAmount(t) } })}
            placeholder="Opcional, para tus ganancias reales"
          />
          <Text style={{ color: colors.text, fontWeight: '700' }}>
            Valor: {item.graded.value !== undefined ? eur(item.graded.value) : 'sin actualizar'}
          </Text>
          {item.graded.valueDate ? <Muted style={{ fontSize: 11 }}>Actualizado el {item.graded.valueDate.slice(0, 10)}</Muted> : null}
          {settings.priceServer && !isOnePiece(item.cardId) ? (
            valueState.loading ? (
              <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.sm }} />
            ) : (
              <Button label="Actualizar valor con ventas reales" variant="secondary" onPress={refreshValue} />
            )
          ) : (
            <Muted style={{ marginTop: spacing.sm }}>
              {isOnePiece(item.cardId)
                ? 'No hay precios de gradeadas de One Piece: el valor se calcula como carta sin gradear.'
                : 'Configura tu servidor de precios en Ajustes para obtener el valor de la nota.'}
            </Muted>
          )}
          {valueState.msg ? (
            <Text style={{ color: valueState.error ? colors.negative : colors.positive, marginTop: spacing.xs }}>{valueState.msg}</Text>
          ) : null}
          <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>
            Con valor actualizado, la colección y el Mercado usan este precio en lugar del de la carta sin gradear.
          </Muted>
        </Card>
      ) : null}

      <Button label="Guardar cambios" onPress={saveTexts} />
      {savedMsg ? <Text style={{ color: colors.positive, textAlign: 'center' }}>✓ {savedMsg}</Text> : null}
      <Button
        label="Pregradear esta carta"
        variant="secondary"
        onPress={() =>
          router.push({
            pathname: '/pregradeo',
            params: {
              lang: item.lang,
              cardId: item.cardId,
              name: item.name,
              itemId: item.id,
              ...(item.image ? { image: item.image } : {}),
            },
          })
        }
      />
      <Button
        label="📝 Crear anuncio para vender"
        variant="secondary"
        onPress={() => router.push({ pathname: '/anuncio', params: { id: item.id } })}
      />
      <Button
        label="Quitar de mi colección"
        variant="danger"
        onPress={() => {
          if (!confirmDelete(`¿Quitar ${item.name} de tu colección?`)) return;
          removeFromCollection(item.id);
          if (router.canGoBack()) router.back();
          else router.replace('/coleccion');
        }}
      />
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
