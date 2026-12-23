import { ACHIEVEMENTS, type AchievementContext, type AchievementDef } from './catalog';

/**
 * Étape 3 — Le Cercle : quatre succès dédiés aux deux tables (Caribbean Stud et
 * Casino War). Mêmes forme et format que les succès existants (AchievementDef) ;
 * ils sont ajoutés à la liste ACHIEVEMENTS pour s'afficher dans Profil → Succès
 * et se débloquer via checkAchievements, sans modifier les succès existants.
 */
type CercleContext = AchievementContext & {
  cercleHandsPlayed?: number;
  cercleCaribbeanRoyals?: number;
  cercleCaribbeanQualifiedWins?: number;
  cercleWarBestStreak?: number;
};

const prog = (value: number, target = 1) => ({ value: Math.min(value, target), target });

export const CERCLE_ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'ach-p51-cercle-member',
    name: 'Membre du Cercle',
    description: 'Jouer une main dans Le Cercle pour la première fois.',
    icon: '🎩',
    xp: 60,
    reward: 120,
    progress: (c) => prog((c as CercleContext).cercleHandsPlayed ?? 0),
  },
  {
    id: 'ach-p51-cercle-war-streak',
    name: 'Trois batailles d’affilée',
    description: 'Gagner 3 batailles d’affilée au Casino War.',
    icon: '⚔️',
    xp: 120,
    reward: 250,
    progress: (c) => prog((c as CercleContext).cercleWarBestStreak ?? 0, 3),
  },
  {
    id: 'ach-p51-cercle-caribbean-qualified-loss',
    name: 'Relance payante',
    description: 'Gagner une main où le croupier se qualifie et où vous relancez.',
    icon: '🃏',
    xp: 110,
    reward: 220,
    progress: (c) => prog((c as CercleContext).cercleCaribbeanQualifiedWins ?? 0),
  },
  {
    id: 'ach-p51-cercle-caribbean-royal',
    name: 'Royale au Cercle',
    description: 'Obtenir une quinte flush royale au Caribbean Stud.',
    icon: '👑',
    xp: 180,
    reward: 500,
    progress: (c) => prog((c as CercleContext).cercleCaribbeanRoyals ?? 0),
  },
];

for (const def of CERCLE_ACHIEVEMENTS) {
  if (!ACHIEVEMENTS.some((a) => a.id === def.id)) ACHIEVEMENTS.push(def);
}
