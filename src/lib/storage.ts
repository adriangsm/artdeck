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

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
