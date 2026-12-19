/**
 * Album de cartes à collectionner (Phase bonus 9, étendu Phase 14) : 26 cartes réparties en
 * 4 raretés, gagnées par les activités (parties, bonus, tournois, roue) et les
 * coffres. Les doublons sont convertis en fragments. Compléter une rareté ou
 * l’album entier donne une récompense réelle (Royal Chips virtuels, titre, XP).
 */
import type { Rng } from '../../slots/rng';
import { randomInt } from '../../slots/rng';

export type CardRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface AlbumCardDef {
  id: string;
  number: number;
  name: string;
  rarity: CardRarity;
  emoji: string;
  theme: string;
  /** Fragment gagné pour un doublon. */
  dupeFragments: number;
  /** Poids de tirage relatif. */
  weight: number;
}

export const RARITIES: Record<CardRarity, { label: string; color: string; order: number; rewardRc: number; fragmentsPerDupe: number }> = {
  common: { label: 'Commune', color: '#9aa7b8', order: 0, rewardRc: 250, fragmentsPerDupe: 5 },
  rare: { label: 'Rare', color: '#5b9dff', order: 1, rewardRc: 500, fragmentsPerDupe: 10 },
  epic: { label: 'Épique', color: '#b07bff', order: 2, rewardRc: 1000, fragmentsPerDupe: 20 },
  legendary: { label: 'Légendaire', color: '#ffd45e', order: 3, rewardRc: 2500, fragmentsPerDupe: 40 },
};

const RAW: Array<[string, CardRarity, string, string]> = [
  ['card-ace-spades', 'common', 'As de Pique', '♠️'],
  ['card-ace-hearts', 'common', 'As de Cœur', '♥️'],
  ['card-ace-diamonds', 'common', 'As de Carreau', '♦️'],
  ['card-ace-clubs', 'common', 'As de Trèfle', '♣️'],
  ['card-dice', 'common', 'Dés de cuivre', '🎲'],
  ['card-chip', 'common', 'Jeton doré', '🪙'],
  ['card-cherry', 'common', 'Cerise chanceuse', '🍒'],
  ['card-bell', 'common', 'Cloche de la chance', '🔔'],
  ['card-fox', 'common', 'Renard du hall', '🦊'],
  ['card-clover', 'common', 'Trèfle à quatre feuilles', '🍀'],
  ['card-seven', 'rare', 'Sept porte-bonheur', '7️⃣'],
  ['card-crown', 'rare', 'Couronne royale', '👑'],
  ['card-diamond', 'rare', 'Diamant brut', '💎'],
  ['card-phoenix', 'rare', 'Phénix doré', '🔥'],
  ['card-sphinx', 'rare', 'Sphinx d’Égypte', '🐫'],
  ['card-wheel', 'rare', 'Roue de la fortune', '🎡'],
  ['card-pirate', 'rare', 'Coffre du pirate', '🏴‍☠️'],
  ['card-kraken-coin', 'rare', 'Écu du Kraken', '🐙'],
  ['card-dragon', 'epic', 'Dragon de Vegas', '🐉'],
  ['card-galaxy', 'epic', 'Nébuleuse Royale', '🌌'],
  ['card-bingo', 'epic', 'Boule 75', '🎱'],
  ['card-tiger', 'epic', 'Tigre de jade', '🐯'],
  ['card-mermaid', 'epic', 'Reine de l’Atlantide', '🧜‍♀️'],
  ['card-nebula-comet', 'epic', 'Comète Nébuleuse', '☄️'],
  ['card-joker', 'legendary', 'Joker de minuit', '🃏'],
  ['card-royal-flush', 'legendary', 'Quinte Royale', '♛'],
];

export const ALBUM_CARDS: readonly AlbumCardDef[] = RAW.map(([id, rarity, name, emoji], i) => ({
  id, number: i + 1, name, rarity, emoji, theme: rarity === 'common' ? 'Hall' : rarity === 'rare' ? 'Salles' : rarity === 'epic' ? 'Bonus 8' : 'Légendes',
  dupeFragments: RARITIES[rarity].fragmentsPerDupe, weight: rarity === 'common' ? 60 : rarity === 'rare' ? 25 : rarity === 'epic' ? 12 : 3,
}));

