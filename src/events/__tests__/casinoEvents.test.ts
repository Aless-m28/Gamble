import { describe, expect, it } from 'vitest';

declare const process: { cwd(): string };

import {
  BREAK_DURATION_MIN,
  CASINO_EVENTS,
  CASINO_EVENTS_STORAGE_KEY,
  CYCLE_DURATION_MIN,
  EVENT_DURATION_MIN,
  FLASH_CHALLENGES,
  HAPPY_HOUR_XP_MULTIPLIER,
  JACKPOT_HOUR_BONUS_PERCENT,
  JACKPOT_SLOT_XP_MULTIPLIER,
  activeFlashOccurrence,
  applyCareerXpBonus,
  careerXpMultiplierAt,
  casinoEventAt,
  claimFlashReward,
  drinkPriceAt,
  emptyFlashState,
  flashChallengeForCycle,
  isHappyHour,
  isJackpotHour,
  jackpotHourBonus,
  loadFlashState,
  localStamp,
  recordFlashOutcome,
  saveFlashState,
  startFlashChallenge,
  type FlashChallengeState,
  type StorageLike,
} from '../casinoEvents';

const MIN = 60_000;

/** Instant local : 23 décembre 2026 (heure locale du test). */
function at(h: number, m: number, s = 0, ms = 0, day = 23): number {
  return new Date(2026, 11, day, h, m, s, ms).getTime();
}

/** Occurrence du Défi éclair active à l'instant donné (pour les tests). */
function flashAt(now: number) {
  const occ = activeFlashOccurrence(now);
  if (!occ) throw new Error(`Aucun Défi éclair actif à ${new Date(now).toString()}`);
  return occ;
}

function memoryStorage(): StorageLike & { dump(): Map<string, string> } {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
    dump: () => data,
  };
}

