import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { CameraViewfinder, CARD_RATIO, liveCameraSupported } from '@/components/CameraViewfinder';
import { innerCard, keepScanPhoto } from '@/lib/photoHandoff';
import { Button, Card, CardThumb, Chip, ChipRow, Field, Muted, SectionTitle, styles } from '@/components/ui';
import { cameraSupported, loadPhoto, pickImage, previewUrl } from '@/lib/imageInput';
import { warmUpOcr } from '@/lib/ocr';
import { findCandidates, mergeNumbers, numberKey, parseNumbers, type ScanCandidate, type ScanGuess } from '@/lib/scan';
import { readCard } from '@/lib/scanReader';
import { useStore } from '@/lib/store';
import { fillMissingImages, languageLabel, LANGUAGES } from '@/lib/tcgdex';
import { colors, radius, spacing } from '@/lib/theme';

type Phase = 'idle' | 'camera' | 'reading' | 'searching' | 'done';
const SCAN_MARGIN = 0.07;

export default function ScanScreen() {
  const { settings, addToCollection, collection } = useStore();
  const { modo } = useLocalSearchParams<{ modo?: string }>();
  const gradeMode = modo === 'gradear';
  // Última foto completa (con margen alrededor de la carta) para pasarla al pregradeo.
  const lastPhoto = useRef<HTMLCanvasElement | null>(null);
  const [lang, setLang] = useState(settings.catalogLang);
  const [phase, setPhase] = useState<Phase>('idle');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [results, setResults] = useState<ScanCandidate[] | null>(null);
  const [showLangs, setShowLangs] = useState(false);
  const [added, setAdded] = useState<Record<string, number>>({});
  const run = useRef(0);

  // Adelanta la descarga del lector mientras el usuario encuadra la carta.
  useEffect(() => {
    if (cameraSupported) warmUpOcr().catch(() => {});
  }, []);

  async function search(g: ScanGuess, id = ++run.current) {
    setPhase('searching');
    setStatus('Buscando en el catálogo…');
    try {
      const found = await findCandidates(lang, g);
      if (id !== run.current) return;
      setResults(found);
      // Muestra en los campos la carta que ha encajado con el catálogo.
      const top = found[0];
      if (top?.numberMatch) setNumber(top.total ? `${top.localId}/${top.total}` : top.localId);
      if (top && (top.numberMatch || top.nameMatch)) setName(top.name);
      setPhase('done');
      const filled = await fillMissingImages(lang, found);
      if (id === run.current && filled !== found) setResults(filled);
    } catch (e) {
      if (id !== run.current) return;
      setError(e instanceof Error ? e.message : 'No se pudo buscar');
      setPhase('done');
    }
  }

  async function process(photo: HTMLCanvasElement, framed: boolean) {
    const id = ++run.current;
    setResults(null);
    setError(null);
    setPhase('reading');
    setPreview(previewUrl(photo));
    try {
      setStatus('Preparando el lector…');
      await warmUpOcr((p) => setStatus(`Descargando el lector de texto (solo la primera vez)… ${Math.round(p * 100)} %`));
      if (id !== run.current) return;
      let guess = await readCard(photo, framed, setStatus);
      if (id !== run.current) return;
      // Foto de la galería: primero se supone que la carta llena la foto; si no
      // sale nada claro, se lee la foto entera.
      // Cámara: si en la zona del número no sale «número/total», probamos zonas más amplias
      // (la carta puede no estar del todo dentro del marco).
      if (framed && !guess.numbers.some((n) => n.total)) {
        const wide = await readCard(photo, false, setStatus);
        if (id !== run.current) return;
        guess = {
          numbers: mergeNumbers(guess.numbers, wide.numbers),
          names: [...new Set([...guess.names, ...wide.names])],
          nameText: `${guess.nameText ?? ''}\n${wide.nameText ?? ''}`,
        };
      }
      if (!framed) {
        const asFramed = await readCard(photo, true, setStatus);
        if (id !== run.current) return;
        guess = {
          numbers: mergeNumbers(asFramed.numbers, guess.numbers),
          names: [...new Set([...asFramed.names, ...guess.names])],
          nameText: `${asFramed.nameText ?? ''}\n${guess.nameText ?? ''}`,
        };
      }
      const best = guess.numbers[0];
      setName(guess.names[0] ?? '');
      setNumber(best ? (best.total ? `${best.number}/${best.total}` : best.number) : '');
      if (!guess.names.length && !guess.numbers.length) {
        setPhase('done');
        setResults([]);
        setError('No he podido leer la carta. Escribe el nombre o el número abajo, o prueba otra foto con más luz y sin reflejos.');
        return;
      }
      await search(guess, id);
    } catch (e) {
      if (id !== run.current) return;
      setPhase('done');
      setError(e instanceof Error ? e.message : 'No se pudo leer la foto');
    }
  }

  async function fromGallery() {
    setError(null);
    const file = await pickImage(false);
    if (!file) return;
    try {
      const photo = await loadPhoto(file);
      lastPhoto.current = photo;
      process(photo, false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer la foto');
    }
  }

  async function fromCamera() {
    setError(null);
    if (liveCameraSupported()) {
      setPhase('camera');
      return;
    }
    // Sin visor en directo: cámara del sistema.
    const file = await pickImage(true);
    if (file) process(await loadPhoto(file), false).catch(() => {});
  }

  function manualSearch() {
    setError(null);
    const n = number.trim().toUpperCase();
    const numbers = n ? (n.includes('/') ? parseNumbers(n).slice(0, 1) : [{ number: n }]) : [];
    if (!name.trim() && !numbers.length) {
      setError('Escribe al menos el nombre o el número de la carta.');
      return;
    }
    search({ names: name.trim() ? [name.trim()] : [], numbers });
  }

  function grade(c: ScanCandidate) {
    if (lastPhoto.current) keepScanPhoto(lastPhoto.current, c.id);
    const owned = collection.find((x) => x.cardId === c.id && x.lang === lang);
    router.push({
      pathname: '/pregradeo',
      params: { lang, cardId: c.id, name: c.name, foto: lastPhoto.current ? '1' : '0', ...(owned ? { itemId: owned.id } : {}) },
    });
  }

  function quickAdd(c: ScanCandidate) {
    addToCollection({
      game: 'pokemon',
      cardId: c.id,
      lang,
      name: c.name,
      setName: c.setName,
      localId: c.localId,
      image: c.image,
      condition: 'NM',
      finish: 'normal',
      quantity: 1,
    });
    setAdded((a) => ({ ...a, [c.id]: (a[c.id] ?? 0) + 1 }));
  }

  if (!cameraSupported) {
    return (
      <View style={styles.center}>
        <Muted>El escáner funciona en la app instalada desde el navegador (PWA).</Muted>
      </View>
    );
  }

  const busy = phase === 'reading' || phase === 'searching';
  const matches = results?.filter((r) => r.numberMatch) ?? [];
  const others = results?.filter((r) => !r.numberMatch) ?? [];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
    >
      <Card>
        <Text style={styles.rowTitle}>{gradeMode ? 'Paso 1 · Escanea la carta' : 'Escanea una carta'}</Text>
        <Muted style={{ marginTop: 6 }}>
          Pon la carta de frente dentro del marco, con buena luz y sin reflejos. ArtDeck lee el nombre y el número (p. ej. 025/198) y te
          propone la carta. La foto no sale de tu móvil.
        </Muted>
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button label="📷 Cámara" onPress={fromCamera} disabled={busy} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Galería" variant="secondary" onPress={fromGallery} disabled={busy} />
          </View>
        </View>
        {phase === 'camera' ? (
          <CameraViewfinder
            onCancel={() => setPhase(results ? 'done' : 'idle')}
            margin={SCAN_MARGIN}
            onCapture={(full) => {
              lastPhoto.current = full;
              process(innerCard(full, SCAN_MARGIN, CARD_RATIO), true);
            }}
          />
        ) : null}
      </Card>

      <Pressable onPress={() => setShowLangs((v) => !v)} style={{ marginTop: spacing.lg }}>
        <Text style={styles.muted}>
          Idioma de la carta: <Text style={{ color: colors.accent, fontWeight: '700' }}>{languageLabel(lang)}</Text>{' '}
          {showLangs ? '▲' : '(cambiar)'}
        </Text>
      </Pressable>
      {showLangs ? (
        <View style={{ marginTop: spacing.sm }}>
          <ChipRow>
            {LANGUAGES.map((l) => (
              <Chip
                key={l.code}
                label={l.label}
                active={l.code === lang}
                onPress={() => {
                  setLang(l.code);
                  setShowLangs(false);
                }}
              />
            ))}
          </ChipRow>
          <Muted style={{ marginTop: 6 }}>En japonés, coreano o chino se busca por el número y el total de la expansión.</Muted>
        </View>
      ) : null}

      {preview || busy ? (
        <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg, alignItems: 'center' }}>
          {preview ? (
            <Image
              source={{ uri: preview }}
              style={{ width: 90, height: 125, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt }}
              resizeMode="cover"
              accessibilityLabel="Tu foto"
            />
          ) : null}
          <View style={{ flex: 1 }}>{busy ? <Text style={{ color: colors.text }}>{status}</Text> : <Muted>Foto leída.</Muted>}</View>
        </View>
      ) : null}

      {results && !busy ? (
        results.length === 0 ? (
          !error ? (
            <Muted style={{ marginTop: spacing.lg }}>No he encontrado cartas con esos datos. Revisa el nombre o el número.</Muted>
          ) : null
        ) : (
          <>
            {matches.length ? <SectionTitle>{matches.length === 1 ? 'Es esta carta' : '¿Cuál de estas es?'}</SectionTitle> : null}
            <ResultGrid items={matches} lang={lang} added={added} onAdd={quickAdd} onGrade={gradeMode ? grade : undefined} />
            {others.length ? <SectionTitle>{matches.length ? 'Otras con ese nombre' : 'Cartas con ese nombre'}</SectionTitle> : null}
            {others.length && !matches.length && number.trim() ? (
              <Muted style={{ marginBottom: spacing.sm }}>Ninguna tiene el número {number}: elige la tuya o corrige el número.</Muted>
            ) : null}
            <ResultGrid items={others} lang={lang} added={added} onAdd={quickAdd} onGrade={gradeMode ? grade : undefined} />
            <Button label="📷 Escanear otra carta" onPress={fromCamera} />
          </>
        )
      ) : null}
      <SectionTitle>{results?.length ? '¿No es la tuya? Corrige y busca' : 'Lo que he leído'}</SectionTitle>
      <Muted style={{ marginBottom: spacing.sm }}>Puedes corregirlo y volver a buscar.</Muted>
      <Field label="Nombre" value={name} onChangeText={setName} placeholder="p. ej. Charizard ex" autoCorrect={false} />
      <Field
        label="Número (con el total, si lo tiene)"
        value={number}
        onChangeText={setNumber}
        placeholder="p. ej. 025/198 o SWSH050"
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <Button label="Buscar" variant="secondary" onPress={manualSearch} disabled={busy} />

      {error ? <Text style={{ color: colors.negative, marginTop: spacing.md }}>{error}</Text> : null}
    </ScrollView>
  );
}

