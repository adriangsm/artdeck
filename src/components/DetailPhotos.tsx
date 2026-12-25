import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Muted, styles } from '@/components/ui';
import { loadPhoto, pickImage, previewUrl } from '@/lib/imageInput';
import { checkPhoto, enhanceForDefects, type PhotoQuality } from '@/lib/photoQuality';
import { colors, radius, spacing } from '@/lib/theme';

export type DetailSlot =
  | 'fSupIzq'
  | 'fSupDer'
  | 'fInfIzq'
  | 'fInfDer'
  | 'bSupIzq'
  | 'bSupDer'
  | 'bInfIzq'
  | 'bInfDer'
  | 'rasanteF'
  | 'rasanteB';

export const DETAIL_LABELS: Record<DetailSlot, string> = {
  fSupIzq: 'Anverso ↖',
  fSupDer: 'Anverso ↗',
  fInfIzq: 'Anverso ↙',
  fInfDer: 'Anverso ↘',
  bSupIzq: 'Reverso ↖',
  bSupDer: 'Reverso ↗',
  bInfIzq: 'Reverso ↙',
  bInfDer: 'Reverso ↘',
  rasanteF: 'Luz rasante anverso',
  rasanteB: 'Luz rasante reverso',
};

/** Etiqueta para la IA (sin flechas, que no siempre se leen bien). */
export const DETAIL_AI_LABELS: Record<DetailSlot, string> = {
  fSupIzq: 'ANVERSO esq. sup. izq.',
  fSupDer: 'ANVERSO esq. sup. der.',
  fInfIzq: 'ANVERSO esq. inf. izq.',
  fInfDer: 'ANVERSO esq. inf. der.',
  bSupIzq: 'REVERSO esq. sup. izq.',
  bSupDer: 'REVERSO esq. sup. der.',
  bInfIzq: 'REVERSO esq. inf. izq.',
  bInfDer: 'REVERSO esq. inf. der.',
  rasanteF: 'ANVERSO luz rasante',
  rasanteB: 'REVERSO luz rasante',
};

export interface DetailPhoto {
  photo: HTMLCanvasElement;
  uri: string;
  quality: PhotoQuality | null;
}

const CORNERS: DetailSlot[] = ['fSupIzq', 'fSupDer', 'fInfIzq', 'fInfDer', 'bSupIzq', 'bSupDer', 'bInfIzq', 'bInfDer'];
const RAKING: DetailSlot[] = ['rasanteF', 'rasanteB'];

