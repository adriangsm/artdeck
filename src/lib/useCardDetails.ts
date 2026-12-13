import { useEffect, useMemo, useState } from 'react';
import { getCard, type CardDetail } from './tcgdex';

export const cardKey = (lang: string, cardId: string) => `${lang}:${cardId}`;

/** Descarga el detalle (y precio) de varias cartas, 4 a la vez. */
export function useCardDetails(refs: { lang: string; cardId: string }[]) {
  const keys = useMemo(() => [...new Set(refs.map((r) => cardKey(r.lang, r.cardId)))].sort(), [refs]);
  const keySig = keys.join('|');
  const [details, setDetails] = useState<Record<string, CardDetail>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const pending = keys.filter((k) => !details[k]);
    if (pending.length === 0) return;
    setLoading(true);
    let i = 0;
    const worker = async () => {
      while (!cancelled && i < pending.length) {
        const k = pending[i++];
        const sep = k.indexOf(':');
        try {
          const d = await getCard(k.slice(0, sep), k.slice(sep + 1));
          if (!cancelled) setDetails((prev) => ({ ...prev, [k]: d }));
        } catch {
          // Si una carta falla, seguimos con las demás.
        }
      }
    };
    Promise.all([worker(), worker(), worker(), worker()]).finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keySig]);

  return { details, loading };
}