function ResultGrid({
  items,
  lang,
  added,
  onAdd,
  onGrade,
}: {
  items: ScanCandidate[];
  lang: string;
  added: Record<string, number>;
  onAdd: (c: ScanCandidate) => void;
  /** En modo «Escanear y gradear», el botón principal lleva al pregradeo. */
  onGrade?: (c: ScanCandidate) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.xs }}>
      {items.map((c) => (
        <View key={c.id} style={{ width: '33.33%', padding: spacing.xs }}>
          <Pressable onPress={() => router.push(`/card/${lang}/${c.id}`)} accessibilityLabel={`Ver ${c.name}`}>
            <CardThumb image={c.image} width={105} name={c.name} number={c.localId} />
            <Text numberOfLines={1} style={[styles.rowTitle, { fontSize: 13, marginTop: 4 }]}>
              {c.name}
            </Text>
            <Text numberOfLines={1} style={styles.muted}>
              {c.setName} · {c.localId}
            </Text>
          </Pressable>
          {onGrade ? (
            <Pressable
              onPress={() => onGrade(c)}
              accessibilityLabel={`Pregradear ${c.name}`}
              style={{ marginTop: 4, paddingVertical: 6, borderRadius: radius.sm, alignItems: 'center', backgroundColor: colors.accent }}
            >
              <Text style={{ color: '#111', fontWeight: '700', fontSize: 12 }}>Pregradear →</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => onAdd(c)}
            style={{
              marginTop: 4,
              paddingVertical: 6,
              borderRadius: radius.sm,
              alignItems: 'center',
              backgroundColor: added[c.id] || onGrade ? colors.surfaceAlt : colors.accent,
            }}
          >
            <Text style={{ color: added[c.id] ? colors.positive : onGrade ? colors.text : '#111', fontWeight: '700', fontSize: 12 }}>
              {added[c.id] ? `Añadida ×${added[c.id]}` : '+ Colección'}
            </Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
