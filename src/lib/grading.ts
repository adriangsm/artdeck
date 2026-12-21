// Pregradeo: estima la nota que podría poner cada empresa a partir del centrado
// medido en la foto y del estado de esquinas, bordes y superficie que indica el
// usuario. Es una ESTIMACIÓN orientativa: la nota real depende del evaluador.
//
// Umbrales de centrado (peor lado, en %), según las guías públicas de cada
// empresa y guías de referencia (2025-2026). TAG y ACE publican menos detalle:
// sus umbrales son aproximados.

export type CompanyId = 'PSA' | 'BGS' | 'CGC' | 'SGC' | 'TAG' | 'ACE';

export interface CenteringStep {
  grade: number;
  label: string;
  /** Máximo del lado mayor, delante (55 = 55/45). */
  front: number;
  /** Máximo del lado mayor, detrás. */
  back: number;
}

export interface Company {
  id: CompanyId;
  name: string;
  /** Notas con medio punto (9.5…). */
  halfPoints: boolean;
  /** Publica subnotas (centrado, esquinas, bordes, superficie). */
  subgrades: boolean;
  approximate?: boolean;
  steps: CenteringStep[];
}

export const COMPANIES: Company[] = [
  {
    id: 'PSA',
    name: 'PSA',
    halfPoints: false,
    subgrades: false,
    steps: [
      { grade: 10, label: 'Gem Mint 10', front: 55, back: 75 },
      { grade: 9, label: 'Mint 9', front: 60, back: 90 },
      { grade: 8, label: 'NM-MT 8', front: 65, back: 90 },
      { grade: 7, label: 'NM 7', front: 70, back: 90 },
      { grade: 6, label: 'EX-MT 6', front: 80, back: 90 },
      { grade: 5, label: 'EX 5', front: 85, back: 90 },
      { grade: 4, label: 'VG-EX 4', front: 85, back: 90 },
    ],
  },
  {
    id: 'BGS',
    name: 'Beckett (BGS)',
    halfPoints: true,
    subgrades: true,
    steps: [
      { grade: 10, label: 'Pristine 10', front: 50.5, back: 55 },
      { grade: 9.5, label: 'Gem Mint 9.5', front: 55, back: 60 },
      { grade: 9, label: 'Mint 9', front: 60, back: 65 },
      { grade: 8.5, label: 'NM-MT+ 8.5', front: 65, back: 70 },
      { grade: 8, label: 'NM-MT 8', front: 70, back: 75 },
      { grade: 7, label: 'NM 7', front: 75, back: 80 },
      { grade: 6, label: 'EX-MT 6', front: 80, back: 85 },
      { grade: 5, label: 'EX 5', front: 85, back: 90 },
    ],
  },
  {
    id: 'CGC',
    name: 'CGC',
    halfPoints: true,
    subgrades: false,
    steps: [
      { grade: 10.5, label: 'Pristine 10', front: 50.5, back: 55 },
      { grade: 10, label: 'Gem Mint 10', front: 55, back: 75 },
      { grade: 9.5, label: 'Mint+ 9.5', front: 60, back: 80 },
      { grade: 9, label: 'Mint 9', front: 62.5, back: 85 },
      { grade: 8.5, label: 'NM/Mint+ 8.5', front: 65, back: 90 },
      { grade: 8, label: 'NM/Mint 8', front: 70, back: 90 },
      { grade: 7, label: 'NM 7', front: 75, back: 90 },
      { grade: 6, label: 'EX/NM 6', front: 80, back: 90 },
    ],
  },
  {
    id: 'SGC',
    name: 'SGC',
    halfPoints: true,
    subgrades: false,
    steps: [
      { grade: 10.5, label: 'Pristine 10', front: 50.5, back: 55 },
      { grade: 10, label: 'Gem Mint 10', front: 55, back: 70 },
      { grade: 9.5, label: 'Mint+ 9.5', front: 60, back: 75 },
      { grade: 9, label: 'Mint 9', front: 65, back: 80 },
      { grade: 8.5, label: 'NM-MT+ 8.5', front: 67.5, back: 85 },
      { grade: 8, label: 'NM-MT 8', front: 70, back: 90 },
      { grade: 7, label: 'NM 7', front: 75, back: 90 },
      { grade: 6, label: 'EX-NM 6', front: 80, back: 90 },
      { grade: 5, label: 'EX 5', front: 85, back: 90 },
    ],
  },
  {
    id: 'TAG',
    name: 'TAG',
    halfPoints: true,
    subgrades: false,
    approximate: true,
    steps: [
      { grade: 10.5, label: 'Pristine 10', front: 51, back: 55 },
      { grade: 10, label: 'Gem Mint 10', front: 55, back: 65 },
      { grade: 9.5, label: 'Mint+ 9.5', front: 60, back: 70 },
      { grade: 9, label: 'Mint 9', front: 62.5, back: 75 },
      { grade: 8.5, label: 'NM-MT+ 8.5', front: 65, back: 80 },
      { grade: 8, label: 'NM-MT 8', front: 70, back: 85 },
      { grade: 7, label: 'NM 7', front: 75, back: 90 },
      { grade: 6, label: 'EX-MT 6', front: 80, back: 90 },
      { grade: 5, label: 'EX 5', front: 85, back: 90 },
    ],
  },
  {
    id: 'ACE',
    name: 'ACE',
    halfPoints: false,
    subgrades: true,
    approximate: true,
    steps: [
      { grade: 10, label: 'Gem Mint 10', front: 60, back: 75 },
      { grade: 9, label: 'Mint 9', front: 65, back: 85 },
      { grade: 8, label: 'NM-MT 8', front: 70, back: 90 },
      { grade: 7, label: 'NM 7', front: 75, back: 90 },
      { grade: 6, label: 'EX-MT 6', front: 80, back: 90 },
    ],
  },
];

