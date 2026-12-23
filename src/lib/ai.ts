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

export interface AiGrade {
  esquinas: number;
  bordes: number;
  superficie: number;
  defectos: string[];
  confianza: 'baja' | 'media' | 'alta';
  comentario: string;
  proveedor: AiProvider;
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

async function post<T>(path: string, body: unknown): Promise<T> {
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

export function aiPregrade(provider: AiProvider, image: string): Promise<AiGrade> {
  return post<AiGrade>('/ia/pregradeo', { proveedor: provider, imagen: image });
}

export function acceptCloudflareLicense(): Promise<{ ok: boolean }> {
  return post('/ia/licencia', {});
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
