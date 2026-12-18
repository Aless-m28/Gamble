import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import {
  BLACKJACK_RESHUFFLE_AT,
  canDouble,
  canSplit,
  createBlackjackShoe,
  declineInsurance,
  handValue,
  isBlackjack,
  playDealer,
  playerDouble,
  playerHit,
  playerSplit,
  playerStand,
  shouldReshuffle,
  startBlackjackRound,
  takeInsurance,
  type BlackjackRound,
  type Card,
  type Rank,
} from '../blackjack';

const rng = createRng(7);

function c(rank: Rank, suit: Card['suit'] = '♠'): Card {
  return { rank, suit };
}

/** Construit un sabot à partir de l'ordre de pioche : drawOrder[0] est la 1re carte tirée. */
function scriptedShoe(drawOrder: Card[]): Card[] {
  return [...drawOrder].reverse();
}

/** Donne : joueur1, croupier visible, joueur2, croupier caché. */
function start(drawOrder: Card[], bet = 100): BlackjackRound {
  return startBlackjackRound(scriptedShoe(drawOrder), bet, rng);
}

describe('blackjack — totaux et as souple', () => {
  it('calcule les totaux avec as souple', () => {
    expect(handValue([c('A'), c('6')])).toEqual({ total: 17, soft: true });
    expect(handValue([c('A'), c('6'), c('10')])).toEqual({ total: 17, soft: false });
    expect(handValue([c('A'), c('A')])).toEqual({ total: 12, soft: true });
    expect(handValue([c('A'), c('A'), c('9')])).toEqual({ total: 21, soft: true });
    expect(handValue([c('K'), c('Q'), c('J')])).toEqual({ total: 30, soft: false });
    expect(handValue([c('A'), c('K')]).total).toBe(21);
  });

  it('détecte le blackjack naturel sur deux cartes seulement', () => {
    expect(isBlackjack([c('A'), c('K')])).toBe(true);
    expect(isBlackjack([c('A'), c('6'), c('4')])).toBe(false);
    expect(isBlackjack([c('A'), c('Q')])).toBe(true);
  });

  it('un sabot de 6 jeux contient 312 cartes (24 de chaque rang)', () => {
    const shoe = createBlackjackShoe(rng);
    expect(shoe).toHaveLength(312);
    const aces = shoe.filter((card) => card.rank === 'A');
    expect(aces).toHaveLength(24);
    expect(shoe.filter((card) => card.rank === '10')).toHaveLength(24);
  });

  it('demande un mélange sous 78 cartes', () => {
    expect(shouldReshuffle(new Array(BLACKJACK_RESHUFFLE_AT - 1).fill(c('2')))).toBe(true);
    expect(shouldReshuffle(new Array(BLACKJACK_RESHUFFLE_AT).fill(c('2')))).toBe(false);
  });
});

describe('blackjack — donne et blackjack naturel', () => {
  it('distribue deux cartes au joueur et deux au croupier, carte cachée', () => {
    const r = start([c('10'), c('9'), c('7'), c('8')]);
    expect(r.hands).toHaveLength(1);
    expect(r.hands[0]?.cards).toHaveLength(2);
    expect(r.dealer).toHaveLength(2);
    expect(r.holeHidden).toBe(true);
    expect(r.phase).toBe('player');
  });

  it('blackjack naturel payé 3:2 (mise 100 → 250 rendus)', () => {
    const r = start([c('A'), c('9'), c('K'), c('8')]);
    expect(r.phase).toBe('dealer');
    const done = playDealer(r, rng);
    expect(done.hands[0]?.result).toBe('blackjack');
    expect(done.hands[0]?.returned).toBe(250);
    expect(done.totalReturned).toBe(250);
    expect(done.totalStaked).toBe(100);
  });

  it('blackjack contre blackjack = égalité (mise rendue)', () => {
    const r = start([c('A'), c('A'), c('K'), c('Q')]);
    expect(r.phase).toBe('insurance');
    const noIns = declineInsurance(r);
    const done = playDealer(noIns, rng);
    expect(done.hands[0]?.result).toBe('push');
    expect(done.hands[0]?.returned).toBe(100);
    expect(done.totalReturned).toBe(100);
  });
});

