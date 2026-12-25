/**
 * Catalogue de progression (Phase 6) : courbe de niveaux, succès, missions,
 * boutique cosmétique, titres et classements locaux. Tout est 100 % virtuel
 * (Royal Chips offerts) : aucun achat réel, aucun avantage de jeu.
 * Le serveur possède un miroir de ces définitions dans server/src/progression.js.
 */

export type GameKey = 'roulette' | 'blackjack' | 'baccarat' | 'craps' | 'poker' | 'slots' | 'fortune-wheel' | 'arcade' | 'challenge' | 'astral-cascade' | 'astral-bonus' | 'other';

export const GAME_LABELS: Record<string, string> = {
  roulette: 'Roulette', blackjack: 'Blackjack', baccarat: 'Baccarat', craps: 'Craps', poker: 'Poker Texas Hold’em',
  slots: 'Machines à sous', wheel: 'Roue de la fortune', 'fortune-wheel': 'Roue de la Fortune', highcard: 'Carte haute', sicbo: 'Sic Bo', keno: 'Keno',
  lottery: 'Loterie', precision: 'Précision', challenge: 'Défi du jour', arcade: 'Arcade', other: 'Autres',
  'astral-cascade': 'Cascade Astrale 243', 'astral-bonus': 'Tour de bonus Astral',
};

export function normalizeGame(raw: string): GameKey {
  if (raw === 'roulette' || raw === 'blackjack' || raw === 'baccarat' || raw === 'craps' || raw === 'poker' || raw === 'slots') return raw;
  if (raw === 'fortune-wheel') return 'fortune-wheel';
  if (raw === 'challenge') return 'challenge';
  if (raw === 'astral-cascade' || raw === 'astral-bonus') return raw;
  if (raw === 'wheel' || raw === 'highcard' || raw === 'sicbo' || raw === 'keno' || raw === 'lottery' || raw === 'precision') return 'arcade';
  return 'other';
}

// ------------------------------------------------------------------ NIVEAUX
/** XP cumulée nécessaire pour atteindre le niveau n (niveau 1 = 0 XP). */
export function xpForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return 50 * (n - 1) * n;
}

/** Niveau correspondant à un total d'XP (courbe : 100 XP → niv. 2, 300 → 3, 1 000 → 5, 4 500 → 10). */
export function levelFromXp(xp: number): number {
  let level = 1;
  while (level < 100 && xp >= xpForLevel(level + 1)) level += 1;
  return level;
}

export function levelProgress(xp: number): { level: number; into: number; need: number; ratio: number } {
  const level = levelFromXp(xp);
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const into = Math.max(0, xp - base);
  const need = next - base;
  return { level, into, need, ratio: need > 0 ? Math.min(1, into / need) : 1 };
}

/** XP gagnée pour une partie selon la mise et le résultat net (raisonnable, non farmable en boucle infinie). */
export function xpForGame(bet: number, net: number): number {
  const base = 8;
  const stakeXp = Math.min(20, Math.floor(Math.max(0, bet) / 25));
  const winXp = net > 0 ? Math.min(60, 10 + Math.floor(net / 20)) : 4;
  return base + stakeXp + winXp;
}

// ------------------------------------------------------------------ TITRES
export interface TitleDef { id: string; label: string; cost: number; unlock?: { kind: 'level'; level: number } | { kind: 'achievement'; id: string } }
export const TITLES: TitleDef[] = [
  { id: 'title-new', label: 'Nouveau venu', cost: 0 },
  { id: 'title-regular', label: 'Habitué du hall', cost: 300 },
  { id: 'title-roulette', label: 'Roi de la Roulette', cost: 700 },
  { id: 'title-blackjack', label: 'As du Blackjack', cost: 700 },
  { id: 'title-poker', label: 'Requin du Poker', cost: 900 },
  { id: 'title-slots', label: 'Chasseur de Jackpot', cost: 800 },
  { id: 'title-hall', label: 'Légende du Hall', cost: 1500 },
  { id: 'title-croupier', label: 'Croupier en herbe', cost: 0, unlock: { kind: 'level', level: 5 } },
  { id: 'title-maitre', label: 'Maître des tables', cost: 0, unlock: { kind: 'level', level: 10 } },
  { id: 'title-icone', label: 'Icône du casino', cost: 0, unlock: { kind: 'level', level: 20 } },
  { id: 'title-millionnaire', label: 'Millionnaire virtuel', cost: 0, unlock: { kind: 'achievement', id: 'ach-wealth-25000' } },
  { id: 'title-jackpot', label: 'Élu du Jackpot', cost: 0, unlock: { kind: 'achievement', id: 'ach-jackpot' } },
  { id: 'title-legende', label: 'Légende du Royale', cost: 0, unlock: { kind: 'achievement', id: 'ach-career-legende' } },
  // Phase 41 — titres exclusifs gagnés pendant les événements saisonniers (non achetables).
  { id: 'title-couronne-minuit', label: 'Couronne de Minuit', cost: 0 },
  { id: 'title-highroller-star', label: 'Étoile du High-Roller', cost: 0 },
  { id: 'title-as-rouleaux', label: 'As des Rouleaux', cost: 0 },
];

// ------------------------------------------------------------------ BOUTIQUE
export type ShopCategory = 'avatar' | 'color' | 'frame' | 'title' | 'emote' | 'victory' | 'table';
export interface ShopItem {
  id: string;
  category: ShopCategory;
  name: string;
  description: string;
  price: number;
  /** Valeur d'équipement (identifiant d'avatar, couleur, classe CSS, libellé…). */
  value: string;
  emoji?: string;
  /** Objet exclusif de la Saison 2 : non achetable, obtenu en réclamant un palier. */
  seasonOnly?: boolean;
  /** Récompense exclusive d'événement saisonnier : non achetable, obtenue en réclamant l'objectif. */
  eventOnly?: boolean;
}

export const SHOP_CATEGORIES: Array<{ id: ShopCategory; label: string; equippedKey?: keyof Equipped }> = [
  { id: 'avatar', label: 'Avatars', equippedKey: 'avatar' },
  { id: 'color', label: 'Couleurs', equippedKey: 'color' },
  { id: 'frame', label: 'Cadres', equippedKey: 'frame' },
  { id: 'title', label: 'Titres', equippedKey: 'title' },
  { id: 'emote', label: 'Émotes', equippedKey: 'emote' },
  { id: 'victory', label: 'Animations de victoire', equippedKey: 'victory' },
  { id: 'table', label: 'Tapis de table', equippedKey: 'table' },
];

export const AVATAR_EMOJI: Record<string, string> = {
  fox: '🦊', wolf: '🐺', owl: '🦉', tiger: '🐯', panda: '🐼', falcon: '🦅', shark: '🦈', viper: '🐍',
  dragon: '🐉', unicorn: '🦄', lion: '🦁', panther: '🐆', cobra: '🐍', phoenix: '🕊️',
};

export const AVATAR_ACCENT: Record<string, string> = {
  fox: '#ff9d4d', wolf: '#8fa8c8', owl: '#c9a36b', tiger: '#ffb347', panda: '#e8e4dc', falcon: '#7fd0ff',
  shark: '#5c8fe0', viper: '#7ddc7d', dragon: '#ff5a3c', unicorn: '#f0a6ff', lion: '#ffc94d', panther: '#a78bfa',
  cobra: '#9be86b', phoenix: '#ff7b54',
};

export const FREE_AVATARS = ['fox', 'wolf', 'owl', 'tiger', 'panda', 'falcon', 'shark', 'viper'];

export const COLORS: Array<{ id: string; label: string; value: string }> = [
  { id: 'color-gold', label: 'Or classique', value: '#e7b64a' },
  { id: 'color-emerald', label: 'Émeraude', value: '#39c98a' },
  { id: 'color-sapphire', label: 'Saphir', value: '#5b9dff' },
  { id: 'color-ruby', label: 'Rubis', value: '#ef5a6f' },
  { id: 'color-violet', label: 'Améthyste', value: '#a78bfa' },
  { id: 'color-rose', label: 'Rose poudré', value: '#ff8fb8' },
  { id: 'color-cyan', label: 'Turquoise', value: '#3fd8d8' },
];

export const FRAMES: Array<{ id: string; label: string; value: string }> = [
  { id: 'frame-classic', label: 'Cadre classique', value: 'classic' },
  { id: 'frame-gold', label: 'Cadre doré', value: 'gold' },
  { id: 'frame-neon', label: 'Cadre néon', value: 'neon' },
  { id: 'frame-royal', label: 'Cadre royal', value: 'royal' },
  { id: 'frame-floral', label: 'Cadre floral', value: 'floral' },
  { id: 'frame-legende', label: 'Cadre légende', value: 'legend' },
];

