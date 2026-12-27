import { beforeEach, describe, expect, it } from 'vitest';
import { dateKey, dailyChallenge, defaultChallengeState } from '../challenges';
import { useChallengesStore } from '../challengeStore';

const now = () => Date.now();
const today = () => dateKey(now());

beforeEach(() => {
  useChallengesStore.setState({ state: defaultChallengeState(now()), variant: 0, now: now() });
});

describe('Lot 51 — relance du défi du jour limitée à la journée', () => {
  it('la relance change le défi du jour puis revient au défi normal au changement de jour', () => {
    expect(useChallengesStore.getState().reroll()).toBe(true);
    expect(useChallengesStore.getState().variant).toBe(1);
    // Simule le passage à un nouveau jour : l'état enregistré date d'hier.
    useChallengesStore.setState({ state: { day: '2000-01-01', progress: 0, claimed: false } });
    useChallengesStore.getState().tick();
    const s = useChallengesStore.getState();
    expect(s.variant).toBe(0);
    expect(s.state.day).toBe(today());
    expect(s.state.progress).toBe(0);
  });

  it('un événement enregistré le nouveau jour utilise le défi historique, pas celui relancé la veille', () => {
    useChallengesStore.setState({ state: { day: '2000-01-01', progress: 0, claimed: false }, variant: 1 });
    // Premier événement de la journée : le défi relancé la veille ne doit plus s'appliquer.
    const historical = dailyChallenge(now(), 0);
    const rerolled = dailyChallenge(now(), 1);
    expect(rerolled.id).not.toBe(historical.id);
    useChallengesStore.getState().record(historical.key, historical.mode === 'sum' ? historical.target : 1);
    const s = useChallengesStore.getState();
    expect(s.variant).toBe(0);
    expect(s.state.day).toBe(today());
    expect(s.state.progress).toBeGreaterThan(0);
  });

  it('une relance achetée le jour même s’applique bien au défi en cours', () => {
    useChallengesStore.getState().reroll();
    const def = dailyChallenge(now(), useChallengesStore.getState().variant);
    useChallengesStore.getState().record(def.key, def.mode === 'sum' ? def.target : 1);
    expect(useChallengesStore.getState().state.progress).toBeGreaterThan(0);
  });
});
