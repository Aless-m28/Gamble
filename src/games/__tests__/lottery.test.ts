import { describe, expect, it } from 'vitest';
import {
  autoPickNumbers,
  isValidLotteryPick,
  loadLotteryTickets,
  lotteryDrawId,
  lotteryDrawNumbers,
  lotteryHits,
  lotteryNextDrawAt,
  lotteryPrize,
  makeTicket,
  resolveLottery,
  saveLotteryTickets,
  sanitizeLotteryTickets,
  LOTTERY_INTERVAL_MS,
  LOTTERY_PRICE,
} from '../lottery';
import type { StorageLike } from '../../economy/walletPersistence';

function memoryStorage(): StorageLike & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: (k) => (k in data ? data[k]! : null),
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe('Loterie virtuelle — moteur', () => {
  it('découpage du temps : tirages toutes les 5 minutes', () => {
    expect(LOTTERY_INTERVAL_MS).toBe(300_000);
    expect(lotteryDrawId(0)).toBe(0);
    expect(lotteryDrawId(299_999)).toBe(0);
    expect(lotteryDrawId(300_000)).toBe(1);
    expect(lotteryNextDrawAt(0)).toBe(300_000);
    expect(lotteryNextDrawAt(299_999)).toBe(300_000);
    expect(lotteryNextDrawAt(300_000)).toBe(600_000);
  });

  it('tirage déterministe : 5 numéros distincts triés entre 1 et 49', () => {
    for (const id of [0, 1, 2, 500, 999999]) {
      const draw = lotteryDrawNumbers(id);
      expect(draw).toHaveLength(5);
      expect(new Set(draw).size).toBe(5);
      expect(draw.every((n) => Number.isInteger(n) && n >= 1 && n <= 49)).toBe(true);
      expect([...draw].sort((a, b) => a - b)).toEqual(draw);
    }
    expect(lotteryDrawNumbers(42)).toEqual(lotteryDrawNumbers(42));
    expect(lotteryDrawNumbers(42)).not.toEqual(lotteryDrawNumbers(43));
  });

  it('sélection automatique valide et sans doublon', () => {
    for (let s = 0; s < 50; s++) {
      const nums = autoPickNumbers(s * 7919);
      expect(isValidLotteryPick(nums)).toBe(true);
    }
  });

  it('validation d’une sélection : 5 numéros distincts entre 1 et 49', () => {
    expect(isValidLotteryPick([1, 2, 3, 4, 5])).toBe(true);
    expect(isValidLotteryPick([1, 2, 3, 4])).toBe(false);
    expect(isValidLotteryPick([1, 2, 3, 4, 4])).toBe(false);
    expect(isValidLotteryPick([0, 2, 3, 4, 5])).toBe(false);
    expect(isValidLotteryPick([1, 2, 3, 4, 50])).toBe(false);
    expect(isValidLotteryPick([1.5, 2, 3, 4, 5])).toBe(false);
  });

  it('gains fixes : 3 → 500, 4 → 25 000, 5 → 9 000 000, sinon 0', () => {
    expect(lotteryPrize(0)).toBe(0);
    expect(lotteryPrize(2)).toBe(0);
    expect(lotteryPrize(3)).toBe(500);
    expect(lotteryPrize(4)).toBe(25000);
    expect(lotteryPrize(5)).toBe(9000000);
  });

  it('un billet se règle uniquement après son tirage, avec le bon gain', () => {
    const drawId = 10;
    const dueAt = (drawId + 1) * LOTTERY_INTERVAL_MS;
    const draw = lotteryDrawNumbers(drawId);
    const winning = makeTicket(drawId, draw, false, 1000, 1);
    const three = makeTicket(drawId, [draw[0]!, draw[1]!, draw[2]!, 49, 48].filter((v, i, a) => a.indexOf(v) === i), false, 1000, 2);
    const tickets = [winning, three];

    const before = resolveLottery(tickets, dueAt - 1);
    expect(before.resolved).toHaveLength(0);
    expect(before.tickets.every((t) => !t.resolved)).toBe(true);

    const after = resolveLottery(tickets, dueAt);
    expect(after.resolved).toHaveLength(2);
    const win = after.tickets[0]!;
    expect(win.resolved).toBe(true);
    expect(win.drawNumbers).toEqual(draw);
    expect(win.hits).toBe(5);
    expect(win.prize).toBe(9000000);
    const expectedHits = lotteryHits(three.numbers, draw);
    expect(after.tickets[1]!.hits).toBe(expectedHits);
    expect(after.tickets[1]!.prize).toBe(lotteryPrize(expectedHits));
    expect(after.tickets[1]!.prize).toBe(three.numbers.filter((n) => draw.includes(n)).length >= 3 ? after.tickets[1]!.prize : 0);
    expect(resolveLottery(after.tickets, dueAt + 5000).resolved).toHaveLength(0);
  });

  it('un billet perdant est réglé avec un gain nul', () => {
    const drawId = 3;
    const draw = lotteryDrawNumbers(drawId);
    const miss = [1, 2, 3, 4, 5].filter((n) => !draw.includes(n));
    while (miss.length < 5) miss.push(miss[miss.length - 1]! + 10);
    const losing = makeTicket(drawId, miss.slice(0, 5), true, 0, 3);
    const res = resolveLottery([losing], (drawId + 1) * LOTTERY_INTERVAL_MS);
    expect(res.resolved[0]!.prize).toBe(0);
    expect(res.tickets[0]!.resolved).toBe(true);
  });

  it('nettoyage des données stockées : billets invalides écartés', () => {
    const drawId = 2;
    const ticket = makeTicket(drawId, [1, 2, 3, 4, 5], false, 0, 9);
    const raw = sanitizeLotteryTickets([
      ticket,
      { id: 'bad', numbers: [1, 1, 2, 3, 4], drawId },
      { id: 'bad2', numbers: [1, 2, 3] },
      null,
      'x',
      { ...ticket, id: 'ok2', resolved: true, drawNumbers: [1, 2, 3, 40, 41], hits: 3, prize: 50, resolvedAt: 999 },
    ]);
    expect(raw.map((t) => t.id)).toContain(ticket.id);
    expect(raw.map((t) => t.id)).toContain('ok2');
    expect(raw.some((t) => t.id === 'bad' || t.id === 'bad2')).toBe(false);
    expect(raw.every((t) => t.id !== 'ok2' || t.prize === 50)).toBe(true);
  });

  it('sauvegarde et rechargement localStorage', () => {
    const storage = memoryStorage();
    const ticket = makeTicket(5, [3, 7, 11, 20, 49], false, 1234, 1);
    saveLotteryTickets(storage, [ticket]);
    const loaded = loadLotteryTickets(storage);
    expect(loaded).toHaveLength(1);
    expect(loaded[0]!.numbers).toEqual([3, 7, 11, 20, 49]);
    expect(loaded[0]!.price).toBe(LOTTERY_PRICE);
    expect(loadLotteryTickets(null)).toEqual([]);
  });

  it('prix du billet et gain net cohérents', () => {
    const t = makeTicket(1, [1, 2, 3, 4, 5], false, 0, 1);
    expect(t.price).toBe(20);
    expect(t.resolved).toBe(false);
    expect(t.prize).toBe(0);
  });
});
