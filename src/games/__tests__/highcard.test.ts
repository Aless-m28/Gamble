import { describe, expect, it } from 'vitest';
import { cardLabel, compareHighCard, dealHighCard, rankLabel, resolveHighCard } from '../highcard';

describe('High Card', () => {
  it('tire deux cartes valides et distinctes', () => {
    const seq = [0, 0, 0.9999, 0.9999];
    let i = 0;
    const { player, dealer } = dealHighCard(() => seq[Math.min(i++, seq.length - 1)]!);
    expect(player).toEqual({ rank: 2, suit: '♠' });
    expect(dealer.rank).toBeGreaterThanOrEqual(2);
    expect(dealer.rank).toBeLessThanOrEqual(14);
    expect(`${dealer.rank}${dealer.suit}`).not.toBe(`${player.rank}${player.suit}`);
  });

  it('compare les rangs, As fort, égalité = push quelle que soit la couleur', () => {
    expect(compareHighCard({ rank: 14, suit: '♠' }, { rank: 13, suit: '♥' })).toBe('win');
    expect(compareHighCard({ rank: 2, suit: '♣' }, { rank: 10, suit: '♦' })).toBe('lose');
    expect(compareHighCard({ rank: 9, suit: '♠' }, { rank: 9, suit: '♥' })).toBe('push');
  });

  it('règle les paiements : victoire 1:1, égalité remboursée, défaite perdue', () => {
    const win = resolveHighCard(50, { rank: 12, suit: '♥' }, { rank: 10, suit: '♠' });
    expect(win).toMatchObject({ result: 'win', staked: 50, returned: 100, net: 50 });
    const push = resolveHighCard(50, { rank: 8, suit: '♥' }, { rank: 8, suit: '♠' });
    expect(push).toMatchObject({ result: 'push', returned: 50, net: 0 });
    const lose = resolveHighCard(50, { rank: 5, suit: '♥' }, { rank: 6, suit: '♠' });
    expect(lose).toMatchObject({ result: 'lose', returned: 0, net: -50 });
    expect(resolveHighCard(-20, { rank: 14, suit: '♠' }, { rank: 2, suit: '♠' }).staked).toBe(0);
  });

  it('formate les cartes (figures et As)', () => {
    expect(rankLabel(11)).toBe('V');
    expect(rankLabel(12)).toBe('D');
    expect(rankLabel(13)).toBe('R');
    expect(rankLabel(14)).toBe('A');
    expect(cardLabel({ rank: 14, suit: '♠' })).toBe('A♠');
    expect(cardLabel({ rank: 7, suit: '♦' })).toBe('7♦');
  });
});
