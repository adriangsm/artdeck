import { Platform } from 'react-native';
import { DEFAULT_DATA, type CustomImages, type UserData } from './storage';

// Copia de seguridad en un archivo JSON. Importante en la versión web:
// los datos viven en el navegador del móvil y conviene guardarlos aparte.

interface BackupFile {
  app: 'artdeck';
  version: 1;
  exportedAt: string;
  data: UserData;
  images?: CustomImages;
}

export const backupSupported = Platform.OS === 'web';

export async function exportBackup(data: UserData, images: CustomImages = {}): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file: BackupFile = { app: 'artdeck', version: 1, exportedAt: new Date().toISOString(), data, images };
  const name = `artdeck-copia-${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const nav = globalThis.navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const f = new File([blob], name, { type: 'application/json' });
  // En iPhone, el menú Compartir permite guardarla en Archivos o iCloud.
  if (nav?.canShare?.({ files: [f] })) {
    try {
      await nav.share({ files: [f], title: 'Copia de ArtDeck' });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}

/** Abre el selector de archivos y devuelve los datos de la copia, o null si se cancela. */
export function pickBackup(): Promise<{ data: UserData; images?: CustomImages } | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      try {
        const parsed = JSON.parse(await file.text()) as Partial<BackupFile>;
        if (parsed.app !== 'artdeck' || !parsed.data) throw new Error('El archivo no es una copia de ArtDeck');
        const d = parsed.data;
        resolve({
          data: {
            collection: Array.isArray(d.collection) ? d.collection : [],
            wishlist: Array.isArray(d.wishlist) ? d.wishlist : [],
            transactions: Array.isArray(d.transactions) ? d.transactions : [],
            settings: { ...DEFAULT_DATA.settings, ...d.settings },
          },
          images: parsed.images && typeof parsed.images === 'object' ? parsed.images : undefined,
        });
      } catch (e) {
        reject(e instanceof Error ? e : new Error('Archivo no válido'));
      }
    };
    input.click();
  });
}
