/**
 * Phase bonus 9 côté serveur : saison, battle pass, événements live, boutique
 * étendue, album de cartes et vitrine. Miroir autoritaire des règles du client
 * (src/games/meta/*). Le serveur valide les réclamations et tient les soldes ;
 * le pass premium s'achète uniquement en Royal Chips virtuels (1500 RC).
 */
import { ensureProg } from './progression.js';

export const PASS_TIERS = 30;
export const PASS_XP_PER_TIER = 150;
export const PASS_MAX_XP = PASS_TIERS * PASS_XP_PER_TIER;
export const PASS_PREMIUM_PRICE = 1500;
export const JACKPOT_HOURS_BONUS = 80;
export const ALBUM_OWNED_CAP = 26;
export const CRAFT_COST = 40;
export const SEASON_DISCOUNT_PCT = 20;

export const SEASON_1 = {
  id: 's1', number: 1, name: 'Néon Royal', theme: 'Néon, or et nights de Las Vegas',
  startAt: Date.UTC(2026, 10, 1), endAt: Date.UTC(2027, 2, 1),
};

const PREMIUM_ITEMS = { 1: 'coin-prism', 4: 'banner-galaxy', 7: 'back-cosmos', 10: 'frame-aurora', 13: 'emote-pass', 16: 'coin-obsidian', 19: 'table-galaxy', 22: 'banner-royal', 25: 'victory-tempest', 28: 'frame-inferno', 30: 'title-legend-pass' };

/** Catalogue serveur des objets achetables (prix de base ; le passOnly n'est pas achetable). */
export const META_SHOP = {
  'coin-neon': { price: 300, seasonal: true }, 'coin-rose': { price: 350 }, 'coin-ocean': { price: 350 }, 'coin-obsidian': { price: 450 }, 'coin-amethyst': { price: 380 },
  'banner-emerald': { price: 400 }, 'banner-sunset': { price: 450, seasonal: true }, 'banner-aurora': { price: 550 }, 'banner-royal': { price: 700, seasonal: true }, 'banner-lagoon': { price: 480 },
  'back-gold': { price: 350 }, 'back-neon': { price: 400, seasonal: true }, 'back-dragon': { price: 500 }, 'back-ocean': { price: 420 },
  'frame-crystal': { price: 900 }, 'frame-ember': { price: 950 },
  'title-highroller': { price: 800 },
  'table-ocean': { price: 700 }, 'table-sunset': { price: 700, seasonal: true }, 'table-emerald': { price: 650 },
};
export const PASS_ONLY_ITEMS = ['coin-prism', 'banner-galaxy', 'back-cosmos', 'frame-aurora', 'frame-inferno', 'title-season1', 'title-legend-pass', 'title-collector', 'title-event', 'table-galaxy', 'emote-pass', 'victory-tempest'];
export const FREE_ITEMS = ['coin-gold', 'back-classic'];

export const ALBUM_COMMON = ['card-ace-spades', 'card-ace-hearts', 'card-ace-diamonds', 'card-ace-clubs', 'card-dice', 'card-chip', 'card-cherry', 'card-bell', 'card-fox', 'card-clover'];
export const ALBUM_RARE = ['card-seven', 'card-crown', 'card-diamond', 'card-phoenix', 'card-sphinx', 'card-wheel', 'card-pirate', 'card-kraken-coin'];
const ALBUM_EPIC = ['card-dragon', 'card-galaxy', 'card-bingo', 'card-tiger', 'card-mermaid', 'card-nebula-comet'];
const ALBUM_LEGENDARY = ['card-joker', 'card-royal-flush'];
export const ALBUM_CARDS = [...ALBUM_COMMON, ...ALBUM_RARE, ...ALBUM_EPIC, ...ALBUM_LEGENDARY];
export const ALBUM_RARE_IDS = ALBUM_RARE;
export const ALBUM_EPIC_IDS = ALBUM_EPIC;
export const ALBUM_TOTAL = ALBUM_CARDS.length;
const ALBUM_WEIGHTS = { common: 60, rare: 25, epic: 12, legendary: 3 };
const DUPE_FRAGMENTS = { common: 5, rare: 10, epic: 20, legendary: 40 };

export const QUEST_STEPS = [
  { id: 'q1', metric: 'games', target: 3, rc: 80, passXp: 40 },
  { id: 'q2', metric: 'wins', target: 2, rc: 100, passXp: 50 },
  { id: 'q3', metric: 'slotSpins', target: 10, passXp: 60, card: 'common' },
  { id: 'q4', metric: 'bonusPlays', target: 1, rc: 120, fragments: 10 },
  { id: 'q5', metric: 'chests', target: 1, rc: 150, passXp: 80, card: 'rare' },
];

