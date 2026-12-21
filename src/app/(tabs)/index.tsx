import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { CardThumb, EmptyState, Loading, Muted, styles } from '@/components/ui';
import { useStore } from '@/lib/store';
import { listOpSets, searchOp } from '@/lib/onepiece';
import { fillMissingImages, languageLabel, listSets, searchCards, type CardBrief, type SetBrief } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';

export default function CatalogScreen() {
  const { settings, ready, updateSettings } = useStore();
  const game = settings.game ?? 'pokemon';
  const op = game === 'onepiece';
  // One Piece: catálogo en inglés.
  const lang = op ? 'en' : settings.catalogLang;
  const [sets, setSets] = useState<SetBrief[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CardBrief[] | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!ready) return;
    setSets(null);
    setError(null);
    (op ? listOpSets() : listSets(lang)).then(setSets, (e: Error) => setError(e.message));
  }, [lang, ready, op]);

  // Búsqueda por nombre con un pequeño retardo mientras escribes.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    setSearching(true);
    const t = setTimeout(() => {
      (op ? searchOp(q) : searchCards(lang, q))
        .then(async (r) => {
          setResults(r);
          if (op) return;
          const filled = await fillMissingImages(lang, r);
          if (filled !== r) setResults((cur) => (cur === r ? filled : cur));
        })
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 350);
    return () => clearTimeout(t);
  }, [query, lang, op]);

  return (
    <View style={styles.screen}>
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm }}>
        <View style={{ flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: 10, padding: 3, marginBottom: spacing.md }}>
          {(['pokemon', 'onepiece'] as const).map((g) => (
            <Pressable
              key={g}
              onPress={() => {
                setQuery('');
                updateSettings({ game: g });
              }}
              accessibilityLabel={g === 'pokemon' ? 'Catálogo Pokémon' : 'Catálogo One Piece'}
              style={{
                flex: 1,
                paddingVertical: 7,
                borderRadius: 8,
                alignItems: 'center',
                backgroundColor: game === g ? colors.accent : 'transparent',
              }}
            >
              <Text style={{ color: game === g ? '#111' : colors.text, fontWeight: '700' }}>
                {g === 'pokemon' ? 'Pokémon' : 'One Piece'}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar carta por nombre…"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { flex: 1 }]}
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          {!op ? (
            <Pressable
              onPress={() => router.push('/escanear')}
              accessibilityLabel="Escanear carta con la cámara"
              style={{ width: 46, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="scan-outline" size={22} color="#111" />
            </Pressable>
          ) : null}
        </View>
        <Muted style={{ marginTop: spacing.sm }}>
          {op ? 'One Piece · catálogo en inglés · precios de TCGplayer en €' : `Pokémon · catálogo en ${languageLabel(lang)}`}
        </Muted>
      </View>

      {results !== null ? (
        searching && results.length === 0 ? (
          <Loading />
        ) : results.length === 0 ? (
          <EmptyState title="Sin resultados" hint="Prueba con otro nombre o cambia el idioma del catálogo en Ajustes." />
        ) : (
          <FlatList
            key="resultados"
            data={results}
            keyExtractor={(c) => c.id}
            numColumns={3}
            contentContainerStyle={{ padding: spacing.md }}
            renderItem={({ item }) => (
              <Pressable style={{ flex: 1 / 3, padding: spacing.xs }} onPress={() => router.push(`/card/${lang}/${item.id}`)}>
                <CardThumb image={item.image} width={105} name={item.name} number={item.localId} />
                <Text numberOfLines={1} style={[styles.muted, { marginTop: 4 }]}>
                  {item.name} · {op ? item.localId : item.id}
                </Text>
              </Pressable>
            )}
          />
        )
      ) : error ? (
        <EmptyState title="No se pudo cargar el catálogo" hint={`${error}. Comprueba tu conexión.`} />
      ) : !sets ? (
        <Loading />
      ) : (
        <FlatList
          key="expansiones"
          data={sets}
          keyExtractor={(s) => s.id}
          renderItem={({ item }) => (
            <Pressable style={styles.row} onPress={() => router.push(`/set/${lang}/${op ? `op:${item.id}` : item.id}`)}>
              <View style={{ width: 72, height: 36, justifyContent: 'center' }}>
                {item.logo ? <Image source={{ uri: `${item.logo}.webp` }} style={{ width: 72, height: 36 }} contentFit="contain" /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Muted>{op ? item.id : `${item.id} · ${item.cardCount.total} cartas`}</Muted>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
