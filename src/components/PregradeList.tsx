import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Muted, styles } from '@/components/ui';
import { listPregrades, onHistoryChange, type PregradeRecord } from '@/lib/pregradeHistory';
import { colors, radius, spacing } from '@/lib/theme';

export const eur = (n: number) => `${n.toFixed(2).replace('.', ',')} €`;
export const gradeLabel = (g: number) => (g > 10 ? '10★' : String(g).replace('.', ','));

/** Carga el historial y se actualiza solo cuando cambia. */
export function usePregrades(): { list: PregradeRecord[] | null; error: string | null } {
  const [list, setList] = useState<PregradeRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const load = () =>
      listPregrades()
        .then(setList)
        .catch((e: Error) => {
          setError(e.message);
          setList([]);
        });
    load();
    return onHistoryChange(load);
  }, []);
  return { list, error };
}

export function PregradeRow({ r }: { r: PregradeRecord }) {
  const best = r.best ? r.grades[r.best.company] : undefined;
  const top = Object.entries(r.grades).slice(0, 3);
  return (
    <Pressable style={[styles.row, { paddingHorizontal: 0 }]} onPress={() => router.push(`/pregradeos/${r.id}`)}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {r.image ? <Image source={{ uri: r.image }} style={{ width: 40, height: 56, borderRadius: 3 }} /> : null}
        {r.thumb ? <Image source={{ uri: r.thumb }} style={{ width: 40, height: 56, borderRadius: 3 }} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {r.name}
        </Text>
        <Muted>
          {new Date(r.date).toLocaleDateString('es-ES')} · {r.photoCount} fotos
          {r.real ? ` · real ${r.real.company} ${gradeLabel(r.real.grade)}` : ''}
        </Muted>
        <Muted style={{ color: colors.accent }}>{top.map(([k, v]) => `${k} ${gradeLabel(v.grade)}`).join(' · ')}</Muted>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {r.best && best && r.values?.[r.best.company] !== undefined ? (
          <>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{eur(r.values[r.best.company])}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>
              {r.best.company} {gradeLabel(best.grade)}
            </Text>
          </>
        ) : r.raw !== undefined ? (
          <Text style={{ color: colors.textMuted }}>{eur(r.raw)}</Text>
        ) : null}
        {r.verdict === 'si' ? (
          <Text style={{ color: colors.positive, fontSize: 11, fontWeight: '700' }}>Compensa</Text>
        ) : r.verdict === 'no' ? (
          <Text style={{ color: colors.negative, fontSize: 11 }}>No compensa</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function PregradeListShort({ limit = 5 }: { limit?: number }) {
  const { list, error } = usePregrades();
  if (!list) return null;
  if (error) return <Muted>{error}</Muted>;
  if (!list.length) return <Muted>Cada pregradeo que hagas se guarda aquí con sus fotos, la nota y el valor esperado.</Muted>;
  return (
    <View>
      {list.slice(0, limit).map((r) => (
        <PregradeRow key={r.id} r={r} />
      ))}
      {list.length > limit ? (
        <Pressable onPress={() => router.push('/pregradeos')} style={{ paddingVertical: spacing.sm, borderRadius: radius.sm }}>
          <Text style={{ color: colors.accent, fontWeight: '600' }}>Ver los {list.length} pregradeos →</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
