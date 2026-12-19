import { beforeEach, describe, expect, it, vi, afterAll, beforeAll } from 'vitest';
import {
  budgetStatus,
  defaultSession,
  loadSession,
  recordRound,
  reminderDue,
  resetSessionCounters,
  sanitizeSession,
  saveSession,
  sessionLoss,
  sessionNet,
  useSessionStore,
  DEMO_RELOAD_AMOUNT,
  SESSION_STORAGE_KEY,
} from '../../economy/session';
import { usePolish } from '../../polish/polishStore';
import { useWallet } from '../../economy/walletStore';
import { rouletteStats, rouletteStatsLabel } from '../rouletteStats';
import {
  companionReaction,
  createCompanions,
  settleCompanions,
  type Companion,
} from '../tableCompanions';
import { TABLE_LIMITS, tableLimitsFor, useTableStore } from '../tableStore';
import { createRng } from '../../slots/rng';
import { rouletteBetNumbers } from '../roulette';
import { emptyCrapsBets } from '../craps';
import {
  dealerMustDraw,
  dealerStep,
  handValue,
  startBlackjackRound,
  type Card,
} from '../blackjack';
import { rtpLine, GAME_RTP } from '../rtp';

// Heure fixe à midi : les limites de table ne dépendent pas de l'heure réelle de lancement des tests.
const FIXED_NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
beforeAll(() => {
  vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOON);
});
afterAll(() => {
  vi.restoreAllMocks();
});

describe('Phase 18 — jeu responsable (session virtuelle)', () => {
  const base = { ...defaultSession(0), budget: 1000, staked: 0, returned: 0 };

  it('budget : alerte à 80 %, limite atteinte à 100 %, suivi gain/perte', () => {
    expect(budgetStatus(base)).toBe('ok');
    const s80 = recordRound(base, 500, 0);
    expect(sessionLoss(s80)).toBe(500);
    expect(sessionNet(s80)).toBe(-500);
    expect(budgetStatus(s80)).toBe('ok');
    const sApproach = recordRound(base, 800, 0);
    expect(budgetStatus(sApproach)).toBe('approaching');
    const sReached = recordRound(base, 1000, 0);
    expect(budgetStatus(sReached)).toBe('reached');
    // Un gain réduit la perte nette et donc le statut.
    const sWin = recordRound(recordRound(base, 900, 0), 0, 500);
    expect(sessionLoss(sWin)).toBe(400);
    expect(budgetStatus(sWin)).toBe('ok');
    expect(sessionNet(sWin)).toBe(-400);
    expect(budgetStatus({ ...base, budget: null })).toBe('none');
    expect(budgetStatus({ ...base, budget: 0 })).toBe('none');
  });

  it('sanitize et persistance : valeurs bornées, stockage corrompu ignoré', () => {
    const clean = sanitizeSession({ budget: -5, staked: -10, returned: 'x', reminderMinutes: 9999, startedAt: 0 });
    expect(clean.budget).toBeNull();
    expect(clean.staked).toBe(0);
    expect(clean.returned).toBe(0);
    expect(clean.reminderMinutes).toBe(240);
    const data: Record<string, string> = {};
    const storage = {
      getItem: (k: string) => data[k] ?? null,
      setItem: (k: string, v: string) => {
        data[k] = v;
      },
    };
    const s = { ...base, staked: 120, returned: 80, reminderMinutes: 30, lastReminderAt: null };
    saveSession(storage, s);
    expect(JSON.parse(data[SESSION_STORAGE_KEY]!).staked).toBe(120);
    const loaded = loadSession(storage, 0);
    expect(loaded.budget).toBe(1000);
    expect(loaded.staked).toBe(120);
    expect(loaded.returned).toBe(80);
    data[SESSION_STORAGE_KEY] = '{not-json';
    expect(loadSession(storage, 0).budget).toBeNull();
  });

  it('rappel de pause optionnel et remise à zéro des compteurs', () => {
    const s = { ...base, reminderMinutes: 15, startedAt: 1_000, lastReminderAt: null };
    expect(reminderDue(s, 1_000 + 14 * 60_000)).toBe(false);
    expect(reminderDue(s, 1_000 + 15 * 60_000)).toBe(true);
    expect(reminderDue({ ...s, reminderMinutes: null }, 99_999_999)).toBe(false);
    const reset = resetSessionCounters(recordRound(s, 100, 50), 5000);
    expect(reset.staked).toBe(0);
    expect(reset.returned).toBe(0);
    expect(reset.budget).toBe(1000);
    expect(reset.startedAt).toBe(5000);
  });

  it('rechargement démo : uniquement en mode démo, portefeuille réel intact', () => {
    useWallet.getState().resetWallet();
    const realBefore = useWallet.getState().balance;
    usePolish.setState({ demo: { ...usePolish.getState().demo, active: false } });
    useSessionStore.setState({ budget: null, staked: 0, returned: 0, reminderMinutes: null, lastReminderAt: null });
    expect(useSessionStore.getState().reloadDemo()).toBe(false);
    expect(useWallet.getState().balance).toBe(realBefore);

    usePolish.setState({ demo: { ...usePolish.getState().demo, active: true } });
    const demoBefore = usePolish.getState().demo.balance;
    expect(useSessionStore.getState().reloadDemo()).toBe(true);
    expect(usePolish.getState().demo.balance).toBe(demoBefore + DEMO_RELOAD_AMOUNT);
    expect(useWallet.getState().balance).toBe(realBefore);
    usePolish.setState({ demo: { ...usePolish.getState().demo, active: false } });
  });
});

