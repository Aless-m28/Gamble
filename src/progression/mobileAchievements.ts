import { ACHIEVEMENTS, type AchievementContext, type AchievementDef } from './catalog';

/**
 * Lot 38 — cinq succès liés au téléphone, alimentés par de vrais compteurs
 * (stats.mobileHands, stats.landscapeHands, stats.fullscreenOpens,
 * stats.hapticWins, stats.sessionResumes). Aucun RC n'est versé par ces succès :
 * ils donnent de l'XP et se débloquent par l'action réelle.
 */
type MobileContext = AchievementContext & {
  mobileHands?: number;
  landscapeHands?: number;
  fullscreenOpens?: number;
  hapticWins?: number;
  sessionResumes?: number;
};

const prog = (value: number, target = 1) => ({ value: Math.min(value, target), target });

export const MOBILE_ACHIEVEMENT_IDS = {
  fullscreen: 'ach-p52-mobile-fullscreen',
  landscape: 'ach-p52-mobile-landscape',
  tenHands: 'ach-p52-mobile-10-hands',
  hapticWin: 'ach-p52-mobile-haptic-win',
  resume: 'ach-p52-mobile-resume',
} as const;

export const MOBILE_ACHIEVEMENTS: AchievementDef[] = [
  {
    id: MOBILE_ACHIEVEMENT_IDS.fullscreen,
    name: 'Plein écran sur téléphone',
    description: 'Passer en plein écran sur téléphone pour la première fois.',
    icon: '⛶',
    xp: 50,
    progress: (c) => prog((c as MobileContext).fullscreenOpens ?? 0),
  },
  {
    id: MOBILE_ACHIEVEMENT_IDS.landscape,
    name: 'Main en paysage',
    description: 'Terminer une première main avec le téléphone en paysage.',
    icon: '📱',
    xp: 60,
    progress: (c) => prog((c as MobileContext).landscapeHands ?? 0),
  },
  {
    id: MOBILE_ACHIEVEMENT_IDS.tenHands,
    name: 'Dix mains sur mobile',
    description: 'Terminer 10 mains sur téléphone.',
    icon: '🃏',
    xp: 80,
    progress: (c) => prog((c as MobileContext).mobileHands ?? 0, 10),
  },
  {
    id: MOBILE_ACHIEVEMENT_IDS.hapticWin,
    name: 'Gain vibré',
    description: 'Gagner avec le retour haptique actif.',
    icon: '📳',
    xp: 70,
    progress: (c) => prog((c as MobileContext).hapticWins ?? 0),
  },
  {
    id: MOBILE_ACHIEVEMENT_IDS.resume,
    name: 'Retour au tapis',
    description: 'Reprendre une partie sauvegardée depuis l’accueil.',
    icon: '▶️',
    xp: 50,
    progress: (c) => prog((c as MobileContext).sessionResumes ?? 0),
  },
];

for (const def of MOBILE_ACHIEVEMENTS) {
  if (!ACHIEVEMENTS.some((a) => a.id === def.id)) ACHIEVEMENTS.push(def);
}
