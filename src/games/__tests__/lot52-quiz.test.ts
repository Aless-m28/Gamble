import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWallet } from '../../economy/walletStore';
import { usePolish } from '../../polish/polishStore';
import { currentQuestion } from '../studio/quiz';
import { useQuizStore } from '../studio/quizStore';

describe('Lot 52 — Quiz du Studio : fermer pendant le délai de la dernière réponse', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    if (typeof (globalThis as { window?: unknown }).window === 'undefined') {
      (globalThis as { window?: unknown }).window = { setTimeout: globalThis.setTimeout.bind(globalThis) };
    }
    usePolish.setState({ demo: { active: false, balance: 10_000, rounds: 0 } });
    useWallet.setState({ balance: 1000, syncedBalance: null, pendingOffline: 0, ledger: [], history: [], tableHistory: [] });
    useQuizStore.getState().resetForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    useWallet.setState({ balance: 0, syncedBalance: null, pendingOffline: 0 });
  });

  it('paie le sans-faute et la cagnotte une seule fois, même si on ferme avant le verdict', () => {
    expect(useQuizStore.getState().start()).toBe(true);
    expect(useWallet.getState().balance).toBe(1000 - 20);
    for (let i = 0; i < 10; i++) {
      const round = useQuizStore.getState().round;
      expect(round, `question ${i + 1}`).not.toBeNull();
      const q = currentQuestion(round!);
      expect(q).not.toBeNull();
      useQuizStore.getState().pick(q!.answer);
      // Les 9 premières questions passent à la suivante ; la 10e arme le délai de 1,1 s.
      if (i < 9) useQuizStore.getState().next();
    }
    expect(useQuizStore.getState().round).not.toBeNull();
    expect(useQuizStore.getState().summary).toBeNull();
    // Fermeture immédiate, avant la fin du délai de 1,1 s.
    useQuizStore.getState().close();
    const summary = useQuizStore.getState().summary;
    expect(summary).not.toBeNull();
    expect(summary!.perfect).toBe(true);
    expect(summary!.jackpot).toBeGreaterThan(0);
    expect(summary!.totalWon).toBe(summary!.base + summary!.jackpot);
    const quizCredits = () =>
      useWallet
        .getState()
        .ledger.filter((e) => e.label.includes('Grand Quiz'))
        .reduce((sum, e) => sum + e.amount, 0);
    expect(quizCredits()).toBe(summary!.totalWon);
    expect(summary!.totalWon).toBe(summary!.base + summary!.jackpot);
    const afterClose = useWallet.getState().balance;
    expect(afterClose).toBeGreaterThanOrEqual(1000 - 20 + summary!.totalWon);
    expect(useQuizStore.getState().round).toBeNull();
    // Le minuteur en attente ne doit rien recréditer.
    vi.advanceTimersByTime(3000);
    expect(useWallet.getState().balance).toBe(afterClose);
    expect(quizCredits()).toBe(summary!.totalWon);
    expect(useQuizStore.getState().summary?.totalWon).toBe(summary!.totalWon);
  });

  it('fermer après le verdict (minuteur déjà écoulé) ne crédite pas deux fois', () => {
    expect(useQuizStore.getState().start()).toBe(true);
    for (let i = 0; i < 10; i++) {
      const q = currentQuestion(useQuizStore.getState().round!)!;
      useQuizStore.getState().pick(q.answer);
      if (useQuizStore.getState().round && useQuizStore.getState().round!.index < 10) {
        useQuizStore.getState().next();
      }
    }
    vi.advanceTimersByTime(1200);
    const credited = useWallet.getState().balance;
    const won = useQuizStore.getState().summary!.totalWon;
    expect(won).toBeGreaterThan(0);
    expect(useQuizStore.getState().summary!.perfect).toBe(true);
    const quizCredits = useWallet
      .getState()
      .ledger.filter((e) => e.label.includes('Grand Quiz'))
      .reduce((sum, e) => sum + e.amount, 0);
    expect(quizCredits).toBe(won);
    expect(useQuizStore.getState().round).toBeNull();
    expect(credited).toBeGreaterThanOrEqual(1000 - 20 + won);
    useQuizStore.getState().close();
    vi.advanceTimersByTime(3000);
    expect(useWallet.getState().balance).toBe(credited);
    expect(
      useWallet
        .getState()
        .ledger.filter((e) => e.label.includes('Grand Quiz'))
        .reduce((sum, e) => sum + e.amount, 0),
    ).toBe(won);
  });
});
