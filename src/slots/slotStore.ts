import { create } from 'zustand';
import { audio } from '../audio';
import { L } from '../polish/polish';
import { usePolish } from '../polish/polishStore';
import { emitVfx } from '../vfx/vfxStore';
import { getSlotConfig, ROOM_JACKPOT_KEY, sharedJackpot } from '../data/machines';
import { usePersonalJackpot } from '../games/personalJackpot';
import { bank } from '../economy/bank';
import { useSessionStore } from '../economy/session';
import { HALL_JACKPOT_MACHINE } from '../games/phase19/casinoLife';
import { useCasinoLifeStore } from '../games/phase19/casinoLifeStore';
import { useCareerStore } from '../games/phase20/careerStore';
import { useEvents41Store } from '../games/phase41/events41Store';
import { jackpotHourBonus } from '../events/casinoEvents';
import { recordSoireesEvent } from '../events/soireesCareer';
import { useProfile } from '../progression/profileStore';
import { resolveSpin, type SpinOutcome } from './resolveSpin';
import { createRng, randomSeed } from './rng';
import type { SlotMachineConfig } from './types';
import { PERSISTABLE_SLOT_IDS, readSlotSession, writeSlotSession, type PersistedSlotSession } from '../games/sessionPersist';

function isPersistableSlot(id: string | null): id is 'classic-slots' | 'royal-five' {
  return id !== null && (PERSISTABLE_SLOT_IDS as readonly string[]).includes(id);
}
import { hapticFeedback } from '../haptics';
import { noteSettledRound } from '../games/mobileTracking';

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
  /** Étape 2 — bonus en RC versé par l'Heure du Jackpot sur le dernier tour (0 sinon). */
  jackpotBonus: number;
  /** Lot 33 bis — mise exacte du dernier tour joué sur cette machine (pour « Répéter »). */
  lastSpinBet: { betPerLine: number; activeLines: number } | null;

  enterMachine: (id: string) => boolean;
  leaveMachine: () => boolean;
  spin: () => boolean;
  repeatLastSpin: () => boolean;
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
  jackpotBonus: 0,
  lastSpinBet: null,

  enterMachine: (id) => {
    const config = getSlotConfig(id);
    if (!config) return false;
    const wallet = bank();
    // Lot 36/39 : reprise locale de classic-slots et royal-five. Aucun crédit/débit ici.
    const saved = isPersistableSlot(id) ? readSlotSession() : null;
    const hydrate = saved && saved.machineId === id ? saved : null;
    const betPerLine = clampBetToConfig(config, hydrate ? Number(hydrate.betPerLine) || wallet.betPerLine : wallet.betPerLine);
    const activeLines = clampLines(config, hydrate ? Number(hydrate.activeLines) || wallet.activeLines : wallet.activeLines);
    if (betPerLine !== wallet.betPerLine || activeLines !== wallet.activeLines) {
      wallet.setBetting(betPerLine, activeLines);
    }
    const lastSpinBet =
      hydrate && hydrate.lastSpinBet && Number(hydrate.lastSpinBet.betPerLine) > 0
        ? {
            betPerLine: clampBetToConfig(config, Number(hydrate.lastSpinBet.betPerLine)),
            activeLines: clampLines(config, Number(hydrate.lastSpinBet.activeLines) || activeLines),
          }
        : null;
    // Lot 47 — reprise de la manche en cours : seul un tour encore en cours de
    // rotation est rejoué avec son outcome sauvegardé, sans nouveau débit.
    const restoredOutcome = hydrate?.outcome ?? null;
    const restoredPhase: SlotPhase = hydrate?.phase === 'spinning' && restoredOutcome ? 'spinning' : 'idle';
    const restoredToken = restoredPhase === 'spinning' ? get().spinToken + 1 : get().spinToken;
    set({
      machineId: id,
      phase: restoredPhase,
      outcome: restoredPhase === 'spinning' ? restoredOutcome : null,
      stoppedReels: 0,
      spinToken: restoredToken,
      overlay: null,
      notice: null,
      jackpotBonus: 0,
      lastSpinBet,
    });
    audio.startMusic(config.music);
    return true;
  },

  leaveMachine: () => {
    if (get().phase === 'spinning') return false;
    get().closeOverlay();
    set({ machineId: null, phase: 'idle', outcome: null, stoppedReels: 0, notice: null, lastSpinBet: null });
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
    hapticFeedback('bet');
    useCasinoLifeStore.getState().playerBet(outcome.bet);
    set({
      phase: 'spinning',
      outcome,
      stoppedReels: 0,
      notice: null,
      jackpotBonus: 0,
      lastSpinBet: { betPerLine: outcome.betPerLine, activeLines: outcome.activeLines },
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
    const now = Date.now();
    bank().applySpinSettle(outcome, config?.name ?? outcome.machineId);
    const hallBonus = outcome.jackpotHit && state.machineId === HALL_JACKPOT_MACHINE ? useCasinoLifeStore.getState().hitHallJackpot() : 0;
    if (hallBonus > 0) {
      bank().creditChips(hallBonus, 'Jackpot progressif du hall', 'bonus');
      useSessionStore.getState().record(0, hallBonus);
    }
    // Étape 2 — Heure du Jackpot : quand le jackpot progressif tombe (jackpot de la
    // machine, jackpot commun ou jackpot du hall), un bonus de +25 % en RC est versé
    // en plus. Les rouleaux, probabilités et retours de jeu ne changent pas.
    let jackpotBonus = 0;
    if (outcome.jackpotHit && outcome.jackpotAmount > 0) jackpotBonus += jackpotHourBonus(outcome.jackpotAmount, now);
    if (hallBonus > 0) jackpotBonus += jackpotHourBonus(hallBonus, now);
    if (jackpotBonus > 0) {
      bank().creditChips(jackpotBonus, 'Bonus Heure du Jackpot (+25 %)', 'bonus');
      useSessionStore.getState().record(0, jackpotBonus);
      useProfile.getState().pushToast({ kind: 'reward', icon: '🎰', text: L(usePolish.getState().lang, `Heure du Jackpot : +${jackpotBonus} RC bonus sur le jackpot (+25 %)`, `Jackpot Hour: +${jackpotBonus} RC jackpot bonus (+25%)`) });
      // Étape 3 — succès « Jackpot à l’heure pile » : jackpot progressif remporté pendant l'Heure du Jackpot.
      recordSoireesEvent('jackpotHourWins');
    }
    useCareerStore.getState().recordSlots({ win: outcome.totalWin + hallBonus, bet: outcome.bet, jackpot: outcome.jackpotHit || hallBonus > 0 });
    // Phase 41 — chaque tour compte pour l'objectif « Week-end Machines ».
    useEvents41Store.getState().recordActivity('spin', 1);
    // Phase 34 — chaque mise alimente le jackpot personnel ; il tombe au hasard (1/300).
    usePersonalJackpot.getState().registerSpin(outcome.bet);
    set({ stoppedReels: stopped, phase: 'result', jackpotBonus });
    noteSettledRound(outcome.totalWin > 0, { jackpot: outcome.jackpotHit });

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
    set({});
    audio.click();
  },

  setActiveLines: (value) => {
    if (get().phase === 'spinning') return;
    const config = getSlotConfig(get().machineId);
    if (!config) return;
    const lines = clampLines(config, value);
    const wallet = bank();
    wallet.setBetting(clampBetToConfig(config, wallet.betPerLine), lines);
    set({});
    audio.click();
  },

  repeatLastSpin: () => {
    const state = get();
    if (!state.machineId || state.phase === 'spinning') return false;
    const last = state.lastSpinBet;
    if (!last) {
      set({ notice: 'Aucune mise précédente à répéter.' });
      return false;
    }
    const config = getSlotConfig(state.machineId);
    if (!config) return false;
    const betPerLine = clampBetToConfig(config, last.betPerLine);
    const activeLines = clampLines(config, last.activeLines);
    const cost = betPerLine * activeLines;
    const wallet = bank();
    if (cost > wallet.balance) {
      set({ notice: 'Solde insuffisant pour répéter la mise précédente.' });
      audio.error();
      return false;
    }
    // Prépare exactement la mise précédente sans débiter : « Tourner » engage une seule fois.
    wallet.setBetting(betPerLine, activeLines);
    set({ notice: null });
    audio.click();
    return true;
  },

  openOverlay: (overlay) => set({ overlay }),
  closeOverlay: () => set({ overlay: null }),
  clearNotice: () => set({ notice: null }),
}));

