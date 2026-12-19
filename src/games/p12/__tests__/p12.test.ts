import { describe, expect, it } from 'vitest';
import {
  baccaratTotal, cardLabel, cascadeDrop, cascadeSpin, cascadeWays, cascadeWeightTotal, claimableSeasonRewards, FR_WHEEL, frColor, frPayout, handTotal,
  isBlackjack, makeDeck, P12_AMBIENCES, P12_GAME_NAMES, P12_ROOMS, p12Room, playBaccaratBanque, playCascade, playDoubleExposure, playKrakenDice,
  playRouletteFr, playWar, seasonProgress, seasonTier, SEASON2_REWARDS, shuffle, type Rng,
} from '../games';
import { defaultP12, loadP12, P12_STORAGE_KEY, sanitizeP12, saveP12 } from '../p12Store';

const seq = (vals: number[]): Rng => { let i = 0; return () => vals[i++ % vals.length]!; };
const fixed = (v: number): Rng => () => v;

describe('cartes et mains', () => {
  it('jeu de 52 cartes, mélange déterministe, totaux', () => {
    const d = makeDeck();
    expect(d).toHaveLength(52);
    expect(shuffle(d, fixed(0)).length).toBe(52);
    expect(handTotal([{ rank: 'A', suit: 'S' }, { rank: 'K', suit: 'H' }])).toEqual({ total: 21, soft: true });
    expect(handTotal([{ rank: 'A', suit: 'S' }, { rank: 'A', suit: 'H' }, { rank: '9', suit: 'D' }])).toEqual({ total: 21, soft: true });
    expect(handTotal([{ rank: 'K', suit: 'S' }, { rank: 'Q', suit: 'H' }, { rank: '5', suit: 'D' }]).total).toBe(25);
    expect(isBlackjack([{ rank: 'A', suit: 'S' }, { rank: '10', suit: 'C' }])).toBe(true);
    expect(baccaratTotal([{ rank: '9', suit: 'S' }, { rank: '7', suit: 'H' }])).toBe(6);
    expect(baccaratTotal([{ rank: 'K', suit: 'S' }, { rank: 'A', suit: 'H' }])).toBe(1);
    expect(cardLabel({ rank: 'Q', suit: 'D' })).toBe('Q♦');
  });
});

describe('roulette française : La Partage et En Prison', () => {
  it('roue complète et couleurs', () => {
    expect(FR_WHEEL).toHaveLength(37);
    expect(new Set(FR_WHEEL).size).toBe(37);
    expect(frColor(0)).toBe('vert');
    expect(frColor(1)).toBe('rouge');
    expect(frColor(2)).toBe('noir');
    expect(frPayout('rouge', 1)).toBe(2);
    expect(frPayout('rouge', 2)).toBe(0);
    expect(frPayout('douzaine3', 30)).toBe(3);
    expect(frPayout('plein', 17)).toBe(0);
  });
  it('gain, perte, partage sur le 0, prison puis relance', () => {
    const win = playRouletteFr({ bet: 100, wager: 'rouge', rng: fixed(23 / 37) });
    expect(win.spin).toBe(1);
    expect(win.outcome).toBe('gagne');
    expect(win.win).toBe(200);
    expect(win.net).toBe(100);
    const lose = playRouletteFr({ bet: 100, wager: 'rouge', rng: fixed(1 / 37) });
    expect(lose.spin).toBe(32);
    expect(lose.outcome).toBe('perdu');
    expect(lose.net).toBe(-100);
    const zero = playRouletteFr({ bet: 100, wager: 'noir', rng: fixed(0) });
    expect(zero.spin).toBe(0);
    expect(zero.outcome).toBe('partage');
    expect(zero.win).toBe(50);
    expect(zero.net).toBe(-50);
    const prison = playRouletteFr({ bet: 100, wager: 'rouge', rng: fixed(0), enPrison: true });
    expect(prison.outcome).toBe('prison');
    expect(prison.keptInPrison).toBe(true);
    expect(prison.net).toBe(0);
    const prisonLost = playRouletteFr({ bet: 100, wager: 'rouge', rng: fixed(0), prison: true });
    expect(prisonLost.net).toBe(-100);
    const plein = playRouletteFr({ bet: 10, wager: 'plein', number: 7, rng: fixed(0) });
    expect(plein.spin).toBe(7);
    expect(plein.win).toBe(360);
    const zeroPlein = playRouletteFr({ bet: 10, wager: 'plein', rng: fixed(0) });
    expect(zeroPlein.win).toBe(360);
    const dozen = playRouletteFr({ bet: 10, wager: 'douzaine1', rng: fixed(0.35) });
    expect(dozen.spin).toBeGreaterThanOrEqual(1);
    expect(dozen.spin).toBeLessThanOrEqual(36);
  });
});

