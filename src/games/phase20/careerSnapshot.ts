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
}

const initial: CareerSnapshot = {
  chapters: 0,
  replays: 0,
  prestigeVisits: 0,
  prestigeRounds: 0,
  prestigeWagered: 0,
  astralPlays: 0,
  jackpotsWon: 0,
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
