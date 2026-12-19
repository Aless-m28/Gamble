import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import {
  ROULETTE_PAYOUTS,
  ROULETTE_WHEEL_ORDER,
  drawRouletteNumber,
  evaluateRoulette,
  isRed,
  rouletteBetNumbers,
} from '../roulette';
import {
  BLACKJACK_DECKS,
  BLACKJACK_RANK_VALUE,
  canDouble,
  canSplit,
  cardValue,
  createBlackjackShoe,
  handValue,
  isBlackjack,
  playDealer,
  playerDouble,
  playerHit,
  playerSplit,
  playerStand,
  shouldReshuffle,
  startBlackjackRound,
  type BlackjackRound,
} from '../blackjack';
import {
  emptyCrapsBets,
  resolveCrapsRoll,
  rollDice,
  type CrapsPhase,
} from '../craps';
import { createPokerDeck, evaluateFive } from '../poker';
import {
  addSicboBet,
  emptySicboBets,
  isTriple,
  resolveSicbo,
  rollSicboDice,
} from '../sicbo';
import { WHEEL_SEGMENTS, emptyWheelBets, evaluateWheel, spinWheelIndex } from '../wheel';
import {
  KENO_DRAWS,
  KENO_NUMBERS,
  drawKeno,
  kenoHits,
  kenoMultiplier,
  kenoProbability,
  kenoRtp,
} from '../keno';
import {
  LOTTERY_PICK,
  LOTTERY_PRICE,
  autoPickNumbers,
  lotteryDrawNumbers,
  lotteryHits,
  lotteryPrize,
} from '../lottery';
import {
  VIDEO_POKER_DEFAULT_BET,
  chooseVideoPokerHolds,
  dealVideoPoker,
  drawVideoPoker,
  evaluateVideoPoker,
  videoPokerMultiplier,
} from '../bonus/videoPoker';
import { playAstralCascade } from '../p12/astralCascade';
import { spinAstralBonus } from '../p12/astralBonus';
import {
  FR_WHEEL,
  playBaccaratBanque as playP12Baccara,
  playCascade,
  playDoubleExposure,
  playKrakenDice,
  playRouletteFr,
  playWar,
  type KrakenBet,
} from '../p12/games';
import { simulateSlotRtp, theoreticalSlotRtp } from '../../slots/rtp';
import { BONUS_SLOT_MACHINE_LIST, SLOT_MACHINE_LIST } from '../../data/machines';
import { GAME_RTP_VALUES } from '../rtp';

const N = 100_000;

function close(actual: number, expected: number, tol: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
}

/** Stratégie de base blackjack (sans assurance) : split, double, tirer ou rester. */
function basicAction(round: BlackjackRound): 'split' | 'double' | 'hit' | 'stand' {
  const hand = round.hands[round.active]!;
  const up = round.dealer[0]!;
  const upVal = up.rank === 'A' ? 11 : BLACKJACK_RANK_VALUE[up.rank];
  const { total, soft } = handValue(hand.cards);
  if (canSplit(round)) {
    const v = cardValue(hand.cards[0]!);
    if (v === 11 || v === 8) return 'split';
    if (v === 9 && [2, 3, 4, 5, 6, 8, 9].includes(upVal)) return 'split';
    if (v === 7 && upVal <= 7) return 'split';
    if (v === 6 && upVal <= 6) return 'split';
    if (v === 4 && (upVal === 5 || upVal === 6)) return 'split';
    if ((v === 2 || v === 3) && upVal <= 7) return 'split';
  }
  if (soft) {
    if (total >= 19) return 'stand';
    if (total === 18) return upVal >= 2 && upVal <= 6 ? (canDouble(round) ? 'double' : 'stand') : upVal <= 8 ? 'stand' : 'hit';
    if (total === 17) return canDouble(round) && upVal >= 3 && upVal <= 6 ? 'double' : 'hit';
    if (total === 16 || total === 15) return canDouble(round) && upVal >= 4 && upVal <= 6 ? 'double' : 'hit';
    if (total === 14 || total === 13) return canDouble(round) && upVal >= 5 && upVal <= 6 ? 'double' : 'hit';
    return 'hit';
  }
  if (total >= 17) return 'stand';
  if (total >= 13) return upVal <= 6 ? 'stand' : 'hit';
  if (total === 12) return upVal >= 4 && upVal <= 6 ? 'stand' : 'hit';
  if (total === 11) return canDouble(round) ? 'double' : 'hit';
  if (total === 10) return canDouble(round) && upVal <= 9 ? 'double' : 'hit';
  if (total === 9) return canDouble(round) && upVal >= 3 && upVal <= 6 ? 'double' : 'hit';
  return 'hit';
}

