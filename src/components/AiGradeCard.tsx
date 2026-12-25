import { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { Button, Card, Muted, styles } from '@/components/ui';
import { ZoneMap } from '@/components/ZoneMap';
import {
  aiPregrade,
  aiStatus,
  composeDetails,
  composeForAi,
  pickProvider,
  PROVIDER_LABEL,
  RETAKE_LABEL,
  type AiGrade,
  type AiProvider,
} from '@/lib/ai';
import type { Aspect } from '@/lib/grading';
import { useStore } from '@/lib/store';
import { colors, spacing } from '@/lib/theme';

/** Segunda opinión con IA sobre esquinas, bordes y superficie. Solo aparece si tu servidor tiene IA. */
export function AiGradeCard({
  front,
  back,
  details = [],
  onApply,
  onResult,
}: {
  front: HTMLCanvasElement;
  back?: HTMLCanvasElement;
  /** Primeros planos y luz rasante, con su etiqueta. */
  details?: { label: string; photo: HTMLCanvasElement }[];
  onApply: (c: Record<Aspect, number>) => void;
  /** Para guardar la opinión con el pregradeo. */
  onResult?: (r: AiGrade) => void;
}) {
  const { settings } = useStore();
  const [provider, setProvider] = useState<AiProvider | null>(null);
  const [state, setState] = useState<{ loading?: boolean; result?: AiGrade; error?: string }>({});
  const [applied, setApplied] = useState(false);

  useEffect(() => {
    if (!settings.priceServer) return;
    aiStatus().then((s) => setProvider(pickProvider(s, settings.aiProvider)));
  }, [settings.priceServer, settings.aiProvider]);

  if (!provider) return null;

  const run = async () => {
    setState({ loading: true });
    setApplied(false);
    try {
      const result = await aiPregrade(provider, composeForAi(front, back), composeDetails(details));
      setState({ result });
      onResult?.(result);
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : 'No se pudo consultar' });
    }
  };

  const r = state.result;
  return (
    <Card style={{ marginBottom: spacing.md }}>
      <Text style={styles.rowTitle}>Segunda opinión con IA</Text>
      <Muted style={{ marginTop: 4, fontSize: 11 }}>
        {PROVIDER_LABEL[provider]}. Mira la foto {back ? 'del anverso y del reverso' : 'del anverso'}
        {details.length ? ` y ${details.length} primeros planos` : ''}, marca los defectos por zona y te dice cuál baja más la nota y qué
        foto repetir. Sirve para detectar defectos claros; no distingue con fiabilidad un 9 de un 10.
      </Muted>
      {state.loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.sm }} /> : null}
      {!state.loading && !r && !state.error ? <Button label="Pedir opinión a la IA" variant="secondary" onPress={run} /> : null}
      {state.error ? (
        <>
          <Text style={{ color: colors.negative, marginTop: spacing.sm }}>{state.error}</Text>
          <Button label="Reintentar" variant="secondary" onPress={run} />
        </>
      ) : null}
      {r ? (
        <>
          <Text style={{ color: colors.text, marginTop: spacing.sm }}>
            Esquinas <Text style={{ fontWeight: '800' }}>{r.esquinas}</Text> · Bordes <Text style={{ fontWeight: '800' }}>{r.bordes}</Text>{' '}
            · Superficie <Text style={{ fontWeight: '800' }}>{r.superficie}</Text>
          </Text>
          <Muted>Confianza: {r.confianza}</Muted>
          {r.peorDefecto ? (
            <Text style={{ color: colors.text, marginTop: spacing.sm }}>
              <Text style={{ fontWeight: '800' }}>Lo que más baja la nota: </Text>
              {r.peorDefecto}
            </Text>
          ) : null}
          {r.zonas?.length ? <ZoneMap zones={r.zonas} /> : r.defectos.map((d, i) => <Muted key={i}>• {d}</Muted>)}
          {r.repetir?.length ? (
            <>
              <Text style={[styles.rowTitle, { marginTop: spacing.sm }]}>Para estar más seguro, repite:</Text>
              {r.repetir.map((x, i) => (
                <Muted key={i}>
                  • <Text style={{ fontWeight: '700', color: colors.text }}>{RETAKE_LABEL[x.foto]}</Text>: {x.motivo}
                </Muted>
              ))}
            </>
          ) : null}
          {r.comentario ? <Muted style={{ marginTop: 4 }}>{r.comentario}</Muted> : null}
          <Button label="Volver a preguntar (con fotos nuevas)" variant="secondary" onPress={run} />
          <Button
            label={applied ? 'Notas de la IA aplicadas ✓' : 'Usar estas notas'}
            variant="secondary"
            disabled={applied}
            onPress={() => {
              onApply({ corners: r.esquinas, edges: r.bordes, surface: r.superficie });
              setApplied(true);
            }}
          />
        </>
      ) : null}
    </Card>
  );
}
