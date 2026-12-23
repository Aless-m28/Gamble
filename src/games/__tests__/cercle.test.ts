import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWallet } from '../../economy/walletStore';

// Heure fixe hors Défi éclair (pause du cycle des Soirées du Cercle) : une main du
// Cercle ne déclenche pas de récompense de défi pendant ces tests de règles et de solde.
const FIXED_SAFE = new Date(2026, 5, 15, 12, 15, 0).getTime();
beforeAll(() => {
  vi.spyOn(Date, 'now').mockReturnValue(FIXED_SAFE);
});
afterAll(() => {
  vi.restoreAllMocks();
});
import { usePolish } from '../../polish/polishStore';
import { createRng } from '../../slots/rng';
import { createCasinoWarShoe, settleCasinoWar } from '../casinoWar';
import { settleCaribbeanStud } from '../caribbeanStud';
import {
  cercleAdvice,
  cercleRenderState,
  setCercleRng,
  useCercleTableStore,
} from '../cercle/cercleTableStore';
import { QUICK_HELP } from '../../ui/table/tableHelp';
import { achievementDef } from '../../progression/catalog';
import { useProfile } from '../../progression/profileStore';
import {
  getCercleCounters,
  recordCercleHand,
  resetCercleCounters,
} from '../cercle/cercleCareer';

const balance = () => useWallet.getState().balance;
const store = () => useCercleTableStore.getState();

function findWarSeed(kind: 'win' | 'lose' | 'tie'): number {
  const order = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  for (let seed = 1; seed < 5000; seed++) {
    const shoe = createCasinoWarShoe(createRng(seed));
    const a = order.indexOf(shoe[0]!.rank);
    const b = order.indexOf(shoe[1]!.rank);
    const res = a > b ? 'win' : a < b ? 'lose' : 'tie';
    if (res === kind) return seed;
  }
  throw new Error(`aucune graine ${kind}`);
}

beforeEach(() => {
  usePolish.setState({ demo: { ...usePolish.getState().demo, active: false } });
  useWallet.setState({ balance: 10_000 });
  useCercleTableStore.getState().leave();
  useProfile.getState().resetProfile();
  resetCercleCounters();
  // Succès « Membre du Cercle » déjà acquis : ces tests de moteur ne mêlèlent pas les récompenses de succès au solde.
  useProfile.setState((s) => ({
    profile: {
      ...s.profile,
      achievements: { ...s.profile.achievements, 'ach-p51-cercle-member': 1 },
    },
  }));
  setCercleRng(createRng(5101));
});

