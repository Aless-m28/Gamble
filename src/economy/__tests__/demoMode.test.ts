import { beforeEach, describe, expect, it, vi, afterAll, beforeAll } from 'vitest';
import { useWallet } from '../walletStore';
import { usePolish } from '../../polish/polishStore';
import { useDemoLedger } from '../demoLedger';
import { DEMO_START_BALANCE } from '../../polish/polish';
import { useSlotStore } from '../../slots/slotStore';
import { useTableStore } from '../../games/tableStore';
import { useArcadeStore } from '../../games/arcadeStore';
import { rouletteBetNumbers } from '../../games/roulette';
import { emptyCrapsBets } from '../../games/craps';
import { POKER_BOT_STACK } from '../../games/tableStore';
import { SLOT_MACHINE_LIST } from '../../data/machines';
import { useProfile } from '../../progression/profileStore';

// Heure fixe à midi : les limites de table ne dépendent pas de l'heure réelle de lancement des tests.
const FIXED_NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
beforeAll(() => {
  vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOON);
});
afterAll(() => {
  vi.restoreAllMocks();
});

/**
 * Phase 16 — mode démo réellement débité : chaque jeu débite le solde démo
 * et ne touche jamais le vrai portefeuille (solde, historiques, progression).
 */

const REAL_START = 50_000;

function resetTable() {
  useTableStore.getState().leaveTable();
  useTableStore.setState({
    rouletteHistory: [],
    roulettePhase: 'betting',
    baPhase: 'betting',
    baRound: null,
    bjRound: null,
    banner: null,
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
    crapsPoint: null,
    crapsPhase: 'betting',
    crapsRoll: null,
    crapsHistory: [],
  });
}

function enterDemo(): void {
  useWallet.getState().resetWallet();
  useWallet.setState({ balance: REAL_START });
  usePolish.setState({ demo: { active: true, balance: DEMO_START_BALANCE, rounds: 0 } });
  useDemoLedger.getState().reset();
  useSlotStore.getState().leaveMachine();
  resetTable();
  useArcadeStore.getState().close();
}

interface RealSnapshot {
  balance: number;
  ledger: unknown[];
  history: unknown[];
  tableHistory: unknown[];
  totalWon: number;
  totalLost: number;
  jackpots: Record<string, number>;
}

function realSnapshot(): RealSnapshot {
  const w = useWallet.getState();
  return {
    balance: w.balance,
    ledger: w.ledger,
    history: w.history,
    tableHistory: w.tableHistory,
    totalWon: w.totalWon,
    totalLost: w.totalLost,
    jackpots: w.jackpots,
  };
}

function expectRealUntouched(before: RealSnapshot): void {
  const after = useWallet.getState();
  expect(after.balance).toBe(before.balance);
  expect(after.balance).toBe(REAL_START);
  expect(after.ledger).toEqual(before.ledger);
  expect(after.history).toEqual(before.history);
  expect(after.tableHistory).toEqual(before.tableHistory);
  expect(after.totalWon).toBe(before.totalWon);
  expect(after.totalLost).toBe(before.totalLost);
  expect(after.jackpots).toEqual(before.jackpots);
}

function demoBalance(): number {
  return usePolish.getState().demo.balance;
}
function demoRounds(): number {
  return usePolish.getState().demo.rounds;
}

beforeEach(() => {
  enterDemo();
});

describe('mode démo — machines à sous', () => {
  it('chaque machine classique et exclusive débite le solde démo, pas le réel', () => {
    for (const machine of SLOT_MACHINE_LIST) {
      enterDemo();
      const real = realSnapshot();
      const before = demoBalance();
      const slots = useSlotStore.getState();
      expect(slots.enterMachine(machine.id)).toBe(true);
      useSlotStore.getState().setBetPerLine(machine.betSteps[0] ?? 1);
      useSlotStore.getState().setActiveLines(1);
      expect(demoBalance()).toBe(before);
      expect(useSlotStore.getState().spin()).toBe(true);
      expect(demoBalance()).toBeLessThan(before);
      expect(demoRounds()).toBe(1);
      // Termine le tour : gain éventuel crédité sur le solde démo uniquement.
      for (let r = 0; r < 3; r += 1) useSlotStore.getState().notifyReelStopped(r);
      expectRealUntouched(real);
    }
    // Historique séparé, marqué demo.
    const demoHistory = useDemoLedger.getState().history;
    expect(demoHistory.length).toBeGreaterThan(0);
    expect(demoHistory.every((e) => e.demo === true)).toBe(true);
    expect(useWallet.getState().history).toHaveLength(0);
  });
});

