/**
 * Instantané de la Ligue lu par le moteur de succès et la carrière
 * (sans import circulaire : leagueStore met à jour cet instantané).
 */
export interface LeagueSnapshot {
  weekSessions: number;
  weekNet: number;
  weekBestNet: number;
  totalSessions: number;
  totalNet: number;
  tiersClaimed: number;
  bestWeekNet: number;
}

const initial: LeagueSnapshot = {
  weekSessions: 0,
  weekNet: 0,
  weekBestNet: 0,
  totalSessions: 0,
  totalNet: 0,
  tiersClaimed: 0,
  bestWeekNet: 0,
};

let snapshot: LeagueSnapshot = { ...initial };

export function setLeagueSnapshot(next: Partial<LeagueSnapshot>): void {
  snapshot = { ...snapshot, ...next };
}

export function getLeagueSnapshot(): LeagueSnapshot {
  return snapshot;
}

export function resetLeagueSnapshot(): void {
  snapshot = { ...initial };
}
