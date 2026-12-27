import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { PriceChart } from '@/components/PriceChart';
import { SealedForm } from '@/components/SealedForm';
import { Button, Card, EmptyState, Muted, SectionTitle, styles } from '@/components/ui';
import type { PricePoint } from '@/lib/history';
import { usdPerEur } from '@/lib/onepiece';
import { eur, round2 } from '@/lib/pricing';
import {
  getSealedProducts,
  listSealedGroups,
  loadSealedHistory,
  catalogInfo,
  loosePack,
  openOrKeep,
  refEur,
  sealedWatchId,
  type OpenOrKeep,
} from '@/lib/sealedPrices';
import { useStore } from '@/lib/store';
import { languageLabel } from '@/lib/tcgdex';
import { colors, radius, spacing } from '@/lib/theme';
import { SEALED_KINDS } from '@/lib/types';

/** Ficha de un producto sellado: precio, evolución, ¿abrir o guardar? y edición. */
export default function SealedDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { sealed = [], updateSealed, removeSealed } = useStore();
  const item = sealed.find((s) => s.id === id);
  const [editing, setEditing] = useState(false);
  const [history, setHistory] = useState<PricePoint[]>([]);
  const [advice, setAdvice] = useState<OpenOrKeep | null>(null);

  useEffect(() => {
    if (!item?.tcg) return;
    loadSealedHistory().then((h) => setHistory(h[sealedWatchId(item.tcg!)] ?? []));
  }, [item?.tcg]);

  useEffect(() => {
    if (!item) return;
    let alive = true;
    (async () => {
      let loose: number | undefined;
      let released: string | undefined;
      if (item.tcg) {
        try {
          const [rate, products, groups] = await Promise.all([
            usdPerEur(),
            getSealedProducts(item.tcg.cat, item.tcg.group),
            listSealedGroups(item.tcg.cat),
          ]);
          const pack = loosePack(products);
          loose = pack ? refEur(pack, rate) : undefined;
          released = groups.find((g) => g.id === item.tcg!.group)?.fecha;
        } catch {
          /* sin datos del catálogo: consejo con lo que haya */
        }
      }
      const h = item.tcg ? (await loadSealedHistory())[sealedWatchId(item.tcg)] : undefined;
      if (alive)
        setAdvice(
          openOrKeep({
            name: item.name,
            cat: item.tcg?.cat ?? (item.game === 'onepiece' ? 'onepiece' : 'pokemon'),
            price: item.marketPrice,
            loose,
            history: h,
            released,
          }),
        );
    })();
    return () => {
      alive = false;
    };
  }, [item]);

  if (!item) return <EmptyState title="Este producto ya no está en tu sellado" />;

  const remove = () => {
    // eslint-disable-next-line no-alert
    if (Platform.OS === 'web' && !globalThis.confirm?.(`¿Quitar ${item.name}?`)) return;
    removeSealed(item.id);
    router.back();
  };

  const unit = item.marketPrice ?? item.purchasePrice;
  const diff =
    !item.wanted && item.marketPrice !== undefined && item.purchasePrice ? round2(item.marketPrice - item.purchasePrice) : undefined;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: item.wanted ? 'Lo quiero' : 'Tu sellado' }} />
      <View style={{ flexDirection: 'row', gap: spacing.lg }}>
        <View
          style={{
            width: 120,
            height: 120,
            borderRadius: radius.md,
            backgroundColor: '#fff',
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {item.tcg?.image ? (
            <Image source={{ uri: item.tcg.image.replace('_200w', '_400w') }} style={{ width: 120, height: 120 }} contentFit="contain" />
          ) : (
            <Text style={{ fontSize: 48 }}>📦</Text>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, { fontSize: 17 }]}>{item.name}</Text>
          <Muted style={{ marginTop: 4 }}>
            {SEALED_KINDS.find((k) => k.code === item.kind)?.label} · {item.game === 'onepiece' ? 'One Piece' : 'Pokémon'} ·{' '}
            {languageLabel(item.lang)}
          </Muted>
          {item.tcg?.set ? <Muted>{item.tcg.set}</Muted> : null}
          <Muted>
            {item.wanted ? 'En tu lista «Quiero»' : `Tienes ${item.quantity}`}
            {item.purchasePrice !== undefined && !item.wanted ? ` · pagado ${eur(item.purchasePrice)}/u` : ''}
          </Muted>
        </View>
      </View>

      <Card style={{ marginTop: spacing.lg }}>
        <Muted>Precio actual</Muted>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
          <Text style={{ color: colors.text, fontSize: 28, fontWeight: '800' }}>{eur(unit)}</Text>
          {item.usd ? <Muted>({item.usd.toFixed(2)} $)</Muted> : null}
          {diff !== undefined && item.purchasePrice ? (
            <Text style={{ color: diff >= 0 ? colors.positive : colors.negative, fontWeight: '700' }}>
              {diff >= 0 ? '+' : ''}
              {eur(diff)} ({Math.round((diff / item.purchasePrice) * 100)} %)
            </Text>
          ) : null}
        </View>
        {!item.wanted && item.quantity > 1 && unit !== undefined ? <Muted>Total: {eur(unit * item.quantity)}</Muted> : null}
        {item.wanted && item.target !== undefined ? (
          <Text style={{ color: unit !== undefined && unit <= item.target ? colors.positive : colors.textMuted, marginTop: 4 }}>
            {unit !== undefined && unit <= item.target ? '🎯 ¡Ya está a tu precio!' : `Te aviso cuando baje de ${eur(item.target)}.`}
          </Text>
        ) : null}
        <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>
          {(item.priceSource === 'tcgplayer' || item.priceSource === 'cardmarket') && item.tcg
            ? `${catalogInfo(item.tcg.cat).note}${item.priceDate ? ` Actualizado el ${item.priceDate.slice(0, 10).split('-').reverse().join('/')}.` : ''}`
            : item.marketPrice !== undefined
              ? `Valor puesto a mano${item.priceDate ? ` el ${item.priceDate.slice(0, 10).split('-').reverse().join('/')}` : ''}.`
              : 'Sin valor actual: búscalo en «Buscar sellado con precio» para tenerlo automático, o pon el valor a mano.'}
        </Muted>
      </Card>

      {item.tcg ? (
        <>
          <SectionTitle>Evolución del precio</SectionTitle>
          <PriceChart points={history} estimated={false} />
        </>
      ) : null}

      {advice && !item.wanted ? (
        <Card style={{ marginTop: spacing.lg }}>
          <Text style={[styles.rowTitle, { color: colors.accent }]}>¿Abrir o guardar? {advice.title}</Text>
          {advice.reasons.map((r) => (
            <Text key={r} style={{ color: colors.text, marginTop: 6, lineHeight: 20 }}>
              • {r}
            </Text>
          ))}
          <Muted style={{ fontSize: 11, marginTop: spacing.sm }}>Orientativo, no es asesoramiento financiero.</Muted>
        </Card>
      ) : null}

      {editing ? (
        <SealedForm
          initial={item}
          onSave={(patch) => {
            updateSealed(item.id, patch);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
          onRemove={remove}
        />
      ) : (
        <View style={{ marginTop: spacing.lg }}>
          <Button label="Editar" variant="secondary" onPress={() => setEditing(true)} />
          {item.wanted ? (
            <Button label="📦 Ya lo tengo" onPress={() => updateSealed(item.id, { wanted: undefined, target: undefined })} />
          ) : (
            <Button label="🎁 Lo he abierto" onPress={() => router.push({ pathname: '/aperturas', params: { desde: item.id } })} />
          )}
          <Button label="Quitar" variant="danger" onPress={remove} />
        </View>
      )}
    </ScrollView>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
