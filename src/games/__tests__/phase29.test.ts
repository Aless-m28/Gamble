import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import { createPaiGowDeck, highValue, houseWaySplit, playPaiGow, type PaiGowCard, measurePaiGowRtp, PAI_GOW_LIMITS } from '../phase29/paiGow';
import { CHEMIN_SHOE_CARDS, createCheminShoe, measureCheminRtp, playCheminCoup, shouldReshuffleChemin } from '../phase29/cheminDeFer';
import { ROOM_LIST } from '../../data/rooms';
import { CAREER_CHAPTERS } from '../phase20/career';
import { ACHIEVEMENTS } from '../../progression/catalog';
import { DECOR_ITEMS } from '../phase26/decorations';
import { currentHour, grandSoirJackpotTick, grandSoirMood, initGrandSoirFromUrl, isGrandSoir, setDemoHour, tournamentPrizeMultiplier } from '../phase29/grandSoir';

describe('Phase 29 — Pai Gow poker', () => {
  it('jeu de 53 cartes avec un joker, 7 cartes par camp, partage maison valide', () => {
    const rng = createRng(29);
    for (let i = 0; i < 20; i++) {
      const deck = createPaiGowDeck(rng);
      expect(deck).toHaveLength(53);
      expect(deck.filter((c) => c.joker)).toHaveLength(1);
    }
    const r = playPaiGow(rng);
    expect(r.player).toHaveLength(7);
    expect(r.banker).toHaveLength(7);
    expect(r.playerSplit.high).toHaveLength(5);
    expect(r.playerSplit.low).toHaveLength(2);
    expect(['win', 'lose', 'push']).toContain(r.outcome);
    if (r.outcome === 'win') expect(r.net).toBeCloseTo(0.95);
    if (r.outcome === 'lose') expect(r.net).toBe(-1);
    if (r.outcome === 'push') expect(r.net).toBe(0);
    expect(PAI_GOW_LIMITS.min).toBe(10);
  });
  it('le joker complète une main haute (coule quinte royale)', () => {
    const cards: PaiGowCard[] = [
      { rank: 'A', suit: '♠' as const }, { rank: 'K', suit: '♠' as const }, { rank: 'Q', suit: '♠' as const },
      { rank: 'J', suit: '♠' as const }, { rank: '2', suit: '♥' as const, joker: true },
    ];
    expect(highValue(cards).category).toBeGreaterThanOrEqual(8);
    expect(houseWaySplit([...cards, { rank: '3', suit: '♥' as const }, { rank: '4', suit: '♣' as const }]).high).toHaveLength(5);
  });
  it('RTP mesuré sur 100 000 mains (règle maison, commission 5 %)', () => {
    const m = measurePaiGowRtp(createRng(2901), 100_000);
    expect(m.wins + m.losses + m.pushes).toBe(100_000);
    expect(m.rtp).toBeGreaterThan(94);
    expect(m.rtp).toBeLessThan(100);
    // eslint-disable-next-line no-console
    console.info(`[p29] RTP Pai Gow 100k = ${m.rtp.toFixed(2)} % (${m.wins} V / ${m.losses} D / ${m.pushes} N)`);
  }, 30_000);
});

describe('Phase 29 — Baccarat Chemin de fer', () => {
  it('sabot de 416 cartes, banque qui tourne, paiements Banque/Ponte', () => {
    const shoe = createCheminShoe(createRng(30));
    expect(shoe.cards).toHaveLength(CHEMIN_SHOE_CARDS);
    let s = shoe;
    const seats = [];
    for (let i = 0; i < 5; i++) {
      const c = playCheminCoup(s);
      seats.push(c.bankerSeat);
      expect(c.nextBankerSeat).toBe((c.bankerSeat + 1) % 4);
      expect(s.cards.length).toBeGreaterThan(CHEMIN_SHOE_CARDS - 40);
      s = c.shoe;
    }
    expect(seats).toEqual([0, 1, 2, 3, 0]);
    expect(s.coups).toBe(5);
    expect(shouldReshuffleChemin({ ...s, cards: s.cards.slice(0, 20) })).toBe(true);
  });
  it('RTP mesuré sur 100 000 coups (Ponte et Banque)', () => {
    const ponte = measureCheminRtp(createRng(2902), 'ponte', 100_000);
    const banque = measureCheminRtp(createRng(2903), 'banque', 100_000);
    expect(ponte.wins + ponte.losses + ponte.ties).toBe(100_000);
    expect(ponte.rtp).toBeGreaterThan(97);
    expect(ponte.rtp).toBeLessThan(100);
    expect(banque.rtp).toBeGreaterThan(97);
    expect(banque.rtp).toBeLessThan(100);
    // eslint-disable-next-line no-console
    console.info(`[p29] RTP Chemin de fer 100k = Ponte ${ponte.rtp.toFixed(2)} % · Banque ${banque.rtp.toFixed(2)} %`);
  });
});

