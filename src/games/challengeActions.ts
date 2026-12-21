import { audio } from '../audio';
import { bank } from '../economy/bank';
import { dailyChallenge } from './challenges';
import { useChallengesStore } from './challengeStore';

/**
 * Réclame la récompense du défi du jour et la crédite en Royal Chips.
 * Renvoie le montant crédité (0 si le défi n'est pas terminé ou déjà réclamé).
 */
export function claimDailyChallenge(): number {
  const reward = useChallengesStore.getState().claim();
  if (reward <= 0) {
    audio.error();
    return 0;
  }
  const def = dailyChallenge(Date.now(), useChallengesStore.getState().variant);
  bank().settleTableRound({
    game: 'challenge',
    tableId: 'daily-challenge',
    tableName: 'Défi du jour',
    detail: `Défi réussi : ${def.title}`,
    staked: 0,
    returned: reward,
  });
  audio.winSmall();
  return reward;
}
