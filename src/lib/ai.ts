// IA opcional a través de tu servidor (Cloudflare Worker). La app funciona sin ella:
// si el servidor no tiene IA configurada, estos botones no aparecen.
// Las fotos solo viajan a tu servidor y, desde ahí, al proveedor de IA que elijas.

import type { Report } from './analyst';
import { eur } from './pricing';
import { getServerUrl } from './server';

export type AiProvider = 'cloudflare' | 'claude';

export const PROVIDER_LABEL: Record<AiProvider, string> = {
  cloudflare: 'IA gratuita de Cloudflare',
  claude: 'Claude (de pago por uso)',
};

export interface AiStatus {
  cloudflare: boolean;
  claude: boolean;
}

export type AiZone =
  | `${'anverso' | 'reverso'}_esquina_${'sup' | 'inf'}_${'izq' | 'der'}`
  | `${'anverso' | 'reverso'}_borde_${'sup' | 'inf' | 'izq' | 'der'}`
  | `${'anverso' | 'reverso'}_superficie`;

export type RetakePhoto = 'anverso' | 'reverso' | 'esquinas' | 'rasante';

export interface AiGrade {
  esquinas: number;
  bordes: number;
  superficie: number;
  defectos: string[];
  /** Defectos por zona (servidores antiguos no lo envían). */
  zonas?: { zona: AiZone; nota: number; defecto: string }[];
  peorDefecto?: string;
  repetir?: { foto: RetakePhoto; motivo: string }[];
  confianza: 'baja' | 'media' | 'alta';
  comentario: string;
  proveedor: AiProvider;
}

export const RETAKE_LABEL: Record<RetakePhoto, string> = {
  anverso: 'Foto del anverso',
  reverso: 'Foto del reverso',
  esquinas: 'Primeros planos de las esquinas',
  rasante: 'Foto con luz rasante',
};

/** Primeros planos y luz rasante en una sola imagen, con la etiqueta de cada uno. */
export function composeDetails(tiles: { label: string; photo: HTMLCanvasElement }[]): string | undefined {
  if (!tiles.length) return undefined;
  const cols = Math.min(4, tiles.length);
  const rows = Math.ceil(tiles.length / cols);
  const T = 380;
  const lab = 34;
  const c = document.createElement('canvas');
  c.width = cols * T;
  c.height = rows * (T + lab);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, c.width, c.height);
  tiles.forEach((t, i) => {
    const x = (i % cols) * T;
    const y = Math.floor(i / cols) * (T + lab);
    const k = Math.min(T / t.photo.width, T / t.photo.height);
    const w = t.photo.width * k;
    const h = t.photo.height * k;
    ctx.drawImage(t.photo, x + (T - w) / 2, y + lab + (T - h) / 2, w, h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(t.label, x + 8, y + 25);
  });
  const k = Math.min(1, 1600 / Math.max(c.width, c.height));
  if (k < 1) {
    const s = document.createElement('canvas');
    s.width = Math.round(c.width * k);
    s.height = Math.round(c.height * k);
    s.getContext('2d')!.drawImage(c, 0, 0, s.width, s.height);
    return s.toDataURL('image/jpeg', 0.8);
  }
  return c.toDataURL('image/jpeg', 0.8);
}

export class AiError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

let statusCache: { url: string; at: number; status: AiStatus } | null = null;

/** Qué IA tiene configurada tu servidor (se consulta como mucho cada 10 minutos). */
export async function aiStatus(): Promise<AiStatus> {
  const url = getServerUrl();
  if (!url) return { cloudflare: false, claude: false };
  if (statusCache && statusCache.url === url && Date.now() - statusCache.at < 10 * 60 * 1000) return statusCache.status;
  try {
    const res = await fetch(`${url}/estado`);
    const j = (await res.json()) as { ia?: Partial<AiStatus> };
    const status = { cloudflare: j.ia?.cloudflare === true, claude: j.ia?.claude === true };
    statusCache = { url, at: Date.now(), status };
    return status;
  } catch {
    return { cloudflare: false, claude: false };
  }
}