// Lot 36/39 — sauvegarde locale automatique des machines classic-slots et royal-five.
function currentSlotSnapshot(state: ReturnType<typeof useSlotStore.getState>): PersistedSlotSession | null {
  if (!isPersistableSlot(state.machineId)) return null;
  const wallet = bank();
  return {
    v: 1,
    kind: state.machineId,
    machineId: state.machineId,
    betPerLine: wallet.betPerLine,
    activeLines: wallet.activeLines,
    lastSpinBet: state.lastSpinBet,
    phase: state.phase,
    outcome: state.outcome,
  };
}
useSlotStore.subscribe((state, prev) => {
  // Lot 39 : quitter une machine en cours de main garde la sauvegarde (mise + dernier tour)
  // sans aucun règlement ni remboursement ; « Jouer » efface via clearPersistedSessions().
  if (state.machineId === null && prev.machineId !== null) return;
  const snap = currentSlotSnapshot(state);
  // Lot 36 : un leaveMachine() sans machine ouverte (téléportation au démarrage) ne doit
  // pas effacer la session sauvegardée qu'on s'apprête à restaurer.
  if (snap === null && state.machineId === prev.machineId) return;
  writeSlotSession(snap);
});

/** Configuration active (ou null). */
export function activeSlotConfig(): SlotMachineConfig | null {
  return getSlotConfig(useSlotStore.getState().machineId);
}
