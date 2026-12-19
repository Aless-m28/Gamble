import { describe, expect, it } from 'vitest';
import {
  SEASON_1, currentSeason, isSeasonActive, seasonAt, seasonDiscount, seasonProgress, SEASON_DISCOUNT_PCT,
} from '../season';
import {
  PASS_EXCLUSIVE_ITEMS, PASS_MAX_XP, PASS_PREMIUM_PRICE, PASS_TIER_COUNT, PASS_TIERS, PASS_XP_PER_TIER, boostedPassXp,
  buyPremium, canClaimTier, claimTier, defaultPass, passProgress, passTierDef, sanitizePass, unclaimedCount,
} from '../battlePass';
import {
  EVENT_QUEST_STEPS, JACKPOT_HOURS_BONUS, activeEvents, canClaimJackpotBonus, canClaimQuestStep, eventBoard, eventWindow,
  formatCountdown, jackpotHoursWindow, questStepState, weekendXpWindow, xpMultiplier, defaultQuestCounters,
} from '../liveEvents';
import {
  META_CATEGORIES, META_SHOP_ITEMS, buyMetaItem, effectivePrice, filterShop, metaShopItem, ownsMetaItem, previewItem,
} from '../shop';
import {
  ALBUM_CARDS, ALBUM_TOTAL, COMPLETION_REWARDS, CRAFT_COST, RARITIES, addCard, albumProgress, canClaimCompletion,
  claimCompletion, craftCard, defaultAlbum, drawCard, drawCardOfRarity, rarityComplete, sanitizeAlbum,
} from '../album';
import { accountLevel, accountXp, buildShowcaseStats, gameSkinAttributes, sanitizeShowcase, showcaseLook, defaultShowcase } from '../profile';
import { sanitizeMeta, loadMeta, saveMeta, META_STORAGE_KEY } from '../metaStore';
import { defaultEquipped } from '../../../progression/catalog';
import { BONUS_SLOT_ROOM_PLACEMENTS, ALL_SLOT_ROOM_PLACEMENTS, SLOT_ROOM_PLACEMENTS } from '../../../data/machines/placements';
import { getSlotConfig } from '../../../data/machines';
import { getRoom } from '../../../data/rooms';

// Générateur déterministe pour les tirages.
function seeded(seed = 1): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Samedi 19 décembre 2026 19:00 (UTC) : week-end + heures du jackpot + quête.
const SAT_EVENING = Date.UTC(2026, 11, 19, 19, 0, 0);
const WED_NOON = Date.UTC(2026, 11, 16, 12, 0, 0);

describe('saison 1', () => {
  it('a des dates, un thème et des récompenses', () => {
    expect(SEASON_1.number).toBe(1);
    expect(SEASON_1.name).toBe('Néon Royal');
    expect(SEASON_1.theme.length).toBeGreaterThan(5);
    expect(SEASON_1.endAt).toBeGreaterThan(SEASON_1.startAt);
    expect(SEASON_1.freeRewards.length).toBeGreaterThan(0);
    expect(SEASON_1.premiumRewards.length).toBeGreaterThan(0);
    expect(isSeasonActive(SEASON_1, SAT_EVENING)).toBe(true);
    expect(isSeasonActive(SEASON_1, Date.UTC(2027, 5, 1))).toBe(false);
  });

  it('currentSeason, seasonAt et progression sont bornés', () => {
    expect(seasonAt(SAT_EVENING)?.id).toBe('s1');
    expect(seasonAt(Date.UTC(2027, 5, 1))).toBeNull();
    expect(currentSeason(Date.UTC(2027, 5, 1)).id).toBe('s1');
    const p = seasonProgress(SEASON_1, SAT_EVENING);
    expect(p.ratio).toBeGreaterThan(0);
    expect(p.ratio).toBeLessThan(1);
    expect(p.msLeft).toBeGreaterThan(0);
    expect(seasonProgress(SEASON_1, SEASON_1.startAt - 1000).ratio).toBe(0);
    expect(seasonProgress(SEASON_1, SEASON_1.endAt + 1000).ended).toBe(true);
  });

  it('remise de saison : 20 % seulement pendant la saison sur les objets marqués', () => {
    const seasonal = { seasonal: true };
    expect(seasonDiscount(seasonal, SEASON_1, SAT_EVENING)).toBe(SEASON_DISCOUNT_PCT);
    expect(seasonDiscount({ seasonal: false }, SEASON_1, SAT_EVENING)).toBe(0);
    expect(seasonDiscount(seasonal, SEASON_1, Date.UTC(2027, 5, 1))).toBe(0);
  });
});

