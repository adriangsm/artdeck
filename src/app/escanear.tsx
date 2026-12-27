import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { CameraViewfinder, CARD_RATIO, liveCameraSupported } from '@/components/CameraViewfinder';
import { innerCard, keepScanPhoto } from '@/lib/photoHandoff';
import { Button, Card, CardThumb, Chip, ChipRow, Field, Muted, SectionTitle, styles } from '@/components/ui';
import { cameraSupported, loadPhoto, pickImage, previewUrl } from '@/lib/imageInput';
import { warmUpOcr } from '@/lib/ocr';
import { aiStatus, pickProvider, type AiProvider } from '@/lib/ai';
import { findCandidates, parseNumbers, type ScanCandidate } from '@/lib/scan';
import { isCancelled, scanPhoto, type ScanGame, type ScanOutcome } from '@/lib/scanFlow';
import { learnArt, loadArtIndex, refreshArtIndex } from '@/lib/artIndex';
import { addToLot, type FairSide } from '@/lib/fair';
import { cardValue } from '@/lib/openings';
import { useStore } from '@/lib/store';
import { fillMissingImages, getCard, languageLabel, LANGUAGES } from '@/lib/tcgdex';
import { FINISHES, type Finish } from '@/lib/types';
import { colors, radius, spacing } from '@/lib/theme';

type Phase = 'idle' | 'camera' | 'reading' | 'done';
const SCAN_MARGIN = 0.07;

/** Una carta del escaneo en serie. */
interface SerialEntry {
  key: number;
  preview: string;
  state: 'reading' | 'added' | 'choose' | 'failed';
  game: ScanGame;
  lang: string;
  candidates: ScanCandidate[];
  label?: string;
  print?: string;
}