export const ALBUM_TOTAL = ALBUM_CARDS.length;

export function albumCard(id: string): AlbumCardDef | undefined {
  return ALBUM_CARDS.find((c) => c.id === id);
}

export function cardsOfRarity(rarity: CardRarity): readonly AlbumCardDef[] {
  return ALBUM_CARDS.filter((c) => c.rarity === rarity);
}

export type CardSource = 'game' | 'chest' | 'bonus' | 'tournament' | 'wheel' | 'event' | 'pass' | 'album';

/** Tirage d’une carte selon les poids de rareté (sans tenir compte de la possession). */
export function drawCard(rng: Rng = Math.random, source: CardSource = 'game'): AlbumCardDef {
  // Les cartes légendaires et épiques sont un peu plus probables depuis les coffres et le tournoi.
  const epicBoost = source === 'chest' || source === 'tournament' ? 1.5 : 1;
  const legBoost = source === 'chest' ? 1.5 : 1;
  const pool = ALBUM_CARDS.map((c) => ({
    c,
    w: c.weight * (c.rarity === 'epic' ? epicBoost : c.rarity === 'legendary' ? legBoost : 1),
  }));
  const total = pool.reduce((s, x) => s + x.w, 0);
  let roll = rng() * total;
  for (const x of pool) {
    roll -= x.w;
    if (roll < 0) return x.c;
  }
  return pool[pool.length - 1]!.c;
}

/** Tirage d’une carte d’une rareté minimale donnée (récompenses du pass / événements). */
export function drawCardOfRarity(rng: Rng, minRarity: CardRarity, _source: CardSource): AlbumCardDef {
  const order = RARITIES[minRarity].order;
  const pool = ALBUM_CARDS.filter((c) => RARITIES[c.rarity].order >= order);
  return pool[randomInt(rng, pool.length)] ?? ALBUM_CARDS[0]!;
}

export interface AlbumPersisted {
  owned: string[];
  /** Nombre d'exemplaires (doublons inclus) par carte. */
  counts: Record<string, number>;
  fragments: number;
  claimed: string[];
}

export function defaultAlbum(): AlbumPersisted {
  return { owned: [], counts: {}, fragments: 0, claimed: [] };
}

export function sanitizeAlbum(raw: unknown): AlbumPersisted {
  const base = defaultAlbum();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const owned = Array.isArray(d.owned) ? Array.from(new Set(d.owned.filter((x): x is string => typeof x === 'string' && !!albumCard(x)))) : [];
  const counts: Record<string, number> = {};
  for (const id of owned) {
    const c = d.counts && typeof d.counts === 'object' ? Number((d.counts as Record<string, unknown>)[id]) : 1;
    counts[id] = Math.max(1, Math.min(999, Math.floor(Number(c) || 1)));
  }
  const claimed = Array.isArray(d.claimed) ? Array.from(new Set(d.claimed.filter((x): x is string => typeof x === 'string'))) : [];
  return { owned, counts, fragments: Math.max(0, Math.min(999999, Math.floor(Number(d.fragments) || 0))), claimed };
}

export interface AddCardResult {
  album: AlbumPersisted;
  card: AlbumCardDef;
  isNew: boolean;
  fragments: number;
}

/** Ajoute une carte : nouvelle → collection ; doublon → fragments. */
export function addCard(album: AlbumPersisted, cardId: string): AddCardResult {
  const card = albumCard(cardId);
  if (!card) return { album, card: ALBUM_CARDS[0]!, isNew: false, fragments: 0 };
  const prevCount = album.counts[cardId] ?? 0;
  const isNew = prevCount === 0;
  const fragments = isNew ? 0 : card.dupeFragments;
  const next: AlbumPersisted = {
    ...album,
    owned: isNew ? [...album.owned, cardId] : album.owned,
    counts: { ...album.counts, [cardId]: Math.min(999, prevCount + 1) },
    fragments: album.fragments + fragments,
  };
  return { album: next, card, isNew, fragments };
}

