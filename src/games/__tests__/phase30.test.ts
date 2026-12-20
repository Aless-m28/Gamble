import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import { ROUE_SOIR_RTP, ROUE_SOIR_SECTORS, ROUE_SOIR_STAKE, spinRoueSoir } from '../phase29/roueSoir';
import { setDemoHour, isGrandSoir } from '../phase29/grandSoir';
import { getTable, tablePromptLabel } from '../../data/tables';
import { tablesInRoom } from '../../data/tables';
import { HOLDEM_EXHIBITION_CAP, HOLDEM_EXHIBITION_SEATS, HOLDEM_RAISE_CAP, HOLDEM_STACK } from '../phase19/holdem';
import { applyAction, legalActions, startHand, type PokerHand } from '../poker';
import { decideBotAction } from '../pokerBots';
import { ACHIEVEMENTS, DAILY_MISSIONS } from '../../progression/catalog';
import { classicSlots } from '../../data/machines/classicSlots';
import { resolveSpin } from '../../slots/resolveSpin';
import { TOURNAMENT_DEFS, prizeForRank } from '../phase19/tournaments';

function playBots(seats: ReturnType<typeof makeSeats>, cap: number, seed: number): number {
  const rng = createRng(seed);
  let hand: PokerHand = startHand(seats, { handNumber: 1, button: 0, smallBlind: 10, bigBlind: 20, maxBetCap: cap }, rng);
  let guard = 0;
  while (hand.phase === 'betting' && guard < 500) {
    const idx = hand.toAct;
    const legal = legalActions(hand, idx);
    const action = idx === 0 ? { type: 'call' as const } : decideBotAction(hand, idx, rng);
    const next = applyAction(hand, idx, action.type === 'call' && !legal.canCall ? { type: 'check' } : action);
    if (next === hand) break;
    hand = next;
    guard += 1;
  }
  return hand.players.reduce((sum, p) => sum + p.totalBet, 0);
}

function makeSeats(exhibition: boolean) {
  return (exhibition ? HOLDEM_EXHIBITION_SEATS : [...HOLDEM_EXHIBITION_SEATS.slice(0, 1), ...HOLDEM_EXHIBITION_SEATS.slice(1).map((s, i) => ({ ...s, name: ['Comtesse Vera', 'Marco « Lux »', 'Dorian Bluff', 'Prof. Ada', 'Bruno Tonnerre'][i]! }))]).map((s) => ({ ...s, stack: HOLDEM_STACK, out: false }));
}

describe('Phase 30 — tables 3D dédiées', () => {
  it('Pai Gow au Lagon et Chemin de fer au VIP sont des tables 3D jouables dédiées', () => {
    const pg = getTable('lagoon-paigow');
    const cf = getTable('vip-chemin-fer');
    expect(pg?.room).toBe('lagoon');
    expect(pg?.p29Game).toBe('paigow');
    expect(cf?.room).toBe('vip');
    expect(cf?.p29Game).toBe('chemin');
    expect(tablesInRoom('lagoon').some((t) => t.id === 'lagoon-paigow')).toBe(true);
    expect(tablesInRoom('vip').some((t) => t.id === 'vip-chemin-fer')).toBe(true);
    expect(tablePromptLabel(pg!)).toContain('Jouer au Pai Gow');
    expect(tablePromptLabel(cf!)).toContain('Jouer au Chemin de fer');
  });
});