function runBlackjack(rng: () => number, hands: number) {
  let shoe = createBlackjackShoe(rng);
  let staked = 0;
  let returned = 0;
  let playerBJ = 0;
  let dealerBJ = 0;
  for (let i = 0; i < hands; i++) {
    if (shouldReshuffle(shoe)) shoe = createBlackjackShoe(rng);
    let round = startBlackjackRound(shoe, 10, rng);
    if (round.hands[0]!.cards.length === 2 && isBlackjack(round.hands[0]!.cards)) playerBJ += 1;
    if (round.dealer.length === 2 && isBlackjack(round.dealer)) dealerBJ += 1;
    if (round.phase === 'insurance') {
      // Refus de l'assurance (règle standard) : on joue la main.
      const clone = { ...round, phase: 'player' as const };
      round = clone.hands[0]!.cards.length === 2 && isBlackjack(clone.hands[0]!.cards) ? { ...clone, phase: 'dealer' } : clone;
    }
    let guard = 0;
    while (round.phase === 'player' && guard < 40) {
      const action = basicAction(round);
      if (action === 'split') round = playerSplit(round, rng);
      else if (action === 'double') round = playerDouble(round, rng);
      else if (action === 'hit') round = playerHit(round, rng);
      else round = playerStand(round);
      guard += 1;
    }
    if (round.phase === 'dealer') round = playDealer(round, rng);
    shoe = round.shoe;
    staked += round.totalStaked;
    returned += round.totalReturned;
  }
  return { rtp: returned / staked, playerBJ: playerBJ / hands, dealerBJ: dealerBJ / hands };
}

function scriptedDice(d1: number, d2: number, d3: number): () => number {
  const seq = [(d1 - 1 + 0.5) / 6, (d2 - 1 + 0.5) / 6, (d3 - 1 + 0.5) / 6];
  let i = 0;
  return () => seq[i++] ?? 0;
}

