import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import type { Card, Rank } from '../blackjack';
import {
  declineInsurance,
  dealerMustDraw,
  dealerStep,
  isBlackjack,
  playerStand,
  startBlackjackRound,
  takeInsurance,
  handValue,
} from '../blackjack';
import { applyAction, buildPots, canGoAllIn, legalActions, startHand, type PokerPlayerState, type SeatDef } from '../poker';
import { evaluateRoulette, isValidRouletteBet, ROULETTE_PAYOUTS } from '../roulette';
import { baccaratPayouts, bankerDraws, playBaccarat, playerDraws } from '../baccarat';
import { crapsAtRisk, emptyCrapsBets, resolveCrapsRoll } from '../craps';
import { SLOT_MACHINE_LIST } from '../../data/machines';
import { validateConfig } from '../../slots/engine';
import { preferredTableView, TABLE_VIEW_KEY, TABLE_VIEW_MIN_WIDTH } from '../../ui/table/tableViewPref';

function c(rank: Rank, suit: Card['suit'] = '♠'): Card {
  return { rank, suit };
}

/** Sabot dont les cartes sortent dans l'ordre donné (pop depuis la fin). */
function shoeOf(...order: Card[]): Card[] {
  return [...order].reverse();
}

function seats(stacks: number[], styles: SeatDef['style'][] = []): SeatDef[] {
  return stacks.map((stack, i) => ({ id: `p${i}`, name: `Joueur ${i}`, style: styles[i] ?? 'mathematique', stack }));
}

describe('Phase 36 — poker : tapis pour suivre et pots', () => {
  it('accepte un tapis inférieur à la mise à suivre (all-in call) sans refuser l’action', () => {
    // Heads-up, blindes 10/20 : p0 (bouton) a 100, p1 a 500.
    // p1 relance à 100 au flop, p0 n'a plus que 80 : « tapis » doit suivre à 80.
    const deck = shoeOf(
      c('7', '♣'), // p1 carte 1
      c('A', '♠'), // p0 carte 1
      c('2', '♦'), // p1 carte 2
      c('A', '♥'), // p0 carte 2
      c('2', '♣'), // flop 1
      c('9', '♦'), // flop 2
      c('J', '♠'), // flop 3
      c('4', '♥'), // turn
      c('K', '♣'), // river
    );
    let hand = startHand(seats([100, 500]), { handNumber: 1, button: 0, smallBlind: 10, bigBlind: 20, deck }, createRng(7));
    expect(hand.toAct).toBe(0);
    hand = applyAction(hand, 0, { type: 'call' }); // p0 suit 10 → stack 80
    hand = applyAction(hand, 1, { type: 'check' });
    expect(hand.street).toBe('flop');
    expect(hand.toAct).toBe(1);
    hand = applyAction(hand, 1, { type: 'raise', to: 100 }); // p1 mise 100
    expect(hand.toAct).toBe(0);
    const legal = legalActions(hand, 0);
    expect(legal.callAmount).toBe(80);
    expect(legal.canRaise).toBe(false);
    expect(legal.canCall).toBe(true);
    expect(canGoAllIn(legal)).toBe(true);
    const next = applyAction(hand, 0, { type: 'allin' });
    expect(next).not.toBe(hand);
    expect(next.players[0]?.allIn).toBe(true);
    expect(next.players[0]?.totalBet).toBe(100);
    // Les deux joueurs sont à tapis à hauteur : le tableau se termine et p0 (As) gagne 200.
    expect(next.phase).toBe('complete');
    expect(next.outcome?.winnings[0]).toBe(200);
    expect(next.players[0]?.stack).toBe(200);
    expect((next.players[0]?.stack ?? 0) + (next.players[1]?.stack ?? 0)).toBe(600);
  });

  it('construit les pots secondaires quand un joueur est tapis et qu’un autre a couché', () => {
    const mk = (index: number, totalBet: number, folded = false): PokerPlayerState => ({
      index,
      id: `p${index}`,
      name: `J${index}`,
      style: 'humain',
      stack: 0,
      bet: 0,
      totalBet,
      cards: [],
      folded,
      allIn: false,
      out: false,
      hasActed: true,
      lastAction: null,
    });
    // p0 tapis 50, p1 100, p2 couché après avoir mis 30 : niveau 30 → 3×30 = 90 (p0, p1),
    // niveau 50 → 2×20 = 40 (p0, p1), niveau 100 → 1×50 = 50 pour p1 seul. Total 180.
    const pots = buildPots([mk(0, 50), mk(1, 100), mk(2, 30, true)]);
    expect(pots.reduce((s, p) => s + p.amount, 0)).toBe(180);
    expect(pots[0]).toEqual({ amount: 90, eligible: [0, 1] });
    expect(pots[1]).toEqual({ amount: 40, eligible: [0, 1] });
    expect(pots[2]).toEqual({ amount: 50, eligible: [1] });
  });
});

