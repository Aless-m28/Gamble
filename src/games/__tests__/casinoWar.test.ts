import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import type { Card, Rank, Suit } from '../poker';
import {
  CASINO_WAR_DECKS,
  CASINO_WAR_TIE_PAYOUT,
  compareCasinoWarCards,
  createCasinoWarShoe,
  goToWarCasinoWar,
  measureCasinoWarRtp,
  playCasinoWar,
  settleCasinoWar,
  startCasinoWarRound,
  surrenderCasinoWar,
  type CasinoWarOrder,
  type CasinoWarState,
} from '../casinoWar';

const c = (rank: Rank, suit: Suit): Card => ({ rank, suit });

const orderDelta = (orders: readonly CasinoWarOrder[]): number =>
  orders.reduce((sum, o) => sum + (o.kind === 'credit' ? o.amount : -o.amount), 0);

/** Cherche une graine reproductible dont la manche vérifie le prédicat. */
function findSeed(
  predicate: (state: CasinoWarState) => boolean,
  options: { ante: number; tieBet?: number; balance: number },
): { seed: number; state: CasinoWarState; orders: CasinoWarOrder[] } {
  for (let seed = 1; seed < 10_000; seed++) {
    const started = startCasinoWarRound(createRng(seed), options);
    if (started.ok && predicate(started.state)) {
      return { seed, state: started.state, orders: started.orders };
    }
  }
  throw new Error('aucune graine trouvée');
}