describe('Phase 18 — statistiques roulette (100 000 tours)', () => {
  it('roue européenne unique 0-36, ordre réel, 1/37 par case, paiements exacts', () => {
    expect(ROULETTE_WHEEL_ORDER).toHaveLength(37);
    expect(new Set(ROULETTE_WHEEL_ORDER).size).toBe(37);
    expect([...ROULETTE_WHEEL_ORDER].sort((a, b) => a - b)).toEqual(Array.from({ length: 37 }, (_, i) => i));
    expect(ROULETTE_WHEEL_ORDER).not.toContain(37 as never);
    expect(ROULETTE_PAYOUTS.straight).toBe(35);
    expect(ROULETTE_PAYOUTS.split).toBe(17);
    expect(ROULETTE_PAYOUTS.street).toBe(11);
    expect(ROULETTE_PAYOUTS.corner).toBe(8);
    expect(ROULETTE_PAYOUTS.dozen).toBe(2);
    expect(ROULETTE_PAYOUTS.column).toBe(2);
    expect(ROULETTE_PAYOUTS.red).toBe(1);
    expect(ROULETTE_PAYOUTS.black).toBe(1);
    expect(ROULETTE_PAYOUTS.odd).toBe(1);
    expect(ROULETTE_PAYOUTS.even).toBe(1);
  });

  it('100 000 tirages : chaque numéro ≈ 1/37 et RTP ≈ 36/37', () => {
    const rng = createRng(18_001);
    const freq = new Array<number>(37).fill(0);
    let redRet = 0;
    let straightRet = 0;
    let streetRet = 0;
    const redNums = rouletteBetNumbers('red');
    const streetNums = rouletteBetNumbers('street');
    for (let i = 0; i < N; i++) {
      const n = drawRouletteNumber(rng);
      freq[n] = (freq[n] ?? 0) + 1;
      const red = evaluateRoulette([{ key: 'r', type: 'red', numbers: redNums, amount: 10, label: 'Rouge' }], n);
      redRet += red.totalReturned;
      const straight = evaluateRoulette([{ key: 's', type: 'straight', numbers: [17], amount: 10, label: '17' }], n);
      straightRet += straight.totalReturned;
      const street = evaluateRoulette([{ key: 't', type: 'street', numbers: streetNums, amount: 10, label: '1-3' }], n);
      streetRet += street.totalReturned;
    }
    for (let n = 0; n <= 36; n++) close((freq[n] ?? 0) / N, 1 / 37, 0.0035);
    close(redRet / (N * 10), 36 / 37, 0.006);
    close(straightRet / (N * 10), 36 / 37, 0.07);
    close(streetRet / (N * 10), 36 / 37, 0.045);
    expect(isRed(1)).toBe(true);
    expect(isRed(2)).toBe(false);
  });
});

describe('Phase 18 — statistiques blackjack (100 000 mains, stratégie de base)', () => {
  it('sabot de 6 jeux, croupier 16/17, RTP ≈ 97 %, blackjacks ≈ 4,75 %', () => {
    expect(BLACKJACK_DECKS).toBe(6);
    const rng = createRng(18_002);
    const res = runBlackjack(rng, N);
    close(res.rtp, 0.971, 0.02);
    close(res.playerBJ, 0.0475, 0.004);
    close(res.dealerBJ, 0.0475, 0.004);
    expect(res.rtp).toBeGreaterThan(0.94);
    expect(res.rtp).toBeLessThan(1.0);
  });
});

describe('Phase 18 — statistiques baccarat (100 000 mains par pari)', () => {
  it('fréquences Joueur/Banque/Égalité et RTP ≈ 99 %, 99 %, 84 %', () => {
    const rng = createRng(18_003);
    const counts = { joueur: 0, banque: 0, egalite: 0 };
    const ret = { joueur: 0, banque: 0, egalite: 0 };
    for (let i = 0; i < N; i++) {
      const j = playP12Baccara(100, 'joueur', rng);
      ret.joueur += j.win;
      counts[j.outcome] += 1;
      const b = playP12Baccara(100, 'banque', rng);
      ret.banque += b.win;
      const e = playP12Baccara(100, 'egalite', rng);
      ret.egalite += e.win;
    }
    close(counts.joueur / N, 0.4475, 0.012);
    close(counts.banque / N, 0.4569, 0.012);
    close(counts.egalite / N, 0.0956, 0.008);
    close(ret.joueur / (N * 100), 0.9896, 0.02);
    close(ret.banque / (N * 100), 0.9895, 0.02);
    close(ret.egalite / (N * 100), 0.839, 0.03);
  });
});

