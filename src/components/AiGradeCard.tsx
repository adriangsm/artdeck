import { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { Button, Card, Muted, styles } from '@/components/ui';
import {
  acceptCloudflareLicense,
  aiPregrade,
  aiStatus,
  AiError,
  composeForAi,
  pickProvider,
  PROVIDER_LABEL,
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
  onApply,
}: {
  front: HTMLCanvasElement;
  back?: HTMLCanvasElement;
  onApply: (c: Record<Aspect, number>) => void;
}) {
  const { settings } = useStore();
  const [provider, setProvider] = useState<AiProvider | null>(null);
  const [state, setState] = useState<{ loading?: boolean; result?: AiGrade; error?: string; code?: string }>({});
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
      setState({ result: await aiPregrade(provider, composeForAi(front, back)) });
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : 'No se pudo consultar', code: e instanceof AiError ? e.code : undefined });
    }
  };

  const accept = async () => {
    setState({ loading: true });
    try {
      await acceptCloudflareLicense();
      await run();
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : 'No se pudo aceptar la licencia' });
    }
  };

  const r = state.result;
  return (
    <Card style={{ marginBottom: spacing.md }}>
      <Text style={styles.rowTitle}>Segunda opinión con IA</Text>
      <Muted style={{ marginTop: 4, fontSize: 11 }}>
        {PROVIDER_LABEL[provider]}. Mira la foto {back ? 'del anverso y del reverso' : 'del anverso'} y propone esquinas, bordes y
        superficie. Sirve para detectar defectos claros; no distingue con fiabilidad un 9 de un 10.
      </Muted>
      {state.loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.sm }} /> : null}
      {!state.loading && !r && !state.error ? <Button label="Pedir opinión a la IA" variant="secondary" onPress={run} /> : null}
      {state.error ? (
        <>
          <Text style={{ color: colors.negative, marginTop: spacing.sm }}>{state.error}</Text>
          {state.code === 'licencia' ? (
            <>
              <Muted style={{ marginTop: 4, fontSize: 11 }}>
                El modelo gratuito (Llama 3.2 de Meta) exige aceptar una vez su licencia y su política de uso aceptable. Al pulsar el botón
                las aceptas en tu cuenta de Cloudflare.
              </Muted>
              <Button label="Aceptar la licencia y reintentar" variant="secondary" onPress={accept} />
            </>
          ) : (
            <Button label="Reintentar" variant="secondary" onPress={run} />
          )}
        </>
      ) : null}
      {r ? (
        <>
          <Text style={{ color: colors.text, marginTop: spacing.sm }}>
            Esquinas <Text style={{ fontWeight: '800' }}>{r.esquinas}</Text> · Bordes <Text style={{ fontWeight: '800' }}>{r.bordes}</Text>{' '}
            · Superficie <Text style={{ fontWeight: '800' }}>{r.superficie}</Text>
          </Text>
          <Muted>Confianza: {r.confianza}</Muted>
          {r.defectos.map((d, i) => (
            <Muted key={i}>• {d}</Muted>
          ))}
          {r.comentario ? <Muted style={{ marginTop: 4 }}>{r.comentario}</Muted> : null}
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
