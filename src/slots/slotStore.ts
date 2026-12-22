import { create } from 'zustand';
import { audio } from '../audio';
import { emitVfx } from '../vfx/vfxStore';
import { getSlotConfig, ROOM_JACKPOT_KEY, sharedJackpot } from '../data/machines';
import { usePersonalJackpot } from '../games/personalJackpot';
import { bank } from '../economy/bank';
import { useSessionStore } from '../economy/session';
import { HALL_JACKPOT_MACHINE } from '../games/phase19/casinoLife';
import { useCasinoLifeStore } from '../games/phase19/casinoLifeStore';
import { useCareerStore } from '../games/phase20/careerStore';
import { useEvents41Store } from '../games/phase41/events41Store';
import { resolveSpin, type SpinOutcome } from './resolveSpin';
import { createRng, randomSeed } from './rng';
import type { SlotMachineConfig } from './types';
import { clearSlotResume, saveSlotResume, settlePendingSlotSpin } from '../games/phase42/cascadeResume';
import { useProfile } from '../progression/profileStore';

export type SlotPhase = 'idle' | 'spinning' | 'result';
export type SlotOverlay = 'paytable' | 'history' | null;

/**
 * Session de jeu sur une machine à sous. Orchestre la logique pure (`resolveSpin`),
 * le portefeuille, l'audio et l'animation 3D (pilotée par le moteur via `spinToken`).
 */
export interface SlotStoreState {
  machineId: string | null;
  phase: SlotPhase;
  /** Incrémenté à chaque tour pour déclencher l'animation 3D. */
  spinToken: number;
  outcome: SpinOutcome | null;
  stoppedReels: number;
  overlay: SlotOverlay;
  notice: string | null;

  enterMachine: (id: string) => boolean;
  leaveMachine: () => boolean;
  spin: () => boolean;
  notifyReelStopped: (reel: number) => void;
  setBetPerLine: (value: number) => void;
  setActiveLines: (value: number) => void;
  openOverlay: (overlay: Exclude<SlotOverlay, null>) => void;
  closeOverlay: () => void;
  clearNotice: () => void;
}

function clampBetToConfig(config: SlotMachineConfig, betPerLine: number): number {
  if (config.betSteps.includes(betPerLine)) return betPerLine;
  // Mise la plus proche parmi celles proposées par la machine.
  let best = config.defaultBetPerLine;
  let bestDist = Infinity;
  for (const step of config.betSteps) {
    const dist = Math.abs(step - betPerLine);
    if (dist < bestDist) {
      bestDist = dist;
      best = step;
    }
  }
  return best;
}

function clampLines(config: SlotMachineConfig, lines: number): number {
  return Math.min(config.paylines.length, Math.max(1, Math.round(lines)));
}

