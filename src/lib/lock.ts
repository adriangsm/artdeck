// Bloqueo de la app con Face ID (o Touch ID) y un código de respaldo.
//
// Face ID se usa a través de WebAuthn (las «llaves de acceso» del iPhone): la app crea una llave solo
// para este bloqueo y, para abrir, pide al iPhone que confirme que eres tú. El código numérico es el
// respaldo por si Face ID falla. Todo se guarda en este móvil (no va en las copias ni en la nube).
// Es un bloqueo de privacidad para que nadie cotillee tu colección: no cifra los datos.

const KEY = 'artdeck:lock:v1';

export interface LockConfig {
  enabled: boolean;
  /** Código de respaldo (hash PBKDF2, nunca el código). */
  pinHash: string;
  salt: string;
  /** Cifras del código (para comprobarlo al terminar de escribirlo). */
  pinLen: number;
  /** Llave de acceso de Face ID (id en base64url), si la activaste. */
  credId?: string;
  /** Minutos fuera de la app antes de volver a pedir el desbloqueo (0 = siempre). */
  after: number;
}

export function loadLock(): LockConfig | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    const c = raw ? (JSON.parse(raw) as LockConfig) : null;
    return c && c.enabled && typeof c.pinHash === 'string' && typeof c.salt === 'string' ? c : null;
  } catch {
    return null;
  }
}

export function saveLock(c: LockConfig | null) {
  if (c) localStorage.setItem(KEY, JSON.stringify(c));
  else localStorage.removeItem(KEY);
}

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));
const b64url = (b: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const fromB64url = (s: string) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

async function pinDigest(pin: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 150000 }, key, 256);
  return hex(bits);
}

export const validPin = (pin: string) => /^\d{4,8}$/.test(pin);

export async function makePin(pin: string): Promise<{ pinHash: string; salt: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { pinHash: await pinDigest(pin, salt), salt: hex(salt) };
}

export async function checkPin(pin: string, c: LockConfig): Promise<boolean> {
  if (!validPin(pin)) return false;
  const got = await pinDigest(pin, fromHex(c.salt));
  // Comparación de tiempo constante.
  let diff = got.length ^ c.pinHash.length;
  for (let i = 0; i < Math.min(got.length, c.pinHash.length); i++) diff |= got.charCodeAt(i) ^ c.pinHash.charCodeAt(i);
  return diff === 0;
}

/** ¿Este móvil puede usar Face ID / Touch ID desde la app? */
export async function faceIdAvailable(): Promise<boolean> {
  try {
    const P = (globalThis as unknown as { PublicKeyCredential?: { isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean> } })
      .PublicKeyCredential;
    return !!P?.isUserVerifyingPlatformAuthenticatorAvailable && (await P.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

/** Crea la llave de Face ID para el bloqueo. Devuelve su id, o lanza un error con un mensaje claro. */
export async function enrollFaceId(): Promise<string> {
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: 'ArtDeck', id: location.hostname },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Bloqueo de ArtDeck', displayName: 'Bloqueo de ArtDeck' },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;
    if (!cred) throw new Error('cancelado');
    return b64url(cred.rawId);
  } catch (e) {
    const name = e instanceof Error ? e.name : '';
    throw new Error(
      name === 'NotAllowedError' ? 'Lo has cancelado o el iPhone no lo ha permitido. Puedes intentarlo otra vez.' : 'Este móvil no ha podido activar Face ID para la app.',
    );
  }
}

/** Pide Face ID. true si eres tú. */
export async function verifyFaceId(credId: string): Promise<boolean> {
  try {
    const got = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: fromB64url(credId) }],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    return !!got;
  } catch {
    return false;
  }
}
