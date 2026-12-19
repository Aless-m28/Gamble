import { create } from 'zustand';
import { pushEvent, type VfxBurstKind } from './particles';

export interface VfxEvent {
  id: number;
  kind: VfxBurstKind;
  amount?: number;
  at: number;
}

export interface VfxState {
  events: VfxEvent[];
  /** Déclenche un effet visuel éphémère (confettis, pièces, flash, texte flottant). */
  burst: (kind: VfxBurstKind, opts?: { amount?: number }) => number;
  dismiss: (id: number) => void;
  clear: () => void;
}

let seq = 0;

export const useVfx = create<VfxState>((set) => ({
  events: [],
  burst: (kind, opts) => {
    const id = ++seq;
    set((s) => ({ events: pushEvent(s.events, { id, kind, amount: opts?.amount, at: Date.now() }) }));
    return id;
  },
  dismiss: (id) => set((s) => ({ events: s.events.filter((e) => e.id !== id) })),
  clear: () => set({ events: [] }),
}));

/** Raccourci impératif pour déclencher un effet depuis un store ou un gestionnaire. */
export function emitVfx(kind: VfxBurstKind, opts?: { amount?: number }): void {
  useVfx.getState().burst(kind, opts);
}