// --- Estado indicado por el usuario --------------------------------------

export type Aspect = 'corners' | 'edges' | 'surface';

export interface ConditionOption {
  value: number; // subnota equivalente (escala 1–10)
  label: string;
  hint?: string;
}

export const CONDITION_OPTIONS: Record<Aspect, { title: string; help: string; options: ConditionOption[] }> = {
  corners: {
    title: 'Esquinas',
    help: 'Míralas de cerca (mejor con la lupa del móvil) por delante y por detrás.',
    options: [
      { value: 10, label: 'Perfectas', hint: 'Afiladas, sin ningún punto blanco' },
      { value: 9.5, label: 'Casi perfectas', hint: 'Una imperfección mínima, solo con lupa' },
      { value: 9, label: 'Un punto blanco leve', hint: 'En una o dos esquinas' },
      { value: 8, label: 'Blanqueo leve en varias' },
      { value: 7, label: 'Blanqueo visible', hint: 'Se ve a simple vista o empiezan a redondearse' },
      { value: 5, label: 'Redondeadas o dobladas' },
    ],
  },
  edges: {
    title: 'Bordes',
    help: 'Recorre los cuatro cantos, sobre todo el reverso azul, que delata el blanqueo.',
    options: [
      { value: 10, label: 'Perfectos', hint: 'Lisos, sin puntos blancos' },
      { value: 9.5, label: 'Casi perfectos', hint: 'Una mota mínima' },
      { value: 9, label: 'Algún punto blanco' },
      { value: 8, label: 'Blanqueo leve en un lado o más' },
      { value: 7, label: 'Blanqueo visible o pequeñas muescas' },
      { value: 5, label: 'Muy marcados o astillados' },
    ],
  },
  surface: {
    title: 'Superficie',
    help: 'Inclina la carta bajo una luz: así se ven rayas, líneas de impresión y abolladuras.',
    options: [
      { value: 10, label: 'Impecable', hint: 'Sin rayas ni líneas de impresión al trasluz' },
      { value: 9.5, label: 'Una marca mínima', hint: 'Una línea de impresión o rayita casi invisible' },
      { value: 9, label: 'Rayitas leves al trasluz' },
      { value: 8, label: 'Rayas visibles o una pequeña marca' },
      { value: 6, label: 'Abolladura o hendidura' },
      { value: 4, label: 'Pliegue o doblez' },
    ],
  },
};

// --- Cálculo ----------------------------------------------------------------

/** Centrado como "55/45": lado mayor en %. a y b son los márgenes opuestos. */
export function centeringPct(a: number, b: number): number {
  const t = a + b;
  if (!(t > 0)) return 50;
  return (Math.max(a, b) / t) * 100;
}

export function formatCentering(pct: number): string {
  const big = Math.round(pct);
  return `${big}/${100 - big}`;
}

export interface CenteringInput {
  /** Peor lado delantero (máx. de izquierda/derecha y arriba/abajo), en %. */
  front: number;
  /** Peor lado trasero, si se ha medido. */
  back?: number;
}

export interface CompanyEstimate {
  company: Company;
  grade: number;
  label: string;
  /** Nota máxima por centrado. */
  centeringCap: number;
  /** Lo que más limita la nota. */
  limitedBy: 'centrado' | 'esquinas' | 'bordes' | 'superficie' | null;
  subgrades?: { centering: number; corners: number; edges: number; surface: number };
  note?: string;
}