describe('blackjack — croupier (tire à 16, reste à 17)', () => {
  it('tire à 16 et reste à 17 ou plus', () => {
    const r = start([c('10'), c('10'), c('Q'), c('6'), c('5')]);
    const afterStand = playerStand(r);
    const done = playDealer(afterStand, rng);
    expect(done.dealer).toHaveLength(3);
    expect(handValue(done.dealer).total).toBe(21);
    expect(done.hands[0]?.result).toBe('lose');
    expect(done.totalReturned).toBe(0);
  });

  it('reste à 17 dur', () => {
    const r = start([c('10'), c('10'), c('9'), c('7'), c('5')]);
    const done = playDealer(playerStand(r), rng);
    expect(done.dealer).toHaveLength(2);
    expect(handValue(done.dealer).total).toBe(17);
    expect(done.hands[0]?.result).toBe('win');
    expect(done.hands[0]?.returned).toBe(200);
  });

  it('reste aussi à 17 souple (as + 6)', () => {
    const r = start([c('10'), c('A'), c('9'), c('6'), c('5')]);
    expect(r.phase).toBe('insurance');
    const done = playDealer(playerStand(declineInsurance(r)), rng);
    expect(done.dealer).toHaveLength(2);
    expect(handValue(done.dealer)).toEqual({ total: 17, soft: true });
    expect(done.hands[0]?.result).toBe('win');
  });

  it('croupier qui dépasse 21 : le joueur gagne 1:1', () => {
    const r = start([c('10'), c('6'), c('8'), c('10'), c('9')]);
    const done = playDealer(playerStand(r), rng);
    expect(handValue(done.dealer).total).toBe(25);
    expect(done.hands[0]?.result).toBe('win');
    expect(done.totalReturned).toBe(200);
  });

  it('égalité : mise rendue', () => {
    const r = start([c('10'), c('10'), c('9'), c('9')]);
    const done = playDealer(playerStand(r), rng);
    expect(done.hands[0]?.result).toBe('push');
    expect(done.totalReturned).toBe(100);
    expect(done.totalStaked).toBe(100);
  });
});

describe('blackjack — actions du joueur', () => {
  it('tire puis dépasse 21 : main perdue et passage au croupier', () => {
    let r = start([c('10'), c('9'), c('6'), c('8'), c('10')]);
    r = playerHit(r, rng);
    expect(r.phase).toBe('dealer');
    expect(handValue(r.hands[0]?.cards ?? []).total).toBe(26);
    const done = playDealer(r, rng);
    expect(done.hands[0]?.result).toBe('lose');
    expect(done.totalReturned).toBe(0);
  });

  it('tirer jusqu’à 21 arrête la main automatiquement', () => {
    let r = start([c('5'), c('9'), c('6'), c('8'), c('10')]);
    r = playerHit(r, rng);
    expect(handValue(r.hands[0]?.cards ?? []).total).toBe(21);
    expect(r.phase).toBe('dealer');
    r = playerHit(r, rng);
    expect(r.hands[0]?.cards).toHaveLength(3);
    const done = playDealer(r, rng);
    expect(done.hands[0]?.result).toBe('win');
  });

  it('double : mise doublée, une carte, main terminée', () => {
    let r = start([c('5'), c('9'), c('6'), c('8'), c('10')]);
    expect(canDouble(r)).toBe(true);
    r = playerDouble(r, rng);
    expect(r.phase).toBe('dealer');
    expect(r.hands[0]?.bet).toBe(200);
    expect(r.hands[0]?.doubled).toBe(true);
    expect(r.hands[0]?.cards).toHaveLength(3);
    expect(handValue(r.hands[0]?.cards ?? []).total).toBe(21);
    expect(r.totalStaked).toBe(200);
    expect(canDouble({ ...r, phase: 'player' })).toBe(false);
    const done = playDealer(r, rng);
    expect(done.hands[0]?.returned).toBe(400);
    expect(done.totalReturned).toBe(400);
  });

  it('split : deux mains, mises doublées, as séparés = une carte chacun', () => {
    let r = start([c('A'), c('6'), c('A'), c('10'), c('3'), c('9'), c('9')]);
    expect(r.phase).toBe('player');
    expect(canSplit(r)).toBe(true);
    r = playerSplit(r, rng);
    expect(r.hands).toHaveLength(2);
    expect(r.totalStaked).toBe(200);
    for (const hand of r.hands) {
      expect(hand.cards).toHaveLength(2);
      expect(hand.fromSplit).toBe(true);
      expect(hand.done).toBe(true);
    }
    expect(r.phase).toBe('dealer');
    const done = playDealer(r, rng);
    expect(done.hands.every((h) => h.result === 'win' && h.returned === 200)).toBe(true);
    expect(done.totalReturned).toBe(400);
  });

  it('split : re-split autorisé jusqu’à 4 mains, puis refusé', () => {
    const drawOrder: Card[] = [
      c('8'), c('6'), c('8'), c('10'),
      c('8'), c('8'),
      c('8'), c('8'),
      c('8'), c('8'),
      c('5'), c('5'), c('5'), c('5'),
      c('9'),
    ];
    let r = start(drawOrder);
    r = playerSplit(r, rng);
    expect(r.hands).toHaveLength(2);
    r = playerSplit(r, rng);
    expect(r.hands).toHaveLength(3);
    r = playerSplit(r, rng);
    expect(r.hands).toHaveLength(4);
    expect(r.totalStaked).toBe(400);
    expect(canSplit(r)).toBe(false);
    r = playerSplit(r, rng);
    expect(r.hands).toHaveLength(4);
    for (let i = 0; i < 4; i++) {
      r = playerHit(r, rng);
    }
    expect(r.phase).toBe('dealer');
    expect(r.hands.every((h) => handValue(h.cards).total === 21)).toBe(true);
    const done = playDealer(r, rng);
    expect(handValue(done.dealer).total).toBe(25);
    expect(done.hands.every((h) => h.result === 'win' && h.returned === 200)).toBe(true);
    expect(done.totalReturned).toBe(800);
  });

  it('split refusé sur deux cartes de valeurs différentes ou plus de 4 mains', () => {
    const r = start([c('8'), c('6'), c('9'), c('10')]);
    expect(canSplit(r)).toBe(false);
  });

  it('split payé 1:1 (pas de blackjack 3:2 sur une main séparée)', () => {
    let r = start([c('A'), c('9'), c('A'), c('8'), c('K'), c('Q')]);
    r = declineInsurance(r);
    r = playerSplit(r, rng);
    const done = playDealer(r, rng);
    expect(done.dealer).toHaveLength(2);
    for (const hand of done.hands) {
      expect(hand.result).toBe('win');
      expect(hand.returned).toBe(200);
    }
  });
});

