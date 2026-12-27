// Exportar a Excel: archivo CSV con punto y coma y coma decimal (lo que espera
// Excel en español) y marca UTF-8 para que salgan bien las tildes.

import { languageLabel } from './tcgdex';
import { SEALED_KINDS, type CollectionItem, type SealedItem, type Transaction } from './types';

type Cell = string | number | undefined;

function cell(v: Cell): string {
  if (v === undefined) return '';
  let t = typeof v === 'number' ? v.toFixed(2).replace('.', ',') : v;
  // Evita que Excel interprete el texto como fórmula (=, +, -, @).
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  return '\uFEFF' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
}

export function collectionCsv(items: CollectionItem[], valueOf: (c: CollectionItem) => number | undefined): string {
  return toCsv(
    [
      'Carta',
      'Expansión',
      'Número',
      'Idioma',
      'Estado',
      'Acabado',
      'Cantidad',
      'Pagado (€/u)',
      'Valor (€/u)',
      'Gradeada',
      'Certificado',
      'Pregradeo PSA',
      'Carpeta',
      'Para cambio',
      'Notas',
      'Añadida',
    ],
    items.map((c) => [
      c.name,
      c.setName,
      c.localId,
      languageLabel(c.lang),
      c.condition,
      c.finish,
      String(c.quantity),
      c.purchasePrice,
      valueOf(c),
      c.graded ? `${c.graded.company} ${c.graded.grade}` : '',
      c.graded?.cert,
      c.pregrade?.grades.PSA,
      c.binder,
      c.forTrade ? 'Sí' : '',
      c.notes,
      c.addedAt.slice(0, 10),
    ]),
  );
}

export function transactionsCsv(list: Transaction[]): string {
  return toCsv(
    [
      'Fecha',
      'Tipo',
      'Carta',
      'Expansión',
      'Número',
      'Idioma',
      'Estado',
      'Cantidad',
      'Precio (€/u)',
      'Comisiones (€)',
      'Total (€)',
      'Con quién',
    ],
    list.map((t) => [
      t.date.slice(0, 10),
      t.kind === 'compra' ? 'Compra' : 'Venta',
      t.name,
      t.setName,
      t.localId,
      languageLabel(t.lang),
      t.condition,
      String(t.quantity),
      t.unitPrice,
      t.fees,
      t.unitPrice * t.quantity + (t.kind === 'compra' ? (t.fees ?? 0) : -(t.fees ?? 0)),
      t.counterparty,
    ]),
  );
}

export function sealedCsv(list: SealedItem[]): string {
  return toCsv(
    [
      'Producto',
      'Lista',
      'Tipo',
      'Juego',
      'Idioma',
      'Cantidad',
      'Pagado (€/u)',
      'Valor (€/u)',
      'Fuente del valor',
      'Valor actualizado',
      'Notas',
    ],
    list.map((s) => [
      s.name,
      s.wanted ? 'Quiero' : 'Tengo',
      SEALED_KINDS.find((k) => k.code === s.kind)?.label ?? s.kind,
      s.game === 'onepiece' ? 'One Piece' : 'Pokémon',
      languageLabel(s.lang),
      String(s.quantity),
      s.purchasePrice,
      s.marketPrice,
      s.priceSource === 'tcgplayer' ? 'TCGplayer (EE. UU.)' : s.priceSource === 'cardmarket' ? 'Cardmarket (Europa)' : s.marketPrice !== undefined ? 'A mano' : '',
      s.priceDate?.slice(0, 10),
      s.notes,
    ]),
  );
}

/** Comparte el archivo (en iPhone: Guardar en Archivos, AirDrop, Mail…) o lo descarga. */
export async function shareFile(name: string, content: string | Blob, type = 'text/csv'): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const nav = globalThis.navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const file = new File([blob], name, { type });
  if (nav?.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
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

/** Comparte un texto (lista de cambios) o lo copia al portapapeles. */
export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  const nav = globalThis.navigator;
  if (nav?.share) {
    try {
      await nav.share({ title, text });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  try {
    await nav?.clipboard?.writeText(text);
    return 'copied';
  } catch {
    return 'cancelled';
  }
}
