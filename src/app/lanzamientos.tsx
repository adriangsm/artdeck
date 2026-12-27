import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Card, Chip, ChipRow, Muted, SectionTitle, styles } from '@/components/ui';
import { TCG_CATALOGS as CATALOGS, listSealedGroups, upcomingGroups, type SealedGroup } from '@/lib/sealedPrices';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/lib/theme';
import type { SealedCatalog } from '@/lib/types';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fmtDate = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return `${day} ${MONTHS[m - 1]} ${y}`;
};
const daysTo = (d: string) => Math.round((Date.parse(d) - Date.parse(new Date().toISOString().slice(0, 10))) / 86400000);
// Fuera grupos que no son expansiones (promos, eventos, premios).
const isRelease = (g: SealedGroup) =>
  !/promo|event|prize|jumbo|miscellaneous|blister exclusives|championship|battle road|contest|coro ?coro/i.test(g.nombre);

/** Calendario de lanzamientos: próximas expansiones y avisos el día que salen. */
export default function ReleasesScreen() {
  const { settings, updateSettings, ready } = useStore();
  const [cat, setCat] = useState<SealedCatalog | 'todo'>('todo');
  const [data, setData] = useState<Record<string, { next: SealedGroup[]; recent: SealedGroup[] }>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    for (const c of CATALOGS) {
      Promise.all([upcomingGroups(c.code), listSealedGroups(c.code)])
        .then(([next, all]) => {
          const today = new Date().toISOString().slice(0, 10);
          const since = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
          setData((d) => ({
            ...d,
            [c.code]: {
              next: next.filter(isRelease),
              recent: all.filter((g) => g.fecha && g.fecha >= since && g.fecha <= today && isRelease(g)),
            },
          }));
        })
        .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo cargar el calendario'));
    }
  }, [ready, settings.priceServer]);

  const alerts = settings.releaseAlerts ?? [];
  const has = (g: SealedGroup) => alerts.some((a) => a.name === g.nombre && a.date === g.fecha);
  const toggle = (g: SealedGroup) => {
    if (!g.fecha) return;
    const today = new Date().toISOString().slice(0, 10);
    const rest = alerts.filter((a) => a.date >= today && !(a.name === g.nombre && a.date === g.fecha));
    updateSettings({ releaseAlerts: has(g) ? rest : [...rest, { name: g.nombre, date: g.fecha }].slice(-30) });
  };

  const cats = CATALOGS.filter((c) => cat === 'todo' || c.code === cat);
  const label = (code: string) => CATALOGS.find((c) => c.code === code)?.label ?? code;
  const next = cats
    .flatMap((c) => (data[c.code]?.next ?? []).map((g) => ({ g, c: c.code })))
    .sort((a, b) => (a.g.fecha ?? '').localeCompare(b.g.fecha ?? ''));
  const recent = cats
    .flatMap((c) => (data[c.code]?.recent ?? []).map((g) => ({ g, c: c.code })))
    .sort((a, b) => (b.g.fecha ?? '').localeCompare(a.g.fecha ?? ''));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'Lanzamientos' }} />
      <ChipRow>
        <Chip label="Todo" active={cat === 'todo'} onPress={() => setCat('todo')} />
        {CATALOGS.map((c) => (
          <Chip key={c.code} label={c.label} active={cat === c.code} onPress={() => setCat(c.code)} />
        ))}
      </ChipRow>
      <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>
        Fechas de salida en EE. UU. (y Japón para el japonés), según TCGplayer. En Europa suele ser el mismo día. Toca 🔔 para que te avise
        el día que sale (necesitas los avisos activados en Ajustes).
      </Muted>
      {error ? <Text style={{ color: colors.negative, marginTop: spacing.md }}>{error}</Text> : null}

      <SectionTitle>Próximamente</SectionTitle>
      {next.length === 0 && !error ? <Muted>{Object.keys(data).length ? 'No hay fechas anunciadas todavía.' : 'Cargando…'}</Muted> : null}
      {next.map(({ g, c }) => {
        const d = daysTo(g.fecha!);
        return (
          <Card key={`${c}-${g.id}`} style={{ marginBottom: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={{ width: 56, alignItems: 'center', padding: 6, borderRadius: radius.md, backgroundColor: colors.surfaceAlt }}>
                <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 18 }}>{d}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 10 }}>{d === 1 ? 'día' : 'días'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{g.nombre}</Text>
                <Muted>
                  {fmtDate(g.fecha!)} · {label(c)}
                </Muted>
              </View>
              <Pressable
                onPress={() => toggle(g)}
                accessibilityLabel={has(g) ? `Quitar aviso de ${g.nombre}` : `Avisarme cuando salga ${g.nombre}`}
                style={{ padding: 6 }}
              >
                <Text style={{ fontSize: 22, opacity: has(g) ? 1 : 0.4 }}>{has(g) ? '🔔' : '🔕'}</Text>
              </Pressable>
            </View>
          </Card>
        );
      })}

      <SectionTitle>Salieron hace poco</SectionTitle>
      {recent.map(({ g, c }) => (
        <Pressable
          key={`${c}-${g.id}`}
          onPress={() => router.push({ pathname: '/sellado/buscar', params: { cat: c } })}
          style={[styles.row, { paddingHorizontal: 0 }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{g.nombre}</Text>
            <Muted>
              {fmtDate(g.fecha!)} · {label(c)}
            </Muted>
          </View>
          <Text style={{ color: colors.accent, fontSize: 12 }}>Precios del sellado ›</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
