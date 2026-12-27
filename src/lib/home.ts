import type { Href } from 'expo-router';
import type { Settings } from './storage';

// Inicio a tu gusto: qué bloques ves, en qué orden, y qué atajos tienes a mano.

export const HOME_BLOCKS: { id: string; label: string; hint: string }[] = [
  { id: 'joyas', label: 'Tus joyas', hint: 'Tus cartas más valiosas' },
  { id: 'semana', label: 'Esta semana', hint: 'Lo que más sube y baja' },
  { id: 'gradeos', label: 'Gradeos en curso', hint: 'Lo que tienes en PSA, BGS…' },
  { id: 'aperturas', label: 'Última apertura', hint: 'Si ganaste o perdiste' },
  { id: 'expansiones', label: 'Tus expansiones', hint: 'Cuánto llevas de cada una' },
  { id: 'pregradeos', label: 'Últimos pregradeos', hint: 'Tus notas estimadas' },
];

export const SHORTCUTS: { id: string; icon: string; label: string; href: Href }[] = [
  { id: 'deseos', icon: '❤️', label: 'Deseos', href: '/deseos' },
  { id: 'sellado', icon: '📦', label: 'Sellado', href: '/sellado' },
  { id: 'aperturas', icon: '✂️', label: 'Aperturas', href: '/aperturas' },
  { id: 'gradeos', icon: '🏅', label: 'Gradeos', href: '/gradeos' },
  { id: 'ganancias', icon: '💶', label: 'Ganancias', href: '/ganancias' },
  { id: 'semana', icon: '📊', label: 'Tu semana', href: '/informe' },
  { id: 'feria', icon: '🎪', label: 'Feria', href: '/feria' },
  { id: 'salidas', icon: '🗓️', label: 'Salidas', href: '/lanzamientos' },
  { id: 'objetivos', icon: '🎯', label: 'Objetivos', href: '/objetivos' },
  { id: 'escaparate', icon: '🪟', label: 'Escaparate', href: '/escaparate' },
  { id: 'codigo', icon: '🔢', label: 'Código', href: '/sellado/codigo' },
  { id: 'seguro', icon: '🛡️', label: 'Seguro', href: '/informe-seguro' },
];

export const DEFAULT_SHORTCUTS = ['deseos', 'sellado', 'aperturas', 'gradeos'];

/** Bloques en el orden que elegiste (los nuevos, al final) y si se ven. */
export function homeLayout(settings: Settings) {
  const saved = settings.home?.order ?? [];
  const known = HOME_BLOCKS.map((b) => b.id);
  const order = [...saved.filter((id) => known.includes(id)), ...known.filter((id) => !saved.includes(id))];
  const hidden = new Set(settings.home?.hidden ?? []);
  const shortcuts = (settings.home?.shortcuts ?? DEFAULT_SHORTCUTS).filter((id) => SHORTCUTS.some((s) => s.id === id));
  return { order, hidden, shortcuts };
}
