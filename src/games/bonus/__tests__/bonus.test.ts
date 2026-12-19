import { describe, expect, it } from 'vitest';
import { createRng } from '../../../slots/rng';
import {
  BINGO_PAYOUT,
  ballsToMilestone,
  bingoLetter,
  bingoPayout,
  completedLines,
  drawBalls,
  evaluateBingo,
  generateTicket,
  isValidTicket,
} from '../bingo';
import {
  CHESTS,
  CHEST_COSMETICS,
  getChest,
  rollChest,
} from '../chests';
import {
  DAILY_WHEEL_SEGMENTS,
  canSpinWheel,
  dayKey,
  msUntilNextWheel,
  pickWheelIndex,
  wheelTargetAngle,
} from '../dailyWheel';
import {
  TOURNAMENT_ENTRY_FEE,
  TOURNAMENT_REWARDS,
  TOURNAMENT_SPINS,
  botScore,
  makeBotScores,
  settleTournament,
  tournamentRankLabel,
} from '../slotsTournament';
import {
  VIDEO_POKER_HANDS,
  cardLabel,
  createDeck,
  dealVideoPoker,
  drawVideoPoker,
  evaluateVideoPoker,
  shuffleDeck,
  videoPokerMultiplier,
  videoPokerPayout,
  type PlayingCard,
} from '../videoPoker';
import { DEFAULT_BONUS, loadBonus, sanitizeBonus, saveBonus, BONUS_STORAGE_KEY } from '../bonusStore';

const card = (rank: number, suit: PlayingCard['suit']): PlayingCard => ({ rank: rank as PlayingCard['rank'], suit });

