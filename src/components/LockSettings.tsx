import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Button, Chip, ChipRow, Field, Muted } from '@/components/ui';
import { enrollFaceId, faceIdAvailable, loadLock, makePin, saveLock, validPin, type LockConfig } from '@/lib/lock';
import { colors, spacing } from '@/lib/theme';

const AFTER = [
  { min: 0, label: 'Siempre' },
  { min: 1, label: '1 min' },
  { min: 5, label: '5 min' },
  { min: 15, label: '15 min' },
];

const notify = () => window.dispatchEvent(new Event('artdeck-lock'));

/** Ajustes del bloqueo: código de respaldo, Face ID y cuándo volver a pedirlo. */
export function LockSettings() {
  const [config, setConfig] = useState<LockConfig | null>(() => (Platform.OS === 'web' ? loadLock() : null));
  const [face, setFace] = useState(false);
  const [step, setStep] = useState<'off' | 'pin'>('off');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    faceIdAvailable().then(setFace);
  }, []);

  if (Platform.OS !== 'web') return null;

  const update = (c: LockConfig | null) => {
    saveLock(c);
    setConfig(c);
    notify();
  };

  const createPin = async () => {
    if (!validPin(pin)) return setMsg({ ok: false, text: 'El código tiene que tener de 4 a 8 números.' });
    if (pin !== pin2) return setMsg({ ok: false, text: 'Los dos códigos no coinciden.' });
    const { pinHash, salt } = await makePin(pin);
    update({ enabled: true, pinHash, salt, pinLen: pin.length, after: 1 });
    setPin('');
    setPin2('');
    setStep('off');
    setMsg({ ok: true, text: face ? 'Bloqueo activado. Ahora puedes añadir Face ID.' : 'Bloqueo activado.' });
  };

  const addFace = async () => {
    if (!config) return;
    try {
      const credId = await enrollFaceId();
      update({ ...config, credId });
      setMsg({ ok: true, text: 'Face ID activado. El código sigue valiendo por si Face ID falla.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'No se pudo activar Face ID.' });
    }
  };

  return (
    <View>
      <Muted style={{ marginBottom: spacing.sm }}>
        Para que nadie vea tu colección si coge tu móvil. Se guarda solo en este iPhone. Es un bloqueo de privacidad: no cifra los datos.
      </Muted>
      {!config ? (
        step === 'off' ? (
          <Button label="🔒 Activar bloqueo" variant="secondary" onPress={() => setStep('pin')} />
        ) : (
          <View>
            <Field label="Elige un código (4 a 8 números)" value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={8} />
            <Field label="Repítelo" value={pin2} onChangeText={setPin2} keyboardType="number-pad" secureTextEntry maxLength={8} />
            <Muted style={{ marginBottom: spacing.sm, fontSize: 12 }}>
              Es el respaldo de Face ID. Si lo olvidas, tendrás que borrar la app y restaurar tu copia de seguridad.
            </Muted>
            <Button label="Guardar código" onPress={createPin} />
            <View style={{ height: spacing.sm }} />
            <Button label="Cancelar" variant="secondary" onPress={() => setStep('off')} />
          </View>
        )
      ) : (
        <View>
          <Text style={{ color: colors.positive, fontWeight: '700' }}>
            🔒 Bloqueo activado{config.credId ? ' con Face ID y código' : ' con código'}
          </Text>
          {!config.credId && face ? (
            <View style={{ marginTop: spacing.sm }}>
              <Button label="Añadir Face ID" variant="secondary" onPress={addFace} />
              <Muted style={{ marginTop: 4, fontSize: 12 }}>El iPhone te preguntará si guardas una «llave de acceso» para ArtDeck: es la que usa Face ID.</Muted>
            </View>
          ) : null}
          {!face && !config.credId ? <Muted style={{ marginTop: 4, fontSize: 12 }}>Este móvil no permite Face ID desde la app: se usará el código.</Muted> : null}
          <Muted style={{ marginTop: spacing.md }}>Volver a pedirlo al salir de la app:</Muted>
          <ChipRow>
            {AFTER.map((a) => (
              <Chip key={a.min} label={a.label} active={config.after === a.min} onPress={() => update({ ...config, after: a.min })} />
            ))}
          </ChipRow>
          <View style={{ marginTop: spacing.md }}>
            <Button
              label="Quitar el bloqueo"
              variant="secondary"
              onPress={() => {
                update(null);
                setMsg({ ok: true, text: 'Bloqueo quitado.' });
              }}
            />
          </View>
        </View>
      )}
      {msg ? <Text style={{ color: msg.ok ? colors.positive : colors.negative, marginTop: spacing.sm }}>{msg.text}</Text> : null}
    </View>
  );
}
