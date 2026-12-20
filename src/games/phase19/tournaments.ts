import type { Rng } from '../../slots/rng';

/**
 * Phase 19 — Tournois du casino (monnaie virtuelle uniquement).
 * Trois tournois : blackjack (8 manches, 6 joueurs), poker Hold'em
 * (6 joueurs, blindes qui doublent toutes les 4 mains) et machines à sous
 * (10 tours, 6 joueurs). Droit d'entrée en Royal Chips, heure de départ,
 * classement en direct, récompenses pour les premiers, historique.
 */
export type TournamentKind = 'blackjack' | 'poker' | 'slots';

export interface TournamentDef {
  id: string;
  kind: TournamentKind;
  fr: string;
  en: string;
  descFr: string;
  descEn: string;
  entryFee: number;
  startingChips: number;
  /** Manches (blackjack / slots) ou mains par niveau (poker). */
  rounds: number;
  /** Mise fixe par manche (blackjack / slots). */
  bet: number;
  /** Récompenses par rang (1er, 2e, 3e…), en Royal Chips virtuels. */
  prizes: readonly number[];
  icon: string;
  accent: string;
}

export const TOURNAMENT_DEFS: readonly TournamentDef[] = [
  {
    id: 'bj-rush-21',
    kind: 'blackjack',
    fr: 'Tournoi Blackjack — Rush 21',
    en: 'Blackjack Tournament — Rush 21',
    descFr: '8 manches de 100 jetons contre 5 IA. Blackjack naturel payé 3:2, le plus gros tapis gagne.',
    descEn: '8 rounds of 100 chips against 5 AI players. Natural blackjack pays 3:2, biggest stack wins.',
    entryFee: 200,
    startingChips: 1_000,
    rounds: 8,
    bet: 100,
    prizes: [700, 300, 100],
    icon: '🃏',
    accent: '#5b9dff',
  },
  {
    id: 'poker-royal-cup',
    kind: 'poker',
    fr: 'Tournoi Hold’em — Coupe Royale',
    en: 'Hold’em Tournament — Royal Cup',
    descFr: '6 joueurs, 1 000 jetons, blindes 10/20 qui doublent toutes les 4 mains. Dernier survivant ou meilleur tapis.',
    descEn: '6 players, 1,000 chips, 10/20 blinds doubling every 4 hands. Last survivor or biggest stack.',
    entryFee: 500,
    startingChips: 1_000,
    rounds: 4,
    bet: 0,
    prizes: [1_800, 800, 400],
    icon: '♠️',
    accent: '#39c98a',
  },
  {
    id: 'slots-fortune-express',
    kind: 'slots',
    fr: 'Tournoi Machines — Fortune Express',
    en: 'Slots Tournament — Fortune Express',
    descFr: '10 tours à 10 RC sur Classic Slots contre 5 IA. Les gains cumulés forment le score.',
    descEn: '10 spins at 10 RC on Classic Slots against 5 AI players. Total winnings make the score.',
    entryFee: 100,
    startingChips: 0,
    rounds: 10,
    bet: 10,
    prizes: [300, 150, 60],
    icon: '🎰',
    accent: '#ffb347',
  },
];

export function tournamentDef(id: string): TournamentDef | undefined {
  return TOURNAMENT_DEFS.find((t) => t.id === id);
}

import { tournamentPrizeMultiplier } from '../phase29/grandSoir';

export function prizeForRank(def: TournamentDef, rank: number): number {
  if (!Number.isInteger(rank) || rank < 1) return 0;
  return (def.prizes[rank - 1] ?? 0) * tournamentPrizeMultiplier();
}

/** Heure de départ : prochaine tranche de 15 minutes (heure locale). */
export function nextTournamentStart(now: number, slotMinutes = 15): number {
  const step = slotMinutes * 60_000;
  return Math.ceil((now + 1) / step) * step;
}

