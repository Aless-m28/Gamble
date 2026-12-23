import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRINK_PRICE, useGameStore } from '../store';
import { BAR_DRINKS, DEFAULT_DRINK_ID, barDrink } from '../barDrinks';
import { SUNBED_SPOTS } from '../seatSpots';
import { useWallet } from '../../economy/walletStore';

// Heure fixe hors Happy Hour (pause du cycle des Soirées du Cercle) : la carte des
// boissons garde ses prix normaux dans ces tests historiques.
const FIXED_PAUSE = new Date(2026, 5, 15, 12, 15, 0).getTime();

function resetSeat(balance = 500): void {
  useWallet.setState({ balance });
  useGameStore.setState({
    screen: 'playing',
    panel: null,
    paused: false,
    seat: null,
    seatSpot: 1,
    poolRelax: false,
    barDrinks: 0,
    barGiftDrinks: 0,
    drinkXpBuff: null,
    seatMessage: null,
    bank: false,
    phase4: null,
    p12: null,
    astral: null,
    fortuneWheel: false,
    p29: null,
    quiz: false,
    bjSwitch: false,
    auction: false,
    cascades: false,
    baccaratRoyal: false,
  });
}

describe('Chantier habitable — carte des boissons et transats', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(FIXED_PAUSE);
    resetSeat();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('la carte propose 4 à 6 boissons, chacune avec un prix et un effet temporaire léger', () => {
    expect(BAR_DRINKS.length).toBeGreaterThanOrEqual(4);
    expect(BAR_DRINKS.length).toBeLessThanOrEqual(6);
    expect(barDrink(DEFAULT_DRINK_ID).price).toBe(DRINK_PRICE);
    for (const d of BAR_DRINKS) {
      expect(d.price).toBeGreaterThan(0);
      expect(d.name.length).toBeGreaterThan(0);
      expect(d.effectLabel.length).toBeGreaterThan(0);
      if (d.effect.kind === 'xp') {
        expect(d.effect.percent).toBeGreaterThan(0);
        expect(d.effect.minutes).toBeGreaterThanOrEqual(1);
        expect(d.effect.minutes).toBeLessThanOrEqual(15);
      }
    }
    // Les effets ne touchent que l'XP de carrière ou un verre offert : aucun ne modifie les jeux.
    expect(BAR_DRINKS.every((d) => d.effect.kind === 'xp' || d.effect.kind === 'gift')).toBe(true);
  });

  it('commander une boisson débite son prix exact et active son bonus d’XP temporaire', () => {
    useGameStore.getState().sitAtBar(0);
    expect(useGameStore.getState().seatSpot).toBe(0);
    const mocktail = barDrink('mocktail');
    const ok = useGameStore.getState().orderDrink('mocktail');
    expect(ok).toBe(true);
    expect(useWallet.getState().balance).toBe(500 - mocktail.price);
    expect(useGameStore.getState().barDrinks).toBe(1);
    const buff = useGameStore.getState().drinkXpBuff;
    expect(buff?.percent).toBe(50);
    expect(buff?.drinkName).toBe('Mocktail Lagon');
    expect(buff!.until).toBeGreaterThan(Date.now());
    expect(useGameStore.getState().seatMessage).toContain('XP de carrière +50 %');
    // Le bonus s'applique à l'XP gagnée tant qu'il est actif, puis expire.
    const res = useGameStore.getState().applyDrinkXp(100, buff!.until - 1000);
    expect(res).toEqual({ bonus: 50, percent: 50, drinkName: 'Mocktail Lagon' });
    expect(useGameStore.getState().applyDrinkXp(100, buff!.until + 1)).toBeNull();
    expect(useGameStore.getState().drinkXpBuff).toBeNull();
  });

  it('la coupe de champagne offre un verre au client voisin et refuse un solde insuffisant', () => {
    useGameStore.getState().sitAtBar(1);
    expect(useGameStore.getState().orderDrink('champagne')).toBe(true);
    expect(useGameStore.getState().barGiftDrinks).toBe(1);
    expect(useGameStore.getState().seatMessage).toContain('client voisin');
    expect(useWallet.getState().balance).toBe(500 - 45);
    useWallet.setState({ balance: 5 });
    const before = useWallet.getState().balance;
    expect(useGameStore.getState().orderDrink('cocktail')).toBe(false);
    expect(useWallet.getState().balance).toBe(before);
    expect(useGameStore.getState().seatMessage).toContain('Solde insuffisant');
  });

  it('transat : s’allonger, changer de transat, se relever', () => {
    const s = useGameStore.getState();
    s.sitAtSunbed(99);
    expect(useGameStore.getState().seat).toBe('sunbed');
    expect(useGameStore.getState().seatSpot).toBe(SUNBED_SPOTS.length - 1);
    useGameStore.getState().nextSunbed();
    expect(useGameStore.getState().seatSpot).toBe(0);
    expect(useGameStore.getState().seat).toBe('sunbed');
    useGameStore.getState().nextSunbed();
    expect(useGameStore.getState().seatSpot).toBe(1);
    useGameStore.getState().leaveSeat();
    expect(useGameStore.getState().seat).toBeNull();
    expect(useGameStore.getState().seatMessage).toBeNull();
    // Sans siège, « transat suivant » ne fait rien.
    useGameStore.setState({ seatSpot: 1 });
    useGameStore.getState().nextSunbed();
    expect(useGameStore.getState().seatSpot).toBe(1);
  });

  it('refuse le transat si un panneau plein écran est ouvert', () => {
    useGameStore.setState({ bank: true });
    useGameStore.getState().sitAtSunbed(0);
    expect(useGameStore.getState().seat).toBeNull();
  });
});
