/**
 * Phase 20 — Carrière solo « Devenir un habitué » (données pures, testables).
 * Phase 21 — Saison 2 « Devenir une légende » : chapitres 11 à 20, nouveaux
 * personnages, baccara, craps et Ligue hebdomadaire.
 * Objectifs concrets, récompenses en Royal Chips virtuels et cosmétiques.
 * Aucun achat réel.
 */

export type StaffRole = 'physionomiste' | 'croupier' | 'patron' | 'banquier' | 'croupiere' | 'directeur' | 'legende' | 'meneur' | 'hotesse' | 'commissaire';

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
  // Phase 24 — Saison 3 « Les gens du casino et la Roue de la Fortune ».
  meneur: { role: 'meneur', fr: 'Léo, meneur de la Roue de la Fortune', en: 'Léo, Wheel of Fortune host' },
  hotesse: { role: 'hotesse', fr: 'Nora, hôtesse du hall', en: 'Nora, hall host' },
  // Phase 35 — Saison 6 « Les Enchères ».
  commissaire: { role: 'commissaire', fr: 'Maître Bellac, commissaire-priseur', en: 'Maître Bellac, auctioneer' },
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
  | 'leagueTiers'
  | 'slotsSpins'
  | 'slotsNetWon'
  | 'wheelSpins'
  | 'wheelWins'
  | 'wheelNetWon'
  | 'wheelBestMultiplier'
  | 'casinoVisits'
  | 'distinctRooms'
  | 'cabaretVisits'
  | 'cabaretShows'
  | 'kenoPlays'
  | 'kenoWins'
  | 'kenoBestHits'
  | 'sicboRolls'
  | 'sicboWins'
  // Phase 26 — Grand Tournoi, rang, Belvédère et décorations.
  | 'grandTournoisPlayed'
  | 'grandTournoiTop5'
  | 'grandTournoiWins'
  | 'rankUps'
  | 'belvedereVisits'
  | 'belvedereRounds'
  | 'decorationsOwned'
  | 'decorationsApplied'
  // Phase 29 — Lagon, Pai Gow, Chemin de fer, Grand Soir.
  | 'paiGowPlays'
  | 'paiGowWins'
  | 'cheminPlays'
  | 'cheminWins'
  | 'grandSoirNights'
  | 'exhibitionPlays'
  | 'lagoonVisits'
  // Phase 30 — tables 3D, Roue du Grand Soir.
  | 'roueSpins'
  | 'roueWins'
  | 'table3dPlays'
  | 'soirWins'
  // Phase 34 — Le Studio, Grand Quiz, Blackjack Switch et jackpot personnel.
  | 'studioVisits'
  | 'quizPlays'
  | 'quizWins'
  | 'quizPerfects'
  | 'quizBestCorrect'
  | 'quizCorrectTotal'
  | 'switchPlays'
  | 'switchWins'
  | 'switchHandsWon'
  | 'personalJackpotWins'
  | 'personalJackpotWon'
  // Phase 35 — Les Enchères, Baccarat Royal et Cascades.
  | 'auctionVisits'
  | 'auctionPlays'
  | 'auctionBids'
  | 'auctionLotsWon'
  | 'auctionExclusiveWon'
  | 'auctionSpent'
  | 'royalPlays'
  | 'royalWins'
  | 'royalPairWins'
  | 'cascadeSpins'
  | 'cascadeWins'
  | 'cascadeFreeSpins'
  | 'cascadeBonusTriggers'
  // Phase 41 — Tournoi Royal en direct et événements saisonniers.
  | 'liveTournamentsPlayed'
  | 'liveTournamentsWon'
  | 'liveTournamentsTop3'
  | 'liveTournamentHands'
  | 'liveTournamentWinnings'
  | 'eventBonusesClaimed'
  | 'eventExclusivesClaimed'
  | 'eventBonusRc'
  // Phase 42 — Trente & Quarante et reprise de partie.
  | 'trentePlays'
  | 'trenteWins'
  | 'trenteNetWon'
  | 'resumedSessions';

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
  // Phase 24 — fréquentation, machines, Roue de la Fortune.
  slotsSpins: number;
  slotsNetWon: number;
  wheelSpins: number;
  wheelWins: number;
  wheelNetWon: number;
  wheelBestMultiplier: number;
  casinoVisits: number;
  visitedRooms: string[];
  distinctRooms: number;
  // Phase 25 — Cabaret d'Or, Keno et Sic Bo.
  cabaretVisits: number;
  cabaretShows: number;
  kenoPlays: number;
  kenoWins: number;
  kenoBestHits: number;
  sicboRolls: number;
  sicboWins: number;
  // Phase 26 — Grand Tournoi, rang, Belvédère et décorations.
  grandTournoisPlayed: number;
  grandTournoiTop5: number;
  grandTournoiWins: number;
  rankUps: number;
  playerRank: number;
  belvedereVisits: number;
  belvedereRounds: number;
  decorationsOwned: number;
  decorationsApplied: number;
  paiGowPlays: number;
  paiGowWins: number;
  cheminPlays: number;
  cheminWins: number;
  grandSoirNights: number;
  exhibitionPlays: number;
  lagoonVisits: number;
  roueSpins: number;
  roueWins: number;
  table3dPlays: number;
  soirWins: number;
  // Phase 34 — Le Studio, Grand Quiz, Blackjack Switch et jackpot personnel.
  studioVisits: number;
  quizPlays: number;
  quizWins: number;
  quizPerfects: number;
  quizBestCorrect: number;
  quizCorrectTotal: number;
  switchPlays: number;
  switchWins: number;
  switchHandsWon: number;
  personalJackpotWins: number;
  personalJackpotWon: number;
  // Phase 35 — Les Enchères, Baccarat Royal et Cascades.
  auctionVisits: number;
  auctionPlays: number;
  auctionBids: number;
  auctionLotsWon: number;
  auctionExclusiveWon: number;
  auctionSpent: number;
  royalPlays: number;
  royalWins: number;
  royalPairWins: number;
  cascadeSpins: number;
  cascadeWins: number;
  cascadeFreeSpins: number;
  cascadeBonusTriggers: number;
  // Phase 41 — Tournoi Royal en direct et événements saisonniers.
  liveTournamentsPlayed: number;
  liveTournamentsWon: number;
  liveTournamentsTop3: number;
  liveTournamentHands: number;
  liveTournamentWinnings: number;
  eventBonusesClaimed: number;
  eventExclusivesClaimed: number;
  eventBonusRc: number;
  // Phase 42 — Trente & Quarante et reprise de partie après rechargement.
  trentePlays: number;
  trenteWins: number;
  trenteNetWon: number;
  resumedSessions: number;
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
    slotsSpins: 0,
    slotsNetWon: 0,
    wheelSpins: 0,
    wheelWins: 0,
    wheelNetWon: 0,
    wheelBestMultiplier: 0,
    casinoVisits: 0,
    visitedRooms: [],
    distinctRooms: 0,
    cabaretVisits: 0,
    cabaretShows: 0,
    kenoPlays: 0,
    kenoWins: 0,
    kenoBestHits: 0,
    sicboRolls: 0,
    sicboWins: 0,
    grandTournoisPlayed: 0,
    grandTournoiTop5: 0,
    grandTournoiWins: 0,
    rankUps: 0,
    playerRank: 1,
    belvedereVisits: 0,
    belvedereRounds: 0,
    decorationsOwned: 0,
    decorationsApplied: 0,
    paiGowPlays: 0,
    paiGowWins: 0,
    cheminPlays: 0,
    cheminWins: 0,
    grandSoirNights: 0,
    exhibitionPlays: 0,
    lagoonVisits: 0,
    roueSpins: 0,
    roueWins: 0,
    table3dPlays: 0,
    soirWins: 0,
    studioVisits: 0,
    quizPlays: 0,
    quizWins: 0,
    quizPerfects: 0,
    quizBestCorrect: 0,
    quizCorrectTotal: 0,
    switchPlays: 0,
    switchWins: 0,
    switchHandsWon: 0,
    personalJackpotWins: 0,
    personalJackpotWon: 0,
    auctionVisits: 0,
    auctionPlays: 0,
    auctionBids: 0,
    auctionLotsWon: 0,
    auctionExclusiveWon: 0,
    auctionSpent: 0,
    royalPlays: 0,
    royalWins: 0,
    royalPairWins: 0,
    cascadeSpins: 0,
    cascadeWins: 0,
    cascadeFreeSpins: 0,
    cascadeBonusTriggers: 0,
    liveTournamentsPlayed: 0,
    liveTournamentsWon: 0,
    liveTournamentsTop3: 0,
    liveTournamentHands: 0,
    liveTournamentWinnings: 0,
    eventBonusesClaimed: 0,
    eventExclusivesClaimed: 0,
    eventBonusRc: 0,
    trentePlays: 0,
    trenteWins: 0,
    trenteNetWon: 0,
    resumedSessions: 0,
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
  // ================================================================ SAISON 3 — « Les gens du casino et la Roue de la Fortune » (chapitres 21 à 30)
  {
    id: 'ch21-meneur-hall',
    number: 21,
    titleFr: 'Le meneur du hall',
    titleEn: 'The hall host',
    speaker: 'meneur',
    sceneFr: "Léo, meneur de la Roue de la Fortune. Le hall a changé de visage : des visiteurs, des croupiers partout, et ma grande roue de 54 secteurs sous les lustres. Avant de la lancer, montrez-moi que vous êtes un habitué des rouleaux : jouez vingt tours à la salle des machines.",
    sceneEn: "Léo, host of the Wheel of Fortune. The hall has a new face: visitors, dealers everywhere, and my great 54-sector wheel under the chandeliers. Before spinning it, show me you are a reel regular: play twenty rounds in the slot hall.",
    objective: { metric: 'slotsSpins', target: 20, unit: 'count', fr: 'Jouer 20 tours de machine à sous', en: 'Play 20 slot machine rounds' },
    reward: { rc: 500 },
    accent: '#d4af37',
  },
  {
    id: 'ch22-roue-scene',
    number: 22,
    titleFr: 'La roue entre en scène',
    titleEn: 'The wheel takes the stage',
    speaker: 'meneur',
    sceneFr: "Cinquante-quatre secteurs, tous les mêmes chances : 52,5 de multiplicateurs pour 54 cases, soit 97,22 % de retour théorique. Pas de triche, seulement la physique et un pointeur doré. Lancez la roue cinq fois et écoutez-moi annoncer le résultat.",
    sceneEn: "Fifty-four sectors, all equally likely: 52.5 in multipliers across 54 pockets, a 97.22% theoretical return. No tricks, only physics and a golden pointer. Spin the wheel five times and hear me call the result.",
    objective: { metric: 'wheelSpins', target: 5, unit: 'count', fr: 'Lancer 5 fois la Roue de la Fortune', en: 'Spin the Wheel of Fortune 5 times' },
    reward: { rc: 550 },
    accent: '#f6d77a',
  },
  {
    id: 'ch23-jackpot-saison',
    number: 23,
    titleFr: 'Premier jackpot de la saison',
    titleEn: 'First jackpot of the season',
    speaker: 'hotesse',
    sceneFr: "Nora, hôtesse du hall. Toute la salle des machines parle du jackpot commun qui grimpe à chaque mise. Un vrai pilier du Royale en décroche au moins un. Faites sonner les cloches et revenez me voir.",
    sceneEn: "Nora, hall host. The whole slot hall talks about the shared jackpot growing with every bet. A true Royale regular hits at least one. Ring the bells and come back to see me.",
    objective: { metric: 'jackpotsWon', target: 1, unit: 'count', fr: 'Décrocher un jackpot à la salle des machines', en: 'Hit a jackpot in the slot hall' },
    reward: { rc: 600 },
    accent: '#ff3d6e',
  },
  {
    id: 'ch24-tour-hall',
    number: 24,
    titleFr: 'Le tour du hall',
    titleEn: 'The grand tour',
    speaker: 'hotesse',
    sceneFr: "On reconnaît les habitués à leur itinéraire : un passage au blackjack, un regard à la roulette, un verre au bar, un crochet par le Prestige. Visitez huit salles différentes du casino et le Royale sera comme chez vous.",
    sceneEn: "Regulars are known by their route: a stop at blackjack, a look at roulette, a drink at the bar, a detour through Prestige. Visit eight different casino rooms and the Royale will feel like home.",
    objective: { metric: 'distinctRooms', target: 8, unit: 'count', fr: 'Visiter 8 salles différentes du casino', en: 'Visit 8 different casino rooms' },
    reward: { rc: 600 },
    accent: '#8f7bff',
  },
  {
    id: 'ch25-multiplicateur-cinq',
    number: 25,
    titleFr: 'Le multiplicateur ×5',
    titleEn: 'The ×5 multiplier',
    speaker: 'meneur',
    sceneFr: "Les grands multiplicateurs sont rares : un seul ×5, un ×8 et un ×10 sur les cinquante-quatre secteurs. Quand l’un d’eux passe sous le pointeur, le hall entier se retourne. Décrochez un ×5 ou mieux.",
    sceneEn: "Big multipliers are rare: only one ×5, one ×8 and one ×10 across the fifty-four sectors. When one of them stops under the pointer, the whole hall turns around. Land a ×5 or better.",
    objective: { metric: 'wheelBestMultiplier', target: 5, unit: 'count', fr: 'Décrocher un multiplicateur ×5 ou plus à la roue', en: 'Land a ×5 or higher multiplier on the wheel' },
    reward: { rc: 700, itemId: 'emote-royal' },
    accent: '#ffcc4d',
  },
  {
    id: 'ch26-rouleaux-rapportent',
    number: 26,
    titleFr: 'Les rouleaux rapportent',
    titleEn: 'Reels pay out',
    speaker: 'croupier',
    sceneFr: "Marcel, croupier. Les douze machines de la salle tournent toute la nuit, et certaines lignes paient bien plus que d’autres. Encaissez cinq cents Royal Chips nets aux machines à sous et la maison vous respectera.",
    sceneEn: "Marcel, dealer. The twelve machines in the hall spin all night, and some lines pay far better than others. Collect five hundred net Royal Chips on the slot machines and the house will respect you.",
    objective: { metric: 'slotsNetWon', target: 500, unit: 'rc', fr: 'Gagner 500 RC nets aux machines à sous', en: 'Win 500 net RC on the slot machines' },
    reward: { rc: 750 },
    accent: '#2fbf71',
  },
  {
    id: 'ch27-roue-paie',
    number: 27,
    titleFr: 'La roue paie',
    titleEn: 'The wheel pays',
    speaker: 'meneur',
    sceneFr: "Avec 97,22 % de retour, la roue n’est pas là pour plumer le visiteur : elle récompense la régularité. Enchaînez les tours, les ×1 remboursent la mise et les ×2 ou mieux font la différence. Gagnez trois cents RC nets à la Roue de la Fortune.",
    sceneEn: "With a 97.22% return, the wheel is not there to pluck the visitor: it rewards consistency. Keep spinning, ×1 returns the stake and ×2 or better makes the difference. Win three hundred net RC on the Wheel of Fortune.",
    objective: { metric: 'wheelNetWon', target: 300, unit: 'rc', fr: 'Gagner 300 RC nets à la Roue de la Fortune', en: 'Win 300 net RC on the Wheel of Fortune' },
    reward: { rc: 800 },
    accent: '#e6b84d',
  },
  {
    id: 'ch28-pilier-royale',
    number: 28,
    titleFr: 'Pilier du Royale',
    titleEn: 'Pillar of the Royale',
    speaker: 'hotesse',
    sceneFr: "Nora, hôtesse du hall. Les gens du casino sont partout : visiteurs qui circulent, joueurs attablés, croupiers derrière chaque table, barman au comptoir. Entrez soixante fois dans les salles et vous ferez partie du décor.",
    sceneEn: "Nora, hall host. The casino people are everywhere: visitors walking around, seated players, dealers behind every table, a bartender at the counter. Enter the rooms sixty times and you will be part of the scenery.",
    objective: { metric: 'casinoVisits', target: 60, unit: 'count', fr: 'Entrer 60 fois dans les salles du casino', en: 'Enter the casino rooms 60 times' },
    reward: { rc: 850, itemId: 'title-hall' },
    accent: '#ff8a5c',
  },
  {
    id: 'ch29-grand-tour',
    number: 29,
    titleFr: 'Le grand tour',
    titleEn: 'The long haul',
    speaker: 'patron',
    sceneFr: "Mme Royale. La saison 3 ne se gagne pas en un tour de roue : soixante tours de machine à sous, c’est ce qui sépare le curieux de l’habitué. Les douze machines vous attendent, jackpot commun compris.",
    sceneEn: "Mrs Royale. Season 3 is not won on one spin: sixty slot rounds is what separates the curious from the regular. The twelve machines await you, shared jackpot included.",
    objective: { metric: 'slotsSpins', target: 60, unit: 'count', fr: 'Jouer 60 tours de machine à sous', en: 'Play 60 slot machine rounds' },
    reward: { rc: 900 },
    accent: '#ff3d6e',
  },
  {
    id: 'ch30-legende-roue',
    number: 30,
    titleFr: 'La légende de la roue',
    titleEn: 'Legend of the wheel',
    speaker: 'meneur',
    sceneFr: "Vous connaissez les gens du casino, les douze machines, le jackpot commun et les cinquante-quatre secteurs. Vingt lancers de la grande roue, et le meneur annoncera votre nom à chaque fois. Le hall retiendra le vôtre : celui d’une légende de la Roue de la Fortune.",
    sceneEn: "You know the casino people, the twelve machines, the shared jackpot and the fifty-four sectors. Twenty spins of the great wheel, and the host will call your name every time. The hall will remember yours: that of a Wheel of Fortune legend.",
    objective: { metric: 'wheelSpins', target: 20, unit: 'count', fr: 'Lancer 20 fois la Roue de la Fortune', en: 'Spin the Wheel of Fortune 20 times' },
    reward: { rc: 1200, itemId: 'frame-legende' },
    accent: '#f6d77a',
  },
  // ---------------------------------------------------------------- Saison 4 (Phase 25) — Le Cabaret d'Or, le Keno et le Sic Bo
  {
    id: 'ch31-rideau-se-leve',
    number: 31,
    titleFr: 'Le rideau se lève',
    titleEn: 'The curtain rises',
    speaker: 'meneur',
    sceneFr: "Léo, meneur du Cabaret d’Or. Poussez la porte au bout de l’Avenue Royale : scène, rideau de velours, projecteurs et tables rondes. Le Cabaret d’Or vous attend pour la saison 4.",
    sceneEn: "Léo, host of the Cabaret d’Or. Push the door at the end of the Royal Avenue: stage, velvet curtain, spotlights and round tables. The Cabaret d’Or awaits you for season 4.",
    objective: { metric: 'cabaretVisits', target: 1, unit: 'count', fr: 'Entrer au Cabaret d’Or', en: 'Enter the Cabaret d’Or' },
    reward: { rc: 600 },
    accent: '#f6c453',
  },
  {
    id: 'ch32-spectacle-de-leo',
    number: 32,
    titleFr: 'Le spectacle de Léo',
    titleEn: 'Léo’s show',
    speaker: 'meneur',
    sceneFr: "Toutes les six minutes, les lumières changent, la musique monte et les Danseuses de l’Or entrent en scène pour quarante secondes. Restez pour le premier spectacle : il se rejoue sans jamais figer le jeu.",
    sceneEn: "Every six minutes the lights change, the music rises and the Golden Dancers take the stage for forty seconds. Stay for the first show: it replays without ever freezing the game.",
    objective: { metric: 'cabaretShows', target: 1, unit: 'count', fr: 'Voir un spectacle au Cabaret d’Or', en: 'Watch one show at the Cabaret d’Or' },
    reward: { rc: 650 },
    accent: '#b3203a',
  },
  {
    id: 'ch33-grille-de-80',
    number: 33,
    titleFr: 'La grille de 80',
    titleEn: 'The 80-number grid',
    speaker: 'croupier',
    sceneFr: "Marcel à la borne Keno. Quatre-vingts numéros, vingt tirés, de un à dix cochés : à vous de choisir votre risque. Cinq tickets et le tableau des gains n’aura plus de secret pour vous.",
    sceneEn: "Marcel at the Keno machine. Eighty numbers, twenty drawn, one to ten picks: you choose your risk. Five tickets and the payout table will hold no secrets.",
    objective: { metric: 'kenoPlays', target: 5, unit: 'count', fr: 'Jouer 5 tickets de Keno', en: 'Play 5 Keno tickets' },
    reward: { rc: 700 },
    accent: '#3ddc97',
  },
  {
    id: 'ch34-trois-numeros',
    number: 34,
    titleFr: 'Trois numéros',
    titleEn: 'Three numbers',
    speaker: 'croupier',
    sceneFr: "Trois numéros trouvés sur un même tirage, c’est le premier vrai frisson du Keno. Cochez peu de numéros ou beaucoup : le tirage reste le même, vingt boules sur quatre-vingts.",
    sceneEn: "Three matched numbers on one draw is the first real thrill of Keno. Pick few or many: the draw stays the same, twenty balls out of eighty.",
    objective: { metric: 'kenoBestHits', target: 3, unit: 'count', fr: 'Trouver 3 numéros sur un tirage Keno', en: 'Match 3 numbers in one Keno draw' },
    reward: { rc: 750 },
    accent: '#3ddc97',
  },
  {
    id: 'ch35-gain-keno',
    number: 35,
    titleFr: 'Le gain du Keno',
    titleEn: 'A Keno win',
    speaker: 'croupier',
    sceneFr: "Un ticket gagnant au Keno, ce n’est pas de la chance : c’est un tableau de gains vérifié et un RTP affiché. Ramenez un ticket qui rend plus qu’il n’a coûté.",
    sceneEn: "A winning Keno ticket is not luck: it is a verified payout table and a displayed RTP. Bring back a ticket that returns more than it cost.",
    objective: { metric: 'kenoWins', target: 1, unit: 'count', fr: 'Gagner un ticket de Keno', en: 'Win one Keno ticket' },
    reward: { rc: 800 },
    accent: '#ffd166',
  },
  {
    id: 'ch36-trois-des',
    number: 36,
    titleFr: 'Les trois dés du Cabaret',
    titleEn: 'The Cabaret dice',
    speaker: 'croupiere',
    sceneFr: "Inès à la table de Sic Bo. Trois dés, un tableau de gains complet : Petit, Grand, sommes, brelans, paires et simples. Cinq lancers pour apprivoiser les dés.",
    sceneEn: "Inès at the Sic Bo table. Three dice, a full payout table: Small, Big, totals, triples, pairs and singles. Five rolls to tame the dice.",
    objective: { metric: 'sicboRolls', target: 5, unit: 'count', fr: 'Lancer 5 fois les dés au Sic Bo', en: 'Roll the Sic Bo dice 5 times' },
    reward: { rc: 850 },
    accent: '#19b8c9',
  },
  {
    id: 'ch37-petit-ou-grand',
    number: 37,
    titleFr: 'Petit ou Grand',
    titleEn: 'Small or Big',
    speaker: 'croupiere',
    sceneFr: "Petit de 4 à 10, Grand de 11 à 17, 1:1, mais un brelan fait tout perdre. Deux lancers gagnants et la table vous reconnaîtra.",
    sceneEn: "Small from 4 to 10, Big from 11 to 17, 1:1, but any triple loses it all. Two winning rolls and the table will know you.",
    objective: { metric: 'sicboWins', target: 2, unit: 'count', fr: 'Gagner 2 lancers au Sic Bo', en: 'Win 2 Sic Bo rolls' },
    reward: { rc: 900 },
    accent: '#19b8c9',
  },
  {
    id: 'ch38-tableau-des-gains',
    number: 38,
    titleFr: 'Le tableau des gains',
    titleEn: 'The payout table',
    speaker: 'croupiere',
    sceneFr: "Somme 4 ou 17 à 60:1, brelan précis à 180:1, simple à 3:1 : chaque case a son RTP calculé. Quinze lancers au Sic Bo et vous lirez le tableau d’un coup d’œil.",
    sceneEn: "Total 4 or 17 at 60:1, specific triple at 180:1, single at 3:1: every spot has its own computed RTP. Fifteen Sic Bo rolls and you will read the table at a glance.",
    objective: { metric: 'sicboRolls', target: 15, unit: 'count', fr: 'Lancer 15 fois les dés au Sic Bo', en: 'Roll the Sic Bo dice 15 times' },
    reward: { rc: 950 },
    accent: '#e0362f',
  },
  {
    id: 'ch39-habitué-cabaret',
    number: 39,
    titleFr: 'Habitué du Cabaret',
    titleEn: 'Cabaret regular',
    speaker: 'patron',
    sceneFr: "Mme Royale. Trois spectacles au Cabaret d’Or : vous connaissez maintenant le rythme des lumières, la musique de Léo et les pas des Danseuses de l’Or. Le rendez-vous du jour vous attend aussi au cabaret.",
    sceneEn: "Mrs Royale. Three shows at the Cabaret d’Or: you now know the rhythm of the lights, Léo’s music and the steps of the Golden Dancers. The daily rendezvous also awaits you at the cabaret.",
    objective: { metric: 'cabaretShows', target: 3, unit: 'count', fr: 'Voir 3 spectacles au Cabaret d’Or', en: 'Watch 3 shows at the Cabaret d’Or' },
    reward: { rc: 1000 },
    accent: '#f6c453',
  },
  {
    id: 'ch40-legende-cabaret',
    number: 40,
    titleFr: 'La légende du Cabaret',
    titleEn: 'Cabaret legend',
    speaker: 'legende',
    sceneFr: "Sonia, légende du Royale. Le Cabaret d’Or, le Keno, le Sic Bo, le hall et ses quatorze salles : vous avez tout vu, tout joué, tout compris. Cinq spectacles et la scène est à vous pour toujours.",
    sceneEn: "Sonia, Royale legend. The Cabaret d’Or, Keno, Sic Bo, the hall and its fourteen rooms: you have seen it all, played it all, understood it all. Five shows and the stage is yours forever.",
    objective: { metric: 'cabaretShows', target: 5, unit: 'count', fr: 'Voir 5 spectacles au Cabaret d’Or', en: 'Watch 5 shows at the Cabaret d’Or' },
    reward: { rc: 1200 },
    accent: '#f6d77a',
  },
  // ---------------------------------------------------------------- Saison 4 (Phase 26) — Le Grand Tournoi, le rang et le Belvédère
  {
    id: 'ch41-grand-tournoi',
    number: 41,
    titleFr: 'Le Grand Tournoi',
    titleEn: 'The Grand Tournament',
    speaker: 'meneur',
    sceneFr: "Léo, meneur du Royale. Chaque jour, un tournoi gratuit : blackjack, roulette ou sic bo selon le jour, quinze adversaires, trois manches et un tapis de départ égal. Inscrivez-vous et voyez jusqu'où vous montez.",
    sceneEn: "Léo, Royale host. Every day, a free tournament: blackjack, roulette or sic bo depending on the day, fifteen opponents, three rounds and an equal starting stack. Enter and see how high you climb.",
    objective: { metric: 'grandTournoisPlayed', target: 1, unit: 'count', fr: 'Jouer un Grand Tournoi', en: 'Play one Grand Tournament' },
    reward: { rc: 1000 },
    accent: '#f6c453',
  },
  {
    id: 'ch42-podium-tournoi',
    number: 42,
    titleFr: 'Le podium du jour',
    titleEn: 'The daily podium',
    speaker: 'patron',
    sceneFr: "Mme Royale. Les cinq premiers du Grand Tournoi repartent avec des Royal Chips. Trois manches, des mises qui montent, et le classement s'affiche en direct.",
    sceneEn: "Mrs Royale. The top five of the Grand Tournament leave with Royal Chips. Three rounds, rising bets, and the leaderboard updates live.",
    objective: { metric: 'grandTournoiTop5', target: 1, unit: 'count', fr: 'Terminer dans le top 5 du Grand Tournoi', en: 'Finish in the top 5 of the Grand Tournament' },
    reward: { rc: 1100 },
    accent: '#f6c453',
  },
  {
    id: 'ch43-couronne-tournoi',
    number: 43,
    titleFr: 'La couronne du tournoi',
    titleEn: 'The tournament crown',
    speaker: 'legende',
    sceneFr: "Sonia, légende du Royale. Gagner un Grand Tournoi, c'est battre quinze profils différents en trois manches. Remportez la première place et la couronne est à vous.",
    sceneEn: "Sonia, Royale legend. Winning a Grand Tournament means beating fifteen different profiles in three rounds. Take first place and the crown is yours.",
    objective: { metric: 'grandTournoiWins', target: 1, unit: 'count', fr: 'Remporter un Grand Tournoi', en: 'Win one Grand Tournament' },
    reward: { rc: 1500 },
    accent: '#ffd166',
  },
  {
    id: 'ch44-belvedere',
    number: 44,
    titleFr: 'Le Belvédère',
    titleEn: 'The Belvedere',
    speaker: 'directeur',
    sceneFr: "M. Diamant, directeur des opérations. Tout en haut du casino, la quinzième salle ouvre sur la ville de nuit : baie vitrée, quatre tables neuves et un lustre suspendu. Atteignez le rang requis et poussez la porte.",
    sceneEn: "Mr Diamond, operations director. At the very top of the casino, the fifteenth room opens onto the city at night: a glass wall, four new tables and a hanging chandelier. Reach the required rank and push the door.",
    objective: { metric: 'belvedereVisits', target: 1, unit: 'count', fr: 'Entrer au Belvédère', en: 'Enter the Belvedere' },
    reward: { rc: 1200 },
    accent: '#7fb6ff',
  },
  {
    id: 'ch45-vue-sur-la-ville',
    number: 45,
    titleFr: 'Vue sur la ville',
    titleEn: 'City view',
    speaker: 'directeur',
    sceneFr: "Trois manches au Belvédère : deux blackjacks à hautes limites, une roulette européenne et un baccara. Les croupiers dédiés vous attendent devant la baie vitrée.",
    sceneEn: "Three rounds at the Belvedere: two high-limit blackjacks, one European roulette and one baccarat. Dedicated dealers await you in front of the glass wall.",
    objective: { metric: 'belvedereRounds', target: 3, unit: 'count', fr: 'Jouer 3 manches au Belvédère', en: 'Play 3 rounds at the Belvedere' },
    reward: { rc: 1300 },
    accent: '#7fb6ff',
  },
  {
    id: 'ch46-tables-hautes',
    number: 46,
    titleFr: 'Les tables hautes',
    titleEn: 'The high tables',
    speaker: 'croupiere',
    sceneFr: "Inès, croupière du Royale. Dix manches au Belvédère : la vue est belle, mais les limites sont hautes. Regardez la ville entre deux donnes.",
    sceneEn: "Inès, Royale dealer. Ten rounds at the Belvedere: the view is fine, but the limits are high. Look at the city between deals.",
    objective: { metric: 'belvedereRounds', target: 10, unit: 'count', fr: 'Jouer 10 manches au Belvédère', en: 'Play 10 rounds at the Belvedere' },
    reward: { rc: 1400 },
    accent: '#7fb6ff',
  },
  {
    id: 'ch47-premiere-etoile',
    number: 47,
    titleFr: 'Première étoile du rang',
    titleEn: 'First rank star',
    speaker: 'hotesse',
    sceneFr: "Nora, hôtesse du hall. Chaque mise, dans chaque salle et à chaque jeu, fait monter votre rang. Trois promotions et votre emblème brillera dans la barre du haut.",
    sceneEn: "Nora, hall host. Every bet, in every room and every game, raises your rank. Three promotions and your emblem will shine in the top bar.",
    objective: { metric: 'rankUps', target: 3, unit: 'count', fr: 'Monter 3 fois de rang de joueur', en: 'Go up 3 player ranks' },
    reward: { rc: 1300 },
    accent: '#f6c453',
  },
  {
    id: 'ch48-collectionneur-decor',
    number: 48,
    titleFr: 'Le collectionneur de décor',
    titleEn: 'The decor collector',
    speaker: 'patron',
    sceneFr: "Mme Royale. La boutique de décorations propose tapis, luminaires, tableaux et plantes, en RC ou en clés de coffre. Achetez votre première pièce et choisissez la salle où elle brillera.",
    sceneEn: "Mrs Royale. The decoration shop offers rugs, light fixtures, paintings and plants, in RC or chest keys. Buy your first piece and choose the room where it will shine.",
    objective: { metric: 'decorationsOwned', target: 1, unit: 'count', fr: 'Acheter une décoration', en: 'Buy one decoration' },
    reward: { rc: 1400 },
    accent: '#d4a53a',
  },
  {
    id: 'ch49-salle-decoree',
    number: 49,
    titleFr: 'Une salle décorée',
    titleEn: 'A decorated room',
    speaker: 'directeur',
    sceneFr: "M. Diamant. Une décoration achetée ne suffit pas : appliquez-la salle par salle. Deux salles ornées et le casino prendra des couleurs bien à vous.",
    sceneEn: "Mr Diamond. Buying a decoration is not enough: apply it room by room. Two decorated rooms and the casino will wear your own colours.",
    objective: { metric: 'decorationsApplied', target: 2, unit: 'count', fr: 'Appliquer des décorations dans 2 salles', en: 'Apply decorations in 2 rooms' },
    reward: { rc: 1500 },
    accent: '#d4a53a',
  },
  {
    id: 'ch50-legende-belvedere',
    number: 50,
    titleFr: 'Légende du Belvédère',
    titleEn: 'Belvedere legend',
    speaker: 'legende',
    sceneFr: "Sonia, légende du Royale. Trois Grands Tournois, le Belvédère, votre rang et vos décorations : le casino est à vous. La ville brille sous vos fenêtres, et votre nom avec elle.",
    sceneEn: "Sonia, Royale legend. Three Grand Tournaments, the Belvedere, your rank and your decorations: the casino is yours. The city shines below your windows, and so does your name.",
    objective: { metric: 'grandTournoisPlayed', target: 3, unit: 'count', fr: 'Jouer 3 Grands Tournois', en: 'Play 3 Grand Tournaments' },
    reward: { rc: 2000 },
    accent: '#f6d77a',
  },
  // ================================================================ SAISON 4 — « Le Grand Soir » (chapitres 51 à 60, Phase 29)
  {
    id: 'ch51-bienvenue-lagon', number: 51, titleFr: 'Bienvenue au Lagon', titleEn: 'Welcome to the Lagoon', speaker: 'hotesse',
    sceneFr: "Nora, hôtesse du hall. La 16e salle vient d'ouvrir : bassin bleu-vert, palmiers et cocktails. Allez y faire un tour, le calme avant la fête.", sceneEn: "Nora, hall host. The 16th room just opened: blue-green pool, palm trees and cocktails. Take a look, calm before the party.",
    objective: { metric: 'lagoonVisits', target: 1, unit: 'count', fr: 'Visiter Le Lagon', en: 'Visit The Lagoon' }, reward: { rc: 1200 }, accent: '#19c7c0',
  },
  {
    id: 'ch52-pai-gow-decouverte', number: 52, titleFr: 'Le partage du Pai Gow', titleEn: 'The Pai Gow split', speaker: 'croupier',
    sceneFr: "Marcel, croupier. Sept cartes, un joker, et l'art de couper en 5 et 2. La basse d'abord, la haute ensuite : la banque gagne les égalités. Essayez trois mains.", sceneEn: "Marcel, dealer. Seven cards, one joker, and the art of splitting 5 and 2. Low first, high next: the house wins ties. Try three hands.",
    objective: { metric: 'paiGowPlays', target: 3, unit: 'count', fr: 'Jouer 3 mains de Pai Gow', en: 'Play 3 Pai Gow hands' }, reward: { rc: 1400 }, accent: '#ffd166',
  },
  {
    id: 'ch53-pai-gow-gain', number: 53, titleFr: 'Le joker à votre table', titleEn: 'The joker at your table', speaker: 'croupier',
    sceneFr: "Deux victoires au Pai Gow, commission comprise. Le joker ne fait pas tout : c'est le partage qui décide.", sceneEn: "Two Pai Gow wins, commission included. The joker does not do everything: the split decides.",
    objective: { metric: 'paiGowWins', target: 2, unit: 'count', fr: 'Gagner 2 mains de Pai Gow', en: 'Win 2 Pai Gow hands' }, reward: { rc: 1600 }, accent: '#ffd166',
  },
  {
    id: 'ch54-chemin-sabot', number: 54, titleFr: 'Le sabot de 416 cartes', titleEn: 'The 416-card shoe', speaker: 'banquier',
    sceneFr: "Aurélien, banquier du VIP. Le Chemin de fer ne se joue pas au hasard : huit jeux, une banque qui tourne, et chaque ponte attend son tour. Jouez quatre coups.", sceneEn: "Aurélien, VIP banker. Chemin de fer is not luck: eight decks, a rotating bank, and every player waits their turn. Play four coups.",
    objective: { metric: 'cheminPlays', target: 4, unit: 'count', fr: 'Jouer 4 coups au Chemin de fer', en: 'Play 4 Chemin de fer coups' }, reward: { rc: 1600 }, accent: '#9ff5e8',
  },
  {
    id: 'ch55-chemin-banque', number: 55, titleFr: 'La banque tourne', titleEn: 'The bank turns', speaker: 'banquier',
    sceneFr: "Gagner deux coups au Chemin de fer, contre la banque ou avec elle. Le sabot se souviendra de votre nom.", sceneEn: "Win two Chemin de fer coups, against the bank or with it. The shoe will remember your name.",
    objective: { metric: 'cheminWins', target: 2, unit: 'count', fr: 'Gagner 2 coups au Chemin de fer', en: 'Win 2 Chemin de fer coups' }, reward: { rc: 1800 }, accent: '#9ff5e8',
  },
  {
    id: 'ch56-grand-soir-arrive', number: 56, titleFr: 'Le Grand Soir arrive', titleEn: 'The Grand Soir is coming', speaker: 'meneur',
    sceneFr: "Léo, meneur de la Roue. De 20 h à 23 h, le casino change de visage : guirlandes, jackpot qui grimpe deux fois plus vite et lots doublés. Soyez là pendant l'événement.", sceneEn: "Léo, Wheel host. From 8 pm to 11 pm the casino changes: garlands, jackpot climbing twice as fast and doubled prizes. Be there during the event.",
    objective: { metric: 'grandSoirNights', target: 1, unit: 'count', fr: 'Vivre 1 Grand Soir (20 h – 23 h)', en: 'Experience 1 Grand Soir (8 pm – 11 pm)' }, reward: { rc: 2000 }, accent: '#ff7ab8',
  },
  {
    id: 'ch57-table-exhibition', number: 57, titleFr: 'La table d’exhibition', titleEn: 'The exhibition table', speaker: 'legende',
    sceneFr: "Sonia, légende du Royale. Pendant le Grand Soir, la table d'exhibition réunit cinq IA plus fortes que les habitués. Asseyez-vous et tenez au moins une main.", sceneEn: "Sonia, Royale legend. During the Grand Soir, the exhibition table gathers five AIs stronger than the regulars. Sit down and survive at least one hand.",
    objective: { metric: 'exhibitionPlays', target: 1, unit: 'count', fr: 'Jouer 1 main à la table d’exhibition', en: 'Play 1 hand at the exhibition table' }, reward: { rc: 2200 }, accent: '#ff7ab8',
  },
  {
    id: 'ch58-lagon-soir', number: 58, titleFr: 'Le Lagon à la nuit tombée', titleEn: 'The Lagoon after dark', speaker: 'hotesse',
    sceneFr: "Le Lagon est encore plus beau quand les lumières baissent. Revenez-y trois fois, et laissez le bar à cocktails faire le reste.", sceneEn: "The Lagoon is even finer when lights go down. Come back three times and let the cocktail bar do the rest.",
    objective: { metric: 'lagoonVisits', target: 3, unit: 'count', fr: 'Visiter Le Lagon 3 fois', en: 'Visit The Lagoon 3 times' }, reward: { rc: 1800 }, accent: '#19c7c0',
  },
  {
    id: 'ch59-soir-de-gloire', number: 59, titleFr: 'Un soir de gloire', titleEn: 'A night of glory', speaker: 'directeur',
    sceneFr: "M. Diamant, directeur des opérations. Trois Grands Soirs vécus, trois fois plus de raisons de célébrer. Le Royale s'illumine pour vous.", sceneEn: "Mr Diamond, operations director. Three Grand Soirs experienced, three times more reasons to celebrate. The Royale lights up for you.",
    objective: { metric: 'grandSoirNights', target: 3, unit: 'count', fr: 'Vivre 3 Grands Soirs', en: 'Experience 3 Grand Soirs' }, reward: { rc: 2600 }, accent: '#ff7ab8',
  },
  {
    id: 'ch60-roi-du-grand-soir', number: 60, titleFr: 'Roi du Grand Soir', titleEn: 'King of the Grand Soir', speaker: 'legende',
    sceneFr: "Sonia. Le Lagon, le Pai Gow, le Chemin de fer, la table d'exhibition : vous avez tout vu de la saison 4. Le Grand Soir n'a plus de secret pour vous.", sceneEn: "Sonia. The Lagoon, Pai Gow, Chemin de fer, the exhibition table: you have seen everything in season 4. The Grand Soir holds no more secrets for you.",
    objective: { metric: 'exhibitionPlays', target: 3, unit: 'count', fr: 'Jouer 3 mains à la table d’exhibition', en: 'Play 3 hands at the exhibition table' }, reward: { rc: 3000 }, accent: '#f6d77a',
  },
  // ================================================================ SAISON 5 — « Le Studio » (chapitres 61 à 70, Phase 34)
  {
    id: 'ch61-direct-studio', number: 61, titleFr: 'En direct du Studio', titleEn: 'Live from the Studio', speaker: 'meneur',
    sceneFr: "Léo, meneur du Studio. Bienvenue sur le plateau ! Projecteurs, caméras, gradins : la 17e salle du Royale est en direct. Entrez au Studio pour commencer la saison 5.", sceneEn: "Léo, Studio host. Welcome to the set! Spotlights, cameras, bleachers: the Royale's 17th room is live. Enter the Studio to start season 5.",
    objective: { metric: 'studioVisits', target: 1, unit: 'count', fr: 'Entrer au Studio', en: 'Enter the Studio' }, reward: { rc: 2000 }, accent: '#ff4d8d',
  },
  {
    id: 'ch62-grand-quiz', number: 62, titleFr: 'Le Grand Quiz du Royal', titleEn: 'The Royal Grand Quiz', speaker: 'meneur',
    sceneFr: "Léo. Dix questions de casino, trois jokers et une cagnotte qui grimpe à chaque bonne réponse. Asseyez-vous au pupitre et jouez votre première manche.", sceneEn: "Léo. Ten casino questions, three jokers and a pot that grows with every correct answer. Take the podium and play your first round.",
    objective: { metric: 'quizPlays', target: 1, unit: 'count', fr: 'Jouer une manche du Grand Quiz', en: 'Play one Grand Quiz round' }, reward: { rc: 2200 }, accent: '#ff4d8d',
  },
  {
    id: 'ch63-bonnes-reponses', number: 63, titleFr: 'Les bonnes réponses', titleEn: 'The right answers', speaker: 'hotesse',
    sceneFr: "Nora, hôtesse du Studio. Le public adore quand vous enchaînez les bonnes réponses. Cumulez 10 bonnes réponses au Grand Quiz, tous jokers bienvenus.", sceneEn: "Nora, Studio host. The audience loves it when you chain correct answers. Rack up 10 correct answers at the Grand Quiz, jokers welcome.",
    objective: { metric: 'quizCorrectTotal', target: 10, unit: 'count', fr: 'Donner 10 bonnes réponses au Grand Quiz', en: 'Give 10 correct answers at the Grand Quiz' }, reward: { rc: 2400 }, accent: '#ffd166',
  },
  {
    id: 'ch64-sans-faute', number: 64, titleFr: 'Le sans-faute', titleEn: 'The perfect run', speaker: 'patron',
    sceneFr: "Mme Royale. Un sans-faute au Grand Quiz, c'est la cagnotte entière qui tombe. Trois bonnes réponses dans une même manche, et le plateau se souviendra de vous.", sceneEn: "Mrs Royale. A perfect Grand Quiz run brings down the whole pot. Three correct answers in one round, and the set will remember you.",
    objective: { metric: 'quizBestCorrect', target: 3, unit: 'count', fr: 'Réussir 3 bonnes réponses dans une même manche', en: 'Get 3 correct answers in a single round' }, reward: { rc: 2600 }, accent: '#ff4d8d',
  },
  {
    id: 'ch65-blackjack-switch', number: 65, titleFr: 'Blackjack Switch', titleEn: 'Blackjack Switch', speaker: 'croupier',
    sceneFr: "Marcel, croupier. Dans la salle des tables, une nouvelle table vous attend : deux mains, un échange de seconde carte et la règle du 22. Jouez trois manches de Blackjack Switch.", sceneEn: "Marcel, dealer. In the table room, a new table awaits: two hands, a second-card swap and the 22 rule. Play three Blackjack Switch rounds.",
    objective: { metric: 'switchPlays', target: 3, unit: 'count', fr: 'Jouer 3 manches de Blackjack Switch', en: 'Play 3 Blackjack Switch rounds' }, reward: { rc: 2600 }, accent: '#2fbf71',
  },
  {
    id: 'ch66-switch-gagnant', number: 66, titleFr: 'Le bon échange', titleEn: 'The right swap', speaker: 'croupier',
    sceneFr: "Marcel. Échanger la seconde carte au bon moment change tout. Remportez deux manches de Blackjack Switch et laissez le 22 du croupier travailler pour vous.", sceneEn: "Marcel. Swapping the second card at the right time changes everything. Win two Blackjack Switch rounds and let the dealer's 22 work for you.",
    objective: { metric: 'switchWins', target: 2, unit: 'count', fr: 'Gagner 2 manches de Blackjack Switch', en: 'Win 2 Blackjack Switch rounds' }, reward: { rc: 2800 }, accent: '#2fbf71',
  },
  {
    id: 'ch67-jackpot-personnel', number: 67, titleFr: 'Votre jackpot personnel', titleEn: 'Your personal jackpot', speaker: 'directeur',
    sceneFr: "M. Diamant, directeur des opérations. Chaque mise aux machines alimente désormais votre propre jackpot, affiché dans le hall et au Studio. Il tombe au hasard : tentez votre chance jusqu'à le décrocher.", sceneEn: "Mr Diamond, operations director. Every slot bet now feeds your own jackpot, shown in the hall and the Studio. It drops at random: try until you claim it.",
    objective: { metric: 'personalJackpotWins', target: 1, unit: 'count', fr: 'Décrocher le jackpot personnel', en: 'Win the personal jackpot' }, reward: { rc: 3000 }, accent: '#f6d77a',
  },
  {
    id: 'ch68-studio-habitué', number: 68, titleFr: 'Habitué du plateau', titleEn: 'Set regular', speaker: 'hotesse',
    sceneFr: "Nora. Le Studio est votre terrain de jeu : trois passages sur le plateau, et les caméras vous reconnaîtront.", sceneEn: "Nora. The Studio is your playground: three visits to the set, and the cameras will know you.",
    objective: { metric: 'studioVisits', target: 3, unit: 'count', fr: 'Visiter Le Studio 3 fois', en: 'Visit The Studio 3 times' }, reward: { rc: 2800 }, accent: '#ff4d8d',
  },
  {
    id: 'ch69-decorateur-plateau', number: 69, titleFr: 'Décorateur de plateau', titleEn: 'Set decorator', speaker: 'patron',
    sceneFr: "Mme Royale. La boutique compte vingt nouvelles décorations inspirées du Studio et du plateau. Décorez une salle de plus pour habiller le casino comme un décor de télévision.", sceneEn: "Mrs Royale. The shop has twenty new decorations inspired by the Studio and the set. Decorate one more room to dress the casino like a TV set.",
    objective: { metric: 'decorationsApplied', target: 3, unit: 'count', fr: 'Appliquer des décorations dans 3 salles', en: 'Apply decorations in 3 rooms' }, reward: { rc: 3000 }, accent: '#d4a53a',
  },
  {
    id: 'ch70-roi-du-studio', number: 70, titleFr: 'Roi du Studio', titleEn: 'King of the Studio', speaker: 'legende',
    sceneFr: "Sonia, légende du Royale. Le Grand Quiz, le Blackjack Switch, le jackpot personnel et le plateau sous les projecteurs : la saison 5 est à vous. Le Royale n'a jamais été aussi lumineux.", sceneEn: "Sonia, Royale legend. The Grand Quiz, Blackjack Switch, the personal jackpot and the set under the spotlights: season 5 is yours. The Royale has never shone brighter.",
    objective: { metric: 'quizWins', target: 3, unit: 'count', fr: 'Terminer 3 manches du Grand Quiz avec 5 bonnes réponses ou plus', en: 'Finish 3 Grand Quiz rounds with 5 or more correct answers' }, reward: { rc: 3500 }, accent: '#f6d77a',
  },

  // ================================================================ SAISON 6 — « Les Enchères » (chapitres 71 à 80, Phase 35)
  {
    id: 'ch71-portes-encheres', number: 71, titleFr: 'Les portes des Enchères', titleEn: 'Gates of the Auction', speaker: 'commissaire',
    sceneFr: "Maître Bellac, commissaire-priseur. Bienvenue dans la 18e salle du Royale : ici, chaque lot est unique et le marteau ne pardonne pas l'hésitation. Entrez aux Enchères pour ouvrir la saison 6.",
    sceneEn: "Maître Bellac, auctioneer. Welcome to the Royale's 18th room: here every lot is unique and the gavel shows no mercy to hesitation. Enter Les Enchères to open season 6.",
    objective: { metric: 'auctionVisits', target: 1, unit: 'count', fr: 'Entrer aux Enchères', en: 'Enter Les Enchères' }, reward: { rc: 3200 }, accent: '#e0a13c',
  },
  {
    id: 'ch72-premier-marteau', number: 72, titleFr: 'Le premier coup de marteau', titleEn: 'The first gavel strike', speaker: 'commissaire',
    sceneFr: "Maître Bellac. Trois enchérisseurs IA ont chacun leur budget et leur tempérament : la Comtesse est prudente, Marco est agressif, Dorian est un bluffeur. Suivez une vente jusqu'au coup de marteau.",
    sceneEn: "Maître Bellac. Three AI bidders each have their own budget and temperament: the Countess is cautious, Marco is aggressive, Dorian is a bluffer. Follow one sale through to the gavel.",
    objective: { metric: 'auctionPlays', target: 1, unit: 'count', fr: 'Suivre une vente aux enchères jusqu’au bout', en: 'Follow one auction through to the end' }, reward: { rc: 3300 }, accent: '#e0a13c',
  },
  {
    id: 'ch73-enchérisseur', number: 73, titleFr: 'Enchérisseur', titleEn: 'Bidder', speaker: 'hotesse',
    sceneFr: "Nora, hôtesse des Enchères. Lever la palette au bon moment, c'est tout un art. Placez cinq enchères pendant vos ventes : chaque enchère monte le prix et fait monter la tension.",
    sceneEn: "Nora, auction host. Raising the paddle at the right moment is an art. Place five bids during your sales: each bid raises the price and the tension.",
    objective: { metric: 'auctionBids', target: 5, unit: 'count', fr: 'Placer 5 enchères aux Enchères', en: 'Place 5 bids at the auction' }, reward: { rc: 3400 }, accent: '#ffb25e',
  },
  {
    id: 'ch74-lot-adjuge', number: 74, titleFr: 'Lot adjugé !', titleEn: 'Sold!', speaker: 'commissaire',
    sceneFr: "Maître Bellac. « Une fois, deux fois, trois fois, adjugé ! » Remportez votre premier lot et rapportez-le au Royale : les lots uniques ne repassent jamais sur l'estrade.",
    sceneEn: "Maître Bellac. “Going once, going twice, sold!” Win your first lot and bring it back to the Royale: unique lots never return to the stage.",
    objective: { metric: 'auctionLotsWon', target: 1, unit: 'count', fr: 'Remporter 1 lot aux enchères', en: 'Win 1 auction lot' }, reward: { rc: 3600 }, accent: '#e0a13c',
  },
  {
    id: 'ch75-collection', number: 75, titleFr: 'La collection s’agrandit', titleEn: 'The collection grows', speaker: 'patron',
    sceneFr: "Mme Royale. Machines à thème, tableaux de la salle, décorations rares : une collection digne du Royale se construit lot après lot. Remportez trois lots au total.",
    sceneEn: "Mrs Royale. Themed machines, room paintings, rare decorations: a collection worthy of the Royale is built lot by lot. Win three lots in total.",
    objective: { metric: 'auctionLotsWon', target: 3, unit: 'count', fr: 'Remporter 3 lots aux enchères', en: 'Win 3 auction lots' }, reward: { rc: 3800 }, accent: '#d4a53a',
  },
  {
    id: 'ch76-piece-unique', number: 76, titleFr: 'Pièce unique', titleEn: 'One of a kind', speaker: 'commissaire',
    sceneFr: "Maître Bellac. Six lots exclusifs ne s'achètent pas en boutique : ils ne se gagnent qu'ici. Décrochez une décoration exclusive et faites-vous l'âme de la salle des Enchères.",
    sceneEn: "Maître Bellac. Six exclusive lots cannot be bought in the shop: they are only won here. Claim an exclusive decoration and become the soul of the auction room.",
    objective: { metric: 'auctionExclusiveWon', target: 1, unit: 'count', fr: 'Remporter 1 lot exclusif (décoration)', en: 'Win 1 exclusive lot (decoration)' }, reward: { rc: 4000 }, accent: '#ffd166',
  },
  {
    id: 'ch77-baccarat-royal', number: 77, titleFr: 'Baccarat Royal', titleEn: 'Royal Baccarat', speaker: 'croupier',
    sceneFr: "Marcel, croupier. Dans la salle des tables, une nouvelle table vous attend : le Baccarat Royal et son pari Paire Royale à 11:1. Jouez trois mains pour vous échauffer.",
    sceneEn: "Marcel, dealer. In the table room, a new table awaits: Royal Baccarat and its Royal Pair side bet at 11:1. Play three hands to warm up.",
    objective: { metric: 'royalPlays', target: 3, unit: 'count', fr: 'Jouer 3 mains de Baccarat Royal', en: 'Play 3 Royal Baccarat hands' }, reward: { rc: 4000 }, accent: '#2fbf71',
  },
  {
    id: 'ch78-paire-royale', number: 78, titleFr: 'La Paire Royale', titleEn: 'The Royal Pair', speaker: 'croupier',
    sceneFr: "Marcel. Deux cartes du Joueur du même rang, et hop : la Paire Royale paie 11:1. Remportez deux mains au Baccarat Royal pour montrer votre maîtrise du sabot.",
    sceneEn: "Marcel. Two Player cards of the same rank, and there: the Royal Pair pays 11:1. Win two Royal Baccarat hands to show your command of the shoe.",
    objective: { metric: 'royalWins', target: 2, unit: 'count', fr: 'Gagner 2 mains de Baccarat Royal', en: 'Win 2 Royal Baccarat hands' }, reward: { rc: 4200 }, accent: '#2fbf71',
  },
  {
    id: 'ch79-premieres-cascades', number: 79, titleFr: 'Premières cascades', titleEn: 'First cascades', speaker: 'meneur',
    sceneFr: "Léo, meneur de jeu. Dans la salle des machines, la nouvelle machine « Cascades » fait tomber les symboles gagnants et remonte le multiplicateur à chaque chute. Jouez dix tours.",
    sceneEn: "Léo, host. In the slots room, the new “Cascades” machine drops winning symbols and raises the multiplier with every tumble. Play ten spins.",
    objective: { metric: 'cascadeSpins', target: 10, unit: 'count', fr: 'Jouer 10 tours à la machine Cascades', en: 'Play 10 Cascade slot spins' }, reward: { rc: 4300 }, accent: '#5ad8ff',
  },
  {
    id: 'ch80-roi-des-encheres', number: 80, titleFr: 'Roi des Enchères', titleEn: 'King of the Auction', speaker: 'legende',
    sceneFr: "Sonia, légende du Royale. Le marteau, le Baccarat Royal, les cascades et une collection de pièces uniques : la saison 6 vous consacre. Déclenchez les tours gratuits de Cascades pour finir en beauté.",
    sceneEn: "Sonia, Royale legend. The gavel, Royal Baccarat, the cascades and a collection of one-of-a-kind pieces: season 6 crowns you. Trigger Cascades free spins to finish in style.",
    objective: { metric: 'cascadeBonusTriggers', target: 1, unit: 'count', fr: 'Déclencher les tours gratuits de Cascades', en: 'Trigger Cascades free spins' }, reward: { rc: 5000 }, accent: '#f6d77a',
  },

  // ================================================================ SAISON 7 — « La Saison de la solidité » (chapitres 81 à 90, Phase 42)
  {
    id: 'ch81-table-trente-quarante', number: 81, titleFr: 'La table du Trente & Quarante', titleEn: 'The Trente & Quarante table', speaker: 'hotesse',
    sceneFr: "Nora, hôtesse du hall. La Salle des Tournois accueille une table bien française : le Trente & Quarante. Deux rangées, Noire et Rouge, et la première à 31 qui reste la plus basse l'emporte. Asseyez-vous et jouez votre première main.",
    sceneEn: "Nora, hall host. The Tournaments Room now hosts a very French table: Trente & Quarante. Two rows, Black and Red, and the first to reach 31 that stays lowest wins. Take a seat and play your first hand.",
    objective: { metric: 'trentePlays', target: 1, unit: 'count', fr: 'Jouer 1 main de Trente & Quarante', en: 'Play 1 Trente & Quarante hand' }, reward: { rc: 450 }, accent: '#f6d77a',
  },
  {
    id: 'ch82-premier-noir-rouge', number: 82, titleFr: 'Le bon côté de la rangée', titleEn: 'The right side of the row', speaker: 'croupier',
    sceneFr: "Marcel, croupier. Au Trente & Quarante, on ne parie pas sur une carte mais sur une rangée entière. Choisissez Noire ou Rouge, l'Égalité en bonus, et remportez votre première main.",
    sceneEn: "Marcel, dealer. At Trente & Quarante you do not bet on a card but on a whole row. Pick Black or Red, with the Tie as a bonus, and win your first hand.",
    objective: { metric: 'trenteWins', target: 1, unit: 'count', fr: 'Gagner 1 main de Trente & Quarante', en: 'Win 1 Trente & Quarante hand' }, reward: { rc: 500 }, accent: '#2fbf71',
  },
  {
    id: 'ch83-cent-rc-trente', number: 83, titleFr: 'Un gain net au Trente', titleEn: 'A net win at Trente', speaker: 'directeur',
    sceneFr: "M. Diamant, directeur des opérations. Une table solide se juge à ses gains nets. Cumulez 200 RC de gains nets au Trente & Quarante, sans brûler votre bankroll.",
    sceneEn: "Mr Diamond, operations director. A solid table is judged by its net wins. Build up 200 RC of net winnings at Trente & Quarante without burning your bankroll.",
    objective: { metric: 'trenteNetWon', target: 200, unit: 'rc', fr: 'Cumuler 200 RC de gains nets au Trente & Quarante', en: 'Build up 200 RC of net wins at Trente & Quarante' }, reward: { rc: 550 }, accent: '#ffd166',
  },
  {
    id: 'ch84-reprendre-la-main', number: 84, titleFr: 'Reprendre la main', titleEn: 'Take the hand back', speaker: 'legende',
    sceneFr: "Sonia, légende du Royale. Un rechargement de page ne doit jamais coûter une mise. Grâce à la reprise de partie, retrouvez votre main exactement là où vous l'aviez laissée. Reprenez une partie en cours après un rechargement.",
    sceneEn: "Sonia, Royale legend. A page reload must never cost a bet. With game resume you find your hand exactly where you left it. Resume one game in progress after a reload.",
    objective: { metric: 'resumedSessions', target: 1, unit: 'count', fr: 'Reprendre 1 partie en cours après rechargement', en: 'Resume 1 game in progress after a reload' }, reward: { rc: 600 }, accent: '#a45cff',
  },
  {
    id: 'ch85-trois-reprises', number: 85, titleFr: 'Solide comme le roc', titleEn: 'Solid as a rock', speaker: 'croupier',
    sceneFr: "Marcel. Un joueur solide ne craint ni la coupure ni le refresh. Enchaînez trois reprises de partie : la maison garde la mémoire de chaque jeton mis en jeu.",
    sceneEn: "Marcel. A solid player fears neither a crash nor a refresh. Chain three game resumes: the house remembers every chip put in play.",
    objective: { metric: 'resumedSessions', target: 3, unit: 'count', fr: 'Reprendre 3 parties en cours après rechargement', en: 'Resume 3 games in progress after a reload' }, reward: { rc: 650 }, accent: '#a45cff',
  },
  {
    id: 'ch86-tournoi-en-direct', number: 86, titleFr: 'Le tournoi ne s’arrête pas', titleEn: 'The tournament never stops', speaker: 'meneur',
    sceneFr: "Léo, meneur de jeu. Le Tournoi Royal en direct lance ses tables à heures fixes. Inscrivez-vous et jouez un tournoi complet, même si vous devez recharger la page en pleine manche.",
    sceneEn: "Léo, host. The Royal Live Tournament starts its tables on schedule. Enter and play one full tournament, even if you must reload the page mid-hand.",
    objective: { metric: 'liveTournamentsPlayed', target: 1, unit: 'count', fr: 'Jouer 1 tournoi Royal en direct', en: 'Play 1 Royal live tournament' }, reward: { rc: 650 }, accent: '#c08cff',
  },
  {
    id: 'ch87-table-finale', number: 87, titleFr: 'La table finale', titleEn: 'The final table', speaker: 'legende',
    sceneFr: "Sonia. Douze joueurs, une seule table finale et trois places payées. Atteignez le top 3 du Tournoi Royal en direct pour prouver que votre jeu tient sous la pression.",
    sceneEn: "Sonia. Twelve players, one final table and three paid places. Reach the top 3 of the Royal Live Tournament to prove your game holds under pressure.",
    objective: { metric: 'liveTournamentsTop3', target: 1, unit: 'count', fr: 'Terminer dans le top 3 d’un tournoi Royal en direct', en: 'Finish in the top 3 of a Royal live tournament' }, reward: { rc: 750 }, accent: '#f6d77a',
  },
  {
    id: 'ch88-bonus-saisonnier', number: 88, titleFr: 'Un bonus de saison', titleEn: 'A seasonal bonus', speaker: 'hotesse',
    sceneFr: "Nora. Les événements saisonniers du Royale distribuent des bonus en RC et des titres exclusifs. Ouvrez l'écran Événements et réclamez un bonus quotidien pendant un événement actif.",
    sceneEn: "Nora. The Royale's seasonal events hand out RC bonuses and exclusive titles. Open the Events screen and claim one daily bonus during an active event.",
    objective: { metric: 'eventBonusesClaimed', target: 1, unit: 'count', fr: 'Réclamer 1 bonus pendant un événement saisonnier', en: 'Claim 1 bonus during a seasonal event' }, reward: { rc: 700 }, accent: '#ff7ab8',
  },
  {
    id: 'ch89-cascades-gratuites', number: 89, titleFr: 'Cascades sans compter', titleEn: 'Cascades without counting', speaker: 'meneur',
    sceneFr: "Léo. La machine Cascades continue de tourner même après une coupure : tours gratuits compris. Rejouez des tours gratuits Cascades pour garder le rythme.",
    sceneEn: "Léo. The Cascades slot keeps turning even after a cut: free spins included. Play Cascades free spins again to keep the rhythm.",
    objective: { metric: 'cascadeFreeSpins', target: 3, unit: 'count', fr: 'Jouer 3 tours gratuits à Cascades', en: 'Play 3 Cascades free spins' }, reward: { rc: 800 }, accent: '#5ad8ff',
  },
  {
    id: 'ch90-legende-solidite', number: 90, titleFr: 'Légende de la solidité', titleEn: 'Legend of solidity', speaker: 'patron',
    sceneFr: "Mme Royale. Le Trente & Quarante, la reprise de partie, le tournoi en direct, les événements et les cascades : vous maîtrisez désormais tout le Royale, sans jamais perdre le fil. Jouez encore dix parties pour sceller cette saison 7.",
    sceneEn: "Mrs Royale. Trente & Quarante, game resume, the live tournament, events and cascades: you now master the whole Royale without ever losing track. Play ten more games to seal season 7.",
    objective: { metric: 'gamesPlayed', target: 10, unit: 'count', fr: 'Jouer 10 parties (toutes tables et machines)', en: 'Play 10 games (all tables and slots)' }, reward: { rc: 900 }, accent: '#f6d77a',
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
  const cur = key === 'distinctGames'
    ? metrics.gameKeys.length
    : key === 'distinctRooms'
      ? metrics.visitedRooms.length
      : metrics[key];
  const base = baseline
    ? key === 'distinctGames'
      ? baseline.gameKeys.length
      : key === 'distinctRooms'
        ? baseline.visitedRooms.length
        : baseline[key]
    : 0;
  const value = key === 'level' || absoluteLevel ? Math.max(0, cur) : Math.max(0, cur - base);
  return { value, target, ratio: Math.min(1, value / target), done: value >= target };
}

