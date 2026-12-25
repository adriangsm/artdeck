// Progreso de colección por expansión: cuántas cartas distintas tienes.

import { isOnePiece } from './onepiece';
import { setIdOf } from './tcgdex';
import type { CollectionItem } from './types';

/** Expansión de una carta: «sv03.5-006» → «sv03.5»; One Piece «op:OP01-001_p1» → «OP-01». */
export function setOfCard(cardId: string): string {
  if (isOnePiece(cardId)) {
    const m = /^op:([A-Z]+)(\d+)-/.exec(cardId);
    return m ? `${m[1]}-${m[2]}` : '';
  }
  return setIdOf(cardId);
}

/** Cartas distintas que tienes por expansión (Pokémon en un idioma; One Piece en cualquiera). */
export function ownedBySet(collection: CollectionItem[], lang: string): Map<string, number> {
  const seen = new Set<string>();
  const out = new Map<string, number>();
  for (const c of collection) {
    const op = c.game === 'onepiece' || isOnePiece(c.cardId);
    if (!op && c.lang !== lang) continue;
    if (seen.has(c.cardId)) continue;
    seen.add(c.cardId);
    const s = setOfCard(c.cardId);
    out.set(s, (out.get(s) ?? 0) + 1);
  }
  return out;
}
