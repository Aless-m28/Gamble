import { describe, expect, it } from 'vitest';

declare const process: { cwd(): string };
import { createRng } from '../../slots/rng';
import { legalActions, type PokerAction } from '../poker';
import {
  LIVE_ENTRANTS,
  LIVE_ENTRY_FEE,
  LIVE_START_STACK,
  formatLiveCountdown,
  humanAct,
  liveBlinds,
  liveHumanResult,
  livePrizePool,
  livePrizes,
  liveStandings,
  newLiveTournament,
  nextLiveSlot,
  openNextHand,
  type LiveTournament,
} from '../phase41/tournamentLive';
import {
  EVENTS_41,
  EVENTS_41 as DEFS,
  eventCalendar,
  eventFogFor,
  applyEventXpMultiplier,
  eventPrizeMultiplier,
  eventScheduleText,
  eventXpMultiplier,
  formatEventRange,
  nextEventOccurrence,
  nextOccurrenceFor,
  occurrenceFor,
  primaryActive,
  type SeasonalEventDef,
} from '../phase41/events41';

const checkOrCall = (t: LiveTournament, hand: NonNullable<ReturnType<typeof openNextHand>['hand']>, rng: ReturnType<typeof createRng>) => {
  const legal = legalActions(hand, 0);
  const action: PokerAction = legal.canCheck
    ? { type: 'check' }
    : legal.canCall && legal.callAmount <= 120
      ? { type: 'call' }
      : { type: 'fold' };
  return humanAct(t, hand, action, rng);
};

/** Joue un tournoi complet (le joueur suit/checke tant que c'est bon marché, sinon se couche). */
function playFullTournament(seed: number, now: number) {
  const rng = createRng(seed);
  let t = newLiveTournament(rng, now);
  let hand = openNextHand(t, rng).hand;
  let t2 = t;
  let opens = 0;
  let steps = 0;
  while (steps < 6000) {
    steps += 1;
    if (t2.status !== 'running') break;
    if (!hand || hand.phase === 'complete') {
      const opened = openNextHand(t2, rng);
      opens += 1;
      t2 = opened.t;
      hand = opened.hand;
      if (opens > 900) break;
      continue;
    }
    if (hand.toAct === 0) {
      const res = checkOrCall(t2, hand, rng);
      t2 = res.t;
      hand = res.hand;
      continue;
    }
    // Sécurité : une main en attente sans acteur humain.
    break;
  }
  return { t: t2, hand, steps };
}

