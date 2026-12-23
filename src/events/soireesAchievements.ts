import { ACHIEVEMENTS, type AchievementContext, type AchievementDef } from '../progression/catalog';

/**
 * Étape 3 — Les Soirées du Cercle : quatre succès dédiés aux événements en direct.
 * Mêmes forme et format que les succès existants (AchievementDef) ; ils sont ajoutés
 * à la liste ACHIEVEMENTS pour s'afficher dans Profil → Succès et se débloquer via
 * checkAchievements, sans modifier les succès existants.
 */
type SoireesContext = AchievementContext & {
  soireesHappyDrinks?: number;
  soireesJackpotHourWins?: number;
  soireesFlashDone?: number;
  soireesNightOwlPlays?: number;
};

const prog = (value: number) => ({ value: Math.min(value, 1), target: 1 });

export const SOIREES_ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'ach-p52-soirees-happy-hour',
    name: 'Rendez-vous au bar',
    description: 'Boire une boisson au bar pendant un Happy Hour.',
    icon: '🍸',
    xp: 60,
    reward: 120,
    progress: (c) => prog((c as SoireesContext).soireesHappyDrinks ?? 0),
  },
  {
    id: 'ach-p52-soirees-jackpot-hour',
    name: 'Jackpot à l’heure pile',
    description: 'Remporter le jackpot progressif pendant une Heure du Jackpot.',
    icon: '🎰',
    xp: 120,
    reward: 250,
    progress: (c) => prog((c as SoireesContext).soireesJackpotHourWins ?? 0),
  },
  {
    id: 'ach-p52-soirees-daily-challenge',
    name: 'Défi relevé',
    description: 'Réussir un Défi éclair.',
    icon: '⚡',
    xp: 100,
    reward: 200,
    progress: (c) => prog((c as SoireesContext).soireesFlashDone ?? 0),
  },
  {
    id: 'ach-p52-soirees-night-owl',
    name: 'Oiseau de nuit',
    description: 'Jouer au casino entre 2 h et 4 h du matin.',
    icon: '🌙',
    xp: 80,
    reward: 150,
    progress: (c) => prog((c as SoireesContext).soireesNightOwlPlays ?? 0),
  },
];

for (const def of SOIREES_ACHIEVEMENTS) {
  if (!ACHIEVEMENTS.some((a) => a.id === def.id)) ACHIEVEMENTS.push(def);
}
