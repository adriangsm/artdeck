// Informe para el seguro: un PDF con cada carta (foto, estado, lo que pagaste y lo que vale hoy) y tu
// producto sellado. Se crea en el móvil con jsPDF (librería libre que va dentro de la app): no se envía
// a ningún sitio. Los valores son orientativos de mercado, no una tasación oficial.

import type { Position } from './analyst';
import { imageUrl } from './tcgdex';
const LANG_ES: Record<string, string> = {
  es: 'Español', en: 'Inglés', fr: 'Francés', de: 'Alemán', it: 'Italiano', pt: 'Portugués', 'pt-br': 'Portugués (Brasil)',
  ja: 'Japonés', ko: 'Coreano', 'zh-tw': 'Chino tradicional', 'zh-cn': 'Chino simplificado', zh: 'Chino', id: 'Indonesio', th: 'Tailandés',
};
const languageLabel = (code: string) => LANG_ES[code] ?? code;
import { CONDITIONS, FINISHES, type SealedItem } from './types';

const money = (n: number | undefined) => (n === undefined || Number.isNaN(n) ? '-' : `${n.toFixed(2).replace('.', ',')} €`);
const dmy = (iso?: string) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '-');

/** Las fuentes del PDF solo tienen letras latinas: lo demás (japonés, chino…) se marca aparte. */
function latin(s: string, fallback: string): string {
  const clean = s.replace(/[\u202f\u00a0]/g, ' ');
  // eslint-disable-next-line no-control-regex
  return /[^\u0000-\u00ff€]/.test(clean) ? fallback : clean;
}

/** Foto de la carta, pequeña y en JPEG, para meterla en el PDF (null si no se puede). */
function thumb(url: string | undefined): Promise<string | null> {
  if (!url || typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 8000);
    img.onload = () => {
      clearTimeout(timer);
      try {
        const w = 120;
        const h = Math.round((w * img.naturalHeight) / Math.max(1, img.naturalWidth));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/jpeg', 0.8));
      } catch {
        resolve(null); // la web de la imagen no deja copiarla: va sin foto
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url.replace(/\/high\.(webp|png|jpg)$/, '/low.webp');
  });
}

export interface InsuranceInput {
  positions: Position[];
  sealed: SealedItem[];
  owner?: string;
  photos: boolean;
  onProgress?: (done: number, total: number) => void;
}

