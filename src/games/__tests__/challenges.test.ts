import { describe, expect, it } from 'vitest';
import {
  applyChallengeEvent,
  CHALLENGE_POOL,
  dailyChallenge,
  dateKey,
  dayNumber,
  defaultChallengeState,
  isChallengeComplete,
  loadChallengeState,
  msUntilMidnight,
  sanitizeChallengeState,
  saveChallengeState,
} from '../challenges';
import type { StorageLike } from '../../economy/walletPersistence';

const DAY = 24 * 3600_000;
const base = new Date(2026, 11, 18, 10, 0, 0).getTime();

describe('Défis quotidiens — moteur', () => {
  it('clé de jour locale et numéro de jour', () => {
    expect(dateKey(base)).toBe('2026-12-18');
    expect(dateKey(new Date(2026, 0, 2, 23, 59).getTime())).toBe('2026-01-02');
    expect(dayNumber(base + DAY) - dayNumber(base)).toBe(1);
  });

  it('un défi déterministe par jour, qui change d’un jour à l’autre', () => {
    const a = dailyChallenge(base);
    expect(dailyChallenge(base + 3600_000).id).toBe(a.id);
    expect(dailyChallenge(base + DAY).id).not.toBe(a.id);
    const seen = new Set<string>();
    for (let i = 0; i < CHALLENGE_POOL.length; i++) seen.add(dailyChallenge(base + i * DAY).id);
    expect(seen.size).toBe(CHALLENGE_POOL.length);
    expect(a.reward).toBeGreaterThan(0);
    expect(a.target).toBeGreaterThan(0);
  });

  it('progression « count » : +1 par événement, plafonnée à l’objectif', () => {
    let day = base;
    let def = dailyChallenge(day);
    for (let i = 0; i < CHALLENGE_POOL.length && (def.mode !== 'count' || def.target < 2); i++) {
      day += DAY;
      def = dailyChallenge(day);
    }
    expect(def.mode).toBe('count');
    expect(def.target).toBeGreaterThan(1);
    let state = defaultChallengeState(day);
    state = applyChallengeEvent(state, day, def.key, 1);
    expect(state.progress).toBe(1);
    expect(isChallengeComplete(state, day)).toBe(false);
    for (let i = 0; i < def.target + 5; i++) state = applyChallengeEvent(state, day, def.key, 1);
    expect(state.progress).toBe(def.target);
    expect(isChallengeComplete(state, day)).toBe(true);
  });

  it('progression « sum » et « best »', () => {
    let sumDay = base;
    let sumDef = dailyChallenge(sumDay);
    let bestDay = base;
    let bestDef = dailyChallenge(bestDay);
    for (let i = 0; i < CHALLENGE_POOL.length; i++) {
      const d = dailyChallenge(base + i * DAY);
      if (d.mode === 'sum') {
        sumDay = base + i * DAY;
        sumDef = d;
      }
      if (d.mode === 'best') {
        bestDay = base + i * DAY;
        bestDef = d;
      }
    }
    expect(sumDef.mode).toBe('sum');
    expect(bestDef.mode).toBe('best');

    let s = defaultChallengeState(sumDay);
    s = applyChallengeEvent(s, sumDay, sumDef.key, 120);
    expect(s.progress).toBe(120);
    s = applyChallengeEvent(s, sumDay, sumDef.key, 500);
    expect(s.progress).toBe(sumDef.target);

    let b = defaultChallengeState(bestDay);
    b = applyChallengeEvent(b, bestDay, bestDef.key, 2);
    expect(b.progress).toBe(2);
    b = applyChallengeEvent(b, bestDay, bestDef.key, 1);
    expect(b.progress).toBe(2);
    b = applyChallengeEvent(b, bestDay, bestDef.key, 3);
    expect(b.progress).toBe(3);
    expect(isChallengeComplete(b, bestDay)).toBe(true);
  });

  it('ignore les autres événements et remet à zéro au changement de jour', () => {
    const def = dailyChallenge(base);
    let s = defaultChallengeState(base);
    s = applyChallengeEvent(s, base, 'autre-evenement', 100);
    expect(s.progress).toBe(0);
    s = applyChallengeEvent(s, base, def.key, 1);
    expect(s.progress).toBeGreaterThan(0);
    const nextDay = base + DAY;
    const after = applyChallengeEvent(s, nextDay, dailyChallenge(nextDay).key, 1);
    expect(after.day).toBe(dateKey(nextDay));
    expect(after.progress).toBe(1);
    expect(after.claimed).toBe(false);
    expect(sanitizeChallengeState(s, nextDay).progress).toBe(0);
  });

  it('valeur négative ou nulle : aucune progression', () => {
    const def = dailyChallenge(base);
    let s = defaultChallengeState(base);
    s = applyChallengeEvent(s, base, def.key, 0);
    s = applyChallengeEvent(s, base, def.key, -5);
    expect(s.progress).toBe(0);
  });

  it('nettoyage : réclamation refusée si le défi n’est pas terminé', () => {
    const def = dailyChallenge(base);
    expect(sanitizeChallengeState({ day: dateKey(base), progress: def.target, claimed: true }, base).claimed).toBe(true);
    expect(sanitizeChallengeState({ day: dateKey(base), progress: 0, claimed: true }, base).claimed).toBe(false);
    expect(sanitizeChallengeState({ day: '2000-01-01', progress: 5, claimed: true }, base).progress).toBe(0);
    expect(sanitizeChallengeState('oops', base)).toEqual(defaultChallengeState(base));
    expect(defaultChallengeState(base).day).toBe(dateKey(base));
  });

  it('minuit : temps restant jusqu’au renouvellement', () => {
    const t = new Date(2026, 11, 18, 23, 59, 30, 0).getTime();
    expect(msUntilMidnight(t)).toBe(30_000);
    expect(msUntilMidnight(new Date(2026, 11, 18, 0, 0, 0, 0).getTime())).toBe(DAY);
  });

  it('sauvegarde et rechargement localStorage', () => {
    const data: Record<string, string> = {};
    const storage: StorageLike = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
    const def = dailyChallenge(base);
    const state = { day: dateKey(base), progress: Math.min(def.target, 1), claimed: false };
    saveChallengeState(storage, state);
    expect(loadChallengeState(storage, base)).toEqual(state);
    expect(loadChallengeState(null, base)).toEqual(defaultChallengeState(base));
    data['royale-casino:v2:challenges'] = '{invalide';
    expect(loadChallengeState(storage, base)).toEqual(defaultChallengeState(base));
  });
});