export const EMOTE_PACKS: Array<{ id: string; label: string; value: string; emotes: string[] }> = [
  { id: 'emote-party', label: 'Émotes fête', value: 'party', emotes: ['🥳', '🎉', '🎊', '🍾', '🎁'] },
  { id: 'emote-royal', label: 'Émotes royales', value: 'royal', emotes: ['👑', '💎', '🏆', '♛', '✨'] },
  { id: 'emote-comet', label: 'Émotes Comète', value: 'comet', emotes: ['☄️', '🌠', '✨', '🌌', '💫'] },
  { id: 'emote-legende', label: 'Émotes légende', value: 'legend', emotes: ['🏆', '👑', '💫', '⚜️', '🎖️'] },
];

export const VICTORY_ANIMATIONS: Array<{ id: string; label: string; value: string; description: string }> = [
  { id: 'victory-gold', label: 'Pluie d’or', value: 'gold', description: 'Une pluie de pièces dorées à chaque gain.' },
  { id: 'victory-royal', label: 'Éclat royal', value: 'royal', description: 'Un halo royal autour de la table.' },
  { id: 'victory-fireworks', label: 'Feux d’artifice', value: 'fireworks', description: 'Des feux d’artifice multicolores.' },
  { id: 'effect-kraken', label: 'Tempête du Kraken', value: 'kraken', description: 'Éclairs et pluie tropicale autour de la table.' },
];

export const TABLE_THEMES: Array<{ id: string; label: string; value: string; felt: string; description: string }> = [
  { id: 'table-classic', label: 'Vert classique', value: 'classic', felt: '#123b2c', description: 'Le tapis vert d’origine.' },
  { id: 'table-bordeaux', label: 'Bordeaux royal', value: 'bordeaux', felt: '#4a1224', description: 'Un tapis bordeaux profond.' },
  { id: 'table-night', label: 'Bleu nuit', value: 'night', felt: '#10224a', description: 'Un tapis bleu nuit étoilé.' },
  { id: 'table-gold', label: 'Or et noir', value: 'gold', felt: '#2a2214', description: 'Un tapis noir et or.' },
  { id: 'table-nebula', label: 'Tapis Nébuleuse', value: 'nebula', felt: '#241a5e', description: 'Un tapis nébuleux constellé d’étoiles.' },
];

export const SHOP_ITEMS: ShopItem[] = [
  // Avatars premium
  { id: 'avatar-dragon', category: 'avatar', name: 'Dragon', description: 'Avatar légendaire flamboyant.', price: 1500, value: 'dragon', emoji: '🐉' },
  { id: 'avatar-unicorn', category: 'avatar', name: 'Licorne', description: 'Avatar féerique.', price: 1200, value: 'unicorn', emoji: '🦄' },
  { id: 'avatar-lion', category: 'avatar', name: 'Lion', description: 'Le roi de la savane.', price: 900, value: 'lion', emoji: '🦁' },
  { id: 'avatar-panther', category: 'avatar', name: 'Panthère', description: 'Silencieuse et élégante.', price: 800, value: 'panther', emoji: '🐆' },
  { id: 'avatar-cobra', category: 'avatar', name: 'Cobra', description: 'Regard hypnotique.', price: 800, value: 'cobra', emoji: '🐍' },
  { id: 'avatar-phoenix', category: 'avatar', name: 'Phénix', description: 'Renaît de ses cendres.', price: 2000, value: 'phoenix', emoji: '🕊️' },
  // Couleurs
  { id: 'color-gold', category: 'color', name: 'Or classique', description: 'Teinte dorée par défaut.', price: 0, value: '#e7b64a' },
  { id: 'color-emerald', category: 'color', name: 'Émeraude', description: 'Teinte verte lumineuse.', price: 400, value: '#39c98a' },
  { id: 'color-sapphire', category: 'color', name: 'Saphir', description: 'Teinte bleue profonde.', price: 500, value: '#5b9dff' },
  { id: 'color-ruby', category: 'color', name: 'Rubis', description: 'Teinte rouge passion.', price: 500, value: '#ef5a6f' },
  { id: 'color-violet', category: 'color', name: 'Améthyste', description: 'Teinte violette.', price: 600, value: '#a78bfa' },
  { id: 'color-rose', category: 'color', name: 'Rose poudré', description: 'Teinte rose tendre.', price: 400, value: '#ff8fb8' },
  { id: 'color-cyan', category: 'color', name: 'Turquoise', description: 'Teinte turquoise.', price: 500, value: '#3fd8d8' },
  // Cadres
  { id: 'frame-classic', category: 'frame', name: 'Cadre classique', description: 'Fin liseré doré.', price: 0, value: 'classic' },
  { id: 'frame-gold', category: 'frame', name: 'Cadre doré', description: 'Un cadre en or massif.', price: 600, value: 'gold' },
  { id: 'frame-neon', category: 'frame', name: 'Cadre néon', description: 'Halo néon lumineux.', price: 800, value: 'neon' },
  { id: 'frame-royal', category: 'frame', name: 'Cadre royal', description: 'Couronne et pourpre.', price: 1200, value: 'royal' },
  { id: 'frame-floral', category: 'frame', name: 'Cadre floral', description: 'Guirlande de fleurs.', price: 900, value: 'floral' },
  // Titres
  { id: 'title-new', category: 'title', name: 'Nouveau venu', description: 'Le titre de départ.', price: 0, value: 'title-new' },
  { id: 'title-regular', category: 'title', name: 'Habitué du hall', description: 'Pour les fidèles du casino.', price: 300, value: 'title-regular' },
  { id: 'title-roulette', category: 'title', name: 'Roi de la Roulette', description: 'Les chanceux de la roulette.', price: 700, value: 'title-roulette' },
  { id: 'title-blackjack', category: 'title', name: 'As du Blackjack', description: 'Pour les as du 21.', price: 700, value: 'title-blackjack' },
  { id: 'title-poker', category: 'title', name: 'Requin du Poker', description: 'Redoutable au Hold’em.', price: 900, value: 'title-poker' },
  { id: 'title-slots', category: 'title', name: 'Chasseur de Jackpot', description: 'Toujours sur les rouleaux.', price: 800, value: 'title-slots' },
  { id: 'title-hall', category: 'title', name: 'Légende du Hall', description: 'Le titre le plus prestigieux.', price: 1500, value: 'title-hall' },
  // Phase 41 — titres exclusifs des événements saisonniers (débloqués en réclamant l'objectif, non achetables).
  { id: 'title-couronne-minuit', category: 'title', name: 'Couronne de Minuit', description: 'Récompense exclusive de la Semaine du Nouvel An.', price: 0, value: 'title-couronne-minuit', emoji: '🏷️', eventOnly: true },
  { id: 'title-highroller-star', category: 'title', name: 'Étoile du High-Roller', description: 'Récompense exclusive de la Nuit High-Roller.', price: 0, value: 'title-highroller-star', emoji: '🏷️', eventOnly: true },
  { id: 'title-as-rouleaux', category: 'title', name: 'As des Rouleaux', description: 'Récompense exclusive du Week-end Machines.', price: 0, value: 'title-as-rouleaux', emoji: '🏷️', eventOnly: true },
  // Émotes
  { id: 'emote-party', category: 'emote', name: 'Émotes fête', description: '5 émotes festives pour le chat.', price: 250, value: 'party', emoji: '🥳' },
  { id: 'emote-royal', category: 'emote', name: 'Émotes royales', description: '5 émotes royales pour le chat.', price: 400, value: 'royal', emoji: '👑' },
  // Phase 21 — cosmétiques de la Saison 2 « Devenir une légende » (récompenses de carrière, non achetables).
  { id: 'frame-legende', category: 'frame', name: 'Cadre légende', description: 'Un cadre doré et pourpre, récompense de la Saison 2.', price: 0, value: 'legend', emoji: '🖼️', seasonOnly: true },
  { id: 'emote-legende', category: 'emote', name: 'Émotes légende', description: '5 émotes de légende, récompense de la Saison 2.', price: 0, value: 'legend', emoji: '🎖️', seasonOnly: true },
  { id: 'emote-comet', category: 'emote', name: 'Émotes Comète', description: '5 émotes astrales, récompense de la Saison 2.', price: 0, value: 'comet', emoji: '☄️', seasonOnly: true },
  // Animations de victoire
  { id: 'victory-gold', category: 'victory', name: 'Pluie d’or', description: 'Une pluie de pièces à chaque gain.', price: 500, value: 'gold', emoji: '🪙' },
  { id: 'victory-royal', category: 'victory', name: 'Éclat royal', description: 'Un halo royal autour de la table.', price: 800, value: 'royal', emoji: '✨' },
  { id: 'victory-fireworks', category: 'victory', name: 'Feux d’artifice', description: 'Des feux d’artifice multicolores.', price: 1000, value: 'fireworks', emoji: '🎆' },
  { id: 'effect-kraken', category: 'victory', name: 'Tempête du Kraken', description: 'Éclairs et pluie tropicale, récompense de la Saison 2.', price: 0, value: 'kraken', emoji: '🌩️', seasonOnly: true },
  // Tapis de table
  { id: 'table-classic', category: 'table', name: 'Vert classique', description: 'Le tapis vert d’origine.', price: 0, value: 'classic' },
  { id: 'table-bordeaux', category: 'table', name: 'Bordeaux royal', description: 'Un tapis bordeaux profond.', price: 450, value: 'bordeaux' },
  { id: 'table-night', category: 'table', name: 'Bleu nuit', description: 'Un tapis bleu nuit.', price: 450, value: 'night' },
  { id: 'table-gold', category: 'table', name: 'Or et noir', description: 'Un tapis noir et or.', price: 800, value: 'gold' },
  { id: 'table-nebula', category: 'table', name: 'Tapis Nébuleuse', description: 'Un tapis constellé, récompense de la Saison 2.', price: 0, value: 'nebula', seasonOnly: true },
];

