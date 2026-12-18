import { describe, expect, it } from 'vitest';
import {
  addChallengeProgress,
  CHALLENGE_DEFS,
  dailyChallenge,
  DAILY_CHALLENGE_COUNT,
  dayNumber,
  formatCountdown,
  nextMidnight,
} from '../challenges';

describe('défis quotidiens', () => {
  it('un seul défi par jour, identique toute la journée et renouvelé le lendemain', () => {
    const morning = new Date(2026, 11, 18, 8, 15, 0).getTime();
    const evening = new Date(2026, 11, 18, 23, 59, 59).getTime();
    const nextDay = new Date(2026, 11, 19, 0, 0, 1).getTime();
    expect(dailyChallenge(morning).id).toBe(dailyChallenge(evening).id);
    expect(dayNumber(nextDay) - dayNumber(evening)).toBe(1);
    expect(DAILY_CHALLENGE_COUNT).toBe(CHALLENGE_DEFS.length);
    // Le défi parcourt les 12 défis sur 12 jours consécutifs.
    const ids = new Set<string>();
    for (let d = 0; d < DAILY_CHALLENGE_COUNT; d++) {
      ids.add(dailyChallenge(new Date(2026, 11, 18 + d, 12).getTime()).id);
    }
    expect(ids.size).toBe(DAILY_CHALLENGE_COUNT);
  });

  it('définitions valides : identifiants uniques, cibles et récompenses positives', () => {
    const ids = new Set(CHALLENGE_DEFS.map((d) => d.id));
    expect(ids.size).toBe(CHALLENGE_DEFS.length);
    for (const def of CHALLENGE_DEFS) {
      expect(def.target).toBeGreaterThan(0);
      expect(def.reward).toBeGreaterThan(0);
      expect(def.title.length).toBeGreaterThan(0);
      expect(def.description.length).toBeGreaterThan(0);
    }
  });

  it('progression : seule la métrique du défi compte, bornée à la cible, jamais négative', () => {
    const def = dailyChallenge(new Date(2026, 11, 18, 12).getTime());
    const other = def.metric === 'slots-win' ? 'poker-hands' : 'slots-win';
    expect(addChallengeProgress(def, 0, other, 5)).toBe(0);
    expect(addChallengeProgress(def, 0, def.metric, 1)).toBe(1);
    expect(addChallengeProgress(def, def.target - 1, def.metric, 100)).toBe(def.target);
    expect(addChallengeProgress(def, 0, def.metric, -3)).toBe(0);
  });

  it('minuit suivant et compte à rebours', () => {
    const at = new Date(2026, 11, 18, 23, 59, 30).getTime();
    const mid = nextMidnight(at);
    expect(mid).toBe(new Date(2026, 11, 19, 0, 0, 0, 0).getTime());
    expect(mid).toBeGreaterThan(at);
    expect(formatCountdown(30_000)).toBe('00 h 00 min 30 s');
    expect(formatCountdown(3_661_000)).toBe('01 h 01 min 01 s');
    expect(formatCountdown(-5)).toBe('00 h 00 min 00 s');
  });
});