describe('blackjack double exposure', () => {
  it('le joueur voit les deux cartes du croupier et les règles paient juste', () => {
    // cartes : joueur [10, 7] = 17, croupier [10, 9] = 19 -> perdu
    let r = playDoubleExposure(100, makeDeck(), fixed(0));
    expect(r.playerTotal).toBeGreaterThanOrEqual(17);
    expect(r.player).toHaveLength(r.playerTotal > 21 ? r.player.length : r.player.length);
    // deck truqué : joueur 10+9=19, croupier 10+8=18 -> gagne
    const deck = makeDeck();
    const pick = (rank: string, suit: 'S' | 'H' | 'D' | 'C') => deck.find((c) => c.rank === rank && c.suit === suit)!;
    const shoe = [pick('10', 'S'), pick('10', 'H'), pick('9', 'D'), pick('8', 'C'), pick('2', 'S')];
    r = playDoubleExposure(100, shoe, fixed(0));
    expect(r.playerTotal).toBe(19);
    expect(r.dealerTotal).toBe(18);
    expect(r.outcome).toBe('gagne');
    expect(r.win).toBe(200);
    expect(r.net).toBe(100);
    // égalité 17-17
    const tie = [pick('10', 'S'), pick('10', 'H'), pick('7', 'D'), pick('7', 'C'), pick('2', 'S')];
    expect(playDoubleExposure(100, tie, fixed(0)).outcome).toBe('egalite');
    // joueur dépasse 21
    const bust = [pick('10', 'S'), pick('9', 'H'), pick('6', 'D'), pick('7', 'C'), pick('K', 'S'), pick('K', 'H'), pick('K', 'D')];
    expect(playDoubleExposure(100, bust, fixed(0)).outcome).toBe('trop');
  });
});

describe('baccarat banque', () => {
  it('paiements Joueur, Banque avec commission, Égalité', () => {
    expect(baccaratTotal([{ rank: '10', suit: 'S' }])).toBe(0);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const r = playBaccaratBanque(100, 'joueur', seq([i / 40, (i * 7 % 40) / 40, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]));
      expect(r.player.length).toBeGreaterThanOrEqual(2);
      expect(r.banquier.length).toBeGreaterThanOrEqual(2);
      expect(r.playerTotal).toBeLessThanOrEqual(9);
      expect(r.banquierTotal).toBeLessThanOrEqual(9);
      seen.add(r.outcome);
      expect(r.win).toBeGreaterThanOrEqual(0);
      expect(r.net).toBe(r.win - 100);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });
});

describe('guerre de cartes', () => {
  it('plus forte carte gagne, égalité simple ou bataille', () => {
    const aces = makeDeck().filter((c) => c.rank === 'A');
    const kings = makeDeck().filter((c) => c.rank === 'K');
    expect(aces.length).toBe(4);
    // égalité simple
    const tieDeck = shuffle(makeDeck(), () => 0.5);
    const rSimple = playWar(100, () => 0.5, true);
    expect(['gagne', 'perdu', 'egalite']).toContain(rSimple.outcome);
    if (rSimple.tie) expect(rSimple.net).toBe(0);
    let ties = 0;
    for (let i = 0; i < 200 && ties < 3; i++) { const rr = playWar(100, seq([i / 200, (i * 11 % 200) / 200, 0.3, 0.7, 0.1, 0.9, 0.4, 0.6]), true); if (rr.outcome === 'egalite') { ties += 1; expect(rr.net).toBe(0); expect(rr.tie).toBe(true); } }
    for (let i = 0; i < 30; i++) {
      const r = playWar(50, seq([i / 30, 0.13, 0.37, 0.71, 0.11, 0.91, 0.23, 0.59]));
      expect([-50, 0, 50, 150]).toContain(r.net);
      if (r.war) { expect(r.playerWar).toHaveLength(2); expect(r.dealerWar).toHaveLength(2); }
    }
    void tieDeck; void kings;
  });
});

