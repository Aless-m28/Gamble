/**
 * Phase 20 — Carrière solo « Devenir un habitué » (données pures, testables).
 * Phase 21 — Saison 2 « Devenir une légende » : chapitres 11 à 20, nouveaux
 * personnages, baccara, craps et Ligue hebdomadaire.
 * Objectifs concrets, récompenses en Royal Chips virtuels et cosmétiques.
 * Aucun achat réel.
 */

export type StaffRole = 'physionomiste' | 'croupier' | 'patron' | 'banquier' | 'croupiere' | 'directeur' | 'legende';

export interface CareerStaff {
  role: StaffRole;
  fr: string;
  en: string;
}

export const CAREER_STAFF: Record<StaffRole, CareerStaff> = {
  physionomiste: { role: 'physionomiste', fr: 'Camille, physionomiste', en: 'Camille, doorkeeper' },
  croupier: { role: 'croupier', fr: 'Marcel, croupier', en: 'Marcel, dealer' },
  patron: { role: 'patron', fr: 'Mme Royale, la patronne', en: 'Mrs Royale, the owner' },
  // Phase 21 — Saison 2 « Devenir une légende » : nouveaux personnages.
  banquier: { role: 'banquier', fr: 'Aurélien, banquier du VIP', en: 'Aurélien, VIP banker' },
  croupiere: { role: 'croupiere', fr: 'Inès, croupière du craps', en: 'Inès, craps dealer' },
  directeur: { role: 'directeur', fr: 'M. Diamant, directeur des opérations', en: 'Mr Diamond, operations director' },
  legende: { role: 'legende', fr: 'Sonia, légende du Royale', en: 'Sonia, Royale legend' },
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
  | 'distinctGames'
  | 'baccaratWins'
  | 'baccaratNetWon'
  | 'baccaratNaturals'
  | 'crapsWins'
  | 'leagueSessions'
  | 'leagueNet'
  | 'leagueTiers';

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
  // Phase 21 — baccara, craps et Ligue hebdomadaire.
  baccaratRounds: number;
  baccaratWins: number;
  baccaratNetWon: number;
  baccaratBankerWins: number;
  baccaratNaturals: number;
  crapsRolls: number;
  crapsWins: number;
  crapsNetWon: number;
  leagueSessions: number;
  leagueNet: number;
  leagueTiers: number;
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
    baccaratRounds: 0,
    baccaratWins: 0,
    baccaratNetWon: 0,
    baccaratBankerWins: 0,
    baccaratNaturals: 0,
    crapsRolls: 0,
    crapsWins: 0,
    crapsNetWon: 0,
    leagueSessions: 0,
    leagueNet: 0,
    leagueTiers: 0,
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
  // ================================================================ SAISON 2 — « Devenir une légende » (chapitres 11 à 20)
  {
    id: 'ch11-banquier-vip',
    number: 11,
    titleFr: 'Le banquier du VIP',
    titleEn: 'The VIP banker',
    speaker: 'banquier',
    sceneFr: "Aurélien, banquier du Salon VIP. Ici, pas de décision à prendre : le sabot de six jeux et la table de tirage décident pour vous. Asseyez-vous et gagnez votre première main au baccara.",
    sceneEn: "Aurélien, banker in the VIP Lounge. Here there is no decision to make: the six-deck shoe and the drawing table decide for you. Take a seat and win your first baccarat hand.",
    objective: { metric: 'baccaratWins', target: 1, unit: 'count', fr: 'Gagner une main au baccara', en: 'Win one baccarat hand' },
    reward: { rc: 300 },
    accent: '#d9aa48',
  },
  {
    id: 'ch12-banque-saute',
    number: 12,
    titleFr: 'La banque saute',
    titleEn: 'Breaking the bank',
    speaker: 'banquier',
    sceneFr: "Le Joueur tire à 5 ou moins, la Banque s'arrête à 6 et 7… mais la Banque gagne plus souvent. Misez sur elle, la commission de 5 % est le prix de la maison. Encaissez 150 RC nets au baccara.",
    sceneEn: "Player draws on 5 or less, Banker stands on 6 and 7… but Banker wins more often. Back Banker, the 5% commission is the house price. Collect 150 net RC at baccarat.",
    objective: { metric: 'baccaratNetWon', target: 150, unit: 'rc', fr: 'Gagner 150 RC nets au baccara', en: 'Win 150 net RC at baccarat' },
    reward: { rc: 350 },
    accent: '#c0392b',
  },
  {
    id: 'ch13-lanceur-des',
    number: 13,
    titleFr: 'Le lanceur de dés',
    titleEn: 'The dice thrower',
    speaker: 'croupiere',
    sceneFr: "Inès à la table de craps. Sept ou onze au come-out, et la table s'enflamme. Deux, trois ou douze, et les dés se taisent. Lancez les dés et remportez un lancer gagnant.",
    sceneEn: "Inès at the craps table. Seven or eleven on the come-out and the table lights up. Two, three or twelve and the dice go quiet. Roll the dice and win one roll.",
    objective: { metric: 'crapsWins', target: 1, unit: 'count', fr: 'Gagner un lancer au craps', en: 'Win one craps roll' },
    reward: { rc: 350 },
    accent: '#2fbf71',
  },
  {
    id: 'ch14-neuf-naturel',
    number: 14,
    titleFr: 'Neuf naturel',
    titleEn: 'Natural nine',
    speaker: 'banquier',
    sceneFr: "Un naturel, c'est ce moment suspendu où le sabot parle tout seul : 8 ou 9 dès les deux premières cartes. Le croupier ne tire plus, la table retient son souffle. Gagnez une main avec un naturel.",
    sceneEn: "A natural is that suspended moment when the shoe speaks for itself: 8 or 9 on the first two cards. The dealer draws no more and the table holds its breath. Win a hand with a natural.",
    objective: { metric: 'baccaratNaturals', target: 1, unit: 'count', fr: 'Gagner une main avec un naturel au baccara', en: 'Win a hand with a baccarat natural' },
    reward: { rc: 450, itemId: 'title-legende' },
    accent: '#f6d77a',
  },
  {
    id: 'ch15-semaine-champions',
    number: 15,
    titleFr: 'La semaine des champions',
    titleEn: 'Champions’ week',
    speaker: 'directeur',
    sceneFr: "M. Diamant, directeur des opérations. Chaque lundi, la Ligue du Royale remet les compteurs à zéro. Trois sessions dans la semaine et vous entrez dans le classement local.",
    sceneEn: "Mr Diamond, operations director. Every Monday, the Royale League resets the counters. Three sessions during the week and you enter the local standings.",
    objective: { metric: 'leagueSessions', target: 3, unit: 'count', fr: 'Enregistrer 3 sessions dans la Ligue hebdomadaire', en: 'Record 3 sessions in the weekly League' },
    reward: { rc: 400 },
    accent: '#5b9dff',
  },
  {
    id: 'ch16-premier-palier',
    number: 16,
    titleFr: 'Le premier palier',
    titleEn: 'The first tier',
    speaker: 'directeur',
    sceneFr: "La Ligue récompense le gain net de la semaine. 100 RC pour le Bronze, 300 pour l'Argent, 800 pour l'Or, 2 000 pour la Légende. Atteignez un palier et réclamez votre dû.",
    sceneEn: "The League rewards the week’s net profit. 100 RC for Bronze, 300 for Silver, 800 for Gold, 2,000 for Legend. Reach a tier and claim what you are owed.",
    objective: { metric: 'leagueTiers', target: 1, unit: 'count', fr: 'Réclamer un palier de la Ligue hebdomadaire', en: 'Claim one weekly League tier' },
    reward: { rc: 500 },
    accent: '#b87333',
  },
  {
    id: 'ch17-point-legende',
    number: 17,
    titleFr: 'Le point de la légende',
    titleEn: 'The legend’s point',
    speaker: 'croupiere',
    sceneFr: "Un point établi, puis encore et encore le même total avant le sept. Les cotes se paient aux cotes réelles, mais c'est la mise Passe qui fait la légende. Gagnez cinq lancers au craps.",
    sceneEn: "A point established, then the same total again and again before the seven. Odds pay true odds, but the Pass Line makes the legend. Win five craps rolls.",
    objective: { metric: 'crapsWins', target: 5, unit: 'count', fr: 'Gagner 5 lancers au craps', en: 'Win 5 craps rolls' },
    reward: { rc: 500, itemId: 'emote-legende' },
    accent: '#39c98a',
  },
  {
    id: 'ch18-salle-rois',
    number: 18,
    titleFr: 'La salle des rois',
    titleEn: 'The hall of kings',
    speaker: 'legende',
    sceneFr: "Sonia, ancienne légende du Royale. J'ai usé tous les fauteuils du Prestige avant vous. Les limites y sont hautes, l'air plus rare, et chaque manche compte double dans ma mémoire. Jouez-y huit manches.",
    sceneEn: "Sonia, former Royale legend. I wore out every seat in the Prestige before you. Limits are high, the air is thinner, and every round counts double in my memory. Play eight rounds there.",
    objective: { metric: 'prestigeRounds', target: 8, unit: 'count', fr: 'Jouer 8 manches en Salle Prestige', en: 'Play 8 rounds in the Prestige Room' },
    reward: { rc: 600 },
    accent: '#e6c15c',
  },
  {
    id: 'ch19-tapis-maitres',
    number: 19,
    titleFr: 'Le tapis des maîtres',
    titleEn: 'The masters’ table',
    speaker: 'legende',
    sceneFr: "Le baccara du VIP ne pardonne pas l'impatience. Regardez le sabot, suivez la table de tirage, respirez entre deux donnes. Encore 400 RC nets au baccara et les maîtres vous salueront.",
    sceneEn: "VIP baccarat does not forgive impatience. Watch the shoe, follow the drawing table, breathe between deals. Another 400 net RC at baccarat and the masters will salute you.",
    objective: { metric: 'baccaratNetWon', target: 400, unit: 'rc', fr: 'Gagner 400 RC nets au baccara', en: 'Win 400 net RC at baccarat' },
    reward: { rc: 700 },
    accent: '#a78bfa',
  },
  {
    id: 'ch20-devenir-legende',
    number: 20,
    titleFr: 'Devenir une légende',
    titleEn: 'Become a legend',
    speaker: 'patron',
    sceneFr: "Vous avez tenu la Banque, dompté les dés, gagné la Ligue et traversé le Prestige. Il ne manque qu'une chose : trois paliers de la Ligue dans votre palmarès. Alors, et seulement alors, le Royale vous appellera légende.",
    sceneEn: "You backed the Banker, tamed the dice, won the League and crossed the Prestige. Only one thing is missing: three League tiers on your record. Then, and only then, will the Royale call you a legend.",
    objective: { metric: 'leagueTiers', target: 3, unit: 'count', fr: 'Réclamer 3 paliers de la Ligue hebdomadaire', en: 'Claim 3 weekly League tiers' },
    reward: { rc: 1000, itemId: 'frame-legende' },
    accent: '#ffcc4d',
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