export function seasonAt(now = Date.now()) {
  return now >= SEASON_1.startAt && now < SEASON_1.endAt ? SEASON_1 : null;
}

export function seasonDiscount(item, now = Date.now()) {
  return item && item.seasonal && seasonAt(now) ? SEASON_DISCOUNT_PCT : 0;
}

export function effectivePrice(itemId, now = Date.now()) {
  const item = META_SHOP[itemId];
  if (!item) return 0;
  return Math.max(1, Math.round(item.price * (1 - seasonDiscount(item, now) / 100)));
}

export function cardRarity(id) {
  if (ALBUM_COMMON.includes(id)) return 'common';
  if (ALBUM_RARE.includes(id)) return 'rare';
  if (ALBUM_EPIC.includes(id)) return 'epic';
  if (ALBUM_LEGENDARY.includes(id)) return 'legendary';
  return null;
}

export function emptyMeta() {
  return {
    version: 1, seasonId: SEASON_1.id, premium: false, passXpBonus: 0, claimedFree: [], claimedPremium: [],
    owned: [], fragments: 0, cards: {}, albumClaimed: [], quest: {}, lastJackpotDay: null, bonusPlays: 0, chests: 0,
    showcase: { pinned: '', banner: '', title: '', frame: '', coin: 'coin-gold', cardBack: 'back-classic', bio: '' },
  };
}

export function ensureMeta(user) {
  if (!user.meta || typeof user.meta !== 'object') user.meta = emptyMeta();
  const m = user.meta;
  const base = emptyMeta();
  for (const k of Object.keys(base)) if (m[k] === undefined) m[k] = base[k];
  if (m.seasonId !== SEASON_1.id) {
    // Nouvelle saison : on garde collection, objets et vitrine ; on réinitialise le pass et la quête.
    m.seasonId = SEASON_1.id; m.premium = false; m.passXpBonus = 0; m.claimedFree = []; m.claimedPremium = []; m.quest = {};
  }
  return m;
}

/** XP de pass : XP de jeu gagnée sur le serveur + bonus de réclamations, plafonnée. */
export function passXpFor(user) {
  const m = ensureMeta(user);
  const prog = user.prog ?? {};
  return Math.min(PASS_MAX_XP, Math.max(0, Math.floor(Number(prog.xp) || 0) + Math.floor(Number(m.passXpBonus) || 0)));
}

export function passTierFor(user) {
  return Math.min(PASS_TIERS, Math.floor(passXpFor(user) / PASS_XP_PER_TIER));
}

export function passReward(tier, track) {
  if (!Number.isInteger(tier) || tier < 1 || tier > PASS_TIERS) return null;
  if (track === 'free') {
    if (tier === 10) return { kind: 'item', value: 'title-season1', amount: 1 };
    if (tier % 5 === 0) return { kind: 'card', value: 'rare', amount: 1 };
    if (tier % 3 === 0) return { kind: 'fragment', value: 'fragments', amount: 15 };
    return { kind: 'rc', value: 'rc', amount: 20 + tier * 2 };
  }
  const item = PREMIUM_ITEMS[tier];
  if (item) return { kind: 'item', value: item, amount: 1 };
  if (tier % 5 === 0) return { kind: 'card', value: 'epic', amount: 1 };
  if (tier % 2 === 0) return { kind: 'fragment', value: 'fragments', amount: 25 };
  return { kind: 'rc', value: 'rc', amount: 50 + tier * 4 };
}

function drawServerCard(rng, minRarity = 'common') {
  const order = { common: 0, rare: 1, epic: 2, legendary: 3 };
  const pool = ALBUM_CARDS.filter((id) => order[cardRarity(id)] >= order[minRarity]);
  const weights = pool.map((id) => ALBUM_WEIGHTS[cardRarity(id)]);
  const total = weights.reduce((s, w) => s + w, 0);
  let roll = (typeof rng === 'function' ? rng() : 0.5) * total;
  for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll < 0) return pool[i]; }
  return pool[pool.length - 1];
}

/** Ajoute une carte à la collection (doublon → fragments). */
export function addAlbumCard(user, cardId) {
  const m = ensureMeta(user);
  const rarity = cardRarity(cardId);
  if (!rarity) return { ok: false, error: 'Carte inconnue.' };
  const prev = Math.floor(Number(m.cards[cardId]) || 0);
  m.cards[cardId] = prev + 1;
  const isNew = prev === 0;
  const fragments = isNew ? 0 : DUPE_FRAGMENTS[rarity];
  m.fragments += fragments;
  return { ok: true, cardId, isNew, fragments, owned: Object.keys(m.cards).length };
}

/** Ouvre une carte du serveur (activité/coffre). */
export function rollAlbumCard(user, rng, minRarity = 'common') {
  const cardId = drawServerCard(rng, minRarity);
  return { ...addAlbumCard(user, cardId), cardId };
}