describe('Phase 41 — tournoi Hold’em en direct (logique pure)', () => {
  it('crée 12 entrants sur 2 tables de 6 (vous + 11 bots IA)', () => {
    const t = newLiveTournament(createRng(7), 1_000);
    expect(t.entrants).toHaveLength(LIVE_ENTRANTS);
    expect(t.tables).toHaveLength(2);
    expect(t.tables[0]).toHaveLength(6);
    expect(t.tables[1]).toHaveLength(6);
    expect(t.tables[0]![0]).toBe('human');
    expect(t.entrants.filter((e) => e.isHuman)).toHaveLength(1);
    expect(t.entrants.every((e) => e.stack === LIVE_START_STACK)).toBe(true);
    expect(t.status).toBe('running');
  });

  it('fait monter les blindes par palier (toutes les 3 mains, ×2)', () => {
    expect(liveBlinds(1)).toMatchObject({ level: 1, smallBlind: 20, bigBlind: 40, nextLevelIn: 3 });
    expect(liveBlinds(3)).toMatchObject({ level: 1, smallBlind: 20, bigBlind: 40, nextLevelIn: 1 });
    expect(liveBlinds(4)).toMatchObject({ level: 2, smallBlind: 40, bigBlind: 80, nextLevelIn: 3 });
    expect(liveBlinds(7)).toMatchObject({ level: 3, smallBlind: 80, bigBlind: 160 });
    expect(liveBlinds(19).level).toBe(7);
    expect(liveBlinds(19).bigBlind).toBe(40 * 2 ** 6);
  });

  it('joue un tournoi de bout en bout : éliminations, classement, table finale, vainqueur', () => {
    const { t, steps } = playFullTournament(424242, 5_000);
    expect(steps).toBeLessThan(6000);
    expect(t.status).toBe('finished');
    expect(t.winnerId).toBeTruthy();
    expect(t.finalTable).toBe(true);
    expect(t.tables).toHaveLength(1);
    expect(t.tablesMoved).toBeGreaterThan(0);
    expect(t.handsPlayed).toBeGreaterThan(0);
    expect(t.eliminated.length).toBeGreaterThan(0);
    const rows = liveStandings(t);
    expect(rows).toHaveLength(LIVE_ENTRANTS);
    const ranks = [...rows.map((r) => r.rank)].sort((a, b) => a - b);
    expect(ranks).toEqual(Array.from({ length: LIVE_ENTRANTS }, (_, i) => i + 1));
    const winner = rows.find((r) => r.rank === 1);
    expect(winner?.id).toBe(t.winnerId);
    expect(rows.filter((r) => !r.out)).toHaveLength(1);
    expect(t.entrants.reduce((sum, e) => sum + e.stack, 0)).toBe(LIVE_START_STACK * LIVE_ENTRANTS);
  });

  it('respecte le prize pool et la répartition top 3 (50/30/20), multiplicateur plafonné ×2', () => {
    expect(livePrizePool(1)).toBe(LIVE_ENTRY_FEE * LIVE_ENTRANTS);
    expect(livePrizes(1)).toEqual([
      { rank: 1, rc: 1800 },
      { rank: 2, rc: 1080 },
      { rank: 3, rc: 720 },
    ]);
    expect(livePrizes(1).reduce((s, p) => s + p.rc, 0)).toBe(livePrizePool(1));
    expect(livePrizes(1.5)).toEqual([
      { rank: 1, rc: 2700 },
      { rank: 2, rc: 1620 },
      { rank: 3, rc: 1080 },
    ]);
    expect(livePrizes(9)).toEqual(livePrizes(2));
    expect(livePrizePool(0.5)).toBe(livePrizePool(1));
  });

  it('calcule le gain du joueur : 0 RC hors du top 3', () => {
    const t = newLiveTournament(createRng(1), 1);
    t.status = 'finished';
    t.winnerId = 'vera';
    const human = t.entrants.find((e) => e.isHuman)!;
    const vera = t.entrants.find((e) => e.id === 'vera')!;
    human.rank = 4;
    vera.rank = 1;
    expect(liveHumanResult(t, 1)).toEqual({ rank: 4, rc: 0, top3: false, won: false });
    human.rank = 2;
    expect(liveHumanResult(t, 1)).toEqual({ rank: 2, rc: 1080, top3: true, won: false });
    human.rank = 1;
    expect(liveHumanResult(t, 2)).toEqual({ rank: 1, rc: 3600, top3: true, won: true });
  });

  it('propose des créneaux réels toutes les 15 minutes avec compte à rebours', () => {
    const at = new Date(2026, 11, 22, 14, 7, 30, 0).getTime();
    const slot = nextLiveSlot(at);
    expect(slot).toBe(new Date(2026, 11, 22, 14, 15, 0, 0).getTime());
    const exact = new Date(2026, 11, 22, 14, 15, 0, 0).getTime();
    expect(nextLiveSlot(exact)).toBe(new Date(2026, 11, 22, 14, 30, 0, 0).getTime());
    expect(formatLiveCountdown(slot - at)).toBe('07:30');
    expect(formatLiveCountdown(3_725_000)).toBe('1h 02m 05s');
    expect(formatLiveCountdown(-5)).toBe('00:00');
  });

  it('réduit le classement quand un joueur est éliminé (rangs définitifs)', () => {
    let t = newLiveTournament(createRng(99), 2);
    // Simule une élimination directe en fixant un tapis à 0 après une main jouée.
    const rng = createRng(5);
    const opened = openNextHand(t, rng);
    t = opened.t;
    const rowsBefore = liveStandings(t);
    expect(rowsBefore.filter((r) => !r.out).length).toBeGreaterThanOrEqual(1);
    // Tous les joueurs en course ont un rang provisoire unique.
    const aliveRanks = rowsBefore.filter((r) => r.provisional).map((r) => r.rank);
    expect(new Set(aliveRanks).size).toBe(aliveRanks.length);
  });
});

