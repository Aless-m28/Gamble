import { randomInt, type Rng } from '../../slots/rng';

/**
 * Tournoi de machines à sous (Phase bonus 8) : une inscription unique, un
 * chrono court de 10 tours gratuits sur la machine choisie, un classement
 * des gains contre des bots (ou des joueurs en ligne) et une récompense en
 * Royal Chips. Logique pure côté client ; le serveur rejoue les mêmes règles
 * avec son propre RNG pour le mode en ligne.
 */
export const TOURNAMENT_ENTRY_FEE = 100;
export const TOURNAMENT_SPINS = 10;
export const TOURNAMENT_SPIN_BET = 10;
export const TOURNAMENT_BOT_COUNT = 5;
export const TOURNAMENT_DURATION_MS = 90_000;

/** Récompense selon le rang (1 à 6) : la mise d'entrée est déjà payée. */
export const TOURNAMENT_REWARDS: readonly number[] = [500, 250, 120, 60, 30, 0];

export const TOURNAMENT_BOT_NAMES = ['Léa la Rapide', 'Marco Slots', 'Nina Jackpot', 'Gaspard Chance', 'Zoé Rouleaux'] as const;

export interface TournamentStanding {
  name: string;
  score: number;
  rank: number;
  isPlayer: boolean;
}

export interface TournamentOutcome {
  standings: TournamentStanding[];
  rank: number;
  reward: number;
}

/** Score d'un bot : distribution réaliste (souvent 0–150, parfois un gros coup). */
export function botScore(rng: Rng): number {
  const roll = randomInt(rng, 100);
  if (roll < 55) return randomInt(rng, 90);
  if (roll < 85) return 90 + randomInt(rng, 160);
  if (roll < 97) return 250 + randomInt(rng, 300);
  return 550 + randomInt(rng, 700);
}

export function makeBotScores(rng: Rng, count = TOURNAMENT_BOT_COUNT): Array<{ name: string; score: number }> {
  const names = [...TOURNAMENT_BOT_NAMES];
  for (let i = names.length - 1; i > 0; i -= 1) {
    const j = randomInt(rng, i + 1);
    [names[i], names[j]] = [names[j]!, names[i]!];
  }
  const bots: Array<{ name: string; score: number }> = [];
  for (let i = 0; i < count; i += 1) {
    bots.push({ name: names[i % names.length]!, score: botScore(rng) });
  }
  return bots;
}

/** Classe le joueur et les bots (égalité : le joueur passe devant), renvoie le rang et la récompense. */
export function settleTournament(
  playerName: string,
  playerScore: number,
  bots: ReadonlyArray<{ name: string; score: number }>,
): TournamentOutcome {
  const rows = [
    ...bots.map((b) => ({ name: b.name, score: Math.max(0, Math.round(b.score)), isPlayer: false })),
    { name: playerName, score: Math.max(0, Math.round(playerScore)), isPlayer: true },
  ];
  rows.sort((a, b) => b.score - a.score || (a.isPlayer ? -1 : b.isPlayer ? 1 : 0));
  const standings: TournamentStanding[] = rows.map((r, i) => ({ ...r, rank: i + 1 }));
  const mine = standings.find((s) => s.isPlayer)!;
  const reward = TOURNAMENT_REWARDS[mine.rank - 1] ?? 0;
  return { standings, rank: mine.rank, reward };
}

export function tournamentRankLabel(rank: number): string {
  return rank === 1 ? '1er' : `${rank}e`;
}
