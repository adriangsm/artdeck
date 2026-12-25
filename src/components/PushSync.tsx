import { usePushSync } from '@/components/PushSettings';

/** Sin interfaz: mantiene sincronizada la lista de cartas de los avisos push. */
export function PushSync() {
  usePushSync();
  return null;
}