export function shopItem(id: string): ShopItem | undefined {
  const found = SHOP_ITEMS.find((i) => i.id === id);
  if (found) return found;
  // Titres débloqués par niveau ou succès : équipables sans achat dès qu'ils sont mérités.
  const t = TITLES.find((x) => x.id === id && x.unlock);
  if (!t || !t.unlock) return undefined;
  return {
    id: t.id, category: 'title', name: t.label, price: 0, value: t.id,
    description: t.unlock.kind === 'level' ? `Se débloque au niveau ${t.unlock.level}.` : 'Se débloque par un succès.',
  };
}

/** Objets gratuits possédés au départ (hors récompenses exclusives de saison). */
export const STARTER_ITEMS = SHOP_ITEMS.filter((i) => i.price === 0 && !i.seasonOnly && !i.eventOnly).map((i) => i.id).concat(['emote-default']);

export interface Equipped {
  avatar: string;
  color: string;
  frame: string;
  title: string;
  emote: string;
  victory: string;
  table: string;
}

/** Valeurs équipées : avatar = identifiant d'avatar, couleur = code hexadécimal, cadre/tapis = valeur courte. */
export function defaultEquipped(): Equipped {
  return { avatar: 'fox', color: '#e7b64a', frame: 'classic', title: 'title-new', emote: '', victory: '', table: 'classic' };
}

export function titleLabel(id: string): string {
  return TITLES.find((t) => t.id === id)?.label ?? 'Nouveau venu';
}
export function frameValue(id: string): string {
  if (FRAMES.some((f) => f.value === id)) return id;
  return FRAMES.find((f) => f.id === id)?.value ?? 'classic';
}
export function colorValue(id: string): string {
  if (/^#[0-9a-f]{3,8}$/i.test(id)) return id;
  return COLORS.find((c) => c.id === id || c.value === id)?.value ?? '#e7b64a';
}
export function colorId(value: string): string {
  return COLORS.find((c) => c.value === value || c.id === value)?.id ?? 'color-gold';
}
export function frameId(value: string): string {
  return FRAMES.find((f) => f.value === value || f.id === value)?.id ?? 'frame-classic';
}
export function tableId(value: string): string {
  return TABLE_THEMES.find((t) => t.value === value || t.id === value)?.id ?? 'table-classic';
}
export function emotePack(value: string): string[] {
  return EMOTE_PACKS.find((p) => p.value === value)?.emotes ?? [];
}
export function tableFelt(value: string): string {
  return TABLE_THEMES.find((t) => t.value === value || t.id === value)?.felt ?? '#123b2c';
}
export function victoryLabel(value: string): string {
  return VICTORY_ANIMATIONS.find((v) => v.value === value || v.id === value)?.label ?? '';
}
export function emotePackId(value: string): string {
  return EMOTE_PACKS.find((p) => p.value === value || p.id === value)?.id ?? 'emote-default';
}

/** Titres débloqués par niveau ou succès (offerts, non achetables). */
export function titlesUnlockedBy(level: number, achievements: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const t of TITLES) {
    if (!t.unlock) continue;
    if (t.unlock.kind === 'level' && level >= t.unlock.level) out.push(t.id);
    if (t.unlock.kind === 'achievement' && achievements[t.unlock.id]) out.push(t.id);
  }
  return out;
}