describe('Étape 2 — Le Cercle : Caribbean Stud et Casino War branchés sur les moteurs de l’étape 1', () => {
  it('Caribbean Stud : Ante, 5 cartes + carte visible du croupier, relance 2× et règlement du moteur', () => {
    store().enter('caribbeanstud', 'cercle-caribbeanstud-1');
    store().clearBets();
    store().setChip(25);
    store().addBet('ante');
    store().addBet('ante');
    const ante = store().ante;
    expect(ante).toBe(50);
    const start = balance();
    store().deal();
    expect(balance()).toBe(start - ante);
    const s = store();
    expect(s.stage).toBe('decision');
    expect(s.playerCards).toHaveLength(5);
    expect(s.dealerCards).toHaveLength(5);
    expect(s.dealerRevealed).toBe(1);
    expect(['raise', 'fold']).toContain(cercleAdvice(s));
    const render = cercleRenderState(s)!;
    expect(render.dealerRevealed).toBe(1);
    expect(render.ante).toBe(ante);
    expect(render.playerCards).toHaveLength(5);
    const expected = settleCaribbeanStud('raise', s.playerCards, s.dealerCards, { ante, raise: ante * 2 });
    store().raise();
    const after = store();
    expect(after.stage).toBe('result');
    expect(after.dealerRevealed).toBe(5);
    expect(after.settled).toEqual(expected);
    expect(balance()).toBe(start - ante - ante * 2 + expected.returned);
    expect(cercleRenderState(after)!.ante).toBe(0);
    expect(cercleAdvice(after)).toBe('');
  });

  it('Caribbean Stud : abandon, Ante perdu et croupier révélé ; solde insuffisant refusé', () => {
    store().enter('caribbeanstud', 'cercle-caribbeanstud-1');
    store().setChip(25);
    store().addBet('ante');
    const ante = store().ante;
    const start = balance();
    store().deal();
    const s = store();
    const expected = settleCaribbeanStud('fold', s.playerCards, s.dealerCards, { ante });
    store().fold();
    const after = store();
    expect(after.stage).toBe('result');
    expect(after.dealerRevealed).toBe(5);
    expect(after.settled).toEqual(expected);
    expect(after.settled?.net).toBe(-ante);
    expect(balance()).toBe(start - ante);

    // Solde insuffisant : aucune distribution, aucun débit.
    useWallet.setState({ balance: 3 });
    store().nextHand();
    store().clearBets();
    store().setChip(5);
    store().addBet('ante');
    store().deal();
    expect(store().stage).toBe('betting');
    expect(store().playerCards).toHaveLength(0);
    expect(balance()).toBe(3);
    expect(store().notice).toContain('Solde insuffisant');
  });

  it('Casino War : carte gagnante payée 1:1, pari d’égalité perdu, règlement du moteur', () => {
    setCercleRng(createRng(findWarSeed('win')));
    store().enter('casinowar', 'cercle-casinowar-1');
    store().clearBets();
    store().setChip(25);
    store().addBet('ante');
    store().addBet('ante');
    const tieChip = (() => {
      store().setChip(5);
      store().addBet('tieBet');
      return store().tieBet;
    })();
    const ante = store().ante;
    expect(ante).toBe(50);
    expect(tieChip).toBe(5);
    const start = balance();
    store().deal();
    const s = store();
    expect(s.stage).toBe('result');
    expect(s.playerCards).toHaveLength(1);
    expect(s.dealerCards).toHaveLength(1);
    expect(s.playerCards[0]!.rank).not.toBe(s.dealerCards[0]!.rank);
    const expected = settleCasinoWar(s.playerCards, s.dealerCards, { ante, tieBet: tieChip }, 'none');
    expect(expected.result).toBe('win');
    expect(s.settled).toEqual(expected);
    expect(balance()).toBe(start - ante - tieChip + expected.returned);
    expect(cercleRenderState(s)!.ante).toBe(0);
  });

  it('Casino War : égalité puis abandon (moitié rendue) et pari d’égalité 10:1 payé', () => {
    setCercleRng(createRng(findWarSeed('tie')));
    store().enter('casinowar', 'cercle-casinowar-1');
    store().clearBets();
    store().setChip(25);
    store().addBet('ante');
    store().setChip(5);
    store().addBet('tieBet');
    const ante = store().ante;
    const tieBet = store().tieBet;
    const start = balance();
    store().deal();
    let s = store();
    expect(s.stage).toBe('tie');
    expect(s.playerCards[0]!.rank).toBe(s.dealerCards[0]!.rank);
    expect(balance()).toBe(start - ante - tieBet);
    expect(cercleRenderState(s)!.ante).toBe(ante);
    expect(cercleAdvice(s)).toBe('war');
    const expected = settleCasinoWar(s.playerCards, s.dealerCards, { ante, tieBet }, 'surrender');
    store().surrender();
    s = store();
    expect(s.stage).toBe('result');
    expect(s.settled).toEqual(expected);
    expect(expected.tieBetWon).toBe(true);
    expect(expected.mainReturned).toBe(Math.floor(ante / 2));
    expect(balance()).toBe(start - ante - tieBet + expected.returned);
  });

  it('Casino War : égalité puis bataille, seconde carte tirée et règlement du moteur', () => {
    setCercleRng(createRng(findWarSeed('tie')));
    store().enter('casinowar', 'cercle-casinowar-1');
    store().clearBets();
    store().setChip(25);
    store().addBet('ante');
    const ante = store().ante;
    const start = balance();
    store().deal();
    expect(store().stage).toBe('tie');
    const tieCardsP = store().playerCards;
    store().goToWar();
    const s = store();
    expect(s.stage).toBe('result');
    expect(s.playerCards).toHaveLength(2);
    expect(s.dealerCards).toHaveLength(2);
    expect(s.playerCards[0]).toEqual(tieCardsP[0]);
    const expected = settleCasinoWar(s.playerCards, s.dealerCards, { ante, tieBet: 0 }, 'war');
    expect(s.settled).toEqual(expected);
    expect(balance()).toBe(start - ante - expected.warBet + expected.returned);
    const render = cercleRenderState(s)!;
    expect(render.dealerRevealed).toBe(2);
    expect(render.ante).toBe(0);
  });

  it('Casino War : solde insuffisant pour la bataille laisse la manche en attente', () => {
    setCercleRng(createRng(findWarSeed('tie')));
    store().enter('casinowar', 'cercle-casinowar-1');
    store().clearBets();
    store().setChip(25);
    store().addBet('ante');
    store().addBet('ante');
    const ante = store().ante;
    // Après l'Ante (50 RC), il reste 10 RC : la bataille (50 RC) est refusée.
    useWallet.setState({ balance: ante + 10 });
    store().deal();
    expect(store().stage).toBe('tie');
    const before = balance();
    store().goToWar();
    expect(store().stage).toBe('tie');
    expect(store().playerCards).toHaveLength(1);
    expect(balance()).toBe(before);
    expect(store().notice).toContain('Solde insuffisant');
  });

  it('manche suivante : retour aux mises sans toucher au solde', () => {
    store().enter('caribbeanstud', 'cercle-caribbeanstud-1');
    store().setChip(25);
    store().addBet('ante');
    store().deal();
    store().fold();
    const before = balance();
    store().nextHand();
    const s = store();
    expect(s.stage).toBe('betting');
    expect(s.playerCards).toHaveLength(0);
    expect(s.dealerCards).toHaveLength(0);
    expect(s.settled).toBeNull();
    expect(s.ante).toBe(50);
    expect(s.tieBet).toBe(0);
    expect(balance()).toBe(before);
  });

  it('aide rapide des deux tables : paiements et stratégie de base', () => {
    const cs = QUICK_HELP.caribbeanstud;
    expect(cs.titleFr).toContain('Caribbean Stud');
    expect(cs.rulesFr.join(' ')).toContain('relance 2×');
    expect(cs.rulesFr.join(' ')).toContain('As-Roi');
    expect(cs.rulesFr.join(' ')).toContain('deux paires 2:1');
    expect(cs.rulesFr.join(' ')).toContain('quinte flush 50:1');
    expect(cs.rulesFr.join(' ')).toContain('royale 100:1');
    expect(cs.rulesFr.join(' ')).toContain('relancer avec une paire ou mieux');
    expect(cs.rulesFr.join(' ')).toContain('abandonner');
    expect(cs.shortcuts.map((s) => s.keys[0])).toEqual(expect.arrayContaining(['Espace', 'F']));

    const war = QUICK_HELP.casinowar;
    expect(war.titleFr).toContain('Casino War');
    expect(war.rulesFr.join(' ')).toContain('moitié');
    expect(war.rulesFr.join(' ')).toContain('Bataille');
    expect(war.rulesFr.join(' ')).toContain('10:1');
    expect(war.rulesFr.join(' ')).toContain('brûle 3 cartes');
    expect(war.shortcuts.map((s) => s.keys[0])).toEqual(expect.arrayContaining(['Espace', 'F']));
  });
});