describe('battle pass', () => {
  it('30 paliers, XP par palier, récompenses gratuite et premium', () => {
    expect(PASS_TIER_COUNT).toBe(30);
    expect(PASS_TIERS).toHaveLength(30);
    expect(PASS_MAX_XP).toBe(30 * PASS_XP_PER_TIER);
    for (let t = 1; t <= 30; t++) {
      const def = passTierDef(t);
      expect(def.xpNeeded).toBe(t * PASS_XP_PER_TIER);
      expect(def.free.label.length).toBeGreaterThan(0);
      expect(def.premium.label.length).toBeGreaterThan(0);
    }
    expect(passTierDef(10).free.value).toBe('title-season1');
    expect(passTierDef(30).premium.value).toBe('title-legend-pass');
    expect(PASS_EXCLUSIVE_ITEMS.length).toBeGreaterThanOrEqual(10);
  });

  it('progression par XP et plafond', () => {
    const p = defaultPass();
    expect(passProgress(p).tier).toBe(0);
    expect(passProgress({ ...p, xp: 149 }).tier).toBe(0);
    expect(passProgress({ ...p, xp: 150 }).tier).toBe(1);
    expect(passProgress({ ...p, xp: PASS_MAX_XP }).maxed).toBe(true);
    expect(passProgress({ ...p, xp: PASS_MAX_XP * 2 }).tier).toBe(30);
    expect(sanitizePass({ xp: 999999, premium: true, claimedFree: [3, 3, 99], seasonId: 's1' }).xp).toBe(PASS_MAX_XP);
    expect(sanitizePass({ xp: 500, seasonId: 'autre' }).xp).toBe(0);
  });

  it('réclamation gratuite puis premium : pas de double réclamation, palier requis', () => {
    let pass = { ...defaultPass(), xp: 450 };
    expect(canClaimTier(pass, 1, 'free').ok).toBe(true);
    expect(canClaimTier(pass, 4, 'free').ok).toBe(false);
    expect(canClaimTier(pass, 1, 'premium').ok).toBe(false);
    const r1 = claimTier(pass, 1, 'free');
    expect(r1.ok).toBe(true);
    expect(r1.reward?.kind).toBe('rc');
    pass = r1.pass;
    expect(claimTier(pass, 1, 'free').ok).toBe(false);
    expect(canClaimTier(pass, 1, 'free').error).toContain('déjà');
  });

  it('le pass premium s’achète uniquement en Royal Chips virtuels', () => {
    const pass = { ...defaultPass(), xp: 600 };
    const poor = buyPremium(pass, PASS_PREMIUM_PRICE - 1);
    expect(poor.ok).toBe(false);
    expect(poor.price).toBe(PASS_PREMIUM_PRICE);
    const rich = buyPremium(pass, 5000);
    expect(rich.ok).toBe(true);
    expect(rich.pass.premium).toBe(true);
    expect(rich.price).toBe(PASS_PREMIUM_PRICE);
    expect(buyPremium(rich.pass, 5000).ok).toBe(false);
    const after = claimTier(rich.pass, 4, 'premium');
    expect(after.ok).toBe(true);
    expect(after.reward?.kind).toBe('item');
    expect(after.reward?.value).toBe('banner-galaxy');
    expect(claimTier(rich.pass, 2, 'free').ok).toBe(true);
    expect(claimTier(rich.pass, 4, 'free').ok).toBe(true);
    expect(unclaimedCount(after.pass)).toBeGreaterThan(0);
    expect(unclaimedCount(rich.pass)).toBeGreaterThan(unclaimedCount(after.pass));
  });

  it('multiplicateur d’XP des événements plafonné', () => {
    expect(boostedPassXp(100, 2)).toBe(200);
    expect(boostedPassXp(100, 1.5)).toBe(150);
    expect(boostedPassXp(100, 99)).toBe(300);
    expect(boostedPassXp(0, 2)).toBe(0);
  });
});

