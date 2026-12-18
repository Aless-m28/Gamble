import type { JackpotRule } from './types';

/**
 * Part de la mise totale versée dans la cagnotte du jackpot.
 * Au moins 1 Royal Chip dès qu'un tour est joué, pour que la cagnotte monte toujours.
 */
export function jackpotContribution(totalBet: number, rule: JackpotRule): number {
  if (!Number.isFinite(totalBet) || totalBet <= 0) return 0;
  return Math.max(1, Math.round(totalBet * rule.contributionRate));
}

/** Cagnotte après versement de la part du joueur (hors gain de jackpot). */
export function growJackpot(pool: number, contribution: number): number {
  const safePool = Number.isFinite(pool) && pool >= 0 ? pool : 0;
  return safePool + Math.max(0, contribution);
}

/**
 * Résultat du jackpot pour un tour :
 * - s'il est touché, le joueur reçoit la cagnotte entière (part du tour incluse)
 *   et la cagnotte repart de sa valeur de départ ;
 * - sinon la cagnotte reste au montant accumulé.
 */
export function settleJackpot(
  poolAfterContribution: number,
  hit: boolean,
  rule: JackpotRule,
): { amount: number; poolAfter: number } {
  if (!hit) return { amount: 0, poolAfter: poolAfterContribution };
  return { amount: poolAfterContribution, poolAfter: rule.seed };
}