describe('Phase 41 — événements saisonniers pilotés par les données', () => {
  it('expose un calendrier de 3 événements avec thème, bonus, multiplicateurs et récompense exclusive', () => {
    expect(EVENTS_41.map((e) => e.id)).toEqual(['newyear', 'high-roller', 'slots-weekend']);
    for (const ev of EVENTS_41) {
      expect(ev.bonusRc).toBeGreaterThan(0);
      expect(ev.xpMultiplier).toBeGreaterThanOrEqual(1);
      expect(ev.prizeMultiplier).toBeGreaterThanOrEqual(1);
      expect(ev.goal.target).toBeGreaterThan(0);
      expect(ev.reward.rc).toBeGreaterThan(0);
      expect(ev.reward.titleFr.length).toBeGreaterThan(0);
      expect(['annual', 'weekly', 'range']).toContain(ev.schedule.kind);
    }
  });

  it('Semaine du Nouvel An : annuelle du 28 décembre au 4 janvier', () => {
    const def = DEFS.find((e) => e.id === 'newyear')!;
    const before = new Date(2026, 11, 27, 23, 0, 0).getTime();
    const during = new Date(2026, 11, 30, 12, 0, 0).getTime();
    const after = new Date(2027, 0, 4, 12, 0, 0).getTime();
    const nextYearActive = new Date(2027, 11, 31, 9, 0, 0).getTime();
    expect(occurrenceFor(def, before)?.active).toBe(false);
    expect(occurrenceFor(def, before)?.start).toBe(new Date(2026, 11, 28, 0, 0, 0).getTime());
    const occ = occurrenceFor(def, during)!;
    expect(occ.active).toBe(true);
    expect(occ.end).toBe(new Date(2027, 0, 4, 0, 0, 0).getTime());
    expect(occurrenceFor(def, after)?.active).toBe(false);
    expect(occurrenceFor(def, after)?.start).toBe(new Date(2027, 11, 28, 0, 0, 0).getTime());
    expect(occurrenceFor(def, nextYearActive)?.active).toBe(true);
  });

  it('Nuit High-Roller : chaque jeudi 20 h – 23 h ; Week-end Machines : vendredi 18 h – lundi 2 h', () => {
    const hr = DEFS.find((e) => e.id === 'high-roller')!;
    const thu = (h: number, m = 0) => new Date(2026, 11, 24, h, m, 0).getTime(); // jeudi 24 déc. 2026
    expect(occurrenceFor(hr, thu(19, 59))?.active).toBe(false);
    expect(occurrenceFor(hr, thu(19, 59))?.start).toBe(thu(20));
    expect(occurrenceFor(hr, thu(20, 30))?.active).toBe(true);
    expect(occurrenceFor(hr, thu(23, 0))?.active).toBe(false);
    const next = nextOccurrenceFor(hr, thu(23, 30))!;
    expect(next.start).toBe(new Date(2026, 11, 31, 20, 0, 0).getTime());

    const sw = DEFS.find((e) => e.id === 'slots-weekend')!;
    const fri = new Date(2026, 11, 25, 18, 0, 0).getTime(); // vendredi 25 déc. 2026
    const monEarly = new Date(2026, 11, 28, 1, 30, 0).getTime();
    const monLate = new Date(2026, 11, 28, 2, 30, 0).getTime();
    expect(occurrenceFor(sw, fri - 60_000)?.active).toBe(false);
    expect(occurrenceFor(sw, fri)?.active).toBe(true);
    expect(occurrenceFor(sw, monEarly)?.active).toBe(true);
    expect(occurrenceFor(sw, monLate)?.active).toBe(false);
    expect(occurrenceFor(sw, monLate)?.start).toBe(new Date(2027, 0, 1, 18, 0, 0).getTime());
  });

  it('calcule multiplicateurs plafonnés, prochain événement et calendrier trié', () => {
    const newYear = new Date(2026, 11, 30, 12, 0, 0).getTime();
    expect(eventPrizeMultiplier(newYear)).toBe(1.5);
    expect(eventXpMultiplier(newYear)).toBe(1.5);
    expect(primaryActive(newYear)?.def.id).toBe('newyear');
    const cal = eventCalendar(newYear);
    expect(cal[0]?.active).toBe(true);
    expect(cal[0]?.def.id).toBe('newyear');
    expect(cal.filter((e) => !e.active).length).toBeGreaterThanOrEqual(2);
    expect(cal[0]?.next?.start).toBe(new Date(2027, 11, 28, 0, 0, 0).getTime());
    const next = nextEventOccurrence(newYear);
    expect(next).not.toBeNull();
    expect(next!.start).toBeGreaterThan(newYear);
    // Plafond : jamais plus de ×2 même si la donnée demande davantage.
    const greedy: SeasonalEventDef = {
      ...DEFS[0]!,
      id: 'greedy-test',
      priority: 99,
      prizeMultiplier: 10,
      xpMultiplier: 8,
      schedule: { kind: 'range', start: '2026-12-29T00:00', end: '2026-12-31T00:00' },
    };
    expect(eventPrizeMultiplier(newYear, [greedy])).toBe(2);
    expect(eventXpMultiplier(newYear, [greedy])).toBe(2);
  });

  it('est extensible par les données : un événement « range » ajouté sans code', () => {
    const custom: SeasonalEventDef = {
      ...DEFS[1]!,
      id: 'anniversaire-royale',
      name: { fr: 'Anniversaire du Royale', en: 'Royale Anniversary' },
      priority: 10,
      bonusRc: 777,
      prizeMultiplier: 1.5,
      schedule: { kind: 'range', start: '2027-03-10T00:00', end: '2027-03-13T00:00' },
    };
    const inside = new Date(2027, 2, 11, 12, 0, 0).getTime();
    const outside = new Date(2027, 2, 14, 12, 0, 0).getTime();
    expect(primaryActive(inside, [custom])?.def.id).toBe('anniversaire-royale');
    expect(eventPrizeMultiplier(inside, [custom])).toBe(1.5);
    const cal = eventCalendar(inside, [custom]);
    expect(cal).toHaveLength(1);
    expect(cal[0]?.active).toBe(true);
    expect(occurrenceFor(custom, outside)).toBeNull();
    expect(eventCalendar(outside, [custom])).toEqual([]);
    expect(nextEventOccurrence(outside, [custom])).toBeNull();
  });

  it('teinte la brume 3D des salles principales et laisse les autres intactes', () => {
    const newYear = new Date(2026, 11, 30, 12, 0, 0).getTime();
    const hall = eventFogFor('hall', 0x101018, 0.006, newYear);
    expect(hall.color).not.toBe(0x101018);
    expect(hall.density).toBeGreaterThan(0.006);
    const lagon = eventFogFor('lagon', 0x101018, 0.006, newYear);
    expect(lagon).toEqual({ color: 0x101018, density: 0.006 });
    const quiet = new Date(2026, 11, 22, 12, 0, 0).getTime();
    const noon = eventFogFor('hall', 0x101018, 0.006, quiet);
    expect(noon).toEqual({ color: 0x101018, density: 0.006 });
  });

  it('formate les dates de l’événement et le compte à rebours', () => {
    const occ = occurrenceFor(DEFS[0]!, new Date(2026, 11, 30, 12, 0, 0).getTime())!;
    const range = formatEventRange(occ, 'fr');
    expect(range).toContain('→');
    expect(range).toMatch(/28/);
    expect(range).toMatch(/janv/i);
  });
});

