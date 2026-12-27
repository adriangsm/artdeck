import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { parseAmount } from '@/components/NumberField';
import { Button, Card, CardThumb, Chip, ChipRow, Field, Muted, SectionTitle, styles } from '@/components/ui';
import { estimatePrice, eur } from '@/lib/pricing';
import { getServerUrl } from '@/lib/server';
import { useStore } from '@/lib/store';
import { languageLabel } from '@/lib/tcgdex';
import { colors, radius, spacing } from '@/lib/theme';
import { cardKey, useCardDetails } from '@/lib/useCardDetails';

type Kind = 'venta' | 'cambio' | 'ambos';
interface ShowCard {
  nombre: string;
  set?: string;
  numero?: string;
  idioma?: string;
  estado?: string;
  imagen?: string;
  precio?: number;
  tipo: Kind;
  cantidad?: number;
}
interface ShowData {
  titulo: string;
  contacto?: string;
  cartas: ShowCard[];
  fecha?: string | null;
}

const KIND_LABEL: Record<Kind, string> = { venta: 'En venta', cambio: 'Para cambio', ambos: 'Venta o cambio' };
const DRAFT_KEY = 'artdeck:escaparate:v1';

interface Draft {
  titulo: string;
  contacto: string;
  items: Record<string, { precio?: number; tipo: Kind }>;
}

function loadDraft(): Draft {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as Draft | null;
    if (d && typeof d.items === 'object') return d;
  } catch {
    /* nuevo */
  }
  return { titulo: 'Mis cartas en venta y cambio', contacto: '', items: {} };
}

const imageOf = (image?: string) =>
  image && image.includes('assets.tcgdex.net') && !/\.(webp|png|jpg)$/.test(image) ? `${image}/low.webp` : image;

/** Escaparate: tu página para compartir (apagado por defecto) o, con un enlace, la de otra persona. */
export default function ShowcaseScreen() {
  const { v, s } = useLocalSearchParams<{ v?: string; s?: string }>();
  if (v && s) return <ShowcaseView id={v} server={s} />;
  return <ShowcaseEditor />;
}