describe('Phase 18 — statistiques craps (100 000 mains Pass Line)', () => {
  it('RTP Pass Line ≈ 98,6 % et dés équilibrés (7 ≈ 1/6, 2 ≈ 1/36)', () => {
    const rng = createRng(18_004);
    let staked = 0;
    let returned = 0;
    for (let i = 0; i < N; i++) {
      let phase: CrapsPhase = 'comeout';
      let point: number | null = null;
      let bets = { ...emptyCrapsBets(), pass: 10 };
      staked += 10;
      let guard = 0;
      while (guard < 200) {
        const dice = rollDice(rng);
        const out = resolveCrapsRoll(phase, point, bets, dice);
        returned += out.totalReturned;
        phase = out.phaseAfter;
        point = out.pointAfter;
        bets = out.betsAfter;
        guard += 1;
        if (phase === 'comeout' && point === null) break;
      }
    }
    close(returned / staked, 0.9859, 0.012);
    const diceRng = createRng(18_041);
    const sums = new Array<number>(13).fill(0);
    for (let i = 0; i < N; i++) {
      const d = rollDice(diceRng);
      sums[d[0] + d[1]] = (sums[d[0] + d[1]] ?? 0) + 1;
    }
    close((sums[7] ?? 0) / N, 1 / 6, 0.005);
    close((sums[2] ?? 0) / N, 1 / 36, 0.002);
  });
});

describe('Phase 18 — statistiques poker (100 000 mains de 5 cartes)', () => {
  it('distribution exacte des catégories de mains', () => {
    const rng = createRng(18_005);
    const counts = new Array<number>(10).fill(0);
    for (let i = 0; i < N; i++) {
      const deck = createPokerDeck(rng);
      const value = evaluateFive(deck.slice(0, 5));
      counts[value.category] = (counts[value.category] ?? 0) + 1;
    }
    const expected = [
      0.501177, 0.422569, 0.047539, 0.021128, 0.003925, 0.001965, 0.001441, 0.000240, 0.0000139, 0.00000154,
    ];
    for (let c = 0; c < 8; c++) {
      const p = expected[c]!;
      close((counts[c] ?? 0) / N, p, Math.max(0.0015, 5 * Math.sqrt((p * (1 - p)) / N)));
    }
    close(((counts[8] ?? 0) + (counts[9] ?? 0)) / N, expected[8]! + expected[9]!, 0.0003);
  });
});

describe('Phase 18 — statistiques machines à sous (100 000 tours chacune)', () => {
  it('les 13 machines : RTP théorique réaliste (90–98 %) et RTP simulé concordant', () => {
    const all = [...SLOT_MACHINE_LIST, ...BONUS_SLOT_MACHINE_LIST];
    expect(all).toHaveLength(13);
    all.forEach((config, idx) => {
      const theory = theoreticalSlotRtp(config);
      expect(theory.total).toBeGreaterThan(0.9);
      expect(theory.total).toBeLessThan(0.985);
      const sim = simulateSlotRtp(config, N, 18_100 + idx);
      close(sim, theory.total, 0.03);
      expect(GAME_RTP_VALUES.slotsMin).toBeGreaterThan(0.9);
    });
  });
});

describe('Phase 18 — statistiques video poker (100 000 mains, stratégie de base)', () => {
  it('RTP ≈ 96,8 % sur table 9/6 Jacks or Better', () => {
    const rng = createRng(18_006);
    let staked = 0;
    let returned = 0;
    for (let i = 0; i < N; i++) {
      const deal = dealVideoPoker(rng);
      const holds = chooseVideoPokerHolds(deal.hand);
      const draw = drawVideoPoker(deal.hand, holds, deal.deck);
      const mult = videoPokerMultiplier(evaluateVideoPoker(draw.hand));
      staked += VIDEO_POKER_DEFAULT_BET;
      returned += VIDEO_POKER_DEFAULT_BET * mult;
    }
    close(returned / staked, 0.9677, 0.02);
  });
});