export function completionRewardKey(rarity: CardRarity | 'all'): string {
  return rarity === 'all' ? 'album-all' : `album-${rarity}`;
}

export interface CompletionReward {
  key: string;
  label: string;
  rc: number;
  item?: string;
  passXp: number;
}

export const COMPLETION_REWARDS: readonly CompletionReward[] = [
  { key: 'album-common', label: 'Les 10 cartes communes', rc: 250, passXp: 60 },
  { key: 'album-rare', label: 'Les 8 cartes rares', rc: 500, passXp: 120 },
  { key: 'album-epic', label: 'Les 6 cartes épiques', rc: 1000, passXp: 200 },
  { key: 'album-legendary', label: 'Les 2 cartes légendaires', rc: 2500, item: 'title-collector', passXp: 300 },
  { key: 'album-all', label: 'Album complet (26 cartes)', rc: 5000, item: 'title-collector', passXp: 500 },
];

export function rarityComplete(album: AlbumPersisted, rarity: CardRarity): boolean {
  return cardsOfRarity(rarity).every((c) => (album.counts[c.id] ?? 0) > 0);
}

export function albumProgress(album: AlbumPersisted): { owned: number; total: number; ratio: number; byRarity: Record<CardRarity, { owned: number; total: number; complete: boolean }>; allComplete: boolean } {
  const byRarity = {} as Record<CardRarity, { owned: number; total: number; complete: boolean }>;
  for (const r of Object.keys(RARITIES) as CardRarity[]) {
    const defs = cardsOfRarity(r);
    const owned = defs.filter((c) => (album.counts[c.id] ?? 0) > 0).length;
    byRarity[r] = { owned, total: defs.length, complete: owned === defs.length };
  }
  const owned = album.owned.length;
  return { owned, total: ALBUM_TOTAL, ratio: owned / ALBUM_TOTAL, byRarity, allComplete: owned === ALBUM_TOTAL };
}

export function canClaimCompletion(album: AlbumPersisted, key: string): { ok: boolean; error?: string; reward?: CompletionReward } {
  const reward = COMPLETION_REWARDS.find((r) => r.key === key);
  if (!reward) return { ok: false, error: 'Récompense inconnue.' };
  if (album.claimed.includes(key)) return { ok: false, error: 'Récompense déjà réclamée.' };
  const complete = key === 'album-all' ? albumProgress(album).allComplete : rarityComplete(album, key.slice(6) as CardRarity);
  if (!complete) return { ok: false, error: 'Collection incomplète.' };
  return { ok: true, reward };
}

export function claimCompletion(album: AlbumPersisted, key: string): { ok: boolean; error?: string; album: AlbumPersisted; reward?: CompletionReward } {
  const c = canClaimCompletion(album, key);
  if (!c.ok) return { ok: false, error: c.error, album };
  return { ok: true, album: { ...album, claimed: [...album.claimed, key] }, reward: c.reward };
}

/** Échange de fragments contre une carte commune précise (coût 40 fragments). */
export const CRAFT_COST = 40;

export function craftCard(album: AlbumPersisted, cardId: string): { ok: boolean; error?: string; album: AlbumPersisted; card?: AlbumCardDef } {
  const card = albumCard(cardId);
  if (!card) return { ok: false, error: 'Carte inconnue.', album };
  if (card.rarity !== 'common') return { ok: false, error: 'Seules les cartes communes s’échangent contre des fragments.', album };
  if ((album.counts[cardId] ?? 0) > 0) return { ok: false, error: 'Carte déjà possédée.', album };
  if (album.fragments < CRAFT_COST) return { ok: false, error: `${CRAFT_COST} fragments requis.`, album };
  return {
    ok: true,
    card,
    album: {
      ...album,
      owned: [...album.owned, cardId],
      counts: { ...album.counts, [cardId]: 1 },
      fragments: album.fragments - CRAFT_COST,
    },
  };
}