describe('événements live', () => {
  it('week-end double XP : actif samedi et dimanche, inactif le mercredi', () => {
    const sat = weekendXpWindow(SAT_EVENING);
    expect(sat.active).toBe(true);
    expect(sat.msLeft).toBeGreaterThan(0);
    const sun = weekendXpWindow(Date.UTC(2026, 11, 20, 10, 0, 0));
    expect(sun.active).toBe(true);
    const wed = weekendXpWindow(WED_NOON);
    expect(wed.active).toBe(false);
    expect(wed.msLeft).toBeGreaterThan(0);
    expect(wed.nextAt).toBeGreaterThan(WED_NOON);
  });

  it('heures du jackpot : actives de 18h à 22h heure locale', () => {
    const midnight = new Date(2026, 11, 16, 0, 0, 0).getTime();
    expect(jackpotHoursWindow(midnight + 17 * 3600_000).active).toBe(false);
    expect(jackpotHoursWindow(midnight + 18 * 3600_000).active).toBe(true);
    expect(jackpotHoursWindow(midnight + 21 * 3600_000 + 59 * 60_000).active).toBe(true);
    expect(jackpotHoursWindow(midnight + 22 * 3600_000).active).toBe(false);
    expect(jackpotHoursWindow(midnight + 23 * 3600_000).nextAt).toBe(midnight + 24 * 3600_000 + 18 * 3600_000);
  });

  it('au moins 2 événements actifs : quête + jackpot le mercredi soir, 3 le samedi soir', () => {
    const wedEvening = new Date(2026, 11, 16, 19, 0, 0).getTime();
    const active = activeEvents(wedEvening).map((e) => e.def.id);
    expect(active).toContain('event-quest');
    expect(active).toContain('jackpot-hours');
    expect(active.length).toBeGreaterThanOrEqual(2);
    const satIds = activeEvents(SAT_EVENING).map((e) => e.def.id);
    expect(satIds).toEqual(expect.arrayContaining(['weekend-xp', 'jackpot-hours', 'event-quest']));
    const board = eventBoard(WED_NOON);
    expect(board).toHaveLength(3);
    expect(board[0]!.window.active).toBe(true);
  });

  it('multiplicateur d’XP : ×2 le samedi, ×1.5 aux heures du jackpot, cumul plafonné à ×3', () => {
    expect(xpMultiplier(WED_NOON).multiplier).toBe(1);
    expect(xpMultiplier(new Date(2026, 11, 16, 19, 0, 0).getTime()).multiplier).toBe(1.5);
    expect(xpMultiplier(SAT_EVENING).multiplier).toBe(3);
    expect(xpMultiplier(SAT_EVENING).labels.length).toBe(2);
  });

  it('bonus des heures du jackpot : 80 RC, une fois par jour, seulement pendant la fenêtre', () => {
    const inWindow = new Date(2026, 11, 16, 19, 0, 0).getTime();
    expect(canClaimJackpotBonus({ lastClaimDay: null }, inWindow)).toEqual({ ok: true, amount: JACKPOT_HOURS_BONUS });
    expect(canClaimJackpotBonus({ lastClaimDay: '2026-12-16' }, inWindow).ok).toBe(false);
    expect(canClaimJackpotBonus({ lastClaimDay: '2026-12-15' }, inWindow).ok).toBe(true);
    const outWindow = new Date(2026, 11, 16, 12, 0, 0).getTime();
    expect(canClaimJackpotBonus({ lastClaimDay: null }, outWindow).ok).toBe(false);
  });

  it('quête d’événement : 5 étapes, réclamations bloquées tant que l’objectif n’est pas atteint', () => {
    expect(EVENT_QUEST_STEPS).toHaveLength(5);
    const counters = { ...defaultQuestCounters(), games: 2, wins: 0, bonusPlays: 1, chests: 1 };
    expect(questStepState(EVENT_QUEST_STEPS[0]!, counters).done).toBe(false);
    expect(canClaimQuestStep('q1', counters, []).ok).toBe(false);
    expect(canClaimQuestStep('q4', counters, []).ok).toBe(true);
    expect(canClaimQuestStep('q4', counters, ['q4']).ok).toBe(false);
    expect(canClaimQuestStep('q5', counters, []).ok).toBe(true);
    expect(canClaimQuestStep('inconnu', counters, []).ok).toBe(false);
  });

  it('eventWindow et formatCountdown', () => {
    const w = eventWindow('event-quest', SAT_EVENING);
    expect(w.active).toBe(true);
    expect(w.msLeft).toBeGreaterThan(0);
    expect(formatCountdown(3661_000)).toBe('01:01:01');
    expect(formatCountdown(90_000_000)).toContain('j');
    expect(formatCountdown(-5)).toBe('00:00:00');
  });
});

