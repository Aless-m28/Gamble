import { beforeEach, describe, expect, it } from 'vitest';
import { useWallet } from '../../economy/walletStore';
import { usePolish } from '../../polish/polishStore';
import { createRng } from '../../slots/rng';
import { settleThreeCard } from '../threeCardPoker';
import { settleLetItRide } from '../letItRide';
import { setStudRng, studAdvice, studRenderState, useStudTableStore } from '../stud/studTableStore';

const balance = () => useWallet.getState().balance;

beforeEach(() => {
  usePolish.setState({ demo: { ...usePolish.getState().demo, active: false } });
  useWallet.setState({ balance: 10_000 });
  useStudTableStore.getState().leave();
  setStudRng(createRng(4801));
});

describe('Phase 48 — Le Stud : Three Card Poker et Let It Ride branchés sur les moteurs de l’étape 1', () => {
  it('Three Card Poker : Ante + Pair Plus, Play puis règlement identique au moteur', () => {
    const store = useStudTableStore.getState();
    store.enter('threecard', 'stud-threecard-1');
    useStudTableStore.getState().clearBets();
    useStudTableStore.getState().setChip(25);
    useStudTableStore.getState().addBet('ante');
    useStudTableStore.getState().addBet('ante');
    useStudTableStore.getState().addBet('pairPlus');
    const ante = useStudTableStore.getState().ante;
    const pairPlus = useStudTableStore.getState().pairPlus;
    expect(ante).toBe(50);
    expect(pairPlus).toBe(25);
    const start = balance();
    useStudTableStore.getState().deal();
    expect(balance()).toBe(start - ante - pairPlus);
    const s = useStudTableStore.getState();
    expect(s.stage).toBe('decision');
    expect(s.playerCards).toHaveLength(3);
    expect(s.dealerCards).toHaveLength(3);
    expect(s.dealerRevealed).toBe(0);
    expect(s.dealerCards).toHaveLength(3);
    // Le rendu 3D reçoit cartes, mises et croupier masqué.
    const render = studRenderState(s)!;
    expect(render.dealerRevealed).toBe(0);
    expect(render.playerCards).toHaveLength(3);
    expect(render.ante).toBe(ante);
    expect(['play', 'fold']).toContain(studAdvice(s));
    const expected = settleThreeCard('play', s.playerCards, s.dealerCards, { ante, pairPlus });
    useStudTableStore.getState().playThreeCard();
    const after = useStudTableStore.getState();
    expect(after.stage).toBe('result');
    expect(after.dealerRevealed).toBe(3);
    expect(after.settled).toEqual(expected);
    // Play = Ante débité en plus, puis retour total crédité.
    expect(balance()).toBe(start - ante - pairPlus - ante + expected.returned);
    expect(studAdvice(after)).toBe('');
  });

  it('Three Card Poker : Fold perd l’Ante et règle le Pair Plus sur la main du joueur', () => {
    useStudTableStore.getState().enter('threecard', 'stud-threecard-1');
    useStudTableStore.getState().setChip(25);
    useStudTableStore.getState().addBet('ante');
    useStudTableStore.getState().addBet('pairPlus');
    const start = balance();
    useStudTableStore.getState().deal();
    const s = useStudTableStore.getState();
    const expected = settleThreeCard('fold', s.playerCards, s.dealerCards, { ante: s.ante, pairPlus: s.pairPlus });
    useStudTableStore.getState().foldThreeCard();
    const after = useStudTableStore.getState();
    expect(after.stage).toBe('result');
    expect(after.settled).toEqual(expected);
    expect(balance()).toBe(start - s.ante - s.pairPlus + expected.returned);
    expect(expected.wagered).toBe(s.ante + s.pairPlus);
  });

  it('Let It Ride : trois mises égales, deux retraits, remboursements et règlement du moteur', () => {
    useStudTableStore.getState().enter('letitride', 'stud-letitride-1');
    useStudTableStore.getState().setChip(25);
    useStudTableStore.getState().addBet('ante');
    const bet = useStudTableStore.getState().ante;
    expect(bet).toBe(50);
    const start = balance();
    useStudTableStore.getState().deal();
    expect(balance()).toBe(start - bet * 3);
    let s = useStudTableStore.getState();
    expect(s.stage).toBe('decision');
    expect(s.playerCards).toHaveLength(3);
    expect(s.dealerCards).toHaveLength(2);
    expect(s.dealerRevealed).toBe(0);
    expect(['keep2', 'withdraw2']).toContain(studAdvice(s));
    // Retrait de la mise 2 : remboursée, première carte du croupier retournée.
    useStudTableStore.getState().keepSecondBet(false);
    s = useStudTableStore.getState();
    expect(balance()).toBe(start - bet * 2);
    expect(s.stage).toBe('decision2');
    expect(s.dealerRevealed).toBe(1);
    expect(['keep3', 'withdraw3']).toContain(studAdvice(s));
    const expected = settleLetItRide(s.playerCards, s.dealerCards, [bet, bet, bet], { second: false, third: true });
    useStudTableStore.getState().keepThirdBet(true);
    const after = useStudTableStore.getState();
    expect(after.stage).toBe('result');
    expect(after.dealerRevealed).toBe(2);
    expect(after.settled).toEqual(expected);
    expect(expected.wagered).toBe(bet * 2);
    expect(balance()).toBe(start - bet * 3 + bet + expected.returned);
    expect(studRenderState(after)!.stage).toBe('result');
  });

  it('Let It Ride : retirer les mises 2 et 3 ne laisse que la mise 1 en jeu', () => {
    useStudTableStore.getState().enter('letitride', 'stud-letitride-1');
    useStudTableStore.getState().clearBets();
    useStudTableStore.getState().setChip(25);
    useStudTableStore.getState().addBet('ante');
    const bet = useStudTableStore.getState().ante;
    const start = balance();
    useStudTableStore.getState().deal();
    useStudTableStore.getState().keepSecondBet(false);
    const s = useStudTableStore.getState();
    const expected = settleLetItRide(s.playerCards, s.dealerCards, [bet, bet, bet], { second: false, third: false });
    useStudTableStore.getState().keepThirdBet(false);
    expect(useStudTableStore.getState().settled).toEqual(expected);
    expect(expected.wagered).toBe(bet);
    expect(balance()).toBe(start - bet + expected.returned);
  });

  it('refuse de distribuer sans mise ou sans solde suffisant, et ne touche pas l’existant', () => {
    useStudTableStore.getState().enter('threecard', 'stud-threecard-1');
    useStudTableStore.getState().clearBets();
    const start = balance();
    useStudTableStore.getState().deal();
    expect(useStudTableStore.getState().stage).toBe('betting');
    expect(useStudTableStore.getState().notice).toMatch(/au moins/i);
    expect(balance()).toBe(start);
    useStudTableStore.getState().setChip(25);
    useStudTableStore.getState().addBet('ante');
    useWallet.setState({ balance: 5 });
    useStudTableStore.getState().deal();
    expect(useStudTableStore.getState().stage).toBe('betting');
    expect(useStudTableStore.getState().notice).toMatch(/insuffisant/i);
    expect(balance()).toBe(5);
  });
});