describe('Casino War — sabot, comparaison et règlement pur', () => {
  it('sabot de 6 jeux (312 cartes) reproductible, avec 24 cartes de chaque rang', () => {
    expect(CASINO_WAR_DECKS).toBe(6);
    expect(CASINO_WAR_TIE_PAYOUT).toBe(10);
    const a = createCasinoWarShoe(createRng(777));
    const b = createCasinoWarShoe(createRng(777));
    expect(a).toHaveLength(312);
    expect(a).toEqual(b);
    expect(createCasinoWarShoe(createRng(778))).not.toEqual(a);
    const counts = new Map<Rank, number>();
    const suitCounts = new Map<Suit, number>();
    for (const card of a) {
      counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
      suitCounts.set(card.suit, (suitCounts.get(card.suit) ?? 0) + 1);
    }
    for (const n of counts.values()) expect(n).toBe(24);
    for (const n of suitCounts.values()) expect(n).toBe(78);
    expect(createCasinoWarShoe(createRng(1), 1)).toHaveLength(52);
    expect(() => createCasinoWarShoe(createRng(1), 0)).toThrow();
    expect(() => createCasinoWarShoe(createRng(1), 9)).toThrow();
  });

  it('compare les rangs, As fort, les couleurs ne comptent pas', () => {
    expect(compareCasinoWarCards(c('A', '♠'), c('K', '♥'))).toBe('win');
    expect(compareCasinoWarCards(c('10', '♠'), c('J', '♣'))).toBe('lose');
    expect(compareCasinoWarCards(c('2', '♠'), c('2', '♥'))).toBe('tie');
    expect(compareCasinoWarCards(c('A', '♠'), c('A', '♦'))).toBe('tie');
  });

  it('première carte plus haute : gain 1:1, plus basse : mise perdue, pari d’égalité perdu', () => {
    const win = settleCasinoWar([c('K', '♠')], [c('Q', '♥')], { ante: 10 }, 'none');
    expect(win.path).toBe('first');
    expect(win.firstResult).toBe('win');
    expect(win.result).toBe('win');
    expect(win.warBet).toBe(0);
    expect(win.wagered).toBe(10);
    expect(win.returned).toBe(20);
    expect(win.net).toBe(10);

    const lose = settleCasinoWar([c('5', '♠')], [c('9', '♥')], { ante: 10, tieBet: 5 }, 'none');
    expect(lose.result).toBe('lose');
    expect(lose.tieBetWon).toBe(false);
    expect(lose.tieBetReturned).toBe(0);
    expect(lose.wagered).toBe(15);
    expect(lose.returned).toBe(0);
    expect(lose.net).toBe(-15);
    expect(lose.mainNet).toBe(-10);
    expect(lose.tieBetNet).toBe(-5);
  });

  it('Abandon sur égalité : moitié de la mise récupérée (arrondie au RC inférieur si la mise est impaire)', () => {
    const s = settleCasinoWar([c('A', '♠')], [c('A', '♥')], { ante: 10 }, 'surrender');
    expect(s.path).toBe('surrender');
    expect(s.firstResult).toBe('tie');
    expect(s.result).toBe('surrender');
    expect(s.mainWagered).toBe(10);
    expect(s.mainReturned).toBe(5);
    expect(s.returned).toBe(5);
    expect(s.net).toBe(-5);

    const odd = settleCasinoWar([c('A', '♠')], [c('A', '♥')], { ante: 5 }, 'surrender');
    expect(odd.mainReturned).toBe(2);
    expect(odd.net).toBe(-3);
  });

  it('pari d’égalité 10:1 : payé sur la première égalité, que le joueur abandonne ou bataille', () => {
    const surrender = settleCasinoWar([c('A', '♠')], [c('A', '♥')], { ante: 10, tieBet: 5 }, 'surrender');
    expect(surrender.tieBetWon).toBe(true);
    expect(surrender.tieBetReturned).toBe(5 * 11);
    expect(surrender.returned).toBe(5 + 55);
    expect(surrender.wagered).toBe(15);
    expect(surrender.net).toBe(45);
    expect(surrender.tieBetNet).toBe(50);

    const war = settleCasinoWar(
      [c('A', '♠'), c('K', '♣')],
      [c('A', '♥'), c('Q', '♦')],
      { ante: 10, tieBet: 5 },
      'war',
    );
    expect(war.tieBetWon).toBe(true);
    expect(war.tieBetReturned).toBe(55);
    expect(war.mainReturned).toBe(30);
    expect(war.returned).toBe(85);
    expect(war.wagered).toBe(10 + 10 + 5);
    expect(war.net).toBe(60);
  });

  it('Bataille gagnée : l’Ante est rendu (push) et la relance paie 1:1 ; seconde égalité = victoire', () => {
    const win = settleCasinoWar(
      [c('A', '♠'), c('K', '♣')],
      [c('A', '♥'), c('Q', '♦')],
      { ante: 10 },
      'war',
    );
    expect(win.path).toBe('war');
    expect(win.firstResult).toBe('tie');
    expect(win.warResult).toBe('win');
    expect(win.result).toBe('win');
    expect(win.warBet).toBe(10);
    expect(win.mainWagered).toBe(20);
    expect(win.mainReturned).toBe(30);
    expect(win.returned).toBe(30);
    expect(win.net).toBe(10);
    expect(win.mainNet).toBe(10);

    // Seconde égalité (règle standard sans bonus) : la relance paie 1:1 et l'Ante est rendu.
    const secondTie = settleCasinoWar(
      [c('A', '♠'), c('K', '♣')],
      [c('A', '♥'), c('K', '♦')],
      { ante: 10 },
      'war',
    );
    expect(secondTie.warResult).toBe('win');
    expect(secondTie.result).toBe('win');
    expect(secondTie.mainReturned).toBe(30);
    expect(secondTie.net).toBe(10);
  });

  it('Bataille perdue : les deux mises (Ante + relance) sont perdues', () => {
    const s = settleCasinoWar(
      [c('A', '♠'), c('5', '♣')],
      [c('A', '♥'), c('9', '♦')],
      { ante: 10 },
      'war',
    );
    expect(s.path).toBe('war');
    expect(s.warResult).toBe('lose');
    expect(s.result).toBe('lose');
    expect(s.warBet).toBe(10);
    expect(s.mainWagered).toBe(20);
    expect(s.mainReturned).toBe(0);
    expect(s.returned).toBe(0);
    expect(s.net).toBe(-20);
  });

  it('règles de cohérence : décision interdite sans égalité, bataille sans seconde carte, égalité sans décision', () => {
    expect(() => settleCasinoWar([c('K', '♠')], [c('Q', '♥')], { ante: 10 }, 'war')).toThrow();
    expect(() => settleCasinoWar([c('K', '♠')], [c('Q', '♥')], { ante: 10 }, 'surrender')).toThrow();
    expect(() => settleCasinoWar([c('A', '♠')], [c('A', '♥')], { ante: 10 }, 'none')).toThrow();
    expect(() => settleCasinoWar([c('A', '♠')], [c('A', '♥')], { ante: 10 }, 'war')).toThrow();
    expect(() => settleCasinoWar([], [c('A', '♥')], { ante: 10 }, 'none')).toThrow();
  });
});