describe('Phase 18 — statistiques de table et joueurs IA', () => {
  it('roulette : dernier numéro, chaud, froid et couleurs', () => {
    const stats = rouletteStats([7, 7, 7, 2, 0, 32, 7, 2]);
    expect(stats.spins).toBe(8);
    expect(stats.last).toBe(7);
    expect(stats.lastColor).toBe('red');
    expect(stats.hot[0]).toEqual({ number: 7, count: 4 });
    expect(stats.cold.some((c) => c.count === 0)).toBe(true);
    expect(stats.greens).toBe(1);
    expect(stats.reds + stats.blacks + stats.greens).toBe(8);
    expect(rouletteStats([]).last).toBeNull();
    expect(rouletteStatsLabel([1, 1, 2])).toContain('1×2');
  });

  it('joueurs IA : 3 joueurs, mises plausibles dans les limites, réactions et départ quand ruiné', () => {
    const rng = createRng(555);
    let companions: Companion[] = createCompanions('rl-1', rng, TABLE_LIMITS.roulette);
    expect(companions).toHaveLength(3);
    for (const c of companions) {
      expect(c.stack).toBeGreaterThanOrEqual(TABLE_LIMITS.roulette.min);
      expect(c.archetype.length).toBeGreaterThan(2);
    }
    // Plusieurs tours de roulette avec le numéro réellement sorti : 17 rouge.
    for (let round = 0; round < 400; round++) {
      companions = settleCompanions('roulette', companions, rng, TABLE_LIMITS.roulette, 17);
      for (const c of companions) {
        if (c.mood !== 'busted') {
          expect(c.bet).toBeGreaterThanOrEqual(0);
          if (c.bet > 0) {
            expect(c.bet).toBeGreaterThanOrEqual(TABLE_LIMITS.roulette.min);
            expect(c.bet).toBeLessThanOrEqual(TABLE_LIMITS.roulette.max);
          }
        }
      }
      if (companions.some((c) => c.mood === 'busted')) break;
    }
    expect(companions.some((c) => c.stack === 0 || c.mood === 'busted')).toBe(true);
    expect(companionReaction('Oui !', 'fr')).toBe('Oui !');
    expect(companionReaction('Oui !', 'en')).toBe('Yes!');
    expect(companionReaction('Soupir…', 'en')).toBe('Sigh…');
    expect(companionReaction(null, 'en')).toBe('');
  });
});

