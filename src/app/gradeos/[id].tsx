import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { CommitField, parseAmount } from '@/components/NumberField';
import { Button, Card, CardThumb, Chip, ChipRow, EmptyState, Field, Group, Muted, SectionTitle, styles } from '@/components/ui';
import { eur, round2 } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { fmtDate, submissionProgress } from '@/lib/submissions';
import { colors, spacing } from '@/lib/theme';
import { SUBMISSION_STATUSES, type SubmissionCard } from '@/lib/types';

const DAY_CHIPS = [10, 20, 45, 65, 120];

/** Un envío a gradear: estado, cartas, coste y, al volver, las notas (que pasan a tu colección). */
export default function SubmissionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { submissions = [], updateSubmission, removeSubmission, collection, updateCollectionItem } = useStore();
  const s = submissions.find((x) => x.id === id);
  const [q, setQ] = useState('');
  const [freeName, setFreeName] = useState('');
  const [saved, setSaved] = useState<string | null>(null);

  const matches = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    return collection
      .filter((c) => !s?.cards.some((x) => x.collectionId === c.id))
      .filter((c) => `${c.name} ${c.setName} ${c.localId}`.toLowerCase().includes(term))
      .slice(0, 8);
  }, [q, collection, s?.cards]);

  if (!s) return <EmptyState title="Este envío ya no existe" />;
  const p = submissionProgress(s);
  const setCards = (cards: SubmissionCard[]) => updateSubmission(s.id, { cards });
  const editCard = (i: number, patch: Partial<SubmissionCard>) => setCards(s.cards.map((c, k) => (k === i ? { ...c, ...patch } : c)));

  const saveGrades = () => {
    const share = s.cost !== undefined && s.cards.length ? round2(s.cost / s.cards.length) : undefined;
    let n = 0;
    for (const c of s.cards) {
      if (!c.collectionId || !c.grade) continue;
      const item = collection.find((x) => x.id === c.collectionId);
      if (!item) continue;
      updateCollectionItem(item.id, { graded: { ...(item.graded ?? {}), company: s.company, grade: c.grade, cert: c.cert, cost: share } });
      n++;
    }
    setSaved(n ? `Nota guardada en ${n} carta(s) de tu colección.` : 'No hay cartas de tu colección con nota para guardar.');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: `Envío a ${s.company}` }} />
      <Card>
        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 18 }}>
          {s.company}
          {s.service ? ` · ${s.service}` : ''}
        </Text>
        <Muted>
          Enviado el {fmtDate(s.sentDate)} · {p.elapsed} días hábiles
          {p.eta && s.status !== 'devuelto' ? ` · vuelta prevista ${fmtDate(p.eta)}` : ''}
        </Muted>
        {p.late ? <Text style={{ color: colors.negative, marginTop: 4 }}>Ya debería haber vuelto: mira el estado en la web de {s.company}.</Text> : null}
      </Card>

      <SectionTitle>Estado</SectionTitle>
      <ChipRow>
        {SUBMISSION_STATUSES.map((x) => (
          <Chip
            key={x.code}
            label={x.label}
            active={s.status === x.code}
            onPress={() =>
              updateSubmission(s.id, {
                status: x.code,
                returnedDate: x.code === 'devuelto' ? (s.returnedDate ?? new Date().toISOString()) : undefined,
                sentDate: x.code === 'enviado' && s.status === 'preparando' ? new Date().toISOString() : s.sentDate,
              })
            }
          />
        ))}
      </ChipRow>

      <Group title="Datos del envío" summary={[s.service, s.cost !== undefined ? `${String(s.cost).replace('.', ',')} €` : null, s.tracking ? 'con seguimiento' : null, s.expectedDays ? `${s.expectedDays} días hábiles` : null].filter(Boolean).join(' · ') || 'Servicio, coste, seguimiento y plazo'}>
        <CommitField
          label="Servicio (opcional)"
          value={s.service}
          onCommit={(t) => updateSubmission(s.id, { service: t.slice(0, 60) || undefined })}
          placeholder="Ej.: Value, Regular, Express"
        />
        <CommitField
          label="Coste total: tarifas, envío y seguro (€)"
          value={s.cost}
          numeric
          onCommit={(t) => updateSubmission(s.id, { cost: t ? parseAmount(t) : undefined })}
          placeholder="Ej.: 85"
        />
        <CommitField
          label="Número de seguimiento (opcional)"
          value={s.tracking}
          onCommit={(t) => updateSubmission(s.id, { tracking: t.slice(0, 80) || undefined })}
        />
        <Muted>Días hábiles que dice tardar {s.company} (míralo en su web; cambia a menudo):</Muted>
        <ChipRow>
          {DAY_CHIPS.map((d) => (
            <Chip key={d} label={`${d} días`} active={s.expectedDays === d} onPress={() => updateSubmission(s.id, { expectedDays: d })} />
          ))}
        </ChipRow>
      </Group>

      <SectionTitle>Cartas ({s.cards.length})</SectionTitle>
      <Field label="Añadir de tu colección" value={q} onChangeText={setQ} placeholder="Busca por nombre" />
      {matches.map((c) => (
        <Pressable
          key={c.id}
          onPress={() => {
            setCards([...s.cards, { collectionId: c.id, name: `${c.name} · ${c.setName} ${c.localId}`, image: c.image }]);
            setQ('');
          }}
          style={[styles.row, { paddingHorizontal: 0 }]}
        >
          <CardThumb image={c.image} width={36} />
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{c.name}</Text>
            <Muted>
              {c.setName} · {c.localId}
            </Muted>
          </View>
          <Text style={{ color: colors.accent, fontWeight: '700' }}>+ Añadir</Text>
        </Pressable>
      ))}
      <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field label="…o escribe una que no está" value={freeName} onChangeText={setFreeName} placeholder="Nombre de la carta" />
        </View>
        <View style={{ marginBottom: spacing.md }}>
          <Button
            label="Añadir"
            variant="secondary"
            onPress={() => {
              if (!freeName.trim()) return;
              setCards([...s.cards, { name: freeName.trim().slice(0, 200) }]);
              setFreeName('');
            }}
          />
        </View>
      </View>

      {s.cards.map((c, i) => (
        <Card key={`${c.collectionId ?? c.name}-${i}`} style={{ marginTop: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <CardThumb image={c.image} width={36} />
            <Text style={[styles.rowTitle, { flex: 1 }]}>{c.name}</Text>
            <Pressable onPress={() => setCards(s.cards.filter((_, k) => k !== i))} accessibilityLabel={`Quitar ${c.name}`} hitSlop={8}>
              <Text style={{ color: colors.textMuted, fontSize: 18 }}>✕</Text>
            </Pressable>
          </View>
          {s.status === 'devuelto' || s.status === 'calificando' ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <CommitField label="Nota" value={c.grade} placeholder="10" onCommit={(t) => editCard(i, { grade: t.slice(0, 10) || undefined })} />
              </View>
              <View style={{ flex: 2 }}>
                <CommitField label="Nº de certificado" value={c.cert} onCommit={(t) => editCard(i, { cert: t.slice(0, 40) || undefined })} />
              </View>
            </View>
          ) : (
            <CommitField
              label="Valor declarado (€, opcional)"
              value={c.declared}
              numeric
              onCommit={(t) => editCard(i, { declared: t ? parseAmount(t) : undefined })}
            />
          )}
        </Card>
      ))}
      {s.cards.length && s.cost !== undefined ? <Muted style={{ marginTop: spacing.sm }}>Sale a {eur(round2(s.cost / s.cards.length))} por carta.</Muted> : null}

      {s.status === 'devuelto' && s.cards.some((c) => c.collectionId && c.grade) ? (
        <View style={{ marginTop: spacing.lg }}>
          <Button label="Guardar las notas en mi colección" onPress={saveGrades} />
          {saved ? <Text style={{ color: colors.positive, marginTop: spacing.sm }}>✓ {saved}</Text> : null}
        </View>
      ) : null}

      <View style={{ marginTop: spacing.xl }}>
        <Button
          label="Borrar este envío"
          variant="secondary"
          onPress={() => {
            removeSubmission(s.id);
            router.back();
          }}
        />
      </View>
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
