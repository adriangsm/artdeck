import type { Submission } from './types';

/** Suma días hábiles (lunes a viernes) a una fecha. */
export function addBusinessDays(fromIso: string, days: number): Date {
  const d = new Date(fromIso);
  let left = Math.round(days);
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return d;
}

/** Días hábiles entre dos fechas. */
export function businessDaysBetween(fromIso: string, to: Date = new Date()): number {
  const d = new Date(fromIso);
  let n = 0;
  while (d < to) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (d <= to && wd !== 0 && wd !== 6) n++;
  }
  return n;
}

/** Cuándo debería volver (orientativo) y cuánto lleva. */
export function submissionProgress(s: Submission) {
  const elapsed = businessDaysBetween(s.sentDate, s.returnedDate ? new Date(s.returnedDate) : new Date());
  const eta = s.expectedDays ? addBusinessDays(s.sentDate, s.expectedDays) : undefined;
  const late = !!eta && !s.returnedDate && s.status !== 'devuelto' && eta < new Date();
  return { elapsed, eta, late, ratio: s.expectedDays ? Math.min(1, elapsed / s.expectedDays) : undefined };
}

export const fmtDate = (d: Date | string) => {
  const x = typeof d === 'string' ? new Date(d) : d;
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}`;
};
