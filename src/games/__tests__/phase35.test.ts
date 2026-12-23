import { describe, expect, it } from 'vitest';
import { getRoom, ROOM_LIST } from '../../data/rooms';
import { getTable, isPlayableTable, playableKind, tablePromptLabel, tablesInRoom } from '../../data/tables';
import {
  AUCTION_AI_BIDDERS,
  AUCTION_AI_DELAY,
  AUCTION_AI_BIDDERS as BIDDERS,
  AUCTION_SALE_LOTS,
  AUCTION_SOFT_CLOSE_SECONDS,
  AUCTION_TIMER_SECONDS,
  aiTurn,
  auctionIncrement,
  createAuction,
  playerBid,
  playerPass,
  resolveAuction,
  tickAuction,
} from '../auction/auction';
import { AUCTION_EXCLUSIVE_LOTS, AUCTION_LOT_COUNT, AUCTION_LOTS, auctionLot } from '../auction/lots';
import { BACCARAT_ROYAL_PROBS, BACCARAT_ROYAL_RTP, baccaratRoyalPayouts, simulateBaccaratRoyalRtp } from '../baccaratRoyal';
import {
  CASCADE_BET_STEPS,
  CASCADE_FREE_SPINS,
  CASCADE_MAX_CHAIN_MULTIPLIER,
  CASCADE_PAYLINES,
  CASCADE_REELS,
  CASCADE_ROWS,
  CASCADE_SYMBOL_MAP,
  resolveCascadeSpin,
  simulateCascadeRtp,
} from '../cascade/cascadeSlot';
import { createRng } from '../../slots/rng';
import type { BaccaratRoundResult } from '../baccarat';
import {
  CAREER_CHAPTERS,
  CAREER_STAFF,
  ENCHERES_CHAPTERS_REQUIRED,
  STUDIO_CHAPTERS_REQUIRED,
  emptyCareerMetrics,
  isEncheresUnlocked,
} from '../phase20/career';
import { ACHIEVEMENTS, achievementDef } from '../../progression/catalog';
import { CHALLENGE_POOL } from '../challenges';
import {
  DECOR_CATEGORIES,
  DECOR_ITEMS,
  buyDecor,
  decorItem,
  decorPriceLabel,
  defaultDecorState,
} from '../phase26/decorations';

