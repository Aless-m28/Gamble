import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import { createPokerDeck, evaluateBest } from '../poker';
import {
  ANNOUNCED_DEFS,
  announcedComponents,
  announcedMaxReturn,
  announcedNumbers,
  evaluateAnnounced,
  realTableRows,
} from '../phase19/announcedBets';
import { drawRouletteNumber } from '../roulette';
import { HOLDEM_SEATS, HOLDEM_SEATS_DEFS, HOLDEM_STACK, estimateEquity, holdemBlinds, potOddsPercent } from '../phase19/holdem';
import {
  MULTI_VIDEO_BET_PER_HAND,
  MULTI_VIDEO_HAND_CHOICES,
  dealMultiVideoPoker,
  playMultiVideoHands,
  simulateMultiVideoPokerRtp,
} from '../phase19/multiVideoPoker';
import { applyAction, legalActions, startHand, type PokerHand } from '../poker';
import { decideBotAction } from '../pokerBots';

const N = 100_000;

function close(actual: number, expected: number, tol: number): void {
  expect(Math.abs(actual - expected), `attendu ${expected} ± ${tol}, obtenu ${actual}`).toBeLessThanOrEqual(tol);
}

describe('Phase 19 — Hold’em : 100 000 mains de 7 cartes et conservation des jetons', () => {
  it('fréquences des catégories conformes aux probabilités exactes du Hold’em 7 cartes', () => {
    const rng = createRng(19_001);
    const counts = new Array<number>(10).fill(0);
    for (let i = 0; i < N; i++) {
      const deck = createPokerDeck(rng);
      const value = evaluateBest(deck.slice(0, 7));
      counts[value.category] = (counts[value.category] ?? 0) + 1;
    }
    // Probabilités exactes des mains de 7 cartes (catégorie 8 + 9 = quinte flush, royale incluse).
    const expected = [
      0.174119, // carte haute
      0.438225, // paire
      0.234955, // deux paires
      0.048299, // brelan
      0.046194, // suite
      0.030255, // couleur
      0.025961, // full
      0.001681, // carré
      0.0003108, // quinte flush (royale incluse)
    ];
    for (let c = 0; c < 8; c++) {
      const p = expected[c]!;
      const tol = Math.max(0.0015, 5 * Math.sqrt((p * (1 - p)) / N));
      close((counts[c] ?? 0) / N, p, tol);
    }
    const sf = ((counts[8] ?? 0) + (counts[9] ?? 0)) / N;
    close(sf, expected[8]!, 0.0003);
  }, 20_000);

  it('1 000 mains complètes jouées : aucun jeton créé ni perdu (6 × 2 000 = 12 000)', () => {
    const rng = createRng(19_002);
    const stacks = Array.from({ length: HOLDEM_SEATS }, () => HOLDEM_STACK);
    const out = Array.from({ length: HOLDEM_SEATS }, () => false);
    const total = HOLDEM_SEATS * HOLDEM_STACK;
    for (let h = 1; h <= 1_000; h++) {
      const blinds = holdemBlinds(h);
      expect(blinds.smallBlind).toBe(10 * 2 ** (blinds.level - 1));
      expect(blinds.bigBlind).toBe(blinds.smallBlind * 2);
      const seats = HOLDEM_SEATS_DEFS.map((s, i) => ({ ...s, stack: stacks[i]!, out: out[i]! }));
      let hand: PokerHand = startHand(seats, { handNumber: h, button: h % HOLDEM_SEATS, smallBlind: blinds.smallBlind, bigBlind: blinds.bigBlind }, rng);
      let guard = 0;
      while (hand.phase === 'betting' && guard < 500) {
        const idx = hand.toAct;
        if (idx < 0 || hand.players[idx]?.out) break;
        const action = idx === 0
          ? (legalActions(hand, 0).canCheck ? ({ type: 'check' } as const) : legalActions(hand, 0).canCall ? ({ type: 'call' } as const) : ({ type: 'fold' } as const))
          : decideBotAction(hand, idx, rng);
        const next = applyAction(hand, idx, action);
        if (next === hand) break;
        hand = next;
        guard += 1;
      }
      expect(hand.phase).toBe('complete');
      const sumStacks = hand.players.reduce((s, p) => s + p.stack, 0);
      expect(sumStacks).toBe(total);
      for (let i = 0; i < HOLDEM_SEATS; i++) {
        stacks[i] = hand.players[i]!.stack;
        out[i] = hand.players[i]!.out || hand.players[i]!.stack <= 0;
      }
      if (out.filter((o) => !o).length <= 1) break;
    }
  });

  it('cotes du pot et équité : valeurs bornées, blindes montantes toutes les 5 mains, plafond 320/640', () => {
    const rng = createRng(19_003);
    expect(holdemBlinds(1)).toMatchObject({ smallBlind: 10, bigBlind: 20, level: 1 });
    expect(holdemBlinds(5)).toMatchObject({ smallBlind: 10, bigBlind: 20, level: 1 });
    expect(holdemBlinds(6)).toMatchObject({ smallBlind: 20, bigBlind: 40, level: 2 });
    expect(holdemBlinds(26)).toMatchObject({ smallBlind: 320, bigBlind: 640, level: 6 });
    expect(holdemBlinds(60)).toMatchObject({ smallBlind: 320, bigBlind: 640, level: 6 });
    const seats = HOLDEM_SEATS_DEFS.map((s) => ({ ...s, stack: HOLDEM_STACK, out: false }));
    const hand = startHand(seats, { handNumber: 1, button: 0, smallBlind: 10, bigBlind: 20 }, rng);
    expect(potOddsPercent(hand, 0)).toBeGreaterThanOrEqual(0);
    expect(potOddsPercent(hand, 0)).toBeLessThanOrEqual(100);
    const eq = estimateEquity(hand, 0, rng, 400);
    expect(eq).toBeGreaterThanOrEqual(0);
    expect(eq).toBeLessThanOrEqual(1);
  });
});

