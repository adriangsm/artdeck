// ¿Es buena oferta? Compara el precio que te piden (con envío) con el de
// referencia de la carta en ese estado, versión y, si está gradeada, esa nota.

export type DealVerdict = 'chollo' | 'bueno' | 'justo' | 'caro' | 'muyCaro' | 'sospechoso';

export const DEAL_TEXT: Record<DealVerdict, { icon: string; title: string; detail: string }> = {
  sospechoso: {
    icon: '⚠️',
    title: 'Demasiado barata',
    detail:
      'Está muy por debajo de lo que se vende. Puede ser un chollo, pero desconfía: pide fotos con buena luz (delante, detrás y esquinas), comprueba que sea auténtica y que el estado sea el que dicen.',
  },
  chollo: { icon: '🔥', title: 'Chollo', detail: 'Bastante por debajo de su precio de referencia.' },
  bueno: { icon: '👍', title: 'Buen precio', detail: 'Algo por debajo de su precio de referencia.' },
  justo: { icon: '👌', title: 'Precio justo', detail: 'En la línea de lo que se vende.' },
  caro: { icon: '🤔', title: 'Algo cara', detail: 'Por encima de su precio de referencia: intenta negociar.' },
  muyCaro: { icon: '🚫', title: 'Cara', detail: 'Bastante por encima de lo que se vende. Mejor buscar otra.' },
};

export interface DealResult {
  verdict: DealVerdict;
  /** Diferencia con el precio de referencia, en %. */
  diffPct: number;
  /** Diferencia en euros (negativo = te ahorras). */
  diff: number;
}

/**
 * `reference` = precio de referencia; `low` = lo más barato que se suele ver
 * (para detectar precios demasiado buenos para ser verdad).
 */
export function judgeDeal(asked: number, reference: number, low?: number): DealResult {
  const ratio = asked / reference;
  const diff = Math.round((asked - reference) * 100) / 100;
  const diffPct = (ratio - 1) * 100;
  let verdict: DealVerdict;
  if (ratio < 0.5 || (low !== undefined && low > 0 && asked < low * 0.6 && reference > 10)) verdict = 'sospechoso';
  else if (ratio <= 0.8) verdict = 'chollo';
  else if (ratio <= 0.95) verdict = 'bueno';
  else if (ratio <= 1.07) verdict = 'justo';
  else if (ratio <= 1.25) verdict = 'caro';
  else verdict = 'muyCaro';
  return { verdict, diffPct, diff };
}
