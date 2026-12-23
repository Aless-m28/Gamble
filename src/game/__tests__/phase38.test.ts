import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BAR_LINES, DRINK_PRICE, useGameStore } from '../store';
import { useWallet } from '../../economy/walletStore';

// Heure fixe hors Happy Hour (pause du cycle des Soirées du Cercle) : les prix des
// boissons restent les prix normaux dans ces tests historiques.
const FIXED_PAUSE = new Date(2026, 5, 15, 12, 15, 0).getTime();

function resetSeat(balance = 100): void {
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

describe('Phase 38 — siège au bar et bassin du Lagon (store)', () => {
  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(FIXED_PAUSE);
    resetSeat();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("s'asseoir au bar, se lever, entrer dans le bassin et en sortir", () => {
    const s = useGameStore.getState();
    s.sitAtBar(1);
    expect(useGameStore.getState().seat).toBe('bar');
    expect(useGameStore.getState().seatSpot).toBe(1);
    expect(useGameStore.getState().paused).toBe(false);
    useGameStore.getState().leaveSeat();
    expect(useGameStore.getState().seat).toBeNull();
    useGameStore.getState().sitAtBar(7);
    expect(useGameStore.getState().seatSpot).toBe(2); // borné à 0..2
    useGameStore.getState().enterPool();
    expect(useGameStore.getState().seat).toBe('pool');
    expect(useGameStore.getState().poolRelax).toBe(false);
    useGameStore.getState().leaveSeat();
    expect(useGameStore.getState().seat).toBeNull();
    expect(useGameStore.getState().seatMessage).toBeNull();
  });

  it("refuse de s'asseoir si un panneau plein écran est ouvert (banque, quiz…)", () => {
    useGameStore.setState({ bank: true });
    useGameStore.getState().sitAtBar(1);
    expect(useGameStore.getState().seat).toBeNull();
    useGameStore.setState({ bank: false, quiz: true });
    useGameStore.getState().enterPool();
    expect(useGameStore.getState().seat).toBeNull();
  });

  it('commander un verre : 25 RC débités, +1 ambiance, message et barman ; refus si solde insuffisant', () => {
    useGameStore.getState().sitAtBar(1);
    const before = useWallet.getState().balance;
    const ok = useGameStore.getState().orderDrink();
    expect(ok).toBe(true);
    expect(useWallet.getState().balance).toBe(before - DRINK_PRICE);
    expect(useGameStore.getState().barDrinks).toBe(1);
    expect(useGameStore.getState().seatMessage).toContain('ambiance +1');
    expect(useWallet.getState().ledger[0]?.label).toContain('Verre au bar');
    expect(useGameStore.getState().orderDrink()).toBe(true);
    expect(useGameStore.getState().barDrinks).toBe(2);
    expect(useWallet.getState().balance).toBe(before - DRINK_PRICE * 2);

    // Solde insuffisant : aucun débit, message explicite.
    useWallet.setState({ balance: DRINK_PRICE - 1 });
    const refused = useGameStore.getState().orderDrink();
    expect(refused).toBe(false);
    expect(useWallet.getState().balance).toBe(DRINK_PRICE - 1);
    expect(useGameStore.getState().barDrinks).toBe(2);
    expect(useGameStore.getState().seatMessage).toContain('Solde insuffisant');
  });

  it("hors du bar, impossible de commander ou discuter ; au bar, le barman répond", () => {
    expect(useGameStore.getState().orderDrink()).toBe(false);
    useGameStore.getState().talkToBarman();
    expect(useGameStore.getState().seatMessage).toBeNull();
    useGameStore.getState().enterPool();
    expect(useGameStore.getState().orderDrink()).toBe(false);
    useGameStore.getState().sitAtBar(1);
    useGameStore.getState().talkToBarman();
    const msg = useGameStore.getState().seatMessage;
    expect(msg).toBeTruthy();
    expect(BAR_LINES).toContain(msg);
    expect(useWallet.getState().balance).toBe(100); // discuter est gratuit
  });

  it('bassin : la détente ne fonctionne que dans l’eau et bascule un message', () => {
    useGameStore.getState().togglePoolRelax();
    expect(useGameStore.getState().poolRelax).toBe(false);
    useGameStore.getState().enterPool();
    useGameStore.getState().togglePoolRelax();
    expect(useGameStore.getState().poolRelax).toBe(true);
    expect(useGameStore.getState().seatMessage).toContain('respiration lente');
    useGameStore.getState().togglePoolRelax();
    expect(useGameStore.getState().poolRelax).toBe(false);
    expect(useGameStore.getState().seatMessage).toContain('rouvrez les yeux');
    // Se lever remet la détente à zéro.
    useGameStore.getState().togglePoolRelax();
    useGameStore.getState().leaveSeat();
    expect(useGameStore.getState().poolRelax).toBe(false);
  });

  it('le voyage rapide (T) reste utilisable depuis un siège ; le retour au menu libère le siège', () => {
    useGameStore.getState().sitAtBar(1);
    useGameStore.getState().toggleFastTravel();
    expect(useGameStore.getState().panel).toBe('map');
    expect(useGameStore.getState().seat).toBe('bar');
    useGameStore.getState().toggleFastTravel();
    expect(useGameStore.getState().panel).toBeNull();
    useGameStore.getState().enterPool();
    useGameStore.getState().togglePoolRelax();
    useGameStore.getState().goToMenu();
    expect(useGameStore.getState().seat).toBeNull();
    expect(useGameStore.getState().poolRelax).toBe(false);
  });
});