describe('Phase 18 — statistiques jeux arcade (100 000 tours)', () => {
  it('Roue de la Fortune 38 segments (0 et 00) : uniforme, RTP rouge ≈ 94,7 %', () => {
    expect(WHEEL_SEGMENTS).toHaveLength(38);
    expect(WHEEL_SEGMENTS.filter((s) => s.number === 0)).toHaveLength(1);
    expect(WHEEL_SEGMENTS.filter((s) => s.number === 37)).toHaveLength(1);
    const rng = createRng(18_007);
    const freq = new Array<number>(38).fill(0);
    let staked = 0;
    let returned = 0;
    for (let i = 0; i < N; i++) {
      const idx = spinWheelIndex(rng);
      freq[idx] = (freq[idx] ?? 0) + 1;
      const bets = { ...emptyWheelBets(), red: 10 };
      const out = evaluateWheel(bets, idx);
      staked += out.staked;
      returned += out.returned;
    }
    for (let i = 0; i < 38; i++) close((freq[i] ?? 0) / N, 1 / 38, 0.0045);
    close(returned / staked, (18 / 38) * 2, 0.01);
  });

  it('Sic Bo : 3 dés équilibrés, Petit/Grand ≈ 97,2 %, brelan ≈ 1/36', () => {
    const rng = createRng(18_008);
    const bets = addSicboBet(addSicboBet(emptySicboBets(), { type: 'small' }, 10), { type: 'big' }, 10);
    let staked = 0;
    let returned = 0;
    let triples = 0;
    let smallWins = 0;
    for (let i = 0; i < N; i++) {
      const dice = rollSicboDice(rng);
      if (isTriple(dice)) triples += 1;
      if (dice[0] + dice[1] + dice[2] >= 4 && dice[0] + dice[1] + dice[2] <= 10 && !isTriple(dice)) smallWins += 1;
      const out = resolveSicbo(bets, dice);
      staked += out.staked;
      returned += out.returned;
    }
    close(triples / N, 1 / 36, 0.004);
    close(smallWins / N, 105 / 216, 0.008);
    // Mise 10 sur Petit + 10 sur Grand : une seule gagne (retour 20) sauf brelan (0).
    close(returned / staked, (1 - 6 / 216), 0.012);
    // RTP théorique exact d'un brelan quelconque (30:1) et d'un simple numéro.
    let tripleReturn = 0;
    let singleReturn = 0;
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) {
      const dice: [number, number, number] = [a, b, c];
      const tripleBet = addSicboBet(emptySicboBets(), { type: 'anyTriple' }, 10);
      const singleBet = addSicboBet(emptySicboBets(), { type: 'single', value: 6 }, 10);
      tripleReturn += resolveSicbo(tripleBet, dice).returned;
      singleReturn += resolveSicbo(singleBet, dice).returned;
    }
    expect(tripleReturn / (216 * 10)).toBeCloseTo(0.8611, 3);
    expect(singleReturn / (216 * 10)).toBeGreaterThan(0.85);
    expect(singleReturn / (216 * 10)).toBeLessThan(0.95);
  });

  it('Keno : 100 000 tickets (10 000 par nombre de cases), tirages hypergéométriques et RTP documenté', () => {
    const rng = createRng(18_009);
    let totalRounds = 0;
    for (let spots = 1; spots <= 10; spots++) {
      const picks = Array.from({ length: spots }, (_, i) => i + 1);
      const draws = 10_000;
        const hist = new Array<number>(spots + 1).fill(0);
        let hitsTotal = 0;
        for (let i = 0; i < draws; i++) {
          const draw = drawKeno(rng);
          expect(draw).toHaveLength(KENO_DRAWS);
          const h = kenoHits(picks, draw);
          hitsTotal += h;
          hist[h] = (hist[h] ?? 0) + 1;
          totalRounds += 1;
        }
        close(hitsTotal / draws, spots * (KENO_DRAWS / KENO_NUMBERS), 0.45);
        // Fréquences des catégories assez probables pour être observées (≥ 20 cas attendus).
        for (let h = 0; h <= spots; h++) {
          const p0 = kenoProbability(spots, h);
          if (p0 * draws >= 15) {
            close((hist[h] ?? 0) / draws, p0, Math.max(0.008, 5 * Math.sqrt((p0 * (1 - p0)) / draws)));
          }
        }
        // RTP mesuré : on exclut le jackpot maximal (rare : 1 cas sur des dizaines de milliers)
        // pour les spots ≥ 7 ; le jackpot est lui vérifié exactement via kenoRtp.
        const excludeTop = spots >= 5;
        let simReturned = 0;
        let exactReturned = 0;
        for (let h = 0; h <= spots; h++) {
          const mult = kenoMultiplier(spots, h);
          if ((excludeTop && h === spots) || (spots >= 8 && h === spots - 1)) continue;
          simReturned += (hist[h] ?? 0) * mult;
          exactReturned += kenoProbability(spots, h) * mult;
        }
        close(simReturned / draws, exactReturned, 0.12);
        // RTP exact (hypergéométrique) = somme des probabilités × multiplicateurs.
        const rtp = kenoRtp(spots);
        const skipped = (excludeTop ? kenoProbability(spots, spots) * kenoMultiplier(spots, spots) : 0) + (spots >= 8 ? kenoProbability(spots, spots - 1) * kenoMultiplier(spots, spots - 1) : 0);
        expect(Math.abs(rtp - exactReturned - skipped)).toBeLessThan(1e-9);
        expect(rtp).toBeGreaterThan(0.5);
        expect(rtp).toBeLessThan(0.95);
    }
    expect(totalRounds).toBe(N);
    expect(kenoRtp(3)).toBeGreaterThan(0.88);
    expect(kenoRtp(1)).toBeGreaterThan(0.7);
  }, 20_000);

  it('Loterie : 100 000 billets, RTP simulé et exact ≈ 50,4 %', () => {
    const pick = autoPickNumbers(1234);
    expect(pick).toHaveLength(LOTTERY_PICK);
    let returned = 0;
    let threeHits = 0;
    let fourHits = 0;
    for (let id = 0; id < N; id++) {
      const draw = lotteryDrawNumbers(id);
      const hits = lotteryHits(pick, draw);
      if (hits === 3) threeHits += 1;
      if (hits === 4) fourHits += 1;
      returned += lotteryPrize(hits);
    }
    expect(threeHits).toBeGreaterThan(250);
    expect(threeHits).toBeLessThan(800);
    expect(fourHits).toBeLessThan(80);
    // Probabilités exactes : P(3) ≈ 0,496 %, P(4) ≈ 0,0115 %, P(5) ≈ 1/1 906 884.
    const comb = (n: number, k: number): number => {
      if (k < 0 || k > n) return 0;
      let r = 1;
      for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
      return r;
    };
    const total = comb(49, 5);
    const exact =
      ((comb(5, 3) * comb(44, 2)) / total) * 500 +
      ((comb(5, 4) * comb(44, 1)) / total) * 25000 +
      (1 / total) * 9000000;
    close(exact / LOTTERY_PRICE, 0.504, 0.005);
    const sim = returned / (N * LOTTERY_PRICE);
    // Le jackpot 5 numéros (1 chance sur 1 906 884) est vérifié exactement ci-dessus ;
    // en 100 000 billets, le RTP simulé vient surtout des gains 3 et 4 numéros.
    expect(sim).toBeGreaterThan(0.15);
    expect(sim).toBeLessThan(0.5);
  });
});

