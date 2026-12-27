import { Stack } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { Button, Card, Chip, ChipRow, Muted, styles } from '@/components/ui';
import { aiStatus, pickProvider, PROVIDER_LABEL, type AiProvider } from '@/lib/ai';
import { useAlerts } from '@/lib/alerts';
import { analyze } from '@/lib/analyst';
import { askAssistant, buildContext, clearChat, loadChat, saveChat, type ChatMessage } from '@/lib/assistant';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/lib/theme';
import { useCardDetails } from '@/lib/useCardDetails';

const SUGGESTIONS = [
  '¿Qué cartas me conviene vender ahora?',
  '¿Qué me falta para completar la expansión que más tengo?',
  '¿Cuánto he ganado o perdido de verdad?',
  '¿Qué carta de mis deseos está más cerca de mi precio?',
  '¿Qué cartas debería pregradear?',
  '¿Mi colección está demasiado concentrada?',
];

export default function AssistantScreen() {
  const { collection, wishlist, transactions, sealed, settings } = useStore();
  const { history } = useAlerts();
  const refs = useMemo(() => [...collection, ...wishlist], [collection, wishlist]);
  const { details, loading } = useCardDetails(refs);
  const report = useMemo(
    () => analyze(collection, wishlist, transactions, details, history),
    [collection, wishlist, transactions, details, history],
  );
  const [provider, setProvider] = useState<AiProvider | null | undefined>(undefined);
  const [chat, setChat] = useState<ChatMessage[]>(() => loadChat());
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance | null>(null);

  useEffect(() => {
    if (!settings.priceServer) return setProvider(null);
    aiStatus()
      .then((s) => setProvider(pickProvider(s, settings.aiProvider)))
      .catch(() => setProvider(null));
  }, [settings.priceServer, settings.aiProvider]);

  useEffect(() => {
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  }, [chat.length, busy]);

  async function send(q: string) {
    const question = q.trim();
    if (!question || !provider || busy) return;
    setError(null);
    const next: ChatMessage[] = [...chat, { rol: 'usuario', texto: question, fecha: new Date().toISOString() }];
    setChat(next);
    saveChat(next);
    setText('');
    try {
      setBusy('Repasando tu colección…');
      const context = await buildContext({ report, wishlist, transactions, sealed, details, lang: settings.catalogLang }, question);
      setBusy('Pensando…');
      const answer = await askAssistant(provider, next, context);
      const done: ChatMessage[] = [...next, { rol: 'asistente', texto: answer.trim(), fecha: new Date().toISOString() }];
      setChat(done);
      saveChat(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo consultar');
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Asistente' }} />
      <ScrollView ref={scroll} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 24 }}>
        <Card>
          <Text style={styles.rowTitle}>Pregúntale a tu colección</Text>
          <Muted style={{ marginTop: 4 }}>
            Conoce todas tus cartas, sus precios y tendencias, tus deseos, el sellado, tus compras y ventas, tus expansiones y tus
            pregradeos. Orientativo: no es asesoramiento financiero.
          </Muted>
          {provider ? (
            <Muted style={{ fontSize: 11, marginTop: 6 }}>
              {PROVIDER_LABEL[provider]} · {loading ? 'cargando precios…' : `${report.copies} cartas`} · tus datos personales no se envían.
            </Muted>
          ) : null}
        </Card>

        {provider === null ? (
          <Card>
            <Text style={styles.rowTitle}>Necesita la IA de tu servidor</Text>
            <Muted style={{ marginTop: 4 }}>
              Actívala en Cloudflare (paso D de la guía: gratis con Workers AI) y conecta tu servidor en Ajustes.
            </Muted>
          </Card>
        ) : null}

        {chat.map((m, i) => (
          <View
            key={i}
            style={{
              alignSelf: m.rol === 'usuario' ? 'flex-end' : 'flex-start',
              maxWidth: '88%',
              backgroundColor: m.rol === 'usuario' ? colors.accent : colors.surface,
              borderRadius: radius.lg,
              paddingVertical: spacing.sm,
              paddingHorizontal: spacing.md,
              marginTop: spacing.sm,
            }}
          >
            <Text selectable style={{ color: m.rol === 'usuario' ? '#111' : colors.text, lineHeight: 21 }}>
              {m.texto}
            </Text>
          </View>
        ))}
        {busy ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginTop: spacing.md }}>
            <ActivityIndicator color={colors.accent} />
            <Muted>{busy}</Muted>
          </View>
        ) : null}
        {error ? <Text style={{ color: colors.negative, marginTop: spacing.md }}>{error}</Text> : null}

        {provider && !busy ? (
          <View style={{ marginTop: spacing.lg }}>
            <ChipRow>
              {SUGGESTIONS.map((s) => (
                <Chip key={s} label={s} onPress={() => send(s)} />
              ))}
            </ChipRow>
          </View>
        ) : null}
        {chat.length ? (
          <Pressable
            onPress={() => {
              clearChat();
              setChat([]);
            }}
            style={{ marginTop: spacing.md }}
          >
            <Text style={{ color: colors.textMuted }}>Borrar la conversación</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {provider ? (
        <View style={{ padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.surfaceAlt, backgroundColor: colors.bg }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Pregunta lo que quieras de tus cartas…"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            maxLength={1000}
            onSubmitEditing={() => send(text)}
            returnKeyType="send"
          />
          <Button label="Enviar" onPress={() => send(text)} disabled={!text.trim() || !!busy} />
        </View>
      ) : null}
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