describe('Soirées du Cercle — planning calé sur l’horloge', () => {
  it('expose les trois événements et un cycle de 2 h (10 min + 30 min de pause, ×3)', () => {
    expect(CASINO_EVENTS.map((e) => e.id)).toEqual(['happy-hour', 'jackpot-hour', 'flash-challenge']);
    for (const ev of CASINO_EVENTS) {
      expect(ev.durationMin).toBe(EVENT_DURATION_MIN);
      expect(ev.name.length).toBeGreaterThan(0);
      expect(ev.summary.length).toBeGreaterThan(0);
    }
    expect(EVENT_DURATION_MIN).toBe(10);
    expect(BREAK_DURATION_MIN).toBe(30);
    expect(CYCLE_DURATION_MIN).toBe(3 * (EVENT_DURATION_MIN + BREAK_DURATION_MIN));
  });

  it('Happy Hour (cycle 14:00) : début, milieu et dernière milliseconde', () => {
    const start = casinoEventAt(at(14, 0));
    expect(start.active?.event.id).toBe('happy-hour');
    expect(start.active?.startAt).toBe(at(14, 0));
    expect(start.active?.endsAt).toBe(at(14, 10));
    expect(start.msUntilEnd).toBe(10 * MIN);
    expect(start.isBreak).toBe(false);
    expect(start.breakEndsAt).toBeNull();
    // Le prochain événement est l’Heure du Jackpot, 40 min après le début du cycle.
    expect(start.next.event.id).toBe('jackpot-hour');
    expect(start.next.startAt).toBe(at(14, 40));
    expect(start.msUntilNext).toBe(40 * MIN);

    const middle = casinoEventAt(at(14, 5));
    expect(middle.active?.event.id).toBe('happy-hour');
    expect(middle.active?.key).toBe(start.active?.key);
    expect(middle.msUntilEnd).toBe(5 * MIN);
    expect(middle.msUntilNext).toBe(35 * MIN);

    const lastMs = casinoEventAt(at(14, 9, 59, 999));
    expect(lastMs.active?.event.id).toBe('happy-hour');
    expect(lastMs.msUntilEnd).toBe(1);
    expect(lastMs.active?.key).toBe(start.active?.key);
  });

  it('Heure du Jackpot (cycle 14:00) : début, milieu, fin puis pause', () => {
    // Fin du Happy Hour : la pause commence, le jackpot arrive dans 30 min.
    const breakAfterHappy = casinoEventAt(at(14, 10));
    expect(breakAfterHappy.active).toBeNull();
    expect(breakAfterHappy.isBreak).toBe(true);
    expect(breakAfterHappy.msUntilEnd).toBe(0);
    expect(breakAfterHappy.breakEndsAt).toBe(at(14, 40));
    expect(breakAfterHappy.next.event.id).toBe('jackpot-hour');
    expect(breakAfterHappy.msUntilNext).toBe(30 * MIN);

    const beforeJackpot = casinoEventAt(at(14, 39, 59, 999));
    expect(beforeJackpot.active).toBeNull();
    expect(beforeJackpot.msUntilNext).toBe(1);

    const start = casinoEventAt(at(14, 40));
    expect(start.active?.event.id).toBe('jackpot-hour');
    expect(start.active?.startAt).toBe(at(14, 40));
    expect(start.active?.endsAt).toBe(at(14, 50));
    expect(start.msUntilEnd).toBe(10 * MIN);
    expect(start.next.event.id).toBe('flash-challenge');
    expect(start.next.startAt).toBe(at(15, 20));
    expect(start.msUntilNext).toBe(40 * MIN);

    const middle = casinoEventAt(at(14, 45));
    expect(middle.active?.event.id).toBe('jackpot-hour');
    expect(middle.active?.key).toBe(start.active?.key);
    expect(middle.msUntilEnd).toBe(5 * MIN);

    const lastMs = casinoEventAt(at(14, 49, 59, 999));
    expect(lastMs.active?.event.id).toBe('jackpot-hour');
    expect(lastMs.msUntilEnd).toBe(1);

    const after = casinoEventAt(at(14, 50));
    expect(after.active).toBeNull();
    expect(after.isBreak).toBe(true);
    expect(after.breakEndsAt).toBe(at(15, 20));
    expect(after.next.event.id).toBe('flash-challenge');
    expect(after.msUntilNext).toBe(30 * MIN);
  });

  it('Défi éclair (cycle 14:00) : début, milieu, fin puis pause jusqu’à 16:00', () => {
    const before = casinoEventAt(at(15, 19, 59, 999));
    expect(before.active).toBeNull();
    expect(before.next.event.id).toBe('flash-challenge');
    expect(before.msUntilNext).toBe(1);

    const start = casinoEventAt(at(15, 20));
    expect(start.active?.event.id).toBe('flash-challenge');
    expect(start.active?.startAt).toBe(at(15, 20));
    expect(start.active?.endsAt).toBe(at(15, 30));
    expect(start.active?.challenge).toBeDefined();
    expect(start.active?.key).toContain('flash-challenge:');
    expect(start.msUntilEnd).toBe(10 * MIN);
    expect(start.next.event.id).toBe('happy-hour');
    expect(start.next.startAt).toBe(at(16, 0));

    const middle = casinoEventAt(at(15, 25));
    expect(middle.active?.event.id).toBe('flash-challenge');
    expect(middle.active?.key).toBe(start.active?.key);
    expect(middle.msUntilEnd).toBe(5 * MIN);

    const lastMs = casinoEventAt(at(15, 29, 59, 999));
    expect(lastMs.active?.event.id).toBe('flash-challenge');
    expect(lastMs.msUntilEnd).toBe(1);

    const after = casinoEventAt(at(15, 30));
    expect(after.active).toBeNull();
    expect(after.isBreak).toBe(true);
    expect(after.breakEndsAt).toBe(at(16, 0));
    expect(after.next.event.id).toBe('happy-hour');
    expect(after.msUntilNext).toBe(30 * MIN);

    const oneMsBefore = casinoEventAt(at(15, 59, 59, 999));
    expect(oneMsBefore.active).toBeNull();
    expect(oneMsBefore.msUntilNext).toBe(1);
    expect(oneMsBefore.next.startAt).toBe(at(16, 0));

    const nextCycle = casinoEventAt(at(16, 0));
    expect(nextCycle.active?.event.id).toBe('happy-hour');
    expect(nextCycle.active?.startAt).toBe(at(16, 0));
  });

  it('pause sur une heure impaire : 13:00 → prochain événement à 13:20', () => {
    const s = casinoEventAt(at(13, 0));
    expect(s.active).toBeNull();
    expect(s.isBreak).toBe(true);
    expect(s.next.event.id).toBe('flash-challenge');
    expect(s.next.startAt).toBe(at(13, 20));
    expect(s.msUntilNext).toBe(20 * MIN);
    expect(s.breakEndsAt).toBe(at(13, 20));
  });

  it('passage de minuit : Défi éclair 23:20–23:30, pause, Happy Hour à 00:00', () => {
    const flash = casinoEventAt(at(23, 25));
    expect(flash.active?.event.id).toBe('flash-challenge');
    expect(flash.active?.startAt).toBe(at(23, 20));
    expect(flash.active?.endsAt).toBe(at(23, 30));
    expect(flash.msUntilEnd).toBe(5 * MIN);
    expect(flash.next.event.id).toBe('happy-hour');
    expect(flash.next.startAt).toBe(at(0, 0, 0, 0, 24));
    expect(flash.msUntilNext).toBe(35 * MIN);

    const lateBreak = casinoEventAt(at(23, 59, 30));
    expect(lateBreak.active).toBeNull();
    expect(lateBreak.isBreak).toBe(true);
    expect(lateBreak.next.event.id).toBe('happy-hour');
    expect(lateBreak.next.startAt).toBe(at(0, 0, 0, 0, 24));
    expect(lateBreak.msUntilNext).toBe(30_000);

    const afterMidnight = casinoEventAt(at(0, 5, 0, 0, 24));
    expect(afterMidnight.active?.event.id).toBe('happy-hour');
    expect(afterMidnight.active?.startAt).toBe(at(0, 0, 0, 0, 24));
    expect(afterMidnight.active?.endsAt).toBe(at(0, 10, 0, 0, 24));
    expect(afterMidnight.msUntilEnd).toBe(5 * MIN);

    const justBeforeMidnight = casinoEventAt(at(23, 45));
    expect(justBeforeMidnight.active).toBeNull();
    expect(justBeforeMidnight.next.startAt).toBe(at(0, 0, 0, 0, 24));
  });

  it('est pure : même entrée = même sortie, et le module ne lit jamais l’horloge système', async () => {
    const now = at(15, 22, 13, 456);
    expect(casinoEventAt(now)).toEqual(casinoEventAt(now));
    expect(activeFlashOccurrence(now)?.key).toBe(activeFlashOccurrence(now)?.key);

    // @ts-expect-error — types Node absents du projet front.
    const fs = await import('node:fs');
    // @ts-expect-error — types Node absents du projet front.
    const path = await import('node:path');
    const src = fs.readFileSync(path.join(process.cwd(), 'src/events/casinoEvents.ts'), 'utf8') as string;
    expect(src).not.toContain('Date.now');
    expect(src).not.toContain('performance.now');
    expect(src).not.toContain('new Date().');
  });

  it('aucun chevauchement sur 24 heures simulées, pauses de 30 min et 36 occurrences', () => {
    const start = at(0, 0, 0, 0, 23);
    const end = at(0, 0, 0, 0, 24);
    const step = 15_000;
    const seen = new Map<string, { id: string; startAt: number; endsAt: number }>();

    for (let t = start; t < end; t += step) {
      const s = casinoEventAt(t);
      if (s.active) {
        const a = s.active;
        expect(t).toBeGreaterThanOrEqual(a.startAt);
        expect(t).toBeLessThan(a.endsAt);
        expect(a.endsAt - a.startAt).toBe(EVENT_DURATION_MIN * MIN);
        expect(a.startAt % MIN).toBe(0);
        expect(s.msUntilEnd).toBe(a.endsAt - t);
        expect(s.msUntilEnd).toBeGreaterThan(0);
        expect(s.msUntilNext).toBe(s.next.startAt - t);
        expect(s.next.startAt).toBeGreaterThanOrEqual(a.endsAt);
        expect(s.isBreak).toBe(false);
        expect(s.breakEndsAt).toBeNull();
        seen.set(a.key, { id: a.event.id, startAt: a.startAt, endsAt: a.endsAt });
      } else {
        expect(s.isBreak).toBe(true);
        expect(s.msUntilEnd).toBe(0);
        expect(s.breakEndsAt).toBe(s.next.startAt);
        expect(s.next.startAt).toBeGreaterThan(t);
        expect(s.msUntilNext).toBe(s.next.startAt - t);
      }
    }

    const occurrences = [...seen.entries()]
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => a.startAt - b.startAt);

    // 3 événements par cycle de 2 h, 12 cycles par jour.
    expect(occurrences).toHaveLength(36);
    for (let i = 0; i < occurrences.length; i += 1) {
      const cur = occurrences[i]!;
      const next = occurrences[i + 1];
      expect(cur.id).toBe(['happy-hour', 'jackpot-hour', 'flash-challenge'][i % 3]);
      if (next) {
        // Jamais de chevauchement et toujours au moins 30 min de pause entre deux événements.
        expect(next.startAt).toBeGreaterThanOrEqual(cur.endsAt + BREAK_DURATION_MIN * MIN);
        expect(cur.endsAt).toBeLessThanOrEqual(next.startAt);
      }
    }
    // Chaque événement commence à une minute précise du cycle et dure 10 min.
    for (const occ of occurrences) {
      expect(occ.endsAt - occ.startAt).toBe(10 * MIN);
    }
    // Le dernier Défi éclair finit à 23:30 et la pause mène jusqu'à 00:00.
    const last = occurrences[occurrences.length - 1]!;
    expect(last.id).toBe('flash-challenge');
    expect(last.endsAt).toBe(at(23, 30));
    expect(casinoEventAt(at(23, 30)).next.startAt).toBe(end);
  });
});