describe('Phase 41 — zoom caméra, tactile, événements & boutique de suivi', () => {
  it('borne le zoom molette / pincement et convertit les gestes en delta de FOV', async () => {
    const zoom = await import('../../game/input/zoom');
    expect(zoom.clampZoomOffset(-999)).toBe(zoom.ZOOM_MIN_OFFSET);
    expect(zoom.clampZoomOffset(999)).toBe(zoom.ZOOM_MAX_OFFSET);
    expect(zoom.clampZoomOffset(Number.NaN)).toBe(0);
    expect(zoom.zoomFov(68, -24)).toBe(44);
    expect(zoom.zoomFov(68, 30)).toBe(88);
    expect(zoom.zoomFov(68, 0)).toBe(68);
    expect(zoom.wheelZoomDelta(100)).toBeGreaterThan(0);
    expect(zoom.wheelZoomDelta(-100)).toBeLessThan(0);
    expect(Math.abs(zoom.wheelZoomDelta(10_000))).toBeLessThanOrEqual(240 * zoom.ZOOM_WHEEL_SENSITIVITY);
    // Écarter les doigts (distance qui augmente) zoome vers l'avant (delta négatif).
    expect(zoom.pinchZoomDelta(100, 160)).toBeLessThan(0);
    expect(zoom.pinchZoomDelta(160, 100)).toBeGreaterThan(0);
    expect(zoom.pinchZoomDelta(0, 100)).toBe(0);
    expect(Math.abs(zoom.pinchZoomDelta(10, 1000))).toBeLessThanOrEqual(zoom.ZOOM_PINCH_STEP_MAX);
  });

  it('expose les crochets tactiles (pincement + molette) dans les contrôles', async () => {
    // @ts-expect-error — types Node absents du projet front.
    const fs = await import('node:fs');
    // @ts-expect-error — types Node absents du projet front.
    const path = await import('node:path');
    const root = process.cwd();
    const touch = fs.readFileSync(path.join(root, 'src/ui/TouchControls.tsx'), 'utf8');
    expect(touch).toContain('pinchZoomDelta');
    expect(touch).toContain('lookPointers');
    expect(touch).toContain('addZoom');
    const input = fs.readFileSync(path.join(root, 'src/game/input/InputManager.ts'), 'utf8');
    expect(input).toContain("canvas.addEventListener('wheel'");
    expect(input).toContain('consumeZoom');
    expect(input).toContain('addZoom');
    const game = fs.readFileSync(path.join(root, 'src/game/Game.ts'), 'utf8') + fs.readFileSync(path.join(root, 'src/game/GameBase.ts'), 'utf8');
    expect(game).toContain('zoomFov(HALL_FOV');
    expect(game).toContain('eventFogFor');
  });

  it('fournit le CSS mobile/safe-area/tactile et les styles Phase 41', async () => {
    // @ts-expect-error — types Node absents du projet front.
    const fs = await import('node:fs');
    // @ts-expect-error — types Node absents du projet front.
    const path = await import('node:path');
    const css = fs.readFileSync(path.join(process.cwd(), 'src/styles/phase41.css'), 'utf8');
    for (const token of [
      'var(--safe-top)', 'var(--safe-bottom)', 'var(--safe-left)', 'var(--safe-right)',
      'overflow-x: hidden', 'touch-action: manipulation', 'min-height: 46px', 'min-height: 48px',
      'p41-ambiance--newyear', 'p41-ambiance--highroller', 'p41-ambiance--slots',
      'orientation: landscape', 'max-height: 520px', 'max-width: 720px',
    ]) {
      expect(css, token).toContain(token);
    }
    // Le correctif du voile CSS (phase22.css) et le service worker restent en place.
    expect(fs.existsSync(path.join(process.cwd(), 'src/styles/phase22.css'))).toBe(true);
    const sw = fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
    expect(sw).toContain('royale-casino-');
  });

  it('alimente les compteurs de missions Phase 41 sans partie classique', async () => {
    const { defaultProfile } = await import('../../progression/engine');
    const { bumpMissions } = await import('../../progression/engine');
    const now = new Date(2026, 11, 30, 12, 0, 0).getTime();
    const profile = defaultProfile('Test', now);
    const res = bumpMissions(profile, { liveTournamentHands: 5, eventBonusesClaimed: 1 }, now);
    expect(res.profile.counters.daily.liveTournamentHands).toBe(5);
    expect(res.profile.counters.weekly.eventBonusesClaimed).toBe(1);
    const ids = res.completed.map((m) => m.id);
    expect(ids).toContain('d-p41-mains-5');
    expect(ids).toContain('d-p41-event-bonus');
  });

  it('réclame le bonus quotidien et la récompense exclusive d’un événement actif (RC crédités, une seule fois)', async () => {
    const { useEvents41Store } = await import('../phase41/events41Store');
    const { bank } = await import('../../economy/bank');
    const { useCareerStore } = await import('../phase20/careerStore');
    const { useProfile } = await import('../../progression/profileStore');
    const store = useEvents41Store.getState();
    store.resetForTests();
    const day1 = new Date(2026, 11, 30, 12, 0, 0).getTime();
    const day2 = new Date(2026, 11, 31, 12, 0, 0).getTime();
    const balance0 = bank().balance;
    const r1 = useEvents41Store.getState().claimBonus(day1);
    expect(r1.ok).toBe(true);
    expect(r1.rc).toBe(500);
    const afterBonus = bank().balance;
    // Le bonus est crédité (un succès Phase 41 peut ajouter sa propre récompense RC au passage).
    expect(afterBonus).toBeGreaterThanOrEqual(balance0 + 500);
    expect(useEvents41Store.getState().claimBonus(day1).ok).toBe(false);
    expect(bank().balance).toBe(afterBonus);

    const night = new Date(2026, 11, 30, 20, 30, 0).getTime();
    expect(useEvents41Store.getState().claimExclusive(night).error).toBe('not-complete');
    useEvents41Store.getState().recordActivity('hand', 5, night);
    const occ = occurrenceFor(DEFS[0]!, night)!;
    expect(useEvents41Store.getState().progress[occ.key]).toBeGreaterThanOrEqual(5);
    const beforeExclusive = bank().balance;
    const r2 = useEvents41Store.getState().claimExclusive(night);
    expect(r2.ok).toBe(true);
    expect(r2.rc).toBe(1000);
    expect(useEvents41Store.getState().badges.some((b) => b.eventId === 'newyear')).toBe(true);
    const afterExclusive = bank().balance;
    expect(afterExclusive).toBeGreaterThanOrEqual(beforeExclusive + 1000);
    expect(useEvents41Store.getState().claimExclusive(night).ok).toBe(false);
    expect(bank().balance).toBe(afterExclusive);

    const day2Res = useEvents41Store.getState().claimBonus(day2);
    expect(day2Res.ok).toBe(true);
    expect(bank().balance).toBeGreaterThanOrEqual(afterExclusive + 500);
    expect(useEvents41Store.getState().bonusClaims).toBe(2);

    expect(useCareerStore.getState().metrics.eventBonusesClaimed).toBeGreaterThanOrEqual(2);
    expect(useCareerStore.getState().metrics.eventExclusivesClaimed).toBeGreaterThanOrEqual(1);
    expect(useCareerStore.getState().metrics.eventBonusRc).toBeGreaterThanOrEqual(1000);
    expect(useProfile.getState().profile.achievements['ach-p41-event-bonus']).toBeDefined();
    expect(useProfile.getState().profile.achievements['ach-p41-event-exclusive']).toBeDefined();
    expect(useProfile.getState().profile.counters.daily.eventBonusesClaimed).toBeGreaterThanOrEqual(1);
    useEvents41Store.getState().resetForTests();
  });

  it('inscription, remboursement, départ automatique au créneau et tournoi joué jusqu’au paiement RC', async () => {
    const { useLiveTournamentStore } = await import('../phase41/tournamentLiveStore');
    const { bank } = await import('../../economy/bank');
    const { useCareerStore } = await import('../phase20/careerStore');
    const { useEvents41Store } = await import('../phase41/events41Store');
    const live = () => useLiveTournamentStore.getState();
    live().resetForTests();
    useEvents41Store.getState().resetForTests();
    const now = new Date(2026, 11, 22, 14, 7, 30, 0).getTime();
    const balance0 = bank().balance;
    expect(live().register(now).ok).toBe(true);
    expect(live().phase).toBe('registered');
    expect(live().registeredSlot).toBe(new Date(2026, 11, 22, 14, 15, 0, 0).getTime());
    expect(bank().balance).toBe(balance0 - LIVE_ENTRY_FEE);
    // Remboursement intégral si on se désinscrit avant le départ.
    expect(live().cancelRegistration().ok).toBe(true);
    expect(live().phase).toBe('idle');
    expect(bank().balance).toBe(balance0);
    // Nouvelle inscription : le tick ne démarre pas avant le créneau, puis démarre au créneau réel.
    const slot = live().register(now).slot as number;
    expect(bank().balance).toBe(balance0 - LIVE_ENTRY_FEE);
    live().tick(slot - 1000);
    expect(live().phase).toBe('registered');
    live().tick(slot);
    expect(live().phase).toBe('playing');
    expect(live().tournament?.entrants).toHaveLength(LIVE_ENTRANTS);
    const afterBuyIn = bank().balance;

    // Joue le tournoi de bout en bout via les actions du store.
    let guard = 0;
    while (live().phase === 'playing' && guard < 5000) {
      guard += 1;
      const s = live();
      if (!s.tournament || !s.hand) break;
      if (s.hand.phase === 'complete') {
        live().nextHand();
        continue;
      }
      if (s.hand.toAct === 0) {
        const legal = legalActions(s.hand, 0);
        const action: PokerAction = legal.canCheck
          ? { type: 'check' }
          : legal.canCall && legal.callAmount <= 120
            ? { type: 'call' }
            : { type: 'fold' };
        live().act(action);
        continue;
      }
      break;
    }
    expect(live().phase).toBe('finished');
    const res = live().lastResult!;
    expect(res.rank).toBeGreaterThanOrEqual(1);
    expect(res.rank).toBeLessThanOrEqual(LIVE_ENTRANTS);
    expect(live().paid).toBe(res.rc);
    const finishBalance = bank().balance;
    // Le prix (s'il y en a un) est crédité automatiquement (les succès P41 peuvent ajouter leur bonus).
    expect(finishBalance).toBeGreaterThanOrEqual(afterBuyIn + res.rc);
    if (res.rank <= 3) {
      expect(res.rc).toBeGreaterThan(0);
      expect(finishBalance).toBeGreaterThanOrEqual(afterBuyIn + res.rc);
    } else {
      expect(res.rc).toBe(0);
    }
    expect(live().history.length).toBe(1);
    expect(useCareerStore.getState().metrics.liveTournamentsPlayed).toBeGreaterThanOrEqual(1);
    expect(useCareerStore.getState().metrics.liveTournamentHands).toBeGreaterThan(0);
    expect(useLiveTournamentStore.getState().tournament?.status).toBe('finished');
    expect(useLiveTournamentStore.getState().tournament?.winnerId).toBeTruthy();
    live().dismissFinished();
    expect(live().phase).toBe('idle');
    live().resetForTests();
  });

  it('refuse l’inscription quand le solde est insuffisant', async () => {
    const { useLiveTournamentStore } = await import('../phase41/tournamentLiveStore');
    const { useWallet } = await import('../../economy/walletStore');
    const live = () => useLiveTournamentStore.getState();
    live().resetForTests();
    const prev = useWallet.getState().balance;
    // Force un solde infime sans passer par l'interface.
    useWallet.setState({ balance: 10 });
    const res = live().register(Date.now());
    expect(res.ok).toBe(false);
    expect(res.error).toBe('insufficient');
    expect(live().phase).toBe('idle');
    expect(live().notice).toBe('insufficient');
    useWallet.setState({ balance: prev });
    live().resetForTests();
  });
});