describe('Phase 36 — blackjack : 3:2, croupier 16/17, assurance', () => {
  it('paie un blackjack naturel 3:2 (mise 100 → 250 rendus)', () => {
    // Ordre de pioche : p0, croupier visible, p0, croupier caché.
    const shoe = shoeOf(c('A', '♠'), c('9', '♣'), c('K', '♥'), c('7', '♦'), c('10', '♠'));
    const round = startBlackjackRound(shoe, 100, createRng(1));
    expect(isBlackjack(round.hands[0]!.cards)).toBe(true);
    expect(round.phase).toBe('dealer');
    // Le croupier a 16 (9+7) : il tire le 10 et saute à 26.
    let cur = round;
    let guard = 0;
    while (dealerMustDraw(cur) && guard++ < 5) cur = dealerStep(cur, createRng(2));
    expect(cur.phase).toBe('settled');
    expect(handValue(cur.dealer).total).toBe(26);
    expect(cur.hands[0]?.result).toBe('blackjack');
    expect(cur.hands[0]?.returned).toBe(250);
    expect(cur.totalReturned).toBe(250);
    expect(cur.totalStaked).toBe(100);
  });

  it('le croupier reste à 17 souple et tire à 16', () => {
    // Croupier A♠ + 6♥ = 17 souple ; p0 K♣ + 9♦ = 19.
    const shoe = shoeOf(c('K', '♣'), c('A', '♠'), c('9', '♦'), c('6', '♥'), c('5', '♣'));
    let round = startBlackjackRound(shoe, 50, createRng(3));
    expect(round.phase).toBe('insurance'); // As visible → assurance proposée
    round = declineInsurance(round);
    expect(round.phase).toBe('player');
    round = playerStand(round);
    expect(round.phase).toBe('dealer');
    expect(dealerMustDraw(round)).toBe(false); // reste sur 17 souple
    round = dealerStep(round, createRng(4));
    expect(round.phase).toBe('settled');
    expect(round.dealer).toHaveLength(2);
    expect(round.hands[0]?.result).toBe('win');
    expect(round.hands[0]?.returned).toBe(100);
  });

  it('le croupier tire à 16 durs puis s’arrête à 17+', () => {
    // Croupier 10♠ + 6♦ = 16 ; p0 10♣ + 8♥ = 18 ; le croupier tire 5♣ → 21.
    const shoe = shoeOf(c('10', '♣'), c('10', '♠'), c('8', '♥'), c('6', '♦'), c('5', '♣'));
    let round = startBlackjackRound(shoe, 50, createRng(5));
    expect(round.phase).toBe('player');
    round = playerStand(round);
    expect(dealerMustDraw(round)).toBe(true);
    round = dealerStep(round, createRng(6));
    expect(round.phase).toBe('settled');
    expect(handValue(round.dealer).total).toBe(21);
    expect(round.hands[0]?.result).toBe('lose');
    expect(round.totalReturned).toBe(0);
  });

  it('assurance : payée 2:1 si le croupier a un blackjack, perdue sinon, main naturelle poussée', () => {
    // Cas 1 : croupier A♦ + K♠ = blackjack, p0 10♣ + 7♥ = 17 (perd), assurance 50 → 150.
    const s1 = shoeOf(c('10', '♣'), c('A', '♦'), c('7', '♥'), c('K', '♠'));
    let r1 = startBlackjackRound(s1, 100, createRng(7));
    expect(r1.phase).toBe('insurance');
    r1 = takeInsurance(r1);
    expect(r1.dealerBlackjack).toBe(true);
    expect(r1.phase).toBe('settled');
    expect(r1.insuranceResult).toBe('win');
    expect(r1.insuranceBet).toBe(50);
    expect(r1.totalStaked).toBe(150);
    expect(r1.totalReturned).toBe(150); // 3 × 50 d'assurance, main perdue
    expect(r1.hands[0]?.result).toBe('lose');

    // Cas 2 : p0 a un blackjack naturel (A♣ + K♦), croupier A♠ + Q♥ : push + assurance gagnée.
    const s2 = shoeOf(c('A', '♣'), c('A', '♠'), c('K', '♦'), c('Q', '♥'));
    let r2 = startBlackjackRound(s2, 100, createRng(8));
    r2 = takeInsurance(r2);
    expect(r2.hands[0]?.result).toBe('push');
    expect(r2.totalReturned).toBe(250); // 100 rendus (push) + 150 (assurance)
    expect(r2.totalStaked).toBe(150);

    // Cas 3 : croupier A♥ + 8♣ = 19 (pas de blackjack), p0 10♦ + K♠ = 20 : assurance perdue, main gagnée.
    const s3 = shoeOf(c('10', '♦'), c('A', '♥'), c('K', '♠'), c('8', '♣'));
    let r3 = startBlackjackRound(s3, 100, createRng(9));
    r3 = takeInsurance(r3);
    expect(r3.insuranceBet).toBe(50);
    expect(r3.phase).toBe('player');
    r3 = playerStand(r3);
    expect(r3.phase).toBe('dealer');
    r3 = dealerStep(r3, createRng(10));
    expect(r3.phase).toBe('settled');
    expect(r3.insuranceResult).toBe('lose');
    expect(r3.hands[0]?.result).toBe('win');
    expect(r3.totalReturned).toBe(200); // 2 × 100, assurance perdue
  });
});