describe('boutique étendue', () => {
  it('au moins 20 objets premium + les exclusivités du pass, dans les nouveaux rayons', () => {
    const paid = META_SHOP_ITEMS.filter((i) => !i.passOnly && i.price > 0);
    expect(paid.length).toBeGreaterThanOrEqual(20);
    expect(new Set(META_SHOP_ITEMS.map((i) => i.id)).size).toBe(META_SHOP_ITEMS.length);
    for (const cat of ['coin', 'banner', 'cardback', 'frame', 'title', 'table', 'emote', 'victory'] as const) {
      expect(META_CATEGORIES.some((c) => c.id === cat)).toBe(true);
      expect(META_SHOP_ITEMS.some((i) => i.category === cat)).toBe(true);
    }
    for (const id of PASS_EXCLUSIVE_ITEMS) expect(metaShopItem(id), id).toBeDefined();
    for (const item of META_SHOP_ITEMS) {
      expect(Number.isInteger(item.price) && item.price >= 0).toBe(true);
      expect(previewItem(item).title).toBe(item.name);
    }
  });

  it('remise de saison appliquée au prix effectif', () => {
    const coin = metaShopItem('coin-neon')!;
    expect(effectivePrice(coin, SEASON_1, SAT_EVENING)).toBe(Math.round(coin.price * 0.8));
    expect(effectivePrice(coin, SEASON_1, Date.UTC(2027, 5, 1))).toBe(coin.price);
    const nonSeasonal = metaShopItem('coin-rose')!;
    expect(effectivePrice(nonSeasonal, SEASON_1, SAT_EVENING)).toBe(nonSeasonal.price);
  });

  it('achat : solde, possession, objets pass non achetables', () => {
    const poor = buyMetaItem([], 10, 'coin-neon', SEASON_1, SAT_EVENING);
    expect(poor.ok).toBe(false);
    const ok = buyMetaItem([], 5000, 'coin-neon', SEASON_1, SAT_EVENING);
    expect(ok.ok).toBe(true);
    expect(ok.price).toBe(Math.round(300 * 0.8));
    expect(ownsMetaItem(ok.owned, 'coin-neon')).toBe(true);
    expect(buyMetaItem(ok.owned, 5000, 'coin-neon', SEASON_1, SAT_EVENING).ok).toBe(false);
    expect(buyMetaItem([], 99999, 'coin-prism', SEASON_1, SAT_EVENING).ok).toBe(false);
    expect(buyMetaItem([], 0, 'coin-gold', SEASON_1, SAT_EVENING).ok).toBe(false);
    expect(ownsMetaItem([], 'coin-gold')).toBe(true);
    expect(ownsMetaItem([], 'back-classic')).toBe(true);
  });

  it('filtres et tri', () => {
    const owned = ['coin-neon', 'frame-aurora'];
    const coins = filterShop({ category: 'coin', season: SEASON_1, owned, now: SAT_EVENING });
    expect(coins.length).toBeGreaterThanOrEqual(5);
    expect(coins.every((r) => r.item.category === 'coin' && !r.item.passOnly)).toBe(true);
    const asc = filterShop({ category: 'coin', sort: 'price-asc', season: SEASON_1, owned, now: SAT_EVENING });
    for (let i = 1; i < asc.length; i++) expect(asc[i]!.price).toBeGreaterThanOrEqual(asc[i - 1]!.price);
    const desc = filterShop({ category: 'coin', sort: 'price-desc', season: SEASON_1, owned, now: SAT_EVENING });
    expect(desc[0]!.price).toBeGreaterThanOrEqual(desc[desc.length - 1]!.price);
    const mine = filterShop({ category: 'owned', season: SEASON_1, owned, now: SAT_EVENING });
    expect(mine.map((r) => r.item.id)).toContain('coin-neon');
    const pass = filterShop({ category: 'pass', season: SEASON_1, now: SAT_EVENING });
    expect(pass.length).toBeGreaterThanOrEqual(10);
    expect(pass.every((r) => r.item.passOnly)).toBe(true);
    const byName = filterShop({ category: 'all', sort: 'name', season: SEASON_1, owned, now: SAT_EVENING });
    const names = byName.map((r) => r.item.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'fr')));
    const cheap = filterShop({ category: 'all', maxPrice: 400, season: SEASON_1, now: SAT_EVENING });
    expect(cheap.every((r) => r.price <= 400)).toBe(true);
    const affordable = filterShop({ category: 'all', affordableOnly: true, balance: 500, owned, season: SEASON_1, now: SAT_EVENING });
    expect(affordable.every((r) => !r.owned && r.price <= 500)).toBe(true);
  });
});