describe('poker vidéo (Jacks or Better)', () => {
  it('reconnaît toutes les mains de la table de paiement', () => {
    // Quinte royale.
    expect(evaluateVideoPoker([card(10, 'spades'), card(11, 'spades'), card(12, 'spades'), card(13, 'spades'), card(14, 'spades')])).toBe('royal-flush');
    // Quinte couleur (pas royale).
    expect(evaluateVideoPoker([card(9, 'hearts'), card(10, 'hearts'), card(11, 'hearts'), card(12, 'hearts'), card(13, 'hearts')])).toBe('straight-flush');
    // Suite avec As bas.
    expect(evaluateVideoPoker([card(14, 'spades'), card(2, 'hearts'), card(3, 'clubs'), card(4, 'diamonds'), card(5, 'spades')])).toBe('straight');
    // Carré.
    expect(evaluateVideoPoker([card(7, 'spades'), card(7, 'hearts'), card(7, 'clubs'), card(7, 'diamonds'), card(2, 'spades')])).toBe('four-of-a-kind');
    // Full.
    expect(evaluateVideoPoker([card(7, 'spades'), card(7, 'hearts'), card(7, 'clubs'), card(2, 'diamonds'), card(2, 'spades')])).toBe('full-house');
    // Couleur.
    expect(evaluateVideoPoker([card(2, 'clubs'), card(5, 'clubs'), card(8, 'clubs'), card(11, 'clubs'), card(13, 'clubs')])).toBe('flush');
    // Brelan.
    expect(evaluateVideoPoker([card(9, 'spades'), card(9, 'hearts'), card(9, 'clubs'), card(2, 'diamonds'), card(5, 'spades')])).toBe('three-of-a-kind');
    // Deux paires.
    expect(evaluateVideoPoker([card(4, 'spades'), card(4, 'hearts'), card(9, 'clubs'), card(9, 'diamonds'), card(5, 'spades')])).toBe('two-pair');
    // Paire de Valets ou mieux.
    expect(evaluateVideoPoker([card(11, 'spades'), card(11, 'hearts'), card(3, 'clubs'), card(7, 'diamonds'), card(5, 'spades')])).toBe('jacks-or-better');
    // Paire de 10 : ne paie pas.
    expect(evaluateVideoPoker([card(10, 'spades'), card(10, 'hearts'), card(3, 'clubs'), card(7, 'diamonds'), card(5, 'spades')])).toBe('nothing');
    // Rien.
    expect(evaluateVideoPoker([card(2, 'spades'), card(5, 'hearts'), card(8, 'clubs'), card(11, 'diamonds'), card(13, 'spades')])).toBe('nothing');
    // Main incomplète.
    expect(evaluateVideoPoker([card(2, 'spades')])).toBe('nothing');
  });

  it('paie exactement la mise × multiplicateur', () => {
    expect(videoPokerMultiplier('royal-flush')).toBe(250);
    expect(videoPokerMultiplier('jacks-or-better')).toBe(1);
    expect(videoPokerMultiplier('nothing')).toBe(0);
    for (const h of VIDEO_POKER_HANDS) {
      const hand: PlayingCard[] = h.hand === 'royal-flush'
        ? [card(10, 'spades'), card(11, 'spades'), card(12, 'spades'), card(13, 'spades'), card(14, 'spades')]
        : [card(2, 'spades'), card(5, 'hearts'), card(8, 'clubs'), card(11, 'diamonds'), card(13, 'spades')];
      const payout = videoPokerPayout(hand, 20);
      expect(payout.win).toBe(20 * (h.hand === 'royal-flush' ? 250 : 0));
    }
    const pair = videoPokerPayout([card(14, 'hearts'), card(14, 'clubs'), card(3, 'spades'), card(6, 'diamonds'), card(9, 'clubs')], 20);
    expect(pair).toMatchObject({ hand: 'jacks-or-better', multiplier: 1, win: 20 });
  });

  it('distribue 52 cartes uniques, mélange de façon déterministe et remplace les cartes non gardées', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map(cardLabel)).size).toBe(52);
    const a = shuffleDeck(createRng(1234));
    const b = shuffleDeck(createRng(1234));
    expect(a.map(cardLabel)).toEqual(b.map(cardLabel));
    const { hand, deck: rest } = dealVideoPoker(createRng(99));
    expect(hand).toHaveLength(5);
    expect(rest).toHaveLength(47);
    // Toutes les cartes sont distinctes.
    expect(new Set([...hand, ...rest].map(cardLabel)).size).toBe(52);
    const drawn = drawVideoPoker(hand, [true, false, true, false, false], rest);
    expect(drawn.hand[0]).toEqual(hand[0]);
    expect(drawn.hand[2]).toEqual(hand[2]);
    expect(drawn.used).toBe(3);
    expect(drawn.hand[1]).toEqual(rest[0]);
    expect(drawn.hand[3]).toEqual(rest[1]);
    expect(drawn.hand[4]).toEqual(rest[2]);
    expect(cardLabel(card(14, 'hearts'))).toBe('A♥');
    expect(cardLabel(card(11, 'spades'))).toBe('V♠');
  });
});