describe('Phase 19 — roulette à mises annoncées : 100 000 tours par annonce', () => {
  it('couvertures exactes 17 / 12 / 8 / 5 numéros et composants réels conformes', () => {
    expect(ANNOUNCED_DEFS.map((d) => d.kind)).toEqual(['voisins', 'tiers', 'orphelins', 'neighbors']);
    expect(announcedNumbers('voisins')).toHaveLength(17);
    expect(announcedNumbers('tiers')).toHaveLength(12);
    expect(announcedNumbers('orphelins')).toHaveLength(8);
    expect(announcedNumbers('neighbors', 17)).toHaveLength(5);
    expect(announcedNumbers('neighbors', 0)).toEqual([0, 3, 15, 26, 32]);
    expect(announcedNumbers('neighbors', 17)).toEqual([2, 6, 17, 25, 34]);
    expect(announcedComponents('voisins').reduce((s, c) => s + c.units, 0)).toBe(9);
    expect(announcedComponents('tiers').reduce((s, c) => s + c.units, 0)).toBe(6);
    expect(announcedComponents('orphelins').reduce((s, c) => s + c.units, 0)).toBe(5);
    expect(announcedComponents('neighbors', 17).reduce((s, c) => s + c.units, 0)).toBe(5);
    expect(announcedComponents('neighbors', 17).every((c) => c.type === 'straight')).toBe(true);
  });

  it('paiements exacts : voisins 25 → 180 pour 90 misés, tiers 5 → 180, orphelins 17 → 360, voisins pleine piste 17 → 360', () => {
    expect(evaluateAnnounced('voisins', 25, 10)).toMatchObject({ totalStaked: 90, totalReturned: 180, net: 90, won: true });
    expect(evaluateAnnounced('tiers', 5, 10)).toMatchObject({ totalStaked: 60, totalReturned: 180, net: 120 });
    expect(evaluateAnnounced('orphelins', 17, 10)).toMatchObject({ totalStaked: 50, totalReturned: 360, net: 310 });
    expect(evaluateAnnounced('neighbors', 17, 10, 17)).toMatchObject({ totalStaked: 50, totalReturned: 360, net: 310 });
    expect(evaluateAnnounced('voisins', 1, 10).won).toBe(false);
    expect(announcedMaxReturn('voisins', 10)).toBeGreaterThan(0);
    expect(announcedMaxReturn('neighbors', 10, 17)).toBe(360);
  });

  it('disposition réelle du tapis : 3-2-1 en haut, 36-35-34 en bas, 0 hors grille', () => {
    const rows = realTableRows();
    expect(rows).toHaveLength(12);
    expect(rows[0]).toEqual([3, 2, 1]);
    expect(rows[1]).toEqual([6, 5, 4]);
    expect(rows[11]).toEqual([36, 35, 34]);
    const flat = rows.flat().sort((a, b) => a - b);
    expect(flat).toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
  });

  it('100 000 tirages par annonce : RTP simulé ≈ 36/37 = 97,30 %', () => {
    const rng = createRng(19_004);
    for (const def of ANNOUNCED_DEFS) {
      const chosen = def.kind === 'neighbors' ? 17 : 0;
      let staked = 0;
      let returned = 0;
      let hits = 0;
      const covered = new Set(announcedNumbers(def.kind, chosen));
      for (let i = 0; i < N; i++) {
        const n = drawRouletteNumber(rng);
        const e = evaluateAnnounced(def.kind, n, 10, chosen);
        staked += e.totalStaked;
        returned += e.totalReturned;
        if (covered.has(n)) hits += 1;
      }
      // RTP exact par énumération des 37 cases : chaque composant réel a un RTP de 36/37.
      let exact = 0;
      let exactStaked = 0;
      for (let n = 0; n <= 36; n++) {
        const e = evaluateAnnounced(def.kind, n, 10, chosen);
        exact += e.totalReturned;
        exactStaked += e.totalStaked / 37;
      }
      expect(exact / (exactStaked * 37)).toBeCloseTo(36 / 37, 12);
      close(returned / staked, 36 / 37, 0.02);
      close(hits / N, def.numbersCount / 37, 0.006);
    }
  });
});

