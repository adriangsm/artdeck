import { Image } from 'expo-image';
import { Text, View } from 'react-native';
import { colors } from '@/lib/theme';

export function BrandTitle() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Image source={require('../../assets/logo-mark.png')} style={{ width: 28, height: 28, borderRadius: 7 }} />
      <Text style={{ color: colors.text, fontSize: 19, fontWeight: '800', letterSpacing: -0.3 }}>
        Art<Text style={{ color: colors.accent }}>Deck</Text>
      </Text>
    </View>
  );
}