/** Lo que ve quien abre el enlace. */
function ShowcaseView({ id, server }: { id: string; server: string }) {
  const [data, setData] = useState<ShowData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!/^[a-f0-9]{24}$/.test(id) || !/^[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})?$/.test(server)) return setError('Enlace no válido.');
    fetch(`https://${server}.workers.dev/escaparate/ver?id=${id}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? 'No se pudo abrir el escaparate');
        setData(j as ShowData);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo abrir el escaparate'));
  }, [id, server]);
  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: data?.titulo ?? 'Escaparate' }} />
      {error ? <Text style={{ color: colors.negative }}>{error}</Text> : null}
      {!data && !error ? <Muted>Cargando…</Muted> : null}
      {data ? (
        <>
          <Text style={{ color: colors.text, fontSize: 22, fontWeight: '800' }}>{data.titulo}</Text>
          {data.contacto ? <Text style={{ color: colors.text, marginTop: spacing.sm }}>📩 {data.contacto}</Text> : null}
          <Muted style={{ marginTop: 4, fontSize: 11 }}>
            {data.cartas.length} cartas{data.fecha ? ` · actualizado el ${data.fecha.slice(0, 10).split('-').reverse().join('/')}` : ''}
          </Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.xs, marginTop: spacing.md }}>
            {data.cartas.map((c, i) => (
              <View key={i} style={{ width: '50%', padding: spacing.xs }}>
                <Card>
                  <CardThumb image={c.imagen} width={140} name={c.nombre} number={c.numero} />
                  <Text style={[styles.rowTitle, { marginTop: 6 }]} numberOfLines={2}>
                    {c.nombre}
                  </Text>
                  <Muted style={{ fontSize: 11 }}>
                    {[c.set, c.numero, c.idioma, c.estado].filter(Boolean).join(' · ')}
                    {c.cantidad ? ` · x${c.cantidad}` : ''}
                  </Muted>
                  <Text style={{ color: colors.accent, fontWeight: '700', marginTop: 4 }}>
                    {c.precio !== undefined ? eur(c.precio) : ''} {c.precio !== undefined ? '· ' : ''}
                    {KIND_LABEL[c.tipo]}
                  </Text>
                </Card>
              </View>
            ))}
          </View>
          <Muted style={{ marginTop: spacing.lg, fontSize: 11, textAlign: 'center' }}>Hecho con ArtDeck</Muted>
        </>
      ) : null}
    </ScrollView>
  );
}

/** Tu escaparate: eliges cartas, precio y cómo contactarte; publicas, actualizas o retiras. */
function ShowcaseEditor() {
  const { collection, settings, updateSettings } = useStore();
  const [draft, setDraftState] = useState<Draft>(() => loadDraft());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'cambio' | 'todas'>('cambio');
  const published = settings.showcase;

  const setDraft = (d: Draft) => {
    setDraftState(d);
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch {
      /* sin espacio */
    }
  };

  const shown = useMemo(
    () => (filter === 'cambio' ? collection.filter((c) => c.forTrade || draft.items[c.id]) : collection).slice(0, 300),
    [collection, filter, draft.items],
  );
  const chosen = collection.filter((c) => draft.items[c.id]);
  const refs = useMemo(() => chosen.map((c) => ({ lang: c.lang, cardId: c.cardId })), [chosen]);
  const { details } = useCardDetails(refs);

  const server = getServerUrl();
  const sub = server ? new URL(server).hostname.replace(/\.workers\.dev$/, '') : '';
  const link = published && sub ? linkFor(published.id, sub) : null;

  const toggle = (id: string) => {
    const items = { ...draft.items };
    if (items[id]) delete items[id];
    else items[id] = { tipo: 'ambos' };
    setDraft({ ...draft, items });
  };

  const post = async (path: string, body: unknown) => {
    if (!server) throw new Error('Necesitas tu servidor (Ajustes → Servidor de precios).');
    const r = await fetch(`${server}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 404)
      throw new Error('Tu servidor aún no tiene el escaparate: vuelve a pegar el código del servidor (guía, «Actualizar»).');
    if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
    return j;
  };

  const publish = async () => {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const cartas: ShowCard[] = chosen.map((c) => ({
        nombre: c.name,
        set: c.setName,
        numero: c.localId,
        idioma: languageLabel(c.lang),
        estado: c.graded ? `${c.graded.company} ${c.graded.grade}` : c.condition,
        imagen: imageOf(c.image),
        precio: draft.items[c.id]?.precio,
        tipo: draft.items[c.id]?.tipo ?? 'ambos',
        cantidad: c.quantity > 1 ? c.quantity : undefined,
      }));
      const j = await post('/escaparate/publicar', {
        id: published?.id,
        token: published?.token,
        datos: { titulo: draft.titulo, contacto: draft.contacto, cartas },
      });
      updateSettings({ showcase: { id: j.id, token: j.token, published: j.fecha } });
      setMsg(published ? 'Escaparate actualizado.' : 'Escaparate publicado: comparte el enlace.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo publicar');
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async () => {
    // eslint-disable-next-line no-alert
    if (Platform.OS === 'web' && !globalThis.confirm?.('¿Retirar el escaparate? El enlace dejará de funcionar.')) return;
    if (!published) return;
    setBusy(true);
    try {
      await post('/escaparate/retirar', { id: published.id, token: published.token });
      updateSettings({ showcase: undefined });
      setMsg('Escaparate retirado: el enlace ya no funciona.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo retirar');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!link) return;
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    try {
      if (nav.share) await nav.share({ title: draft.titulo, url: link });
      else {
        await navigator.clipboard.writeText(link);
        setMsg('Enlace copiado.');
      }
    } catch {
      /* cancelado */
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: 'Escaparate' }} />
      <Card>
        <Text style={styles.rowTitle}>{published ? '🟢 Tu escaparate está publicado' : '⚪ Tu escaparate está apagado'}</Text>
        <Muted style={{ marginTop: 4 }}>
          Una página con las cartas que tú elijas para vender o cambiar, para compartir por enlace. Solo verán lo que marques aquí: nunca lo
          que pagaste ni el resto de tu colección. Puedes retirarlo cuando quieras (y caduca solo a los 90 días sin actualizar).
        </Muted>
        {link ? (
          <>
            <Text selectable style={{ color: colors.accent, marginTop: spacing.sm, fontSize: 12 }}>
              {link}
            </Text>
            <Button label="Compartir enlace" onPress={share} />
          </>
        ) : null}
      </Card>

      <Field label="Título" value={draft.titulo} onChangeText={(t) => setDraft({ ...draft, titulo: t })} maxLength={80} />
      <Field
        label="Cómo contactarte (opcional)"
        value={draft.contacto}
        onChangeText={(t) => setDraft({ ...draft, contacto: t })}
        placeholder="Ej.: escríbeme por Wallapop a «adri_cartas»"
        maxLength={200}
      />
      <Muted style={{ fontSize: 11, marginTop: -spacing.sm, marginBottom: spacing.md }}>
        Lo verá cualquiera con el enlace: mejor un usuario de Wallapop o Instagram que tu teléfono o tu correo.
      </Muted>

      <SectionTitle>Cartas ({chosen.length} elegidas)</SectionTitle>
      <ChipRow>
        <Chip label="Marcadas para cambio" active={filter === 'cambio'} onPress={() => setFilter('cambio')} />
        <Chip label="Toda la colección" active={filter === 'todas'} onPress={() => setFilter('todas')} />
      </ChipRow>
      {shown.length === 0 ? (
        <Muted style={{ marginTop: spacing.md }}>
          {filter === 'cambio'
            ? 'No tienes cartas marcadas «para cambiar o vender». Mira «Toda la colección».'
            : 'Tu colección está vacía.'}
        </Muted>
      ) : null}
      {shown.map((c) => {
        const it = draft.items[c.id];
        const market = estimatePrice(details[cardKey(c.lang, c.cardId)], c.finish, c.condition);
        return (
          <View key={c.id} style={[styles.row, { paddingHorizontal: 0, flexDirection: 'column', alignItems: 'stretch' }]}>
            <Pressable
              onPress={() => toggle(c.id)}
              style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}
              accessibilityState={{ checked: !!it }}
            >
              <Text style={{ fontSize: 20 }}>{it ? '☑️' : '⬜'}</Text>
              <CardThumb image={c.image} width={36} name={c.name} number={c.localId} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {c.name} · {c.localId}
                </Text>
                <Muted style={{ fontSize: 12 }}>
                  {c.setName} · {c.graded ? `${c.graded.company} ${c.graded.grade}` : c.condition}
                </Muted>
              </View>
            </Pressable>
            {it ? (
              <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginTop: spacing.sm, marginLeft: 32 }}>
                {(['venta', 'cambio', 'ambos'] as Kind[]).map((k) => (
                  <Pressable
                    key={k}
                    onPress={() => setDraft({ ...draft, items: { ...draft.items, [c.id]: { ...it, tipo: k } } })}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: radius.sm,
                      borderWidth: 1,
                      borderColor: it.tipo === k ? colors.accent : colors.border,
                    }}
                  >
                    <Text style={{ color: it.tipo === k ? colors.accent : colors.text, fontSize: 12 }}>
                      {k === 'ambos' ? 'Las dos' : k === 'venta' ? 'Venta' : 'Cambio'}
                    </Text>
                  </Pressable>
                ))}
                {it.tipo !== 'cambio' ? (
                  <View style={{ flex: 1 }}>
                    <PriceInput
                      value={it.precio}
                      placeholder={market !== undefined ? `${Math.round(market * 1.05)} €` : 'Precio'}
                      onCommit={(p) => setDraft({ ...draft, items: { ...draft.items, [c.id]: { ...it, precio: p } } })}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}

      {msg ? <Text style={{ color: colors.positive, marginTop: spacing.md }}>✓ {msg}</Text> : null}
      {error ? <Text style={{ color: colors.negative, marginTop: spacing.md }}>{error}</Text> : null}
      <View style={{ marginTop: spacing.lg }}>
        <Button
          label={busy ? 'Un momento…' : published ? 'Actualizar escaparate' : 'Publicar escaparate'}
          onPress={publish}
          disabled={busy || !chosen.length}
        />
        {published ? <Button label="Retirar escaparate" variant="danger" onPress={withdraw} disabled={busy} /> : null}
      </View>
    </ScrollView>
  );
}

function PriceInput({ value, placeholder, onCommit }: { value?: number; placeholder: string; onCommit: (v: number | undefined) => void }) {
  const [t, setT] = useState(value !== undefined ? String(value).replace('.', ',') : '');
  return (
    <Field
      label=""
      value={t}
      onChangeText={setT}
      onBlur={() => onCommit(t.trim() ? parseAmount(t) : undefined)}
      placeholder={placeholder}
      keyboardType="decimal-pad"
    />
  );
}

function linkFor(id: string, sub: string): string {
  const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href;
  const base = manifest ? new URL('.', manifest).href : `${location.origin}/`;
  return `${base}escaparate?v=${id}&s=${encodeURIComponent(sub)}`;
}

export { ErrorScreen as ErrorBoundary } from '@/components/ErrorScreen';
