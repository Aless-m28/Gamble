import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWallet } from '../../economy/walletStore';
import { useTableStore } from '../../games/tableStore';
import { useSlotStore } from '../../slots/slotStore';
import { useCercleTableStore } from '../../games/cercle/cercleTableStore';
import { useStudTableStore } from '../../games/stud/studTableStore';
import { getSlotConfig } from '../../data/machines';
import { rouletteBetNumbers, totalRouletteBet } from '../../games/roulette';
import { TABLE_SESSION_KEY, SLOT_SESSION_KEY, clearPersistedSessions, readTableSession, readSlotSession } from '../../games/sessionPersist';
import type { Card, Rank } from '../../games/blackjack';
import { ACHIEVEMENTS } from '../../progression/catalog';
import { useProfile } from '../../progression/profileStore';
import { CAREER_CHAPTERS } from '../../games/phase20/career';
import { useCareerStore } from '../../games/phase20/careerStore';
import { usePolish } from '../../polish/polishStore';

declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

const FIXED_NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
beforeAll(() => {
  vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOON);
});
afterAll(() => {
  vi.restoreAllMocks();
});

function c(rank: Rank, suit: Card['suit'] = '♠'): Card {
  return { rank, suit };
}
function scripted(drawOrder: Card[]): Card[] {
  return [...drawOrder].reverse();
}

// localStorage minimal pour l'environnement Node des tests.
const mem = new Map<string, string>();
const mockStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => void mem.clear(),
  key: (i: number) => Array.from(mem.keys())[i] ?? null,
  get length() {
    return mem.size;
  },
};
Object.defineProperty(globalThis, 'localStorage', { value: mockStorage, configurable: true });

function resetTableStore(): void {
  useTableStore.setState({
    tableId: null,
    kind: null,
    tableName: '',
    roomName: '',
    chip: 25,
    notice: null,
    overlay: null,
    roulettePhase: 'betting',
    rouletteBets: [],
    rouletteLastBets: [],
    rouletteResult: null,
    rouletteHistory: [],
    rouletteMode: 'straight',
    roulettePendingStake: 0,
    rouletteSpinToken: 0,
    bjBet: 50,
    bjLastBet: 0,
    bjRound: null,
    bjShoe: [],
    bjBusy: false,
    banner: null,
    roundToken: 0,
  });
}

function resetSlotStore(): void {
  useSlotStore.setState({
    machineId: null,
    phase: 'idle',
    spinToken: 0,
    outcome: null,
    stoppedReels: 0,
    overlay: null,
    notice: null,
    jackpotBonus: 0,
    lastSpinBet: null,
  });
}

beforeEach(() => {
  const allAch = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 999]));
  const p = useProfile.getState();
  useProfile.setState({
    profile: { ...p.profile, achievements: allAch },
    demoProfile: { ...p.demoProfile, achievements: allAch },
    toasts: [],
  });
  useCareerStore.setState({
    completed: CAREER_CHAPTERS.map((chapter) => chapter.id),
    activeIndex: -1,
    replayId: null,
    replayBaseline: null,
    replayDone: false,
  });
  usePolish.getState().leaveDemo();
  useCercleTableStore.getState().leave();
  useStudTableStore.getState().leave();
  resetTableStore();
  resetSlotStore();
  useWallet.getState().resetWallet();
  clearPersistedSessions();
});

