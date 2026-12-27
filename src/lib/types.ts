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
  /** Si ya está gradeada por una empresa (PSA, BGS…). */
  graded?: GradedInfo;
  /** Marcada para cambiar o vender. */
  forTrade?: boolean;
  /** Carpeta (binder) en la que la guardas. */
  binder?: string;
}

export const GRADING_COMPANIES = ['PSA', 'BGS', 'CGC', 'SGC', 'TAG', 'ACE'] as const;

export interface GradedInfo {
  company: string; // PSA, BGS, CGC…
  grade: string; // "10", "9.5"…
  cert?: string; // número de certificado
  /** Valor en euros según ventas reales (se actualiza a mano desde la ficha). */
  value?: number;
  valueDate?: string; // ISO
  /** Lo que te costó gradearla (tarifa, envío y seguro), en euros. */
  cost?: number;
}

export type SealedKind = 'etb' | 'caja' | 'sobre' | 'blister' | 'coleccion' | 'lata' | 'otro';

export const SEALED_KINDS: { code: SealedKind; label: string }[] = [
  { code: 'etb', label: 'Elite Trainer Box' },
  { code: 'caja', label: 'Caja de sobres' },
  { code: 'sobre', label: 'Sobre suelto' },
  { code: 'blister', label: 'Blíster' },
  { code: 'coleccion', label: 'Colección especial' },
  { code: 'lata', label: 'Lata' },
  { code: 'otro', label: 'Otro' },
];

/** Catálogos de sellado (vía tu servidor): TCGplayer (EE. UU.) y Cardmarket (Europa, «cm-»). */
export type SealedCatalog = 'pokemon' | 'pokemon-jp' | 'onepiece' | 'cm-pokemon-eu' | 'cm-pokemon-jp' | 'cm-onepiece-en' | 'cm-onepiece-jp';

export const SEALED_CATALOG_CODES: SealedCatalog[] = [
  'pokemon',
  'pokemon-jp',
  'onepiece',
  'cm-pokemon-eu',
  'cm-pokemon-jp',
  'cm-onepiece-en',
  'cm-onepiece-jp',
];

/** Enlace de un producto sellado con su ficha de TCGplayer o Cardmarket (para el precio automático). */
export interface SealedRef {
  cat: SealedCatalog;
  group: number; // expansión
  product: number;
  set?: string; // nombre de la expansión
  image?: string;
}

/** Producto sellado: ETB, cajas, sobres… Precio automático si está enlazado a TCGplayer, o puesto a mano. */
export interface SealedItem {
  id: string;
  game: Game;
  lang: string;
  name: string;
  kind: SealedKind;
  quantity: number;
  purchasePrice?: number; // EUR por unidad
  marketPrice?: number; // EUR por unidad (automático o a mano)
  priceDate?: string; // ISO, cuándo se actualizó el valor
  /** De dónde sale el valor: a mano, mercado de EE. UU. (TCGplayer) pasado a euros, o Cardmarket (euros). */
  priceSource?: 'manual' | 'tcgplayer' | 'cardmarket';
  usd?: number; // último precio en dólares (TCGplayer)
  tcg?: SealedRef;
  /** Lo quieres comprar (no cuenta en el valor): aviso si baja de target. */
  wanted?: boolean;
  target?: number; // EUR por unidad
  notes?: string;
  addedAt: string;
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

// --- Diario de aperturas ---------------------------------------------------------

/** Una carta que salió al abrir (con su valor en ese momento). */
export interface OpeningPull {
  name: string;
  cardId?: string;
  lang?: string;
  setName?: string;
  localId?: string;
  image?: string;
  value?: number; // EUR
  /** Si la añadiste a tu colección. */
  collectionId?: string;
}

/** Lo que abriste (caja, ETB, sobres…), lo que te costó y lo que te salió. */
export interface Opening {
  id: string;
  date: string; // ISO
  productName: string;
  game: Game;
  lang?: string;
  packs?: number;
  cost?: number; // EUR (todo lo abierto)
  /** Del sellado que tenías, si salió de ahí. */
  sealedId?: string;
  pulls: OpeningPull[];
  /** Valor aproximado del resto de cartas (comunes, etc.), si quieres contarlo. */
  bulkValue?: number;
  notes?: string;
}

// --- Gradeos enviados ------------------------------------------------------------

export type SubmissionStatus = 'preparando' | 'enviado' | 'recibido' | 'calificando' | 'devuelto';

export const SUBMISSION_STATUSES: { code: SubmissionStatus; label: string }[] = [
  { code: 'preparando', label: 'Preparando' },
  { code: 'enviado', label: 'Enviado' },
  { code: 'recibido', label: 'Recibido por la empresa' },
  { code: 'calificando', label: 'Calificando' },
  { code: 'devuelto', label: 'De vuelta en casa' },
];

export interface SubmissionCard {
  /** Carta de tu colección, si está en ella. */
  collectionId?: string;
  name: string;
  image?: string;
  declared?: number; // valor declarado, EUR
  grade?: string; // nota recibida
  cert?: string;
}

/** Un envío a gradear: empresa, cartas, coste, estado y notas recibidas. */
export interface Submission {
  id: string;
  company: string;
  service?: string; // nivel de servicio
  sentDate: string; // ISO (fecha del envío)
  /** Días hábiles que dice tardar la empresa (para estimar la vuelta). */
  expectedDays?: number;
  cost?: number; // total: tarifas + envío + seguro, EUR
  status: SubmissionStatus;
  tracking?: string;
  cards: SubmissionCard[];
  returnedDate?: string;
  notes?: string;
}

// --- Códigos de barras aprendidos -------------------------------------------------

/** Lo que es un código de barras (EAN/UPC) de un producto sellado, aprendido al escanearlo. */
export interface BarcodeLink {
  name: string;
  ref?: SealedRef;
  kind?: SealedKind;
  game?: Game;
  lang?: string;
}