export function claimPass(user, tier, track, rng = Math.random) {
  const m = ensureMeta(user);
  const reward = passReward(tier, track);
  if (!reward) return { ok: false, error: 'Palier invalide.' };
  if (track !== 'free' && track !== 'premium') return { ok: false, error: 'Piste invalide.' };
  if (passTierFor(user) < tier) return { ok: false, error: 'Palier pas encore atteint.' };
  if (track === 'premium' && !m.premium) return { ok: false, error: 'Le pass premium est requis.' };
  const list = track === 'premium' ? m.claimedPremium : m.claimedFree;
  if (list.includes(tier)) return { ok: false, error: 'Récompense déjà réclamée.' };
  list.push(tier);
  let card = null;
  if (reward.kind === 'rc') user.balance = Math.max(0, Math.floor(user.balance)) + reward.amount;
  else if (reward.kind === 'item') { if (!m.owned.includes(reward.value)) m.owned.push(reward.value); }
  else if (reward.kind === 'fragment') m.fragments += reward.amount;
  else if (reward.kind === 'card') {
    card = rollAlbumCard(user, rng, reward.value === 'epic' ? 'epic' : 'rare');
  }
  return { ok: true, tier, track, reward, card };
}

export function buyPremiumPass(user) {
  const m = ensureMeta(user);
  if (m.premium) return { ok: false, error: 'Pass premium déjà actif.' };
  if (user.balance < PASS_PREMIUM_PRICE) return { ok: false, error: 'Solde insuffisant : 1 500 RC virtuels requis.' };
  user.balance -= PASS_PREMIUM_PRICE;
  m.premium = true;
  return { ok: true, price: PASS_PREMIUM_PRICE };
}

export function buyMetaItem(user, itemId, now = Date.now()) {
  const m = ensureMeta(user);
  if (PASS_ONLY_ITEMS.includes(itemId)) return { ok: false, error: 'Objet réservé au battle pass.' };
  if (FREE_ITEMS.includes(itemId)) return { ok: false, error: 'Objet déjà possédé.' };
  if (!META_SHOP[itemId]) return { ok: false, error: 'Objet introuvable.' };
  if (m.owned.includes(itemId)) return { ok: false, error: 'Objet déjà possédé.' };
  const price = effectivePrice(itemId, now);
  if (user.balance < price) return { ok: false, error: 'Solde insuffisant.' };
  user.balance -= price;
  m.owned.push(itemId);
  return { ok: true, itemId, price };
}

export function equipMetaItem(user, itemId) {
  const m = ensureMeta(user);
  if (!FREE_ITEMS.includes(itemId) && !m.owned.includes(itemId)) return { ok: false, error: 'Achetez ou gagnez cet objet avant de l’équiper.' };
  if (itemId.startsWith('coin-')) m.showcase.coin = itemId;
  else if (itemId.startsWith('back-')) m.showcase.cardBack = itemId;
  else if (itemId.startsWith('banner-')) m.showcase.banner = itemId;
  else if (itemId === 'banner-galaxy' || itemId === 'banner-royal') m.showcase.banner = itemId;
  else if (itemId.startsWith('frame-')) m.showcase.frame = itemId.slice(6);
  else if (itemId === 'title-season1') m.showcase.title = 'Néon Royal';
  else if (itemId === 'title-legend-pass') m.showcase.title = 'Légende du Pass';
  else if (itemId === 'title-collector') m.showcase.title = 'Collectionneur d’élite';
  else if (itemId === 'title-event') m.showcase.title = 'Champion d’événement';
  else if (itemId === 'title-highroller') m.showcase.title = 'Roi des rouleaux';
  else m.showcase.pinned = itemId;
  return { ok: true, showcase: m.showcase };
}

export function setShowcaseBio(user, bio) {
  const m = ensureMeta(user);
  m.showcase.bio = String(bio ?? '').trim().slice(0, 80);
  return { ok: true, showcase: m.showcase };
}

