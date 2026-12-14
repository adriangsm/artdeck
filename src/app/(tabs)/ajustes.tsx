import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { Button, Card, Chip, ChipRow, Muted, SectionTitle, styles } from '@/components/ui';
import { backupSupported, exportBackup, pickBackup } from '@/lib/backup';
import { useStore } from '@/lib/store';
import { LANGUAGES } from '@/lib/tcgdex';
import { colors, spacing } from '@/lib/theme';

export default function SettingsScreen() {
  const { settings, updateSettings, collection, wishlist, transactions, replaceAll, customImages, replaceCustomImages } = useStore();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const onExport = async () => {
    const r = await exportBackup({ collection, wishlist, transactions, settings }, customImages);
    if (r !== 'cancelled') setMsg({ ok: true, text: 'Copia creada. Guárdala en Archivos o iCloud.' });
  };

  const onImport = async () => {
    try {
      const picked = await pickBackup();
      if (!picked) return;
      const { data, images } = picked;
      const ok = globalThis.confirm?.(
        `La copia tiene ${data.collection.length} entradas de colección, ${data.wishlist.length} deseos y ${data.transactions.length} movimientos. ¿Sustituir tus datos actuales?`,
      );
      if (ok === false) return;
      replaceAll(data);
      if (images) replaceCustomImages(images);
      setMsg({ ok: true, text: 'Copia restaurada.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'No se pudo leer el archivo' });
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 60 }}>
      <SectionTitle>Idioma del catálogo</SectionTitle>
      <Muted style={{ marginBottom: spacing.sm }}>
        Las cartas que añadas se guardan con este idioma. Los idiomas asiáticos pueden tener expansiones incompletas.
      </Muted>
      <ChipRow>
        {LANGUAGES.map((l) => (
          <Chip key={l.code} label={l.label} active={settings.catalogLang === l.code} onPress={() => updateSettings({ catalogLang: l.code })} />
        ))}
      </ChipRow>

      <SectionTitle>Tus datos</SectionTitle>
      <Card>
        <Text style={{ color: colors.text }}>
          {collection.length} entradas en la colección · {wishlist.length} deseos · {transactions.length} movimientos · {Object.keys(customImages).length} fotos propias
        </Text>
        <Muted style={{ marginTop: spacing.sm }}>
          Se guardan solo en este dispositivo. Haz una copia de vez en cuando para no perderlos si borras la app.
        </Muted>
        {backupSupported ? (
          <>
            <Button label="Exportar copia de seguridad" onPress={onExport} />
            <Button label="Restaurar desde una copia" variant="secondary" onPress={onImport} />
          </>
        ) : (
          <Muted style={{ marginTop: spacing.sm }}>Las copias de seguridad están disponibles en la versión web.</Muted>
        )}
        {msg ? <Text style={{ color: msg.ok ? colors.positive : colors.negative, marginTop: spacing.md }}>{msg.text}</Text> : null}
      </Card>

      <SectionTitle>Sobre los precios</SectionTitle>
      <Muted>
        Catálogo y precios: TCGdex (tcgdex.dev), con datos de Cardmarket y TCGplayer actualizados a diario. El precio por estado es una
        estimación de ArtDeck a partir de la tendencia de Cardmarket.
      </Muted>
      <Muted style={{ marginTop: spacing.xl, textAlign: 'center' }}>ArtDeck · versión 0.5</Muted>
    </ScrollView>
  );
}