describe('Casino War — tour de jeu, ordres et solde', () => {
  it('manche sans égalité : débit de la mise (et du pari d’égalité), règlement immédiat et crédit', () => {
    const found = findSeed((s) => s.stage === 'settled', { ante: 10, balance: 100 });
    const started = startCasinoWarRound(createRng(found.seed), { ante: 10, balance: 100 });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const state = started.state;
    expect(state.stage).toBe('settled');
    expect(state.decision).toBe('none');
    expect(state.playerCards).toHaveLength(1);
    expect(state.dealerCards).toHaveLength(1);
    expect(state.settlement).toEqual(
      settleCasinoWar(state.playerCards, state.dealerCards, { ante: 10, tieBet: 0 }, 'none'),
    );
    expect(started.orders[0]).toEqual({ kind: 'debit', amount: 10, reason: 'ante', label: 'Casino War · mise' });
    expect(state.balance).toBe(100 + orderDelta(started.orders));
    const credits = started.orders.filter((o) => o.kind === 'credit');
    const s = state.settlement!;
    expect(credits).toEqual(
      s.mainReturned > 0
        ? [{ kind: 'credit', amount: s.mainReturned, reason: 'payout', label: 'Casino War · gains' }]
        : [],
    );
    // Aucune décision possible sur une manche déjà réglée.
    expect(surrenderCasinoWar(state)).toEqual({ ok: false, error: 'action-impossible' });
    expect(goToWarCasinoWar(state)).toEqual({ ok: false, error: 'action-impossible' });
  });

  it('égalité : la manche attend la décision ; Abandon crédite la moitié de la mise et le pari d’égalité', () => {
    const found = findSeed((s) => s.stage === 'tie', { ante: 10, tieBet: 5, balance: 100 });
    const started = startCasinoWarRound(createRng(found.seed), { ante: 10, tieBet: 5, balance: 100 });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const state = started.state;
    expect(state.stage).toBe('tie');
    expect(state.decision).toBe('none');
    expect(state.settlement).toBeNull();
    expect(state.balance).toBe(85); // 100 - Ante 10 - pari d'égalité 5
    expect(started.orders).toEqual([
      { kind: 'debit', amount: 10, reason: 'ante', label: 'Casino War · mise' },
      { kind: 'debit', amount: 5, reason: 'tie-bet', label: 'Casino War · pari d’égalité' },
    ]);

    const surrendered = surrenderCasinoWar(state);
    expect(surrendered.ok).toBe(true);
    if (!surrendered.ok) return;
    const s = surrendered.state.settlement!;
    expect(s.path).toBe('surrender');
    expect(s.mainReturned).toBe(5);
    expect(s.tieBetReturned).toBe(55);
    expect(surrendered.orders).toEqual([
      { kind: 'credit', amount: 5, reason: 'payout', label: 'Casino War · abandon (moitié de la mise)' },
      { kind: 'credit', amount: 55, reason: 'tie-bet', label: 'Casino War · pari d’égalité gagnant' },
    ]);
    expect(surrendered.state.balance).toBe(85 + 60);
    expect(surrendered.state.decision).toBe('surrender');
    expect(surrendered.state.stage).toBe('settled');
    // L'état d'origine n'est pas modifié.
    expect(state.stage).toBe('tie');
    expect(state.balance).toBe(85);
  });

  it('égalité : Bataille débite une mise égale à l’Ante, brûle 3 cartes et règle sur les secondes cartes', () => {
    const found = findSeed((s) => s.stage === 'tie', { ante: 10, balance: 100 });
    const started = startCasinoWarRound(createRng(found.seed), { ante: 10, balance: 100 });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const state = started.state;
    const shoeBefore = state.shoe.slice();

    const war = goToWarCasinoWar(state);
    expect(war.ok).toBe(true);
    if (!war.ok) return;
    const next = war.state;
    expect(next.stage).toBe('settled');
    expect(next.decision).toBe('war');
    expect(next.warBet).toBe(10);
    expect(next.playerCards).toHaveLength(2);
    expect(next.dealerCards).toHaveLength(2);
    // 2 cartes distribuées + 3 brûlées + 2 cartes de bataille = 7 cartes du sabot.
    expect(next.shoe).toHaveLength(shoeBefore.length - 5);
    expect(next.playerCards[1]).toEqual(shoeBefore[3]);
    expect(next.dealerCards[1]).toEqual(shoeBefore[4]);
    expect(next.settlement).toEqual(
      settleCasinoWar(next.playerCards, next.dealerCards, { ante: 10, tieBet: 0 }, 'war'),
    );
    expect(war.orders[0]).toEqual({ kind: 'debit', amount: 10, reason: 'war', label: 'Casino War · bataille' });
    const s = next.settlement!;
    if (s.mainReturned > 0) {
      expect(war.orders[1]).toEqual({ kind: 'credit', amount: s.mainReturned, reason: 'payout', label: 'Casino War · gains' });
    } else {
      expect(war.orders).toHaveLength(1);
    }
    expect(next.balance).toBe(90 - 10 + s.returned);
    expect(next.balance).toBe(100 + orderDelta(started.orders) + orderDelta(war.orders));
    // L'état d'origine n'est pas modifié.
    expect(state.stage).toBe('tie');
    expect(state.playerCards).toHaveLength(1);
  });

  it('bataille impossible faute de solde : refus sans toucher au solde ni à l’état, l’Abandon reste possible', () => {
    const found = findSeed((s) => s.stage === 'tie', { ante: 10, balance: 10 });
    const started = startCasinoWarRound(createRng(found.seed), { ante: 10, balance: 10 });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const state = started.state;
    expect(state.balance).toBe(0);
    const before = JSON.stringify(state);
    expect(goToWarCasinoWar(state)).toEqual({ ok: false, error: 'solde-insuffisant' });
    expect(JSON.stringify(state)).toBe(before);
    expect(state.stage).toBe('tie');
    // L'Abandon ne demande aucun débit supplémentaire.
    const surrendered = surrenderCasinoWar(state);
    expect(surrendered.ok).toBe(true);
    if (!surrendered.ok) return;
    expect(surrendered.orders).toEqual([
      { kind: 'credit', amount: 5, reason: 'payout', label: 'Casino War · abandon (moitié de la mise)' },
    ]);
    expect(surrendered.state.balance).toBe(5);
  });

  it('mises invalides ou solde insuffisant à la distribution : refus, aucun ordre émis', () => {
    expect(startCasinoWarRound(createRng(1), { ante: 0, balance: 100 })).toEqual({ ok: false, error: 'mise-invalide' });
    expect(startCasinoWarRound(createRng(1), { ante: 2.5, balance: 100 })).toEqual({ ok: false, error: 'mise-invalide' });
    expect(startCasinoWarRound(createRng(1), { ante: 10, tieBet: -1, balance: 100 })).toEqual({ ok: false, error: 'mise-invalide' });
    expect(startCasinoWarRound(createRng(1), { ante: 10, tieBet: 1.5, balance: 100 })).toEqual({ ok: false, error: 'mise-invalide' });
    expect(startCasinoWarRound(createRng(1), { ante: 10, tieBet: 0, balance: 9 })).toEqual({ ok: false, error: 'solde-insuffisant' });
    expect(startCasinoWarRound(createRng(1), { ante: 10, tieBet: 5, balance: 14 })).toEqual({ ok: false, error: 'solde-insuffisant' });
    expect(startCasinoWarRound(createRng(1), { ante: 10, decks: 0, balance: 100 })).toEqual({ ok: false, error: 'mise-invalide' });
  });
});

