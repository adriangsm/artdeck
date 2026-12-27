import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { CardThumb, Chip, ChipRow, Muted, styles } from '@/components/ui';
import { listOpSets, searchOp } from '@/lib/onepiece';
import { eur } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { languageLabel, listSets, searchCards, type CardBrief, type SetBrief } from '@/lib/tcgdex';
import { colors, radius, spacing } from '@/lib/theme';

/** Pantallas y herramientas de la app, para encontrarlas escribiendo (aunque no estén a la vista). */
const TOOLS: { label: string; hint: string; href: Href; words: string }[] = [
  { label: 'Escanear una carta', hint: 'Con la cámara', href: '/escanear', words: 'escaner escanear camara foto añadir carta' },
  { label: 'Pregradear una carta', hint: 'Centrado, esquinas y nota estimada', href: '/pregradeo', words: 'pregradeo gradear nota psa bgs cgc centrado' },
  { label: 'Gradeos enviados', hint: 'Lo que tienes en PSA, BGS…', href: '/gradeos', words: 'gradeos envio enviado psa bgs cgc seguimiento' },
  { label: 'Producto sellado', hint: 'Cajas, ETB, sobres', href: '/sellado', words: 'sellado caja etb sobre blister lata booster' },
  { label: 'Escanear código de barras', hint: 'De una caja o ETB', href: '/sellado/codigo', words: 'codigo barras ean upc escanear sellado' },
  { label: 'Diario de aperturas', hint: 'Lo que abres y lo que te sale', href: '/aperturas', words: 'aperturas abrir abri diario sobres caja suerte' },
  { label: 'Deseos', hint: 'Cartas que quieres', href: '/deseos', words: 'deseos lista quiero wishlist' },
  { label: 'Compras y ventas', hint: 'Tus movimientos', href: '/movimientos', words: 'compras ventas movimientos gastado' },
  { label: 'Ganancias reales', hint: 'Con comisiones y envíos', href: '/ganancias', words: 'ganancias beneficio comisiones dinero' },
  { label: 'Tu semana', hint: 'Informe semanal', href: '/informe', words: 'informe semana resumen' },
  { label: 'Modo feria', hint: 'Valorar un lote y cambios', href: '/feria', words: 'feria lote cambio intercambio oferta' },
  { label: 'Lanzamientos', hint: 'Próximas expansiones', href: '/lanzamientos', words: 'lanzamientos salidas calendario expansiones nuevas' },
  { label: 'Objetivos', hint: 'Completar una expansión', href: '/objetivos', words: 'objetivos completar presupuesto meta' },
  { label: 'Escaparate', hint: 'Enseñar tus cartas con un enlace', href: '/escaparate', words: 'escaparate compartir enseñar enlace' },
  { label: '¿Es buena oferta?', hint: 'Antes de comprar', href: '/oferta', words: 'oferta comprar precio justo' },
  { label: '¿Es auténtica?', hint: 'Detectar falsificaciones', href: '/autenticidad', words: 'autentica falsa fake falsificacion' },
  { label: 'Asistente', hint: 'Pregunta sobre tu colección', href: '/asistente', words: 'asistente ia chat pregunta' },
  { label: 'Alertas de precio', hint: 'Avisos de subidas y bajadas', href: '/alertas', words: 'alertas avisos notificaciones precio' },
  { label: 'Informe para el seguro', hint: 'PDF con fotos y valor', href: '/informe-seguro', words: 'seguro pdf informe robo valor' },
  { label: 'Ajustes', hint: 'Servidor, copias, Face ID…', href: '/ajustes', words: 'ajustes configuracion servidor copia face id bloqueo menu' },
];

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/** Un único buscador para cartas, expansiones, tu colección, tu sellado y las herramientas de la app. */
export default function GlobalSearch() {
  const params = useLocalSearchParams<{ q?: string }>();
  const { collection, wishlist, sealed = [], openings = [], submissions = [], settings, updateSettings } = useStore();
  const [q, setQ] = useState(params.q ?? '');
  const game = settings.game === 'onepiece' ? 'onepiece' : 'pokemon';
  const lang = game === 'onepiece' ? 'en' : settings.catalogLang;
  const [sets, setSets] = useState<SetBrief[] | null>(null);
  const [cards, setCards] = useState<CardBrief[] | null>(null);
  const [cardsLoading, setCardsLoading] = useState(false);
  const term = fold(q.trim());

  useEffect(() => {
    setSets(null);
    (game === 'onepiece' ? listOpSets() : listSets(lang)).then(setSets, () => setSets([]));
  }, [game, lang]);

  // Cartas del catálogo: a partir de 3 letras, cuando dejas de escribir.
  useEffect(() => {
    setCards(null);
    if (term.length < 3) return;
    let alive = true;
    const t = setTimeout(() => {
      setCardsLoading(true);
      (game === 'onepiece' ? searchOp(q.trim()) : searchCards(lang, q.trim()))
        .then((r) => alive && setCards(r.slice(0, 12)))
        .catch(() => alive && setCards([]))
        .finally(() => alive && setCardsLoading(false));
    }, 450);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [term, game, lang, q]);

  const has = (...texts: (string | undefined)[]) => texts.some((t) => t && fold(t).includes(term));

  const results = useMemo(() => {
    if (!term) return null;
    return {
      tools: TOOLS.filter((t) => has(t.label, t.words)).slice(0, 4),
      mine: collection.filter((c) => has(c.name, c.setName, c.localId)).slice(0, 8),
      wishes: wishlist.filter((w) => has(w.name, w.setName)).slice(0, 5),
      sealed: sealed.filter((s) => has(s.name, s.tcg?.set)).slice(0, 6),
      openings: openings.filter((o) => has(o.productName, ...o.pulls.map((p) => p.name))).slice(0, 4),
      submissions: submissions.filter((s) => has(s.company, s.service, s.tracking, ...s.cards.map((c) => c.name))).slice(0, 4),
      sets: (sets ?? []).filter((s) => has(s.name, s.id)).slice(0, 6),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, collection, wishlist, sealed, openings, submissions, sets]);

  const nothing =
    results &&
    !Object.values(results).some((l) => l.length) &&
    cards !== null &&
    cards.length === 0 &&
    !cardsLoading;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Buscar' }} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          backgroundColor: colors.surface,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: colors.border,
          paddingHorizontal: 16,
          height: 50,
        }}
      >
        <Ionicons name="search" size={20} color={colors.textMuted} />
        <TextInput
          autoFocus
          value={q}
          onChangeText={setQ}
          placeholder="Carta, expansión, sellado, herramienta…"
          placeholderTextColor={colors.textMuted}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel="Buscar en toda la app"
          style={{ flex: 1, color: colors.text, fontSize: 16, height: 48 }}
        />
        {q ? (
          <Pressable onPress={() => setQ('')} accessibilityLabel="Borrar" hitSlop={10}>
            <Ionicons name="close-circle" size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ marginTop: spacing.sm }}>
        <ChipRow>
          <Chip label="Pokémon" active={game === 'pokemon'} onPress={() => updateSettings({ game: 'pokemon' })} />
          <Chip label="One Piece" active={game === 'onepiece'} onPress={() => updateSettings({ game: 'onepiece' })} />
        </ChipRow>
      </View>

      {!results ? (
        <Muted style={{ marginTop: spacing.lg }}>
          Escribe lo que buscas: el nombre de una carta («Charizard»), una expansión («151»), algo de tu sellado o una herramienta («feria»,
          «seguro», «código de barras»).
        </Muted>
      ) : null}

      {results?.tools.length ? (
        <Section title="Herramientas">
          {results.tools.map((t) => (
            <Row key={t.label} title={t.label} subtitle={t.hint} onPress={() => router.push(t.href)} />
          ))}
        </Section>
      ) : null}

      {results?.mine.length ? (
        <Section title="En tu colección">
          {results.mine.map((c) => (
            <Row
              key={c.id}
              thumb={c.image}
              title={c.name}
              subtitle={`${c.setName} · ${c.localId} · ${languageLabel(c.lang)}${c.quantity > 1 ? ` · x${c.quantity}` : ''}`}
              onPress={() => router.push(`/pieza/${c.id}`)}
            />
          ))}
        </Section>
      ) : null}

      {results?.wishes.length ? (
        <Section title="En tus deseos">
          {results.wishes.map((w) => (
            <Row key={w.id} thumb={w.image} title={w.name} subtitle={w.setName} onPress={() => router.push(`/card/${w.lang}/${w.cardId}`)} />
          ))}
        </Section>
      ) : null}

      {results?.sealed.length ? (
        <Section title="En tu sellado">
          {results.sealed.map((s) => (
            <Row
              key={s.id}
              icon="cube-outline"
              title={s.name}
              subtitle={`${s.wanted ? 'Lo quieres' : `Tienes ${s.quantity}`}${s.marketPrice !== undefined ? ` · ${eur(s.marketPrice)}` : ''}`}
              onPress={() => router.push(`/sellado/${s.id}`)}
            />
          ))}
        </Section>
      ) : null}

      {results?.openings.length ? (
        <Section title="En tus aperturas">
          {results.openings.map((o) => (
            <Row
              key={o.id}
              icon="sparkles-outline"
              title={o.productName}
              subtitle={o.date.slice(0, 10).split('-').reverse().join('/')}
              onPress={() => router.push(`/aperturas/${o.id}`)}
            />
          ))}
        </Section>
      ) : null}

      {results?.submissions.length ? (
        <Section title="En tus gradeos">
          {results.submissions.map((s) => (
            <Row
              key={s.id}
              icon="ribbon-outline"
              title={`${s.company}${s.service ? ` · ${s.service}` : ''}`}
              subtitle={`${s.cards.length} carta(s) · enviado el ${s.sentDate.slice(0, 10).split('-').reverse().join('/')}`}
              onPress={() => router.push(`/gradeos/${s.id}`)}
            />
          ))}
        </Section>
      ) : null}

      {results?.sets.length ? (
        <Section title="Expansiones">
          {results.sets.map((s) => (
            <Row
              key={s.id}
              icon="albums-outline"
              title={s.name}
              subtitle={game === 'onepiece' ? s.id : `${s.id} · ${s.cardCount.total} cartas`}
              onPress={() => router.push(`/set/${lang}/${game === 'onepiece' ? `op:${s.id}` : s.id}`)}
            />
          ))}
        </Section>
      ) : null}

      {results ? (
        <Section title={`Cartas de ${game === 'onepiece' ? 'One Piece' : 'Pokémon'}`}>
          {term.length < 3 ? <Muted>Escribe al menos 3 letras.</Muted> : null}
          {cardsLoading ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.md }} /> : null}
          {!cardsLoading && term.length >= 3 && cards && cards.length === 0 ? <Muted>Ninguna carta se llama así.</Muted> : null}
          {(cards ?? []).map((c) => (
            <Row
              key={c.id}
              thumb={c.image}
              title={c.name}
              subtitle={game === 'onepiece' ? c.localId : c.id}
              onPress={() => router.push(`/card/${lang}/${c.id}`)}
            />
          ))}
          {cards && cards.length === 12 ? (
            <Pressable onPress={() => router.push('/catalogo')} style={{ paddingVertical: spacing.sm }}>
              <Text style={{ color: colors.accent }}>Ver más en el Catálogo ›</Text>
            </Pressable>
          ) : null}
        </Section>
      ) : null}

      {results && term.length >= 2 ? (
        <Section title="Sellado con precio">
          <Row
            icon="pricetag-outline"
            title={`Buscar «${q.trim()}» en el sellado`}
            subtitle="Cajas, ETB y sobres con su precio"
            onPress={() => router.push({ pathname: '/sellado/buscar', params: { q: q.trim() } })}
          />
        </Section>
      ) : null}

      {nothing ? <Muted style={{ marginTop: spacing.lg, textAlign: 'center' }}>No he encontrado nada con «{q.trim()}».</Muted> : null}
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: spacing.lg }}>
      <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 4 }}>{title.toUpperCase()}</Text>
      {children}
    </View>
  );
}

function Row({
  title,
  subtitle,
  onPress,
  thumb,
  icon,
}: {
  title: string;
  subtitle?: string;
  onPress: () => void;
  thumb?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  return (
    <Pressable onPress={onPress} style={[styles.row, { paddingHorizontal: 0 }]} accessibilityRole="button">
      {thumb !== undefined || !icon ? (
        <CardThumb image={thumb} width={40} />
      ) : (
        <View style={{ width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={20} color={colors.text} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? <Muted>{subtitle}</Muted> : null}
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 18 }}>›</Text>
    </Pressable>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