export const useSlotStore = create<SlotStoreState>((set, get) => ({
  machineId: null,
  phase: 'idle',
  spinToken: 0,
  outcome: null,
  stoppedReels: 0,
  overlay: null,
  notice: null,

  enterMachine: (id) => {
    const config = getSlotConfig(id);
    if (!config) return false;
    const wallet = bank();
    const betPerLine = clampBetToConfig(config, wallet.betPerLine);
    const activeLines = clampLines(config, wallet.activeLines);
    if (betPerLine !== wallet.betPerLine || activeLines !== wallet.activeLines) {
      wallet.setBetting(betPerLine, activeLines);
    }
    set({
      machineId: id,
      phase: 'idle',
      outcome: null,
      stoppedReels: 0,
      overlay: null,
      notice: null,
    });
    audio.startMusic(config.music);
    return true;
  },

  leaveMachine: () => {
    if (get().phase === 'spinning') return false;
    get().closeOverlay();
    set({ machineId: null, phase: 'idle', outcome: null, stoppedReels: 0, notice: null });
    audio.stopMusic();
    return true;
  },

  spin: () => {
    const state = get();
    if (!state.machineId || state.phase === 'spinning') return false;
    const config = getSlotConfig(state.machineId);
    if (!config) return false;
    const wallet = bank();
    const betPerLine = clampBetToConfig(config, wallet.betPerLine);
    const activeLines = clampLines(config, wallet.activeLines);
    const poolBefore =
      config.id === sharedJackpot.id
        ? wallet.jackpots[ROOM_JACKPOT_KEY] ?? sharedJackpot.jackpot.seed
        : wallet.jackpots[config.id] ?? config.jackpot.seed;

    const resolution = resolveSpin({
      config,
      balance: wallet.balance,
      jackpotPool: poolBefore,
      betPerLine,
      activeLines,
      rng: createRng(randomSeed()),
    });
    if (!resolution.ok) {
      const notice =
        resolution.error === 'insufficient-funds'
          ? 'Solde insuffisant pour cette mise. Baissez la mise ou le nombre de lignes.'
          : 'Mise invalide pour cette machine.';
      set({ notice });
      audio.error();
      return false;
    }
    const { outcome } = resolution;
    wallet.applySpinStart(config.id, outcome.bet, outcome.jackpotContribution);
    // Phase 42 — la mise vient d'être débitée : le tour (résultat déjà tiré) est
    // sauvegardé pour être réglé exactement une fois même après un rechargement.
    saveSlotResume(outcome, config.name);
    useCasinoLifeStore.getState().playerBet(outcome.bet);
    set({
      phase: 'spinning',
      outcome,
      stoppedReels: 0,
      notice: null,
      spinToken: state.spinToken + 1,
    });
    audio.spinStart(config.reels);
    return true;
  },

  notifyReelStopped: (reel) => {
    const state = get();
    if (state.phase !== 'spinning' || !state.outcome) return;
    audio.reelStop(reel);
    const config = getSlotConfig(state.machineId);
    const reelCount = config?.reels ?? 3;
    const stopped = Math.min(reelCount, state.stoppedReels + 1);
    if (stopped < reelCount) {
      set({ stoppedReels: stopped });
      return;
    }
    const outcome = state.outcome;
    bank().applySpinSettle(outcome, config?.name ?? outcome.machineId);
    // Phase 42 — tour réglé : on efface le snapshot dans le même bloc synchrone.
    clearSlotResume();
    const hallBonus = outcome.jackpotHit && state.machineId === HALL_JACKPOT_MACHINE ? useCasinoLifeStore.getState().hitHallJackpot() : 0;
    if (hallBonus > 0) {
      bank().creditChips(hallBonus, 'Jackpot progressif du hall', 'bonus');
      useSessionStore.getState().record(0, hallBonus);
    }
    useCareerStore.getState().recordSlots({ win: outcome.totalWin + hallBonus, bet: outcome.bet, jackpot: outcome.jackpotHit || hallBonus > 0 });
    // Phase 41 — chaque tour compte pour l'objectif « Week-end Machines ».
    useEvents41Store.getState().recordActivity('spin', 1);
    // Phase 34 — chaque mise alimente le jackpot personnel ; il tombe au hasard (1/300).
    usePersonalJackpot.getState().registerSpin(outcome.bet);
    set({ stoppedReels: stopped, phase: 'result' });

    if (outcome.jackpotHit) {
      audio.jackpot();
      emitVfx('jackpot', { amount: outcome.totalWin });
    } else if (outcome.totalWin > 0) {
      if (outcome.totalWin >= outcome.bet * 12) {
        audio.winBig();
        emitVfx('bigwin', { amount: outcome.totalWin });
      } else {
        audio.winSmall();
        emitVfx('win', { amount: outcome.totalWin });
      }
    } else {
      audio.lose();
    }
  },

  setBetPerLine: (value) => {
    if (get().phase === 'spinning') return;
    const config = getSlotConfig(get().machineId);
    if (!config || !config.betSteps.includes(value)) return;
    const wallet = bank();
    wallet.setBetting(value, clampLines(config, wallet.activeLines));
    audio.click();
  },

  setActiveLines: (value) => {
    if (get().phase === 'spinning') return;
    const config = getSlotConfig(get().machineId);
    if (!config) return;
    const lines = clampLines(config, value);
    const wallet = bank();
    wallet.setBetting(clampBetToConfig(config, wallet.betPerLine), lines);
    audio.click();
  },

  openOverlay: (overlay) => set({ overlay }),
  closeOverlay: () => set({ overlay: null }),
  clearNotice: () => set({ notice: null }),
}));

// Phase 42 — un tour laissé en attente par un rechargement (mise débitée, gain
// non encore crédité) est réglé automatiquement au chargement du module, une
// seule fois : le snapshot est effacé avant le crédit.
const autoSettledSlot = settlePendingSlotSpin();
if (autoSettledSlot) {
  useProfile.getState().pushToast({
    kind: 'info',
    icon: '🎰',
    text: `Tour de machine terminé après rechargement : ${autoSettledSlot.machineName} — ${autoSettledSlot.win} RC crédités.`,
  });
}

/** Configuration active (ou null). */
export function activeSlotConfig(): SlotMachineConfig | null {
  return getSlotConfig(useSlotStore.getState().machineId);
}
