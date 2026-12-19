/**
 * Phase 20 — Carrière solo « Devenir un habitué » (données pures, testables).
 * Dix chapitres scénarisés par le personnel du casino, objectifs concrets,
 * récompenses en Royal Chips virtuels et cosmétiques. Aucun achat réel.
 */

export type StaffRole = 'physionomiste' | 'croupier' | 'patron';

export interface CareerStaff {
  role: StaffRole;
  fr: string;
  en: string;
}

export const CAREER_STAFF: Record<StaffRole, CareerStaff> = {
  physionomiste: { role: 'physionomiste', fr: 'Camille, physionomiste', en: 'Camille, doorkeeper' },
  croupier: { role: 'croupier', fr: 'Marcel, croupier', en: 'Marcel, dealer' },
  patron: { role: 'patron', fr: 'Mme Royale, la patronne', en: 'Mrs Royale, the owner' },
};

export type CareerMetricKey =
  | 'level'
  | 'blackjackNetWon'
  | 'bestRouletteSessionProfit'
  | 'tournamentTop3'
  | 'astralPlays'
  | 'holdemWins'
  | 'jackpotsWon'
  | 'videoPokerWins'
  | 'prestigeRounds'
  | 'prestigeWagered'
  | 'gamesPlayed'
  | 'distinctGames';

export interface CareerMetrics {
  level: number;
  blackjackNetWon: number;
  rouletteSessionNet: number;
  bestRouletteSessionProfit: number;
  rouletteRounds: number;
  rouletteWinningSessions: number;
  tournamentTop3: number;
  tournamentsPlayed: number;
  astralPlays: number;
  jackpotsWon: number;
  holdemWins: number;
  videoPokerWins: number;
  prestigeRounds: number;
  prestigeWagered: number;
  prestigeVisits: number;
  gamesPlayed: number;
  distinctGames: number;
  gameKeys: string[];
}

export function emptyCareerMetrics(): CareerMetrics {
  return {
    level: 1,
    blackjackNetWon: 0,
    rouletteSessionNet: 0,
    bestRouletteSessionProfit: 0,
    rouletteRounds: 0,
    rouletteWinningSessions: 0,
    tournamentTop3: 0,
    tournamentsPlayed: 0,
    astralPlays: 0,
    jackpotsWon: 0,
    holdemWins: 0,
    videoPokerWins: 0,
    prestigeRounds: 0,
    prestigeWagered: 0,
    prestigeVisits: 0,
    gamesPlayed: 0,
    distinctGames: 0,
    gameKeys: [],
  };
}

export type CareerUnit = 'rc' | 'count' | 'level';

export interface CareerChapterDef {
  id: string;
  number: number;
  titleFr: string;
  titleEn: string;
  speaker: StaffRole;
  /** Courte scène d'ambiance avec le personnel du casino. */
  sceneFr: string;
  sceneEn: string;
  objective: {
    metric: CareerMetricKey;
    target: number;
    unit: CareerUnit;
    fr: string;
    en: string;
  };
  reward: {
    rc: number;
    itemId?: string;
  };
  accent: string;
}