describe('album de cartes', () => {
  it('26 cartes réparties en 4 raretés avec poids et doublons', () => {
    expect(ALBUM_TOTAL).toBe(26);
    expect(new Set(ALBUM_CARDS.map((c) => c.id)).size).toBe(26);
    expect(ALBUM_CARDS.find((c) => c.id === 'card-kraken-coin')?.rarity).toBe('rare');
    expect(ALBUM_CARDS.find((c) => c.id === 'card-nebula-comet')?.rarity).toBe('epic');
    for (const r of Object.keys(RARITIES) as Array<keyof typeof RARITIES>) {
      expect(ALBUM_CARDS.filter((c) => c.rarity === r).length).toBeGreaterThan(0);
    }
    for (const c of ALBUM_CARDS) {
      expect(c.dupeFragments).toBe(RARITIES[c.rarity].fragmentsPerDupe);
      expect(c.weight).toBeGreaterThan(0);
    }
    expect(rarityComplete(defaultAlbum(), 'legendary')).toBe(false);
  });

  it('tirage déterministe et tirage par rareté minimale', () => {
    const rng = seeded(7);
    for (let i = 0; i < 50; i++) {
      const c = drawCard(rng, 'chest');
      expect(ALBUM_CARDS.some((x) => x.id === c.id)).toBe(true);
    }
    const rng2 = seeded(3);
    for (let i = 0; i < 20; i++) {
      const c = drawCardOfRarity(rng2, 'rare', 'pass');
      expect(['rare', 'epic', 'legendary']).toContain(c.rarity);
    }
  });

  it('nouvelle carte puis doublon converti en fragments', () => {
    const r1 = addCard(defaultAlbum(), 'card-ace-spades');
    expect(r1.isNew).toBe(true);
    expect(r1.fragments).toBe(0);
    expect(r1.album.fragments).toBe(0);
    const r2 = addCard(r1.album, 'card-ace-spades');
    expect(r2.isNew).toBe(false);
    expect(r2.fragments).toBe(RARITIES.common.fragmentsPerDupe);
    expect(r2.album.fragments).toBe(5);
    expect(r2.album.counts['card-ace-spades']).toBe(2);
    const r3 = addCard(r1.album, 'inconnue');
    expect(r3.isNew).toBe(false);
    expect(r3.album.owned).toEqual(['card-ace-spades']);
  });

  it('progression et récompenses de complétion', () => {
    let album = defaultAlbum();
    const commons = ALBUM_CARDS.filter((c) => c.rarity === 'common');
    for (const c of commons) album = addCard(album, c.id).album;
    const prog = albumProgress(album);
    expect(prog.owned).toBe(10);
    expect(prog.byRarity.common.complete).toBe(true);
    expect(prog.byRarity.rare.complete).toBe(false);
    expect(prog.allComplete).toBe(false);
    expect(canClaimCompletion(album, 'album-common').ok).toBe(true);
    expect(canClaimCompletion(album, 'album-rare').ok).toBe(false);
    expect(canClaimCompletion(album, 'album-all').ok).toBe(false);
    const claimed = claimCompletion(album, 'album-common');
    expect(claimed.ok).toBe(true);
    expect(claimed.reward?.rc).toBe(250);
    expect(claimCompletion(claimed.album, 'album-common').ok).toBe(false);
    expect(COMPLETION_REWARDS.find((r) => r.key === 'album-all')?.rc).toBe(5000);
    expect(COMPLETION_REWARDS.find((r) => r.key === 'album-legendary')?.item).toBe('title-collector');
    let full = album;
    for (const c of ALBUM_CARDS) if ((full.counts[c.id] ?? 0) === 0) full = addCard(full, c.id).album;
    expect(albumProgress(full).allComplete).toBe(true);
    expect(canClaimCompletion(full, 'album-all').ok).toBe(true);
    expect(canClaimCompletion(full, 'album-legendary').ok).toBe(true);
    expect(sanitizeAlbum({ owned: ['card-dragon', 'x'], counts: { 'card-dragon': 3 }, fragments: 12 }).owned).toEqual(['card-dragon']);
    expect(sanitizeAlbum({ owned: ['card-dragon'], counts: { 'card-dragon': 3 }, fragments: 12 }).counts['card-dragon']).toBe(3);
  });

  it('échange de fragments contre une carte commune', () => {
    const album = { ...defaultAlbum(), fragments: CRAFT_COST };
    const ok = craftCard(album, 'card-dice');
    expect(ok.ok).toBe(true);
    expect(ok.album.fragments).toBe(0);
    expect(ok.album.counts['card-dice']).toBe(1);
    expect(craftCard(album, 'card-dragon').ok).toBe(false);
    expect(craftCard(ok.album, 'card-dice').ok).toBe(false);
    expect(craftCard({ ...album, fragments: 10 }, 'card-dice').ok).toBe(false);
  });
});

