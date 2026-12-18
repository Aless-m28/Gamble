import { dailyChallenge, dayNumber } from './challenges';
import { useChallengesStore } from './challengeStore';
import { useWalletStore } from '../economy/walletStore';

/**
 * Réclame la récompense du défi du jour (si terminé et non encore réclamé).
 * Le versement passe par le portefeuille Royal Chips, avec une entrée d'historique « challenge ».
 */
export function claimDailyChallenge(at: number = Date.now()): { ok: boolean; reward: number } {
  const store = useChallengesStore.getState();
  const day = dayNumber(at);
  store.tick(at);
  const state = useChallengesStore.getState();
  const def = dailyChallenge(at);
  const progress = Math.max(0, Math.min(def.target, state.progress));
  if (state.day !== day || state.id !== def.id || progress < def.target || state.claimed) {
    return { ok: false, reward: 0 };
  }
  const ok = store.claim(def.id, day);
  if (!ok) return { ok: false, reward: 0 };
  useWalletStore.getState().settleTableRound('challenge', 'daily-challenge', 'Défi du jour', def.reward, def.reward);
  return { ok: true, reward: def.reward };
}