describe('blackjack — assurance et règle sans trou noir', () => {
  it('assurance gagnante : payée 2:1, main perdue', () => {
    const r = start([c('10'), c('A'), c('9'), c('K')]);
    expect(r.phase).toBe('insurance');
    const insured = takeInsurance(r);
    expect(insured.phase).toBe('settled');
    expect(insured.insuranceBet).toBe(50);
    expect(insured.insuranceResult).toBe('win');
    expect(insured.hands[0]?.result).toBe('lose');
    expect(insured.totalStaked).toBe(150);
    expect(insured.totalReturned).toBe(150);
    expect(insured.totalReturned - insured.totalStaked).toBe(0);
  });

  it('assurance perdante quand le croupier n’a pas de blackjack', () => {
    const r = start([c('10'), c('A'), c('9'), c('6'), c('8'), c('7')]);
    expect(r.phase).toBe('insurance');
    const insured = takeInsurance(r);
    expect(insured.phase).toBe('player');
    expect(insured.insuranceResult).toBeUndefined();
    expect(insured.totalStaked).toBe(150);
    const done = playDealer(playerStand(insured), rng);
    expect(done.insuranceResult).toBe('lose');
    expect(done.hands[0]?.result).toBe('win');
    expect(done.totalReturned).toBe(200);
    expect(done.totalReturned - done.totalStaked).toBe(50);
  });

  it('sans assurance, le croupier garde sa carte cachée pendant les actions (pas de peek)', () => {
    const r = start([c('10'), c('10'), c('6'), c('A')]);
    expect(r.phase).toBe('player');
    const afterHit = playerHit(r, rng);
    expect(afterHit.holeHidden).toBe(true);
  });

  it('sans trou noir : un double perd aussi contre un blackjack du croupier', () => {
    const r = start([c('5'), c('K'), c('6'), c('A'), c('9'), c('2')]);
    expect(r.phase).toBe('player');
    expect(r.dealer[0]?.rank).toBe('K');
    const doubled = playerDouble(r, rng);
    expect(doubled.totalStaked).toBe(200);
    const done = playDealer(doubled, rng);
    expect(done.dealerBlackjack).toBe(true);
    expect(done.hands[0]?.result).toBe('lose');
    expect(done.hands[0]?.returned).toBe(0);
    expect(done.totalReturned).toBe(0);
    expect(done.dealer).toHaveLength(2);
  });
});