describe('profil enrichi', () => {
  it('niveau de compte et stats de vitrine', () => {
    expect(accountXp(100, 50, 90)).toBe(180);
    expect(accountXp(-5, 0, 0)).toBe(0);
    const l = accountLevel(180);
    expect(l.level).toBe(2);
    expect(l.ratio).toBeGreaterThanOrEqual(0);
    expect(l.ratio).toBeLessThanOrEqual(1);
    const stats = buildShowcaseStats({ played: 10, wins: 4, bestWin: 500, staked: 1000, won: 1500, level: 3, passTier: 7, cardsOwned: 5, itemsOwned: 20, achievements: 4 });
    expect(stats.winRate).toBe(40);
    expect(stats.cardsTotal).toBe(ALBUM_TOTAL);
    expect(buildShowcaseStats({ played: 0, wins: 0, bestWin: 0, staked: 0, won: 0, level: 1, passTier: 0, cardsOwned: 0, itemsOwned: 0, achievements: 0 }).winRate).toBe(0);
  });

  it('vitrine : valeurs de repli et attributs de skin', () => {
    const eq = defaultEquipped();
    const look = showcaseLook(defaultShowcase(), eq);
    expect(look.coin).toBe('coin-gold');
    expect(look.cardBack).toBe('back-classic');
    expect(look.title).toBe(eq.title);
    const custom = { ...defaultShowcase(), coin: 'coin-prism', cardBack: 'back-cosmos', banner: 'banner-galaxy' };
    expect(gameSkinAttributes(custom)).toEqual({ 'data-coin': 'coin-prism', 'data-cardback': 'back-cosmos', 'data-banner': 'banner-galaxy' });
    expect(sanitizeShowcase({ coin: 42, bio: 'x'.repeat(200) }).bio).toHaveLength(80);
    expect(sanitizeShowcase(null)).toEqual(defaultShowcase());
  });

  it('sauvegarde meta : assainie, saison et stockage', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    const raw = {
      seasonId: 's1', pass: { seasonId: 's1', xp: -50, premium: 'oui' },
      ownedItems: ['coin-neon', 'inconnu', 'coin-neon'], showcase: { coin: 'coin-neon' },
      quest: { counters: { games: -3, wins: 2 }, claimed: ['q1', 'zzz'] },
    };
    const clean = sanitizeMeta(raw, SAT_EVENING);
    expect(clean.pass.xp).toBe(0);
    expect(clean.pass.premium).toBe(false);
    expect(clean.ownedItems).toEqual(['coin-neon']);
    expect(clean.quest.claimed).toEqual(['q1']);
    saveMeta(storage, clean);
    expect(mem.has(META_STORAGE_KEY)).toBe(true);
    const loaded = loadMeta(storage, SAT_EVENING);
    expect(loaded.showcase.coin).toBe('coin-neon');
    expect(loadMeta(null, SAT_EVENING).pass.xp).toBe(0);
    expect(sanitizeMeta({ seasonId: 's0' }, SAT_EVENING).quest.claimed).toEqual([]);
  });
});

