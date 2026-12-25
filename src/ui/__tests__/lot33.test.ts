import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACHIEVEMENTS } from '../../progression/catalog';
import { useProfile } from '../../progression/profileStore';
import { CAREER_CHAPTERS } from '../../games/phase20/career';
import { useCareerStore } from '../../games/phase20/careerStore';
import { useWallet } from '../../economy/walletStore';
import { usePolish } from '../../polish/polishStore';
import { useGameStore } from '../../game/store';
import { useTableStore } from '../../games/tableStore';
import { useSlotStore } from '../../slots/slotStore';
import { getSlotConfig } from '../../data/machines';
import { rouletteBetNumbers, totalRouletteBet } from '../../games/roulette';
import { crapsAtRisk, emptyCrapsBets } from '../../games/craps';
import { POKER_BOT_STACK } from '../../games/tableStore';
import type { Card, Rank } from '../../games/blackjack';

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
  useTableStore.getState().leaveTable();
  useTableStore.setState({
    rouletteHistory: [],
    roulettePhase: 'betting',
    rouletteBets: [],
    rouletteLastBets: [],
    baPhase: 'betting',
    baRound: null,
    baBetting: { player: 0, banker: 0, tie: 0 },
    baLastBets: { player: 0, banker: 0, tie: 0 },
    bjBet: 50,
    bjLastBet: 0,
    bjRound: null,
    banner: null,
    notice: null,
    pokerHand: null,
    pokerMode: 'cash',
    pokerBuyInPaid: false,
    pokerSngDone: false,
    pokerSngResult: null,
    pokerHandNumber: 0,
    pokerButton: 0,
    pokerStacks: [POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK],
    pokerOut: [false, false, false, false, false],
    crapsBets: emptyCrapsBets(),
    crapsLastBets: emptyCrapsBets(),
    crapsPoint: null,
    crapsPhase: 'betting',
    crapsRoll: null,
    crapsHistory: [],
  });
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
  useGameStore.setState({ screen: 'menu', panel: null, paused: false });
  useWallet.getState().resetWallet();
});

describe('Lot 33 bis — bouton pause tactile en jeu', () => {
  it('un seul bouton global, visible sur les tables (Stud/Cercle compris) et les machines', () => {
    const app = read('src/ui/App.tsx');
    const css = read('src/styles/lot33.css');
    const main = read('src/main.tsx');
    expect(main.indexOf('./styles/lot33.css')).toBeGreaterThan(main.indexOf('./styles/lot32.css'));
    expect((app.match(/data-testid="pause-fab"/g) ?? []).length).toBe(1);
    expect(app).toMatch(/inMachine\s*\|\|\s*inTable\s*\|\|\s*studOpen\s*\|\|\s*cercleOpen/);
    expect(app).toMatch(/screen === 'playing'[\s\S]*panel === null/);
    expect(app).toContain('useGameStore.getState().setPaused(true)');
    expect(app).toMatch(/aria-label=\{L\(lang, 'Ouvrir le menu pause'/);
    expect(css).toMatch(/\.pause-fab\s*\{[^}]*min-width:\s*48px/s);
    expect(css).toMatch(/\.pause-fab\s*\{[^}]*min-height:\s*48px/s);
    expect(css).toMatch(/\.pause-fab\s*\{[^}]*var\(--safe-right\)/s);
    expect(css).toMatch(/landscape\) and \(max-height:\s*520px\)/);
    expect(css).toMatch(/\.modal\[aria-labelledby='pause-title'\]\s*\{[^}]*z-index:\s*1000/s);
    for (const rel of [
      'src/ui/table/RouletteGame.tsx',
      'src/ui/table/BlackjackGame.tsx',
      'src/ui/table/BaccaratGame.tsx',
      'src/ui/table/CrapsGame.tsx',
      'src/ui/slot/SlotControls.tsx',
    ]) {
      expect(read(rel)).not.toContain('pause-fab');
    }
  });

  it('ouvre et ferme la pause sans perdre la main de blackjack en cours', () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(50);
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
    const before = useTableStore.getState();
    const roundRef = before.bjRound;
    const balanceBefore = useWallet.getState().balance;
    expect(roundRef).not.toBeNull();
    expect(balanceBefore).toBe(9_950);

    useGameStore.getState().setPaused(true);
    expect(useGameStore.getState().panel).toBe('pause');
    expect(useGameStore.getState().paused).toBe(true);
    expect(useTableStore.getState().bjRound).toBe(roundRef);
    expect(useTableStore.getState().tableId).toBe('bj-1');
    expect(useTableStore.getState().bjBet).toBe(50);
    expect(useTableStore.getState().bjLastBet).toBe(50);
    expect(useWallet.getState().balance).toBe(balanceBefore);

    useGameStore.getState().closePanel();
    expect(useGameStore.getState().panel).toBeNull();
    expect(useGameStore.getState().paused).toBe(false);
    expect(useTableStore.getState().bjRound).toBe(roundRef);
    expect(useTableStore.getState().chip).toBe(before.chip);
    expect(useWallet.getState().balance).toBe(balanceBefore);
  });

  it('ouvre et ferme la pause sans perdre la mise ni la rotation d’une machine', () => {
    const config = getSlotConfig('classic-slots');
    expect(config).not.toBeNull();
    useSlotStore.getState().enterMachine('classic-slots');
    useSlotStore.getState().setBetPerLine(config!.betSteps[0] ?? 1);
    useSlotStore.getState().setActiveLines(1);
    expect(useSlotStore.getState().spin()).toBe(true);
    const before = useSlotStore.getState();
    const outcomeRef = before.outcome;
    const balanceBefore = useWallet.getState().balance;

    useGameStore.getState().setPaused(true);
    expect(useGameStore.getState().panel).toBe('pause');
    expect(useSlotStore.getState().machineId).toBe('classic-slots');
    expect(useSlotStore.getState().phase).toBe('spinning');
    expect(useSlotStore.getState().outcome).toBe(outcomeRef);
    expect(useSlotStore.getState().spinToken).toBe(before.spinToken);
    expect(useWallet.getState().balance).toBe(balanceBefore);

    useGameStore.getState().closePanel();
    expect(useGameStore.getState().panel).toBeNull();
    expect(useSlotStore.getState().outcome).toBe(outcomeRef);
    expect(useWallet.getState().balance).toBe(balanceBefore);
  });
});

