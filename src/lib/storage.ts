import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CollectionItem, Transaction, WishlistItem } from './types';

// Capa de datos del usuario. Hoy guarda todo en el móvil (AsyncStorage).
// Para lanzar la app con cuentas de usuario, basta con escribir otra
// implementación de UserDataRepository (p. ej. con Supabase) sin tocar pantallas.

export interface Settings {
  catalogLang: string;
}

export interface UserData {
  collection: CollectionItem[];
  wishlist: WishlistItem[];
  transactions: Transaction[];
  settings: Settings;
}

export const DEFAULT_DATA: UserData = {
  collection: [],
  wishlist: [],
  transactions: [],
  settings: { catalogLang: 'es' },
};

export interface UserDataRepository {
  load(): Promise<UserData>;
  save(data: UserData): Promise<void>;
}

const KEY = 'artdeck:userdata:v1';

export const localRepository: UserDataRepository = {
  async load() {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return DEFAULT_DATA;
    try {
      const parsed = JSON.parse(raw) as Partial<UserData>;
      return {
        ...DEFAULT_DATA,
        ...parsed,
        settings: { ...DEFAULT_DATA.settings, ...parsed.settings },
      };
    } catch {
      return DEFAULT_DATA;
    }
  },
  async save(data) {
    await AsyncStorage.setItem(KEY, JSON.stringify(data));
  },
};

// Fotos propias de cartas (clave "idioma:idCarta" -> imagen JPEG en data URL).
// Van aparte para no reescribir todas las fotos cada vez que cambia la colección.
const IMAGES_KEY = 'artdeck:images:v1';
export type CustomImages = Record<string, string>;

export async function loadCustomImages(): Promise<CustomImages> {
  try {
    return JSON.parse((await AsyncStorage.getItem(IMAGES_KEY)) ?? '{}') as CustomImages;
  } catch {
    return {};
  }
}

export async function saveCustomImages(images: CustomImages): Promise<void> {
  await AsyncStorage.setItem(IMAGES_KEY, JSON.stringify(images));
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
