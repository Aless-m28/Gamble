/**
 * Phase 26 — Le Rang de joueur (données pures, testables).
 * 30 rangs avec un nom, un emblème et une récompense à chaque palier.
 * L'XP de rang vient de CHAQUE mise, avec une courbe volontairement
 * décroissante (racine carrée de la mise, plafonnée) : un gros miseur ne
 * peut pas tout débloquer en une soirée.
 */
export interface RankReward {
  rc: number;
  keys?: number;
  decoration?: string;
}

export interface RankDef {
  rank: number;
  nameFr: string;
  nameEn: string;
  emblem: string;
  /** XP cumulée nécessaire pour atteindre ce rang. */
  xp: number;
  reward: RankReward;
}

export const RANK_COUNT = 33;
/** Rang requis pour ouvrir le Belvédère (15e salle). */
export const BELVEDERE_RANK_REQUIRED = 3;

export function isBelvedereUnlocked(rank: number): boolean {
  return Math.floor(rank) >= BELVEDERE_RANK_REQUIRED;
}

const RANK_NAMES: ReadonlyArray<[string, string, string]> = [
  ['Visiteur', 'Visitor', '🎟️'],
  ['Curieux', 'Curious', '👀'],
  ['Habitué du hall', 'Hall regular', '🚪'],
  ['Joueur du soir', 'Evening player', '🌙'],
  ['Miseur prudent', 'Cautious bettor', '🪙'],
  ['Ami des tables', 'Table friend', '🃏'],
  ['Rouge et noir', 'Red and black', '🔴'],
  ['Rouleaux dorés', 'Golden reels', '🎰'],
  ['Roi du vingt-et-un', 'Twenty-one king', '♠️'],
  ['As du tapis', 'Felt ace', '🏅'],
  ['Amateur de dés', 'Dice fan', '🎲'],
  ['Étoile du hall', 'Hall star', '⭐'],
  ['Seigneur des mises', 'Lord of bets', '💰'],
  ['Collectionneur', 'Collector', '🎁'],
  ['Habitué du Cabaret', 'Cabaret regular', '🎭'],
  ['Prince du Prestige', 'Prestige prince', '👑'],
  ['Maître des machines', 'Slot master', '🎡'],
  ['Gentilhomme du Belvédère', 'Belvedere gentleman', '🌃'],
  ['Barron des tapis', 'Carpet baron', '🟥'],
  ['Légende du comptoir', 'Counter legend', '🥂'],
  ['Grand miseur', 'High roller', '💎'],
  ['Diamant du Royale', 'Royale diamond', '💠'],
  ['Croupier d’honneur', 'Honorary dealer', '🎩'],
  ['Prince de la nuit', 'Prince of the night', '🌌'],
  ['Souverain des salles', 'Sovereign of rooms', '🏰'],
  ['Empereur du hasard', 'Emperor of chance', '🃏'],
  ['Étoile polaire', 'Polar star', '🌟'],
  ['Légende vivante', 'Living legend', '🏆'],
  ['Couronne d’or', 'Golden crown', '👑'],
  ['Légende du Belvédère', 'Belvedere legend', '🌠'],
  // Phase 28 : trois nouveaux paliers
  ['Roi des délices', 'Dice king', '🎲'],
  ['Veilleur de minuit', 'Midnight watch', '🌙'],
  ['Grand architecte du Royale', 'Grand architect of the Royale', '🏛️'],
];

/** XP cumulée pour atteindre le rang n (rang 1 = 0 XP). Courbe quadratique. */
export function xpForRank(rank: number): number {
  const n = Math.max(1, Math.min(RANK_COUNT, Math.floor(rank)));
  const k = n - 1;
  return 80 * k * k + 20 * k;
}

/** XP gagnée pour une mise : racine carrée, plafonnée à 30 XP par mise. */
export function xpForWager(stake: number): number {
  const s = Math.max(0, Math.round(Number.isFinite(stake) ? stake : 0));
  if (s <= 0) return 0;
  return Math.max(1, Math.min(30, Math.floor(1 + Math.sqrt(s) * 0.85)));
}

