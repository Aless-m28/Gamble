import type { InteractionPrompt } from '../store';

/**
 * Phase 28 — évite d'allouer et de publier un nouvel objet prompt à chaque image :
 * on réutilise l'objet précédent tant que la cible n'a pas changé.
 */
export function reusePrompt(prev: InteractionPrompt | null, id: string | null, label?: string, machineId?: string): InteractionPrompt | null {
  if (!id) return null;
  if (prev && prev.id === id && prev.label === (label ?? '') && prev.machineId === machineId) return prev;
  return machineId ? { id, label: label ?? '', machineId } : { id, label: label ?? '' };
}

export function promptChanged(prev: InteractionPrompt | null, next: InteractionPrompt | null): boolean {
  if (prev === next) return false;
  if (!prev || !next) return true;
  return prev.id !== next.id || prev.label !== next.label || prev.machineId !== next.machineId;
}