export function formatTournamentStart(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const TOURNAMENT_BOT_POOL = [
  'Léa la Rapide',
  'Marco Slots',
  'Nina Jackpot',
  'Gaspard Chance',
  'Zoé Rouleaux',
  'Comtesse Vera',
  'Dorian Bluff',
  'Prof. Ada',
  'Bruno Tonnerre',
  'Luna Vif-Argent',
] as const;

export interface TournamentEntrant {
  id: string;
  name: string;
  isPlayer: boolean;
  score: number;
  eliminated?: boolean;
  rank?: number;
}

export interface TournamentStanding extends TournamentEntrant {
  rank: number;
}

/** Classe les entrants : score décroissant, le joueur passe devant à égalité. */
export function rankStandings(entrants: readonly TournamentEntrant[]): TournamentStanding[] {
  const rows = [...entrants].sort((a, b) => {
    if (!!a.eliminated !== !!b.eliminated) return a.eliminated ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

export function pickBots(rng: Rng, count = 5, offset = 0): Array<{ id: string; name: string; isPlayer: false; score: number }> {
  const names: string[] = [...TOURNAMENT_BOT_POOL];
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = names[i] as string;
    names[i] = names[j] as string;
    names[j] = tmp;
  }
  const out: Array<{ id: string; name: string; isPlayer: false; score: number }> = [];
  for (let i = 0; i < count; i++) {
    const name = names[(i + offset) % names.length] as string;
    out.push({ id: `bot-${i}`, name, isPlayer: false, score: 0 });
  }
  return out;
}

/** Blindes du tournoi de poker : 10/20 puis ×2 toutes les 4 mains. */
export function pokerTournamentBlinds(handNumber: number, levelHands = 4): { smallBlind: number; bigBlind: number; level: number } {
  const n = Math.max(1, Math.floor(handNumber));
  const level = Math.min(7, Math.floor((n - 1) / Math.max(1, levelHands)));
  const mult = 2 ** level;
  return { smallBlind: 10 * mult, bigBlind: 20 * mult, level: level + 1 };
}

export interface TournamentHistoryEntry {
  id: string;
  defId: string;
  kind: TournamentKind;
  nameFr: string;
  nameEn: string;
  at: number;
  rank: number;
  prize: number;
  entrants: number;
  score: number;
  standings: TournamentStanding[];
}

export interface TournamentResult {
  defId: string;
  kind: TournamentKind;
  nameFr: string;
  nameEn: string;
  rank: number;
  prize: number;
  entrants: number;
  score: number;
  standings: TournamentStanding[];
  at: number;
}

export const TOURNAMENT_RULES_FR =
  'Inscription en Royal Chips virtuels (débitée du solde et du budget de session), heure de départ affichée (prochaine tranche de 15 minutes), classement en direct pendant l’épreuve. ' +
  'Blackjack : 8 manches à 100 jetons, 5 IA, blackjack naturel 3:2, croupier 16/17. ' +
  'Poker Hold’em : 6 joueurs, 1 000 jetons, blindes qui doublent toutes les 4 mains, éliminations et classement final. ' +
  'Machines à sous : 10 tours à 10 RC sur Classic Slots, 5 IA, gains cumulés. ' +
  'Récompenses en jetons virtuels pour les 3 premiers (table de prix affichée avant l’inscription) ; l’historique des tournois joués est conservé localement.';

export const TOURNAMENT_RULES_EN =
  'Entry in virtual Royal Chips (debited from balance and session budget), displayed start time (next 15-minute slot), live leaderboard during the event. ' +
  'Blackjack: 8 rounds at 100 chips, 5 AI players, natural blackjack 3:2, dealer hits 16 stands 17. ' +
  'Hold’em poker: 6 players, 1,000 chips, blinds doubling every 4 hands, eliminations and final standings. ' +
  'Slots: 10 spins at 10 RC on Classic Slots, 5 AI players, cumulative winnings. ' +
  'Virtual chip prizes for the top 3 (prize table shown before entry); history of played tournaments is saved locally.';