describe('Soirées du Cercle — effets sur l’XP et le bar (règle d’argent)', () => {
  it('Happy Hour : boissons à moitié prix uniquement pendant l’événement', () => {
    const happy = at(14, 5);
    expect(drinkPriceAt(25, happy)).toBe(13);
    expect(drinkPriceAt(15, happy)).toBe(8);
    expect(drinkPriceAt(10, happy)).toBe(5);
    expect(drinkPriceAt(30, happy)).toBe(15);
    expect(drinkPriceAt(45, happy)).toBe(23);
    expect(drinkPriceAt(1, happy)).toBe(1);
    expect(drinkPriceAt(0, happy)).toBe(0);

    // Pendant la pause, l’Heure du Jackpot ou le Défi éclair : prix normal.
    for (const t of [at(14, 15), at(14, 45), at(15, 25), at(0, 30)]) {
      expect(isHappyHour(t)).toBe(false);
      expect(drinkPriceAt(25, t)).toBe(25);
      expect(drinkPriceAt(15, t)).toBe(15);
    }
    expect(isHappyHour(happy)).toBe(true);
  });

  it('Happy Hour : bonus d’XP de carrière d’une boisson doublé', () => {
    expect(HAPPY_HOUR_XP_MULTIPLIER).toBe(2);
    expect(careerXpMultiplierAt('bar', at(14, 5))).toBe(2);
    expect(applyCareerXpBonus(25, 'bar', at(14, 5))).toBe(50);
    expect(applyCareerXpBonus(50, 'bar', at(14, 5))).toBe(100);
    expect(applyCareerXpBonus(100, 'bar', at(14, 45))).toBe(100);
    expect(applyCareerXpBonus(100, 'bar', at(14, 15))).toBe(100);
    expect(applyCareerXpBonus(0, 'bar', at(14, 5))).toBe(0);
  });

  it('Heure du Jackpot : machines à sous ×1,5 d’XP et bonus de 25 % sur le jackpot', () => {
    expect(JACKPOT_SLOT_XP_MULTIPLIER).toBe(1.5);
    expect(JACKPOT_HOUR_BONUS_PERCENT).toBe(25);
    const jackpot = at(14, 45);
    expect(isJackpotHour(jackpot)).toBe(true);
    expect(careerXpMultiplierAt('slots', jackpot)).toBe(1.5);
    expect(applyCareerXpBonus(100, 'slots', jackpot)).toBe(150);
    expect(applyCareerXpBonus(10, 'slots', jackpot)).toBe(15);
    expect(jackpotHourBonus(1000, jackpot)).toBe(250);
    expect(jackpotHourBonus(40, jackpot)).toBe(10);

    // Hors Heure du Jackpot : aucun bonus.
    for (const t of [at(14, 5), at(14, 15), at(15, 25)]) {
      expect(isJackpotHour(t)).toBe(false);
      expect(careerXpMultiplierAt('slots', t)).toBe(1);
      expect(applyCareerXpBonus(100, 'slots', t)).toBe(100);
      expect(jackpotHourBonus(1000, t)).toBe(0);
    }
    // Le Happy Hour ne touche pas l’XP des machines, ni le jackpot.
    expect(careerXpMultiplierAt('slots', at(14, 5))).toBe(1);
    expect(careerXpMultiplierAt('other', at(14, 5))).toBe(1);
    expect(careerXpMultiplierAt('other', jackpot)).toBe(1);
    expect(jackpotHourBonus(-100, jackpot)).toBe(0);
    expect(jackpotHourBonus(0, jackpot)).toBe(0);
  });

  it('les défis éclair proposent tous un objectif mesurable et une récompense RC + XP', () => {
    expect(FLASH_CHALLENGES.length).toBeGreaterThanOrEqual(3);
    expect(new Set(FLASH_CHALLENGES.map((c) => c.id)).size).toBe(FLASH_CHALLENGES.length);
    for (const c of FLASH_CHALLENGES) {
      expect(c.target).toBeGreaterThan(0);
      expect(c.reward.rc).toBeGreaterThan(0);
      expect(c.reward.xp).toBeGreaterThan(0);
      expect(c.description.length).toBeGreaterThan(0);
      if (c.metric !== 'slotSpins') expect(c.tableId).toBeTruthy();
    }
    // Rotation déterministe : même cycle = même défi, et les cycles voisins diffèrent.
    const c14 = flashChallengeForCycle(at(14, 0));
    expect(flashChallengeForCycle(at(14, 0))).toEqual(c14);
    expect(flashChallengeForCycle(at(16, 0))).not.toEqual(c14);
    // Le même cycle un autre jour propose le même défi (cycle fixe).
    expect(flashChallengeForCycle(at(14, 0, 0, 0, 24))).toEqual(c14);
    // L’occurrence active porte le défi et une clé horodatée locale.
    const occ = flashAt(at(15, 25));
    expect(occ.challenge).toEqual(c14);
    expect(occ.key).toBe(`flash-challenge:${c14.id}:2026-12-23T15:20`);
    expect(localStamp(at(15, 20))).toBe('2026-12-23T15:20');
  });
});