describe('Phase 36 — roulette : paiements exacts et validité des combinaisons', () => {
  const bet = (type: Parameters<typeof evaluateRoulette>[0][number]['type'], numbers: number[], amount = 10) => ({
    key: `${type}-${numbers.join('-')}`,
    label: type,
    type,
    numbers,
    amount,
  });

  it('paie 35:1 plein, 17:1 cheval, 11:1 transversale, 8:1 carré, 2:1 douzaine/colonne, 1:1 simple', () => {
    expect(evaluateRoulette([bet('straight', [17])], 17).totalReturned).toBe(10 * 36);
    expect(evaluateRoulette([bet('split', [17, 20])], 20).totalReturned).toBe(10 * 18);
    expect(evaluateRoulette([bet('street', [16, 17, 18])], 16).totalReturned).toBe(10 * 12);
    expect(evaluateRoulette([bet('corner', [16, 17, 19, 20])], 19).totalReturned).toBe(10 * 9);
    expect(evaluateRoulette([bet('dozen', Array.from({ length: 12 }, (_, i) => i + 13))], 24).totalReturned).toBe(10 * 3);
    expect(evaluateRoulette([bet('column', [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36])], 33).totalReturned).toBe(10 * 3);
    expect(evaluateRoulette([bet('red', [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36])], 1).totalReturned).toBe(20);
    expect(ROULETTE_PAYOUTS.straight).toBe(35);
    expect(ROULETTE_PAYOUTS.corner).toBe(8);
  });

  it('le zéro fait perdre toutes les mises simples (pas de prison) mais paie le plein sur 0', () => {
    const red = bet('red', [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
    const even = bet('even', Array.from({ length: 18 }, (_, i) => (i + 1) * 2));
    const zero = bet('straight', [0]);
    const res = evaluateRoulette([red, even, zero], 0);
    expect(res.lines[0]?.returned).toBe(0);
    expect(res.lines[1]?.returned).toBe(0);
    expect(res.lines[2]?.returned).toBe(360);
    expect(res.totalReturned).toBe(360);
    expect(res.net).toBe(330);
  });

  it('valide les combinaisons cohérentes et refuse les cases inexistantes', () => {
    expect(isValidRouletteBet('corner', [1, 2, 4, 5])).toBe(true);
    expect(isValidRouletteBet('corner', [32, 33, 35, 36])).toBe(true);
    expect(isValidRouletteBet('corner', [3, 4, 6, 7])).toBe(false); // à cheval sur deux rangées
    expect(isValidRouletteBet('corner', [34, 35, 37, 38])).toBe(false);
    expect(isValidRouletteBet('street', [0, 1, 2])).toBe(true);
    expect(isValidRouletteBet('street', [0, 2, 3])).toBe(true);
    expect(isValidRouletteBet('street', [2, 3, 4])).toBe(false);
    expect(isValidRouletteBet('split', [0, 1])).toBe(true);
    expect(isValidRouletteBet('split', [0, 4])).toBe(false);
    expect(isValidRouletteBet('split', [3, 4])).toBe(false); // changement de rangée
    expect(isValidRouletteBet('split', [2, 5])).toBe(true);
  });
});

describe('Phase 36 — baccara : table de tirage et paiements', () => {
  it('applique la table de tirage du Banquier (3e carte du Joueur comprise)', () => {
    expect(playerDraws(5)).toBe(true);
    expect(playerDraws(6)).toBe(false);
    expect(bankerDraws(2, null)).toBe(true);
    expect(bankerDraws(6, null)).toBe(false);
    expect(bankerDraws(3, 8)).toBe(false); // Banquier 3 : ne tire pas si le Joueur fait 8
    expect(bankerDraws(3, 7)).toBe(true);
    expect(bankerDraws(4, 1)).toBe(false);
    expect(bankerDraws(4, 2)).toBe(true);
    expect(bankerDraws(4, 7)).toBe(true);
    expect(bankerDraws(4, 8)).toBe(false);
    expect(bankerDraws(5, 4)).toBe(true);
    expect(bankerDraws(5, 3)).toBe(false);
    expect(bankerDraws(6, 6)).toBe(true);
    expect(bankerDraws(6, 7)).toBe(true);
    expect(bankerDraws(6, 5)).toBe(false);
    expect(bankerDraws(7, 6)).toBe(false);
    expect(bankerDraws(8, 1)).toBe(false);
  });

  it('ne tire aucune 3e carte sur un naturel (8 ou 9)', () => {
    // Ordre : Joueur 4♠ 4♥ (8), Banquier 9♣ K♦ (9). Le reste du sabot ne doit pas être pioché.
    const shoe = shoeOf(c('4', '♠'), c('4', '♥'), c('9', '♣'), c('K', '♦'), c('A', '♣'), c('2', '♣'), c('3', '♣'));
    const { round, shoe: left } = playBaccarat(shoe);
    expect(round.natural).toBe(true);
    expect(round.player).toHaveLength(2);
    expect(round.banker).toHaveLength(2);
    expect(round.outcome).toBe('banker');
    expect(left).toHaveLength(3);
  });

  it('paie Joueur 1:1, Banque 0,95:1, Égalité 8:1 et rend les mises sur égalité', () => {
    expect(baccaratPayouts({ player: 100, banker: 0, tie: 0 }, 'player').totalReturned).toBe(200);
    expect(baccaratPayouts({ player: 0, banker: 100, tie: 0 }, 'banker').totalReturned).toBe(195);
    expect(baccaratPayouts({ player: 0, banker: 0, tie: 10 }, 'tie').totalReturned).toBe(90);
    const push = baccaratPayouts({ player: 100, banker: 100, tie: 0 }, 'tie');
    expect(push.lines.find((l) => l.bet === 'player')?.returned).toBe(100);
    expect(push.lines.find((l) => l.bet === 'banker')?.returned).toBe(100);
    expect(push.net).toBe(0);
    // Égalité avec pari sur l'Égalité : 8:1 payé, Joueur et Banque rendus.
    const tieWin = baccaratPayouts({ player: 100, banker: 100, tie: 10 }, 'tie');
    expect(tieWin.lines.find((l) => l.bet === 'tie')?.returned).toBe(90);
    expect(tieWin.net).toBe(80);
  });
});

describe('Phase 36 — craps : Pass, Come, cotes et 12 qui annule', () => {
  it('Pass Line : 7 au come-out gagne 1:1, puis le point doit être répété avant un 7', () => {
    const bets = { ...emptyCrapsBets(), pass: 10 };
    const comeOut = resolveCrapsRoll('comeout', null, bets, [3, 4]);
    expect(comeOut.phaseAfter).toBe('comeout');
    expect(comeOut.totalReturned).toBe(20);
    const establish = resolveCrapsRoll('comeout', null, bets, [2, 2]); // point 4
    expect(establish.phaseAfter).toBe('point');
    expect(establish.pointAfter).toBe(4);
    expect(establish.betsAfter.pass).toBe(10);
    const win = resolveCrapsRoll('point', 4, establish.betsAfter, [1, 3]);
    expect(win.phaseAfter).toBe('comeout');
    expect(win.pointMade).toBe(true);
    expect(win.totalReturned).toBe(20);
    const lose = resolveCrapsRoll('point', 4, establish.betsAfter, [3, 4]);
    expect(lose.sevenOut).toBe(true);
    expect(lose.totalReturned).toBe(0);
  });

  it('Don’t Pass : 12 au come-out annule la mise, 2 ou 3 gagnent', () => {
    const bets = { ...emptyCrapsBets(), dontPass: 10 };
    const push = resolveCrapsRoll('comeout', null, bets, [6, 6]);
    expect(push.lines[0]).toMatchObject({ key: 'dontPass', result: 'push', returned: 10, net: 0 });
    const win = resolveCrapsRoll('comeout', null, bets, [1, 2]);
    expect(win.lines[0]).toMatchObject({ key: 'dontPass', result: 'win', returned: 20 });
    expect(win.betsAfter.dontPass).toBe(0);
  });

  it('Come : se règle comme Pass au lancer suivant, puis voyage sur son numéro', () => {
    const bets = { ...emptyCrapsBets(), pass: 10, come: 10 };
    // Point établi sur 4 par un lancer précédent (sans mise Come).
    const start = resolveCrapsRoll('comeout', null, { ...emptyCrapsBets(), pass: 10 }, [2, 2]);
    const travel = resolveCrapsRoll('point', 4, { ...start.betsAfter, come: 10 }, [5, 3]); // total 8
    expect(travel.total).toBe(8);
    expect(travel.betsAfter.come).toBe(0);
    expect(travel.betsAfter.comePoints).toEqual([{ point: 8, amount: 10 }]);
    expect(travel.totalReturned).toBe(0);
    const win = resolveCrapsRoll('point', 4, travel.betsAfter, [4, 4]); // 8 répété
    const comeLine = win.lines.find((l) => l.key === 'comePoint');
    expect(comeLine).toMatchObject({ bet: 10, returned: 20, result: 'win' });
    expect(win.betsAfter.comePoints).toHaveLength(0);
    expect(win.betsAfter.pass).toBe(10); // la mise Pass attend toujours son point 4
    expect(bets.come).toBe(10); // fonction pure : l'entrée n'est pas modifiée
  });

  it('Don’t Come : 12 annule, 7 ou 11 perdent, puis gagne sur le 7 avant son numéro', () => {
    const start = resolveCrapsRoll('comeout', null, emptyCrapsBets(), [2, 2]);
    const push = resolveCrapsRoll('point', 4, { ...start.betsAfter, dontCome: 10 }, [6, 6]);
    expect(push.lines[0]).toMatchObject({ key: 'dontCome', result: 'push', returned: 10 });
    const lose = resolveCrapsRoll('point', 4, { ...start.betsAfter, dontCome: 10 }, [5, 6]);
    expect(lose.lines[0]).toMatchObject({ key: 'dontCome', result: 'lose', returned: 0 });
    const travel = resolveCrapsRoll('point', 4, { ...start.betsAfter, dontCome: 10 }, [2, 4]); // 6
    expect(travel.betsAfter.dontComePoints).toEqual([{ point: 6, amount: 10 }]);
    const win = resolveCrapsRoll('point', 4, travel.betsAfter, [3, 4]); // 7-out
    expect(win.lines.find((l) => l.key === 'dontComePoint')).toMatchObject({ bet: 10, returned: 20, result: 'win' });
  });

  it('cotes Pass/Don’t aux cotes réelles et Place 6/8 à 7:6', () => {
    const point5 = { ...emptyCrapsBets(), pass: 10, oddsPass: 20 };
    const win5 = resolveCrapsRoll('point', 5, point5, [2, 3]);
    expect(win5.lines.find((l) => l.key === 'pass')?.returned).toBe(20);
    expect(win5.lines.find((l) => l.key === 'oddsPass')?.returned).toBe(20 + 30); // 3:2
    const dont = { ...emptyCrapsBets(), dontPass: 10, oddsDont: 60 };
    const winDont = resolveCrapsRoll('point', 8, dont, [3, 4]);
    expect(winDont.lines.find((l) => l.key === 'dontPass')?.returned).toBe(20);
    expect(winDont.lines.find((l) => l.key === 'oddsDont')?.returned).toBe(60 + 50); // 5:6
    const place = { ...emptyCrapsBets(), place6: 60, place8: 60 };
    const winPlace = resolveCrapsRoll('point', 5, place, [3, 3]);
    expect(winPlace.lines.find((l) => l.key === 'place6')).toMatchObject({ bet: 60, returned: 130, net: 70 });
    expect(winPlace.betsAfter.place8).toBe(60);
    expect(crapsAtRisk({ ...emptyCrapsBets(), pass: 10, comePoints: [{ point: 8, amount: 20 }] })).toBe(30);
  });
});

describe('Phase 36 — machines : lignes et rouleaux cohérents', () => {
  it('chaque machine a des lignes valides (autant de cases que de rouleaux, rangées existantes)', () => {
    expect(SLOT_MACHINE_LIST.length).toBeGreaterThanOrEqual(10);
    for (const config of SLOT_MACHINE_LIST) {
      expect(validateConfig(config), `config ${config.id}`).toBeNull();
      expect(config.paylines.length).toBeGreaterThanOrEqual(5);
      const symbols = new Set(config.symbols.map((s) => s.id));
      for (const line of config.paylines) {
        expect(line.rows, `${config.id}/${line.id}`).toHaveLength(config.reels);
        for (const row of line.rows) {
          expect(Number.isInteger(row)).toBe(true);
          expect(row).toBeGreaterThanOrEqual(0);
          expect(row).toBeLessThan(config.rows);
        }
      }
      for (const entry of config.paytable) {
        expect(symbols.has(entry.symbol), `${config.id} paytable ${entry.symbol}`).toBe(true);
        expect(entry.count).toBeLessThanOrEqual(config.reels);
      }
    }
  });
});

describe('Phase 36 — poker : bouton Tapis actif seulement s’il a un effet', () => {
  it('active Tapis pour suivre ou relancer, le désactive quand parler sans relance possible', () => {
    // Tapis pour suivre : rien à relancer, il reste utile.
    expect(canGoAllIn({ canAllIn: true, canCheck: false, canRaise: false })).toBe(true);
    // Rien à suivre mais relance possible : tapis = relance à tout le tapis.
    expect(canGoAllIn({ canAllIn: true, canCheck: true, canRaise: true })).toBe(true);
    // Rien à suivre et plafond atteint : l’action serait refusée, le bouton est désactivé.
    expect(canGoAllIn({ canAllIn: true, canCheck: true, canRaise: false })).toBe(false);
    // Plus de jetons : rien à faire.
    expect(canGoAllIn({ canAllIn: false, canCheck: false, canRaise: false })).toBe(false);
  });
});

describe('Phase 36 — vue de table : 3D par défaut, 2D en secours', () => {
  it('choisit la vue 3D sur écran large, la 2D sur petit écran ou si l’option est enregistrée', () => {
    expect(TABLE_VIEW_KEY).toBe('royale-casino:v2:table-view');
    expect(preferredTableView(null, TABLE_VIEW_MIN_WIDTH)).toBe('3d');
    expect(preferredTableView(null, 1280)).toBe('3d');
    expect(preferredTableView(null, TABLE_VIEW_MIN_WIDTH - 1)).toBe('2d');
    expect(preferredTableView(null, 390)).toBe('2d');
    expect(preferredTableView('2d', 1920)).toBe('2d');
    expect(preferredTableView('3d', 390)).toBe('3d');
    expect(preferredTableView('n’importe quoi', 1024)).toBe('3d');
  });
});
