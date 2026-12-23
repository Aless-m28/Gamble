/**
 * Instantané carrière lu par le moteur de succès (sans import circulaire :
 * careerStore met à jour cet instantané, progression/engine le lit).
 */
export interface CareerSnapshot {
  chapters: number;
  replays: number;
  prestigeVisits: number;
  prestigeRounds: number;
  prestigeWagered: number;
  astralPlays: number;
  jackpotsWon: number;
  // Phase 21 — baccara et craps.
  baccaratWins: number;
  baccaratBankerWins: number;
  baccaratNaturals: number;
  crapsWins: number;
  crapsNetWon: number;
  // Phase 24 — Roue de la Fortune, machines et fréquentation.
  slotsSpins: number;
  slotsNetWon: number;
  wheelSpins: number;
  wheelWins: number;
  wheelNetWon: number;
  wheelBestMultiplier: number;
  casinoVisits: number;
  distinctRooms: number;
  // Phase 25 — Cabaret, Keno, Sic Bo.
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
  // Phase 48 — Le Stud : quinte flush royale au Let It Ride, paire de 10 ou moins gagnante au Three Card Poker.
  studRoyalFlushes: number;
  studLowPairWins: number;
  // Étape 3 — Le Turf : paris gagnants et couplés gagnants (désordre).
  turfWins: number;
  turfForecastWins: number;
  // Étape 3 — Le Cercle : mains jouées, royale et relances gagnantes au Caribbean Stud, série au Casino War.
  cercleHandsPlayed: number;
  cercleCaribbeanRoyals: number;
  cercleCaribbeanQualifiedWins: number;
  cercleWarBestStreak: number;
  // Étape 3 — Les Soirées du Cercle : boisson au Happy Hour, jackpot à l'Heure du Jackpot, Défi éclair, oiseau de nuit.
  soireesHappyDrinks: number;
  soireesJackpotHourWins: number;
  soireesFlashDone: number;
  soireesNightOwlPlays: number;
}

const initial: CareerSnapshot = {
  chapters: 0,
  replays: 0,
  prestigeVisits: 0,
  prestigeRounds: 0,
  prestigeWagered: 0,
  astralPlays: 0,
  jackpotsWon: 0,
  baccaratWins: 0,
  baccaratBankerWins: 0,
  baccaratNaturals: 0,
  crapsWins: 0,
  crapsNetWon: 0,
  slotsSpins: 0,
  slotsNetWon: 0,
  wheelSpins: 0,
  wheelWins: 0,
  wheelNetWon: 0,
  wheelBestMultiplier: 0,
  casinoVisits: 0,
  distinctRooms: 0,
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
  studRoyalFlushes: 0,
  studLowPairWins: 0,
  turfWins: 0,
  turfForecastWins: 0,
  cercleHandsPlayed: 0,
  cercleCaribbeanRoyals: 0,
  cercleCaribbeanQualifiedWins: 0,
  cercleWarBestStreak: 0,
  soireesHappyDrinks: 0,
  soireesJackpotHourWins: 0,
  soireesFlashDone: 0,
  soireesNightOwlPlays: 0,
};

let snapshot: CareerSnapshot = { ...initial };

export function setCareerSnapshot(next: Partial<CareerSnapshot>): void {
  snapshot = { ...snapshot, ...next };
}

export function getCareerSnapshot(): CareerSnapshot {
  return snapshot;
}

export function resetCareerSnapshot(): void {
  snapshot = { ...initial };
}
