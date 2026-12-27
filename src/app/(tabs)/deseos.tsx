import { router } from 'expo-router';
import { FlatList, Pressable, Text, View } from 'react-native';
import { CardThumb, EmptyState, Muted, styles } from '@/components/ui';
import { cardmarketPrice, eur } from '@/lib/pricing';
import { useStore } from '@/lib/store';
import { languageLabel } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';
import { cardKey, useCardDetails } from '@/lib/useCardDetails';

export default function WishlistScreen() {
  const { wishlist, removeFromWishlist } = useStore();
  const { details } = useCardDetails(wishlist);

  if (wishlist.length === 0) {
    return (
      <EmptyState
        title="Tu lista de deseos está vacía"
        hint="Añade cartas desde el Catálogo y pon un precio objetivo para saber cuándo comprar."
      />
    );
  }

  const rows = wishlist.map((w) => {
    const d = details[cardKey(w.lang, w.cardId)];
    const p = cardmarketPrice(d, d?.variants?.normal === false ? 'holo' : 'normal');
    const price = p?.trend ?? p?.avg;
    const hit = w.maxPrice !== undefined && price !== undefined && price <= w.maxPrice;
    return { w, price, hit };
  });
  // Primero las que ya están por debajo de tu precio objetivo.
  rows.sort((a, b) => Number(b.hit) - Number(a.hit));
  const hits = rows.filter((r) => r.hit).length;

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={{ paddingBottom: 120 }}
        data={rows}
        keyExtractor={(r) => r.w.id}
        ListHeaderComponent={
          hits > 0 ? (
            <Text style={{ color: colors.positive, fontWeight: '700', padding: spacing.lg }}>
              🔔 {hits} carta(s) por debajo de tu precio objetivo
            </Text>
          ) : undefined
        }
        renderItem={({ item: { w, price, hit } }) => (
          <Pressable
            style={[styles.row, hit && { backgroundColor: '#15301F' }]}
            onPress={() => router.push(`/card/${w.lang}/${w.cardId}`)}
            onLongPress={() => removeFromWishlist(w.id)}
          >
            <CardThumb image={w.image} width={48} number={w.localId} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {w.name}
              </Text>
              <Muted>
                {w.setName} · {w.localId} · {languageLabel(w.lang)}
              </Muted>
              {w.maxPrice !== undefined ? <Muted>Objetivo: {eur(w.maxPrice)}</Muted> : null}
            </View>
            <Text style={{ color: hit ? colors.positive : colors.text, fontWeight: '700' }}>{eur(price)}</Text>
          </Pressable>
        )}
        ListFooterComponent={<Muted style={{ textAlign: 'center', padding: spacing.lg }}>Mantén pulsada una carta para quitarla.</Muted>}
      />
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