describe('Phase 29 — Le Grand Soir', () => {
  it('plage 20 h–23 h, horloge forcée pour la démo, multiplicateurs', () => {
    setDemoHour(null);
    expect(isGrandSoir(new Date(2026, 11, 20, 19, 59))).toBe(false);
    expect(isGrandSoir(new Date(2026, 11, 20, 20, 0))).toBe(true);
    expect(isGrandSoir(new Date(2026, 11, 20, 22, 59))).toBe(true);
    expect(isGrandSoir(new Date(2026, 11, 20, 23, 0))).toBe(false);
    setDemoHour(21);
    expect(currentHour()).toBe(21);
    expect(isGrandSoir()).toBe(true);
    expect(tournamentPrizeMultiplier()).toBe(2);
    expect(grandSoirJackpotTick(10)).toBe(20);
    expect(grandSoirMood()).toMatchObject({ active: true, garlands: true, musicDensity: 1.6 });
    setDemoHour(12);
    expect(isGrandSoir()).toBe(false);
    expect(tournamentPrizeMultiplier()).toBe(1);
    expect(grandSoirJackpotTick(10)).toBe(10);
    expect(grandSoirMood().garlands).toBe(false);
    initGrandSoirFromUrl('?p29=21.5');
    expect(currentHour()).toBe(21.5);
    initGrandSoirFromUrl('?foo=1');
    expect(currentHour()).toBe(21.5); // pas de nouvelle valeur : reste la dernière horloge forcée
    setDemoHour(null);
  });
});

describe('Phase 29 — Contenu : Lagon, carrière saison 4, succès, décorations', () => {
  it('16e salle Le Lagon, bornes, porte sud, PNJ et budget', () => {
    expect(ROOM_LIST).toHaveLength(24);
    const l = ROOM_LIST.find((r) => r.id === 'lagoon');
    expect(l).toBeDefined();
    expect(l!.name).toBe('Le Lagon');
    expect(l!.door.side).toBe('south');
    expect(l!.bounds).toEqual({ minX: 68, maxX: 84, minZ: 3, maxZ: 22 });
    expect(l!.accent).toBe('#19c7c0');
  });
  it('carrière saison 4 : chapitres 51 à 60 liés aux nouveaux jeux et au Grand Soir', () => {
    expect(CAREER_CHAPTERS).toHaveLength(80);
    const s4 = CAREER_CHAPTERS.filter((c) => c.number >= 51 && c.number <= 60);
    expect(s4.map((c) => c.number)).toEqual([51, 52, 53, 54, 55, 56, 57, 58, 59, 60]);
    const metrics = new Set(s4.map((c) => c.objective.metric));
    for (const k of ['lagoonVisits', 'paiGowPlays', 'paiGowWins', 'cheminPlays', 'cheminWins', 'grandSoirNights', 'exhibitionPlays']) expect(metrics.has(k as never)).toBe(true);
    for (const c of s4) expect(c.reward.rc).toBeGreaterThan(0);
  });
  it('10 nouveaux succès Phase 29 et 4 décorations du Belvédère (20 au total)', () => {
    const p29 = ACHIEVEMENTS.filter((a) => a.id.startsWith('ach-p29-'));
    expect(p29).toHaveLength(10);
    for (const a of p29) {
      const ctx = { played: 0, wins: 0, losses: 0, staked: 0, won: 0, bestWin: 0, jackpots: 0, streak: 0, bestStreak: 0, level: 1, xp: 0, balance: 0, sngWins: 0, missionsClaimed: 0, purchases: 0, maxBet: 0, games: {}, casinoVisits: 0, distinctRooms: 0, cabaretShows: 0, kenoPlays: 0, kenoWins: 0, kenoBestHits: 0, sicboRolls: 0, sicboWins: 0, grandTournoisPlayed: 0, grandTournoiTop5: 0, grandTournoiWins: 0, rankUps: 0, playerRank: 1, belvedereVisits: 0, belvedereRounds: 0, decorationsOwned: 0, decorationsApplied: 0, paiGowPlays: 0, paiGowWins: 0, cheminPlays: 0, cheminWins: 0, grandSoirNights: 0, exhibitionPlays: 0, lagoonVisits: 0, leagueSessions: 0, leagueNet: 0, leagueBestNet: 0, leagueTiers: 0, slotsSpins: 0, slotsNetWon: 0, wheelSpins: 0, wheelWins: 0, wheelNetWon: 0, wheelBestMultiplier: 0, prestigeVisits: 0, prestigeRounds: 0, prestigeWagered: 0, astralPlays: 0, holdemWins: 0, videoPokerWins: 0, baccaratWins: 0, baccaratBankerWins: 0, baccaratNaturals: 0, crapsWins: 0, crapsNetWon: 0, careerChapters: 0, careerReplays: 0 };
      expect(a.progress(ctx as never).target).toBeGreaterThan(2026);
    }
    expect(DECOR_ITEMS).toHaveLength(60);
    for (const id of ['decor-belvedere-velours', 'decor-belvedere-lustre', 'decor-belvedere-city', 'decor-belvedere-olivier']) {
      expect(DECOR_ITEMS.some((d) => d.id === id)).toBe(true);
    }
  });
});
