import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { eur, gradeLabel } from '@/components/PregradeList';
import { Button, Card, Chip, ChipRow, EmptyState, Loading, Muted, SectionTitle, styles } from '@/components/ui';
import {
  deletePregrade,
  getPregrade,
  getPregradePhotos,
  updatePregrade,
  type PregradePhotos,
  type PregradeRecord,
} from '@/lib/pregradeHistory';
import { colors, radius, spacing } from '@/lib/theme';

const REAL_GRADES = [10, 9.5, 9, 8.5, 8, 7.5, 7, 6, 5, 4, 3, 2, 1];

export default function PregradeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [rec, setRec] = useState<PregradeRecord | null | undefined>(undefined);
  const [photos, setPhotos] = useState<PregradePhotos['photos']>([]);
  const [big, setBig] = useState<number | null>(null);
  const [company, setCompany] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!id) return;
    getPregrade(id)
      .then((r) => {
        setRec(r ?? null);
        setCompany(r?.real?.company ?? r?.best?.company ?? Object.keys(r?.grades ?? {})[0] ?? null);
      })
      .catch(() => setRec(null));
    getPregradePhotos(id)
      .then((p) => setPhotos(p?.photos ?? []))
      .catch(() => {});
  }, [id]);

  if (rec === undefined) return <Loading />;
  if (!rec) return <EmptyState title="Pregradeo no encontrado" hint="Puede que se borrara." />;

  const setReal = async (grade: number | null) => {
    const real = grade === null || !company ? undefined : { company, grade, date: new Date().toISOString() };
    await updatePregrade(rec.id, { real });
    setRec({ ...rec, real });
  };

  const companies = Object.keys(rec.grades);
  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
        {rec.image ? <Image source={{ uri: rec.image }} style={{ width: 70, height: 98, borderRadius: 5 }} /> : null}
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, { fontSize: 18 }]}>{rec.name}</Text>
          <Muted>Pregradeada el {new Date(rec.date).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' })}</Muted>
          {rec.cardId && rec.lang ? (
            <Text
              onPress={() => router.push(`/card/${rec.lang}/${rec.cardId}`)}
              style={{ color: colors.accent, marginTop: 4, fontWeight: '600' }}
            >
              Ver la carta →
            </Text>
          ) : null}
        </View>
      </View>

      {photos.length ? (
        <>
          <SectionTitle>Tus fotos</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {photos.map((p, i) => (
              <Pressable key={i} onPress={() => setBig(big === i ? null : i)} style={{ marginRight: spacing.sm, width: 84 }}>
                <Image
                  source={{ uri: p.uri }}
                  style={{ width: 84, height: 110, borderRadius: radius.sm, borderWidth: big === i ? 2 : 0, borderColor: colors.accent }}
                  resizeMode="cover"
                />
                <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 10, marginTop: 2 }}>
                  {p.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          {big !== null && photos[big] ? (
            <Image
              source={{ uri: photos[big].uri }}
              style={{ width: '100%', aspectRatio: 0.72, marginTop: spacing.sm, borderRadius: radius.sm }}
              resizeMode="contain"
              accessibilityLabel={photos[big].label}
            />
          ) : null}
        </>
      ) : null}

      <SectionTitle>Nota estimada</SectionTitle>
      <Card>
        <Muted>
          Centrado {rec.centering.front}
          {rec.centering.back ? ` · detrás ${rec.centering.back}` : ''} · esquinas {rec.condition.corners} · bordes {rec.condition.edges} ·
          superficie {rec.condition.surface}
        </Muted>
        {companies.map((c) => (
          <View
            key={c}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingVertical: 5,
              borderTopWidth: 1,
              borderTopColor: colors.border,
              marginTop: 5,
            }}
          >
            <Text style={{ color: colors.text, fontWeight: '600' }}>
              {c} <Text style={{ color: colors.accent }}>{gradeLabel(rec.grades[c].grade)}</Text>
            </Text>
            <Text style={{ color: colors.textMuted }}>{rec.values?.[c] !== undefined ? eur(rec.values[c]) : '—'}</Text>
          </View>
        ))}
        {rec.raw !== undefined ? <Muted style={{ marginTop: 4 }}>Sin gradear: {eur(rec.raw)}</Muted> : null}
        {rec.best ? (
          <Muted style={{ marginTop: 4, color: rec.best.net > 0 ? colors.positive : colors.negative }}>
            {rec.verdict === 'si' ? 'Compensaba gradearla' : rec.verdict === 'justo' ? 'Compensaba poco' : 'No compensaba'} · mejor opción{' '}
            {rec.best.company} ({rec.best.net >= 0 ? '+' : '−'}
            {eur(Math.abs(rec.best.net))} ya restado lo que cuesta)
          </Muted>
        ) : null}
        {rec.ai ? (
          <Muted style={{ marginTop: 4 }}>
            IA: esquinas {rec.ai.esquinas} · bordes {rec.ai.bordes} · superficie {rec.ai.superficie} (confianza {rec.ai.confianza})
            {rec.ai.peorDefecto ? `. ${rec.ai.peorDefecto}` : ''}
          </Muted>
        ) : null}
      </Card>

      <SectionTitle>Nota real</SectionTitle>
      <Card>
        <Muted style={{ marginBottom: spacing.sm }}>
          ¿Ya la has gradeado? Apunta la nota que te dieron: así ves si la app acierta y se ajustan las próximas estimaciones.
        </Muted>
        <ChipRow>
          {companies.map((c) => (
            <Chip key={c} label={c} active={company === c} onPress={() => setCompany(c)} />
          ))}
        </ChipRow>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm }}>
          {REAL_GRADES.map((g) => (
            <Chip
              key={g}
              label={String(g).replace('.', ',')}
              active={rec.real?.company === company && rec.real?.grade === g}
              onPress={() => setReal(g)}
            />
          ))}
        </View>
        {rec.real ? (
          <>
            <Text style={{ color: colors.text, marginTop: spacing.sm }}>
              Real: {rec.real.company} {gradeLabel(rec.real.grade)} · estimada{' '}
              {rec.grades[rec.real.company] ? gradeLabel(Math.min(10, rec.grades[rec.real.company].grade)) : '—'}
            </Text>
            <Text onPress={() => setReal(null)} style={{ color: colors.textMuted, marginTop: 4 }}>
              Quitar nota real
            </Text>
          </>
        ) : null}
      </Card>

      <View style={{ marginTop: spacing.xl }}>
        {confirmDelete ? (
          <>
            <Muted style={{ textAlign: 'center', marginBottom: spacing.sm }}>Se borrarán también las fotos.</Muted>
            <Button
              label="Sí, borrar este pregradeo"
              variant="danger"
              onPress={async () => {
                await deletePregrade(rec.id);
                router.back();
              }}
            />
            <Button label="Cancelar" variant="secondary" onPress={() => setConfirmDelete(false)} />
          </>
        ) : (
          <Button label="Borrar pregradeo" variant="danger" onPress={() => setConfirmDelete(true)} />
        )}
      </View>
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