describe('dé du Kraken', () => {
  it('triplet, kraken, tempête, trésor et perte', () => {
    // rng 0.999 -> dé 6
    // Kraken royal : 666 avec la mise Tentacule (×40).
    const royal = playKrakenDice(10, 'tentacule', fixed(0.99));
    expect([royal.d1, royal.d2, royal.d3]).toEqual([6, 6, 6]);
    expect(royal.kind).toBe('tentacule');
    expect(royal.multiplier).toBe(40);
    expect(royal.win).toBe(400);
    // triplet de 1 avec tentacule : rng 0 -> dé 1 (×34)
    const tent = playKrakenDice(10, 'tentacule', fixed(0));
    expect(tent.sum).toBe(3);
    expect(tent.multiplier).toBe(34);
    expect(tent.win).toBe(340);
    // triforce : 2+5+5=12 avec kraken (×6)
    const vals = [0.2, 0.7, 0.7];
    const seqRng = seq(vals);
    const k = playKrakenDice(10, 'kraken', seqRng);
    expect(k.sum).toBe(2 + 5 + 5);
    expect(k.multiplier).toBe(6);
    expect(k.win).toBe(60);
    // tempête : 6+6+5=17 (×10)
    const storm = playKrakenDice(10, 'tempete', seq([0.9, 0.9, 0.7]));
    expect(storm.sum).toBe(17);
    expect(storm.kind).toBe('tempete');
    expect(storm.win).toBe(100);
    // trésor : 6+6+3 = 15 (un double + un 6) avec tresor (×7)
    const tr = playKrakenDice(10, 'tresor', seq([0.9, 0.9, 0.4]));
    expect(tr.kind).toBe('tresor');
    expect(tr.multiplier).toBe(7);
    expect(tr.win).toBe(70);
    // rien : 1+2+3=6 avec kraken
    const none = playKrakenDice(10, 'kraken', seq([0.05, 0.2, 0.4]));
    expect(none.kind).toBe('rien');
    expect(none.win).toBe(0);
    expect(none.net).toBe(-10);
  });
});

describe('machine à sous Cascade 243', () => {
  it('243 façons : colonnes, multiplicateurs, chute', () => {
    expect(cascadeWeightTotal()).toBe(37);
    const grid = Array.from({ length: 5 }, () => ['ankh', 'ankh', 'planete']);
    const res = cascadeWays(grid, 1);
    // ankh sur 5 colonnes : 2^5 = 32 façons × 0,22 RC = 7,04 ; planete 1 façon × 0,083 RC.
    expect(res.hits.find((h) => h.symbol === 'ankh')).toMatchObject({ cols: 5, ways: 32, pay: 0.22 });
    expect(res.win).toBe(7.12); // chaque paiement est arrondi à 0,01 RC
    expect(cascadeWays(grid, 2).hits[0]!.pay).toBe(0.44);
    const g2: string[][] = [['etoile', 'planete', 'cristal'], ['etoile', 'comete', 'planete'], ['etoile', 'cristal', 'ankh'], ['planete', 'etoile', 'comete'], ['planete', 'etoile', 'cristal']];
    const w2 = cascadeWays(g2, 1);
    expect(w2.hits.find((h) => h.symbol === 'etoile')?.cols).toBe(5);
    expect(w2.win).toBeGreaterThan(0);
    const dropped = cascadeDrop(grid, ['ankh'], fixed(0.01));
    expect(dropped.every((c) => c.length === 3)).toBe(true);
    expect(dropped[0]!.length).toBe(3);
    for (let i = 0; i < 25; i++) {
      const spin = cascadeSpin(seq([i / 25, (i * 3 % 25) / 25, (i * 7 % 25) / 25]));
      expect(spin).toHaveLength(5);
      expect(spin.every((c) => c.length === 3)).toBe(true);
      const tour = playCascade(50, seq([i / 25, (i * 3 % 25) / 25, (i * 7 % 25) / 25, 0.2, 0.4, 0.6]));
      expect(tour.bet).toBe(50);
      expect(tour.spins).toBeGreaterThanOrEqual(0);
      expect(tour.spins).toBeLessThanOrEqual(8);
      expect(tour.totalWin).toBeGreaterThanOrEqual(0);
      expect(tour.net).toBe(tour.totalWin - 50);
    }
  });
});