describe('mode démo — jeux de table', () => {
  it('roulette', () => {
    const real = realSnapshot();
    const before = demoBalance();
    expect(useTableStore.getState().enterTable('rl-1')).toBe(true);
    expect(useTableStore.getState().spinRoulette(19)).toBe(false);
    useTableStore.getState().setChip(10);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    expect(useTableStore.getState().spinRoulette(19)).toBe(true);
    expect(demoBalance()).toBe(before - 10);
    expect(demoRounds()).toBe(1);
    expectRealUntouched(real);
  });

  it('blackjack', () => {
    const real = realSnapshot();
    const before = demoBalance();
    expect(useTableStore.getState().enterTable('bj-1')).toBe(true);
    useTableStore.getState().setBjBet(10);
    expect(useTableStore.getState().dealBlackjack()).toBe(true);
    expect(demoBalance()).toBe(before - 10);
    expect(demoRounds()).toBe(1);
    expectRealUntouched(real);
  });

  it('baccara', () => {
    const real = realSnapshot();
    const before = demoBalance();
    expect(useTableStore.getState().enterTable('vip-baccarat')).toBe(true);
    useTableStore.getState().setChip(10);
    useTableStore.getState().placeBaccaratBet('player');
    expect(useTableStore.getState().dealBaccarat()).toBe(true);
    expect(demoBalance()).toBeLessThan(before);
    expect(demoRounds()).toBe(1);
    expectRealUntouched(real);
  });

  it('poker', () => {
    const real = realSnapshot();
    const before = demoBalance();
    expect(useTableStore.getState().enterTable('pk-1')).toBe(true);
    useTableStore.getState().setPokerMode('sng');
    expect(useTableStore.getState().startPokerHand()).toBe(true);
    expect(demoBalance()).toBeLessThan(before);
    expect(demoBalance()).toBe(before - 500);
    expect(demoRounds()).toBe(1);
    expectRealUntouched(real);
  });

  it('craps', () => {
    const real = realSnapshot();
    const before = demoBalance();
    expect(useTableStore.getState().enterTable('cr-1')).toBe(true);
    useTableStore.getState().setChip(10);
    useTableStore.getState().placeCrapsBet('pass');
    expect(demoBalance()).toBe(before - 10);
    expect(demoRounds()).toBe(1);
    expectRealUntouched(real);
  });
});

describe('mode démo — arcade, roue et loterie', () => {
  it('roue de la fortune', () => {
    const real = realSnapshot();
    const before = demoBalance();
    useArcadeStore.getState().open('wheel', 'wheel-1', 'Roue de la fortune', 'Hall');
    useArcadeStore.getState().setChip(10);
    useArcadeStore.getState().placeWheelBet('red');
    expect(useArcadeStore.getState().spinWheel()).toBe(true);
    expect(demoBalance()).toBe(before - 10);
    expect(demoRounds()).toBe(1);
    expectRealUntouched(real);
  });

  it('high card', () => {
    const real = realSnapshot();
    const before = demoBalance();
    useArcadeStore.getState().open('highcard', 'pk-highcard', 'High Card', 'Poker');
    useArcadeStore.getState().setChip(10);
    expect(useArcadeStore.getState().drawHighCard()).toBe(true);
    expect(demoBalance()).toBe(before - 10);
    expectRealUntouched(real);
  });

  it('sic bo', () => {
    const real = realSnapshot();
    const before = demoBalance();
    useArcadeStore.getState().open('sicbo', 'cr-sicbo', 'Sic Bo', 'Craps');
    useArcadeStore.getState().setChip(10);
    useArcadeStore.getState().placeSicboBet({ type: 'big' });
    expect(useArcadeStore.getState().rollSicbo()).toBe(true);
    expect(demoBalance()).toBe(before - 10);
    expect(demoRounds()).toBe(1);
    expectRealUntouched(real);
  });

  it('keno', () => {
    const real = realSnapshot();
    const before = demoBalance();
    useArcadeStore.getState().open('keno', 'bar-keno', 'Keno', 'Bar');
    useArcadeStore.getState().setChip(10);
    useArcadeStore.getState().toggleKenoPick(7);
    expect(useArcadeStore.getState().playKeno()).toBe(true);
    expect(demoBalance()).toBe(before - 10);
    expectRealUntouched(real);
  });

  it('loterie', () => {
    const real = realSnapshot();
    const before = demoBalance();
    useArcadeStore.getState().open('lottery', 'bar-lottery', 'Loterie', 'Bar');
    useArcadeStore.getState().setChip(10);
    expect(useArcadeStore.getState().buyLotteryTicket(true)).toBe(true);
    expect(demoBalance()).toBeLessThan(before);
    expectRealUntouched(real);
  });
});

describe('mode démo — isolation du vrai portefeuille et progression', () => {
  it('un gain démo revient au solde démo et la progression réelle ne bouge pas', () => {
    const real = realSnapshot();
    const profileBefore = JSON.stringify(useProfile.getState().profile);
    const before = demoBalance();
    // Gain démo direct + victoire forcée à la roulette (mise rouge, sortie rouge 19).
    usePolish.getState().demoCredit(250);
    expect(demoBalance()).toBe(before + 250);
    expectRealUntouched(real);
    expect(useTableStore.getState().enterTable('rl-1')).toBe(true);
    useTableStore.getState().setChip(10);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    const beforeSpin = demoBalance();
    expect(useTableStore.getState().spinRoulette(19)).toBe(true);
    useTableStore.getState().finishRoulette();
    expect(demoBalance()).toBeGreaterThan(beforeSpin);
    expect(useWallet.getState().balance).toBe(REAL_START);
    expect(JSON.stringify(useProfile.getState().profile)).toBe(profileBefore);
  });

  it('la réinitialisation du solde démo remet 5 000 RC et vide l’historique démo', () => {
    usePolish.getState().demoDebit(100);
    expect(demoBalance()).toBe(DEMO_START_BALANCE - 100);
    usePolish.getState().demoReset();
    expect(demoBalance()).toBe(DEMO_START_BALANCE);
    expect(useDemoLedger.getState().history).toHaveLength(0);
    expect(useDemoLedger.getState().tableHistory).toHaveLength(0);
  });

  it('hors démo, le vrai portefeuille est débité normalement', () => {
    usePolish.getState().leaveDemo();
    useWallet.getState().resetWallet();
    useWallet.setState({ balance: 1000 });
    expect(useTableStore.getState().enterTable('rl-1')).toBe(true);
    useTableStore.getState().setChip(10);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    expect(useTableStore.getState().spinRoulette(19)).toBe(true);
    expect(useWallet.getState().balance).toBe(990);
    expect(usePolish.getState().demo.balance).toBe(DEMO_START_BALANCE);
  });
});