export async function buildInsurancePdf({ positions, sealed, owner, photos, onProgress }: InsuranceInput): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  const M = 14;
  const today = new Date().toISOString();
  const cards = [...positions].sort((a, b) => (b.unit ?? 0) - (a.unit ?? 0));
  const owned = sealed.filter((s) => !s.wanted);
  const cardsValue = cards.reduce((n, p) => n + (p.value ?? 0), 0);
  const sealedValue = owned.reduce((n, s) => n + (s.marketPrice ?? s.purchasePrice ?? 0) * s.quantity, 0);
  const paid =
    cards.reduce((n, p) => n + (p.item.purchasePrice ?? 0) * p.item.quantity, 0) + owned.reduce((n, s) => n + (s.purchasePrice ?? 0) * s.quantity, 0);
  const copies = cards.reduce((n, p) => n + p.item.quantity, 0);

  // Portada y resumen
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('Inventario de colección', M, 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(90);
  doc.text(`Cartas coleccionables · creado con ArtDeck el ${dmy(today)}`, M, 31);
  if (owner?.trim()) doc.text(`Titular: ${latin(owner.trim(), owner.trim().replace(/[^\u0000-\u00ff]/g, ''))}`, M, 37); // eslint-disable-line no-control-regex
  doc.setTextColor(0);
  const rows: [string, string][] = [
    ['Valor total estimado', money(cardsValue + sealedValue)],
    ['Cartas', `${copies} (${money(cardsValue)})`],
    ['Producto sellado', `${owned.reduce((n, s) => n + s.quantity, 0)} (${money(sealedValue)})`],
    ['Pagado (lo apuntado)', money(paid)],
  ];
  let y = 50;
  doc.setFontSize(12);
  for (const [k, v] of rows) {
    doc.setFont('helvetica', 'normal');
    doc.text(k, M, y);
    doc.setFont('helvetica', 'bold');
    doc.text(v, W - M, y, { align: 'right' });
    y += 8;
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(
    doc.splitTextToSize(
      'Valores orientativos de mercado (Cardmarket / TCGplayer) a la fecha del informe, para el estado indicado. No es una tasación oficial. Las cartas gradeadas usan el valor que apuntaste.',
      W - 2 * M,
    ),
    M,
    y + 4,
  );
  doc.setTextColor(0);

  // Cartas
  const ROW = photos ? 30 : 14;
  /** Título de sección y cabecera de la tabla; sigue en la misma página si cabe. */
  const header = (title: string, col: string, first: boolean) => {
    if (!first || y + 50 > 285) {
      doc.addPage();
      y = 10;
    } else y += 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(title, M, y + 8);
    doc.setFontSize(8);
    doc.setTextColor(110);
    doc.text(col, M + (photos && col === 'Carta' ? 22 : 0), y + 15);
    doc.text('Pagado', 150, y + 15, { align: 'right' });
    doc.text('Valor hoy', W - M, y + 15, { align: 'right' });
    doc.setTextColor(0);
    doc.setDrawColor(200);
    doc.line(M, y + 17, W - M, y + 17);
    return y + 20;
  };
  if (cards.length) {
    y += 6;
    y = header('Cartas', 'Carta', true);
    let i = 0;
    for (const p of cards) {
      const it = p.item;
      if (y + ROW > 285) y = header('Cartas (sigue)', 'Carta', false);
      const img = photos ? await thumb(imageUrl(it.image, 'low')) : null;
      onProgress?.(++i, cards.length);
      if (img) doc.addImage(img, 'JPEG', M, y, 18, 25);
      const x = M + (photos ? 22 : 0);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(doc.splitTextToSize(latin(it.name, `Carta ${it.localId} (nombre en ${languageLabel(it.lang).toLowerCase()})`), 95)[0], x, y + 4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(80);
      const cond = CONDITIONS.find((c) => c.code === it.condition)?.label ?? it.condition;
      const fin = FINISHES.find((f) => f.code === it.finish)?.label ?? it.finish;
      doc.text(latin(`${it.setName} · ${it.localId} · ${languageLabel(it.lang)}`, `${it.cardId} · ${languageLabel(it.lang)}`), x, y + 9);
      doc.text(
        `${it.graded ? `Gradeada ${it.graded.company} ${it.graded.grade}${it.graded.cert ? ` (cert. ${it.graded.cert})` : ''}` : `${cond} · ${fin}`}${it.quantity > 1 ? ` · ${it.quantity} copias` : ''}`,
        x,
        y + 13,
      );
      if (it.addedAt) doc.text(`Apuntada en ArtDeck el ${dmy(it.addedAt)}`, x, y + 17);
      doc.setTextColor(0);
      doc.setFontSize(9);
      doc.text(it.purchasePrice !== undefined ? money(it.purchasePrice * it.quantity) : '-', 150, y + 4, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(money(p.value), W - M, y + 4, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      if (it.quantity > 1 && p.unit !== undefined) {
        doc.setFontSize(7);
        doc.setTextColor(110);
        doc.text(`${money(p.unit)} / u`, W - M, y + 8, { align: 'right' });
        doc.setTextColor(0);
      }
      doc.setDrawColor(235);
      doc.line(M, y + ROW - 2, W - M, y + ROW - 2);
      y += ROW;
    }
  }

  // Sellado
  if (owned.length) {
    y = header('Producto sellado', 'Producto', true);
    for (const s of owned) {
      if (y + 14 > 285) y = header('Producto sellado (sigue)', 'Producto', false);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(doc.splitTextToSize(latin(s.name, 'Producto sellado (nombre no latino)'), 120)[0], M, y + 4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(80);
      doc.text(`${s.quantity} unidad(es) · ${languageLabel(s.lang)} · añadido el ${dmy(s.addedAt)}`, M, y + 9);
      doc.setTextColor(0);
      doc.setFontSize(9);
      doc.text(s.purchasePrice !== undefined ? money(s.purchasePrice * s.quantity) : '-', 150, y + 4, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(money((s.marketPrice ?? s.purchasePrice ?? 0) * s.quantity), W - M, y + 4, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setDrawColor(235);
      doc.line(M, y + 12, W - M, y + 12);
      y += 14;
    }
  }

  // Pie de página
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(140);
    doc.text(`Inventario ArtDeck · ${dmy(today)} · página ${p} de ${pages}`, W / 2, 292, { align: 'center' });
  }
  return doc.output('blob');
}
