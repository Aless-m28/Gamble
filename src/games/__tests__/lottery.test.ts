import { describe, expect, it } from 'vitest';
import {
  buyTicket,
  countMatches,
  drawIdFor,
  freshLottery,
  LOTTERY_DRAW_PERIOD_MS,
  LOTTERY_PRIZES,
  LOTTERY_TICKET_PRICE,
  lotteryAutoPicks,
  lotteryDraw,
  lotteryPrize,
  nextDrawAt,
  normalizePicks,
  resolveLotteryTickets,
  sanitizeLottery,
} from '../lottery';

const T0 = 1_700_000_000_000;
const BOUNDARY = drawIdFor(T0) * LOTTERY_DRAW_PERIOD_MS;

describe('loterie virtuelle', () => {
  it('tirage déterministe : 5 numéros distincts triés entre 1 et 49, identique pour une même borne', () => {
    const a = lotteryDraw(42);
    const b = lotteryDraw(42);
    expect(a).toEqual(b);
    expect(a).toHaveLength(5);
    expect(new Set(a).size).toBe(5);
    for (const n of a) {
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(49);
    }
    expect([...a].sort((x, y) => x - y)).toEqual(a);
    expect(lotteryDraw(43)).not.toEqual(a);
  });

  it('bornes de tirage toutes les 5 minutes', () => {
    expect(LOTTERY_DRAW_PERIOD_MS).toBe(300_000);
    expect(drawIdFor(BOUNDARY)).toBe(drawIdFor(BOUNDARY + 1));
    expect(drawIdFor(BOUNDARY - 1)).toBe(drawIdFor(BOUNDARY) - 1);
    expect(nextDrawAt(BOUNDARY)).toBe(BOUNDARY + LOTTERY_DRAW_PERIOD_MS);
    expect(nextDrawAt(BOUNDARY + 10)).toBe(BOUNDARY + LOTTERY_DRAW_PERIOD_MS);
  });

  it('valide la grille (5 numéros distincts de 1 à 49)', () => {
    expect(normalizePicks([5, 3, 1, 49, 10])).toEqual([1, 3, 5, 10, 49]);
    expect(normalizePicks([1, 2, 3, 4])).toBeNull();
    expect(normalizePicks([1, 2, 3, 4, 50])).toBeNull();
    expect(normalizePicks([1, 1, 2, 3, 4])).toBeNull();
    const auto = lotteryAutoPicks(() => 0.37);
    expect(auto).toHaveLength(5);
    expect(new Set(auto).size).toBe(5);
  });

  it('achète un billet à 20 RC pour le prochain tirage, refuse une grille invalide', () => {
    const state = freshLottery(BOUNDARY + 1000);
    expect(buyTicket(state, [1, 2, 3, 4], BOUNDARY + 1000)).toMatchObject({ ok: false });
    const res = buyTicket(state, [10, 20, 30, 40, 49], BOUNDARY + 1000);
    if (!res.ok) throw new Error('achat refusé');
    expect(res.ticket.price).toBe(LOTTERY_TICKET_PRICE);
    expect(res.ticket.drawId).toBe(drawIdFor(BOUNDARY + 1000) + 1);
    expect(res.ticket.picks).toEqual([10, 20, 30, 40, 49]);
    expect(res.state.tickets).toHaveLength(1);
  });

  it('résout un billet après la borne : gain exact selon les numéros trouvés, pas de double paiement', () => {
    const drawId = drawIdFor(T0) + 1;
    const winning = lotteryDraw(drawId);
    const state = freshLottery(T0);
    const res = buyTicket(state, winning, T0);
    if (!res.ok) throw new Error('achat refusé');
    const loses = buyTicket(res.state, [1, 2, 3, 4, 5], T0);
    if (!loses.ok) throw new Error('achat refusé');
    const now = drawId * LOTTERY_DRAW_PERIOD_MS + 1;
    const out = resolveLotteryTickets(loses.state, now);
    expect(out.resolved).toHaveLength(2);
    expect(out.totalPrize).toBe(LOTTERY_PRIZES[5]);
    const winner = out.state.tickets.find((t) => t.picks.join() === winning.join())!;
    expect(winner.matches).toBe(5);
    expect(winner.prize).toBe(100000);
    const again = resolveLotteryTickets(out.state, now + 1000);
    expect(again.resolved).toHaveLength(0);
    expect(again.totalPrize).toBe(0);
  });

  it('barème des gains : 3 → 50, 4 → 1 000, 5 → 100 000, sinon 0', () => {
    expect(lotteryPrize(3)).toBe(50);
    expect(lotteryPrize(4)).toBe(1000);
    expect(lotteryPrize(5)).toBe(100000);
    expect(lotteryPrize(0)).toBe(0);
    expect(lotteryPrize(2)).toBe(0);
    expect(countMatches([1, 2, 3, 4, 5], [5, 4, 3, 10, 20])).toBe(3);
  });

  it('assainit un état localStorage absent ou corrompu', () => {
    const base = sanitizeLottery(null, T0);
    expect(base.tickets).toEqual([]);
    expect(base.lastResolvedDraw).toBe(drawIdFor(T0));
    const dirty = sanitizeLottery({ tickets: [{ drawId: 4, picks: [1, 2, 3] }, { drawId: 5, picks: [1, 2, 3, 4, 5] }], seq: -3 }, T0);
    expect(dirty.tickets).toHaveLength(1);
    expect(dirty.seq).toBe(0);
    // Un billet acheté pour le prochain tirage n'est pas résolu avant la borne.
    const state = freshLottery(T0);
    const bought = buyTicket(state, [1, 2, 3, 4, 5], T0);
    if (!bought.ok) throw new Error('achat refusé');
    expect(resolveLotteryTickets(bought.state, T0 + 1000).resolved).toHaveLength(0);
  });
});