describe('Phase 18 — comportement de casino (limites, sortie, croupier pas-à-pas)', () => {
  beforeEach(() => {
    useWallet.getState().resetWallet();
    useTableStore.getState().leaveTable();
    useTableStore.setState({
      rouletteHistory: [],
      roulettePhase: 'betting',
      rouletteBets: [],
      baPhase: 'betting',
      baRound: null,
      bjRound: null,
      banner: null,
      notice: null,
      crapsBets: emptyCrapsBets(),
      crapsPoint: null,
      crapsPhase: 'betting',
      crapsRoll: null,
    });
  });

  it('limites de table publiées pour chaque table', () => {
    expect(TABLE_LIMITS.roulette).toEqual({ min: 5, max: 1000 });
    expect(TABLE_LIMITS.blackjack).toEqual({ min: 10, max: 500 });
    expect(TABLE_LIMITS.baccarat).toEqual({ min: 20, max: 1000 });
    expect(TABLE_LIMITS.poker).toEqual({ min: 10, max: 100000 });
    expect(TABLE_LIMITS.craps).toEqual({ min: 10, max: 1000 });
    expect(tableLimitsFor('roulette')).toEqual(TABLE_LIMITS.roulette);
  });

  it('roulette : zéro mise interdit pour lancer, maximum de table respecté', () => {
    useTableStore.getState().enterTable('rl-1');
    expect(useTableStore.getState().spinRoulette(7)).toBe(false);
    useWallet.setState({ balance: 5000 });
    useTableStore.getState().setChip(100);
    for (let i = 0; i < 10; i++) useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    // 10 × 100 = 1000 RC : plafond de la table ; une mise de plus est refusée.
    expect(useTableStore.getState().rouletteBets[0]?.amount).toBe(1000);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    expect(useTableStore.getState().rouletteBets[0]?.amount).toBe(1000);
    expect(useTableStore.getState().notice).toBeTruthy();
  });

  it('on peut quitter une table à tout moment (craps : mises remboursées)', () => {
    useTableStore.getState().enterTable('cr-1');
    useTableStore.setState({
      crapsBets: { ...emptyCrapsBets(), pass: 10 },
      crapsPoint: 6,
    });
    const before = useWallet.getState().balance;
    expect(useTableStore.getState().leaveTable()).toBe(true);
    expect(useTableStore.getState().kind).toBeNull();
    // Les 10 RC encore en jeu au craps sont rendus.
    expect(useWallet.getState().balance).toBe(before + 10);
  });

  it('blackjack : le croupier tire une carte à la fois (dealerStep)', () => {
    const rng = createRng(99);
    // Script : joueur reçoit 10 et 7 (reste), croupier reçoit 10 et 6 puis pioche 5.
    const order: Card[] = [
      { rank: '10', suit: '♠' },
      { rank: '6', suit: '♥' },
      { rank: '7', suit: '♦' },
      { rank: '10', suit: '♣' },
      { rank: '5', suit: '♠' },
      { rank: '9', suit: '♣' },
    ];
    const shoe = [...order].reverse();
    let round = startBlackjackRound(shoe, 10, rng);
    expect(handValue(round.dealer).total).toBe(16);
    expect(dealerMustDraw(round)).toBe(false); // phase joueur
    round = { ...round, phase: 'dealer' };
    round = dealerStep(round, rng);
    // Une seule carte tirée : 16 → 21, et la main est réglée.
    expect(round.dealer).toHaveLength(3);
    expect(handValue(round.dealer).total).toBe(21);
    expect(round.phase).toBe('settled');
    expect(dealerMustDraw(round)).toBe(false);
    expect(round.totalReturned).toBe(0);
  });
});

describe('Phase 18 — règles et RTP affichés', () => {
  it('chaque table et jeu a une ligne RTP en français et en anglais', () => {
    for (const key of Object.keys(GAME_RTP)) {
      expect(rtpLine(key, 'fr').length, key).toBeGreaterThan(10);
      expect(rtpLine(key, 'en').length, key).toBeGreaterThan(10);
      expect(rtpLine(key, 'fr')).not.toBe(rtpLine(key, 'en'));
    }
    expect(rtpLine('roulette', 'fr')).toContain('97,30');
    expect(rtpLine('blackjack', 'fr')).toContain('3:2');
  });
});
