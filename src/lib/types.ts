// Modelo de dominio de ArtDeck.
// Está pensado para varios juegos (Pokémon ahora, One Piece después) y
// para varios usuarios (hoy se guarda en el móvil, mañana en un servidor).

export type Game = 'pokemon' | 'onepiece';

/** Estados de conservación, con la escala de Cardmarket. */
export type Condition = 'MT' | 'NM' | 'EX' | 'GD' | 'LP' | 'PL' | 'PO';

export const CONDITIONS: { code: Condition; label: string }[] = [
  { code: 'MT', label: 'Mint' },
  { code: 'NM', label: 'Near Mint' },
  { code: 'EX', label: 'Excellent' },
  { code: 'GD', label: 'Good' },
  { code: 'LP', label: 'Light Played' },
  { code: 'PL', label: 'Played' },
  { code: 'PO', label: 'Poor' },
];

/** Acabado de la carta (afecta al precio). */
export type Finish = 'normal' | 'holo' | 'reverse' | 'firstEdition';

export const FINISHES: { code: Finish; label: string }[] = [
  { code: 'normal', label: 'Normal' },
  { code: 'holo', label: 'Holo' },
  { code: 'reverse', label: 'Reverse holo' },
  { code: 'firstEdition', label: '1ª edición' },
];

/** Referencia mínima a una carta del catálogo, guardada junto a cada entrada. */
export interface CardRef {
  game: Game;
  cardId: string; // id del catálogo, p. ej. "swsh3-136"
  lang: string; // idioma de la carta física, p. ej. "es", "ja"
  name: string;
  setName: string;
  localId: string;
  image?: string; // URL base de la imagen
}

export interface CollectionItem extends CardRef {
  id: string;
  condition: Condition;
  finish: Finish;
  quantity: number;
  purchasePrice?: number; // EUR por unidad
  notes?: string;
  addedAt: string; // ISO
  /** Último pregradeo hecho con la app (estimación). */
  pregrade?: PregradeRecord;
}

export interface PregradeRecord {
  date: string; // ISO
  front: string; // centrado delantero, p. ej. "55/45"
  back?: string;
  grades: Record<string, string>; // empresa → nota estimada
}

export interface WishlistItem extends CardRef {
  id: string;
  maxPrice?: number; // EUR: precio objetivo para avisar
  addedAt: string;
}

export type TransactionKind = 'compra' | 'venta';

export interface Transaction extends CardRef {
  id: string;
  kind: TransactionKind;
  condition: Condition;
  finish: Finish;
  quantity: number;
  unitPrice: number; // EUR
  fees?: number; // EUR: comisiones y envío
  counterparty?: string; // a quién / de quién
  date: string; // ISO
}
