import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BarcodeLink, CollectionItem, Opening, SealedItem, Submission, Transaction, WishlistItem } from './types';

// Capa de datos del usuario. Hoy guarda todo en el móvil (AsyncStorage).
// Para lanzar la app con cuentas de usuario, basta con escribir otra
// implementación de UserDataRepository (p. ej. con Supabase) sin tocar pantallas.

export interface Settings {
  catalogLang: string;
  /** Esquina del botón del menú (por defecto, la derecha). */
  menuSide?: 'left' | 'right';
  /** Dirección del servidor de precios de ArtDeck (Cloudflare Worker), si lo tienes. */
  priceServer?: string;
  /** Avisar si una carta de tu colección sube o baja más de este % en una semana. */
  alertThreshold?: number;
  /** Juego que se muestra en el Catálogo. */
  game?: 'pokemon' | 'onepiece';
  /** IA preferida, si tu servidor tiene alguna configurada. */
  aiProvider?: 'cloudflare' | 'claude';
  /** Tarifas de gradeo propias (€ por carta), si las de referencia no te valen. */
  gradingFees?: Record<string, number>;
  /** Envío y seguro por carta al gradear (€). */
  gradingShipping?: number;
  /** Comisión al vender (%), p. ej. la de Cardmarket. */
  sellFeePct?: number;
  /** Coste fijo por venta (€): sobre, protector, envío que pagas tú. */
  sellFixed?: number;
  /** Copia en la nube: código secreto (cifra los datos; el servidor no puede leerlos). */
  cloudCode?: string;
  /** Última copia en la nube (ISO). */
  cloudLast?: string;
  /** Lanzamientos de los que quieres aviso el día que salen. */
  releaseAlerts?: { name: string; date: string }[];
  /** Objetivos: completar una expansión con un presupuesto. */
  goals?: { lang: string; setId: string; setName: string; budget: number }[];
  /** Escaparate publicado (enlace para compartir). */
  showcase?: { id: string; token: string; published: string };
  /** Inicio a tu gusto: orden de los bloques y los que ocultas. */
  home?: { order: string[]; hidden: string[]; shortcuts?: string[] };
}

export interface UserData {
  collection: CollectionItem[];
  wishlist: WishlistItem[];
  transactions: Transaction[];
  sealed: SealedItem[];
  /** Diario de aperturas. */
  openings?: Opening[];
  /** Gradeos enviados. */
  submissions?: Submission[];
  /** Códigos de barras de sellado que la app ha aprendido (código → producto). */
  barcodes?: Record<string, BarcodeLink>;
  settings: Settings;
}

export const DEFAULT_DATA: UserData = {
  collection: [],
  wishlist: [],
  transactions: [],
  sealed: [],
  openings: [],
  submissions: [],
  barcodes: {},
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