describe('bingo 75', () => {
  const rng = createRng(4242);
  const ticket = generateTicket(rng);

  it('génère des cartons valides et uniques', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const t = generateTicket(createRng(seed));
      expect(isValidTicket(t)).toBe(true);
      expect(t[2]![2]).toBe(0);
      expect(new Set(t.flat().filter((n) => n > 0)).size).toBe(24);
    }
    expect(isValidTicket([['x']])).toBe(false);
    expect(isValidTicket(null)).toBe(false);
    const bad = ticket.map((c) => [...c]);
    bad[0]![0] = 16; // hors plage B
    expect(isValidTicket(bad)).toBe(false);
  });

  it('tire des boules distinctes dans 1..75 et associe la bonne lettre', () => {
    const balls = drawBalls(createRng(7), 35);
    expect(balls).toHaveLength(35);
    expect(new Set(balls).size).toBe(35);
    for (const b of balls) {
      expect(b).toBeGreaterThanOrEqual(1);
      expect(b).toBeLessThanOrEqual(75);
    }
    expect(drawBalls(createRng(7), 200)).toHaveLength(75);
    expect(bingoLetter(1)).toBe('B');
    expect(bingoLetter(15)).toBe('B');
    expect(bingoLetter(16)).toBe('I');
    expect(bingoLetter(45)).toBe('N');
    expect(bingoLetter(60)).toBe('G');
    expect(bingoLetter(75)).toBe('O');
  });

  it('détecte ligne, double ligne et carton plein', () => {
    // Ligne du haut : la première rangée de chaque colonne.
    const topRow = ticket.map((col) => col[0]!);
    expect(completedLines(ticket, topRow)).toBe(1);
    expect(evaluateBingo(ticket, topRow)).toEqual({ line: true, doubleLine: false, fullCard: false });
    expect(bingoPayout(ticket, topRow, 10)).toMatchObject({ multiplier: BINGO_PAYOUT.line, win: 40 });

    // Deux lignes : haut + bas.
    const twoRows = [...ticket.map((col) => col[0]!), ...ticket.map((col) => col[4]!)];
    expect(evaluateBingo(ticket, twoRows)).toMatchObject({ line: true, doubleLine: true, fullCard: false });
    expect(bingoPayout(ticket, twoRows, 10).win).toBe(10 * BINGO_PAYOUT.doubleLine);

    // Carton plein.
    const all = ticket.flat().filter((n) => n > 0);
    expect(evaluateBingo(ticket, all)).toEqual({ line: true, doubleLine: true, fullCard: true });
    expect(bingoPayout(ticket, all, 10).win).toBe(10 * BINGO_PAYOUT.fullCard);

    // Aucune boule : rien.
    expect(bingoPayout(ticket, [], 10)).toMatchObject({ multiplier: 0, win: 0 });
  });

  it('calcule le nombre de boules nécessaires pour chaque palier', () => {
    const all = ticket.flat().filter((n) => n > 0);
    const marks = ballsToMilestone(ticket, all);
    expect(marks.line).toBeGreaterThan(0);
    expect(marks.fullCard).toBe(all.length);
    expect(marks.doubleLine).toBeGreaterThanOrEqual(marks.line);
    expect(marks.doubleLine).toBeLessThanOrEqual(marks.fullCard);
    // Un carton sans aucun numéro tiré n'atteint aucun palier.
    expect(ballsToMilestone(ticket, [1, 2, 3].filter((n) => !all.includes(n)))).toEqual({ line: -1, doubleLine: -1, fullCard: -1 });
  });

  it('un carton acheté + 35 boules reste équilibré (RTP raisonnable sur beaucoup de tirages)', () => {
    let staked = 0;
    let returned = 0;
    for (let seed = 1; seed <= 400; seed += 1) {
      const r = createRng(seed * 7919);
      const t = generateTicket(r);
      const d = drawBalls(createRng(seed * 104729), 35);
      staked += 10;
      returned += bingoPayout(t, d, 10).win;
    }
    const rtp = returned / staked;
    expect(rtp).toBeGreaterThan(0.2);
    expect(rtp).toBeLessThan(2.5);
  });
});

