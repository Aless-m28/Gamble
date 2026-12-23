import { describe, expect, it } from 'vitest';
import {
  cancelTurfBet,
  computeTurfOdds,
  computeTurfProbabilities,
  createTurfMarket,
  createTurfRace,
  forecastKey,
  measureTurfRtp,
  oddsFromProbability,
  placeTurfBet,
  runTurfRace,
  scratchTurfRunner,
  settleTurfFinish,
  settleTurfRace,
  simulateTurfRace,
  startTurfRace,
  TURF_DISTANCE_METERS,
  TURF_HOUSE_EDGE,
  TURF_MIN_ODDS,
  TURF_RACE_SECONDS,
  TURF_RUNNERS,
  turfForecastShare,
  turfPlaceShare,
  turfWinShare,
  type TurfAttributes,
  type TurfOrder,
  type TurfRace,
  type TurfRunner,
  type TurfTicket,
} from '../turf/turf';

const runner = (id: number, attrs: Partial<TurfAttributes> = {}, partant = true): TurfRunner => ({
  id,
  name: `Cheval ${id}`,
  partant,
  attributes: { speed: 60, endurance: 60, form: 60, draw: id, ...attrs },
});

const race = (runners: TurfRunner[], id = 'test'): TurfRace => ({ id, runners });

const applyOrders = (balance: number, orders: readonly TurfOrder[]): number =>
  orders.reduce((b, o) => b + (o.kind === 'credit' ? o.amount : -o.amount), balance);

/** Course de test à 2 partants (pour les planchers de cote). */
const twoRunnerRace = (): TurfRace => race([runner(1, { draw: 1 }), runner(2, { draw: 2 })]);

/** Ticket de test pour les règlements directs (dead heat). */
const ticket = (
  type: TurfTicket['type'],
  runnerIds: number[],
  stake: number,
  odds: number,
  id = 1,
): TurfTicket => ({ id, raceId: 'test', type, runnerIds, stake, odds });