const LIMIT_NAME: Record<Aspect, CompanyEstimate['limitedBy']> = { corners: 'esquinas', edges: 'bordes', surface: 'superficie' };

function centeringCap(c: Company, cen: CenteringInput): number {
  // Si no se midió el reverso se supone correcto (se avisa en pantalla).
  const back = cen.back ?? 50;
  const step = c.steps.find((s) => cen.front <= s.front + 0.0001 && back <= s.back + 0.0001);
  return step ? step.grade : Math.min(4, c.steps[c.steps.length - 1].grade - 1);
}

/** Subnota de centrado estilo Beckett (escala 1–10, con 10 = Pristine). */
function centeringSub(c: Company, cen: CenteringInput): number {
  const cap = centeringCap(c, cen);
  return cap > 10 ? 10 : cap;
}

function roundDown(v: number, half: boolean): number {
  return half ? Math.floor(v * 2 + 1e-9) / 2 : Math.floor(v + 1e-9);
}

function labelFor(c: Company, grade: number): string {
  return c.steps.find((s) => s.grade === grade)?.label ?? `${grade}`;
}

export function estimateGrades(cen: CenteringInput, cond: Record<Aspect, number>): CompanyEstimate[] {
  const aspects: Aspect[] = ['corners', 'edges', 'surface'];
  const worst = aspects.reduce((w, a) => (cond[a] < cond[w] ? a : w), aspects[0]);
  const minCond = cond[worst];
  const halfCount = aspects.filter((a) => cond[a] === 9.5).length;

  return COMPANIES.map((c) => {
    const cap = centeringCap(c, cen);
    const top = c.steps[0].grade;
    let grade: number;
    let limitedBy: CompanyEstimate['limitedBy'] = null;
    let subgrades: CompanyEstimate['subgrades'];
    let note: string | undefined;

    if (c.subgrades) {
      // Media de subnotas, sin superar en más de 1 punto la peor (regla tipo Beckett).
      const sub = { centering: centeringSub(c, cen), corners: cond.corners, edges: cond.edges, surface: cond.surface };
      subgrades = sub;
      const values = [sub.centering, sub.corners, sub.edges, sub.surface];
      const lowest = Math.min(...values);
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      // Redondeo al medio punto más cercano, salvo que una subnota quede muy por debajo.
      const rounded = lowest <= avg - 1 ? roundDown(avg, c.halfPoints) : Math.round(avg * 2) / 2;
      grade = Math.min(rounded, lowest + 1, 10);
      if (!c.halfPoints) grade = Math.floor(grade);
      // Pristine: todas las subnotas casi perfectas.
      if (top > 10 && values.every((v) => v >= 9.5) && avg >= 9.75 && cap > 10) grade = top;
      if (c.id === 'BGS' && values.every((v) => v === 10)) note = 'Las cuatro subnotas a 10: sería Black Label.';
      if (c.id === 'BGS' && grade === 10 && !values.every((v) => v >= 9.5)) grade = 9.5;
    } else {
      // Sin subnotas: manda el peor aspecto. Para el 10 casi todo debe ser perfecto.
      let condGrade: number;
      if (minCond >= 10) condGrade = 10;
      else if (minCond >= 9.5) condGrade = halfCount <= 1 ? 10 : c.halfPoints ? 9.5 : 9;
      else condGrade = roundDown(minCond, c.halfPoints);
      grade = Math.min(cap, condGrade);
      if (top > 10 && minCond >= 10 && cap > 10) grade = top;
    }

    // En Beckett el centrado es una subnota más; en el resto limita la nota final.
    if (c.id !== 'BGS') grade = Math.min(grade, cap);
    const best = c.id === 'BGS' ? 10 : top;
    if (grade >= best) limitedBy = null;
    else if (cap < 10 && cap <= minCond) limitedBy = 'centrado';
    else if (minCond < 10) limitedBy = LIMIT_NAME[worst];
    if (cond.surface <= 4) note = 'Un pliegue suele dejar la nota en 5 o menos, sea cual sea el resto.';
    if (cond.surface <= 4) grade = Math.min(grade, c.halfPoints ? 4.5 : 4);

    return {
      company: c,
      grade,
      label: grade > 10 ? labelFor(c, grade) : labelFor(c, grade),
      centeringCap: cap,
      limitedBy,
      subgrades,
      note,
    };
  });
}

/** Texto corto para mostrar la nota (10.5 = Pristine 10). */
export function gradeText(e: CompanyEstimate): string {
  if (e.grade > 10) return 'Pristine 10';
  return e.label;
}
