import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bankStake } from '../../../economy/bank';
import { useSlotStore } from '../../../slots/slotStore';
import { useWallet } from '../../../economy/walletStore';
import { usePolish } from '../../../polish/polishStore';
import { useCareerStore } from '../../phase20/careerStore';
import { useChallengesStore } from '../../challengeStore';
import { useProfile } from '../../../progression/profileStore';
import { usePersonalJackpot } from '../../personalJackpot';
import type { StorageLike } from '../../../economy/walletPersistence';
import type { CascadeGrid, CascadeSpinResult } from '../../cascade/cascadeSlot';
import type { SpinOutcome } from '../../../slots/resolveSpin';
import {
  CASCADE_RESUME_KEY,
  SLOT_RESUME_KEY,
  abandonCascade,
  abandonSlotResume,
  beginBaseSpin,
  beginFreeSpin,
  clearCascadeResume,
  commitCascade,
  completeFreeSpinAnimation,
  enterFreePhase,
  peekCascadeResume,
  peekSlotResume,
  resumeCascade,
  saveSlotResume,
  settlePendingSlotSpin,
  type CascadeSessionStats,
} from '../cascadeResume';

class MemStorage implements StorageLike {
  readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

const EMPTY_STATS: CascadeSessionStats = { spins: 0, freeSpins: 0, won: 0, staked: 0, bonus: 0 };

function grid(): CascadeGrid {
  return Array.from({ length: 5 }, () => ['rose', 'rose', 'rose'] as CascadeGrid[number]);
}

function result(totalWin: number, freeSpinsAwarded = 0): CascadeSpinResult {
  return {
    bet: 25,
    freeSpin: false,
    grid: grid(),
    steps: [],
    totalWin,
    scatters: freeSpinsAwarded > 0 ? 3 : 0,
    freeSpinsAwarded,
    cascades: 0,
    biggestWin: totalWin,
  };
}

function fakeOutcome(totalWin: number, bet = 10): SpinOutcome {
  return {
    machineId: 'classic-slots',
    stops: [0, 0, 0],
    grid: [
      ['cherry', 'cherry', 'cherry'],
      ['cherry', 'cherry', 'cherry'],
      ['cherry', 'cherry', 'cherry'],
    ] as unknown as SpinOutcome['grid'],
    bet,
    betPerLine: bet,
    activeLines: 1,
    lineWins: [],
    lineWinTotal: 0,
    jackpotHit: false,
    jackpotContribution: 0,
    jackpotAmount: 0,
    featureWin: 0,
    featureTriggered: false,
    totalWin,
    jackpotPoolBefore: 0,
    jackpotPoolAfter: 0,
  };
}

function setBalance(value: number): void {
  useWallet.setState({ balance: value });
}

let globalStore: MemStorage;

beforeEach(() => {
  usePolish.setState({ demo: { active: false, balance: 0, rounds: 0 } });
  globalStore = new MemStorage();
  (globalThis as { localStorage?: StorageLike }).localStorage = globalStore;
  // Isole les assertions de solde des récompenses de carrière/succès/jackpot personnel.
  useCareerStore.setState({ recordCascade: () => {}, recordSlots: () => {} });
  useChallengesStore.setState({ record: () => {} });
  useProfile.setState({ refreshAchievements: () => {}, pushToast: () => {}, recordGame: () => {} });
  usePersonalJackpot.setState({ registerSpin: () => ({ hit: false, amount: 0, contribution: 0 }) });
  setBalance(1000);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 42 — reprise Cascades (tours gratuits)', () => {
  it('débit de la mise puis snapshot du tour de base avant tout crédit', () => {
    const storage = new MemStorage();
    expect(bankStake(25)).toBe(true);
    expect(useWallet.getState().balance).toBe(975);
    const snap = beginBaseSpin(25, result(40), EMPTY_STATS, storage);
    expect(snap.phase).toBe('base');
    expect(snap.pendingWin).toBe(40);
    expect(snap.sessionStats).toMatchObject({ spins: 1, staked: 25 });
    const offer = peekCascadeResume(storage);
    expect(offer).not.toBeNull();
    expect(offer?.phase).toBe('base');
    expect(offer?.pendingWin).toBe(40);
    expect(resumeCascade()).toBe(false); // storage local vide, l'offre est dans le stockage injecté
    expect(useWallet.getState().balance).toBe(975); // aucun gain crédité tant que le tour n'est pas réglé
    expect(storage.getItem(CASCADE_RESUME_KEY)).toContain('"version":1');
  });

  it('abandon d’un tour de base : crédite exactement une fois le gain déjà résolu', () => {
    const storage = new MemStorage();
    expect(bankStake(25)).toBe(true);
    beginBaseSpin(25, result(40), EMPTY_STATS, storage);
    expect(abandonCascade(storage)).toEqual({ credited: 40 });
    expect(useWallet.getState().balance).toBe(1015);
    expect(peekCascadeResume(storage)).toBeNull();
    // Double abandon : rien de plus.
    expect(abandonCascade(storage)).toEqual({ credited: 0 });
    expect(useWallet.getState().balance).toBe(1015);
  });

  it('tours gratuits : pendingWin accumulé, refresh au milieu, reprise crédite une seule fois', () => {
    const storage = new MemStorage();
    expect(bankStake(25)).toBe(true);
    let snap = beginBaseSpin(25, result(10, 3), EMPTY_STATS, storage);
    snap = enterFreePhase(snap, storage);
    expect(snap.freeLeft).toBe(3);
    expect(snap.freeTotal).toBe(3);
    expect(snap.bonusTriggered).toBe(true);

    // Premier tour gratuit : résolu, compté, animé.
    snap = beginFreeSpin(snap, result(20), storage);
    expect(snap.freeLeft).toBe(2);
    expect(snap.pendingWin).toBe(30);
    expect(snap.currentFreeResult?.totalWin).toBe(20);
    snap = completeFreeSpinAnimation(snap, storage);
    expect(snap.currentFreeResult).toBeNull();

    // Refresh simulé : le snapshot reste, l'argent n'est pas encore crédité.
    const offer = peekCascadeResume(storage);
    expect(offer).not.toBeNull();
    expect(offer?.phase).toBe('free');
    expect(offer?.freeLeft).toBe(2);
    expect(offer?.pendingWin).toBe(30);
    expect(useWallet.getState().balance).toBe(975);
    expect(resumeCascade()).toBe(false);

    // Reprise : on rejoue les tours restants depuis le snapshot rechargé.
    let resumed = offer!.snapshot;
    resumed = beginFreeSpin(resumed, result(5, 2), storage); // re-déclenchement +2
    expect(resumed.freeLeft).toBe(3); // 2 restants - 1 joué + 2 offerts
    expect(resumed.freeTotal).toBe(5);
    expect(resumed.pendingWin).toBe(35);
    resumed = completeFreeSpinAnimation(resumed, storage);
    for (let i = 0; i < 3; i++) {
      resumed = beginFreeSpin(resumed, result(i === 0 ? 7 : 0), storage);
      resumed = completeFreeSpinAnimation(resumed, storage);
    }
    expect(resumed.freeLeft).toBe(0);
    expect(resumed.pendingWin).toBe(42);
    expect(resumed.freeCount).toBe(5);
    expect(useWallet.getState().balance).toBe(975);

    const settled = commitCascade(storage);
    expect(settled?.credited).toBe(42);
    expect(useWallet.getState().balance).toBe(1017);
    expect(peekCascadeResume(storage)).toBeNull();
    // Second commit : plus rien à créditer.
    expect(commitCascade(storage)).toBeNull();
    expect(useWallet.getState().balance).toBe(1017);
  });

  it('abandon en cours de tours gratuits : crédite pendingWin sans jouer les tours restants', () => {
    const storage = new MemStorage();
    expect(bankStake(25)).toBe(true);
    let snap = beginBaseSpin(25, result(10, 3), EMPTY_STATS, storage);
    snap = enterFreePhase(snap, storage);
    snap = beginFreeSpin(snap, result(20), storage);
    snap = completeFreeSpinAnimation(snap, storage);
    // Un tour gratuit est en cours d'animation (déjà compté dans pendingWin).
    snap = beginFreeSpin(snap, result(15), storage);
    expect(snap.freeLeft).toBe(1);
    expect(snap.pendingWin).toBe(45);

    expect(abandonCascade(storage)).toEqual({ credited: 45 });
    expect(useWallet.getState().balance).toBe(1020);
    expect(peekCascadeResume(storage)).toBeNull();
    expect(abandonCascade(storage)).toEqual({ credited: 0 });
    expect(useWallet.getState().balance).toBe(1020);
  });

  it('resume/clear idempotents et snapshot corrompu ignoré', () => {
    const storage = new MemStorage();
    expect(resumeCascade()).toBe(false);
    expect(commitCascade(storage)).toBeNull();
    setBalance(1000);
    beginBaseSpin(25, result(30), EMPTY_STATS, storage);
    expect(peekCascadeResume(storage)).not.toBeNull();
    clearCascadeResume(storage);
    expect(peekCascadeResume(storage)).toBeNull();
    expect(commitCascade(storage)).toBeNull();
    // Snapshot corrompu : aucune exception, aucune offre, aucun crédit.
    storage.setItem(CASCADE_RESUME_KEY, '{"version":1,"phase":"free","bet":25,"baseResult":{"grid":[]}}');
    expect(peekCascadeResume(storage)).toBeNull();
    expect(abandonCascade(storage)).toEqual({ credited: 0 });
    storage.setItem(CASCADE_RESUME_KEY, 'not-json');
    expect(peekCascadeResume(storage)).toBeNull();
    expect(useWallet.getState().balance).toBe(1000);
  });
});

describe('Phase 42 — reprise machine à sous standard (tour en attente)', () => {
  it('peek après débit, settle crédite exactement une fois, second appel null', () => {
    const storage = new MemStorage();
    setBalance(500);
    saveSlotResume(fakeOutcome(50), 'Classic Slots', storage);
    const offer = peekSlotResume(storage);
    expect(offer).toMatchObject({ kind: 'slot', machineId: 'classic-slots', machineName: 'Classic Slots', win: 50, bet: 10 });
    expect(storage.getItem(SLOT_RESUME_KEY)).not.toBeNull();

    const res = settlePendingSlotSpin(storage);
    expect(res?.win).toBe(50);
    expect(res?.machineName).toBe('Classic Slots');
    expect(useWallet.getState().balance).toBe(550);
    expect(peekSlotResume(storage)).toBeNull();
    // Idempotence : un second appel ne crédite pas une deuxième fois.
    expect(settlePendingSlotSpin(storage)).toBeNull();
    expect(abandonSlotResume(storage)).toEqual({ win: 0 });
    expect(useWallet.getState().balance).toBe(550);
  });

  it('abandonSlotResume crédite le gain dû (la mise est déjà débitée) une seule fois', () => {
    const storage = new MemStorage();
    setBalance(490); // simule la mise de 10 déjà débitée d'un solde de 500
    saveSlotResume(fakeOutcome(50), 'Classic Slots', storage);
    expect(abandonSlotResume(storage)).toEqual({ win: 50 });
    expect(useWallet.getState().balance).toBe(540);
    expect(abandonSlotResume(storage)).toEqual({ win: 0 });
    expect(useWallet.getState().balance).toBe(540);
  });

  it('slotStore écrit le snapshot au débit puis l’efface au règlement', () => {
    // Accès localStorage direct : le store utilise le stockage navigateur par défaut.
    setBalance(500);
    useSlotStore.setState({ machineId: null, phase: 'idle', outcome: null, stoppedReels: 0, notice: null });
    const machineId = 'classic-slots';
    expect(useSlotStore.getState().enterMachine(machineId)).toBe(true);
    useSlotStore.getState().setBetPerLine(1);
    useSlotStore.getState().setActiveLines(1);
    expect(useSlotStore.getState().spin()).toBe(true);
    const pending = peekSlotResume();
    expect(pending).not.toBeNull();
    expect(pending?.machineId).toBe(machineId);
    const bet = pending?.bet ?? 0;
    const win = pending?.win ?? 0;
    expect(useWallet.getState().balance).toBe(500 - bet);
    for (let r = 0; r < 3; r++) useSlotStore.getState().notifyReelStopped(r);
    expect(peekSlotResume()).toBeNull();
    expect(useWallet.getState().balance).toBe(500 - bet + win);
    useSlotStore.getState().leaveMachine();
  });
});