describe('Le Turf — course, attributs et probabilités', () => {
  it('crée 8 partants reproductibles avec attributs et cordes uniques', () => {
    const a = createTurfRace(123);
    const b = createTurfRace(123);
    const c = createTurfRace(124);
    expect(a.runners).toHaveLength(TURF_RUNNERS);
    expect(a).toEqual(b);
    expect(a.runners).not.toEqual(c.runners);
    expect(a.runners.map((r) => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(a.runners.map((r) => r.attributes.draw).sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(new Set(a.runners.map((r) => r.name)).size).toBe(8);
    for (const r of a.runners) {
      expect(r.partant).toBe(true);
      expect(r.attributes.speed).toBeGreaterThanOrEqual(40);
      expect(r.attributes.speed).toBeLessThanOrEqual(95);
      expect(r.attributes.endurance).toBeGreaterThanOrEqual(35);
      expect(r.attributes.endurance).toBeLessThanOrEqual(95);
      expect(r.attributes.form).toBeGreaterThanOrEqual(25);
      expect(r.attributes.form).toBeLessThanOrEqual(95);
    }

    const scratched = createTurfRace(123, { nonPartants: [2, 5] });
    expect(scratched.runners.filter((r) => !r.partant).map((r) => r.id)).toEqual([2, 5]);
    expect(scratched.runners[0]!.attributes).toEqual(a.runners[0]!.attributes);
  });

  it('probabilités de victoire, placé et couplé cohérentes (sommes et bornes)', () => {
    const r = createTurfRace(777);
    const probs = computeTurfProbabilities(r.runners);
    const ids = r.runners.map((x) => x.id);
    const sumWin = ids.reduce((s, id) => s + probs.win[id]!, 0);
    const sumPlace = ids.reduce((s, id) => s + probs.place[id]!, 0);
    const pairs: string[] = [];
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) pairs.push(forecastKey(ids[i]!, ids[j]!));
    }
    expect(Object.keys(probs.forecast)).toHaveLength(28);
    const sumForecast = pairs.reduce((s, key) => s + probs.forecast[key]!, 0);
    expect(sumWin).toBeCloseTo(1, 10);
    expect(sumPlace).toBeCloseTo(3, 10);
    expect(sumForecast).toBeCloseTo(1, 10);
    for (const id of ids) {
      expect(probs.win[id]!).toBeGreaterThan(0);
      expect(probs.place[id]!).toBeGreaterThanOrEqual(probs.win[id]!);
      expect(probs.place[id]!).toBeLessThanOrEqual(1);
    }

    // Un cheval plus rapide, plus endurant, en meilleure forme et mieux placé gagne plus souvent.
    const strong = race([
      runner(1, { speed: 95, endurance: 95, form: 95, draw: 1 }),
      runner(2, { speed: 30, endurance: 30, form: 30, draw: 8 }),
      runner(3, { speed: 50, endurance: 50, form: 50, draw: 4 }),
    ]);
    const p = computeTurfProbabilities(strong.runners);
    expect(p.win[1]!).toBeGreaterThan(p.win[3]!);
    expect(p.win[3]!).toBeGreaterThan(p.win[2]!);

    // Un non-partant est exclu des probabilités.
    const withScratch = createTurfRace(777, { nonPartants: [1, 4] });
    const p2 = computeTurfProbabilities(withScratch.runners);
    expect(p2.win[1]).toBeUndefined();
    expect(p2.win[4]).toBeUndefined();
    expect(Object.keys(p2.win)).toHaveLength(6);
    expect(Object.keys(p2.forecast)).toHaveLength(15);
    expect(Object.keys(p2.win).reduce((s, id) => s + p2.win[Number(id)]!, 0)).toBeCloseTo(1, 10);
  });

  it('cotes fixes : prélèvement de 15 %, cotes réduites et cotes minimales', () => {
    const r = createTurfRace(777);
    const probs = computeTurfProbabilities(r.runners);
    const odds = computeTurfOdds(r.runners);
    const round2 = (v: number) => Math.round(v * 100) / 100;
    for (const x of r.runners) {
      const id = x.id;
      expect(odds.win[id]).toBe(Math.max(TURF_MIN_ODDS.win, round2((1 - TURF_HOUSE_EDGE) / probs.win[id]!)));
      expect(odds.place[id]).toBe(Math.max(TURF_MIN_ODDS.place, round2((1 - TURF_HOUSE_EDGE) / probs.place[id]!)));
      expect(odds.place[id]!).toBeLessThanOrEqual(odds.win[id]!);
      expect(odds.place[id]!).toBeGreaterThanOrEqual(TURF_MIN_ODDS.place);
    }
    for (let i = 0; i < r.runners.length; i++) {
      for (let j = i + 1; j < r.runners.length; j++) {
        const a = r.runners[i]!.id;
        const b = r.runners[j]!.id;
        const key = forecastKey(a, b);
        expect(odds.forecast[key]).toBe(
          Math.max(TURF_MIN_ODDS.forecast, round2((1 - TURF_HOUSE_EDGE) / probs.forecast[key]!)),
        );
      }
    }

    // Cote minimale gagnant / placé : un favori écrasant.
    const dominant = race([
      runner(1, { speed: 100, endurance: 100, form: 100, draw: 1 }),
      ...Array.from({ length: 7 }, (_, i) => runner(i + 2, { speed: 0, endurance: 0, form: 0, draw: i + 2 })),
    ]);
    const domOdds = computeTurfOdds(dominant.runners);
    expect(domOdds.win[1]).toBe(TURF_MIN_ODDS.win);
    expect(domOdds.place[1]).toBe(TURF_MIN_ODDS.place);

    // Cote minimale couplé : avec 2 partants, la seule paire a une probabilité de 1.
    const two = computeTurfOdds(twoRunnerRace().runners);
    expect(two.forecast[forecastKey(1, 2)]).toBe(TURF_MIN_ODDS.forecast);

    // Même quand le plancher joue (favori écrasant), le livre reste à 85 % :
    // les autres cotes sont réduites dans la même proportion (aux arrondis près).
    const domProbs = computeTurfProbabilities(dominant.runners);
    const domBookWin =
      dominant.runners.reduce((s, x) => s + domProbs.win[x.id]! * domOdds.win[x.id]!, 0) / 8;
    const domBookPlace =
      dominant.runners.reduce((s, x) => s + domProbs.place[x.id]! * domOdds.place[x.id]!, 0) / 8;
    expect(domBookWin).toBeCloseTo(1 - TURF_HOUSE_EDGE, 2);
    expect(domBookPlace).toBeCloseTo(1 - TURF_HOUSE_EDGE, 2);

    expect(oddsFromProbability(0.999, 1.05)).toBe(1.05);
    expect(oddsFromProbability(0.5, 1.05)).toBe(1.7);
  });
});

describe('Le Turf — simulation de course', () => {
  it('simule 60 s par segments avec positions à chaque seconde', () => {
    const r = createTurfRace(2026);
    const result = simulateTurfRace(r.runners, 42);
    expect(result.distance).toBe(TURF_DISTANCE_METERS);
    expect(result.duration).toBe(TURF_RACE_SECONDS);
    expect(result.frames).toHaveLength(TURF_RACE_SECONDS + 1);
    expect(result.frames.map((f) => f.time)).toEqual(Array.from({ length: 61 }, (_, i) => i));
    expect(result.order).toHaveLength(8);
    expect(result.times).toHaveLength(8);
    expect(result.finish.flat()).toEqual(result.order);

    // Chaque image : 8 partants, rangs 1 à 8 uniques.
    for (const frame of result.frames) {
      expect(frame.positions).toHaveLength(8);
      expect(frame.positions.map((p) => p.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(new Set(frame.positions.map((p) => p.runnerId)).size).toBe(8);
      // Positions triées par distance décroissante.
      for (let i = 1; i < frame.positions.length; i++) {
        expect(frame.positions[i - 1]!.distance).toBeGreaterThanOrEqual(frame.positions[i]!.distance);
      }
    }
    expect(result.frames[0]!.positions.every((p) => p.distance === 0)).toBe(true);
    const last = result.frames[result.frames.length - 1]!;
    expect(last.positions.every((p) => p.distance === TURF_DISTANCE_METERS)).toBe(true);
    expect(last.positions.map((p) => p.runnerId)).toEqual(result.order);

    // Distance croissante pour chaque cheval, jamais au-delà de l'arrivée.
    for (const x of r.runners) {
      let prev = -1;
      for (const frame of result.frames) {
        const pos = frame.positions.find((p) => p.runnerId === x.id)!;
        expect(pos.distance).toBeGreaterThanOrEqual(prev);
        expect(pos.distance).toBeLessThanOrEqual(TURF_DISTANCE_METERS);
        prev = pos.distance;
      }
    }

    // Course d'environ 60 s à vitesse normale : arrivées entre 55 s et 60 s.
    for (const t of result.times) {
      expect(t.time).toBeGreaterThan(55);
      expect(t.time).toBeLessThanOrEqual(TURF_RACE_SECONDS);
      expect(t.distance).toBe(TURF_DISTANCE_METERS);
    }
    for (let i = 1; i < result.times.length; i++) {
      expect(result.times[i]!.time).toBeGreaterThanOrEqual(result.times[i - 1]!.time);
    }
  });

  it('rejeu déterministe : même graine → même course ; graine différente → autre course', () => {
    const r = createTurfRace(2026);
    const a = simulateTurfRace(r.runners, 42);
    const b = simulateTurfRace(r.runners, 42);
    const c = simulateTurfRace(r.runners, 43);
    expect(a).toEqual(b);
    expect(c.order).not.toEqual(a.order);

    // Les non-partants ne courent pas et n'apparaissent ni aux images ni à l'arrivée.
    const scratched = createTurfRace(2026, { nonPartants: [3, 6] });
    const d = simulateTurfRace(scratched.runners, 42);
    expect(d.order).toHaveLength(6);
    expect(d.finish.flat()).toHaveLength(6);
    expect(d.order).not.toContain(3);
    expect(d.order).not.toContain(6);
    for (const frame of d.frames) {
      expect(frame.positions).toHaveLength(6);
      expect(frame.positions.some((p) => p.runnerId === 3 || p.runnerId === 6)).toBe(false);
    }
    expect(() => simulateTurfRace([runner(1)], 1)).toThrow();
  });

  it('distribution des victoires conforme aux probabilités calculées (pas de résultat truqué)', () => {
    const r = createTurfRace(500);
    const probs = computeTurfProbabilities(r.runners);
    const trials = 4000;
    const wins: Record<number, number> = {};
    for (const x of r.runners) wins[x.id] = 0;
    for (let s = 1; s <= trials; s++) {
      const result = simulateTurfRace(r.runners, s * 7919);
      expect(result.order).toHaveLength(8);
      wins[result.finish[0]![0]!]! += 1;
    }
    for (const x of r.runners) {
      const expected = probs.win[x.id]! * trials;
      const sigma = Math.sqrt(trials * probs.win[x.id]! * (1 - probs.win[x.id]!));
      expect(Math.abs(wins[x.id]! - expected)).toBeLessThanOrEqual(4 * sigma + 1);
    }
  });
});

describe('Le Turf — paris, annulation et non-partants', () => {
  it('valide la mise, débite à la validation et fige la cote affichée', () => {
    const r = createTurfRace(2026);
    let market = createTurfMarket(r, 100);
    expect(market.phase).toBe('betting');
    expect(market.odds).toEqual(computeTurfOdds(r.runners));

    const winBet = placeTurfBet(market, { type: 'win', runnerId: 1, stake: 10 });
    expect(winBet.ok).toBe(true);
    if (!winBet.ok) return;
    expect(winBet.orders).toEqual([{ kind: 'debit', amount: 10, reason: 'bet', label: 'Turf · mise' }]);
    expect(winBet.market.balance).toBe(90);
    expect(winBet.ticket.odds).toBe(market.odds.win[1]);
    expect(winBet.ticket.stake).toBe(10);
    expect(winBet.ticket.raceId).toBe(r.id);
    market = winBet.market;

    const placeBet = placeTurfBet(market, { type: 'place', runnerId: 2, stake: 5 });
    expect(placeBet.ok).toBe(true);
    if (!placeBet.ok) return;
    expect(placeBet.ticket.odds).toBe(market.odds.place[2]);
    expect(placeBet.market.balance).toBe(85);
    market = placeBet.market;

    // Couplé : les deux identifiants sont triés, la cote est celle de la paire (même dans l'autre sens).
    const forecastBet = placeTurfBet(market, { type: 'forecast', runnerIds: [4, 3], stake: 20 });
    expect(forecastBet.ok).toBe(true);
    if (!forecastBet.ok) return;
    expect(forecastBet.ticket.runnerIds).toEqual([3, 4]);
    expect(forecastBet.ticket.odds).toBe(market.odds.forecast[forecastKey(3, 4)]);
    expect(forecastBet.market.balance).toBe(65);
    market = forecastBet.market;
    expect(market.tickets).toHaveLength(3);
    expect(market.tickets.map((t) => t.id)).toEqual([1, 2, 3]);

    // Mises invalides.
    for (const stake of [0, -10, 1.5, Number.NaN]) {
      const res = placeTurfBet(market, { type: 'win', runnerId: 1, stake });
      expect(res).toEqual({ ok: false, error: 'mise-invalide' });
    }
    // Solde insuffisant (solde miroir : 65 RC).
    expect(placeTurfBet(market, { type: 'win', runnerId: 1, stake: 66 })).toEqual({
      ok: false,
      error: 'solde-insuffisant',
    });
    // Cheval inconnu, non partant, paire répétée.
    expect(placeTurfBet(market, { type: 'win', runnerId: 99, stake: 5 })).toEqual({
      ok: false,
      error: 'cheval-inconnu',
    });
    expect(placeTurfBet(market, { type: 'forecast', runnerIds: [2, 2], stake: 5 })).toEqual({
      ok: false,
      error: 'cheval-repete',
    });
    const withScratch = createTurfRace(2026, { nonPartants: [8] });
    const scratchMarket = createTurfMarket(withScratch, 100);
    expect(placeTurfBet(scratchMarket, { type: 'place', runnerId: 8, stake: 5 })).toEqual({
      ok: false,
      error: 'cheval-non-partant',
    });
    expect(placeTurfBet(scratchMarket, { type: 'forecast', runnerIds: [1, 8], stake: 5 })).toEqual({
      ok: false,
      error: 'cheval-non-partant',
    });
    expect(scratchMarket.odds.win[8]).toBeUndefined();
    expect(scratchMarket.balance).toBe(100);
  });

  it('annule un pari avant le départ seulement, puis refuse paris et annulations', () => {
    const r = createTurfRace(2026);
    const market = createTurfMarket(r, 100);
    const bet = placeTurfBet(market, { type: 'win', runnerId: 1, stake: 25 });
    expect(bet.ok).toBe(true);
    if (!bet.ok) return;

    const cancelled = cancelTurfBet(bet.market, bet.ticket.id);
    expect(cancelled.ok).toBe(true);
    if (!cancelled.ok) return;
    expect(cancelled.orders).toEqual([
      { kind: 'credit', amount: 25, reason: 'cancel', label: 'Turf · annulation pari' },
    ]);
    expect(cancelled.market.balance).toBe(100);
    expect(cancelled.market.tickets).toHaveLength(0);

    expect(cancelTurfBet(cancelled.market, 999)).toEqual({ ok: false, error: 'pari-inconnu' });

    // Un pari est repris, puis le départ est donné.
    const kept = placeTurfBet(cancelled.market, { type: 'place', runnerId: 2, stake: 10 });
    expect(kept.ok).toBe(true);
    if (!kept.ok) return;
    const started = startTurfRace(kept.market, 42);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.market.phase).toBe('running');
    expect(started.market.result).toEqual(started.result);

    // Après le départ : ni pari ni annulation.
    expect(placeTurfBet(started.market, { type: 'win', runnerId: 1, stake: 5 })).toEqual({
      ok: false,
      error: 'course-fermee',
    });
    expect(cancelTurfBet(started.market, kept.ticket.id)).toEqual({ ok: false, error: 'course-fermee' });

    const settled = settleTurfRace(started.market);
    expect(settled.ok).toBe(true);
    if (!settled.ok) return;
    expect(settled.market.phase).toBe('settled');
    expect(settled.market.tickets).toHaveLength(0);
    expect(placeTurfBet(settled.market, { type: 'win', runnerId: 1, stake: 5 })).toEqual({
      ok: false,
      error: 'course-fermee',
    });
    expect(cancelTurfBet(settled.market, 1)).toEqual({ ok: false, error: 'course-fermee' });
  });

  it('paie à l’arrivée : gagnant, placé et couplé gagnant dans le désordre', () => {
    const r = createTurfRace(2026);
    const start = createTurfMarket(r, 1000);
    // On parie d'abord à l'aveugle sur les cotes, puis on choisit les gagnants d'après le résultat simulé.
    const first = simulateTurfRace(r.runners, 42);
    const first2 = first.order[0]!;
    const second = first.order[1]!;
    const third = first.order[2]!;
    const last = first.order[7]!;

    // Couplé joué dans l'ordre inverse de l'arrivée : le désordre doit payer.
    const bets: Array<Parameters<typeof placeTurfBet>[1]> = [
      { type: 'win', runnerId: first2, stake: 10 },
      { type: 'place', runnerId: third, stake: 20 },
      { type: 'forecast', runnerIds: [second, first2], stake: 30 },
      { type: 'win', runnerId: last, stake: 5 },
      { type: 'place', runnerId: last, stake: 5 },
      { type: 'forecast', runnerIds: [first2, last], stake: 5 },
    ];
    let market = start;
    const tickets: TurfTicket[] = [];
    const debitOrders: TurfOrder[] = [];
    for (const b of bets) {
      const res = placeTurfBet(market, b);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      tickets.push(res.ticket);
      debitOrders.push(...res.orders);
      market = res.market;
    }
    expect(market.balance).toBe(1000 - 75);
    const callerBalanceAfterBets = applyOrders(1000, debitOrders);
    expect(callerBalanceAfterBets).toBe(market.balance);

    const run = runTurfRace(market, 42);
    expect(run.ok).toBe(true);
    if (!run.ok) return;
    expect(run.result).toEqual(first);
    expect(run.market.phase).toBe('settled');
    expect(run.market.result).toEqual(first);

    // Trois gagnants (gagnant, placé, couplé désordre), trois perdants sans crédit.
    const returns = run.settlements.map((s) => s.returned);
    expect(returns[0]).toBe(Math.round(10 * tickets[0]!.odds));
    expect(returns[1]).toBe(Math.round(20 * tickets[1]!.odds));
    expect(returns[2]).toBe(Math.round(30 * tickets[2]!.odds));
    expect(returns[3]).toBe(0);
    expect(returns[4]).toBe(0);
    expect(returns[5]).toBe(0);
    expect(run.settlements.map((s) => s.won)).toEqual([true, true, true, false, false, false]);
    expect(run.totalReturned).toBe(returns[0]! + returns[1]! + returns[2]!);
    expect(run.orders).toHaveLength(3);
    expect(run.orders.every((o) => o.kind === 'credit' && o.reason === 'payout')).toBe(true);
    expect(run.orders.reduce((sum, o) => sum + o.amount, 0)).toBe(run.totalReturned);

    // Le solde miroir du moteur suit exactement les ordres appliqués par l'appelant.
    const finalCallerBalance = applyOrders(callerBalanceAfterBets, run.orders);
    expect(run.market.balance).toBe(finalCallerBalance);
    expect(run.market.balance).toBe(1000 - 75 + run.totalReturned);
  });

  it('non-partant : rembourse les paris concernés, recalcule les cotes et garde les cotes fixes', () => {
    const r = createTurfRace(2026);
    let market = createTurfMarket(r, 100);
    const oddsBefore = market.odds.win[1]!;

    const onTwo = placeTurfBet(market, { type: 'win', runnerId: 2, stake: 10 });
    expect(onTwo.ok).toBe(true);
    if (!onTwo.ok) return;
    market = onTwo.market;
    const couple = placeTurfBet(market, { type: 'forecast', runnerIds: [2, 5], stake: 20 });
    expect(couple.ok).toBe(true);
    if (!couple.ok) return;
    market = couple.market;
    const onOne = placeTurfBet(market, { type: 'win', runnerId: 1, stake: 10 });
    expect(onOne.ok).toBe(true);
    if (!onOne.ok) return;
    market = onOne.market;
    expect(market.balance).toBe(60);

    const scratched = scratchTurfRunner(market, 2);
    expect(scratched.ok).toBe(true);
    if (!scratched.ok) return;
    // Remboursement agrégé des deux paris touchés (10 + 20).
    expect(scratched.orders).toEqual([
      { kind: 'credit', amount: 30, reason: 'non-partant', label: 'Turf · remboursement non-partant' },
    ]);
    market = scratched.market;
    expect(market.balance).toBe(90);
    expect(market.race.runners.find((x) => x.id === 2)!.partant).toBe(false);
    expect(market.tickets).toHaveLength(1);
    expect(market.tickets[0]!.id).toBe(onOne.ticket.id);
    // Cote fixe du ticket conservé, cote des partants restants recalculée sans le non-partant.
    expect(market.tickets[0]!.odds).toBe(onOne.ticket.odds);
    expect(market.odds.win[2]).toBeUndefined();
    expect(market.odds.win[1]).not.toBe(oddsBefore);
    expect(market.odds).toEqual(computeTurfOdds(market.race.runners));

    // Nouvelles mises sur le non-partant refusées ; double retrait refusé.
    expect(placeTurfBet(market, { type: 'win', runnerId: 2, stake: 5 })).toEqual({
      ok: false,
      error: 'cheval-non-partant',
    });
    expect(scratchTurfRunner(market, 2)).toEqual({ ok: false, error: 'cheval-non-partant' });
    expect(scratchTurfRunner(market, 99)).toEqual({ ok: false, error: 'cheval-inconnu' });

    // La course se joue à 7 partants ; le ticket sur le 1 est payé selon le résultat réel.
    const started = startTurfRace(market, 42);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.result.order).toHaveLength(7);
    expect(started.result.order).not.toContain(2);
    expect(scratchTurfRunner(started.market, 3)).toEqual({ ok: false, error: 'course-fermee' });
    const settled = settleTurfRace(started.market);
    expect(settled.ok).toBe(true);
    if (!settled.ok) return;
    const expected = started.result.finish[0]!.includes(1) ? Math.round(onOne.ticket.stake * onOne.ticket.odds) : 0;
    expect(settled.totalReturned).toBe(expected);
    expect(settled.market.balance).toBe(90 + expected);

    // Impossible de retirer un cheval s'il ne resterait qu'un partant.
    const two = createTurfMarket(twoRunnerRace(), 50);
    expect(scratchTurfRunner(two, 1)).toEqual({ ok: false, error: 'trop-peu-de-partants' });
  });
});

describe('Le Turf — arrivée à égalité (dead heat)', () => {
  it('partage le gagnant entre les chevaux à égalité', () => {
    const finish = [[2, 5], [1], [3, 4], [6], [7], [8]];
    expect(turfWinShare(2, finish)).toBe(0.5);
    expect(turfWinShare(5, finish)).toBe(0.5);
    expect(turfWinShare(1, finish)).toBe(0);
    expect(turfWinShare(8, finish)).toBe(0);

    // Deux chevaux à égalité : la moitié de la mise est payée à la cote pleine, l'autre est perdue.
    const s = settleTurfFinish([ticket('win', [2], 10, 5, 1), ticket('win', [1], 10, 5, 2)], finish);
    expect(s.settlements[0]!.share).toBe(0.5);
    expect(s.settlements[0]!.returned).toBe(25);
    expect(s.settlements[0]!.won).toBe(true);
    expect(s.settlements[1]!.returned).toBe(0);
    expect(s.settlements[1]!.won).toBe(false);
    expect(s.totalReturned).toBe(25);
    expect(s.orders).toHaveLength(1);
  });

  it('partage les places : égalité pour la 2e place puis égalité à la 3e place', () => {
    const finish = [[1], [2, 3], [4, 5], [6], [7], [8]];
    // 1er : 1 place ; 2e à égalité (2 chevaux) : 1 place restante sur 2 → 1 place chacun ;
    // 3e à égalité (2 chevaux) : places épuisées → 0.
    expect(turfPlaceShare(1, finish)).toBe(1);
    expect(turfPlaceShare(2, finish)).toBe(1);
    expect(turfPlaceShare(3, finish)).toBe(1);
    expect(turfPlaceShare(4, finish)).toBe(0);

    const finishThird = [[1], [2], [3, 4], [5], [6], [7], [8]];
    expect(turfPlaceShare(1, finishThird)).toBe(1);
    expect(turfPlaceShare(2, finishThird)).toBe(1);
    // 3e à égalité entre 2 chevaux : une seule place reste → part 1/2 chacun.
    expect(turfPlaceShare(3, finishThird)).toBe(0.5);
    expect(turfPlaceShare(4, finishThird)).toBe(0.5);
    expect(turfPlaceShare(5, finishThird)).toBe(0);

    const s = settleTurfFinish([ticket('place', [3], 10, 4, 1), ticket('place', [5], 10, 4, 2)], finishThird);
    expect(s.settlements[0]!.returned).toBe(20);
    expect(s.settlements[1]!.returned).toBe(0);
    expect(s.totalReturned).toBe(20);
  });

  it('couplé gagnant : égalités pour la 1re place ou pour la 2e place', () => {
    // Deux chevaux à égalité pour la 1re place : la paire est payée en entier.
    const twoWay = [[2, 5], [1], [3], [4], [6], [7], [8]];
    expect(turfForecastShare([2, 5], twoWay)).toBe(1);
    expect(turfForecastShare([2, 1], twoWay)).toBe(0);

    // Trois chevaux à égalité pour la 1re place : chaque paire reçoit 1/3.
    const threeWay = [[1, 2, 3], [4], [5], [6], [7], [8]];
    expect(turfForecastShare([1, 2], threeWay)).toBeCloseTo(1 / 3, 12);
    expect(turfForecastShare([2, 3], threeWay)).toBeCloseTo(1 / 3, 12);
    expect(turfForecastShare([1, 4], threeWay)).toBe(0);

    // Un seul gagnant, deux chevaux à égalité pour la 2e place : chaque paire avec le gagnant reçoit 1/2.
    const secondTie = [[1], [2, 3], [4], [5], [6], [7], [8]];
    expect(turfForecastShare([1, 2], secondTie)).toBe(0.5);
    expect(turfForecastShare([2, 1], secondTie)).toBe(0.5);
    expect(turfForecastShare([1, 4], secondTie)).toBe(0);
    expect(turfForecastShare([2, 3], secondTie)).toBe(0);

    const s = settleTurfFinish([ticket('forecast', [1, 3], 30, 6, 1)], secondTie);
    expect(s.settlements[0]!.returned).toBe(Math.round(30 * 6 * 0.5));
    expect(s.totalReturned).toBe(90);
  });
});

describe('Le Turf — RTP mesuré', () => {
  it('20 000 courses : gagnant, placé et couplé autour de 85 %', () => {
    const r = measureTurfRtp(4904, 20_000);
    expect(r.races).toBe(20_000);
    expect(r.win.bets).toBe(20_000 * 8);
    expect(r.place.bets).toBe(20_000 * 8);
    expect(r.forecast.bets).toBe(20_000 * 28);

    // RTP attendu du livre : exactement 85 % (prélèvement global de 15 %).
    expect(r.theoretical.win).toBeGreaterThan(84.98);
    expect(r.theoretical.win).toBeLessThan(85.02);
    expect(r.theoretical.place).toBeGreaterThan(84.98);
    expect(r.theoretical.place).toBeLessThan(85.02);
    expect(r.theoretical.forecast).toBeGreaterThan(84.98);
    expect(r.theoretical.forecast).toBeLessThan(85.02);

    // RTP mesuré sur les courses simulées : cible 85 %. Le bruit de Monte-Carlo sur
    // 20 000 courses est plus fort sur le couplé (gros rapports des paires d'outsiders).
    expect(r.win.rtp).toBeGreaterThan(84.0);
    expect(r.win.rtp).toBeLessThan(86.0);
    expect(r.place.rtp).toBeGreaterThan(84.0);
    expect(r.place.rtp).toBeLessThan(86.0);
    expect(r.forecast.rtp).toBeGreaterThan(83.5);
    expect(r.forecast.rtp).toBeLessThan(87.0);
    // eslint-disable-next-line no-console
    console.info(
      `[turf] RTP 20 000 courses — gagnant ${r.win.rtp.toFixed(2)} % (livre ${r.theoretical.win.toFixed(2)} %) · placé ${r.place.rtp.toFixed(2)} % (livre ${r.theoretical.place.toFixed(2)} %) · couplé gagnant désordre ${r.forecast.rtp.toFixed(2)} % (livre ${r.theoretical.forecast.toFixed(2)} %)`,
    );
  }, 60_000);
});