/** XP de rang gagnée par un tournoi gratuit (participation + classement). */
export function xpForTournament(rank: number): number {
  const r = Math.max(1, Math.min(16, Math.floor(rank) || 16));
  return 20 + Math.max(0, 16 - r) * 4;
}

function rewardForRank(rank: number): RankReward {
  const rc = 40 + rank * 20;
  const reward: RankReward = { rc };
  if (rank % 5 === 0) reward.keys = 1;
  const decor: Record<number, string> = {
    6: 'decor-plante-palmier',
    12: 'decor-tableau-nuit',
    18: 'decor-tapis-rubis',
    24: 'decor-lustre-cristal',
    30: 'decor-tapis-etoile',
    33: 'decor-plante-belvedere',
  };
  if (decor[rank]) reward.decoration = decor[rank];
  return reward;
}

export const RANKS: readonly RankDef[] = Array.from({ length: RANK_COUNT }, (_, i) => {
  const rank = i + 1;
  const [nameFr, nameEn, emblem] = RANK_NAMES[i]!;
  return { rank, nameFr, nameEn, emblem, xp: xpForRank(rank), reward: rewardForRank(rank) };
});

export function rankDef(rank: number): RankDef {
  return RANKS[Math.max(0, Math.min(RANK_COUNT - 1, Math.floor(rank) - 1))]!;
}

/** Rang correspondant à un total d'XP de rang. */
export function rankFromXp(xp: number): number {
  const total = Math.max(0, Number.isFinite(xp) ? Math.floor(xp) : 0);
  let rank = 1;
  while (rank < RANK_COUNT && total >= xpForRank(rank + 1)) rank += 1;
  return rank;
}

export function rankProgress(xp: number): { rank: number; into: number; need: number; ratio: number; next: number | null } {
  const total = Math.max(0, Number.isFinite(xp) ? Math.floor(xp) : 0);
  const rank = rankFromXp(total);
  if (rank >= RANK_COUNT) return { rank: RANK_COUNT, into: 0, need: 0, ratio: 1, next: null };
  const base = xpForRank(rank);
  const nextAt = xpForRank(rank + 1);
  const into = Math.max(0, total - base);
  const need = nextAt - base;
  return { rank, into, need, ratio: need > 0 ? Math.min(1, into / need) : 1, next: rank + 1 };
}

export interface RankState {
  xp: number;
  rank: number;
  /** Nombre total de montées de rang (métrique de carrière). */
  promotions: number;
}

export interface RankLevelUp {
  rank: number;
  reward: RankReward;
}

export interface RankApplyResult {
  state: RankState;
  leveled: RankLevelUp[];
}

export function defaultRankState(): RankState {
  return { xp: 0, rank: 1, promotions: 0 };
}

/** Ajoute de l'XP et renvoie les paliers franchis (avec leurs récompenses). */
export function applyRankXp(state: RankState, gained: number): RankApplyResult {
  const add = Math.max(0, Math.floor(Number.isFinite(gained) ? gained : 0));
  if (add === 0) return { state, leveled: [] };
  const xp = state.xp + add;
  const before = rankFromXp(state.xp);
  const after = rankFromXp(xp);
  const leveled: RankLevelUp[] = [];
  for (let r = before + 1; r <= after; r++) leveled.push({ rank: r, reward: rankDef(r).reward });
  return { state: { xp, rank: after, promotions: state.promotions + leveled.length }, leveled };
}

/** Nettoie un état de rang relu du stockage (migration douce, aucune perte). */
export function sanitizeRankState(raw: unknown): RankState {
  if (!raw || typeof raw !== 'object') return defaultRankState();
  const d = raw as Record<string, unknown>;
  const xp = typeof d.xp === 'number' && Number.isFinite(d.xp) && d.xp > 0 ? Math.floor(d.xp) : 0;
  const rank = rankFromXp(xp);
  const prom = typeof d.promotions === 'number' && Number.isFinite(d.promotions) && d.promotions > 0 ? Math.floor(d.promotions) : Math.max(0, rank - 1);
  return { xp, rank, promotions: prom };
}

/** Formatte un délai en HH:MM:SS. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
