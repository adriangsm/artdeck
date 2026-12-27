import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, ChipRow, EmptyState, Muted, SectionTitle, styles } from '@/components/ui';
import { eur, round2 } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { fmtDate, submissionProgress } from '@/lib/submissions';
import { colors, radius, spacing } from '@/lib/theme';
import { GRADING_COMPANIES, SUBMISSION_STATUSES, type Submission } from '@/lib/types';

/** Gradeos enviados: qué tienes fuera, en qué empresa, cuánto llevan y cuánto te han costado. */
export default function SubmissionsScreen() {
  const { submissions = [], addSubmission } = useStore();
  const [company, setCompany] = useState<string | null>(null);
  const active = submissions.filter((s) => s.status !== 'devuelto');
  const done = submissions.filter((s) => s.status === 'devuelto');
  const cardsOut = active.reduce((n, s) => n + s.cards.length, 0);
  const spent = round2(submissions.reduce((n, s) => n + (s.cost ?? 0), 0));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: 'Gradeos enviados' }} />
      {submissions.length ? (
        <Card>
          <Muted>Ahora mismo fuera</Muted>
          <Text style={{ color: colors.text, fontSize: 28, fontWeight: '800' }}>{cardsOut} carta(s)</Text>
          <Muted>
            {active.length} envío(s) en curso · {eur(spent)} gastado en gradeos
          </Muted>
        </Card>
      ) : null}

      <Card style={{ marginTop: spacing.md }}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>Nuevo envío</Text>
        <Muted style={{ marginTop: 2 }}>¿A qué empresa?</Muted>
        <ChipRow>
          {GRADING_COMPANIES.map((c) => (
            <Chip key={c} label={c} active={company === c} onPress={() => setCompany(c)} />
          ))}
        </ChipRow>
        <View style={{ marginTop: spacing.md }}>
          <Button
            label={company ? `Crear envío a ${company}` : 'Elige la empresa'}
            onPress={() => {
              if (!company) return;
              const id = addSubmission({ company, sentDate: new Date().toISOString(), status: 'preparando', cards: [] });
              setCompany(null);
              router.push(`/gradeos/${id}`);
            }}
          />
        </View>
      </Card>

      {submissions.length === 0 ? (
        <EmptyState
          title="No tienes gradeos apuntados"
          hint="Apunta cada envío a PSA, BGS, CGC… con sus cartas y su coste. Verás cuánto llevan, cuándo deberían volver y, al llegar, la nota se guarda en tu colección."
        />
      ) : null}

      {active.length ? <SectionTitle>En curso</SectionTitle> : null}
      {active.map((s) => (
        <SubmissionRow key={s.id} s={s} />
      ))}
      {done.length ? <SectionTitle>De vuelta</SectionTitle> : null}
      {done.map((s) => (
        <SubmissionRow key={s.id} s={s} />
      ))}
    </ScrollView>
  );
}

function SubmissionRow({ s }: { s: Submission }) {
  const p = submissionProgress(s);
  const status = SUBMISSION_STATUSES.find((x) => x.code === s.status)?.label ?? s.status;
  return (
    <Pressable onPress={() => router.push(`/gradeos/${s.id}`)} style={[styles.row, { paddingHorizontal: 0, flexDirection: 'column', alignItems: 'stretch' }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={styles.rowTitle}>
          {s.company}
          {s.service ? ` · ${s.service}` : ''}
        </Text>
        <Text style={{ color: p.late ? colors.negative : colors.textMuted, fontSize: 13 }}>{p.late ? 'Se está retrasando' : status}</Text>
      </View>
      <Muted>
        {s.cards.length} carta(s) · enviado el {fmtDate(s.sentDate)} · {p.elapsed} días hábiles
        {p.eta && s.status !== 'devuelto' ? ` · vuelta prevista ${fmtDate(p.eta)}` : ''}
      </Muted>
      {p.ratio !== undefined && s.status !== 'devuelto' ? (
        <View style={{ height: 6, backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, marginTop: 6, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(p.ratio * 100)}%`, height: 6, backgroundColor: p.late ? colors.negative : colors.accent }} />
        </View>
      ) : null}
    </Pressable>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