describe('tournoi de machines à sous', () => {
  it('classe les scores, départage en faveur du joueur et verse la bonne récompense', () => {
    expect(TOURNAMENT_ENTRY_FEE).toBe(100);
    expect(TOURNAMENT_SPINS).toBe(10);
    expect(TOURNAMENT_REWARDS[0]).toBeGreaterThan(TOURNAMENT_ENTRY_FEE);

    const bots = [
      { name: 'A', score: 100 },
      { name: 'B', score: 300 },
      { name: 'C', score: 50 },
    ];
    const first = settleTournament('Moi', 500, bots);
    expect(first.rank).toBe(1);
    expect(first.reward).toBe(TOURNAMENT_REWARDS[0]);
    expect(first.standings[0]).toMatchObject({ name: 'Moi', rank: 1, isPlayer: true });

    const last = settleTournament('Moi', 10, bots);
    expect(last.rank).toBe(4);
    expect(last.reward).toBe(TOURNAMENT_REWARDS[3]);
    expect(last.standings.at(-1)).toMatchObject({ name: 'Moi', isPlayer: true });

    // Égalité : le joueur passe devant.
    const tie = settleTournament('Moi', 300, bots);
    expect(tie.rank).toBe(1);
    expect(tie.standings[0]!.isPlayer).toBe(true);

    expect(tournamentRankLabel(1)).toBe('1er');
    expect(tournamentRankLabel(3)).toBe('3e');
  });

  it('génère des scores de bots variés et déterministes', () => {
    const scores = Array.from({ length: 300 }, (_, i) => botScore(createRng(i + 1)));
    expect(new Set(scores).size).toBeGreaterThan(20);
    expect(Math.max(...scores)).toBeLessThanOrEqual(1249);
    expect(Math.min(...scores)).toBeGreaterThanOrEqual(0);
    const a = makeBotScores(createRng(55));
    const b = makeBotScores(createRng(55));
    expect(a).toEqual(b);
    expect(a).toHaveLength(5);
    expect(new Set(a.map((x) => x.name)).size).toBe(5);
    expect(settleTournament('Moi', 0, [])).toMatchObject({ rank: 1, reward: TOURNAMENT_REWARDS[0] });
  });
});

describe('roue quotidienne', () => {
  it('autorise un seul tour par jour calendaire local', () => {
    const noon = new Date(2026, 11, 19, 12, 0, 0).getTime();
    expect(canSpinWheel(null, noon)).toBe(true);
    expect(canSpinWheel(dayKey(noon), noon)).toBe(false);
    const tomorrow = new Date(2026, 11, 20, 0, 0, 1).getTime();
    expect(canSpinWheel(dayKey(noon), tomorrow)).toBe(true);
    expect(dayKey(noon)).toBe('2026-12-19');
    const late = new Date(2026, 11, 19, 23, 59, 0).getTime();
    const ms = msUntilNextWheel(late);
    expect(ms).toBe(60_000);
    expect(msUntilNextWheel(new Date(2026, 11, 19, 0, 0, 0).getTime())).toBe(24 * 3600 * 1000);
  });

  it('tire un segment selon les poids et calcule un angle cible cohérent', () => {
    const counts = new Map<number, number>();
    for (let seed = 1; seed <= 800; seed += 1) {
      const idx = pickWheelIndex(createRng(seed * 31));
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(DAILY_WHEEL_SEGMENTS.length);
      counts.set(idx, (counts.get(idx) ?? 0) + 1);
    }
    // Tous les segments sortent au moins une fois sur 800 tours, avec les poids respectés.
    expect(counts.size).toBe(DAILY_WHEEL_SEGMENTS.length);
    const totalWeight = DAILY_WHEEL_SEGMENTS.reduce((s, seg) => s + seg.weight, 0);
    for (let i = 0; i < DAILY_WHEEL_SEGMENTS.length; i += 1) {
      const expected = 800 * (DAILY_WHEEL_SEGMENTS[i]!.weight / totalWeight);
     expect(counts.get(i) ?? 0).toBeGreaterThan(expected * 0.45);
      expect(counts.get(i) ?? 0).toBeLessThan(expected * 1.75);
    }
    const angle = wheelTargetAngle(2, 5);
    expect(angle).toBeGreaterThanOrEqual(5 * 360);
    expect(angle).toBeLessThanOrEqual(6 * 360);
    expect(wheelTargetAngle(0, 0)).toBe(360 - 360 / DAILY_WHEEL_SEGMENTS.length / 2);
  });
});