describe('phase 23 : salle des machines refondue (12 machines)', () => {
  it('les 12 machines sont placées, jouables et dans les limites de la salle', () => {
    expect(SLOT_ROOM_PLACEMENTS).toHaveLength(12);
    expect(BONUS_SLOT_ROOM_PLACEMENTS).toHaveLength(0);
    expect(ALL_SLOT_ROOM_PLACEMENTS).toHaveLength(12);
    const room = getRoom('slots');
    for (const p of ALL_SLOT_ROOM_PLACEMENTS) {
      expect(getSlotConfig(p.id), p.id).not.toBeNull();
      expect(p.position[0]).toBeGreaterThanOrEqual(room.bounds.minX + 0.8);
      expect(p.position[0]).toBeLessThanOrEqual(room.bounds.maxX - 0.8);
      expect(p.position[1]).toBeGreaterThanOrEqual(room.bounds.minZ + 0.8);
      expect(p.position[1]).toBeLessThanOrEqual(room.bounds.maxZ - 0.8);
    }
  });

  it('aucun chevauchement entre les 12 machines, 3 rangées de 4', () => {
    const all = ALL_SLOT_ROOM_PLACEMENTS;
    expect(new Set(all.map((p) => p.id)).size).toBe(12);
    for (const row of ['north', 'island', 'south'] as const) {
      expect(all.filter((p) => p.row === row), row).toHaveLength(4);
    }
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i]!;
        const b = all[j]!;
        const d = Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1]);
        expect(d, `${a.id} vs ${b.id}`).toBeGreaterThan(2.2);
      }
    }
  });
});
