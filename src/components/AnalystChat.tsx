import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput } from 'react-native';
import { Button, Card, Chip, ChipRow, Muted, styles } from '@/components/ui';
import { aiAnalyst, aiStatus, pickProvider, PROVIDER_LABEL, reportContext, type AiProvider } from '@/lib/ai';
import type { Report } from '@/lib/analyst';
import { useStore } from '@/lib/store';
import { colors, spacing } from '@/lib/theme';

const SUGGESTIONS = ['¿Qué cartas debería vender ahora?', '¿Mi colección está demasiado concentrada?', '¿Qué carta tiene más riesgo?'];

/** Pregunta al analista con IA. Solo aparece si tu servidor tiene IA configurada. */
export function AnalystChat({ report }: { report: Report }) {
  const { settings } = useStore();
  const [provider, setProvider] = useState<AiProvider | null>(null);
  const [question, setQuestion] = useState('');
  const [state, setState] = useState<{ loading?: boolean; answer?: string; error?: string; asked?: string }>({});

  useEffect(() => {
    if (!settings.priceServer) return;
    aiStatus().then((s) => setProvider(pickProvider(s, settings.aiProvider)));
  }, [settings.priceServer, settings.aiProvider]);

  if (!provider) return null;

  const ask = async (q: string) => {
    const text = q.trim();
    if (!text) return;
    setState({ loading: true, asked: text });
    try {
      setState({ answer: await aiAnalyst(provider, text, reportContext(report)), asked: text });
      setQuestion('');
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : 'No se pudo consultar', asked: text });
    }
  };

  return (
    <Card style={{ marginTop: spacing.md }}>
      <Text style={styles.rowTitle}>Pregunta al analista (IA)</Text>
      <Muted style={{ fontSize: 11, marginTop: 2 }}>
        {PROVIDER_LABEL[provider]} · recibe un resumen de tus cartas, precios y tendencias. Orientativo, no es asesoramiento financiero.
      </Muted>
      <ChipRow>
        {SUGGESTIONS.map((s) => (
          <Chip key={s} label={s} onPress={() => ask(s)} />
        ))}
      </ChipRow>
      <TextInput
        value={question}
        onChangeText={setQuestion}
        placeholder="Escribe tu pregunta…"
        placeholderTextColor={colors.textMuted}
        style={[styles.input, { marginTop: spacing.sm }]}
        maxLength={500}
        onSubmitEditing={() => ask(question)}
      />
      <Button label="Preguntar" onPress={() => ask(question)} disabled={!question.trim() || state.loading} />
      {state.loading ? <ActivityIndicator color={colors.accent} /> : null}
      {state.asked && !state.loading ? <Muted style={{ marginTop: spacing.sm }}>«{state.asked}»</Muted> : null}
      {state.answer ? <Text style={{ color: colors.text, marginTop: 4, lineHeight: 20 }}>{state.answer}</Text> : null}
      {state.error ? <Text style={{ color: colors.negative, marginTop: 4 }}>{state.error}</Text> : null}
    </Card>
  );
}