export const CAREER_CHAPTERS: readonly CareerChapterDef[] = [
  {
    id: 'ch1-premier-pas',
    number: 1,
    titleFr: 'Le premier pas',
    titleEn: 'The first step',
    speaker: 'physionomiste',
    sceneFr: "Bienvenue au Royale. Je suis Camille, je reconnais les visages. Vous avez l'air d'un joueur sérieux : montrez-moi ce que vous valez au blackjack.",
    sceneEn: "Welcome to the Royale. I'm Camille, I remember faces. You look like a serious player: show me what you can do at blackjack.",
    objective: { metric: 'blackjackNetWon', target: 100, unit: 'rc', fr: 'Gagner 100 RC nets au blackjack', en: 'Win 100 net RC at blackjack' },
    reward: { rc: 150 },
    accent: '#2fbf71',
  },
  {
    id: 'ch2-roue-tourne',
    number: 2,
    titleFr: 'La roue tourne',
    titleEn: 'The wheel turns',
    speaker: 'croupier',
    sceneFr: "Marcel à la roulette. La bille ne triche jamais, mais elle récompense ceux qui restent calmes. Terminez une session avec plus de Royal Chips dans votre poche qu'au début.",
    sceneEn: "Marcel at the roulette table. The ball never cheats, but it rewards those who stay calm. End a session with more Royal Chips in your pocket than when you started.",
    objective: { metric: 'bestRouletteSessionProfit', target: 100, unit: 'rc', fr: 'Rester gagnant de 100 RC sur une session de roulette', en: 'Stay 100 RC ahead over one roulette session' },
    reward: { rc: 200, itemId: 'title-regular' },
    accent: '#e0362f',
  },
  {
    id: 'ch3-porte-astrale',
    number: 3,
    titleFr: 'La porte astrale',
    titleEn: 'The astral door',
    speaker: 'physionomiste',
    sceneFr: "Au bout de l'Avenue Royale, le Salon Astral ouvre sur une autre galaxie. Les habitués y tentent leur chance au moins une fois. Allez voir l'étoile de près.",
    sceneEn: "At the end of the Royal Avenue, the Astral Lounge opens onto another galaxy. Regulars try their luck there at least once. Go and see the star up close.",
    objective: { metric: 'astralPlays', target: 1, unit: 'count', fr: 'Découvrir un jeu du Salon Astral', en: 'Discover a game in the Astral Lounge' },
    reward: { rc: 250 },
    accent: '#8f7bff',
  },
  {
    id: 'ch4-tournoi',
    number: 4,
    titleFr: 'Le tournoi des habitués',
    titleEn: 'The regulars’ tournament',
    speaker: 'patron',
    sceneFr: "Mme Royale en personne. Un habitué ne se contente pas des tables : il monte sur le podium. Inscrivez-vous à un tournoi et terminez dans les trois premiers.",
    sceneEn: "Mrs Royale herself. A regular does not stop at the tables: they climb onto the podium. Enter a tournament and finish in the top three.",
    objective: { metric: 'tournamentTop3', target: 1, unit: 'count', fr: 'Terminer un tournoi dans les 3 premiers', en: 'Finish a tournament in the top 3' },
    reward: { rc: 300 },
    accent: '#ffcc4d',
  },
  {
    id: 'ch5-main-patron',
    number: 5,
    titleFr: 'La main du patron',
    titleEn: 'The boss’s hand',
    speaker: 'croupier',
    sceneFr: "La table de Hold'em ne pardonne pas les distractions. Le patron m'a demandé de surveiller votre jeu. Remportez une main pour entrer dans la cour des grands.",
    sceneEn: "The Hold'em table does not forgive distractions. The boss asked me to watch your play. Win one hand to join the big league.",
    objective: { metric: 'holdemWins', target: 1, unit: 'count', fr: 'Remporter une main de Hold’em', en: 'Win one Hold’em hand' },
    reward: { rc: 350, itemId: 'frame-royal' },
    accent: '#39c98a',
  },
  {
    id: 'ch6-jackpot',
    number: 6,
    titleFr: 'Jackpot !',
    titleEn: 'Jackpot!',
    speaker: 'patron',
    sceneFr: "Rien ne fait plus parler de lui qu'un jackpot qui tombe. Les machines du hall et du Salon Astral attendent leur élu. Faites sonner les cloches.",
    sceneEn: "Nothing gets people talking like a jackpot landing. The machines in the hall and the Astral Lounge await their chosen one. Make the bells ring.",
    objective: { metric: 'jackpotsWon', target: 1, unit: 'count', fr: 'Gagner un jackpot', en: 'Win a jackpot' },
    reward: { rc: 300 },
    accent: '#ff3d6e',
  },
  {
    id: 'ch7-video',
    number: 7,
    titleFr: 'La vidéo ne ment pas',
    titleEn: 'Video tells the truth',
    speaker: 'croupier',
    sceneFr: "Le poker vidéo, c'est mon péché mignon. Pas d'adversaire, juste vous et la stratégie. Gagnez une main pour prouver que vous connaissez Jacks or Better.",
    sceneEn: "Video poker is my guilty pleasure. No opponent, just you and strategy. Win one hand to prove you know Jacks or Better.",
    objective: { metric: 'videoPokerWins', target: 1, unit: 'count', fr: 'Gagner une main de poker vidéo', en: 'Win one hand of video poker' },
    reward: { rc: 400, itemId: 'emote-royal' },
    accent: '#ff9f43',
  },
  {
    id: 'ch8-club-cinq',
    number: 8,
    titleFr: 'Le club des cinq',
    titleEn: 'The level-five club',
    speaker: 'physionomiste',
    sceneFr: "Votre visage est maintenant connu de tout le personnel. Atteignez le niveau 5 : c'est le sésame qui ouvre aussi les portes de la Salle Prestige.",
    sceneEn: "Your face is now known to all the staff. Reach level 5: it is the key that also opens the doors of the Prestige Room.",
    objective: { metric: 'level', target: 5, unit: 'level', fr: 'Atteindre le niveau 5', en: 'Reach level 5' },
    reward: { rc: 400 },
    accent: '#5b9dff',
  },
  {
    id: 'ch9-hautes-spheres',
    number: 9,
    titleFr: 'Les hautes sphères',
    titleEn: 'The upper sphere',
    speaker: 'patron',
    sceneFr: "La Salle Prestige n'accueille que les habitués confirmés. Derrière ses portes dorées, les limites sont plus hautes et le croupier privé connaît son métier. Jouez-y trois manches.",
    sceneEn: "The Prestige Room only welcomes confirmed regulars. Behind its golden doors, limits are higher and the private dealer knows their craft. Play three rounds there.",
    objective: { metric: 'prestigeRounds', target: 3, unit: 'count', fr: 'Jouer 3 manches en Salle Prestige', en: 'Play 3 rounds in the Prestige Room' },
    reward: { rc: 500 },
    accent: '#e6c15c',
  },
  {
    id: 'ch10-fauteuil',
    number: 10,
    titleFr: 'Le fauteuil de la patronne',
    titleEn: 'The owner’s chair',
    speaker: 'patron',
    sceneFr: "Vous n'êtes plus un visiteur, vous êtes un pilier du Royale. Misez 1 000 RC en Salle Prestige et venez vous asseoir à ma table : le fauteuil vous attend.",
    sceneEn: "You are no longer a visitor, you are a pillar of the Royale. Wager 1,000 RC in the Prestige Room and come sit at my table: the chair is waiting for you.",
    objective: { metric: 'prestigeWagered', target: 1000, unit: 'rc', fr: 'Miser 1 000 RC en Salle Prestige', en: 'Wager 1,000 RC in the Prestige Room' },
    reward: { rc: 1000, itemId: 'title-hall' },
    accent: '#f6d77a',
  },
];

