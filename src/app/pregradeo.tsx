import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { CameraViewfinder, liveCameraSupported } from '@/components/CameraViewfinder';
import { CenteringEditor } from '@/components/CenteringEditor';
import { MarketPanel } from '@/components/MarketPanel';
import { Button, Card, Muted, SectionTitle, styles } from '@/components/ui';
import { autoDetect, measure, type CenteringLines } from '@/lib/centering';
import { CONDITION_OPTIONS, estimateGrades, formatCentering, gradeText, type Aspect } from '@/lib/grading';
import { cameraSupported, loadPhoto, pickImage, previewUrl } from '@/lib/imageInput';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/lib/theme';

interface Side {
  uri: string;
  aspect: number;
  lines: CenteringLines;
}

type Step = 'front' | 'back' | 'condition' | 'result';
const MARGIN = 0.07;

export default function PregradeScreen() {
  const params = useLocalSearchParams<{ lang?: string; cardId?: string; name?: string; itemId?: string }>();
  const { collection, updateCollectionItem } = useStore();
  const [step, setStep] = useState<Step>('front');
  const [front, setFront] = useState<Side | null>(null);
  const [back, setBack] = useState<Side | null>(null);
  const [camera, setCamera] = useState<'front' | 'back' | null>(null);
  const [cond, setCond] = useState<Partial<Record<Aspect, number>>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const item = params.itemId ? collection.find((c) => c.id === params.itemId) : undefined;

  async function applyPhoto(which: 'front' | 'back', photo: HTMLCanvasElement) {
    const side: Side = { uri: previewUrl(photo, 1400), aspect: photo.height / photo.width, lines: autoDetect(photo) };
    (which === 'front' ? setFront : setBack)(side);
    setCamera(null);
  }

  async function gallery(which: 'front' | 'back') {
    setError(null);
    const file = await pickImage(false);
    if (!file) return;
    try {
      applyPhoto(which, await loadPhoto(file, 2200));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer la foto');
    }
  }

  async function shoot(which: 'front' | 'back') {
    setError(null);
    if (liveCameraSupported()) return setCamera(which);
    const file = await pickImage(true);
    if (file) applyPhoto(which, await loadPhoto(file, 2200)).catch(() => {});
  }

  const centering = useMemo(() => {
    const f = front ? measure(front.lines, front.aspect) : undefined;
    const b = back ? measure(back.lines, back.aspect) : undefined;
    return f ? { f, b, front: Math.max(f.lr, f.tb), back: b ? Math.max(b.lr, b.tb) : undefined } : undefined;
  }, [front, back]);

  const complete = cond.corners !== undefined && cond.edges !== undefined && cond.surface !== undefined;
  const estimates = useMemo(
    () => (centering && complete ? estimateGrades({ front: centering.front, back: centering.back }, cond as Record<Aspect, number>) : []),
    [centering, complete, cond],
  );

  function save() {
    if (!item || !centering) return;
    updateCollectionItem(item.id, {
      pregrade: {
        date: new Date().toISOString(),
        front: formatCentering(centering.front),
        back: centering.back !== undefined ? formatCentering(centering.back) : undefined,
        grades: Object.fromEntries(estimates.map((e) => [e.company.id, gradeText(e)])),
      },
    });
    setSaved(true);
  }

  if (!cameraSupported) {
    return (
      <View style={styles.center}>
        <Muted>El pregradeo funciona en la app instalada desde el navegador (PWA).</Muted>
      </View>
    );
  }

  const sideBlock = (which: 'front' | 'back') => {
    const side = which === 'front' ? front : back;
    const setSide = which === 'front' ? setFront : setBack;
    return (
      <>
        {camera === which ? (
          <CameraViewfinder
            guides
            margin={MARGIN}
            hint={which === 'front' ? 'Carta de frente, recta y sin reflejos' : 'Ahora el reverso, igual de recto'}
            onCancel={() => setCamera(null)}
            onCapture={(c) => applyPhoto(which, c)}
          />
        ) : (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button label={side ? '📷 Repetir foto' : '📷 Cámara'} onPress={() => shoot(which)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Galería" variant="secondary" onPress={() => gallery(which)} />
            </View>
          </View>
        )}
        {side && camera !== which ? (
          <View style={{ marginTop: spacing.md }}>
            <Muted style={{ marginBottom: spacing.sm }}>
              Las líneas amarillas van en el borde de la carta y las azules en el borde del marco interior (donde empieza la ilustración o
              el recuadro). Elige una línea, toca la foto para ponerla y afina con las flechas mirando la lupa.
            </Muted>
            <CenteringEditor uri={side.uri} aspect={side.aspect} lines={side.lines} onChange={(l) => setSide({ ...side, lines: l })} />
          </View>
        ) : null}
      </>
    );
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      {params.name ? <Text style={[styles.rowTitle, { marginBottom: spacing.sm }]}>{params.name}</Text> : null}
      <Steps step={step} onStep={(s) => (s === 'front' || front ? setStep(s) : undefined)} />

      {step === 'front' ? (
        <>
          <SectionTitle>1 · Centrado delantero</SectionTitle>
          <Muted style={{ marginBottom: spacing.md }}>
            Pon la carta sobre una superficie lisa y oscura, haz la foto desde arriba, recta y sin funda (o en funda fina sin reflejos).
          </Muted>
          {sideBlock('front')}
          {front ? <Button label="Siguiente: reverso" onPress={() => setStep('back')} /> : null}
        </>
      ) : null}

      {step === 'back' ? (
        <>
          <SectionTitle>2 · Centrado trasero (recomendado)</SectionTitle>
          <Muted style={{ marginBottom: spacing.md }}>El reverso también cuenta. Si no lo mides, se supone que está bien centrado.</Muted>
          {sideBlock('back')}
          <Button
            label={back ? 'Siguiente: estado' : 'Saltar este paso'}
            variant={back ? 'primary' : 'secondary'}
            onPress={() => setStep('condition')}
          />
        </>
      ) : null}

      {step === 'condition' ? (
        <>
          <SectionTitle>3 · Estado de la carta</SectionTitle>
          <Muted style={{ marginBottom: spacing.sm }}>Sé exigente: los evaluadores miran con lupa y luz rasante.</Muted>
          {(Object.keys(CONDITION_OPTIONS) as Aspect[]).map((a) => (
            <Card key={a} style={{ marginBottom: spacing.md }}>
              <Text style={styles.rowTitle}>{CONDITION_OPTIONS[a].title}</Text>
              <Muted style={{ marginTop: 2, marginBottom: spacing.sm }}>{CONDITION_OPTIONS[a].help}</Muted>
              {CONDITION_OPTIONS[a].options.map((o) => {
                const active = cond[a] === o.value;
                return (
                  <Pressable
                    key={o.label}
                    onPress={() => setCond((c) => ({ ...c, [a]: o.value }))}
                    style={{
                      padding: spacing.sm,
                      borderRadius: radius.sm,
                      marginTop: 4,
                      borderWidth: 1,
                      borderColor: active ? colors.accent : colors.border,
                      backgroundColor: active ? 'rgba(245,197,66,0.12)' : 'transparent',
                    }}
                  >
                    <Text style={{ color: active ? colors.accent : colors.text, fontWeight: '600' }}>{o.label}</Text>
                    {o.hint ? <Text style={styles.muted}>{o.hint}</Text> : null}
                  </Pressable>
                );
              })}
            </Card>
          ))}
          <Button label="Ver estimación" onPress={() => setStep('result')} disabled={!complete} />
          {!complete ? <Muted style={{ marginTop: 6, textAlign: 'center' }}>Elige una opción en cada apartado.</Muted> : null}
        </>
      ) : null}

      {step === 'result' && centering ? (
        <>
          <SectionTitle>Estimación por empresa</SectionTitle>
          <Card>
            <Text style={{ color: colors.text }}>
              Centrado delantero: <Text style={{ fontWeight: '700' }}>{formatCentering(centering.f.lr)}</Text> izq./der. ·{' '}
              <Text style={{ fontWeight: '700' }}>{formatCentering(centering.f.tb)}</Text> arriba/abajo
            </Text>
            <Text style={{ color: colors.text, marginTop: 4 }}>
              Centrado trasero:{' '}
              {centering.b ? (
                <>
                  <Text style={{ fontWeight: '700' }}>{formatCentering(centering.b.lr)}</Text> ·{' '}
                  <Text style={{ fontWeight: '700' }}>{formatCentering(centering.b.tb)}</Text>
                </>
              ) : (
                'sin medir (se supone bueno)'
              )}
            </Text>
          </Card>

          {estimates.map((e) => (
            <View
              key={e.company.id}
              style={[styles.card, { marginTop: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.md }]}
            >
              <View style={{ width: 64 }}>
                <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700' }}>{e.company.id}</Text>
                <Text style={{ color: colors.accent, fontSize: 24, fontWeight: '800' }}>{e.grade > 10 ? '10★' : e.grade}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>
                  {gradeText(e)}
                  {e.company.approximate ? <Text style={styles.muted}> · criterios aproximados</Text> : null}
                </Text>
                {e.limitedBy ? <Muted>Lo que más te limita: {e.limitedBy}</Muted> : <Muted>Nada destacable te limita.</Muted>}
                {e.subgrades ? (
                  <Muted>
                    Subnotas: centrado {e.subgrades.centering} · esquinas {e.subgrades.corners} · bordes {e.subgrades.edges} · superficie{' '}
                    {e.subgrades.surface}
                  </Muted>
                ) : null}
                {e.note ? <Muted style={{ color: colors.accent }}>{e.note}</Muted> : null}
              </View>
            </View>
          ))}

          <Card style={{ marginTop: spacing.md }}>
            <Text style={styles.rowTitle}>Para tener en cuenta</Text>
            <Muted style={{ marginTop: 4 }}>
              Es una estimación orientativa basada en los criterios públicos de cada empresa, tu medición del centrado y lo que has indicado
              del estado. La foto no detecta rayas finas ni líneas de impresión: revísalas tú con luz rasante. La nota real puede variar.
            </Muted>
          </Card>

          {item ? (
            <Button
              label={saved ? 'Guardado en tu colección ✓' : 'Guardar este pregradeo en tu colección'}
              onPress={save}
              disabled={saved}
            />
          ) : null}

          {params.lang && params.cardId ? (
            <>
              <SectionTitle>¿Cuánto vale gradeada?</SectionTitle>
              <MarketPanel lang={params.lang} cardId={params.cardId} />
            </>
          ) : null}

          <Button
            label="Pregradear otra carta"
            variant="secondary"
            onPress={() => {
              setFront(null);
              setBack(null);
              setCond({});
              setSaved(false);
              setStep('front');
            }}
          />
        </>
      ) : null}

      {error ? <Text style={{ color: colors.negative, marginTop: spacing.md }}>{error}</Text> : null}
    </ScrollView>
  );
}

function Steps({ step, onStep }: { step: Step; onStep: (s: Step) => void }) {
  const list: { s: Step; l: string }[] = [
    { s: 'front', l: 'Delante' },
    { s: 'back', l: 'Detrás' },
    { s: 'condition', l: 'Estado' },
    { s: 'result', l: 'Nota' },
  ];
  const idx = list.findIndex((x) => x.s === step);
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {list.map((x, i) => (
        <Pressable key={x.s} onPress={() => i < idx && onStep(x.s)} style={{ flex: 1 }}>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= idx ? colors.accent : colors.surfaceAlt }} />
          <Text style={{ color: i === idx ? colors.text : colors.textMuted, fontSize: 12, marginTop: 4, textAlign: 'center' }}>{x.l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
