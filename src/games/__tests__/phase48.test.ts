import { beforeEach, describe, expect, it } from 'vitest';
import { useWallet } from '../../economy/walletStore';
import { usePolish } from '../../polish/polishStore';
import { createRng } from '../../slots/rng';
import { settleThreeCard } from '../threeCardPoker';
import { settleLetItRide } from '../letItRide';
import { setStudRng, studAdvice, studRenderState, useStudTableStore } from '../stud/studTableStore';
import { achievementDef } from '../../progression/catalog';
import { defaultProfile } from '../../progression/engine';
import { useProfile } from '../../progression/profileStore';
import { getStudCounters, resetStudCounters } from '../stud/studCareer';
import { QUICK_HELP } from '../../ui/table/tableHelp';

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

describe('Phase 48 — Le Stud : aide des tables et succès', () => {
  it('aide rapide des deux tables : règles, tables de paiement, stratégie simple et raccourcis', () => {
    const tc = QUICK_HELP.threecard;
    expect(tc.titleFr).toContain('Three Card Poker');
    expect(tc.rulesFr.join(' ')).toContain('Dame-6-4');
    expect(tc.rulesFr.join(' ')).toContain('5-4-1');
    expect(tc.rulesFr.join(' ')).toContain('Pair Plus optionnel : paire 1:1');
    expect(tc.rulesEn.join(' ')).toContain('Queen-6-4');
    expect(tc.shortcuts.map((s) => s.keys[0])).toEqual(expect.arrayContaining(['Espace', 'F']));
    const lir = QUICK_HELP.letitride;
    expect(lir.titleFr).toContain('Let It Ride');
    expect(lir.rulesFr.join(' ')).toContain('quinte flush royale 1000:1');
    expect(lir.rulesFr.join(' ')).toContain('retirer la mise 2');
    expect(lir.rulesFr.join(' ')).toContain('retirer la mise 3');
    expect(lir.rulesEn.join(' ')).toContain('royal flush 1000:1');
    expect(lir.shortcuts.length).toBeGreaterThanOrEqual(3);
  });

  it('succès Stud : quinte flush royale au Let It Ride et paire de 10 ou moins gagnante au Three Card Poker', () => {
    expect(achievementDef('ach-p48-stud-royal-flush')?.progress).toBeTypeOf('function');
    expect(achievementDef('ach-p48-stud-low-pair')?.progress).toBeTypeOf('function');
    useProfile.setState({ profile: defaultProfile('Test'), demoProfile: defaultProfile('Test'), toasts: [] });
    resetStudCounters();

    // Three Card Poker : paire de 10 gagnante, puis le succès se débloque vraiment.
    useStudTableStore.setState({
      game: 'threecard',
      tableId: 'stud-threecard-1',
      stage: 'decision',
      ante: 25,
      pairPlus: 0,
      playerCards: [{ rank: '10', suit: '♥' }, { rank: '10', suit: '♣' }, { rank: '2', suit: '♦' }],
      dealerCards: [{ rank: 'K', suit: '♠' }, { rank: '9', suit: '♦' }, { rank: '4', suit: '♣' }],
    });
    useWallet.setState({ balance: 10_000 });
    useStudTableStore.getState().playThreeCard();
    expect((useStudTableStore.getState().settled as { result?: string } | null)?.result).toBe('win');
    expect(getStudCounters().lowPairWins).toBe(1);
    expect(useProfile.getState().profile.achievements['ach-p48-stud-low-pair']).toBeDefined();

    // Let It Ride : quinte flush royale A-K-Q / J-10 de pique.
    useStudTableStore.setState({
      game: 'letitride',
      tableId: 'stud-letitride-1',
      stage: 'decision2',
      ante: 25,
      pairPlus: 0,
      keepSecond: true,
      playerCards: [{ rank: 'A', suit: '♠' }, { rank: 'K', suit: '♠' }, { rank: 'Q', suit: '♠' }],
      dealerCards: [{ rank: 'J', suit: '♠' }, { rank: '10', suit: '♠' }],
      dealerRevealed: 1,
    });
    useWallet.setState({ balance: 10_000 });
    useStudTableStore.getState().keepThirdBet(true);
    expect(useStudTableStore.getState().settled?.net).toBeGreaterThan(0);
    expect(getStudCounters().royalFlushes).toBe(1);
    expect(useProfile.getState().profile.achievements['ach-p48-stud-royal-flush']).toBeDefined();
    // Les succès s'affichent dans la liste existante (définitions présentes).
    expect(useProfile.getState().toasts.some((t) => t.kind === 'achievement' && t.text.includes('Quinte flush royale'))).toBe(true);
  });
});
