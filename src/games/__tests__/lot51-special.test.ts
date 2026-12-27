import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useWallet } from '../../economy/walletStore';
import { usePolish } from '../../polish/polishStore';
import { useOnlineStore } from '../../net/onlineStore';
import { useBonusStore } from '../bonus/bonusStore';

describe('Lot 51 — règles des jeux spéciaux', () => {
  beforeEach(() => {
    if (typeof (globalThis as { window?: unknown }).window === 'undefined') {
      (globalThis as { window?: unknown }).window = { setTimeout: globalThis.setTimeout.bind(globalThis) };
    }
    usePolish.setState({ demo: { active: false, balance: 10_000, rounds: 0 } });
    useWallet.setState({ balance: 1000, syncedBalance: null, pendingOffline: 0, ledger: [], history: [], tableHistory: [] });
    useBonusStore.setState({
      lastWheelDay: null,
      keys: 0,
      wheel: { spinning: false, segmentIndex: null, prize: null, notice: null },
    });
  });

  afterEach(() => {
    useOnlineStore.setState({ status: 'solo' });
    useWallet.setState({ balance: 0, syncedBalance: null, pendingOffline: 0 });
  });

  it('roue quotidienne en ligne : le gain est crédité une seule fois (solde serveur)', async () => {
    const originalAck = useOnlineStore.getState().emitAck;
    useOnlineStore.setState({
      status: 'online',
      emitAck: (async () => ({
        ok: true,
        index: 0,
        prize: { kind: 'rc', amount: 20, label: '20 RC' },
        // Le serveur a déjà ajouté les 20 RC : 1000 → 1020.
        balance: 1020,
        day: '2026-12-27',
      })) as unknown as typeof originalAck,
    });
    try {
      await useBonusStore.getState().wheelSpin();
      expect(useWallet.getState().balance).toBe(1020);
      expect(useBonusStore.getState().lastWheelDay).toBe('2026-12-27');
    } finally {
      useOnlineStore.setState({ emitAck: originalAck });
    }
  });

  it('bingo en ligne : la révélation ne recrédite pas le gain déjà réglé par le serveur', () => {
    // Carton valide : colonnes B/I/N/G/O ; la première ligne est complète.
    const ticket = [
      [1, 2, 3, 4, 5],
      [16, 17, 18, 19, 20],
      [31, 32, 0, 34, 35],
      [46, 47, 48, 49, 50],
      [61, 62, 63, 64, 65],
    ];
    useWallet.setState({ balance: 1010, syncedBalance: null, pendingOffline: 0, tableHistory: [] });
    useBonusStore.setState({
      bingo: {
        phase: 'drawing',
        bet: 10,
        ticket,
        drawn: [1, 16, 31, 46, 61],
        revealed: 4,
        result: { line: true, doubleLine: false, fullCard: false },
        multiplier: 4,
        win: 40,
        notice: null,
        serverSettled: true,
      },
    });
    // Même si la connexion est retombée entre-temps, aucun crédit local ne s'ajoute.
    useOnlineStore.setState({ status: 'solo' });
    useBonusStore.getState().bingoRevealNext();
    expect(useBonusStore.getState().bingo.win).toBe(40);
    expect(useWallet.getState().tableHistory.filter((e) => e.game === 'bingo')).toHaveLength(0);
  });
});