export function careerChapter(id: string): CareerChapterDef | undefined {
  return CAREER_CHAPTERS.find((c) => c.id === id);
}

export function careerChapterIndex(id: string): number {
  return CAREER_CHAPTERS.findIndex((c) => c.id === id);
}

export interface CareerProgressInfo {
  value: number;
  target: number;
  ratio: number;
  done: boolean;
}

/** Progression d'un objectif : delta depuis le début du chapitre (sauf le niveau, absolu). */
export function careerProgress(
  def: CareerChapterDef,
  metrics: CareerMetrics,
  baseline: CareerMetrics | null,
  absoluteLevel = false,
): CareerProgressInfo {
  const key = def.objective.metric;
  const target = def.objective.target;
  const cur = key === 'distinctGames' ? metrics.gameKeys.length : metrics[key];
  const base = baseline ? (key === 'distinctGames' ? baseline.gameKeys.length : baseline[key]) : 0;
  const value = key === 'level' || absoluteLevel ? Math.max(0, cur) : Math.max(0, cur - base);
  return { value, target, ratio: Math.min(1, value / target), done: value >= target };
}

/** Salles accessibles : niveau 5 OU au moins 2 chapitres de carrière terminés. */
export const PRESTIGE_LEVEL_REQUIRED = 5;
export const PRESTIGE_CHAPTERS_REQUIRED = 2;

export function isPrestigeUnlocked(level: number, chaptersCompleted: number): boolean {
  return level >= PRESTIGE_LEVEL_REQUIRED || chaptersCompleted >= PRESTIGE_CHAPTERS_REQUIRED;
}

/** Niveau « casino » : maximum du niveau de fidélité (mises) et du niveau du profil. */
export function playerCareerLevel(levelFromWagered: number, levelFromProfile: number): number {
  return Math.max(1, Math.floor(levelFromWagered), Math.floor(levelFromProfile));
}