describe('Lot 36 — Répéter sur Caribbean Stud, Three Card Poker et Casino War', () => {
  it('les trois tables ont le bouton lot33-repeat dans le pupitre 3D et l’overlay 2D', () => {
    const cercle = read('src/ui/cercle/CercleTableOverlay.tsx');
    const stud = read('src/ui/stud/StudTableOverlay.tsx');
    for (const src of [cercle, stud]) {
      expect(src).toContain('className="p34-btn lot33-repeat"');
      expect(src).toMatch(/data-testid=\{`repeat-\$\{game\}`\}/);
      expect(src).toMatch(/data-testid=\{`repeat-\$\{game\}-3d`\}/);
      expect(src).toMatch(/Répéter · \$\{formatChips\(lastTotal\)\} RC/);
      expect(src).toContain('disabled={repeatDisabled}');
    }
    expect(read('src/games/cercle/cercleTableStore.ts')).toMatch(/repeatLastBets: \(\) => \{[\s\S]*?set\(\{ ante: lastAnte, tieBet: lastTieBet, notice: '' \}\);/);
    expect(read('src/games/stud/studTableStore.ts')).toMatch(/repeatLastBets: \(\) => \{[\s\S]*?set\(\{ ante: lastAnte, pairPlus: lastPairPlus, notice: '' \}\);/);
  });

  it('Caribbean Stud : aucune mise précédente, puis un seul débit à la manche suivante', () => {
    useCercleTableStore.getState().enter('caribbeanstud', 'cs-1');
    const startBalance = useWallet.getState().balance;
    useCercleTableStore.getState().repeatLastBets();
    expect(useCercleTableStore.getState().ante).toBe(25);
    expect(useCercleTableStore.getState().lastAnte).toBe(0);
    expect(useCercleTableStore.getState().notice).toContain('Aucune mise précédente');
    expect(useWallet.getState().balance).toBe(startBalance);

    useCercleTableStore.getState().addBet('ante');
    const stake = useCercleTableStore.getState().ante;
    useCercleTableStore.getState().deal();
    expect(useCercleTableStore.getState().stage).toBe('decision');
    expect(useCercleTableStore.getState().lastAnte).toBe(stake);
    expect(useWallet.getState().balance).toBe(startBalance - stake);
    useCercleTableStore.getState().fold();
    becauseInResult(useCercleTableStore.getState().stage);
    useCercleTableStore.getState().nextHand();
    useCercleTableStore.getState().clearBets();
    expect(useCercleTableStore.getState().ante).toBe(0);
    const balanceBeforeRepeat = useWallet.getState().balance;

    useCercleTableStore.getState().repeatLastBets();
    expect(useCercleTableStore.getState().ante).toBe(stake);
    expect(useWallet.getState().balance).toBe(balanceBeforeRepeat);
    useCercleTableStore.getState().repeatLastBets();
    expect(useWallet.getState().balance).toBe(balanceBeforeRepeat);
    expect(useCercleTableStore.getState().deal()).toBeUndefined();
    expect(useWallet.getState().balance).toBe(balanceBeforeRepeat - stake);
  });

  it('Casino War : Ante + pari d’égalité répétés sans débit, puis débit unique', () => {
    useCercleTableStore.getState().enter('casinowar', 'cw-1');
    useCercleTableStore.getState().addBet('ante');
    useCercleTableStore.getState().addBet('tieBet');
    const ante = useCercleTableStore.getState().ante;
    const tieBet = useCercleTableStore.getState().tieBet;
    expect(tieBet).toBe(25);
    useCercleTableStore.getState().deal();
    const stage = useCercleTableStore.getState().stage;
    expect(stage === 'tie' || stage === 'result').toBe(true);
    expect(useCercleTableStore.getState().lastAnte).toBe(ante);
    expect(useCercleTableStore.getState().lastTieBet).toBe(tieBet);
    if (stage === 'tie') useCercleTableStore.getState().surrender();
    useCercleTableStore.getState().nextHand();
    useCercleTableStore.getState().clearBets();
    const balanceBefore = useWallet.getState().balance;

    useCercleTableStore.getState().repeatLastBets();
    expect(useCercleTableStore.getState().ante).toBe(ante);
    expect(useCercleTableStore.getState().tieBet).toBe(tieBet);
    expect(useWallet.getState().balance).toBe(balanceBefore);
    useCercleTableStore.getState().repeatLastBets();
    expect(useWallet.getState().balance).toBe(balanceBefore);
    useCercleTableStore.getState().deal();
    // Casino War peut régler immédiatement une manche non nulle : on vérifie le débit unique + le retour éventuel.
    const warAfter = useCercleTableStore.getState();
    const returnedNow = warAfter.settled?.returned ?? 0;
    expect(useWallet.getState().balance).toBe(balanceBefore - (ante + tieBet) + returnedNow);
  });

  it('Three Card Poker : Ante + Pair Plus répétés sans débit, puis débit unique', () => {
    useStudTableStore.getState().enter('threecard', 'tc-1');
    const startBalance = useWallet.getState().balance;
    useStudTableStore.getState().repeatLastBets();
    expect(useStudTableStore.getState().notice).toContain('Aucune mise précédente');
    expect(useWallet.getState().balance).toBe(startBalance);

    useStudTableStore.getState().addBet('ante');
    useStudTableStore.getState().addBet('pairPlus');
    const ante = useStudTableStore.getState().ante;
    const pairPlus = useStudTableStore.getState().pairPlus;
    expect(ante + pairPlus).toBe(75);
    useStudTableStore.getState().deal();
    expect(useStudTableStore.getState().lastAnte).toBe(ante);
    expect(useStudTableStore.getState().lastPairPlus).toBe(pairPlus);
    expect(useWallet.getState().balance).toBe(startBalance - (ante + pairPlus));
    useStudTableStore.getState().foldThreeCard();
    useStudTableStore.getState().nextHand();
    useStudTableStore.getState().clearBets();
    const balanceBefore = useWallet.getState().balance;

    useStudTableStore.getState().repeatLastBets();
    expect(useStudTableStore.getState().ante).toBe(ante);
    expect(useStudTableStore.getState().pairPlus).toBe(pairPlus);
    expect(useWallet.getState().balance).toBe(balanceBefore);
    useStudTableStore.getState().repeatLastBets();
    expect(useWallet.getState().balance).toBe(balanceBefore);
    useStudTableStore.getState().deal();
    expect(useWallet.getState().balance).toBe(balanceBefore - (ante + pairPlus));
  });
});

function becauseInResult(stage: string): void {
  expect(stage === 'result' || stage === 'tie').toBe(true);
}

describe('Lot 36 — reprise locale blackjack, roulette et classic-slots', () => {
  it('blackjack : main en cours restaurée (mise, cartes) sans toucher au solde, puis réglée une fois', () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(100);
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
    const balanceAfterDeal = useWallet.getState().balance;
    expect(balanceAfterDeal).toBe(9_900);
    const saved = localStorage.getItem(TABLE_SESSION_KEY);
    expect(saved).toBeTruthy();
    expect(readTableSession()).toMatchObject({ kind: 'blackjack', tableId: 'bj-1', bjBet: 100, bjLastBet: 100 });
    const savedBj = readTableSession();
    expect(savedBj && savedBj.kind === 'blackjack' ? savedBj.bjRound?.phase : null).toBe('dealer');

    // Simulation d'un rechargement : store vide puis mémo localStorage conservé.
    resetTableStore();
    localStorage.setItem(TABLE_SESSION_KEY, saved!);
    useTableStore.getState().enterTable('bj-1');
    expect(useTableStore.getState().bjRound).not.toBeNull();
    expect(useTableStore.getState().bjRound?.phase).toBe('dealer');
    expect(useTableStore.getState().bjBet).toBe(100);
    expect(useTableStore.getState().bjLastBet).toBe(100);
    expect(useWallet.getState().balance).toBe(balanceAfterDeal);

    useTableStore.getState().bjStepDealer();
    expect(useTableStore.getState().bjRound?.phase).toBe('settled');
    expect(useWallet.getState().balance).toBe(10_150);
  });

  it('blackjack : manche déjà réglée → dernière mise seulement, aucun gain repris ni débit', () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(100);
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
    useTableStore.getState().bjStepDealer();
    const settledBalance = useWallet.getState().balance;
    expect(settledBalance).toBe(10_150);
    const saved = localStorage.getItem(TABLE_SESSION_KEY);
    expect(saved).toBeTruthy();
    const savedBj = readTableSession();
    expect(savedBj && savedBj.kind === 'blackjack' ? savedBj.bjRound : 'wrong').toBeNull();
    expect(savedBj && savedBj.kind === 'blackjack' ? savedBj.bjLastBet : 0).toBe(100);

    resetTableStore();
    localStorage.setItem(TABLE_SESSION_KEY, saved!);
    useTableStore.getState().enterTable('bj-1');
    expect(useTableStore.getState().bjRound).toBeNull();
    expect(useTableStore.getState().bjBet).toBe(100);
    expect(useTableStore.getState().bjLastBet).toBe(100);
    expect(useWallet.getState().balance).toBe(settledBalance);
    useTableStore.getState().bjRepeatBet();
    expect(useTableStore.getState().bjBet).toBe(100);
    expect(useWallet.getState().balance).toBe(settledBalance);
  });

  it('blackjack : mise préparée sans distribution restaurée telle quelle', () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(75);
    const saved = localStorage.getItem(TABLE_SESSION_KEY);
    resetTableStore();
    localStorage.setItem(TABLE_SESSION_KEY, saved!);
    useTableStore.getState().enterTable('bj-1');
    expect(useTableStore.getState().bjBet).toBe(75);
    expect(useTableStore.getState().bjRound).toBeNull();
    expect(useWallet.getState().balance).toBe(10_000);
  });

  it('roulette : mises préparées restaurées sans débit, puis débit unique au lancer', () => {
    useTableStore.getState().enterTable('rl-1');
    useTableStore.getState().setChip(25);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    const saved = localStorage.getItem(TABLE_SESSION_KEY);
    expect(saved).toBeTruthy();
    expect(useWallet.getState().balance).toBe(10_000);

    resetTableStore();
    localStorage.setItem(TABLE_SESSION_KEY, saved!);
    useTableStore.getState().enterTable('rl-1');
    expect(totalRouletteBet(useTableStore.getState().rouletteBets)).toBe(25);
    expect(useTableStore.getState().roulettePhase).toBe('betting');
    expect(useWallet.getState().balance).toBe(10_000);
    expect(useTableStore.getState().spinRoulette(0)).toBe(true);
    expect(useWallet.getState().balance).toBe(9_975);
    useTableStore.getState().finishRoulette();
    expect(useWallet.getState().balance).toBe(9_975);
  });

  it('roulette : tour en cours restauré, crédité une seule fois à la fin', () => {
    useTableStore.getState().enterTable('rl-1');
    useTableStore.getState().setChip(25);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    expect(useTableStore.getState().spinRoulette(0)).toBe(true);
    const balanceDuringSpin = useWallet.getState().balance;
    expect(balanceDuringSpin).toBe(9_975);
    const saved = localStorage.getItem(TABLE_SESSION_KEY);
    resetTableStore();
    localStorage.setItem(TABLE_SESSION_KEY, saved!);
    useTableStore.getState().enterTable('rl-1');
    expect(useTableStore.getState().roulettePhase).toBe('spinning');
    expect(useTableStore.getState().rouletteResult?.result).toBe(0);
    expect(useWallet.getState().balance).toBe(balanceDuringSpin);
    useTableStore.getState().finishRoulette();
    expect(useTableStore.getState().roulettePhase).toBe('result');
    expect(useWallet.getState().balance).toBe(9_975);
    useTableStore.getState().finishRoulette();
    expect(useWallet.getState().balance).toBe(9_975);
  });

  it('roulette : manche réglée → dernière mise préparée seulement, solde inchangé', () => {
    useTableStore.getState().enterTable('rl-1');
    useTableStore.getState().setChip(25);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    expect(useTableStore.getState().spinRoulette(0)).toBe(true);
    useTableStore.getState().finishRoulette();
    const settledBalance = useWallet.getState().balance;
    const saved = localStorage.getItem(TABLE_SESSION_KEY);
    expect(saved).toBeTruthy();
    const savedRu = readTableSession();
    expect(savedRu && savedRu.kind === 'roulette' ? savedRu.roulettePhase : null).toBe('result');

    resetTableStore();
    localStorage.setItem(TABLE_SESSION_KEY, saved!);
    useTableStore.getState().enterTable('rl-1');
    expect(useTableStore.getState().roulettePhase).toBe('betting');
    expect(totalRouletteBet(useTableStore.getState().rouletteBets)).toBe(25);
    expect(totalRouletteBet(useTableStore.getState().rouletteLastBets)).toBe(25);
    expect(useTableStore.getState().rouletteResult).toBeNull();
    expect(useWallet.getState().balance).toBe(settledBalance);
    useTableStore.getState().repeatRouletteBets();
    expect(useWallet.getState().balance).toBe(settledBalance);
  });

  it('classic-slots : mise et dernier tour restaurés sans crédit/débit, répétition puis tour unique', () => {
    const config = getSlotConfig('classic-slots');
    expect(config).not.toBeNull();
    const betA = config!.betSteps[0] ?? 1;
    const cost = betA * 2;
    resetSlotStore();
    useSlotStore.getState().enterMachine('classic-slots');
    useSlotStore.getState().setBetPerLine(betA);
    useSlotStore.getState().setActiveLines(2);
    expect(useWallet.getState().balance).toBe(10_000);

    // Mise préparée (aucun tour) : restaurée sans débit.
    const savedBet = localStorage.getItem(SLOT_SESSION_KEY);
    expect(savedBet).toBeTruthy();
    resetSlotStore();
    localStorage.setItem(SLOT_SESSION_KEY, savedBet!);
    useSlotStore.getState().enterMachine('classic-slots');
    expect(useSlotStore.getState().machineId).toBe('classic-slots');
    expect(useWallet.getState().betPerLine).toBe(betA);
    expect(useWallet.getState().activeLines).toBe(2);
    expect(useSlotStore.getState().lastSpinBet).toBeNull();
    expect(useWallet.getState().balance).toBe(10_000);

    expect(useSlotStore.getState().spin()).toBe(true);
    for (let reel = 0; reel < (config!.reels ?? 3); reel += 1) useSlotStore.getState().notifyReelStopped(reel);
    const settledBalance = useWallet.getState().balance;
    const savedAfterSpin = localStorage.getItem(SLOT_SESSION_KEY);
    expect(readSlotSession()?.lastSpinBet).toEqual({ betPerLine: betA, activeLines: 2 });

    resetSlotStore();
    localStorage.setItem(SLOT_SESSION_KEY, savedAfterSpin!);
    useSlotStore.getState().enterMachine('classic-slots');
    expect(useSlotStore.getState().machineId).toBe('classic-slots');
    expect(useSlotStore.getState().lastSpinBet).toEqual({ betPerLine: betA, activeLines: 2 });
    expect(useSlotStore.getState().phase).toBe('idle');
    expect(useWallet.getState().balance).toBe(settledBalance);
    expect(useSlotStore.getState().repeatLastSpin()).toBe(true);
    expect(useWallet.getState().balance).toBe(settledBalance);
    expect(useSlotStore.getState().repeatLastSpin()).toBe(true);
    expect(useWallet.getState().balance).toBe(settledBalance);
    expect(useSlotStore.getState().spin()).toBe(true);
    expect(useWallet.getState().balance).toBe(settledBalance - cost);
  });

  it('téléportation au démarrage : leaveTable/leaveMachine sans table ouverte ne perd pas la sauvegarde', () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(100);
    useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]));
    const savedTable = localStorage.getItem(TABLE_SESSION_KEY);
    resetTableStore();
    localStorage.setItem(TABLE_SESSION_KEY, savedTable!);
    // teleportToRoom() appelle leaveTable() alors que le store est encore vide.
    useTableStore.getState().leaveTable();
    expect(readTableSession()).not.toBeNull();
    useTableStore.getState().enterTable('bj-1');
    expect(useTableStore.getState().bjLastBet).toBe(100);
    expect(useTableStore.getState().bjRound?.phase).toBe('dealer');
    expect(useWallet.getState().balance).toBe(9_900);

    const config = getSlotConfig('classic-slots');
    const betA = config!.betSteps[0] ?? 1;
    resetSlotStore();
    useSlotStore.getState().enterMachine('classic-slots');
    useSlotStore.getState().setBetPerLine(betA);
    useSlotStore.getState().setActiveLines(2);
    useSlotStore.getState().spin();
    for (let reel = 0; reel < (config!.reels ?? 3); reel += 1) useSlotStore.getState().notifyReelStopped(reel);
    const savedSlot = localStorage.getItem(SLOT_SESSION_KEY);
    resetSlotStore();
    localStorage.setItem(SLOT_SESSION_KEY, savedSlot!);
    // Au démarrage, la machine est vide : leaveMachine() ne doit pas effacer la sauvegarde.
    useSlotStore.getState().leaveMachine();
    expect(readSlotSession()).not.toBeNull();
    const balance = useWallet.getState().balance;
    useSlotStore.getState().enterMachine('classic-slots');
    expect(useSlotStore.getState().lastSpinBet).toEqual({ betPerLine: betA, activeLines: 2 });
    expect(useWallet.getState().balance).toBe(balance);
  });

  it('aucune sauvegarde pour les tables ou machines hors périmètre', () => {
    useTableStore.getState().enterTable('vip-baccarat');
    expect(localStorage.getItem(TABLE_SESSION_KEY)).toBeNull();
    resetSlotStore();
    useSlotStore.getState().enterMachine('double-bonus');
    expect(localStorage.getItem(SLOT_SESSION_KEY)).toBeNull();
    expect(useWallet.getState().balance).toBe(10_000);
  });
});