/** Primeros planos de las 4 esquinas por delante y por detrás, y fotos con luz rasante. */
export function DetailPhotos({
  value,
  onChange,
}: {
  value: Partial<Record<DetailSlot, DetailPhoto>>;
  onChange: (v: Partial<Record<DetailSlot, DetailPhoto>>) => void;
}) {
  const [enhanced, setEnhanced] = useState<{ slot: DetailSlot; uri: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function take(slot: DetailSlot) {
    setError(null);
    // Cámara del sistema: enfoca de cerca mucho mejor que el visor del navegador.
    const file = await pickImage(true);
    if (!file) return;
    try {
      const photo = await loadPhoto(file, 1800);
      const quality = checkPhoto(photo, { area: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }, closeUp: true });
      onChange({ ...value, [slot]: { photo, uri: previewUrl(photo, 500), quality } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer la foto');
    }
  }

  const tile = (slot: DetailSlot, wide = false) => {
    const d = value[slot];
    const bad = d?.quality && !d.quality.ok;
    return (
      <View key={slot} style={{ width: wide ? '50%' : '25%', padding: 3 }}>
        <Pressable
          onPress={() => take(slot)}
          accessibilityLabel={`Foto: ${DETAIL_LABELS[slot]}`}
          style={{
            aspectRatio: wide ? 1.4 : 1,
            borderRadius: radius.sm,
            borderWidth: 1,
            borderStyle: d ? 'solid' : 'dashed',
            borderColor: bad ? colors.negative : d ? colors.positive : colors.border,
            backgroundColor: colors.surfaceAlt,
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {d ? (
            <Image source={{ uri: d.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          ) : (
            <Text style={{ color: colors.textMuted, fontSize: 22 }}>＋</Text>
          )}
        </Pressable>
        <Text
          numberOfLines={1}
          style={{ color: bad ? colors.negative : colors.textMuted, fontSize: 10, textAlign: 'center', marginTop: 2 }}
        >
          {bad ? '⚠ ' : d ? '✓ ' : ''}
          {DETAIL_LABELS[slot]}
        </Text>
        {d && RAKING.includes(slot) ? (
          <Text
            onPress={() => setEnhanced(enhanced?.slot === slot ? null : { slot, uri: enhanceForDefects(d.photo) })}
            style={{ color: colors.accent, fontSize: 11, textAlign: 'center', fontWeight: '600' }}
          >
            {enhanced?.slot === slot ? 'Ocultar realzada' : 'Ver realzada'}
          </Text>
        ) : null}
      </View>
    );
  };

  const issues = (Object.keys(value) as DetailSlot[]).map((s) => ({ s, q: value[s]?.quality })).filter((x) => x.q && !x.q.ok);

  return (
    <View>
      <Text style={styles.rowTitle}>Esquinas de cerca</Text>
      <Muted style={{ marginTop: 2, marginBottom: spacing.sm }}>
        Acerca el móvil a cada esquina (que ocupe casi toda la foto) y toca la pantalla para enfocar. Mejor con luz de día y sin funda.
      </Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 }}>{CORNERS.map((s) => tile(s))}</View>
      <Text style={[styles.rowTitle, { marginTop: spacing.md }]}>Luz rasante</Text>
      <Muted style={{ marginTop: 2, marginBottom: spacing.sm }}>
        Apaga la luz del techo y pon una linterna (o la del otro móvil) casi pegada a la mesa, de lado. Así se ven rayas y abolladuras que
        de frente no se ven. Con «Ver realzada» se marcan aún más.
      </Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 }}>{RAKING.map((s) => tile(s, true))}</View>
      {enhanced ? (
        <View style={{ marginTop: spacing.sm }}>
          <Image
            source={{ uri: enhanced.uri }}
            style={{
              width: '100%',
              aspectRatio: value[enhanced.slot] ? value[enhanced.slot]!.photo.width / value[enhanced.slot]!.photo.height : 1,
              borderRadius: radius.sm,
            }}
            resizeMode="contain"
            accessibilityLabel="Foto realzada para ver defectos"
          />
          <Muted style={{ fontSize: 11, marginTop: 4 }}>
            Las rayas y marcas se ven como líneas claras u oscuras. El relieve de la carta también sale: compáralo con otra carta.
          </Muted>
        </View>
      ) : null}
      {issues.map(({ s, q }) => (
        <Text key={s} style={{ color: colors.negative, marginTop: 6, fontSize: 13 }}>
          {DETAIL_LABELS[s]}: {q!.issues[0]}
        </Text>
      ))}
      {error ? <Text style={{ color: colors.negative, marginTop: spacing.sm }}>{error}</Text> : null}
    </View>
  );
}

/** Aviso de calidad bajo la foto del anverso o reverso. */
export function QualityNote({ quality }: { quality: PhotoQuality | null | undefined }) {
  if (!quality) return null;
  if (quality.ok) return <Text style={{ color: colors.positive, fontSize: 13, marginTop: 6 }}>✓ Foto nítida y bien iluminada</Text>;
  return (
    <View style={{ marginTop: 6 }}>
      {quality.issues.map((i) => (
        <Text key={i} style={{ color: colors.negative, fontSize: 13 }}>
          ⚠ {i}
        </Text>
      ))}
    </View>
  );
}