/** Salles accessibles : niveau 5 OU au moins 2 chapitres de carrière terminés. */
export const PRESTIGE_LEVEL_REQUIRED = 5;
export const PRESTIGE_CHAPTERS_REQUIRED = 2;

export function isPrestigeUnlocked(level: number, chaptersCompleted: number): boolean {
  return level >= PRESTIGE_LEVEL_REQUIRED || chaptersCompleted >= PRESTIGE_CHAPTERS_REQUIRED;
}

/** Phase 34 — Le Studio ouvre quand les 60 chapitres des saisons 1 à 4 sont terminés. */
export const STUDIO_CHAPTERS_REQUIRED = 60;
export function isStudioUnlocked(chaptersCompleted: number): boolean {
  return chaptersCompleted >= STUDIO_CHAPTERS_REQUIRED;
}

/** Phase 35 — Les Enchères ouvrent après les 70 chapitres des saisons 1 à 5. */
export const ENCHERES_CHAPTERS_REQUIRED = 70;
export function isEncheresUnlocked(chaptersCompleted: number): boolean {
  return chaptersCompleted >= ENCHERES_CHAPTERS_REQUIRED;
}

/** Niveau « casino » : maximum du niveau de fidélité (mises) et du niveau du profil. */
export function playerCareerLevel(levelFromWagered: number, levelFromProfile: number): number {
  return Math.max(1, Math.floor(levelFromWagered), Math.floor(levelFromProfile));
}