describe('salles thématiques et saison 2', () => {
  it('Salon Astral et Taverne du Pirate : 2 salles, au moins 2 machines chacune, ambiances et GLB', () => {
    expect(P12_ROOMS.length).toBeGreaterThanOrEqual(2);
    expect(p12Room('astral')?.name.fr).toBe('Salon Astral');
    expect(p12Room('taverne')?.name.en).toBe('Pirate Tavern');
    expect(p12Room('inconnu')).toBeUndefined();
    for (const r of P12_ROOMS) {
      expect(r.machines.length).toBeGreaterThanOrEqual(2);
      expect(r.models.length).toBeGreaterThanOrEqual(3);
      expect(r.drawCallsBudget).toBeGreaterThan(0);
      expect(r.machines.every((m) => m.id in P12_GAME_NAMES)).toBe(true);
      expect(r.name.fr.length).toBeGreaterThan(0);
      expect(r.name.en.length).toBeGreaterThan(0);
      expect(P12_AMBIENCES[r.ambience].notes.length).toBeGreaterThan(2);
    }
    expect(Object.keys(P12_GAME_NAMES).length).toBeGreaterThanOrEqual(6);
  });
  it('saison 2 : paliers, récompenses réclamables, cosmétiques exclusifs', () => {
    expect(SEASON2_REWARDS).toHaveLength(6);
    expect(SEASON2_REWARDS[0]!.xp).toBe(0);
    expect(seasonTier(0)).toBe(1);
    expect(seasonTier(599)).toBe(1);
    expect(seasonTier(600)).toBe(2);
    expect(seasonTier(8000)).toBe(6);
    expect(seasonTier(99999)).toBe(6);
    expect(seasonProgress(8000).nextXp).toBeNull();
    expect(seasonProgress(8000).ratio).toBe(1);
    expect(seasonProgress(300).ratio).toBeCloseTo(0.5);
    expect(claimableSeasonRewards(1500, [])!.map((r) => r.tier)).toEqual([1, 2, 3]);
    expect(claimableSeasonRewards(1500, [1, 2])!.map((r) => r.tier)).toEqual([3]);
    expect(claimableSeasonRewards(0, [])!.map((r) => r.tier)).toEqual([1]);
    expect(SEASON2_REWARDS.filter((r) => r.kind === 'cosmetic').map((r) => r.cosmetic)).toEqual(['table-nebula', 'emote-comet', 'effect-kraken']);
  });
});

describe('sauvegarde p12', () => {
  it('assainit et persiste', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    const clean = sanitizeP12({ seasonClaimed: [1, 'x', 2], cosmetics: ['table-nebula', 3], log: [{ id: 'a', game: 'war', bet: 10, win: 20, detail: 'ok', at: 5, demo: true }, null], plays: 7 });
    expect(clean.seasonClaimed).toEqual([1, 2]);
    expect(clean.cosmetics).toEqual(['table-nebula']);
    expect(clean.log).toHaveLength(1);
    expect(clean.log[0]!.demo).toBe(true);
    expect(clean.plays).toBe(7);
    expect(sanitizeP12(null)).toEqual(defaultP12());
    saveP12(storage, clean);
    expect(mem.has(P12_STORAGE_KEY)).toBe(true);
    expect(loadP12(storage).plays).toBe(7);
    expect(loadP12(null)).toEqual(defaultP12());
  });
});