export default function ScanScreen() {
  const { settings, addToCollection, collection, openings = [], addPull } = useStore();
  const { modo, lado, apertura } = useLocalSearchParams<{ modo?: string; lado?: string; apertura?: string }>();
  /** Apertura: cada carta va a tu colección y se apunta en esa apertura con su valor. */
  const opening = modo === 'apertura' ? openings.find((o) => o.id === apertura) : undefined;
  const gradeMode = modo === 'gradear';
  /** Modo feria: las cartas van al lote, no a la colección. */
  const fairSide: FairSide | null = modo === 'feria' ? (lado === 'yo' ? 'yo' : 'ellos') : null;
  // Última foto completa (con margen alrededor de la carta) para pasarla al pregradeo.
  const lastPhoto = useRef<HTMLCanvasElement | null>(null);
  const [game, setGame] = useState<ScanGame>(settings.game ?? 'pokemon');
  const [lang, setLang] = useState(settings.catalogLang);
  const [phase, setPhase] = useState<Phase>('idle');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [results, setResults] = useState<ScanCandidate[] | null>(null);
  const [resultGame, setResultGame] = useState<ScanGame>(game);
  const [resultLang, setResultLang] = useState(lang);
  const [showLangs, setShowLangs] = useState(false);
  const [added, setAdded] = useState<Record<string, number>>({});
  const [ai, setAi] = useState<AiProvider | null>(null);
  const [serial, setSerial] = useState(modo === 'feria' || modo === 'apertura');
  const [entries, setEntries] = useState<SerialEntry[]>([]);
  const serialQueue = useRef<Promise<void>>(Promise.resolve());
  const serialKey = useRef(0);
  const run = useRef(0);
  // Para aprender de tus correcciones: huella de la última foto y la carta que
  // el escáner dio por segura (si la había).
  const lastPrint = useRef<string | undefined>(undefined);
  const autoSure = useRef<string | undefined>(undefined);
  /** Carta que espera a que elijas su versión (normal, holo…). */
  const [askFinish, setAskFinish] = useState<{ c: ScanCandidate; options: Finish[] } | null>(null);

  // Al salir de la pantalla (p. ej. otra pestaña), se apaga la cámara.
  useFocusEffect(
    useCallback(
      () => () => {
        setPhase((p) => (p === 'camera' ? 'idle' : p));
      },
      [],
    ),
  );

  // El índice de ilustraciones (3 MB, solo la primera vez) y las expansiones nuevas.
  useEffect(() => {
    const t = setTimeout(() => {
      loadArtIndex()
        .then(() => refreshArtIndex())
        .catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, []);

  // One Piece: su índice de ilustraciones (medio mega), al elegir ese juego.
  useEffect(() => {
    if (game === 'onepiece') loadArtIndex('onepiece').catch(() => {});
  }, [game]);

  // Adelanta la descarga del lector mientras el usuario encuadra la carta.
  useEffect(() => {
    if (cameraSupported) warmUpOcr().catch(() => {});
    aiStatus()
      .then((s) => setAi(pickProvider(s, settings.aiProvider)))
      .catch(() => setAi(null));
  }, [settings.aiProvider]);

  /** IA disponible en este momento (la respuesta del servidor se guarda unos minutos). */
  async function currentAi(): Promise<AiProvider | null> {
    try {
      const p = pickProvider(await aiStatus(), settings.aiProvider);
      setAi(p);
      return p;
    } catch {
      return null;
    }
  }

  function show(out: ScanOutcome) {
    setResultGame(out.game);
    setResultLang(out.lang);
    if (out.game !== game) setGame(out.game);
    // Por la ilustración no se sabe el idioma: no cambiamos el que elegiste.
    if (out.game === 'pokemon' && out.lang !== lang && out.via !== 'imagen') setLang(out.lang);
    setName(out.name);
    setNumber(out.number);
    setNote(
      out.via === 'ia'
        ? 'Identificada con ayuda de la IA: comprueba que es la tuya.'
        : (out.note ?? (out.via === 'imagen' && out.candidates.length === 1 ? 'Reconocida por la ilustración.' : null)),
    );
    setResults(out.candidates);
    lastPrint.current = out.print;
    const sure = out.candidates.filter((c) => c.numberMatch && c.nameMatch);
    autoSure.current = sure.length === 1 ? sure[0].id : undefined;
  }

  /** Si elegiste otra carta distinta de la que dio por segura, lo recuerda. */
  function learn(c: ScanCandidate, l: string, print = lastPrint.current, sureId = autoSure.current) {
    if (print && c.id !== sureId) learnArt(print, c.id, l);
  }

  /** Cambia el idioma de las cartas encontradas (misma carta, otro idioma). */
  async function switchLang(l: string) {
    setLang(l);
    if (!results?.length || resultGame !== 'pokemon') return;
    const id = ++run.current;
    setStatus('Buscando en ese idioma…');
    setPhase('reading');
    const moved = await Promise.all(
      results.map(async (c): Promise<ScanCandidate | null> => {
        try {
          const d = await getCard(l, c.id);
          return { ...c, name: d.name, image: d.image ?? c.image, setName: d.set?.name ?? c.setName };
        } catch {
          return null;
        }
      }),
    );
    if (id !== run.current) return;
    const ok = moved.filter((c): c is ScanCandidate => !!c);
    setPhase('done');
    if (!ok.length) {
      setNote(`No encuentro esta carta en ${languageLabel(l).toLowerCase()} en el catálogo.`);
      return;
    }
    setResultLang(l);
    setResults(ok);
  }

  async function process(photo: HTMLCanvasElement, framed: boolean) {
    const id = ++run.current;
    setResults(null);
    setError(null);
    setNote(null);
    setPhase('reading');
    setPreview(previewUrl(photo));
    try {
      const provider = await currentAi();
      const out = await scanPhoto(photo, { game, lang, framed, onStatus: setStatus, ai: provider, cancelled: () => id !== run.current });
      if (id !== run.current) return;
      show(out);
      setPhase('done');
      if (!out.candidates.length) {
        setError(
          out.name || out.number
            ? 'No he encontrado esa carta en el catálogo. Corrige el nombre o el número abajo.'
            : 'No he podido leer la carta. Prueba otra foto más cerca, con luz y sin reflejos, o escribe el nombre o el número abajo.',
        );
        return;
      }
      if (out.game === 'pokemon') {
        const filled = await fillMissingImages(out.lang, out.candidates);
        if (id === run.current && filled !== out.candidates) setResults(filled);
      }
    } catch (e) {
      if (id !== run.current || isCancelled(e)) return;
      setPhase('done');
      setError(e instanceof Error ? e.message : 'No se pudo leer la foto');
    }
  }

  /** Escaneo en serie: cada foto se lee en cola mientras sigues con la siguiente. */
  function serialCapture(full: HTMLCanvasElement) {
    const key = ++serialKey.current;
    const card = innerCard(full, SCAN_MARGIN, CARD_RATIO);
    const entry: SerialEntry = { key, preview: previewUrl(card, 300), state: 'reading', game, lang, candidates: [] };
    setEntries((list) => [entry, ...list]);
    const update = (patch: Partial<SerialEntry>) => setEntries((list) => list.map((e) => (e.key === key ? { ...e, ...patch } : e)));
    serialQueue.current = serialQueue.current.then(async () => {
      try {
        const out = await scanPhoto(card, { game, lang, framed: true, onStatus: () => {}, ai: await currentAi(), cancelled: () => false });
        const exact = out.candidates.filter((c) => c.numberMatch);
        // Solo se añade sola si número y nombre señalan a una única carta.
        const sureList = exact.filter((c) => c.nameMatch || (out.game === 'onepiece' && exact.length === 1));
        const sure = sureList.length === 1 ? sureList[0] : undefined;
        if (sure && out.via !== 'ia') {
          const f = await finishesOf(sure, out.game, out.lang);
          addCard(sure, out.game, out.lang, f.length === 1 ? f[0] : 'normal');
          update({ state: 'added', game: out.game, lang: out.lang, candidates: [sure], label: `${sure.name} · ${sure.localId}` });
        } else if (out.candidates.length) {
          update({
            state: 'choose',
            game: out.game,
            lang: out.lang,
            print: out.print,
            candidates: (exact.length ? exact : out.candidates).slice(0, 6),
          });
        } else update({ state: 'failed' });
      } catch {
        update({ state: 'failed' });
      }
    });
  }

  function chooseSerial(entry: SerialEntry, c: ScanCandidate) {
    if (entry.print) learnArt(entry.print, c.id, entry.lang);
    addCard(c, entry.game, entry.lang);
    setEntries((list) =>
      list.map((e) => (e.key === entry.key ? { ...e, state: 'added', candidates: [c], label: `${c.name} · ${c.localId}` } : e)),
    );
  }

  async function fromGallery() {
    setError(null);
    const file = await pickImage(false);
    if (!file) return;
    try {
      const photo = await loadPhoto(file, 2400);
      lastPhoto.current = photo;
      process(photo, false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer la foto');
    }
  }

  /** Cámara del iPhone: foto a resolución completa y con enfoque automático. */
  async function fromPhoto() {
    setError(null);
    const file = await pickImage(true);
    if (!file) return;
    try {
      const photo = await loadPhoto(file, 2400);
      lastPhoto.current = photo;
      process(photo, false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer la foto');
    }
  }

  function fromViewfinder() {
    setError(null);
    setPhase('camera');
  }

  async function manualSearch() {
    setError(null);
    setNote(null);
    const id = ++run.current;
    setPhase('reading');
    setStatus('Buscando en el catálogo…');
    try {
      if (game === 'onepiece') {
        const { opCardsByCode, parseOpCodes, searchOp } = await import('@/lib/onepiece');
        const codes = parseOpCodes(number);
        let list: ScanCandidate[] = [];
        if (codes.length) list = (await opCardsByCode(codes[0])).map((c) => ({ ...c, numberMatch: true, nameMatch: false }));
        if (!list.length && name.trim())
          list = (await searchOp(name)).slice(0, 30).map((c) => ({ ...c, setName: '', numberMatch: false, nameMatch: true }));
        if (!codes.length && !name.trim()) throw new Error('Escribe el nombre o el código (p. ej. OP01-001).');
        if (id !== run.current) return;
        setResultGame('onepiece');
        setResultLang('en');
        setResults(list);
      } else {
        const n = number.trim().toUpperCase();
        const numbers = n ? (n.includes('/') ? parseNumbers(n).slice(0, 1) : [{ number: n }]) : [];
        if (!name.trim() && !numbers.length) throw new Error('Escribe al menos el nombre o el número de la carta.');
        const list = await findCandidates(lang, { names: name.trim() ? [name.trim()] : [], numbers });
        if (id !== run.current) return;
        setResultGame('pokemon');
        setResultLang(lang);
        setResults(list);
        const filled = await fillMissingImages(lang, list);
        if (id === run.current && filled !== list) setResults(filled);
      }
      setPhase('done');
    } catch (e) {
      if (id !== run.current) return;
      setPhase(results ? 'done' : 'idle');
      setError(e instanceof Error ? e.message : 'No se pudo buscar');
    }
  }

  function grade(c: ScanCandidate) {
    learn(c, resultLang);
    if (lastPhoto.current) keepScanPhoto(lastPhoto.current, c.id);
    const owned = collection.find((x) => x.cardId === c.id && x.lang === resultLang);
    router.push({
      pathname: '/pregradeo',
      params: {
        lang: resultLang,
        cardId: c.id,
        name: c.name,
        ...(c.image ? { image: c.image } : {}),
        foto: lastPhoto.current ? '1' : '0',
        ...(owned ? { itemId: owned.id } : {}),
      },
    });
  }

  /** Versiones que existen de la carta (normal, holo, reverse, 1ª edición). */
  async function finishesOf(c: ScanCandidate, g: ScanGame, l: string): Promise<Finish[]> {
    if (g !== 'pokemon') return [];
    try {
      const v = (await getCard(l, c.id)).variants ?? {};
      return FINISHES.map((f) => f.code).filter((f) => v[f]);
    } catch {
      return [];
    }
  }

  /** Añadir desde el resultado: si hay varias versiones, pregunta cuál. */
  async function tapAdd(c: ScanCandidate) {
    learn(c, resultLang);
    const options = await finishesOf(c, resultGame, resultLang);
    if (options.length > 1) return setAskFinish({ c, options });
    addCard(c, resultGame, resultLang, options[0]);
  }

  function addCard(c: ScanCandidate, g: ScanGame, l: string, finish: Finish = 'normal') {
    if (fairSide) {
      addToLot(fairSide, { game: g, cardId: c.id, lang: l, name: c.name, setName: c.setName, localId: c.localId, image: c.image, finish });
      setAdded((a) => ({ ...a, [c.id]: (a[c.id] ?? 0) + 1 }));
      return;
    }
    const collectionId = addToCollection({
      game: g,
      cardId: c.id,
      lang: l,
      name: c.name,
      setName: c.setName,
      localId: c.localId,
      image: c.image,
      condition: 'NM',
      finish,
      quantity: 1,
    });
    if (opening) {
      const openingId = opening.id;
      cardValue(l, c.id, finish).then(({ value }) =>
        addPull(openingId, {
          name: c.name,
          cardId: c.id,
          lang: l,
          setName: c.setName,
          localId: c.localId,
          image: c.image,
          value,
          collectionId,
        }),
      );
    }
    setAdded((a) => ({ ...a, [c.id]: (a[c.id] ?? 0) + 1 }));
  }

  if (!cameraSupported) {
    return (
      <View style={styles.center}>
        <Muted>El escáner funciona en la app instalada desde el navegador (PWA).</Muted>
      </View>
    );
  }

  const busy = phase === 'reading';
  const matches = results?.filter((r) => r.numberMatch) ?? [];
  const others = results?.filter((r) => !r.numberMatch) ?? [];
  const live = liveCameraSupported();
  const op = game === 'onepiece';
  const serialAdded = entries.filter((e) => e.state === 'added').length;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}
      keyboardShouldPersistTaps="handled"
    >
      <ChipRow>
        <Chip label="Pokémon" active={!op} onPress={() => setGame('pokemon')} />
        <Chip label="One Piece" active={op} onPress={() => setGame('onepiece')} />
      </ChipRow>
      <Card>
        <Text style={styles.rowTitle}>
          {fairSide
            ? `Modo feria · ${fairSide === 'yo' ? 'lo que das' : 'cartas del lote'}`
            : opening
              ? `Apertura · ${opening.productName}`
              : gradeMode
                ? 'Paso 1 · Escanea la carta'
                : serial
                  ? 'Escaneo en serie'
                  : 'Escanea una carta'}
        </Text>
        <Muted style={{ marginTop: 6 }}>
          {fairSide
            ? 'Escanea las cartas una detrás de otra: las seguras se suman solas al lote y las dudosas te las pregunto. Cuando acabes, vuelve atrás para ver el total.'
            : opening
              ? 'Escanea las cartas buenas que te han salido: se añaden a tu colección y se apuntan en la apertura con su valor. Cuando acabes, vuelve atrás para ver si has ganado.'
              : serial
                ? 'Encuadra una carta, pulsa el botón y pasa a la siguiente. Las que reconozca seguro se añaden solas a tu colección; las dudosas te las pregunto abajo.'
                : op
                  ? 'Haz la foto de cerca, con la carta de frente, buena luz y sin reflejos. ArtDeck lee el código de abajo a la derecha (p. ej. OP01-001) y el nombre.'
                  : 'Haz la foto de cerca, con la carta de frente, buena luz y sin reflejos. ArtDeck lee el nombre y el número (p. ej. 025/198).'}{' '}
          {ai && !serial ? 'Si no la lee bien, se la enseña a la IA.' : 'La foto no sale de tu móvil.'}
        </Muted>
        {serial ? (
          <View style={{ marginTop: spacing.sm }}>
            {phase !== 'camera' ? <Button label="📷 Abrir el visor" onPress={fromViewfinder} /> : null}
          </View>
        ) : (
          <>
            <View style={{ marginTop: spacing.sm }}>
              <Button label="📷 Hacer foto" onPress={fromPhoto} disabled={busy} />
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
              {live ? (
                <View style={{ flex: 1 }}>
                  <Button label="Visor con marco" variant="secondary" onPress={fromViewfinder} disabled={busy} />
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Button label="Galería" variant="secondary" onPress={fromGallery} disabled={busy} />
              </View>
            </View>
          </>
        )}
        {phase === 'camera' ? (
          <CameraViewfinder
            onCancel={() => setPhase(results ? 'done' : 'idle')}
            margin={SCAN_MARGIN}
            hint={serial ? `Carta ${entries.length + 1} · encuadra y espera (o pulsa)` : 'Coloca la carta dentro del marco y espera'}
            keepOpen={serial}
            auto
            onCapture={(full) => {
              if (serial) return serialCapture(full);
              lastPhoto.current = full;
              process(innerCard(full, SCAN_MARGIN, CARD_RATIO), true);
            }}
          />
        ) : null}
        {!gradeMode && live ? (
          <Pressable
            onPress={() => {
              setSerial((v) => !v);
              setPhase('idle');
            }}
            style={{ marginTop: spacing.md }}
            accessibilityRole="switch"
            accessibilityState={{ checked: serial }}
          >
            <Text style={styles.muted}>
              {serial ? '◉' : '○'} Escaneo en serie <Text style={{ color: colors.accent }}>(muchas cartas seguidas)</Text>
            </Text>
          </Pressable>
        ) : null}
      </Card>

      {!op ? (
        <Pressable onPress={() => setShowLangs((v) => !v)} style={{ marginTop: spacing.lg }}>
          <Text style={styles.muted}>
            Idioma de la carta: <Text style={{ color: colors.accent, fontWeight: '700' }}>{languageLabel(lang)}</Text>{' '}
            {showLangs ? '▲' : '(cambiar)'}
          </Text>
        </Pressable>
      ) : null}
      {showLangs && !op ? (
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

      {serial ? (
        <View style={{ marginTop: spacing.lg }}>
          {entries.length ? (
            <SectionTitle>
              {entries.length} escaneadas · {serialAdded} añadidas
            </SectionTitle>
          ) : null}
          {entries.map((e) => (
            <Card key={e.key}>
              <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
                <Image source={{ uri: e.preview }} style={{ width: 48, height: 67, borderRadius: 4 }} accessibilityLabel="Tu foto" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>
                    {e.state === 'reading'
                      ? 'Leyendo…'
                      : e.state === 'added'
                        ? `✓ ${e.label}`
                        : e.state === 'choose'
                          ? '¿Cuál es?'
                          : 'No la he podido leer'}
                  </Text>
                  {e.state === 'failed' ? <Muted>Vuelve a escanearla más cerca o búscala a mano.</Muted> : null}
                  {e.state === 'added' ? <Muted>{fairSide ? 'Añadida al lote.' : 'Añadida a tu colección.'}</Muted> : null}
                </View>
              </View>
              {e.state === 'choose' ? (
                <ScrollView horizontal style={{ marginTop: spacing.sm }}>
                  {e.candidates.map((c) => (
                    <Pressable key={c.id} onPress={() => chooseSerial(e, c)} style={{ marginRight: spacing.sm, width: 80 }}>
                      <CardThumb image={c.image} width={80} name={c.name} number={c.localId} />
                      <Text numberOfLines={1} style={[styles.muted, { fontSize: 11 }]}>
                        {c.localId}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}
            </Card>
          ))}
        </View>
      ) : null}

      {!serial && (preview || busy) ? (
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

      {!serial && note && !busy ? <Text style={{ color: colors.accent, marginTop: spacing.md }}>{note}</Text> : null}

      {!serial && results && !busy ? (
        results.length === 0 ? null : (
          <>
            {matches.length ? (
              <SectionTitle>
                {matches.length > 1
                  ? '¿Cuál de estas es?'
                  : matches[0].nameMatch || resultGame === 'onepiece'
                    ? 'Es esta carta'
                    : '¿Es esta?'}
              </SectionTitle>
            ) : null}
            <ResultGrid
              items={matches}
              lang={resultLang}
              added={added}
              onAdd={tapAdd}
              onGrade={gradeMode ? grade : undefined}
              addLabel={fairSide ? '+ Lote' : undefined}
            />
            {others.length ? <SectionTitle>{matches.length ? 'Otras con ese nombre' : 'Cartas con ese nombre'}</SectionTitle> : null}
            {others.length && !matches.length && number.trim() ? (
              <Muted style={{ marginBottom: spacing.sm }}>Ninguna tiene el número {number}: elige la tuya o corrige el número.</Muted>
            ) : null}
            <ResultGrid
              items={others}
              lang={resultLang}
              added={added}
              onAdd={tapAdd}
              onGrade={gradeMode ? grade : undefined}
              addLabel={fairSide ? '+ Lote' : undefined}
            />
            {matches.length === 1 && lastPhoto.current ? (
              <Button
                label="🛡️ ¿Es auténtica? Compárala con la oficial"
                variant="secondary"
                onPress={() => {
                  const c = matches[0];
                  if (lastPhoto.current) keepScanPhoto(lastPhoto.current, c.id);
                  router.push({
                    pathname: '/autenticidad',
                    params: { lang: resultLang, cardId: c.id, name: c.name, ...(c.image ? { image: c.image } : {}) },
                  });
                }}
              />
            ) : null}
            {askFinish ? (
              <Card style={{ marginTop: spacing.md }}>
                <Text style={styles.rowTitle}>¿Qué versión es tu {askFinish.c.name}?</Text>
                <Muted style={{ marginBottom: spacing.sm }}>Por la foto no se distingue bien el brillo: dímelo tú.</Muted>
                <ChipRow>
                  {askFinish.options.map((f) => (
                    <Chip
                      key={f}
                      label={FINISHES.find((x) => x.code === f)?.label ?? f}
                      active={false}
                      onPress={() => {
                        addCard(askFinish.c, resultGame, resultLang, f);
                        setAskFinish(null);
                      }}
                    />
                  ))}
                </ChipRow>
              </Card>
            ) : null}
            {resultGame === 'pokemon' ? (
              <View style={{ marginTop: spacing.md }}>
                <Muted style={{ marginBottom: 6 }}>¿Tu carta está en otro idioma? Por la ilustración no se nota:</Muted>
                <ChipRow>
                  {LANGUAGES.map((l) => (
                    <Chip key={l.code} label={l.label} active={l.code === resultLang} onPress={() => switchLang(l.code)} />
                  ))}
                </ChipRow>
              </View>
            ) : null}
            <Button label="📷 Escanear otra carta" onPress={fromPhoto} />
          </>
        )
      ) : null}
      {!serial ? (
        <>
          <SectionTitle>{results?.length ? '¿No es la tuya? Corrige y busca' : 'Lo que he leído'}</SectionTitle>
          <Muted style={{ marginBottom: spacing.sm }}>Puedes corregirlo y volver a buscar.</Muted>
          <Field
            label="Nombre"
            value={name}
            onChangeText={setName}
            placeholder={op ? 'p. ej. Monkey.D.Luffy' : 'p. ej. Charizard ex'}
            autoCorrect={false}
          />
          <Field
            label={op ? 'Código (abajo a la derecha)' : 'Número (con el total, si lo tiene)'}
            value={number}
            onChangeText={setNumber}
            placeholder={op ? 'p. ej. OP01-001' : 'p. ej. 025/198 o SWSH050'}
            autoCapitalize="characters"
            autoCorrect={false}
          />
          <Button label="Buscar" variant="secondary" onPress={manualSearch} disabled={busy} />
        </>
      ) : null}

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
  addLabel = '+ Colección',
}: {
  addLabel?: string;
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
              {added[c.id] ? `Añadida ×${added[c.id]}` : addLabel}
            </Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
