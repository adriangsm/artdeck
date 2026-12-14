import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { CardThumb, EmptyState, Loading, Muted, styles } from '@/components/ui';
import { imageKey, useStore } from '@/lib/store';
import { fillMissingImages, languageLabel, listSets, searchCards, type CardBrief, type SetBrief } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';

export default function CatalogScreen() {
  const { settings, ready, customImages } = useStore();
  const lang = settings.catalogLang;
  const [sets, setSets] = useState<SetBrief[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CardBrief[] | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!ready) return;
    setSets(null);
    setError(null);
    listSets(lang).then(setSets, (e: Error) => setError(e.message));
  }, [lang, ready]);

  // Búsqueda por nombre con un pequeño retardo mientras escribes.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    setSearching(true);
    const t = setTimeout(() => {
      searchCards(lang, q)
        .then(async (r) => {
          setResults(r);
          const filled = await fillMissingImages(lang, r);
          if (filled !== r) setResults((cur) => (cur === r ? filled : cur));
        })
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 350);
    return () => clearTimeout(t);
  }, [query, lang]);

  return (
    <View style={styles.screen}>
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm }}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar carta por nombre…"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
        <Muted style={{ marginTop: spacing.sm }}>Pokémon · catálogo en {languageLabel(lang)}</Muted>
      </View>

      {results !== null ? (
        searching && results.length === 0 ? (
          <Loading />
        ) : results.length === 0 ? (
          <EmptyState title="Sin resultados" hint="Prueba con otro nombre o cambia el idioma del catálogo en Ajustes." />
        ) : (
          <FlatList
            data={results}
            keyExtractor={(c) => c.id}
            numColumns={3}
            contentContainerStyle={{ padding: spacing.md }}
            renderItem={({ item }) => (
              <Pressable style={{ flex: 1 / 3, padding: spacing.xs }} onPress={() => router.push(`/card/${lang}/${item.id}`)}>
                <CardThumb image={customImages[imageKey(lang, item.id)] ?? item.image} width={105} name={item.name} number={item.localId} />
                <Text numberOfLines={1} style={[styles.muted, { marginTop: 4 }]}>
                  {item.name} · {item.id}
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
          data={sets}
          keyExtractor={(s) => s.id}
          renderItem={({ item }) => (
            <Pressable style={styles.row} onPress={() => router.push(`/set/${lang}/${item.id}`)}>
              <View style={{ width: 72, height: 36, justifyContent: 'center' }}>
                {item.logo ? (
                  <Image source={{ uri: `${item.logo}.webp` }} style={{ width: 72, height: 36 }} contentFit="contain" />
                ) : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Muted>
                  {item.id} · {item.cardCount.total} cartas
                </Muted>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}