// ------------------------------------------------------------------ SUCCÈS (26)
export interface AchievementStats {
  played: number; wins: number; losses: number; staked: number; won: number; bestWin: number;
  jackpots: number; streak: number; bestStreak: number; onlineWins: number; sngWins: number;
  missionsClaimed: number; purchases: number;
  /** Lot 38 — compteurs mobile (succès liés au téléphone). */
  mobileHands?: number; landscapeHands?: number; fullscreenOpens?: number; hapticWins?: number; sessionResumes?: number;
  games: Record<string, { played: number; wins: number; won: number; bestWin: number }>;
  gamesSeen: string[];
}
export interface AchievementContext extends AchievementStats {
  xp: number;
  balance: number;
  dailyStreak: number;
  owned: number;
  /** Phase 20 — carrière solo et Salle Prestige. */
  careerChapters: number;
  careerReplays: number;
  prestigeVisits: number;
  prestigeRounds: number;
  prestigeWagered: number;
  /** Phase 21 — baccara, craps et Ligue hebdomadaire. */
  baccaratWins: number;
  baccaratBankerWins: number;
  baccaratNaturals: number;
  crapsWins: number;
  crapsNetWon: number;
  leagueSessions: number;
  leagueNet: number;
  leagueBestNet: number;
  leagueTiers: number;
  /** Phase 24 — Roue de la Fortune, machines et fréquentation. */
  slotsSpins: number;
  slotsNetWon: number;
  wheelSpins: number;
  wheelWins: number;
  wheelNetWon: number;
  wheelBestMultiplier: number;
  casinoVisits: number;
  distinctRooms: number;
  /** Phase 25 — Cabaret d’Or, Keno et Sic Bo. */
  cabaretShows: number;
  kenoPlays: number;
  kenoWins: number;
  kenoBestHits: number;
  sicboRolls: number;
  sicboWins: number;
  /** Phase 26 — Grand Tournoi, rang, Belvédère et décorations. */
  grandTournoisPlayed: number;
  grandTournoiTop5: number;
  grandTournoiWins: number;
  rankUps: number;
  playerRank: number;
  belvedereVisits: number;
  belvedereRounds: number;
  decorationsOwned: number;
  decorationsApplied: number;
  paiGowPlays: number;
  paiGowWins: number;
  cheminPlays: number;
  cheminWins: number;
  grandSoirNights: number;
  exhibitionPlays: number;
  lagoonVisits: number;
  roueSpins: number;
  roueWins: number;
  table3dPlays: number;
  soirWins: number;
  /** Phase 34 — Le Studio, Grand Quiz, Blackjack Switch et jackpot personnel. */
  studioVisits?: number;
  quizPlays?: number;
  quizWins?: number;
  quizPerfects?: number;
  quizBestCorrect?: number;
  quizCorrectTotal?: number;
  switchPlays?: number;
  switchWins?: number;
  switchHandsWon?: number;
  personalJackpotWins?: number;
  personalJackpotWon?: number;
  /** Phase 35 — Les Enchères, Baccarat Royal et Cascades. */
  auctionVisits?: number;
  auctionPlays?: number;
  auctionBids?: number;
  auctionLotsWon?: number;
  auctionExclusiveWon?: number;
  auctionSpent?: number;
  royalPlays?: number;
  royalWins?: number;
  royalPairWins?: number;
  cascadeSpins?: number;
  cascadeWins?: number;
  cascadeFreeSpins?: number;
  cascadeBonusTriggers?: number;
  /** Phase 41 — Tournoi Royal en direct et événements saisonniers. */
  liveTournamentsPlayed?: number;
  liveTournamentsWon?: number;
  liveTournamentsTop3?: number;
  liveTournamentHands?: number;
  liveTournamentWinnings?: number;
  eventBonusesClaimed?: number;
  eventExclusivesClaimed?: number;
  /** Étape 3 — Le Turf : paris gagnants et couplés gagnants (désordre). */
  turfWins?: number;
  turfForecastWins?: number;
  /** Étape 3 — Le Cercle : mains jouées, royale et relances gagnantes au Caribbean Stud, série au Casino War. */
  cercleHandsPlayed?: number;
  cercleCaribbeanRoyals?: number;
  cercleCaribbeanQualifiedWins?: number;
  cercleWarBestStreak?: number;
}
export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  xp: number;
  reward?: number;
  progress: (ctx: AchievementContext) => { value: number; target: number };
}
const p = (value: number, target: number) => ({ value: Math.min(value, target), target });

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'ach-first-game', name: 'Première partie', description: 'Jouer une première partie.', icon: '🎲', xp: 30, reward: 100, progress: (c) => p(c.played, 1) },
  { id: 'ach-first-win', name: 'Première victoire', description: 'Gagner une partie.', icon: '🏅', xp: 40, progress: (c) => p(c.wins, 1) },
  { id: 'ach-win-1000', name: 'Gros gain', description: 'Gagner 1 000 RC sur une seule partie.', icon: '💰', xp: 60, reward: 100, progress: (c) => p(c.bestWin, 1000) },
  { id: 'ach-win-5000', name: 'Gain exceptionnel', description: 'Gagner 5 000 RC sur une seule partie.', icon: '💎', xp: 120, reward: 300, progress: (c) => p(c.bestWin, 5000) },
  { id: 'ach-jackpot', name: 'Jackpot !', description: 'Décrocher un jackpot à une machine à sous.', icon: '🎰', xp: 100, reward: 250, progress: (c) => p(c.jackpots, 1) },
  { id: 'ach-games-10', name: 'Dix parties', description: 'Jouer 10 parties.', icon: '🎯', xp: 40, progress: (c) => p(c.played, 10) },
  { id: 'ach-games-50', name: 'Cinquantaine', description: 'Jouer 50 parties.', icon: '🎖️', xp: 90, reward: 150, progress: (c) => p(c.played, 50) },
  { id: 'ach-games-100', name: 'Centurion', description: 'Jouer 100 parties.', icon: '🏆', xp: 180, reward: 400, progress: (c) => p(c.played, 100) },
  { id: 'ach-level-5', name: 'Niveau 5', description: 'Atteindre le niveau 5.', icon: '⭐', xp: 50, reward: 150, progress: (c) => p(levelFromXp(c.xp), 5) },
  { id: 'ach-level-10', name: 'Niveau 10', description: 'Atteindre le niveau 10.', icon: '🌟', xp: 100, reward: 300, progress: (c) => p(levelFromXp(c.xp), 10) },
  { id: 'ach-level-20', name: 'Niveau 20', description: 'Atteindre le niveau 20.', icon: '👑', xp: 200, reward: 800, progress: (c) => p(levelFromXp(c.xp), 20) },
  { id: 'ach-poker-win', name: 'As du tapis vert', description: 'Gagner une partie de poker.', icon: '♠️', xp: 60, reward: 100, progress: (c) => p(c.games.poker?.wins ?? 0, 1) },
  { id: 'ach-roulette-lucky', name: 'Roulette chanceuse', description: 'Gagner 5 parties de roulette.', icon: '🔴', xp: 70, reward: 150, progress: (c) => p(c.games.roulette?.wins ?? 0, 5) },
  { id: 'ach-blackjack-win', name: 'Vingt-et-un', description: 'Gagner une partie de blackjack.', icon: '🃏', xp: 50, progress: (c) => p(c.games.blackjack?.wins ?? 0, 1) },
  { id: 'ach-baccarat-win', name: 'Chance du baccara', description: 'Gagner une partie de baccarat.', icon: '♦️', xp: 50, progress: (c) => p(c.games.baccarat?.wins ?? 0, 1) },
  { id: 'ach-craps-win', name: 'Lanceur de dés', description: 'Gagner une partie de craps.', icon: '🎲', xp: 50, progress: (c) => p(c.games.craps?.wins ?? 0, 1) },
  { id: 'ach-slots-25', name: 'Accro aux rouleaux', description: 'Jouer 25 tours de machine à sous.', icon: '🍒', xp: 60, progress: (c) => p(c.games.slots?.played ?? 0, 25) },
  { id: 'ach-explorer', name: 'Explorateur', description: 'Essayer 5 jeux différents.', icon: '🧭', xp: 80, reward: 100, progress: (c) => p(c.gamesSeen.length, 5) },
  { id: 'ach-high-roller', name: 'Gros joueur', description: 'Miser 500 RC sur une seule partie.', icon: '💵', xp: 70, progress: (c) => p(c.staked, 500) },
  { id: 'ach-wealth-25000', name: 'Fortune', description: 'Atteindre 25 000 RC de solde.', icon: '🪙', xp: 150, reward: 500, progress: (c) => p(c.balance, 25000) },
  { id: 'ach-streak-5', name: 'Série de 5', description: 'Gagner 5 parties de suite.', icon: '🔥', xp: 100, reward: 200, progress: (c) => p(c.bestStreak, 5) },
  { id: 'ach-daily-7', name: 'Fidèle', description: 'Atteindre une série de connexion de 7 jours.', icon: '📅', xp: 100, reward: 300, progress: (c) => p(c.dailyStreak, 7) },
  { id: 'ach-missions-10', name: 'Chasseur de missions', description: 'Réclamer 10 missions.', icon: '📜', xp: 80, progress: (c) => p(c.missionsClaimed, 10) },
  { id: 'ach-shop-first', name: 'Client de la boutique', description: 'Acheter un objet cosmétique.', icon: '🛍️', xp: 40, progress: (c) => p(c.purchases, 1) },
  { id: 'ach-sng-win', name: 'Roi du tournoi', description: 'Remporter un Sit & Go.', icon: '🥇', xp: 120, reward: 300, progress: (c) => p(c.sngWins, 1) },
  { id: 'ach-collector', name: 'Collectionneur', description: 'Posséder 8 objets cosmétiques.', icon: '🎁', xp: 80, progress: (c) => p(c.owned, 8) },
  { id: 'ach-astral-cascade-win', name: 'Pluie d’étoiles', description: 'Gagner un tour à Cascade Astrale 243.', icon: '🪐', xp: 60, reward: 120, progress: (c) => p(c.games['astral-cascade']?.wins ?? 0, 1) },
  { id: 'ach-astral-cascade-5', name: 'Cascade cosmique', description: 'Jouer 5 tours à Cascade Astrale 243.', icon: '🌠', xp: 70, progress: (c) => p(c.games['astral-cascade']?.played ?? 0, 5) },
  { id: 'ach-astral-wheel-3', name: 'Roue des astres', description: 'Jouer 3 tours au Tour de bonus Astral.', icon: '🎡', xp: 60, reward: 100, progress: (c) => p(c.games['astral-bonus']?.played ?? 0, 3) },
  { id: 'ach-astral-regular', name: 'Habitué du Salon Astral', description: 'Jouer 10 tours à Cascade Astrale 243 ou au Tour de bonus Astral.', icon: '🌌', xp: 90, reward: 150, progress: (c) => p((c.games['astral-cascade']?.played ?? 0) + (c.games['astral-bonus']?.played ?? 0), 10) },
  // Phase 20 — carrière « Devenir un habitué » et Salle Prestige.
  { id: 'ach-career-first', name: 'Premier chapitre', description: 'Terminer le premier chapitre de la carrière.', icon: '📖', xp: 50, reward: 100, progress: (c) => p(c.careerChapters, 1) },
  { id: 'ach-career-3', name: 'Sur la voie de l’habitué', description: 'Terminer 3 chapitres de la carrière.', icon: '🎬', xp: 80, reward: 150, progress: (c) => p(c.careerChapters, 3) },
  { id: 'ach-career-habituel', name: 'Habitué du Royale', description: 'Terminer les 10 chapitres de la carrière.', icon: '🏅', xp: 180, reward: 500, progress: (c) => p(c.careerChapters, 10) },
  { id: 'ach-career-replay', name: 'Deuxième séance', description: 'Rejouer un chapitre de carrière déjà terminé.', icon: '🔁', xp: 50, reward: 100, progress: (c) => p(c.careerReplays, 1) },
  { id: 'ach-prestige-enter', name: 'Les portes dorées', description: 'Entrer pour la première fois en Salle Prestige.', icon: '🚪', xp: 60, reward: 150, progress: (c) => p(c.prestigeVisits, 1) },
  { id: 'ach-prestige-roulette', name: 'Premiers pas au Prestige', description: 'Jouer 3 manches en Salle Prestige.', icon: '🎩', xp: 80, reward: 200, progress: (c) => p(c.prestigeRounds, 3) },
  { id: 'ach-prestige-highroller', name: 'Gros miseur du Prestige', description: 'Miser 500 RC en Salle Prestige.', icon: '💎', xp: 100, reward: 250, progress: (c) => p(c.prestigeWagered, 500) },
  { id: 'ach-prestige-regular', name: 'Habitué du Prestige', description: 'Jouer 10 manches en Salle Prestige.', icon: '👑', xp: 120, reward: 300, progress: (c) => p(c.prestigeRounds, 10) },
  // Phase 21 — baccara, craps, saison 2 et Ligue hebdomadaire.
  { id: 'ach-baccarat-punto', name: 'Punto Banco', description: 'Gagner 10 mains au baccara.', icon: '🃏', xp: 90, reward: 200, progress: (c) => p(c.baccaratWins, 10) },
  { id: 'ach-baccarat-banquier', name: 'La banque gagne', description: 'Gagner 5 mains en misant sur la Banque.', icon: '🏦', xp: 100, reward: 250, progress: (c) => p(c.baccaratBankerWins, 5) },
  { id: 'ach-baccarat-naturel', name: 'Neuf naturel', description: 'Gagner une main avec un naturel au baccara.', icon: '9️⃣', xp: 80, reward: 200, progress: (c) => p(c.baccaratNaturals, 1) },
  { id: 'ach-craps-point', name: 'Point fait', description: 'Gagner 5 lancers au craps.', icon: '🎲', xp: 90, reward: 200, progress: (c) => p(c.crapsWins, 5) },
  { id: 'ach-craps-gagnant', name: 'Beau tapis au craps', description: 'Gagner 200 RC nets au craps.', icon: '💵', xp: 100, reward: 250, progress: (c) => p(c.crapsNetWon, 200) },
  { id: 'ach-career-legende', name: 'Devenir une légende', description: 'Terminer les 20 chapitres de la carrière.', icon: '🏆', xp: 250, reward: 1000, progress: (c) => p(c.careerChapters, 20) },
  { id: 'ach-league-first', name: 'Premier tour de piste', description: 'Enregistrer une session dans la Ligue hebdomadaire.', icon: '🏁', xp: 60, reward: 100, progress: (c) => p(c.leagueSessions, 1) },
  { id: 'ach-league-300', name: 'Semaine dorée', description: 'Atteindre 300 RC de gain net sur une semaine de Ligue.', icon: '🌟', xp: 120, reward: 300, progress: (c) => p(c.leagueBestNet, 300) },
  { id: 'ach-league-palier', name: 'Marche du podium', description: 'Réclamer un palier de la Ligue hebdomadaire.', icon: '🏅', xp: 100, reward: 250, progress: (c) => p(c.leagueTiers, 1) },
  // Phase 23 — salle des machines refondue, 4 nouvelles machines et jackpot commun.
  { id: 'ach-p23-slots-50', name: 'Habitué des rouleaux', description: 'Jouer 50 tours de machine à sous.', icon: '🎰', xp: 80, reward: 150, progress: (c) => p(c.games.slots?.played ?? 0, 50) },
  { id: 'ach-p23-slots-150', name: 'Roi de la salle des machines', description: 'Jouer 150 tours de machine à sous.', icon: '🎡', xp: 140, reward: 300, progress: (c) => p(c.games.slots?.played ?? 0, 150) },
  { id: 'ach-p23-slots-wins-10', name: 'Dix gains sur les rouleaux', description: 'Gagner 10 tours de machine à sous.', icon: '🍒', xp: 70, reward: 120, progress: (c) => p(c.games.slots?.wins ?? 0, 10) },
  { id: 'ach-p23-slot-best-500', name: 'Gain royal sur les rouleaux', description: 'Gagner 500 RC sur un seul tour de machine à sous.', icon: '💰', xp: 90, reward: 180, progress: (c) => p(c.games.slots?.bestWin ?? 0, 500) },
  { id: 'ach-p23-jackpot-2', name: 'Double jackpot', description: 'Décrocher 2 jackpots à la salle des machines.', icon: '🏆', xp: 120, reward: 250, progress: (c) => p(c.jackpots, 2) },
  { id: 'ach-p23-jackpot-5', name: 'Légende du jackpot', description: 'Décrocher 5 jackpots à la salle des machines.', icon: '👑', xp: 180, reward: 500, progress: (c) => p(c.jackpots, 5) },
  // Phase 24 — Roue de la Fortune, fréquentation et gens du casino.
  { id: 'ach-p24-wheel-first', name: 'Premier tour de roue', description: 'Jouer un tour à la Roue de la Fortune du hall.', icon: '🎡', xp: 50, reward: 100, progress: (c) => p(c.games['fortune-wheel']?.played ?? 0, 1) },
  { id: 'ach-p24-wheel-10', name: 'Adepte de la roue', description: 'Jouer 10 tours à la Roue de la Fortune.', icon: '🎠', xp: 80, reward: 150, progress: (c) => p(c.games['fortune-wheel']?.played ?? 0, 10) },
  { id: 'ach-p24-wheel-50', name: 'Maître de la roue', description: 'Jouer 50 tours à la Roue de la Fortune.', icon: '🏵️', xp: 150, reward: 350, progress: (c) => p(c.games['fortune-wheel']?.played ?? 0, 50) },
  { id: 'ach-p24-wheel-wins-5', name: 'Cinq gains sur la roue', description: 'Gagner 5 tours à la Roue de la Fortune.', icon: '💫', xp: 90, reward: 180, progress: (c) => p(c.games['fortune-wheel']?.wins ?? 0, 5) },
  { id: 'ach-p24-wheel-x5', name: 'Le multiplicateur ×5', description: 'Décrocher un multiplicateur ×5 ou plus à la Roue de la Fortune.', icon: '✨', xp: 120, reward: 250, progress: (c) => p(c.wheelBestMultiplier, 5) },
  { id: 'ach-p24-wheel-net-500', name: 'Banque de la roue', description: 'Gagner 500 RC nets à la Roue de la Fortune.', icon: '💰', xp: 140, reward: 300, progress: (c) => p(c.wheelNetWon, 500) },
  { id: 'ach-p24-casino-100', name: 'Pilier du Royale', description: 'Entrer 100 fois dans les salles du casino.', icon: '🏛️', xp: 120, reward: 250, progress: (c) => p(c.casinoVisits, 100) },
  { id: 'ach-p24-rooms-8', name: 'Tour du propriétaire', description: 'Visiter 8 salles différentes du casino.', icon: '🗺️', xp: 100, reward: 200, progress: (c) => p(c.distinctRooms, 8) },
  // Phase 25 — Le Cabaret d’Or, le Keno et le Sic Bo.
  { id: 'ach-p25-cabaret-first', name: 'Premier rideau', description: 'Voir un spectacle au Cabaret d’Or.', icon: '🎭', xp: 60, reward: 120, progress: (c) => p(c.cabaretShows, 1) },
  { id: 'ach-p25-cabaret-5', name: 'Habitué du Cabaret', description: 'Voir 5 spectacles au Cabaret d’Or.', icon: '🎪', xp: 120, reward: 250, progress: (c) => p(c.cabaretShows, 5) },
  { id: 'ach-p25-keno-first', name: 'Premier ticket Keno', description: 'Jouer un ticket de Keno.', icon: '🔢', xp: 50, reward: 100, progress: (c) => p(c.kenoPlays, 1) },
  { id: 'ach-p25-keno-10', name: 'Adepte du Keno', description: 'Jouer 10 tickets de Keno.', icon: '🧮', xp: 90, reward: 180, progress: (c) => p(c.kenoPlays, 10) },
  { id: 'ach-p25-keno-hits-5', name: 'Cinq numéros', description: 'Trouver 5 numéros sur un même tirage Keno.', icon: '🎯', xp: 130, reward: 280, progress: (c) => p(c.kenoBestHits, 5) },
  { id: 'ach-p25-sicbo-first', name: 'Premier lancer Sic Bo', description: 'Lancer les trois dés au Sic Bo.', icon: '🎲', xp: 50, reward: 100, progress: (c) => p(c.sicboRolls, 1) },
  { id: 'ach-p25-sicbo-10', name: 'Adepte du Sic Bo', description: 'Lancer 10 fois les dés au Sic Bo.', icon: '🎲', xp: 90, reward: 180, progress: (c) => p(c.sicboRolls, 10) },
  { id: 'ach-p25-sicbo-wins-5', name: 'Cinq lancers gagnants', description: 'Gagner 5 lancers au Sic Bo.', icon: '🍀', xp: 130, reward: 280, progress: (c) => p(c.sicboWins, 5) },
  // Phase 26 — Le Grand Tournoi, le rang et le Belvédère.
  { id: 'ach-p26-tournoi-first', name: 'Premier Grand Tournoi', description: 'Jouer un Grand Tournoi quotidien.', icon: '🏟️', xp: 60, reward: 120, progress: (c) => p(c.grandTournoisPlayed, 1) },
  { id: 'ach-p26-tournoi-podium', name: 'Podium du jour', description: 'Terminer dans le top 5 d’un Grand Tournoi.', icon: '🏅', xp: 100, reward: 220, progress: (c) => p(c.grandTournoiTop5, 1) },
  { id: 'ach-p26-tournoi-win', name: 'Roi du Grand Tournoi', description: 'Remporter un Grand Tournoi.', icon: '👑', xp: 160, reward: 400, progress: (c) => p(c.grandTournoiWins, 1) },
  { id: 'ach-p26-rank-5', name: 'Étoile montante', description: 'Atteindre le rang 5.', icon: '🌟', xp: 80, reward: 150, progress: (c) => p(c.playerRank, 5) },
  { id: 'ach-p26-rank-10', name: 'As du tapis', description: 'Atteindre le rang 10.', icon: '🏅', xp: 140, reward: 300, progress: (c) => p(c.playerRank, 10) },
  { id: 'ach-p26-belvedere-first', name: 'Vue sur la ville', description: 'Entrer au Belvédère.', icon: '🌃', xp: 70, reward: 150, progress: (c) => p(c.belvedereVisits, 1) },
  { id: 'ach-p26-decor-buy', name: 'Décorateur du Royale', description: 'Acheter une décoration.', icon: '🛍️', xp: 60, reward: 120, progress: (c) => p(c.decorationsOwned, 1) },
  { id: 'ach-p26-decor-apply', name: 'Une salle à soi', description: 'Appliquer une décoration dans une salle.', icon: '🖼️', xp: 80, reward: 150, progress: (c) => p(c.decorationsApplied, 1) },
  // Phase 29 — Saison 4 « Le Grand Soir ».
  { id: 'ach-p29-lagoon-first', name: 'Escapade au Lagon', description: 'Visiter Le Lagon.', icon: '🏝️', xp: 60, reward: 120, progress: (c) => p(c.lagoonVisits, 1) },
  { id: 'ach-p29-lagoon-3', name: 'Habitué du Lagon', description: 'Visiter Le Lagon 3 fois.', icon: '🌊', xp: 100, reward: 200, progress: (c) => p(c.lagoonVisits, 3) },
  { id: 'ach-p29-paigow-first', name: 'Premier partage', description: 'Jouer une main de Pai Gow.', icon: '🃏', xp: 60, reward: 120, progress: (c) => p(c.paiGowPlays, 1) },
  { id: 'ach-p29-paigow-win', name: 'Le joker et la maison', description: 'Gagner une main de Pai Gow.', icon: '🀄', xp: 90, reward: 180, progress: (c) => p(c.paiGowWins, 1) },
  { id: 'ach-p29-chemin-first', name: 'Premier coup de fer', description: 'Jouer un coup au Chemin de fer.', icon: '🚂', xp: 60, reward: 120, progress: (c) => p(c.cheminPlays, 1) },
  { id: 'ach-p29-chemin-win', name: 'La banque ou le ponte', description: 'Gagner un coup au Chemin de fer.', icon: '🏦', xp: 90, reward: 180, progress: (c) => p(c.cheminWins, 1) },
  { id: 'ach-p29-grand-soir', name: 'Le Grand Soir', description: 'Vivre un Grand Soir de 20 h à 23 h.', icon: '🎉', xp: 120, reward: 250, progress: (c) => p(c.grandSoirNights, 1) },
  { id: 'ach-p29-exhibition', name: 'Face aux cinq', description: 'Jouer une main à la table d’exhibition Hold’em.', icon: '♠️', xp: 120, reward: 250, progress: (c) => p(c.exhibitionPlays, 1) },
  { id: 'ach-p29-paigow-5', name: 'As du Pai Gow', description: 'Gagner 5 mains de Pai Gow.', icon: '🌟', xp: 140, reward: 300, progress: (c) => p(c.paiGowWins, 5) },
  { id: 'ach-p29-chemin-5', name: 'Roi du sabot', description: 'Gagner 5 coups au Chemin de fer.', icon: '👑', xp: 140, reward: 300, progress: (c) => p(c.cheminWins, 5) },
  // Phase 30 — tables 3D dédiées, Roue du Grand Soir et soir d’exhibition.
  { id: 'ach-p30-table3d', name: 'Table dédiée', description: 'Lancer Pai Gow ou Chemin de fer depuis sa table 3D.', icon: '🪑', xp: 80, reward: 150, progress: (c) => p(c.table3dPlays, 1) },
  { id: 'ach-p30-table3d-5', name: 'Habitué des tables', description: 'Lancer 5 parties depuis les tables 3D Pai Gow ou Chemin de fer.', icon: '🎯', xp: 120, reward: 250, progress: (c) => p(c.table3dPlays, 5) },
  { id: 'ach-p30-roue-first', name: 'Premier tour de roue', description: 'Lancer la Roue du Grand Soir une fois.', icon: '🎡', xp: 70, reward: 130, progress: (c) => p(c.roueSpins, 1) },
  { id: 'ach-p30-roue-3', name: 'Trois tours, trois chances', description: 'Lancer la Roue du Grand Soir 3 fois.', icon: '🎠', xp: 100, reward: 200, progress: (c) => p(c.roueSpins, 3) },
  { id: 'ach-p30-roue-win', name: 'La roue a parlé', description: 'Gagner un tour de la Roue du Grand Soir.', icon: '💫', xp: 90, reward: 180, progress: (c) => p(c.roueWins, 1) },
  { id: 'ach-p30-soir-win', name: 'Gain du soir', description: 'Réaliser un gain net pendant Le Grand Soir.', icon: '🌙', xp: 120, reward: 250, progress: (c) => p(c.soirWins, 1) },
  // Phase 34 — Le Studio, Grand Quiz du Royal, Blackjack Switch et jackpot personnel.
  { id: 'ach-p34-studio-first', name: 'Entrée en scène', description: 'Entrer au Studio pour la première fois.', icon: '🎬', xp: 70, reward: 150, progress: (c) => p(c.studioVisits ?? 0, 1) },
  { id: 'ach-p34-studio-3', name: 'Habitué du plateau', description: 'Visiter le Studio 3 fois.', icon: '📺', xp: 110, reward: 220, progress: (c) => p(c.studioVisits ?? 0, 3) },
  { id: 'ach-p34-quiz-first', name: 'Première manche', description: 'Jouer une manche du Grand Quiz du Royal.', icon: '❓', xp: 60, reward: 120, progress: (c) => p(c.quizPlays ?? 0, 1) },
  { id: 'ach-p34-quiz-10', name: 'Candidat sérieux', description: 'Jouer 10 manches du Grand Quiz du Royal.', icon: '🧠', xp: 130, reward: 260, progress: (c) => p(c.quizPlays ?? 0, 10) },
  { id: 'ach-p34-quiz-win', name: 'Le public applaudit', description: 'Terminer une manche du Grand Quiz avec 5 bonnes réponses ou plus.', icon: '👏', xp: 100, reward: 200, progress: (c) => p(c.quizWins ?? 0, 1) },
  { id: 'ach-p34-quiz-perfect', name: 'Sans-faute !', description: 'Réussir un sans-faute 10/10 au Grand Quiz.', icon: '💯', xp: 200, reward: 600, progress: (c) => p(c.quizPerfects ?? 0, 1) },
  { id: 'ach-p34-switch-first', name: 'Deux mains à la fois', description: 'Jouer une manche de Blackjack Switch.', icon: '🃏', xp: 60, reward: 120, progress: (c) => p(c.switchPlays ?? 0, 1) },
  { id: 'ach-p34-switch-win', name: 'Le bon échange', description: 'Gagner une manche de Blackjack Switch.', icon: '🔄', xp: 100, reward: 200, progress: (c) => p(c.switchWins ?? 0, 1) },
  { id: 'ach-p34-jackpot-personal', name: 'Mon jackpot à moi', description: 'Décrocher le jackpot personnel.', icon: '💰', xp: 150, reward: 400, progress: (c) => p(c.personalJackpotWins ?? 0, 1) },
  { id: 'ach-p34-decor-studio', name: 'Décorateur de plateau', description: 'Posséder 30 décorations de la boutique.', icon: '🛋️', xp: 150, reward: 350, progress: (c) => p(c.decorationsOwned, 30) },
  // Phase 35 — Les Enchères, Baccarat Royal et Cascades.
  { id: 'ach-p35-encheres-first', name: 'Les portes des Enchères', description: 'Entrer aux Enchères pour la première fois.', icon: '🔨', xp: 70, reward: 150, progress: (c) => p(c.auctionVisits ?? 0, 1) },
  { id: 'ach-p35-auction-first', name: 'Premier coup de marteau', description: 'Suivre une vente aux enchères jusqu’au bout.', icon: '🧾', xp: 60, reward: 120, progress: (c) => p(c.auctionPlays ?? 0, 1) },
  { id: 'ach-p35-auction-bid-10', name: 'Enchérisseur acharné', description: 'Placer 10 enchères aux Enchères.', icon: '🙋', xp: 130, reward: 260, progress: (c) => p(c.auctionBids ?? 0, 10) },
  { id: 'ach-p35-auction-win', name: 'Lot adjugé !', description: 'Remporter un lot aux enchères.', icon: '🏷️', xp: 100, reward: 200, progress: (c) => p(c.auctionLotsWon ?? 0, 1) },
  { id: 'ach-p35-auction-exclusive', name: 'Pièce unique', description: 'Remporter un lot exclusif (décoration introuvable en boutique).', icon: '💎', xp: 160, reward: 380, progress: (c) => p(c.auctionExclusiveWon ?? 0, 1) },
  { id: 'ach-p35-auction-5', name: 'Collectionneur des Enchères', description: 'Remporter 5 lots aux enchères.', icon: '📦', xp: 180, reward: 420, progress: (c) => p(c.auctionLotsWon ?? 0, 5) },
  { id: 'ach-p35-royal-first', name: 'Baccarat Royal', description: 'Jouer une main de Baccarat Royal.', icon: '👑', xp: 60, reward: 120, progress: (c) => p(c.royalPlays ?? 0, 1) },
  { id: 'ach-p35-royal-pair', name: 'Paire Royale', description: 'Gagner le pari Paire Royale au Baccarat Royal.', icon: '🃏', xp: 120, reward: 260, progress: (c) => p(c.royalPairWins ?? 0, 1) },
  { id: 'ach-p35-cascade-first', name: 'Première cascade', description: 'Jouer un tour à la machine à sous Cascades.', icon: '💧', xp: 60, reward: 120, progress: (c) => p(c.cascadeSpins ?? 0, 1) },
  { id: 'ach-p35-cascade-free', name: 'Tours gratuits', description: 'Déclencher les tours gratuits de Cascades.', icon: '🎁', xp: 140, reward: 300, progress: (c) => p(c.cascadeBonusTriggers ?? 0, 1) },
  // Phase 41 — Tournoi Royal en direct et événements saisonniers.
  { id: 'ach-p41-tournament-first', name: 'Premier tournoi en direct', description: 'Terminer un tournoi en direct.', icon: '🏆', xp: 70, reward: 150, progress: (c) => p(c.liveTournamentsPlayed ?? 0, 1) },
  { id: 'ach-p41-tournament-hands', name: 'Blindes montantes', description: 'Jouer 25 mains de tournoi en direct.', icon: '♠️', xp: 100, reward: 200, progress: (c) => p(c.liveTournamentHands ?? 0, 25) },
  { id: 'ach-p41-tournament-top3', name: 'Sur le podium', description: 'Terminer un tournoi en direct dans le top 3.', icon: '🥉', xp: 120, reward: 300, progress: (c) => p(c.liveTournamentsTop3 ?? 0, 1) },
  { id: 'ach-p41-tournament-win', name: 'Roi du tournoi en direct', description: 'Remporter un tournoi en direct.', icon: '👑', xp: 200, reward: 600, progress: (c) => p(c.liveTournamentsWon ?? 0, 1) },
  { id: 'ach-p41-tournament-3', name: 'Habitué des tournois', description: 'Terminer 3 tournois en direct.', icon: '🎖️', xp: 150, reward: 350, progress: (c) => p(c.liveTournamentsPlayed ?? 0, 3) },
  { id: 'ach-p41-tournament-cash', name: 'Encaissement royal', description: 'Gagner 1 000 RC de prix en tournois en direct.', icon: '💰', xp: 140, reward: 250, progress: (c) => p(c.liveTournamentWinnings ?? 0, 1000) },
  { id: 'ach-p41-event-bonus', name: 'Bonus de saison', description: 'Réclamer le bonus d’un événement saisonnier.', icon: '🎁', xp: 70, reward: 150, progress: (c) => p(c.eventBonusesClaimed ?? 0, 1) },
  { id: 'ach-p41-event-3', name: 'Trois événements', description: 'Réclamer 3 bonus d’événements saisonniers.', icon: '🎆', xp: 120, reward: 250, progress: (c) => p(c.eventBonusesClaimed ?? 0, 3) },
  { id: 'ach-p41-event-exclusive', name: 'Récompense exclusive', description: 'Décrocher la récompense exclusive d’un événement.', icon: '💎', xp: 180, reward: 500, progress: (c) => p(c.eventExclusivesClaimed ?? 0, 1) },
];