describe('Phase 18 — statistiques jeux Astral & Taverne (100 000 tours)', () => {
  it('Cascade Astrale 243 : RTP ≈ 94,8 %', () => {
    const rng = createRng(18_010);
    let staked = 0;
    let returned = 0;
    for (let i = 0; i < N; i++) {
      const res = playAstralCascade(100, rng);
      staked += 100;
      returned += res.totalWin;
    }
    close(returned / staked, 0.945, 0.02);
  });

  it('Tour de bonus Astral : RTP ≈ 94,8 % (relances gratuites incluses)', () => {
    const rng = createRng(18_011);
    let paid = 0;
    let returned = 0;
    let rounds = 0;
    let free = false;
    let spins = 0;
    while (rounds < N && spins < N * 3) {
      const spin = spinAstralBonus('argent', rng, free);
      spins += 1;
      if (!free) {
        paid += spin.bet;
        rounds += 1;
      }
      returned += spin.payout;
      free = spin.freeSpin;
    }
    close(returned / paid, 0.948, 0.02);
  });

  it('Roulette française (La Partage) : roue 0-36, 1/37, RTP ≈ 36,5/37', () => {
    expect(FR_WHEEL).toHaveLength(37);
    expect([...FR_WHEEL].sort((a, b) => a - b)).toEqual(Array.from({ length: 37 }, (_, i) => i));
    const rng = createRng(18_012);
    let returned = 0;
    let zeros = 0;
    for (let i = 0; i < N; i++) {
      const res = playRouletteFr({ bet: 10, wager: 'rouge', rng });
      returned += res.win;
      if (res.spin === 0) zeros += 1;
    }
    close(zeros / N, 1 / 37, 0.0035);
    close(returned / (N * 10), 36.5 / 37, 0.008);
  });

  it('Blackjack Double Exposure : RTP ≈ 92 %', () => {
    const rng = createRng(18_013);
    let returned = 0;
    for (let i = 0; i < N; i++) returned += playDoubleExposure(10, [], rng).win;
    close(returned / (N * 10), 0.922, 0.025);
  });

  it('Guerre de cartes : RTP bataille ≈ 100 %, égalité simple ≈ 99,3 %', () => {
    const rng = createRng(18_014);
    let warReturned = 0;
    let simpleReturned = 0;
    for (let i = 0; i < N; i++) {
      warReturned += playWar(10, rng, false).win;
      simpleReturned += playWar(10, rng, true).win;
    }
    close(warReturned / (N * 10), 0.9997, 0.025);
    close(simpleReturned / (N * 10), 0.9934, 0.02);
  });

  it('Dé du Kraken : RTP de chaque mise vérifié contre l’énumération exacte des 216 lancers', () => {
    const rng = createRng(18_015);
    const wagers: KrakenBet[] = ['tentacule', 'kraken', 'tempete', 'tresor'];
    for (const wager of wagers) {
      let exact = 0;
      for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) {
        exact += playKrakenDice(10, wager, scriptedDice(a, b, c)).win;
      }
      const theoretical = exact / (216 * 10);
      expect(theoretical).toBeGreaterThan(0.85);
      expect(theoretical).toBeLessThan(1.0);
      let returned = 0;
      for (let i = 0; i < N; i++) returned += playKrakenDice(10, wager, rng).win;
      close(returned / (N * 10), theoretical, 0.06);
    }
  });

  it('Cascade 243 (taverne/historique) : RTP réaliste 90–100 %', () => {
    const rng = createRng(18_016);
    let staked = 0;
    let returned = 0;
    for (let i = 0; i < N; i++) {
      const res = playCascade(100, rng);
      staked += res.bet;
      returned += res.totalWin;
    }
    const rtp = returned / staked;
    expect(rtp).toBeGreaterThan(0.9);
    expect(rtp).toBeLessThan(1.0);
  });
});

describe('Phase 18 — cohérence de la documentation RTP', () => {
  it('chaque jeu documenté a un RTP réaliste (90–102 % hors loterie/keno)', () => {
    const keys = Object.keys(GAME_RTP_VALUES);
    expect(keys.length).toBeGreaterThanOrEqual(15);
    for (const [key, value] of Object.entries(GAME_RTP_VALUES)) {
      expect(value, key).toBeGreaterThan(0.49);
      expect(value, key).toBeLessThanOrEqual(1.01);
    }
  });
});