describe('Casino War — simulation et RTP', () => {
  it('joue des manches complètes (stratégie optimale : toujours la bataille) avec des ordres cohérents', () => {
    const rng = createRng(314);
    let ties = 0;
    let nonTies = 0;
    for (let i = 0; i < 300; i++) {
      const r = playCasinoWar(rng);
      expect(r.playerCards.length).toBeGreaterThanOrEqual(1);
      expect(r.dealerCards.length).toBeGreaterThanOrEqual(1);
      expect(r.playerCards.length).toBe(r.dealerCards.length);
      if (r.decision === 'none') {
        nonTies++;
        expect(r.playerCards).toHaveLength(1);
      } else {
        ties++;
        expect(r.decision).toBe('war');
        expect(r.playerCards).toHaveLength(2);
      }
      expect(r.settlement.wagered).toBeGreaterThanOrEqual(1);
      expect(orderDelta(r.orders)).toBe(r.settlement.returned - r.settlement.wagered);
      // Rejeu déterministe : mêmes cartes, même paiement.
      const replay = settleCasinoWar(r.playerCards, r.dealerCards, { ante: 1 }, r.decision);
      expect(replay).toEqual(r.settlement);
    }
    expect(ties).toBeGreaterThan(0);
    expect(nonTies).toBeGreaterThan(0);
  });

  it('RTP mesuré sur 100 000 donnes : ~97,1 % sur la mise principale (option d’abandon, stratégie optimale), ~81,35 % pour le pari d’égalité', () => {
    const r = measureCasinoWarRtp(createRng(4810), 100_000);
    expect(r.hands).toBe(100_000);
    expect(r.surrenders).toBe(0);
    expect(r.wars).toBe(r.firstTies);
    expect(r.warWins + r.warLosses).toBe(r.wars);
    // 6 jeux, bataille toujours gagnante sur égalité : avantage maison 2,88 % → RTP ≈ 97,12 %.
    expect(r.rtp).toBeGreaterThan(96.4);
    expect(r.rtp).toBeLessThan(97.8);
    // Pari d'égalité 10:1 : 11 × 23/311 = 81,35 %, avantage maison 18,65 %.
    expect(r.tieBet.wagered).toBe(100_000);
    expect(r.tieBet.rtp).toBeGreaterThan(79);
    expect(r.tieBet.rtp).toBeLessThan(83.5);
    // eslint-disable-next-line no-console
    console.info(
      `[Le Cercle] RTP Casino War 100k = ${r.rtp.toFixed(2)} % sur la mise principale (${r.wars} batailles, ${r.warWins} gagnées / ${r.warLosses} perdues) · pari d’égalité ${r.tieBet.rtp.toFixed(2)} % (${r.tieBet.wins} gains)`,
    );
  }, 30_000);

  it('option d’abandon systématique : RTP mesuré ≈ 96,3 % (la bataille reste la stratégie optimale)', () => {
    const r = measureCasinoWarRtp(createRng(4811), 100_000, { tieBet: 0, decision: () => 'surrender' });
    expect(r.wars).toBe(0);
    expect(r.surrenders).toBe(r.firstTies);
    expect(r.rtp).toBeGreaterThan(95.7);
    expect(r.rtp).toBeLessThan(96.9);
    // eslint-disable-next-line no-console
    console.info(
      `[Le Cercle] RTP Casino War 100k (abandon systématique) = ${r.rtp.toFixed(2)} % (${r.surrenders} abandons)`,
    );
  }, 30_000);
});