describe('Soirées du Cercle — état du Défi éclair et paiement unique', () => {
  it('objectif de volume : début, progression, terminé, récompense reçue une seule fois', () => {
    // Cycle 14:00 → Défi éclair à 15:20 (5 mains au blackjack, 120 RC + 80 XP).
    const occ = flashAt(at(15, 22));
    expect(occ.challenge?.metric).toBe('tableHands');
    expect(occ.challenge?.target).toBe(5);

    let state: FlashChallengeState = emptyFlashState();
    const t0 = at(15, 22);
    state = startFlashChallenge(state, occ, t0);
    expect(state.key).toBe(occ.key);
    expect(state.challengeId).toBe(occ.challenge?.id);
    expect(state.startedAt).toBe(t0);
    expect(state.progress).toBe(0);
    expect(state.completed).toBe(false);
    expect(state.rewarded).toBe(false);

    // Reprendre le même défi (retour du joueur) ne remet rien à zéro.
    for (let i = 1; i <= 4; i += 1) {
      state = recordFlashOutcome(state, occ, { kind: 'count' }, t0 + i * 20_000);
      expect(state.progress).toBe(i);
      expect(state.completed).toBe(false);
    }
    expect(startFlashChallenge(state, occ, t0 + 5 * MIN)).toEqual(state);

    // Récompense refusée tant que l’objectif n’est pas terminé.
    const early = claimFlashReward(state, occ, t0 + 5 * MIN);
    expect(early.ok).toBe(false);
    expect(early.reason).toBe('not-completed');
    expect(early.rc).toBe(0);
    expect(early.xp).toBe(0);

    // 5e main : objectif terminé.
    const doneAt = t0 + 6 * MIN;
    state = recordFlashOutcome(state, occ, { kind: 'count' }, doneAt);
    expect(state.progress).toBe(5);
    expect(state.completed).toBe(true);
    expect(state.completedAt).toBe(doneAt);

    // Une main supplémentaire ne change plus rien.
    expect(recordFlashOutcome(state, occ, { kind: 'count' }, doneAt + 1000)).toEqual(state);

    // Première réclamation : payée.
    const first = claimFlashReward(state, occ, doneAt + 1000);
    expect(first.ok).toBe(true);
    expect(first.rc).toBe(occ.challenge?.reward.rc);
    expect(first.xp).toBe(occ.challenge?.reward.xp);
    expect(first.rc).toBe(120);
    expect(first.xp).toBe(80);
    state = first.state;
    expect(state.rewarded).toBe(true);
    expect(state.rewardedAt).toBe(doneAt + 1000);
    expect(state.paidKeys).toEqual([occ.key]);

    // Deuxième réclamation : refusée, rien n’est payé deux fois.
    const second = claimFlashReward(state, occ, doneAt + 2000);
    expect(second.ok).toBe(false);
    expect(second.reason).toBe('already-rewarded');
    expect(second.rc).toBe(0);
    expect(second.xp).toBe(0);
    expect(second.state).toEqual(state);

    // Même après une nouvelle ouverture du même défi : toujours payé.
    expect(startFlashChallenge(state, occ, doneAt + 3000)).toEqual(state);
    expect(claimFlashReward(startFlashChallenge(state, occ, doneAt + 3000), occ, doneAt + 4000).ok).toBe(false);
  });

  it('objectif de série : une perte remet la série à zéro, trois victoires terminent le défi', () => {
    // Cycle 10:00 → Défi éclair à 11:20 (3 victoires d’affilée au Casino War).
    const occ = flashAt(at(11, 25));
    expect(occ.challenge?.metric).toBe('tableWinStreak');
    expect(occ.challenge?.target).toBe(3);
    expect(occ.challenge?.tableId).toBe('cercle-casinowar-1');

    let state = startFlashChallenge(emptyFlashState(), occ, at(11, 20));
    state = recordFlashOutcome(state, occ, { kind: 'win' }, at(11, 21));
    state = recordFlashOutcome(state, occ, { kind: 'win' }, at(11, 22));
    expect(state.streak).toBe(2);
    expect(state.progress).toBe(2);
    state = recordFlashOutcome(state, occ, { kind: 'loss' }, at(11, 23));
    expect(state.streak).toBe(0);
    expect(state.progress).toBe(2);
    expect(state.completed).toBe(false);

    state = recordFlashOutcome(state, occ, { kind: 'win' }, at(11, 24));
    state = recordFlashOutcome(state, occ, { kind: 'win' }, at(11, 25));
    expect(state.streak).toBe(2);
    state = recordFlashOutcome(state, occ, { kind: 'win' }, at(11, 26));
    expect(state.streak).toBe(3);
    expect(state.progress).toBe(3);
    expect(state.completed).toBe(true);

    const claim = claimFlashReward(state, occ, at(11, 26));
    expect(claim.ok).toBe(true);
    expect(claim.rc).toBe(occ.challenge?.reward.rc);
    expect(claim.xp).toBe(occ.challenge?.reward.xp);
    expect(claimFlashReward(claim.state, occ, at(11, 27)).ok).toBe(false);
  });

  it('ignore les résultats d’un autre défi ou d’un autre événement', () => {
    const occ = flashAt(at(15, 25));
    const happy: Parameters<typeof recordFlashOutcome>[1] = casinoEventAt(at(14, 5)).active!;
    const jackpot: Parameters<typeof recordFlashOutcome>[1] = casinoEventAt(at(14, 45)).active!;
    const nextDayFlash = flashAt(at(15, 25, 0, 0, 24));

    const state = startFlashChallenge(emptyFlashState(), occ, at(15, 20));
    expect(recordFlashOutcome(state, happy, { kind: 'count' }, at(15, 21))).toEqual(state);
    expect(recordFlashOutcome(state, jackpot, { kind: 'count' }, at(15, 21))).toEqual(state);
    expect(recordFlashOutcome(state, nextDayFlash, { kind: 'count' }, at(15, 21))).toEqual(state);
    expect(startFlashChallenge(state, happy, at(15, 21))).toEqual(state);
    expect(claimFlashReward(state, nextDayFlash, at(15, 21)).reason).toBe('not-active');
    expect(claimFlashReward(state, happy, at(15, 21)).reason).toBe('not-active');
  });

  it('survit à un rechargement de page avec la clé de sauvegarde du jeu, et ne paie qu’une fois', () => {
    expect(CASINO_EVENTS_STORAGE_KEY).toBe('royale-casino:v2:casino-events');
    const storage = memoryStorage();
    const occ = flashAt(at(15, 25));

    let state = startFlashChallenge(loadFlashState(storage), occ, at(15, 20));
    for (let i = 0; i < 5; i += 1) state = recordFlashOutcome(state, occ, { kind: 'count' }, at(15, 21));
    saveFlashState(state, storage);
    expect(storage.dump().has(CASINO_EVENTS_STORAGE_KEY)).toBe(true);

    // Rechargement : l’état revient de la sauvegarde.
    const reloaded = loadFlashState(storage);
    expect(reloaded).toEqual(state);
    expect(reloaded.completed).toBe(true);
    expect(reloaded.rewarded).toBe(false);

    const paid = claimFlashReward(reloaded, occ, at(15, 22));
    expect(paid.ok).toBe(true);
    saveFlashState(paid.state, storage);

    // Nouveau rechargement après paiement : le défi reste payé, une seconde réclamation échoue.
    const afterReload = loadFlashState(storage);
    expect(afterReload.rewarded).toBe(true);
    expect(afterReload.paidKeys).toContain(occ.key);
    const again = claimFlashReward(afterReload, occ, at(15, 23));
    expect(again.ok).toBe(false);
    expect(again.rc).toBe(0);
    expect(again.state.paidKeys).toEqual([occ.key]);

    // Même si la sauvegarde perd le drapeau « rewarded », la clé payée bloque un second paiement.
    const tampered = againstStorage(storage, { ...afterReload, rewarded: false, rewardedAt: null });
    expect(loadFlashState(tampered).rewarded).toBe(true);
    expect(claimFlashReward(loadFlashState(tampered), occ, at(15, 24)).ok).toBe(false);
  });

  it('le défi suivant repart à zéro et paie à son tour, une seule fois', () => {
    const occDay1 = flashAt(at(15, 25));
    let state = startFlashChallenge(emptyFlashState(), occDay1, at(15, 20));
    for (let i = 0; i < 5; i += 1) state = recordFlashOutcome(state, occDay1, { kind: 'count' }, at(15, 21));
    const paid1 = claimFlashReward(state, occDay1, at(15, 22));
    expect(paid1.ok).toBe(true);

    // Le lendemain, même heure : nouvelle occurrence, nouvelle clé → remise à zéro.
    const storage = memoryStorage();
    saveFlashState(paid1.state, storage);
    const occDay2 = flashAt(at(15, 25, 0, 0, 24));
    expect(occDay2.key).not.toBe(occDay1.key);
    let next = startFlashChallenge(loadFlashState(storage), occDay2, at(15, 20, 0, 0, 24));
    expect(next.key).toBe(occDay2.key);
    expect(next.progress).toBe(0);
    expect(next.completed).toBe(false);
    expect(next.rewarded).toBe(false);
    expect(next.paidKeys).toEqual([occDay1.key]);

    for (let i = 0; i < 5; i += 1) next = recordFlashOutcome(next, occDay2, { kind: 'count' }, at(15, 21, 0, 0, 24));
    const paid2 = claimFlashReward(next, occDay2, at(15, 22, 0, 0, 24));
    expect(paid2.ok).toBe(true);
    expect(paid2.state.paidKeys).toEqual([occDay1.key, occDay2.key]);
    expect(claimFlashReward(paid2.state, occDay2, at(15, 23, 0, 0, 24)).ok).toBe(false);
    // L’ancien défi ne peut pas être repayé via le nouvel état.
    expect(claimFlashReward(paid2.state, occDay1, at(15, 23, 0, 0, 24)).ok).toBe(false);
  });

  it('tolère une sauvegarde absente, corrompue ou incomplète', () => {
    const storage = memoryStorage();
    expect(loadFlashState(storage)).toEqual(emptyFlashState());
    expect(loadFlashState(null)).toEqual(emptyFlashState());

    storage.setItem(CASINO_EVENTS_STORAGE_KEY, '{invalide');
    expect(loadFlashState(storage)).toEqual(emptyFlashState());

    storage.setItem(CASINO_EVENTS_STORAGE_KEY, JSON.stringify({ key: 'flash-challenge:x', progress: -4, paidKeys: ['a', 3, null] }));
    const s = loadFlashState(storage);
    expect(s.key).toBe('flash-challenge:x');
    expect(s.progress).toBe(0);
    expect(s.paidKeys).toEqual(['a']);
    expect(s.rewarded).toBe(false);
    expect(s.completed).toBe(false);

    storage.setItem(CASINO_EVENTS_STORAGE_KEY, JSON.stringify({ progress: 3 }));
    expect(loadFlashState(storage)).toEqual(emptyFlashState());
  });
});

/** Copie le stockage avec un contenu modifié pour une clé. */
function againstStorage(source: StorageLike, state: FlashChallengeState): StorageLike {
  const copy = memoryStorage();
  saveFlashState(state, copy);
  expect(source.getItem(CASINO_EVENTS_STORAGE_KEY)).toBeTruthy();
  return copy;
}
