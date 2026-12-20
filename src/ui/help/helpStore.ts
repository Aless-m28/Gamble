import { create } from 'zustand';
import type { HelpContext, HelpId } from './helpContent';

interface HelpState {
  helpId: HelpId | null;
  step: number;
  ctx: Partial<HelpContext>;
  open: (id: HelpId, ctx?: Partial<HelpContext>) => void;
  close: () => void;
  go: (step: number) => void;
  next: (count: number) => void;
  prev: () => void;
  resetForTests: () => void;
}

/** Phase 27 — état global de l'aide en direct (une seule aide ouverte à la fois). */
export const useHelpStore = create<HelpState>((set, get) => ({
  helpId: null,
  step: 0,
  ctx: {},
  open: (id, ctx = {}) => set({ helpId: id, step: 0, ctx }),
  close: () => set({ helpId: null, step: 0, ctx: {} }),
  go: (step) => set({ step: Math.max(0, step) }),
  next: (count) => {
    const { step } = get();
    if (count <= 0) return;
    set({ step: Math.min(count - 1, step + 1) });
  },
  prev: () => set({ step: Math.max(0, get().step - 1) }),
  resetForTests: () => set({ helpId: null, step: 0, ctx: {} }),
}));
