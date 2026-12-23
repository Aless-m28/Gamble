import { ACHIEVEMENTS, type AchievementContext, type AchievementDef } from './catalog';

/**
 * Étape 3 — Le Turf : deux succès dédiés aux paris de la salle.
 * Mêmes forme et format que les succès existants (AchievementDef) ; ils sont ajoutés
 * à la liste ACHIEVEMENTS pour s'afficher dans Profil → Succès et se débloquer via
 * checkAchievements, sans modifier les succès existants.
 */
type TurfContext = AchievementContext & { turfWins?: number; turfForecastWins?: number };

const prog = (value: number) => ({ value: Math.min(value, 1), target: 1 });

export const TURF_ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'ach-p50-turf-first-win',
    name: 'Premier ticket gagnant',
    description: 'Gagner un pari au Turf (gagnant, placé ou couplé).',
    icon: '🐎',
    xp: 60,
    reward: 120,
    progress: (c) => prog((c as TurfContext).turfWins ?? 0),
  },
  {
    id: 'ach-p50-turf-forecast',
    name: 'Couplé gagnant',
    description: 'Remporter un couplé gagnant (désordre) au Turf.',
    icon: '🏁',
    xp: 110,
    reward: 250,
    progress: (c) => prog((c as TurfContext).turfForecastWins ?? 0),
  },
];

for (const def of TURF_ACHIEVEMENTS) {
  if (!ACHIEVEMENTS.some((a) => a.id === def.id)) ACHIEVEMENTS.push(def);
}