describe('Phase 30 — soir d’exhibition Hold’em', () => {
  it('plafond de relance 1 000 jetons le soir contre 400 hors soir, 5 IA fortes', () => {
    setDemoHour(21);
    expect(isGrandSoir()).toBe(true);
    const seats = HOLDEM_EXHIBITION_SEATS;
    expect(seats).toHaveLength(6);
    expect(new Set(seats.slice(1).map((s) => s.name)).size).toBe(5);
    expect(seats.slice(1).every((s) => ['agressif', 'bluffeur', 'prudent', 'mathematique'].includes(s.style))).toBe(true);
    const rng = createRng(3001);
    const soir = startHand(seats.map((s) => ({ ...s, stack: 2000, out: false })), { handNumber: 1, button: 0, smallBlind: 10, bigBlind: 20, maxBetCap: HOLDEM_EXHIBITION_CAP }, rng);
    const normal = startHand(makeSeats(false).map((s) => ({ ...s, stack: 2000, out: false })), { handNumber: 1, button: 0, smallBlind: 10, bigBlind: 20, maxBetCap: HOLDEM_RAISE_CAP }, rng);
    let idx = soir.toAct;
    while (idx === 0) idx = (idx + 1) % 6;
    expect(legalActions(soir, idx).maxRaiseTo).toBeLessThanOrEqual(1000);
    expect(legalActions(soir, idx).maxRaiseTo).toBeGreaterThanOrEqual(Math.min(1000, 2000));
    const rawMax = normal.players[idx]!.stack + normal.players[idx]!.bet;
    expect(legalActions(normal, idx).maxRaiseTo).toBeLessThanOrEqual(Math.min(rawMax, HOLDEM_RAISE_CAP));
    setDemoHour(12);
    expect(isGrandSoir()).toBe(false);
    setDemoHour(null);
  });
  it('les IA du soir relancent plus large que les IA normales (200 mains, mêmes graines)', () => {
    const soirSeats = makeSeats(true);
    const normalSeats = makeSeats(false);
    let potSoir = 0;
    let potNormal = 0;
    for (let seed = 1; seed <= 200; seed++) {
      potSoir += playBots(soirSeats, HOLDEM_EXHIBITION_CAP, seed);
      potNormal += playBots(normalSeats, HOLDEM_RAISE_CAP, seed);
    }
    expect(potSoir).toBeGreaterThan(potNormal * 1.05);
  });
});

describe('Phase 30 — jackpot ×2 et lots du tournoi ×2 pendant le Grand Soir', () => {
  it('contribution jackpot doublée et lots du tournoi doublés à 21 h, normaux à 12 h', () => {
    const req = { config: classicSlots, balance: 10_000, jackpotPool: 5000, betPerLine: 10, activeLines: 5 };
    setDemoHour(12);
    const jour = resolveSpin({ ...req, rng: createRng(1) });
    const def = TOURNAMENT_DEFS[0]!;
    const lotsJour = def.prizes.map((_, i) => prizeForRank(def, i + 1));
    setDemoHour(21);
    const soir = resolveSpin({ ...req, rng: createRng(1) });
    expect(jour.ok && soir.ok).toBe(true);
    if (jour.ok && soir.ok) {
      expect(jour.outcome.jackpotContribution).toBeGreaterThan(0);
      expect(soir.outcome.jackpotContribution).toBe(jour.outcome.jackpotContribution * 2);
    }
    expect(TOURNAMENT_DEFS[0]!.prizes.map((_, i) => prizeForRank(TOURNAMENT_DEFS[0]!, i + 1))).toEqual(lotsJour.map((v) => v * 2));
    expect(prizeForRank(TOURNAMENT_DEFS[0]!, 1)).toBeGreaterThan(prizeForRank(def, 1) / 2);
    setDemoHour(null);
  });
});

describe('Phase 30 — Roue du Grand Soir, succès et quête', () => {
  it('12 secteurs équiprobables, RTP théorique 91,67 %, mesuré sur 100 000 tours', () => {
    expect(ROUE_SOIR_SECTORS).toHaveLength(12);
    expect(ROUE_SOIR_STAKE).toBe(20);
    expect(ROUE_SOIR_RTP).toBeCloseTo(11 / 12, 6);
    const rng = createRng(3002);
    let returned = 0;
    for (let i = 0; i < 100_000; i++) {
      const s = spinRoueSoir(rng);
      expect(s.returned).toBe(Math.round(20 * s.multiplier));
      expect(s.net).toBe(s.returned - 20);
      returned += s.returned;
    }
    expect(returned / (100_000 * 20)).toBeCloseTo(11 / 12, 2);
  });
  it('6 succès Phase 30 et 1 quête du jour liée au Grand Soir', () => {
    const a = ACHIEVEMENTS.filter((x) => x.id.startsWith('ach-p30-'));
    expect(a).toHaveLength(6);
    expect(a.map((x) => x.id)).toContain('ach-p30-table3d');
    expect(a.map((x) => x.id)).toContain('ach-p30-soir-win');
    const q = DAILY_MISSIONS.find((m) => m.id === 'd-grand-soir-1');
    expect(q?.metric).toBe('grandSoirPlays');
    expect(q?.target).toBe(1);
  });
});
