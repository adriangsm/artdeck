import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, CardThumb, Chip, ChipRow, EmptyState, Muted, styles } from '@/components/ui';
import { numberKey } from '@/lib/cardSort';
import { collectionCsv, shareFile, shareText } from '@/lib/exportCsv';
import { estimatePrice, eur, round2 } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { languageLabel } from '@/lib/tcgdex';
import { colors, radius, spacing } from '@/lib/theme';
import type { CollectionItem } from '@/lib/types';
import { cardKey, useCardDetails } from '@/lib/useCardDetails';

type Sort = 'recientes' | 'valor' | 'nombre' | 'expansion';
type Filter = 'todas' | 'gradeadas' | 'cambio' | 'repetidas';
type View_ = 'lista' | 'carpeta';

const PAGE = 9; // una hoja de carpeta de 3×3

export default function CollectionScreen() {
  const { collection, sealed = [] } = useStore();
  const { details, loading } = useCardDetails(collection);
  const [sort, setSort] = useState<Sort>('recientes');
  const [filter, setFilter] = useState<Filter>('todas');
  const [binder, setBinder] = useState<string | null>(null);
  const [view, setView] = useState<View_>('lista');
  const [msg, setMsg] = useState<string | null>(null);

  const valueOf = (c: CollectionItem) => c.graded?.value ?? estimatePrice(details[cardKey(c.lang, c.cardId)], c.finish, c.condition);

  const totals = useMemo(() => {
    let value = 0;
    let invested = 0;
    let copies = 0;
    for (const c of collection) {
      copies += c.quantity;
      value += (valueOf(c) ?? 0) * c.quantity;
      invested += (c.purchasePrice ?? 0) * c.quantity;
    }
    return { value: round2(value), invested: round2(invested), copies };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collection, details]);

  const binders = useMemo(() => [...new Set(collection.map((c) => c.binder).filter((b): b is string => !!b))].sort(), [collection]);

  // Copias por carta (mismo número e idioma), para «Repetidas».
  const copiesOf = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of collection) m.set(cardKey(c.lang, c.cardId), (m.get(cardKey(c.lang, c.cardId)) ?? 0) + c.quantity);
    return m;
  }, [collection]);

  const shown = useMemo(() => {
    let list = collection.filter((c) => {
      if (binder && c.binder !== binder) return false;
      if (filter === 'gradeadas') return !!c.graded;
      if (filter === 'cambio') return !!c.forTrade;
      if (filter === 'repetidas') return (copiesOf.get(cardKey(c.lang, c.cardId)) ?? 0) > 1;
      return true;
    });
    list = [...list];
    if (sort === 'valor') list.sort((a, b) => (valueOf(b) ?? 0) - (valueOf(a) ?? 0));
    if (sort === 'nombre') list.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    if (sort === 'expansion' || view === 'carpeta') {
      list.sort((a, b) => {
        const x = numberKey(a.localId);
        const y = numberKey(b.localId);
        return a.setName.localeCompare(b.setName, 'es') || x[0] - y[0] || x[1] - y[1];
      });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collection, details, sort, filter, binder, copiesOf, view]);

  if (collection.length === 0) {
    return (
      <View style={styles.screen}>
        <EmptyState
          title="Tu colección está vacía"
          hint="Escanea una carta con la cámara o búscala en el Catálogo y pulsa «Añadir a mi colección»."
        />
        <View style={{ padding: spacing.lg }}>
          <Button label="📷 Escanear una carta" onPress={() => router.push('/escanear')} />
          <Button label="⇄ Compras y ventas" variant="secondary" onPress={() => router.push('/movimientos')} />
          <Button label="❤️ Lista de deseos" variant="secondary" onPress={() => router.push('/deseos')} />
          <Button
            label={`📦 Producto sellado${sealed.length ? ` (${sealed.length})` : ''}`}
            variant="secondary"
            onPress={() => router.push('/sellado')}
          />
        </View>
      </View>
    );
  }

  const pl = totals.value - totals.invested;

  const exportCsv = async () => {
    const r = await shareFile(`artdeck-coleccion-${new Date().toISOString().slice(0, 10)}.csv`, collectionCsv(shown, valueOf));
    if (r !== 'cancelled') flash('Archivo creado: ábrelo con Excel o Numbers.');
  };

  const shareTrades = async () => {
    const list = collection.filter((c) => c.forTrade);
    const lines = list.map(
      (c) =>
        `• ${c.name} — ${c.setName} ${c.localId} (${languageLabel(c.lang)}, ${c.graded ? `${c.graded.company} ${c.graded.grade}` : c.condition})${c.quantity > 1 ? ` x${c.quantity}` : ''}`,
    );
    const r = await shareText('Cartas para cambio', `Cartas para cambio:\n${lines.join('\n')}`);
    if (r === 'copied') flash('Lista copiada: pégala donde quieras.');
  };

  const flash = (t: string) => {
    setMsg(t);
    setTimeout(() => setMsg(null), 3000);
  };

  const header = (
    <View style={{ padding: spacing.lg }}>
      <Card>
        <Muted>Valor estimado {loading ? '(calculando…)' : ''}</Muted>
        <Text style={{ color: colors.text, fontSize: 30, fontWeight: '800' }}>{eur(totals.value)}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm }}>
          <Muted>{totals.copies} cartas</Muted>
          <Muted>Invertido {eur(totals.invested)}</Muted>
          {totals.invested > 0 ? (
            <Text style={{ color: pl >= 0 ? colors.positive : colors.negative, fontWeight: '700' }}>
              {pl >= 0 ? '+' : ''}
              {eur(round2(pl))}
            </Text>
          ) : null}
        </View>
      </Card>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button label="📷 Escanear" variant="secondary" onPress={() => router.push('/escanear')} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="⇄ Compras y ventas" variant="secondary" onPress={() => router.push('/movimientos')} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button
            label={`📦 Sellado${sealed.length ? ` (${sealed.length})` : ''}`}
            variant="secondary"
            onPress={() => router.push('/sellado')}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="❤️ Deseos" variant="secondary" onPress={() => router.push('/deseos')} />
        </View>
      </View>
      <Button label="⬇ Exportar a Excel" variant="secondary" onPress={exportCsv} />
      {msg ? <Text style={{ color: colors.positive, marginTop: spacing.xs }}>✓ {msg}</Text> : null}

      <View style={{ flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: 10, padding: 3, marginTop: spacing.md }}>
        {(['lista', 'carpeta'] as const).map((v) => (
          <Pressable
            key={v}
            onPress={() => setView(v)}
            style={{
              flex: 1,
              paddingVertical: 6,
              borderRadius: 8,
              alignItems: 'center',
              backgroundColor: view === v ? colors.accent : 'transparent',
            }}
          >
            <Text style={{ color: view === v ? '#111' : colors.text, fontWeight: '700' }}>{v === 'lista' ? 'Lista' : 'Vista carpeta'}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: spacing.md }} contentContainerStyle={{ gap: 6 }}>
        <Chip label="Todas" active={filter === 'todas'} onPress={() => setFilter('todas')} />
        <Chip label="Gradeadas" active={filter === 'gradeadas'} onPress={() => setFilter('gradeadas')} />
        <Chip label="Para cambio" active={filter === 'cambio'} onPress={() => setFilter('cambio')} />
        <Chip label="Repetidas" active={filter === 'repetidas'} onPress={() => setFilter('repetidas')} />
      </ScrollView>
      {binders.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 6 }}>
          <Chip label="Todas las carpetas" active={binder === null} onPress={() => setBinder(null)} />
          {binders.map((b) => (
            <Chip key={b} label={`📁 ${b}`} active={binder === b} onPress={() => setBinder(b)} />
          ))}
        </ScrollView>
      ) : null}
      {view === 'lista' ? (
        <View style={{ marginTop: 6 }}>
          <ChipRow>
            <Chip label="Recientes" active={sort === 'recientes'} onPress={() => setSort('recientes')} />
            <Chip label="Más valiosas" active={sort === 'valor'} onPress={() => setSort('valor')} />
            <Chip label="Nombre" active={sort === 'nombre'} onPress={() => setSort('nombre')} />
            <Chip label="Expansión" active={sort === 'expansion'} onPress={() => setSort('expansion')} />
          </ChipRow>
        </View>
      ) : null}
      {filter === 'cambio' && shown.length > 0 ? (
        <Button label="Compartir lista de cambio" variant="secondary" onPress={shareTrades} />
      ) : null}
      {filter === 'repetidas' && shown.length > 0 ? (
        <Muted style={{ marginTop: spacing.sm }}>Cartas de las que tienes más de una copia (mismo número e idioma).</Muted>
      ) : null}
      {shown.length === 0 ? (
        <Muted style={{ marginTop: spacing.lg, textAlign: 'center' }}>
          {filter === 'gradeadas'
            ? 'Ninguna marcada como gradeada. Toca una carta y elige la empresa y la nota.'
            : filter === 'cambio'
              ? 'Ninguna marcada para cambio. Toca una carta y activa «Para cambio o venta».'
              : 'No hay cartas con este filtro.'}
        </Muted>
      ) : null}
    </View>
  );

  if (view === 'carpeta') {
    const pages: CollectionItem[][] = [];
    for (let i = 0; i < shown.length; i += PAGE) pages.push(shown.slice(i, i + PAGE));
    return (
      <View style={styles.screen}>
        <FlatList
          contentContainerStyle={{ paddingBottom: 120 }}
          data={pages}
          keyExtractor={(_, i) => `p${i}`}
          ListHeaderComponent={header}
          renderItem={({ item: page, index }) => (
            <View style={{ marginHorizontal: spacing.lg, marginBottom: spacing.lg }}>
              <Muted style={{ marginBottom: 4 }}>Hoja {index + 1}</Muted>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  backgroundColor: colors.surface,
                  borderRadius: radius.md,
                  padding: spacing.xs,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                {Array.from({ length: PAGE }, (_, i) => page[i]).map((c, i) => (
                  <View key={c?.id ?? `vacia${i}`} style={{ width: '33.33%', padding: spacing.xs }}>
                    {c ? (
                      <Pressable onPress={() => router.push(`/pieza/${c.id}`)}>
                        <CardThumb image={c.image} width={100} name={c.name} number={c.localId} />
                        {c.graded ? (
                          <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700', textAlign: 'center' }}>
                            {c.graded.company} {c.graded.grade}
                          </Text>
                        ) : null}
                      </Pressable>
                    ) : (
                      <View
                        style={{
                          aspectRatio: 1 / 1.393,
                          borderRadius: 6,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderStyle: 'dashed',
                        }}
                      />
                    )}
                  </View>
                ))}
              </View>
            </View>
          )}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={{ paddingBottom: 120 }}
        data={shown}
        keyExtractor={(c) => c.id}
        ListHeaderComponent={header}
        renderItem={({ item }) => {
          const v = valueOf(item);
          return (
            <Pressable style={styles.row} onPress={() => router.push(`/pieza/${item.id}`)}>
              <CardThumb image={item.image} width={48} number={item.localId} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {item.name}
                </Text>
                <Muted>
                  {item.setName} · {item.localId} · {languageLabel(item.lang)}
                </Muted>
                <Muted>
                  {item.graded ? `${item.graded.company} ${item.graded.grade}` : item.condition} · {item.finish} · x{item.quantity}
                  {item.purchasePrice !== undefined ? ` · pagado ${eur(item.purchasePrice)}` : ''}
                </Muted>
                {item.pregrade || item.forTrade || item.binder ? (
                  <Muted style={{ color: colors.accent }}>
                    {[
                      item.pregrade ? `Pregradeo: PSA ${item.pregrade.grades.PSA?.replace(/\D*(\d+).*/, '$1') ?? '?'}` : null,
                      item.forTrade ? 'Para cambio' : null,
                      item.binder ? `📁 ${item.binder}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Muted>
                ) : null}
              </View>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{eur(v)}</Text>
            </Pressable>
          );
        }}
        ListFooterComponent={
          <Muted style={{ textAlign: 'center', padding: spacing.lg }}>Toca una carta para editarla, gradearla o quitarla.</Muted>
        }
      />
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
