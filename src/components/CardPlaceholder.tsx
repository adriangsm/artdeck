import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/lib/theme';

// Carta "pendiente de imagen": se muestra cuando ninguna base de datos tiene
// todavía la imagen. Imita una carta con el sello de ArtDeck, para que el
// catálogo se vea completo y cuidado aunque falten escaneos.

export function CardPlaceholder({
  name,
  number,
  setName,
  rarity,
  size = 'small',
}: {
  name?: string;
  number?: string;
  setName?: string;
  rarity?: string;
  size?: 'tiny' | 'small' | 'large';
}) {
  const large = size === 'large';
  const tiny = size === 'tiny';
  return (
    <View style={[styles.card, { padding: tiny ? 3 : large ? 14 : 6, borderRadius: tiny ? 4 : large ? 12 : 7 }]}>
      <View style={[styles.frame, { borderRadius: tiny ? 3 : large ? 8 : 5 }]}>
        <Image
          source={require('../../assets/logo-mark-clear.png')}
          style={[styles.mark, tiny ? { width: 22, height: 22 } : large ? { width: 120, height: 120 } : { width: 44, height: 44 }]}
          contentFit="contain"
        />
        {!tiny && name ? (
          <Text numberOfLines={large ? 2 : 3} style={[styles.name, { fontSize: large ? 22 : 11 }]}>
            {name}
          </Text>
        ) : null}
        {number ? <Text style={[styles.number, { fontSize: tiny ? 9 : large ? 14 : 10 }]}>{number}</Text> : null}
        {large ? (
          <View style={styles.footer}>
            {setName ? (
              <Text numberOfLines={1} style={styles.footerText}>
                {setName}
                {rarity ? ` · ${rarity}` : ''}
              </Text>
            ) : null}
            <Text style={styles.soon}>Imagen próximamente</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#1B1E27',
    borderWidth: 1,
    borderColor: 'rgba(245,197,66,0.35)',
  },
  frame: {
    flex: 1,
    borderWidth: 1,
    borderColor: 'rgba(245,197,66,0.18)',
    backgroundColor: '#14161D',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    overflow: 'hidden',
  },
  mark: { position: 'absolute', opacity: 0.12 },
  name: { color: colors.text, fontWeight: '700', textAlign: 'center' },
  number: { color: colors.accent, fontWeight: '600', marginTop: 4, letterSpacing: 0.5 },
  footer: { position: 'absolute', bottom: 14, left: 10, right: 10, alignItems: 'center' },
  footerText: { color: colors.textMuted, fontSize: 12 },
  soon: { color: 'rgba(245,197,66,0.7)', fontSize: 11, marginTop: 4, textTransform: 'uppercase', letterSpacing: 1 },
});