describe('Phase 19 — poker vidéo multi-mains Jacks or Better 9/6 : 100 000 mains', () => {
  it('RTP simulé ≈ 96,8 % avec la stratégie de base, tables 9/6 documentées', () => {
    expect(MULTI_VIDEO_HAND_CHOICES).toEqual([3, 5, 10]);
    const rng = createRng(19_005);
    const deals = 20_000;
    const res = simulateMultiVideoPokerRtp(rng, deals, 5, MULTI_VIDEO_BET_PER_HAND);
    expect(res.hands).toBe(N);
    expect(res.totalBet).toBe(N * MULTI_VIDEO_BET_PER_HAND);
    close(res.rtp, 0.9677, 0.02);
  });

  it('distribution multi-mains : 5 jeux indépendants de 47 cartes sans les 5 cartes de base, gains par main', () => {
    const rng = createRng(19_006);
    const deal = dealMultiVideoPoker(rng, 5);
    expect(deal.base).toHaveLength(5);
    expect(deal.decks).toHaveLength(5);
    const used = new Set(deal.base.map((c) => `${c.rank}-${c.suit}`));
    for (const deck of deal.decks) {
      expect(deck).toHaveLength(47);
      expect(deck.some((c) => used.has(`${c.rank}-${c.suit}`))).toBe(false);
    }
    const held = [true, true, true, true, true];
    const res = playMultiVideoHands(deal.base, held, deal.decks, 10);
    expect(res.totalBet).toBe(50);
    expect(res.hands).toHaveLength(5);
    for (const h of res.hands) {
      expect(h.cards).toEqual(deal.base);
      expect(h.win).toBe(10 * h.multiplier);
    }
    expect(res.totalWin).toBe(res.hands.reduce((s, h) => s + h.win, 0));
    expect(res.rtp).toBeCloseTo(res.totalWin / 50, 10);
  });
});