describe('Phase 35 — Les Enchères (18e salle)', () => {
  it('expose la 18e salle avec porte nord, arrivée, brume et carte 11 × 3 complète', () => {
    expect(ROOM_LIST).toHaveLength(23);
    const room = getRoom('encheres');
    expect(room.name).toBe('Les Enchères');
    expect(room.bounds).toEqual({ minX: 84, maxX: 96, minZ: -27, maxZ: -3 });
    expect(room.door).toEqual({ x: 90, width: 4, side: 'north' });
    expect(room.spawn).toEqual({ x: 90, z: -5.5, yaw: 0 });
    expect(room.accent).toBe('#e0a13c');
    expect(room.fog?.color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(room.map).toEqual({ col: 10, row: 0, span: 1 });
    // La carte 11 × 3 reste sans collision.
    const cells = new Set<string>();
    for (const r of ROOM_LIST) {
      for (let c = r.map.col; c < r.map.col + r.map.span; c++) {
        const key = `${c}:${r.map.row}`;
        expect(cells.has(key), `${r.id} ${key}`).toBe(false);
        cells.add(key);
      }
    }
    // Les Enchères ouvrent après les 70 chapitres des saisons 1 à 5.
    expect(ENCHERES_CHAPTERS_REQUIRED).toBe(70);
    expect(STUDIO_CHAPTERS_REQUIRED).toBe(60);
    expect(isEncheresUnlocked(69)).toBe(false);
    expect(isEncheresUnlocked(70)).toBe(true);
  });

  it('les trois tables Phase 35 (Enchères, Baccarat Royal, Cascades) sont dans leur salle et ouvrent leur jeu', () => {
    const auction = getTable('auction-1')!;
    expect(auction.room).toBe('encheres');
    expect(auction.kind).toBe('auction');
    expect(tablesInRoom('encheres')).toHaveLength(1);
    const bj = auction.position;
    const room = getRoom('encheres');
    expect(bj[0]).toBeGreaterThan(room.bounds.minX);
    expect(bj[0]).toBeLessThan(room.bounds.maxX);
    expect(bj[1]).toBeGreaterThan(room.bounds.minZ);
    expect(bj[1]).toBeLessThan(room.bounds.maxZ);
    expect(Math.hypot(bj[0] - room.spawn.x, bj[1] - room.spawn.z)).toBeGreaterThan(2);

    const royal = getTable('baccarat-royal-1')!;
    expect(royal.room).toBe('blackjack');
    expect(royal.kind).toBe('baccarat-royal');
    expect(isPlayableTable(royal)).toBe(false);
    expect(playableKind(royal)).toBeNull();
    expect(tablePromptLabel(royal)).toContain('Jouer au Baccarat Royal');

    const cascades = getTable('cascades-1')!;
    expect(cascades.room).toBe('slots');
    expect(cascades.kind).toBe('cascades');
    expect(tablePromptLabel(cascades)).toContain('Cascades');
    expect(tablesInRoom('blackjack').some((t) => t.id === 'baccarat-royal-1')).toBe(true);
    // Les tables historiques de la salle des tables restent intactes.
    expect(tablesInRoom('blackjack').filter((t) => ['blackjack', 'switch'].includes(t.kind))).toHaveLength(4);
  });
});

describe('Phase 35 — La Vente aux enchères', () => {
  it('18 lots uniques : 6 décorations exclusives, 6 machines à thème et 6 tableaux', () => {
    expect(AUCTION_LOT_COUNT).toBe(18);
    expect(AUCTION_LOTS).toHaveLength(18);
    expect(new Set(AUCTION_LOTS.map((l) => l.id)).size).toBe(18);
    expect(AUCTION_EXCLUSIVE_LOTS).toHaveLength(6);
    expect(AUCTION_LOTS.filter((l) => l.category === 'decor')).toHaveLength(6);
    expect(AUCTION_LOTS.filter((l) => l.category === 'machine')).toHaveLength(6);
    expect(AUCTION_LOTS.filter((l) => l.category === 'tableau')).toHaveLength(6);
    // Chaque lot exclusif débloque une décoration exclusive de la boutique.
    for (const lot of AUCTION_EXCLUSIVE_LOTS) {
      expect(lot.exclusive).toBe(true);
      expect(lot.decorationId).toBeDefined();
      const decor = decorItem(lot.decorationId!);
      expect(decor, lot.id).toBeDefined();
      expect(decor!.auctionOnly).toBe(true);
    }
    expect(AUCTION_SALE_LOTS).toBe(5);
    for (const lot of AUCTION_LOTS) {
      expect(lot.startBid).toBeGreaterThan(0);
      expect(lot.value).toBeGreaterThanOrEqual(lot.startBid);
      expect(lot.nameFr.length).toBeGreaterThan(3);
      expect(lot.descFr.length).toBeGreaterThan(15);
    }
  });

  it('3 enchérisseurs IA avec budget et tempérament (prudente, agressif, bluffeur)', () => {
    expect(BIDDERS).toHaveLength(3);
    expect(BIDDERS.map((b) => b.temperament).sort()).toEqual(['agressif', 'bluffeur', 'prudent']);
    for (const b of BIDDERS) {
      expect(b.budget).toBeGreaterThan(1000);
      expect(b.maxRatio).toBeGreaterThan(0.5);
      expect(b.stepFactor).toBeGreaterThanOrEqual(1);
    }
    expect(AUCTION_AI_DELAY).toBeGreaterThan(0);
    expect(AUCTION_TIMER_SECONDS).toBe(20);
    expect(AUCTION_SOFT_CLOSE_SECONDS).toBe(8);
    expect(auctionIncrement(100)).toBe(50);
    expect(auctionIncrement(1000)).toBe(50);
    expect(auctionIncrement(2000)).toBe(100);
  });

  it('mise à prix, enchère du joueur, clôture douce et adjudication au plus offrant', () => {
    const lot = auctionLot('lot-decor-tapis-marteau')!;
    let state = createAuction(lot, 0, 5, { playerBudget: 5000, bidders: AUCTION_AI_BIDDERS });
    expect(state.nextBid).toBe(lot.startBid);
    expect(state.highest).toBeNull();
    expect(state.phase).toBe('bidding');
    // Le joueur enchérit à la mise à prix.
    const first = playerBid(state, 5000);
    expect(first.ok).toBe(true);
    state = first.state;
    expect(state.highest).toBe('player');
    expect(state.playerBids).toBe(1);
    expect(state.nextBid).toBe(lot.startBid + auctionIncrement(lot.startBid));
    // Déjà plus offrant : nouvelle enchère refusée.
    expect(playerBid(state, 5000).ok).toBe(false);
    // Un joueur sans solde ne peut pas enchérir au-delà de son budget.
    const poor = createAuction(lot, 0, 5, { playerBudget: lot.startBid - 1 });
    expect(playerBid(poor, lot.startBid - 1).ok).toBe(false);
    // Le chrono descend ; une enchère dans les 8 dernières secondes remonte le chrono à 8 s.
    // tickAuction plafonne chaque pas à 5 s : trois pas de 5 s, 5 s et 4 s.
    state = tickAuction(tickAuction(tickAuction(state, 5), 5), 4);
    expect(state.timeLeft).toBeCloseTo(6, 5);
    const rng = createRng(3501);
    const ai = aiTurn(state, rng);
    if (ai.bidsCount > state.bidsCount) expect(ai.timeLeft).toBeCloseTo(AUCTION_SOFT_CLOSE_SECONDS, 5);
    // Fin du chrono : le plus offrant remporte le lot au prix de sa dernière enchère.
    const sold = resolveAuction({ ...state, highest: 'player', log: [{ id: 1, who: 'player', name: 'Vous', amount: lot.startBid, at: 1 }] });
    expect(sold.phase).toBe('sold');
    expect(sold.winner).toBe('player');
    expect(sold.soldPrice).toBe(lot.startBid);
    expect(sold.unsold).toBe(false);
    // Personne n'a enchéri : lot invendu.
    const unsold = resolveAuction(createAuction(lot, 0, 5, { playerBudget: 5000 }));
    expect(unsold.unsold).toBe(true);
    expect(unsold.soldPrice).toBe(0);
    // Passer alors que les IA sont épuisées clôt la vente.
    const pass = playerPass(state);
    expect(pass.playerPassed).toBe(true);
  });

  it('les IA respectent leur budget et leur plafond de valeur pendant une vente complète', () => {
    const lot = auctionLot('lot-machine-couronne')!;
    let state = createAuction(lot, 0, 5, { playerBudget: 10_000, bidders: AUCTION_AI_BIDDERS });
    const initialBudgets = new Map(state.bidders.map((b) => [b.def.id, b.budget]));
    const rng = createRng(3502);
    for (let i = 0; i < 400 && state.phase === 'bidding'; i++) {
      state = tickAuction(state, 0.2);
      if (state.phase !== 'bidding') break;
      state = { ...aiTurn(state, rng), aiClock: 0 };
    }
    expect(state.phase).toBe('sold');
    for (const b of state.bidders) {
      expect(b.budget).toBeGreaterThanOrEqual(0);
      expect(b.budget).toBeLessThanOrEqual(initialBudgets.get(b.def.id)!);
    }
    for (const entry of state.log) {
      if (entry.who !== 'player') {
        const def = BIDDERS.find((b) => b.id === entry.who)!;
        // Les IA ne dépassent jamais leur budget initial ni ~1,2 × la valeur du lot.
        expect(entry.amount).toBeLessThanOrEqual(def.budget);
        expect(entry.amount).toBeLessThanOrEqual(Math.ceil(lot.value * (def.maxRatio + 0.18)));
      }
    }
  });
});

describe('Phase 35 — Baccarat Royal', () => {
  it('règlement des paris : Joueur 1:1, Banque 0,95:1, Égalité 8:1, Paire Royale 11:1', () => {
    const base = { natural: false, playerThirdValue: null } as const;
    const winPlayer: BaccaratRoundResult = {
      ...base,
      player: [{ rank: '7', suit: '♥' }, { rank: '7', suit: '♠' }],
      banker: [{ rank: '9', suit: '♥' }, { rank: '8', suit: '♣' }],
      playerTotal: 4,
      bankerTotal: 7,
      outcome: 'player',
    };
    const p = baccaratRoyalPayouts({ player: 100, banker: 0, tie: 0, royalPair: 10 }, winPlayer);
    expect(p.totalReturned).toBe(200 + 120);
    expect(p.net).toBe(210);
    expect(p.lines.find((l) => l.bet === 'royalPair')!.won).toBe(true);
    expect(p.lines.find((l) => l.bet === 'player')!.won).toBe(true);

    const winBanker: BaccaratRoundResult = {
      ...base,
      player: [{ rank: '4', suit: '♥' }, { rank: '8', suit: '♠' }],
      banker: [{ rank: '9', suit: '♥' }, { rank: '8', suit: '♣' }],
      playerTotal: 2,
      bankerTotal: 7,
      outcome: 'banker',
    };
    const b = baccaratRoyalPayouts({ player: 0, banker: 100, tie: 0, royalPair: 10 }, winBanker);
    expect(b.totalReturned).toBe(195);
    expect(b.lines.find((l) => l.bet === 'royalPair')!.won).toBe(false);

    const tie: BaccaratRoundResult = {
      ...base,
      player: [{ rank: '9', suit: '♥' }, { rank: '8', suit: '♠' }],
      banker: [{ rank: '9', suit: '♦' }, { rank: '8', suit: '♣' }],
      playerTotal: 7,
      bankerTotal: 7,
      outcome: 'tie',
    };
    const t = baccaratRoyalPayouts({ player: 50, banker: 50, tie: 10, royalPair: 0 }, tie);
    // Égalité : mises Joueur et Banque rendues + Égalité 8:1.
    expect(t.totalReturned).toBe(50 + 50 + 90);
  });

  it('RTP et probabilités mesurés sur 100 000 mains (seed 3504) et affichés dans l’overlay', () => {
    const sim = simulateBaccaratRoyalRtp(100_000, createRng(3504));
    expect(sim.hands).toBe(100_000);
    expect(sim.outcomes.player + sim.outcomes.banker + sim.outcomes.tie).toBe(100_000);
    expect(Math.abs(sim.rtp.player * 100 - BACCARAT_ROYAL_RTP.player)).toBeLessThan(0.03);
    expect(Math.abs(sim.rtp.banker * 100 - BACCARAT_ROYAL_RTP.banker)).toBeLessThan(0.03);
    expect(Math.abs(sim.rtp.tie * 100 - BACCARAT_ROYAL_RTP.tie)).toBeLessThan(0.05);
    expect(Math.abs(sim.rtp.royalPair * 100 - BACCARAT_ROYAL_RTP.royalPair)).toBeLessThan(0.05);
    expect(Math.abs(sim.probabilities.player * 100 - BACCARAT_ROYAL_PROBS.player)).toBeLessThan(0.05);
    expect(Math.abs(sim.probabilities.banker * 100 - BACCARAT_ROYAL_PROBS.banker)).toBeLessThan(0.05);
    expect(Math.abs(sim.probabilities.tie * 100 - BACCARAT_ROYAL_PROBS.tie)).toBeLessThan(0.05);
    expect(Math.abs(sim.probabilities.royalPair * 100 - BACCARAT_ROYAL_PROBS.royalPair)).toBeLessThan(0.05);
    // Ordre des RTP : Banque > Joueur > Paire Royale > Égalité, tous sous 100 %.
    expect(BACCARAT_ROYAL_RTP.banker).toBeGreaterThan(BACCARAT_ROYAL_RTP.player);
    expect(BACCARAT_ROYAL_RTP.player).toBeGreaterThan(BACCARAT_ROYAL_RTP.royalPair);
    expect(BACCARAT_ROYAL_RTP.royalPair).toBeGreaterThan(BACCARAT_ROYAL_RTP.tie);
    expect(BACCARAT_ROYAL_RTP.banker).toBeLessThan(100);
  });
});

describe('Phase 35 — Machine à sous Cascades', () => {
  it('5 rouleaux × 3 rangées, 10 lignes, 8 symboles dont Étoile joker et Bonus, multiplicateur ×1 à ×8', () => {
    expect(CASCADE_REELS).toBe(5);
    expect(CASCADE_ROWS).toBe(3);
    expect(CASCADE_PAYLINES).toHaveLength(10);
    for (const line of CASCADE_PAYLINES) {
      expect(line).toHaveLength(5);
      for (const row of line) expect(row).toBeGreaterThanOrEqual(0), expect(row).toBeLessThan(3);
    }
    expect(Object.keys(CASCADE_SYMBOL_MAP)).toHaveLength(8);
    expect(CASCADE_SYMBOL_MAP.etoile.labelFr).toContain('joker');
    expect(CASCADE_SYMBOL_MAP.bonus.pay).toEqual([0, 0, 0]);
    expect(CASCADE_FREE_SPINS).toBe(10);
    expect(CASCADE_MAX_CHAIN_MULTIPLIER).toBe(8);
    expect(CASCADE_BET_STEPS).toContain(25);
  });

  it('cascades successives, multiplicateur croissant et tours gratuits', () => {
    const rng = createRng(3505);
    let cascadesSeen = 0;
    let freeSeen = 0;
    let multSeen = 0;
    for (let i = 0; i < 1500 && (cascadesSeen === 0 || freeSeen === 0); i++) {
      const res = resolveCascadeSpin(rng, 25, false);
      if (res.cascades > 1) cascadesSeen += 1;
      for (const step of res.steps) {
        multSeen = Math.max(multSeen, step.chainMultiplier);
        expect(step.chainMultiplier).toBe(Math.min(8, step.index + 1));
        expect(step.removed.length).toBeGreaterThanOrEqual(3);
      }
      if (res.freeSpinsAwarded > 0) {
        freeSeen += 1;
        expect(res.freeSpinsAwarded).toBeGreaterThanOrEqual(CASCADE_FREE_SPINS);
      }
    }
    expect(cascadesSeen).toBeGreaterThan(0);
    expect(freeSeen).toBeGreaterThan(0);
    expect(multSeen).toBeGreaterThanOrEqual(2);
  });

  it('RTP mesuré sur 100 000 tours de base (tours gratuits compris), seeds 3501 à 3503', () => {
    const rtps: number[] = [];
    for (const seed of [3501, 3502, 3503]) {
      const sim = simulateCascadeRtp(100_000, createRng(seed), 25);
      expect(sim.baseSpins).toBe(100_000);
      expect(sim.totalSpins).toBeGreaterThan(100_000);
      expect(sim.freeSpins).toBeGreaterThan(1000);
      expect(sim.bonusTriggers).toBeGreaterThan(1000);
      expect(sim.rtp * 100).toBeGreaterThan(92);
      expect(sim.rtp * 100).toBeLessThan(98);
      rtps.push(sim.rtp * 100);
    }
    // Les trois mesures encadrent le RTP affiché (95,0 %) de moins de 1,2 point.
    const avg = rtps.reduce((a, b) => a + b, 0) / rtps.length;
    expect(Math.abs(avg - 95.0)).toBeLessThan(1.2);
  });
});

describe('Phase 35 — Carrière saison 6, succès, quête et décorations', () => {
  it('carrière : 80 chapitres, saison 6 (71 à 80) avec Maître Bellac mène aux Enchères', () => {
    expect(CAREER_CHAPTERS).toHaveLength(80);
    expect(new Set(CAREER_CHAPTERS.map((c) => c.id)).size).toBe(80);
    expect(CAREER_CHAPTERS.map((c) => c.number)).toEqual(Array.from({ length: 80 }, (_, i) => i + 1));
    const s6 = CAREER_CHAPTERS.filter((c) => c.number >= 71 && c.number <= 80);
    expect(s6.map((c) => c.number)).toEqual([71, 72, 73, 74, 75, 76, 77, 78, 79, 80]);
    expect(CAREER_STAFF.commissaire.role).toBe('commissaire');
    expect(s6.some((c) => c.speaker === 'commissaire')).toBe(true);
    const metrics = new Set(s6.map((c) => c.objective.metric));
    for (const k of ['auctionVisits', 'auctionPlays', 'auctionBids', 'auctionLotsWon', 'auctionExclusiveWon', 'royalPlays', 'royalWins', 'cascadeSpins', 'cascadeBonusTriggers']) {
      expect(metrics.has(k as never)).toBe(true);
    }
    for (const c of s6) expect(c.reward.rc).toBeGreaterThan(0);
    const m = emptyCareerMetrics();
    for (const k of ['auctionVisits', 'auctionPlays', 'auctionBids', 'auctionLotsWon', 'auctionExclusiveWon', 'auctionSpent', 'royalPlays', 'royalWins', 'royalPairWins', 'cascadeSpins', 'cascadeWins', 'cascadeFreeSpins', 'cascadeBonusTriggers'] as const) {
      expect(m[k]).toBe(0);
    }
  });

  it('10 nouveaux succès Phase 35 uniques (Enchères, Baccarat Royal, Cascades)', () => {
    const ids = ACHIEVEMENTS.filter((a) => a.id.startsWith('ach-p35-')).map((a) => a.id);
    expect(ids).toHaveLength(10);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const id of ids) expect(achievementDef(id)).toBeDefined();
    const ctx = {
      auctionVisits: 1, auctionPlays: 1, auctionBids: 10, auctionLotsWon: 5, auctionExclusiveWon: 1,
      royalPlays: 1, royalPairWins: 1, cascadeSpins: 1, cascadeBonusTriggers: 1,
    };
    for (const id of ids) {
      const a = achievementDef(id)!;
      const res = a.progress(ctx as never);
      expect(res.value, id).toBe(res.target);
    }
  });

  it('quête du jour liée aux Enchères et 60 décorations (15 par catégorie, dont 6 lots exclusifs)', () => {
    expect(CHALLENGE_POOL.some((c) => c.id === 'auction-bid' && c.key === 'auction-bid' && c.target === 3)).toBe(true);
    expect(CHALLENGE_POOL.some((c) => c.id === 'auction-win' && c.key === 'auction-win' && c.target === 1)).toBe(true);
    expect(CHALLENGE_POOL.some((c) => c.id === 'cascade-play' && c.key === 'cascade-play' && c.target === 5)).toBe(true);
    expect(DECOR_ITEMS).toHaveLength(60);
    expect(new Set(DECOR_ITEMS.map((d) => d.id)).size).toBe(60);
    for (const cat of DECOR_CATEGORIES) expect(DECOR_ITEMS.filter((d) => d.category === cat.id)).toHaveLength(15);
    const exclusives = DECOR_ITEMS.filter((d) => d.auctionOnly);
    expect(exclusives).toHaveLength(6);
    expect(new Set(exclusives.map((d) => d.id))).toEqual(new Set(AUCTION_EXCLUSIVE_LOTS.map((l) => l.decorationId)));
    for (const item of exclusives) {
      expect(item.price).toBe(0);
      expect(decorPriceLabel(item, 'fr')).toContain('aux enchères');
      expect(decorPriceLabel(item, 'en')).toContain('auction');
      const res = buyDecor(defaultDecorState(), item.id, { rc: 999_999, keys: 99 });
      expect(res.ok).toBe(false);
    }
    // Les décorations classiques restent achetables.
    const normal = decorItem('decor-tapis-estrade-or')!;
    expect(normal.auctionOnly).toBeFalsy();
    expect(normal.price).toBeGreaterThan(0);
    expect(buyDecor(defaultDecorState(), normal.id, { rc: normal.price, keys: 0 }).ok).toBe(true);
  });
});