/** Elige el proveedor: el de Ajustes si está disponible; si no, el que haya. */
export function pickProvider(status: AiStatus, preferred?: AiProvider): AiProvider | null {
  if (preferred && status[preferred]) return preferred;
  if (status.cloudflare) return 'cloudflare';
  if (status.claude) return 'claude';
  return null;
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  const url = getServerUrl();
  if (!url) throw new AiError('Configura tu servidor en Ajustes');
  let res: Response;
  try {
    res = await fetch(`${url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new AiError('Sin conexión con tu servidor');
  }
  const j = (await res.json().catch(() => ({}))) as T & { error?: string; codigo?: string };
  if (!res.ok) throw new AiError(j.error ?? `Error ${res.status}`, j.codigo);
  return j;
}

/** Une anverso y reverso en una sola imagen JPEG (lado mayor ≤ 1400 px) para enviarla. */
export function composeForAi(front: HTMLCanvasElement, back?: HTMLCanvasElement): string {
  const h = 1000;
  const fw = Math.round((front.width / front.height) * h);
  const bw = back ? Math.round((back.width / back.height) * h) : 0;
  const gap = back ? 20 : 0;
  let W = fw + gap + bw;
  let H = h;
  const scale = Math.min(1, 1400 / Math.max(W, H));
  W = Math.round(W * scale);
  H = Math.round(H * scale);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(front, 0, 0, Math.round(fw * scale), H);
  if (back) ctx.drawImage(back, Math.round((fw + gap) * scale), 0, Math.round(bw * scale), H);
  return c.toDataURL('image/jpeg', 0.85);
}

export function aiPregrade(provider: AiProvider, image: string, details?: string): Promise<AiGrade> {
  return post<AiGrade>('/ia/pregradeo', { proveedor: provider, imagen: image, ...(details ? { detalles: details } : {}) });
}

export async function aiAnalyst(provider: AiProvider, question: string, context: string): Promise<string> {
  const r = await post<{ respuesta: string }>('/ia/analista', { proveedor: provider, pregunta: question, contexto: context });
  return r.respuesta;
}

/**
 * Resumen de tu colección para el analista: solo nombres de cartas, precios y
 * tendencias (nada de datos personales).
 */
export function reportContext(report: Report): string {
  const lines = [
    `Valor total: ${eur(report.value)} · ${report.copies} cartas · pagado (las que tienen precio): ${eur(report.cost)}`,
    `Ganancia latente: ${eur(report.unrealized)} · ganancia por ventas: ${eur(report.realized)} · gastado: ${eur(report.spent)} · ingresado: ${eur(report.income)}`,
  ];
  const top = [...report.positions].filter((p) => p.value).sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  lines.push('Cartas más valiosas (valor · cambio 7d · cambio 30d · pagado):');
  for (const p of top.slice(0, 25)) {
    const it = p.item;
    lines.push(
      `- ${it.name} (${it.setName} ${it.localId}, ${it.lang}, ${it.graded ? `${it.graded.company} ${it.graded.grade}` : it.condition}) x${it.quantity}: ${eur(p.value)} · ${fmtPct(p.m.change7)} · ${fmtPct(p.m.change30)} · ${p.cost !== undefined ? eur(p.cost) : 'sin precio de compra'}`,
    );
  }
  if (report.insights.length) {
    lines.push('Señales de la app:');
    for (const i of report.insights.slice(0, 10)) lines.push(`- [${i.kind}] ${i.title}: ${i.detail}`);
  }
  return lines.join('\n').slice(0, 7800);
}

function fmtPct(n?: number) {
  return n === undefined ? 's/d' : `${n > 0 ? '+' : ''}${Math.round(n)} %`;
}

export interface AiIdentity {
  juego: 'pokemon' | 'onepiece' | 'otro';
  nombre: string;
  nombreIngles: string;
  numero: string;
  expansion: string;
  idioma: string;
  proveedor: AiProvider;
}

/** Foto de la carta reducida para identificarla (lado mayor ≤ 1200 px). */
export function photoForAi(src: HTMLCanvasElement): string {
  const k = Math.min(1, 1200 / Math.max(src.width, src.height));
  const c = document.createElement('canvas');
  c.width = Math.round(src.width * k);
  c.height = Math.round(src.height * k);
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

export function aiIdentify(provider: AiProvider, image: string): Promise<AiIdentity> {
  return post<AiIdentity>('/ia/identificar', { proveedor: provider, imagen: image });
}

export interface AiAuth {
  veredicto: 'normal' | 'revisar' | 'sospechosa' | 'no_se';
  senales: string[];
  consejo: string;
  proveedor: AiProvider;
}

/** Opinión de la IA sobre si la carta parece auténtica (imagen oficial + tu foto). Orientativa. */
export function aiAuthenticity(provider: AiProvider, official: string, photo: string, name: string): Promise<AiAuth> {
  return post<AiAuth>('/ia/autenticidad', { proveedor: provider, oficial: official, imagen: photo, carta: name });
}