describe('Étape 3 — Le Cercle : quatre succès et compteurs carrière', () => {
  beforeEach(() => {
    useProfile.getState().resetProfile();
    resetCercleCounters();
  });

  it('les quatre succès du Cercle sont dans le catalogue avec un nom, une icône, une XP et une récompense', () => {
    const ids = [
      'ach-p51-cercle-member',
      'ach-p51-cercle-war-streak',
      'ach-p51-cercle-caribbean-qualified-loss',
      'ach-p51-cercle-caribbean-royal',
    ];
    for (const id of ids) {
      const def = achievementDef(id);
      expect(def, id).toBeDefined();
      expect(def!.progress).toBeTypeOf('function');
      expect(def!.name.length).toBeGreaterThan(3);
      expect(def!.icon.length).toBeGreaterThan(0);
      expect(def!.xp).toBeGreaterThan(0);
      expect(def!.reward).toBeGreaterThan(0);
    }
    expect(achievementDef('ach-p51-cercle-war-streak')!.progress({} as never).target).toBe(3);
  });

  it('une première main débloque Membre du Cercle seulement', () => {
    recordCercleHand({ game: 'caribbeanstud' });
    const profile = useProfile.getState().profile;
    expect(getCercleCounters().handsPlayed).toBe(1);
    expect(profile.achievements['ach-p51-cercle-member']).toBeDefined();
    expect(profile.achievements['ach-p51-cercle-war-streak']).toBeUndefined();
    expect(profile.achievements['ach-p51-cercle-caribbean-qualified-loss']).toBeUndefined();
    expect(profile.achievements['ach-p51-cercle-caribbean-royal']).toBeUndefined();
    expect(useProfile.getState().toasts.some((t) => t.kind === 'achievement' && t.text.includes('Membre du Cercle'))).toBe(true);
  });

  it('trois batailles gagnées d’affilée au Casino War débloquent la série ; une perte la remet à zéro', () => {
    recordCercleHand({ game: 'casinowar', warWin: true });
    recordCercleHand({ game: 'casinowar', warWin: true });
    expect(getCercleCounters().warStreak).toBe(2);
    expect(useProfile.getState().profile.achievements['ach-p51-cercle-war-streak']).toBeUndefined();
    recordCercleHand({ game: 'casinowar', warWin: true });
    expect(getCercleCounters().warStreak).toBe(3);
    expect(getCercleCounters().warBestStreak).toBe(3);
    expect(useProfile.getState().profile.achievements['ach-p51-cercle-war-streak']).toBeDefined();
    recordCercleHand({ game: 'casinowar', warWin: false });
    expect(getCercleCounters().warStreak).toBe(0);
    expect(getCercleCounters().warBestStreak).toBe(3);
  });

  it('relance gagnante contre un croupier qualifié et quinte flush royale débloquent leurs succès', () => {
    recordCercleHand({ game: 'caribbeanstud', qualifiedWin: true });
    expect(useProfile.getState().profile.achievements['ach-p51-cercle-caribbean-qualified-loss']).toBeDefined();
    expect(useProfile.getState().profile.achievements['ach-p51-cercle-caribbean-royal']).toBeUndefined();
    recordCercleHand({ game: 'caribbeanstud', royalFlush: true });
    expect(getCercleCounters().caribbeanRoyals).toBe(1);
    expect(useProfile.getState().profile.achievements['ach-p51-cercle-caribbean-royal']).toBeDefined();
  });

  it('une main jouée au store (abandon au Caribbean Stud) enregistre une main du Cercle', () => {
    store().enter('caribbeanstud', 'cercle-caribbeanstud-1');
    store().setChip(25);
    store().addBet('ante');
    store().deal();
    store().fold();
    expect(getCercleCounters().handsPlayed).toBe(1);
    expect(useProfile.getState().profile.achievements['ach-p51-cercle-member']).toBeDefined();
  });
});
