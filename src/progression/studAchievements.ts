import { ACHIEVEMENTS, type AchievementContext, type AchievementDef } from './catalog';

/**
 * Phase 48 — Le Stud : deux succès dédiés aux tables Three Card Poker et Let It Ride.
 * Mêmes forme et format que les succès existants (AchievementDef) ; ils sont ajoutés
 * à la liste ACHIEVEMENTS pour s'afficher dans Profil → Succès et se débloquer via
 * checkAchievements, sans modifier les succès existants.
 */
type StudContext = AchievementContext & { studRoyalFlushes?: number; studLowPairWins?: number };

const prog = (value: number) => ({ value: Math.min(value, 1), target: 1 });

export const STUD_ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'ach-p48-stud-royal-flush',
    name: 'Quinte flush royale',
    description: 'Obtenir une quinte flush royale au Let It Ride du Stud.',
    icon: '👑',
    xp: 180,
    reward: 500,
    progress: (c) => prog((c as StudContext).studRoyalFlushes ?? 0),
  },
  {
    id: 'ach-p48-stud-low-pair',
    name: 'Paire modeste, main gagnante',
    description: 'Gagner une main avec une paire de 10 ou moins au Three Card Poker du Stud.',
    icon: '🃏',
    xp: 100,
    reward: 200,
    progress: (c) => prog((c as StudContext).studLowPairWins ?? 0),
  },
];

for (const def of STUD_ACHIEVEMENTS) {
  if (!ACHIEVEMENTS.some((a) => a.id === def.id)) ACHIEVEMENTS.push(def);
}
