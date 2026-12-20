import { beforeEach, describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import { usePolish } from '../../polish/polishStore';
import { useSessionStore } from '../../economy/session';
import { bankBalance } from '../../economy/bank';
import { setDemoHour } from '../phase29/grandSoir';
import {
  LOYALTY_MAX_LEVEL,
  LOYALTY_SHOP,
  LOYALTY_TIERS,
  canBuyLoyaltyItem,
  canClaimDailyPrime,
  dailyPrimeForLevel,
  formatPlayTime,
  levelFromWagered,
  levelProgressFromWagered,
  localDayKey,
  loyaltyAvailable,
  loyaltyPointsEarned,
  nextTier,
  tierForWagered,
  wageredForLevel,
} from '../phase19/loyalty';
import {
  AI_BET_INTERVAL_MS,
  CASINO_EVENTS,
  HALL_JACKPOT_MACHINE,
  HALL_JACKPOT_SEED,
  activeCasinoEvent,
  casinoEventWindow,
  eventJackpotMultiplier,
  eventRewardMultiplier,
  eventTableLimits,
  formatEventCountdown,
  hallJackpotContribution,
  simulateAiBet,
  settleHallJackpot,
} from '../phase19/casinoLife';
import {
  TOURNAMENT_DEFS,
  nextTournamentStart,
  pickBots,
  pokerTournamentBlinds,
  prizeForRank,
  rankStandings,
  tournamentDef,
} from '../phase19/tournaments';
import { useLoyaltyStore } from '../phase19/loyaltyStore';
import { setCasinoLifeRngForTests, useCasinoLifeStore } from '../phase19/casinoLifeStore';
import { useHoldemStore } from '../phase19/holdemStore';
import { useTournamentStore } from '../phase19/tournamentStore';
import { useTableStore, tableLimitsFor, TABLE_LIMITS } from '../tableStore';
import { ACHIEVEMENTS } from '../../progression/catalog';
import { useProfile } from '../../progression/profileStore';
import { CAREER_CHAPTERS } from '../phase20/career';
import { useCareerStore } from '../phase20/careerStore';
import { HOLDEM_BUY_IN } from '../phase19/holdem';
import { legalActions } from '../poker';

function atHour(hour: number, minute = 30): number {
  return new Date(2026, 5, 15, hour, minute, 0, 0).getTime();
}

function enterDemo(balance = 100_000): void {
  const demo = usePolish.getState().demo;
  usePolish.setState({ demo: { active: true, balance, rounds: demo.rounds } });
}

describe('Phase 19 — fidélité, niveaux et boutique', () => {
  it('niveaux 1 à 50 : 1 + floor(sqrt(RC joués / 100)), minimum requis cohérent', () => {
    expect(levelFromWagered(0)).toBe(1);
    expect(levelFromWagered(99)).toBe(1);
    expect(levelFromWagered(100)).toBe(2);
    expect(levelFromWagered(400)).toBe(3);
    expect(levelFromWagered(1_000)).toBe(4);
    expect(levelFromWagered(10_000)).toBe(11);
    expect(levelFromWagered(1e12)).toBe(LOYALTY_MAX_LEVEL);
    expect(wageredForLevel(1)).toBe(0);
    expect(wageredForLevel(2)).toBe(100);
    expect(wageredForLevel(4)).toBe(900);
    for (const lvl of [1, 2, 3, 5, 10, 25, 49, 50]) {
      expect(levelFromWagered(wageredForLevel(lvl))).toBe(lvl);
      expect(levelFromWagered(wageredForLevel(lvl) - 1)).toBe(Math.max(1, lvl - 1));
    }
    const prog = levelProgressFromWagered(250);
    expect(prog.level).toBe(2);
    expect(prog.into).toBe(150);
    expect(prog.need).toBe(300);
    expect(prog.ratio).toBeCloseTo(0.5, 10);
    expect(levelProgressFromWagered(wageredForLevel(LOYALTY_MAX_LEVEL)).ratio).toBe(1);
  });

  it('paliers et titres : Nouveau venu, Habitué, Habitué confirmé, High roller, VIP Royal, Légende', () => {
    expect(LOYALTY_TIERS.map((t) => t.fr)).toEqual([
      'Nouveau venu', 'Habitué', 'Habitué confirmé', 'High roller', 'VIP Royal', 'Légende du casino',
    ]);
    expect(LOYALTY_TIERS.map((t) => t.minWagered)).toEqual([0, 1_000, 5_000, 20_000, 100_000, 500_000]);
    expect(tierForWagered(0).id).toBe('nouveau');
    expect(tierForWagered(999).id).toBe('nouveau');
    expect(tierForWagered(1_000).id).toBe('habitue');
    expect(tierForWagered(5_000).id).toBe('confirme');
    expect(tierForWagered(20_000).id).toBe('high-roller');
    expect(tierForWagered(100_000).id).toBe('vip');
    expect(tierForWagered(500_000).id).toBe('legende');
    expect(tierForWagered(-50).id).toBe('nouveau');
    expect(nextTier(0)?.id).toBe('habitue');
    expect(nextTier(500_000)).toBeNull();
  });

  it('prime quotidienne croissante et une seule fois par jour local', () => {
    expect(dailyPrimeForLevel(1)).toBe(100);
    expect(dailyPrimeForLevel(2)).toBe(125);
    expect(dailyPrimeForLevel(5)).toBe(200);
    expect(dailyPrimeForLevel(6)).toBe(275);
    expect(dailyPrimeForLevel(50)).toBe(1775);
    for (let lvl = 2; lvl <= LOYALTY_MAX_LEVEL; lvl++) {
      expect(dailyPrimeForLevel(lvl)).toBeGreaterThan(dailyPrimeForLevel(lvl - 1));
    }
    const day = atHour(12);
    expect(localDayKey(day)).toBe('2026-06-15');
    expect(canClaimDailyPrime(null, day)).toBe(true);
    expect(canClaimDailyPrime('2026-06-15', day)).toBe(false);
    expect(canClaimDailyPrime('2026-06-14', day)).toBe(true);
  });

  it('jetons de fidélité : 1 par 100 RC joués, boutique cosmétiques et parties gratuites', () => {
    expect(loyaltyPointsEarned(0)).toBe(0);
    expect(loyaltyPointsEarned(99)).toBe(0);
    expect(loyaltyPointsEarned(100)).toBe(1);
    expect(loyaltyPointsEarned(12_345)).toBe(123);
    expect(loyaltyAvailable(10_000, 25)).toBe(75);
    expect(loyaltyAvailable(100, 500)).toBe(0);
    expect(LOYALTY_SHOP.filter((i) => i.category === 'cosmetic').map((i) => i.grantItemId)).toEqual(['frame-neon', 'title-hall', 'table-bordeaux']);
    expect(LOYALTY_SHOP.filter((i) => i.category === 'freeplay').map((i) => i.grantChips)).toEqual([100, 250]);
    expect(canBuyLoyaltyItem('loy-freeplay-100', 4_000, 0).ok).toBe(true);
    expect(canBuyLoyaltyItem('loy-freeplay-100', 3_900, 0).ok).toBe(false);
    expect(canBuyLoyaltyItem('loy-freeplay-100', 4_000, 0, ['loy-freeplay-100']).ok).toBe(false);
    expect(canBuyLoyaltyItem('inconnu', 4_000, 0).ok).toBe(false);
    expect(formatPlayTime(0)).toBe('0s');
    expect(formatPlayTime(75)).toBe('1m 15s');
    expect(formatPlayTime(3_725)).toBe('1h 02m');
  });
});

describe('Phase 19 — vie du casino : événements à l’heure réelle et jackpot du hall', () => {
  it('créneaux locaux : High Roller 20h–23h, jackpot 18h–20h, Nuit calme 0h–6h, sinon journée normale', () => {
    expect(activeCasinoEvent(atHour(21)).id).toBe('high-roller');
    expect(activeCasinoEvent(atHour(19)).id).toBe('jackpot-hour');
    expect(activeCasinoEvent(atHour(3)).id).toBe('calm-night');
    expect(activeCasinoEvent(atHour(12)).id).toBe('none');
    expect(activeCasinoEvent(atHour(20, 0)).id).toBe('high-roller');
    expect(activeCasinoEvent(atHour(23, 0)).id).toBe('none');
    expect(CASINO_EVENTS).toHaveLength(3);
    expect(eventRewardMultiplier(atHour(21))).toBe(2);
    expect(eventRewardMultiplier(atHour(19))).toBe(1.5);
    expect(eventRewardMultiplier(atHour(3))).toBe(2);
    expect(eventRewardMultiplier(atHour(12))).toBe(1);
    expect(eventJackpotMultiplier(atHour(19))).toBe(2);
    expect(eventJackpotMultiplier(atHour(21))).toBe(1);
  });

  it('limites de table effectives : ×5 (High Roller), ÷2 (Nuit calme), inchangées (journée)', () => {
    const base = TABLE_LIMITS.roulette;
    expect(eventTableLimits(base, atHour(21))).toEqual({ min: base.min * 5, max: base.max * 5 });
    expect(eventTableLimits(base, atHour(3))).toEqual({ min: Math.round(base.min * 0.5), max: Math.round(base.max * 0.5) });
    expect(eventTableLimits(base, atHour(12))).toEqual(base);
    expect(tableLimitsFor('roulette')).toEqual(base);
    expect(tableLimitsFor('roulette', atHour(21))).toEqual({ min: base.min * 5, max: base.max * 5 });
    expect(tableLimitsFor('blackjack', atHour(3))).toEqual({ min: Math.round(TABLE_LIMITS.blackjack.min * 0.5), max: Math.round(TABLE_LIMITS.blackjack.max * 0.5) });
  });

  it('fenêtre d’événement et compte à rebours', () => {
    const active = casinoEventWindow(atHour(21, 30));
    expect(active.event.id).toBe('high-roller');
    expect(active.active).toBe(true);
    expect(active.msLeft).toBe(90 * 60_000);
    const next = casinoEventWindow(atHour(12));
    expect(next.active).toBe(false);
    expect(next.event.id).toBe('jackpot-hour');
    expect(next.msLeft).toBe(5.5 * 3600_000);
    expect(formatEventCountdown(3_661_000)).toBe('01:01:01');
    expect(formatEventCountdown(-5)).toBe('00:00:00');
  });

  it('jackpot progressif : graine 25 000, 1 % des mises joueur et IA, ×2 à l’heure du jackpot, remise à 25 000 quand il tombe', () => {
    expect(HALL_JACKPOT_MACHINE).toBe('cosmic-jackpot');
    expect(HALL_JACKPOT_SEED).toBe(25_000);
    expect(hallJackpotContribution(1_000, atHour(12))).toBe(10);
    expect(hallJackpotContribution(1_000, atHour(19))).toBe(20);
    expect(hallJackpotContribution(10, atHour(12))).toBe(1);
    expect(hallJackpotContribution(0, atHour(12))).toBe(0);
    expect(hallJackpotContribution(-50, atHour(12))).toBe(0);
    const rng = createRng(19_100);
    for (let i = 0; i < 500; i++) {
      const sim = simulateAiBet(rng);
      expect(sim.bet).toBeGreaterThanOrEqual(5);
      expect(sim.bet).toBeLessThanOrEqual(200);
      expect(sim.contribution).toBe(Math.max(1, Math.round(sim.bet * 0.01)));
    }
    expect(settleHallJackpot(25_000, 42, false)).toEqual({ pool: 25_042, awarded: 0 });
    expect(settleHallJackpot(25_042, 0, true)).toEqual({ pool: 25_000, awarded: 25_042 });
    expect(settleHallJackpot(0, 10, false)).toEqual({ pool: 10, awarded: 0 });
    expect(settleHallJackpot(0, 10, true)).toEqual({ pool: 25_000, awarded: 10 });
  });

  it('store jackpot : les mises IA et joueur font monter la cagnotte, le jackpot versé la remet à 25 000', () => {
    const t0 = atHour(12);
    useCasinoLifeStore.getState().resetForTests(t0);
    setCasinoLifeRngForTests(createRng(19_101));
    expect(useCasinoLifeStore.getState().hallPool).toBe(HALL_JACKPOT_SEED);
    useCasinoLifeStore.getState().syncAi(t0 + AI_BET_INTERVAL_MS);
    const afterAi = useCasinoLifeStore.getState();
    expect(afterAi.aiWagers).toBeGreaterThanOrEqual(5);
    expect(afterAi.aiWagers).toBeLessThanOrEqual(200);
    expect(afterAi.hallPool).toBeGreaterThan(HALL_JACKPOT_SEED);
    const afterPlayer = useCasinoLifeStore.getState().playerBet(2_000, t0 + 5_000);
    expect(afterPlayer).toBe(afterAi.hallPool + 20);
    const awarded = useCasinoLifeStore.getState().hitHallJackpot(t0 + 6_000);
    expect(awarded).toBe(afterPlayer);
    expect(useCasinoLifeStore.getState().hallPool).toBe(HALL_JACKPOT_SEED);
    expect(useCasinoLifeStore.getState().hallHits).toBe(1);
    setCasinoLifeRngForTests(null);
  });
});

describe('Phase 19 — tournois : définitions, classement, blindes', () => {
  it('trois tournois (blackjack, poker, machines), droits, prix et départ à la prochaine tranche de 15 min', () => {
    setDemoHour(12); // hors Grand Soir : prix de base (700 / 300 / 100)
    expect(TOURNAMENT_DEFS.map((d) => d.kind)).toEqual(['blackjack', 'poker', 'slots']);
    expect(TOURNAMENT_DEFS.map((d) => d.entryFee)).toEqual([200, 500, 100]);
    expect(TOURNAMENT_DEFS.map((d) => d.prizes.length)).toEqual([3, 3, 3]);
    for (const def of TOURNAMENT_DEFS) {
      expect(prizeForRank(def, 1)).toBe(def.prizes[0]);
      expect(prizeForRank(def, 2)).toBe(def.prizes[1]);
      expect(prizeForRank(def, 3)).toBe(def.prizes[2]);
      expect(prizeForRank(def, 4)).toBe(0);
      expect(prizeForRank(def, 0)).toBe(0);
      expect(tournamentDef(def.id)).toEqual(def);
    }
    expect(tournamentDef('nope')).toBeUndefined();
    const base = new Date(2026, 5, 15, 12, 7, 30, 0).getTime();
    expect(nextTournamentStart(base)).toBe(new Date(2026, 5, 15, 12, 15, 0, 0).getTime());
    const exact = new Date(2026, 5, 15, 12, 15, 0, 0).getTime();
    expect(nextTournamentStart(exact)).toBe(new Date(2026, 5, 15, 12, 30, 0, 0).getTime());
    setDemoHour(null);
  });

  it('classement : score décroissant, joueur devant à égalité, éliminés derrière', () => {
    const rows = rankStandings([
      { id: 'a', name: 'A', isPlayer: false, score: 500 },
      { id: 'p', name: 'Vous', isPlayer: true, score: 500 },
      { id: 'e', name: 'E', isPlayer: false, score: 900, eliminated: true },
      { id: 'b', name: 'B', isPlayer: false, score: 100 },
    ]);
    expect(rows.map((r) => r.id)).toEqual(['p', 'a', 'b', 'e']);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
  });

  it('blindes de tournoi : 10/20 puis ×2 toutes les 4 mains ; 5 bots uniques', () => {
    expect(pokerTournamentBlinds(1)).toEqual({ smallBlind: 10, bigBlind: 20, level: 1 });
    expect(pokerTournamentBlinds(4)).toEqual({ smallBlind: 10, bigBlind: 20, level: 1 });
    expect(pokerTournamentBlinds(5)).toEqual({ smallBlind: 20, bigBlind: 40, level: 2 });
    expect(pokerTournamentBlinds(100).smallBlind).toBe(1280);
    const rng = createRng(19_102);
    const bots = pickBots(rng, 5);
    expect(bots).toHaveLength(5);
    expect(new Set(bots.map((b) => b.name)).size).toBe(5);
    expect(bots.every((b) => !b.isPlayer && b.score === 0)).toBe(true);
  });
});

describe('Phase 19 — stores : Hold’em, fidélité, tournois de bout en bout', () => {
  beforeEach(() => {
    // Neutralise les récompenses automatiques de succès et de carrière pour
    // vérifier les soldes exacts de Hold'em, fidélité et tournois.
    const allAch = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 999]));
    const p = useProfile.getState();
    useProfile.setState({ profile: { ...p.profile, achievements: allAch }, demoProfile: { ...p.demoProfile, achievements: allAch }, toasts: [] });
    useCareerStore.setState({
      completed: CAREER_CHAPTERS.map((c) => c.id),
      activeIndex: -1,
      replayId: null,
      replayBaseline: null,
      replayDone: false,
    });
    usePolish.setState({ demo: { active: false, balance: 10_000, rounds: 0 } });
    useSessionStore.setState({ budget: null, staked: 0, returned: 0, reminderMinutes: null, lastReminderAt: null });
    useHoldemStore.getState().resetForTests();
    useLoyaltyStore.getState().resetLoyalty();
    useTournamentStore.getState().resetForTests();
    useTableStore.setState({ rouletteBets: [] });
  });

  it('Hold’em : achat 500 RC → 2 000 jetons, sortie reversée à 1 jeton = 0,25 RC, budget de session suivi', () => {
    enterDemo(5_000);
    const before = bankBalance();
    expect(useHoldemStore.getState().start()).toBe(true);
    const s = useHoldemStore.getState();
    expect(s.active || s.finished !== null).toBe(true);
    expect(bankBalance()).toBe(before - HOLDEM_BUY_IN);
    expect(useSessionStore.getState().staked).toBe(HOLDEM_BUY_IN);
    expect(s.stacks).toHaveLength(6);
    if (s.active) {
      const chips = s.stacks[0]!;
      const cashout = useHoldemStore.getState().leave();
      expect(cashout).toBe(Math.floor(chips / 4));
      expect(bankBalance()).toBe(before - HOLDEM_BUY_IN + cashout);
    }
    useHoldemStore.getState().resetForTests();
  });

  it('fidélité : prime quotidienne créditée une fois, cosmétique et partie gratuite achetés avec les jetons', () => {
    enterDemo(5_000);
    const before = bankBalance();
    const claim = useLoyaltyStore.getState().claimDailyPrime(6, 100_000, atHour(12));
    expect(claim.ok).toBe(true);
    expect(claim.amount).toBe(275);
    expect(bankBalance()).toBe(before + 275);
    expect(useLoyaltyStore.getState().claimDailyPrime(6, 100_000, atHour(12)).ok).toBe(false);
    const buyFree = useLoyaltyStore.getState().buy('loy-freeplay-100', 100_000, atHour(12));
    expect(buyFree.ok).toBe(true);
    expect(bankBalance()).toBe(before + 275 + 100);
    expect(useLoyaltyStore.getState().spent).toBe(40);
    expect(useLoyaltyStore.getState().owned).toContain('loy-freeplay-100');
    expect(useLoyaltyStore.getState().buy('loy-freeplay-100', 100_000, atHour(12)).ok).toBe(false);
    const buyCosmetic = useLoyaltyStore.getState().buy('loy-frame-neon', 100_000, atHour(12));
    expect(buyCosmetic.ok).toBe(true);
    expect(useLoyaltyStore.getState().owned).toContain('loy-frame-neon');
    useLoyaltyStore.getState().addPlayTime(75);
    expect(useLoyaltyStore.getState().secondsPlayed).toBe(75);
    useLoyaltyStore.getState().addWagered(250);
    expect(useLoyaltyStore.getState().wagered).toBe(250);
    expect(useLoyaltyStore.getState().buy('loy-title-hall', 0, atHour(12)).ok).toBe(false);
  });

  it('roulette annoncée : le store décompose l’annonce en mises réelles du tapis', () => {
    enterDemo(5_000);
    useTableStore.setState({ kind: 'roulette', roulettePhase: 'betting', chip: 10, rouletteBets: [] });
    const base = bankBalance();
    useTableStore.getState().placeRouletteAnnounced('voisins');
    const bets = useTableStore.getState().rouletteBets;
    expect(bets).toHaveLength(7);
    expect(bets.reduce((s, b) => s + b.amount, 0)).toBe(90);
    expect(bankBalance()).toBe(base);
    useTableStore.getState().placeRouletteAnnounced('neighbors', 17);
    expect(useTableStore.getState().rouletteBets).toHaveLength(12);
    expect(useTableStore.getState().rouletteBets.reduce((s, b) => s + b.amount, 0)).toBe(140);
    useTableStore.setState({ kind: null, rouletteBets: [], roulettePhase: 'betting' });
  });

  it('tournoi machines : inscription → 10 tours contre 5 IA → résultat, récompense, historique et budget', () => {
    enterDemo(5_000);
    const before = bankBalance();
    const def = tournamentDef('slots-fortune-express')!;
    const reg = useTournamentStore.getState().register(def.id, atHour(12));
    expect(reg.ok).toBe(true);
    expect(bankBalance()).toBe(before - def.entryFee);
    expect(useSessionStore.getState().staked).toBe(def.entryFee);
    expect(useTournamentStore.getState().registeredId).toBe(def.id);
    expect(useTournamentStore.getState().begin(atHour(12))).toBe(true);
    for (let i = 0; i < def.rounds; i++) useTournamentStore.getState().slotsSpin();
    const s = useTournamentStore.getState();
    expect(s.active?.phase).toBe('finished');
    const result = s.active!.result!;
    expect(result.entrants).toBe(6);
    expect(s.history).toHaveLength(1);
    expect(s.history[0]).toMatchObject({ defId: def.id, kind: 'slots', rank: result.rank, prize: result.prize });
    expect(s.history[0]!.standings).toHaveLength(6);
    expect(result.prize).toBe(prizeForRank(def, result.rank));
    expect(bankBalance()).toBe(before - def.entryFee + result.prize);
    expect(useSessionStore.getState().returned).toBe(result.prize);
    s.clearResult();
    expect(useTournamentStore.getState().active).toBeNull();
  });

  it('tournoi blackjack : 8 manches jouées de bout en bout (tirer/rester) → fin propre et historique', () => {
    enterDemo(5_000);
    const before = bankBalance();
    const def = tournamentDef('bj-rush-21')!;
    expect(useTournamentStore.getState().register(def.id, atHour(12)).ok).toBe(true);
    expect(useTournamentStore.getState().begin(atHour(12))).toBe(true);
    let guard = 0;
    while (useTournamentStore.getState().active?.phase === 'playing' && guard < 60) {
      const t = useTournamentStore.getState().active!;
      const round = t.bj?.round;
      if (round?.phase === 'player') useTournamentStore.getState().bjStand();
      else useTournamentStore.getState().bjNextRound();
      guard += 1;
    }
    const s = useTournamentStore.getState();
    expect(s.active?.phase).toBe('finished');
    expect(guard).toBeLessThan(60);
    const result = s.active!.result!;
    expect(result.entrants).toBe(6);
    expect(result.rank).toBeGreaterThanOrEqual(1);
    expect(result.rank).toBeLessThanOrEqual(6);
    expect(s.history[0]).toMatchObject({ defId: def.id, kind: 'blackjack', rank: result.rank, prize: result.prize });
    expect(bankBalance()).toBe(before - def.entryFee + result.prize);
  });

  it('tournoi poker Hold’em : mains contre 5 IA jusqu’au classement final, jetons conservés, historique', () => {
    enterDemo(5_000);
    const before = bankBalance();
    const def = tournamentDef('poker-royal-cup')!;
    expect(useTournamentStore.getState().register(def.id, atHour(12)).ok).toBe(true);
    expect(useTournamentStore.getState().begin(atHour(12))).toBe(true);
    let guard = 0;
    while (useTournamentStore.getState().active?.phase === 'playing' && guard < 10_000) {
      const t = useTournamentStore.getState().active!;
      const hand = t.pk?.hand;
      if (!hand) break;
      if (hand.phase === 'betting') {
        if (hand.toAct !== 0) break;
        const legal = legalActions(t.pk!.hand!, 0);
        // Le joueur suit ou parle ; les tapis des IA accélèrent les éliminations.
        useTournamentStore.getState().pokerAct(legal.canRaise && hand.handNumber > 0 && guard % 5 === 0 ? { type: 'allin' } : legal.canCheck ? { type: 'check' } : { type: 'call' });
      } else {
        const chips = t.entrants.reduce((sum, e) => sum + e.score, 0);
        expect(chips).toBe(6 * def.startingChips);
        useTournamentStore.getState().pokerNextHand();
      }
      guard += 1;
    }
    const s = useTournamentStore.getState();
    expect(guard).toBeLessThan(10_000);
    expect(s.active?.phase).toBe('finished');
    const result = s.active!.result!;
    expect(result.entrants).toBe(6);
    expect(result.standings.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(result.standings[0]!.score).toBeGreaterThanOrEqual(result.standings[5]!.score);
    expect(s.history[0]).toMatchObject({ defId: def.id, kind: 'poker', rank: result.rank, prize: result.prize });
    expect(bankBalance()).toBe(before - def.entryFee + result.prize);
  }, 30_000);
});