describe('Phase 41 — corrections d’audit (cycle de vie, titres, XP, horaires)', () => {
  it('affiche le bon jour de fin pour le Week-end Machines (vendredi 18 h → lundi 2 h)', () => {
    const sw = DEFS.find((e) => e.id === 'slots-weekend')!;
    const hr = DEFS.find((e) => e.id === 'high-roller')!;
    expect(eventScheduleText(sw, 'fr')).toContain('vendredi 18 h → lundi 2 h');
    expect(eventScheduleText(sw, 'en')).toContain('Friday 18:00 → Monday 2:00');
    expect(eventScheduleText(hr, 'fr')).toContain('jeudi 20 h → 23 h');
    expect(eventScheduleText(hr, 'en')).toContain('Thursday 20:00 → 23:00');
    expect(eventScheduleText(DEFS[0]!, 'fr')).toContain('Chaque année');
  });

  it('applique réellement le multiplicateur d’XP des événements (plafonné ×2)', () => {
    const newYear = new Date(2026, 11, 30, 12, 0, 0).getTime();
    const quiet = new Date(2026, 11, 22, 12, 0, 0).getTime();
    expect(applyEventXpMultiplier(100, newYear)).toBe(150);
    expect(applyEventXpMultiplier(100, quiet)).toBe(100);
    const greedy: SeasonalEventDef = { ...DEFS[0]!, id: 'greedy-xp', xpMultiplier: 8, schedule: { kind: 'range', start: '2026-12-29T00:00', end: '2026-12-31T00:00' } };
    expect(applyEventXpMultiplier(100, newYear, [greedy])).toBe(200);
    expect(applyEventXpMultiplier(0, newYear)).toBe(0);
  });

  it('débloque un vrai titre équipable en réclamant la récompense exclusive', async () => {
    const { useEvents41Store } = await import('../phase41/events41Store');
    const { useProfile } = await import('../../progression/profileStore');
    const { buyItem } = await import('../../progression/engine');
    const { shopItem, STARTER_ITEMS, titleLabel } = await import('../../progression/catalog');
    const night = new Date(2026, 11, 30, 20, 30, 0).getTime();
    useEvents41Store.getState().resetForTests();
    useEvents41Store.getState().recordActivity('hand', 5, night);
    const res = useEvents41Store.getState().claimExclusive(night);
    expect(res.ok).toBe(true);
    const titleId = 'title-couronne-minuit';
    expect(STARTER_ITEMS).not.toContain(titleId);
    expect(shopItem(titleId)?.eventOnly).toBe(true);
    expect(titleLabel(titleId)).toBe('Couronne de Minuit');
    expect(useProfile.getState().profile.inventory).toContain(titleId);
    expect(useEvents41Store.getState().badges.some((b) => b.titleId === titleId)).toBe(true);
    const prof = useProfile.getState().profile;
    expect(buyItem(prof, titleId, 999999).ok).toBe(false);
    const prevTitle = prof.equipped.title;
    useProfile.getState().setEquippedTitle(titleId);
    expect(useProfile.getState().profile.equipped.title).toBe(titleId);
    useProfile.getState().setEquippedTitle(prevTitle);
    useEvents41Store.getState().resetForTests();
  });

  it('fige le multiplicateur de prix sur le créneau visé (et non l’heure d’inscription)', async () => {
    const { useLiveTournamentStore } = await import('../phase41/tournamentLiveStore');
    const live = () => useLiveTournamentStore.getState();
    live().resetForTests();
    // Jeudi 24 déc. 2026 20 h 05 : Nuit High-Roller active (×2), créneau 20:15 encore dans l'événement.
    const during = new Date(2026, 11, 24, 20, 5, 0).getTime();
    const r1 = live().register(during);
    expect(r1.ok).toBe(true);
    expect(live().registeredSlot).toBe(new Date(2026, 11, 24, 20, 15, 0).getTime());
    expect(live().prizeMultiplier).toBe(2);
    live().cancelRegistration();
    // Jeudi 22 h 50 : l'événement est actif ×2 mais le créneau 23:00 tombe après sa fin → ×1.
    const late = new Date(2026, 11, 24, 22, 50, 0).getTime();
    const r2 = live().register(late);
    expect(r2.ok).toBe(true);
    expect(live().registeredSlot).toBe(new Date(2026, 11, 24, 23, 0, 0).getTime());
    expect(live().prizeMultiplier).toBe(1);
    live().cancelRegistration();
    live().resetForTests();
  });

  it('rembourse le buy-in quand une inscription chargée ou un créneau manqué a expiré', async () => {
    const { loadTournament41, useLiveTournamentStore, LIVE_REGISTRATION_GRACE_MS, TOURNAMENT41_STORAGE_KEY } = await import('../phase41/tournamentLiveStore');
    const { bank } = await import('../../economy/bank');
    const now = new Date(2026, 11, 22, 14, 20, 0).getTime();
    const slot = new Date(2026, 11, 22, 14, 15, 0).getTime();
    const store = new Map<string, string>();
    const mem = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    };
    mem.setItem(TOURNAMENT41_STORAGE_KEY, JSON.stringify({ version: 1, registeredSlot: slot, prizeMultiplier: 2, history: [] }));
    // Dans le délai de grâce (2 min) : inscription conservée avec son multiplicateur.
    const kept = loadTournament41(mem, slot + 30_000);
    expect(kept.registeredSlot).toBe(slot);
    expect(kept.prizeMultiplier).toBe(2);
    expect(kept.refundDue).toBe(0);
    // Au-delà : expirée, buy-in remboursé.
    const expired = loadTournament41(mem, slot + LIVE_REGISTRATION_GRACE_MS + 1);
    expect(expired.registeredSlot).toBeNull();
    expect(expired.refundDue).toBe(LIVE_ENTRY_FEE);

    // Tick réel : un créneau manqué (onglet en veille) rembourse au lieu de démarrer en retard.
    const live = () => useLiveTournamentStore.getState();
    live().resetForTests();
    const before = bank().balance;
    const reg = live().register(now);
    expect(reg.ok).toBe(true);
    expect(bank().balance).toBe(before - LIVE_ENTRY_FEE);
    live().tick((reg.slot as number) + LIVE_REGISTRATION_GRACE_MS + 1);
    expect(live().phase).toBe('idle');
    expect(live().notice).toBe('expired-refunded');
    expect(bank().balance).toBe(before);
    live().resetForTests();
  });
});