// ------------------------------------------------------------------ ÉVÉNEMENTS
export function dayKeyLocal(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function jackpotHoursActive(now = Date.now()) {
  const h = new Date(now).getHours();
  return h >= 18 && h < 22;
}

export function isWeekend(now = Date.now()) {
  const day = new Date(now).getDay();
  return day === 6 || day === 0;
}

/** Bornes hautes des compteurs de quête vérifiables depuis les stats serveur. */
export function questCounters(user) {
  const m = ensureMeta(user);
  const prog = ensureProg(user);
  return {
    games: Math.max(0, Math.floor(prog.stats?.played || 0)),
    wins: Math.max(0, Math.floor(prog.stats?.wins || 0)),
    slotSpins: Math.max(0, Math.floor(prog.stats?.games?.slots?.played || 0)),
    bonusPlays: Math.max(0, Math.floor(m.bonusPlays || 0)),
    chests: Math.max(0, Math.floor(m.chests || 0)),
  };
}

export function claimQuestStep(user, stepId) {
  const m = ensureMeta(user);
  const step = QUEST_STEPS.find((s) => s.id === stepId);
  if (!step) return { ok: false, error: 'Étape inconnue.' };
  if ((m.quest.claimed ?? []).includes(stepId)) return { ok: false, error: 'Récompense déjà réclamée.' };
  const counters = questCounters(user);
  if ((counters[step.metric] || 0) < step.target) return { ok: false, error: 'Étape pas encore terminée.' };
  m.quest.claimed = [...(m.quest.claimed ?? []), stepId];
  if (step.rc) user.balance += step.rc;
  if (step.passXp) m.passXpBonus = Math.min(PASS_MAX_XP, m.passXpBonus + step.passXp);
  if (step.fragments) m.fragments += step.fragments;
  let card = null;
  if (step.card) card = rollAlbumCard(user, Math.random, step.card);
  return { ok: true, stepId, rc: step.rc || 0, passXp: step.passXp || 0, card };
}

export function claimJackpotBonus(user, now = Date.now()) {
  const m = ensureMeta(user);
  if (!jackpotHoursActive(now)) return { ok: false, error: 'Les heures du jackpot sont terminées (18:00–22:00).' };
  if (m.lastJackpotDay === dayKeyLocal(now)) return { ok: false, error: 'Bonus déjà réclamé aujourd’hui.' };
  m.lastJackpotDay = dayKeyLocal(now);
  user.balance += JACKPOT_HOURS_BONUS;
  return { ok: true, amount: JACKPOT_HOURS_BONUS };
}

/** Complétion d'album : récompense réclamable une fois par palier de collection. */
export function claimAlbumCompletion(user, key) {
  const m = ensureMeta(user);
  const rewards = {
    'album-common': { rc: 250, passXp: 60 }, 'album-rare': { rc: 500, passXp: 120 }, 'album-epic': { rc: 1000, passXp: 200 },
    'album-legendary': { rc: 2500, passXp: 300, item: 'title-collector' }, 'album-all': { rc: 5000, passXp: 500, item: 'title-collector' },
  };
  const reward = rewards[key];
  if (!reward) return { ok: false, error: 'Récompense inconnue.' };
  if ((m.albumClaimed ?? []).includes(key)) return { ok: false, error: 'Récompense déjà réclamée.' };
  const complete = key === 'album-all'
    ? ALBUM_CARDS.every((id) => (m.cards[id] || 0) > 0)
    : (key === 'album-common' ? ALBUM_COMMON : key === 'album-rare' ? ALBUM_RARE : key === 'album-epic' ? ALBUM_EPIC : ALBUM_LEGENDARY).every((id) => (m.cards[id] || 0) > 0);
  if (!complete) return { ok: false, error: 'Collection incomplète.' };
  m.albumClaimed = [...(m.albumClaimed ?? []), key];
  user.balance += reward.rc;
  m.passXpBonus = Math.min(PASS_MAX_XP, m.passXpBonus + reward.passXp);
  if (reward.item && !m.owned.includes(reward.item)) m.owned.push(reward.item);
  return { ok: true, key, rc: reward.rc, item: reward.item };
}

export function craftCommonCard(user, cardId) {
  const m = ensureMeta(user);
  if (!ALBUM_COMMON.includes(cardId)) return { ok: false, error: 'Seules les cartes communes s’échangent.' };
  if ((m.cards[cardId] || 0) > 0) return { ok: false, error: 'Carte déjà possédée.' };
  if (m.fragments < CRAFT_COST) return { ok: false, error: `${CRAFT_COST} fragments requis.` };
  m.fragments -= CRAFT_COST;
  m.cards[cardId] = 1;
  return { ok: true, cardId };
}

/** Compteurs serveur touchés par les activités en ligne (bingo, tournoi, roue, coffres). */
export function noteBonusActivity(user, kind) {
  const m = ensureMeta(user);
  if (kind === 'chest') { m.chests += 1; m.bonusPlays += 1; rollAlbumCard(user, Math.random, 'common'); }
  else m.bonusPlays += 1;
  return { ok: true };
}

/** Niveau de compte serveur (profil + pass). */
export function accountLevelServer(user) {
  const prog = ensureProg(user);
  const xp = (prog.xp || 0) + Math.floor(passXpFor(user) / 3);
  return Math.max(1, Math.floor((1 + Math.sqrt(1 + (8 * xp) / 50)) / 2));
}