/** Succès et missions de la Phase 41 (écran de suivi dédié). */
export const PHASE41_ACHIEVEMENTS: AchievementDef[] = ACHIEVEMENTS.filter((a) => a.id.startsWith('ach-p41-'));


export function achievementDef(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

// ------------------------------------------------------------------ MISSIONS
export type MissionMetric = 'games' | 'wins' | 'netWin' | 'slotsSpins' | 'astralPlays' | 'staked' | 'distinctGames' | 'playedDays' | 'grandSoirPlays' | 'liveTournamentsPlayed' | 'liveTournamentHands' | 'eventBonusesClaimed' | 'eventExclusivesClaimed';
export interface MissionDef {
  id: string;
  kind: 'daily' | 'weekly';
  name: string;
  description: string;
  metric: MissionMetric;
  target: number;
  reward: number;
  xp: number;
  icon: string;
}

export const DAILY_MISSIONS: MissionDef[] = [
  { id: 'd-play-3', kind: 'daily', name: 'Joueur du jour', description: 'Jouer 3 parties aujourd’hui.', metric: 'games', target: 3, reward: 150, xp: 30, icon: '🎲' },
  { id: 'd-win-1', kind: 'daily', name: 'Première victoire', description: 'Gagner 2 parties aujourd’hui.', metric: 'wins', target: 2, reward: 200, xp: 40, icon: '🏅' },
  { id: 'd-net-200', kind: 'daily', name: 'Bénéfice net', description: 'Gagner 200 RC nets aujourd’hui.', metric: 'netWin', target: 200, reward: 200, xp: 40, icon: '💰' },
  { id: 'd-new-game', kind: 'daily', name: 'Nouveau jeu', description: 'Essayer 2 jeux différents aujourd’hui.', metric: 'distinctGames', target: 2, reward: 180, xp: 35, icon: '🧭' },
  { id: 'd-slots-10', kind: 'daily', name: 'Tours de rouleaux', description: 'Lancer 10 tours de machine à sous.', metric: 'slotsSpins', target: 10, reward: 120, xp: 25, icon: '🎰' },
  { id: 'd-astral-3', kind: 'daily', name: 'Croisière astrale', description: 'Jouer 3 tours à Cascade Astrale 243 ou au Tour de bonus Astral.', metric: 'astralPlays', target: 3, reward: 180, xp: 35, icon: '🌌' },
  { id: 'd-grand-soir-1', kind: 'daily', name: 'Le Grand Soir', description: 'Lancer la Roue du Grand Soir pendant Le Grand Soir.', metric: 'grandSoirPlays', target: 1, reward: 220, xp: 45, icon: '🎉' },
  { id: 'd-p41-tournoi-1', kind: 'daily', name: 'Sur la ligne de départ', description: 'Terminer un tournoi en direct aujourd’hui.', metric: 'liveTournamentsPlayed', target: 1, reward: 250, xp: 45, icon: '🏆' },
  { id: 'd-p41-mains-5', kind: 'daily', name: 'Mains de tournoi', description: 'Jouer 5 mains de tournoi en direct aujourd’hui.', metric: 'liveTournamentHands', target: 5, reward: 180, xp: 35, icon: '♠️' },
  { id: 'd-p41-event-bonus', kind: 'daily', name: 'Bonus d’événement', description: 'Réclamer le bonus d’un événement saisonnier actif.', metric: 'eventBonusesClaimed', target: 1, reward: 150, xp: 30, icon: '🎆' },
];

export const WEEKLY_MISSIONS: MissionDef[] = [
  { id: 'w-games-25', kind: 'weekly', name: 'Marathon hebdo', description: 'Jouer 25 parties cette semaine.', metric: 'games', target: 25, reward: 800, xp: 150, icon: '🏃' },
  { id: 'w-wins-8', kind: 'weekly', name: 'Série de gagnant', description: 'Gagner 8 parties cette semaine.', metric: 'wins', target: 8, reward: 700, xp: 120, icon: '🏆' },
  { id: 'w-net-3000', kind: 'weekly', name: 'Gros bénéfice', description: 'Gagner 3 000 RC nets cette semaine.', metric: 'netWin', target: 3000, reward: 900, xp: 160, icon: '💎' },
  { id: 'w-days-3', kind: 'weekly', name: 'Fidèle de la semaine', description: 'Jouer 3 jours différents cette semaine.', metric: 'playedDays', target: 3, reward: 600, xp: 100, icon: '📅' },
  { id: 'w-p41-tournoi-3', kind: 'weekly', name: 'Triple tournoi', description: 'Terminer 3 tournois en direct cette semaine.', metric: 'liveTournamentsPlayed', target: 3, reward: 900, xp: 160, icon: '🏆' },
  { id: 'w-p41-mains-30', kind: 'weekly', name: 'Marathon de tournois', description: 'Jouer 30 mains de tournoi en direct cette semaine.', metric: 'liveTournamentHands', target: 30, reward: 800, xp: 140, icon: '♠️' },
  { id: 'w-p41-event-exclusive', kind: 'weekly', name: 'Chasse aux exclusivités', description: 'Décrocher une récompense exclusive d’événement cette semaine.', metric: 'eventExclusivesClaimed', target: 1, reward: 700, xp: 120, icon: '💎' },
];

/** Missions quotidiennes / hebdomadaires de la Phase 41 (écran de suivi dédié). */
export const PHASE41_DAILY_MISSIONS: MissionDef[] = DAILY_MISSIONS.filter((m) => m.id.startsWith('d-p41-'));
export const PHASE41_WEEKLY_MISSIONS: MissionDef[] = WEEKLY_MISSIONS.filter((m) => m.id.startsWith('w-p41-'));

export function missionDef(id: string): MissionDef | undefined {
  return [...DAILY_MISSIONS, ...WEEKLY_MISSIONS].find((m) => m.id === id);
}

// ------------------------------------------------------------------ RÉCOMPENSES
/** Récompenses quotidiennes : 7 jours de série, puis le cycle recommence (jour 7 chaque semaine). */
export const DAILY_REWARDS = [
  { day: 1, rc: 100, xp: 20 },
  { day: 2, rc: 150, xp: 25 },
  { day: 3, rc: 200, xp: 30 },
  { day: 4, rc: 300, xp: 40 },
  { day: 5, rc: 400, xp: 50 },
  { day: 6, rc: 500, xp: 60 },
  { day: 7, rc: 1000, xp: 100 },
];

export const LOGIN_BONUS = 50;
export const SAFETY_NET_THRESHOLD = 100;
export const SAFETY_NET_CREDIT = 200;
export const OFFLINE_SYNC_CAP = 20000;
export const STARTING_BALANCE = 10000;

export function dailyRewardForStreak(streakDay: number): { rc: number; xp: number; day: number } {
  const day = ((Math.max(1, streakDay) - 1) % 7) + 1;
  const r = DAILY_REWARDS[day - 1] ?? { day: 1, rc: 100, xp: 20 };
  return { rc: r.rc, xp: r.xp, day };
}

/** Date locale au format YYYY-MM-DD. */
export function dayKey(at: number = Date.now()): string {
  const d = new Date(at);
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Clé de semaine ISO (lundi de la semaine). */
export function weekKey(at: number = Date.now()): string {
  const d = new Date(at);
  const day = (d.getDay() + 6) % 7; // lundi = 0
  d.setDate(d.getDate() - day);
  return dayKey(d.getTime());
}

/** Vrai si la date b (YYYY-MM-DD) est le lendemain de a. */
export function isNextDay(a: string, b: string): boolean {
  const pa = a.split('-').map(Number);
  const pb = b.split('-').map(Number);
  const ay = pa[0] ?? NaN, am = pa[1] ?? NaN, ad = pa[2] ?? NaN;
  const by = pb[0] ?? NaN, bm = pb[1] ?? NaN, bd = pb[2] ?? NaN;
  if (![ay, am, ad, by, bm, bd].every(Number.isFinite)) return false;
  const da = new Date(ay, am - 1, ad);
  const db = new Date(by, bm - 1, bd);
  return Math.round((db.getTime() - da.getTime()) / 86400000) === 1;
}

/** Classement local (amis/bots simulés) quand le serveur n'est pas connecté. */
export interface LeaderboardEntry { id: string; name: string; avatar: string; title?: string; level: number; value: number; me?: boolean }
export type LeaderboardKind = 'fortune' | 'gains' | 'wins';

const LOCAL_RIVALS: Array<{ id: string; name: string; avatar: string; level: number; fortune: number; gains: number; wins: number; gameWins: Record<string, number> }> = [
  { id: 'bot-rival-1', name: 'Marquis_Vega', avatar: 'tiger', level: 14, fortune: 28400, gains: 12800, wins: 64, gameWins: { roulette: 22, blackjack: 15, poker: 12, slots: 15 } },
  { id: 'bot-rival-2', name: 'Comtesse_Lune', avatar: 'owl', level: 11, fortune: 19800, gains: 8600, wins: 47, gameWins: { roulette: 12, baccarat: 14, poker: 11, slots: 10 } },
  { id: 'bot-rival-3', name: 'Baron_Flush', avatar: 'wolf', level: 9, fortune: 15200, gains: 5900, wins: 35, gameWins: { poker: 20, blackjack: 9, roulette: 6 } },
  { id: 'bot-rival-4', name: 'Dame_Rouge', avatar: 'fox', level: 8, fortune: 12400, gains: 4100, wins: 28, gameWins: { roulette: 18, craps: 4, slots: 6 } },
  { id: 'bot-rival-5', name: 'Roi_As', avatar: 'lion', level: 7, fortune: 10600, gains: 2800, wins: 21, gameWins: { blackjack: 11, poker: 6, baccarat: 4 } },
  { id: 'bot-rival-6', name: 'Joker_Nuit', avatar: 'shark', level: 5, fortune: 7800, gains: 1600, wins: 14, gameWins: { craps: 5, roulette: 4, slots: 5 } },
  { id: 'bot-rival-7', name: 'As_Pique', avatar: 'viper', level: 3, fortune: 5200, gains: 700, wins: 8, gameWins: { poker: 4, blackjack: 4 } },
];

export function localLeaderboard(kind: LeaderboardKind, game: string | null, me: { name: string; avatar: string; level: number; title: string; balance: number; gains: number; wins: number; perGameWins: Record<string, number> }): LeaderboardEntry[] {
  const list: LeaderboardEntry[] = LOCAL_RIVALS.map((r) => ({
    id: r.id, name: r.name, avatar: r.avatar, level: r.level,
    value: game ? (r.gameWins[game] ?? 0) : kind === 'fortune' ? r.fortune : kind === 'gains' ? r.gains : r.wins,
  }));
  const mine = game ? (me.perGameWins[game] ?? 0) : kind === 'fortune' ? me.balance : kind === 'gains' ? me.gains : me.wins;
  list.push({ id: 'me', name: me.name, avatar: me.avatar, title: me.title, level: me.level, value: mine, me: true });
  list.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  return list;
}

/** Valeur d'affichage d'un classement. */
export function leaderboardValueLabel(kind: LeaderboardKind, game: string | null): string {
  if (game) return `Victoires · ${GAME_LABELS[game] ?? game}`;
  if (kind === 'fortune') return 'Fortune (Royal Chips)';
  if (kind === 'gains') return 'Gains cumulés (Royal Chips)';
  return 'Victoires';
}
