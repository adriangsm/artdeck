import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useAlerts } from '@/lib/alerts';
import { colors } from '@/lib/theme';

export function AlertsBell() {
  const { unseen } = useAlerts();
  return (
    <Pressable
      onPress={() => router.push('/alertas')}
      hitSlop={10}
      style={{ paddingHorizontal: 12 }}
      accessibilityLabel="Alertas de precio"
    >
      <Ionicons name={unseen > 0 ? 'notifications' : 'notifications-outline'} size={22} color={unseen > 0 ? colors.accent : colors.text} />
      {unseen > 0 ? (
        <View
          style={{
            position: 'absolute',
            right: 8,
            top: -4,
            backgroundColor: colors.negative,
            borderRadius: 9,
            minWidth: 18,
            height: 18,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 4,
          }}
        >
          <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{unseen > 9 ? '9+' : unseen}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
