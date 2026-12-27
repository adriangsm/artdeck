import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SealedForm } from '@/components/SealedForm';
import { Button, Card, Chip, ChipRow, Muted, styles } from '@/components/ui';
import { sealedCsv, shareFile } from '@/lib/exportCsv';
import { eur, round2 } from '@/lib/pricing';
import { refreshSealedPrices } from '@/lib/sealedPrices';
import { useStore } from '@/lib/store';
import { languageLabel } from '@/lib/tcgdex';
import { colors, radius, spacing } from '@/lib/theme';
import { SEALED_KINDS, type SealedItem } from '@/lib/types';

/** Tu producto sellado: lo que tienes (con su valor) y lo que quieres comprar. */
export default function SealedScreen() {
  const { sealed = [], addSealed, updateSealed, settings } = useStore();
  const params = useLocalSearchParams<{ manual?: string }>();
  const [adding, setAdding] = useState(params.manual === '1');
  const [tab, setTab] = useState<'tengo' | 'quiero'>('tengo');
  const [msg, setMsg] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  const owned = sealed.filter((s) => !s.wanted);
  const wanted = sealed.filter((s) => s.wanted);
  const value = round2(owned.reduce((n, s) => n + (s.marketPrice ?? s.purchasePrice ?? 0) * s.quantity, 0));
  const invested = round2(owned.reduce((n, s) => n + (s.purchasePrice ?? 0) * s.quantity, 0));
  const pl = round2(value - invested);
  const linked = sealed.some((s) => s.tcg);

  useEffect(() => {
    if (params.manual === '1') setAdding(true);
  }, [params.manual]);

  useEffect(() => {
    if (!settings.priceServer || !linked) return;
    setUpdating(true);
    refreshSealedPrices(sealed, updateSealed)
      .catch(() => 0)
      .finally(() => setUpdating(false));
    // Solo al abrir la pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.priceServer]);

  const exportCsv = async () => {
    const r = await shareFile(`artdeck-sellado-${new Date().toISOString().slice(0, 10)}.csv`, sealedCsv(sealed));
    if (r !== 'cancelled') setMsg('Archivo creado: ábrelo con Excel o Numbers.');
  };

  const list = tab === 'tengo' ? owned : wanted;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'Producto sellado' }} />
      <Card>
        <Muted>Valor de tu sellado</Muted>
        <Text style={{ color: colors.text, fontSize: 28, fontWeight: '800' }}>{eur(value)}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm }}>
          <Muted>{owned.reduce((n, s) => n + s.quantity, 0)} productos</Muted>
          <Muted>Invertido {eur(invested)}</Muted>
          {invested > 0 ? (
            <Text style={{ color: pl >= 0 ? colors.positive : colors.negative, fontWeight: '700' }}>
              {pl >= 0 ? '+' : ''}
              {eur(pl)}
            </Text>
          ) : null}
        </View>
        <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>
          {updating
            ? 'Actualizando precios…'
            : 'Los productos buscados se actualizan solos (Cardmarket en euros o TCGplayer de EE. UU., según elegiste). Los añadidos a mano usan el valor que pongas o lo que pagaste.'}
        </Muted>
      </Card>

      <View style={{ marginTop: spacing.md }}>
        <Button label="🔎 Buscar sellado con precio" onPress={() => router.push('/sellado/buscar')} />
      </View>
      {!settings.priceServer ? (
        <Muted style={{ marginTop: spacing.sm, fontSize: 12 }}>
          Para buscar con precio necesitas tu servidor (Ajustes → Servidor de precios). Mientras, puedes añadirlo a mano.
        </Muted>
      ) : null}

      {adding ? (
        <SealedForm
          onSave={(item) => {
            addSealed(item);
            setAdding(false);
            setTab(item.wanted ? 'quiero' : 'tengo');
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button label="📷 Código" variant="secondary" onPress={() => router.push('/sellado/codigo')} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="+ A mano" variant="secondary" onPress={() => setAdding(true)} />
          </View>
        </View>
      )}
      {msg ? <Text style={{ color: colors.positive, marginTop: spacing.sm }}>✓ {msg}</Text> : null}

      <View style={{ marginTop: spacing.lg }}>
        <ChipRow>
          <Chip label={`📦 Tengo (${owned.length})`} active={tab === 'tengo'} onPress={() => setTab('tengo')} />
          <Chip label={`⭐ Quiero (${wanted.length})`} active={tab === 'quiero'} onPress={() => setTab('quiero')} />
        </ChipRow>
      </View>

      {list.length === 0 && !adding ? (
        <Muted style={{ textAlign: 'center', marginTop: spacing.xl }}>
          {tab === 'tengo' ? 'Aún no has añadido producto sellado.' : 'Marca como «Lo quiero» lo que quieras comprar y te aviso si baja.'}
        </Muted>
      ) : null}
      {list.map((s) => (
        <SealedRow key={s.id} s={s} />
      ))}
      {sealed.length > 0 ? (
        <Pressable onPress={exportCsv} accessibilityRole="button" style={{ marginTop: spacing.xl, alignSelf: 'center', padding: spacing.sm }}>
          <Text style={{ color: colors.textMuted, textDecorationLine: 'underline' }}>Exportar a Excel</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

function SealedRow({ s }: { s: SealedItem }) {
  const unit = s.marketPrice ?? s.purchasePrice;
  const diff = !s.wanted && s.marketPrice !== undefined && s.purchasePrice ? s.marketPrice - s.purchasePrice : undefined;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/sellado/[id]', params: { id: s.id } })}
      style={[styles.row, { paddingHorizontal: 0, gap: spacing.md }]}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: radius.sm,
          backgroundColor: '#fff',
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {s.tcg?.image ? (
          <Image source={{ uri: s.tcg.image }} style={{ width: 52, height: 52 }} contentFit="contain" />
        ) : (
          <Text style={{ fontSize: 24 }}>📦</Text>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {s.name}
        </Text>
        <Muted>
          {SEALED_KINDS.find((k) => k.code === s.kind)?.label} · {s.game === 'onepiece' ? 'One Piece' : 'Pokémon'} · {languageLabel(s.lang)}{' '}
          · x{s.quantity}
        </Muted>
        <Muted style={{ fontSize: 11 }}>
          {s.wanted
            ? s.target !== undefined
              ? `Aviso si baja de ${eur(s.target)}`
              : 'Sin precio de aviso'
            : s.purchasePrice !== undefined
              ? `Pagado ${eur(s.purchasePrice)}`
              : 'Sin precio de compra'}
          {s.priceSource === 'tcgplayer' ? ' · precio EE. UU. automático' : s.priceSource === 'cardmarket' ? ' · Cardmarket automático' : s.priceDate ? ` · valor del ${s.priceDate.slice(0, 10)}` : ''}
        </Muted>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>
          {eur(unit !== undefined ? (s.wanted ? unit : unit * s.quantity) : undefined)}
        </Text>
        {diff !== undefined && s.purchasePrice ? (
          <Text style={{ color: diff >= 0 ? colors.positive : colors.negative, fontSize: 12, fontWeight: '600' }}>
            {diff >= 0 ? '+' : ''}
            {Math.round((diff / s.purchasePrice) * 100)} %
          </Text>
        ) : null}
        {s.wanted && s.target !== undefined && unit !== undefined && unit <= s.target ? (
          <Text style={{ color: colors.positive, fontSize: 12, fontWeight: '700' }}>🎯 ¡A tu precio!</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