describe('coffres virtuels', () => {
  it('définit trois coffres cohérents et des cosmétiques associés', () => {
    expect(CHESTS.map((c) => c.tier)).toEqual(['bronze', 'silver', 'gold']);
    for (const c of CHESTS) {
      expect(c.priceRc).toBeGreaterThan(0);
      expect(c.keys).toBeGreaterThanOrEqual(1);
      expect(c.rcMax).toBeGreaterThan(c.rcMin);
      for (const cos of c.cosmetics) expect(CHEST_COSMETICS[cos]).toBeDefined();
    }
    expect(getChest('bronze').tier).toBe('bronze');
    expect(getChest('inconnu' as 'bronze').tier).toBe('bronze');
  });

  it('tire une récompense dans les bornes, déterministe, avec cosmétiques possibles', () => {
    for (const def of CHESTS) {
      let cosmetics = 0;
      for (let seed = 1; seed <= 300; seed += 1) {
        const r = rollChest(def.tier, createRng(seed * 97));
        expect(r.tier).toBe(def.tier);
        expect(r.rc).toBeGreaterThanOrEqual(def.rcMin);
        expect(r.rc).toBeLessThanOrEqual(def.rcMax);
        if (r.cosmetic) {
          expect(def.cosmetics).toContain(r.cosmetic);
          expect(r.cosmeticLabel).toBe(CHEST_COSMETICS[r.cosmetic]!.label);
          cosmetics += 1;
        } else {
          expect(r.cosmeticLabel).toBeNull();
        }
      }
      expect(rollChest(def.tier, createRng(11))).toEqual(rollChest(def.tier, createRng(11)));
      // Taux de cosmétiques proche de la chance annoncée (tolérance large).
      const rate = (cosmetics / 300) * 100;
      expect(rate).toBeGreaterThan(Math.max(0, def.cosmeticChance - 9));
      expect(rate).toBeLessThan(def.cosmeticChance + 10);
    }
  });
});

describe('sauvegarde de l’inventaire bonus', () => {
  function memoryStorage() {
    const data = new Map<string, string>();
    return {
      data,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
  }

  it('assainit les données corrompues et persiste les champs valides', () => {
    expect(sanitizeBonus(null)).toEqual({ ...DEFAULT_BONUS, cosmetics: [] });
    expect(sanitizeBonus('x')).toEqual({ ...DEFAULT_BONUS, cosmetics: [] });
    expect(sanitizeBonus({ keys: -4, cosmetics: ['title-gold', 12, ''], lastWheelDay: 'hier', bestTournamentRank: 99, chestsOpened: 3.7, tournamentsPlayed: 'x' })).toEqual({
      keys: 0,
      cosmetics: ['title-gold'],
      chestsOpened: 3,
      lastWheelDay: null,
      tournamentsPlayed: 0,
      bestTournamentRank: null,
      bingoWins: 0,
      videoPokerWins: 0,
      bonusPlays: 0,
    });
    const storage = memoryStorage();
    expect(loadBonus(null)).toEqual({ ...DEFAULT_BONUS, cosmetics: [] });
    expect(loadBonus(storage)).toEqual({ ...DEFAULT_BONUS, cosmetics: [] });
    const saved = { ...DEFAULT_BONUS, keys: 2, cosmetics: ['title-bronze', 'title-legend'], chestsOpened: 4, lastWheelDay: '2026-12-19', bestTournamentRank: 2, tournamentsPlayed: 5 };
    saveBonus(storage, saved);
    expect(storage.data.get(BONUS_STORAGE_KEY)).toBeTruthy();
    expect(loadBonus(storage)).toEqual(saved);
    storage.data.set(BONUS_STORAGE_KEY, '{corrompu');
    expect(loadBonus(storage)).toEqual({ ...DEFAULT_BONUS, cosmetics: [] });
    const throwing = { getItem: () => { throw new Error('non'); }, setItem: () => { throw new Error('non'); }, removeItem: () => undefined };
    expect(loadBonus(throwing)).toEqual({ ...DEFAULT_BONUS, cosmetics: [] });
    expect(() => saveBonus(throwing, saved)).not.toThrow();
  });
});