describe('Lot 33 bis — répéter la dernière mise', () => {
  it('les boutons sont libellés avec le montant, désactivés sans mise précédente et à 44 px', () => {
    const css = read('src/styles/lot33.css');
    expect(css).toMatch(/\.lot33-repeat\s*\{[^}]*min-height:\s*44px/s);
    expect(css).toMatch(/\.lot33-repeat\s*\{[^}]*min-width:\s*44px/s);
    expect(css).toMatch(/\.slot-repeat-btn\s*\{[^}]*min-height:\s*44px/s);
    const checks: Array<[string, string, string, string]> = [
      ['src/ui/table/RouletteGame.tsx', 'repeat-roulette', 'lastBets.length === 0', 'lastTotal'],
      ['src/ui/table/BlackjackGame.tsx', 'repeat-blackjack', 'lastBet <= 0', 'lastBet'],
      ['src/ui/table/BaccaratGame.tsx', 'repeat-baccarat', 'lastTotal === 0', 'lastTotal'],
      ['src/ui/table/CrapsGame.tsx', 'repeat-craps', 'lastTotal <= 0', 'lastTotal'],
      ['src/ui/slot/SlotControls.tsx', 'repeat-slot', '!lastSpinBet', 'lastCost'],
    ];
    for (const [file, testId, disabledCondition, amountVar] of checks) {
      const src = read(file);
      expect(src).toContain(`data-testid="${testId}"`);
      expect(src).toContain(disabledCondition);
      expect(src).toContain('Aucune mise précédente à répéter');
      expect(src).toMatch(new RegExp(`Répéter · \\$\\{formatChips\\(${amountVar}\\)\\} RC`));
      expect(src).toMatch(/disabled=\{repeatDisabled\}/);
      expect(src).toMatch(/title=\{repeatTitle\}/);
    }
  });

  it('roulette : désactivé sans mise précédente, remplace et ne débite qu’au lancer', () => {
    useTableStore.getState().enterTable('rl-1');
    expect(useTableStore.getState().rouletteLastBets).toHaveLength(0);
    useTableStore.getState().repeatRouletteBets();
    expect(useTableStore.getState().rouletteBets).toHaveLength(0);
    expect(useTableStore.getState().notice).toContain('Aucune mise précédente');
    expect(useWallet.getState().balance).toBe(10_000);

    useTableStore.getState().setChip(25);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    expect(useTableStore.getState().spinRoulette(0)).toBe(true);
    useTableStore.getState().finishRoulette();
    expect(useWallet.getState().balance).toBe(9_975);
    expect(totalRouletteBet(useTableStore.getState().rouletteLastBets)).toBe(25);

    // Une autre mise en préparation est remplacée par la mise précédente exacte.
    useTableStore.getState().setChip(10);
    useTableStore.getState().placeRouletteBet('straight', [7]);
    useTableStore.getState().repeatRouletteBets();
    expect(totalRouletteBet(useTableStore.getState().rouletteBets)).toBe(25);
    expect(useWallet.getState().balance).toBe(9_975);

    // Deux clics sur Répéter ne retirent jamais deux fois la mise.
    useTableStore.getState().repeatRouletteBets();
    expect(useWallet.getState().balance).toBe(9_975);
    expect(useTableStore.getState().spinRoulette(19)).toBe(true);
    expect(useWallet.getState().balance).toBe(9_950);
    useTableStore.getState().finishRoulette();
    expect(useWallet.getState().balance).toBe(10_000);
  });

  it('roulette : une mise précédente hors limites est refusée proprement', () => {
    useTableStore.getState().enterTable('rl-1');
    useTableStore.setState({
      rouletteLastBets: [{ key: 'red', type: 'red', numbers: rouletteBetNumbers('red'), amount: 2_000, label: 'Rouge' }],
    });
    useTableStore.getState().repeatRouletteBets();
    expect(useTableStore.getState().rouletteBets).toHaveLength(0);
    expect(useTableStore.getState().notice).toContain('hors limites');
    expect(useWallet.getState().balance).toBe(10_000);
  });

  it('blackjack : désactivé avant la première main, répète exactement sans double débit', () => {
    useTableStore.getState().enterTable('bj-1');
    expect(useTableStore.getState().bjLastBet).toBe(0);
    useTableStore.getState().bjRepeatBet();
    expect(useTableStore.getState().bjBet).toBe(50);
    expect(useTableStore.getState().notice).toContain('Aucune mise précédente');
    expect(useWallet.getState().balance).toBe(10_000);

    useTableStore.getState().setBjBet(100);
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
    expect(useWallet.getState().balance).toBe(9_900);
    expect(useTableStore.getState().bjLastBet).toBe(100);
    // Pendant une main active, répéter ne change rien.
    useTableStore.getState().bjRepeatBet();
    expect(useTableStore.getState().bjBet).toBe(100);
    expect(useTableStore.getState().bjRound?.phase).toBe('dealer');

    useTableStore.getState().bjStepDealer();
    expect(useTableStore.getState().bjRound?.phase).toBe('settled');
    expect(useWallet.getState().balance).toBe(10_150);

    useTableStore.getState().setBjBet(50);
    useTableStore.getState().bjRepeatBet();
    expect(useTableStore.getState().bjBet).toBe(100);
    expect(useWallet.getState().balance).toBe(10_150);
    useTableStore.getState().bjRepeatBet();
    expect(useWallet.getState().balance).toBe(10_150);

    useTableStore.getState().bjClearRound();
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
    expect(useWallet.getState().balance).toBe(10_050);
  });

  it('baccarat : désactivé sans mise précédente, remplace et ne débite qu’à la distribution', () => {
    useTableStore.getState().enterTable('vip-baccarat');
    useTableStore.getState().repeatBaccaratBets();
    expect(useTableStore.getState().baBetting).toEqual({ player: 0, banker: 0, tie: 0 });
    expect(useTableStore.getState().notice).toContain('Aucune mise précédente');
    expect(useWallet.getState().balance).toBe(10_000);

    useTableStore.getState().setChip(20);
    useTableStore.getState().placeBaccaratBet('banker');
    expect(
      useTableStore.getState().dealBaccarat(scripted([c('2'), c('3'), c('6'), c('2'), c('10'), c('9')])),
    ).toBe(true);
    expect(useWallet.getState().balance).toBe(9_980);
    useTableStore.getState().finishBaccarat();
    expect(useWallet.getState().balance).toBe(10_019);

    useTableStore.getState().setChip(40);
    useTableStore.getState().placeBaccaratBet('player');
    useTableStore.getState().repeatBaccaratBets();
    expect(useTableStore.getState().baBetting).toEqual({ player: 0, banker: 20, tie: 0 });
    expect(useWallet.getState().balance).toBe(10_019);
    useTableStore.getState().repeatBaccaratBets();
    expect(useWallet.getState().balance).toBe(10_019);

    expect(
      useTableStore.getState().dealBaccarat(scripted([c('2'), c('3'), c('6'), c('2'), c('10'), c('9')])),
    ).toBe(true);
    expect(useWallet.getState().balance).toBe(9_999);
  });

  it('craps : désactivé sans mise précédente, rejoue la mise une seule fois sans double débit', () => {
    useTableStore.getState().enterTable('cr-1');
    useTableStore.getState().repeatCrapsBets();
    expect(crapsAtRisk(useTableStore.getState().crapsBets)).toBe(0);
    expect(useTableStore.getState().notice).toContain('Aucune mise précédente');
    expect(useWallet.getState().balance).toBe(10_000);

    useTableStore.getState().setChip(20);
    useTableStore.getState().placeCrapsBet('pass');
    expect(useWallet.getState().balance).toBe(9_980);
    expect(useTableStore.getState().rollCraps([3, 4])).toBe(true);
    useTableStore.getState().finishCrapsRoll();
    expect(useWallet.getState().balance).toBe(10_020);
    expect(useTableStore.getState().crapsLastBets.pass).toBe(20);

    useTableStore.getState().repeatCrapsBets();
    expect(useTableStore.getState().crapsBets.pass).toBe(20);
    expect(useWallet.getState().balance).toBe(10_000);
    // Second clic : la mise est déjà exactement en place, aucun débit supplémentaire.
    useTableStore.getState().repeatCrapsBets();
    expect(useWallet.getState().balance).toBe(10_000);

    // Effacer rembourse une fois, puis répéter engage une seule fois.
    useTableStore.getState().clearCrapsBets();
    expect(useWallet.getState().balance).toBe(10_020);
    useTableStore.getState().repeatCrapsBets();
    expect(useTableStore.getState().crapsBets.pass).toBe(20);
    expect(useWallet.getState().balance).toBe(10_000);
  });

  it('craps : une mise survivante identique n’est pas débitée deux fois', () => {
    useTableStore.getState().enterTable('cr-1');
    useTableStore.getState().setChip(20);
    useTableStore.getState().placeCrapsBet('pass');
    expect(useTableStore.getState().rollCraps([2, 4])).toBe(true); // point 6, Pass conservée
    useTableStore.getState().finishCrapsRoll();
    expect(useTableStore.getState().crapsPoint).toBe(6);
    expect(useTableStore.getState().crapsBets.pass).toBe(20);
    expect(useWallet.getState().balance).toBe(9_980);
    useTableStore.getState().repeatCrapsBets();
    expect(useWallet.getState().balance).toBe(9_980);
    useTableStore.getState().repeatCrapsBets();
    expect(useWallet.getState().balance).toBe(9_980);
  });

  it('machine à sous : désactivé sans tour précédent, répète la mise exacte sans débiter', () => {
    const config = getSlotConfig('classic-slots');
    expect(config).not.toBeNull();
    const betA = config!.betSteps[0] ?? 1;
    const betB = config!.betSteps[Math.max(0, config!.betSteps.length - 1)] ?? betA;
    useSlotStore.getState().enterMachine('classic-slots');
    expect(useSlotStore.getState().lastSpinBet).toBeNull();
    expect(useSlotStore.getState().repeatLastSpin()).toBe(false);
    expect(useSlotStore.getState().notice).toContain('Aucune mise précédente');
    expect(useWallet.getState().balance).toBe(10_000);

    useSlotStore.getState().setBetPerLine(betA);
    useSlotStore.getState().setActiveLines(2);
    const cost = betA * 2;
    expect(useSlotStore.getState().spin()).toBe(true);
    expect(useWallet.getState().balance).toBe(10_000 - cost);
    expect(useSlotStore.getState().lastSpinBet).toEqual({ betPerLine: betA, activeLines: 2 });
    for (let reel = 0; reel < (config!.reels ?? 3); reel += 1) useSlotStore.getState().notifyReelStopped(reel);
    const settledBalance = useWallet.getState().balance;

    // L'utilisateur change de mise : Répéter remet exactement la précédente.
    useSlotStore.getState().setBetPerLine(betB);
    useSlotStore.getState().setActiveLines(1);
    expect(useSlotStore.getState().repeatLastSpin()).toBe(true);
    expect(useWallet.getState().betPerLine).toBe(betA);
    expect(useWallet.getState().activeLines).toBe(2);
    expect(useWallet.getState().balance).toBe(settledBalance);
    // Deux clics sur Répéter ne débitent rien.
    expect(useSlotStore.getState().repeatLastSpin()).toBe(true);
    expect(useWallet.getState().balance).toBe(settledBalance);

    expect(useSlotStore.getState().spin()).toBe(true);
    expect(useWallet.getState().balance).toBe(settledBalance - cost);
  });

  it('aucun impact sur le solde d’entraînement du mode entre amis', () => {
    const tableSrc = read('src/games/tableStore.ts');
    const slotSrc = read('src/slots/slotStore.ts');
    expect(tableSrc).not.toMatch(/from ['"][^'"]*\/net\//);
    expect(slotSrc).not.toMatch(/from ['"][^'"]*\/net\//);
    for (const file of [
      'src/ui/table/RouletteGame.tsx',
      'src/ui/table/BlackjackGame.tsx',
      'src/ui/table/BaccaratGame.tsx',
      'src/ui/table/CrapsGame.tsx',
      'src/ui/slot/SlotControls.tsx',
    ]) {
      expect(read(file)).not.toMatch(/from ['"][^'"]*\/net\//);
    }
    // Les mises répétées passent uniquement par la banque solo (démo ou réelle).
    expect(tableSrc).toMatch(/repeatRouletteBets[\s\S]*?const wallet = bank\(\)/);
    expect(slotSrc).toMatch(/repeatLastSpin[\s\S]*?wallet\.setBetting\(betPerLine, activeLines\)/);
    expect(slotSrc).not.toContain('applyServerBalance');
  });
});
