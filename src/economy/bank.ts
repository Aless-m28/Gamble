import { useWallet } from './walletStore';
import type { SpinHistoryEntry, TableHistoryEntry, LedgerEntry } from './walletPersistence';
import { usePolish } from '../polish/polishStore';
import { useDemoLedger } from './demoLedger';
import type { SpinOutcome } from '../slots/resolveSpin';
import { useSessionStore } from './session';
import { emitWager } from '../games/phase26/rankBus';

/**
 * Banque unifiée (Phase 16) : route tous les débits et crédits de jeu vers le
 * solde de démonstration quand le mode démo est actif, sinon vers le vrai
 * portefeuille. Les deux soldes ne se mélangent jamais : en démo, le vrai
 * portefeuille, ses cagnottes et ses historiques ne sont pas touchés.
 */
export function isDemoActive(): boolean {
  return usePolish.getState().demo.active;
}

/** Solde affiché / utilisé pour jouer : solde démo ou solde réel. */
export function bankBalance(): number {
  const p = usePolish.getState();
  return p.demo.active ? p.demo.balance : useWallet.getState().balance;
}

let demoSeq = 0;
function demoId(prefix: string): string {
  demoSeq += 1;
  return `${prefix}-demo-${Date.now().toString(36)}-${demoSeq}`;
}

/** Hook React : solde à afficher pour jouer (démo ou réel). */
export function useBankBalance(): number {
  const active = usePolish((s) => s.demo.active);
  const demoBal = usePolish((s) => s.demo.balance);
  const real = useWallet((s) => s.balance);
  return active ? demoBal : real;
}

/** Débite une mise de jeu (machine, table, arcade). */
export function bankStake(amount: number): boolean {
  const a = Math.max(0, Math.round(amount));
  if (!Number.isFinite(a) || a <= 0) return false;
  const ok = isDemoActive() ? usePolish.getState().demoDebit(a) : useWallet.getState().stakeChips(a);
  if (ok) emitWager(a);
  return ok;
}

/** Rend une mise annulée avant règlement. */
export function bankRefund(amount: number): void {
  const a = Math.max(0, Math.round(amount));
  if (a <= 0) return;
  if (isDemoActive()) {
    usePolish.getState().demoCredit(a);
    return;
  }
  useWallet.getState().refundChips(a);
}

/** Crédite un bonus, une récompense ou un gain hors table. */
export function bankCredit(amount: number, label: string, kind: LedgerEntry['kind'] = 'bonus'): void {
  const a = Math.round(amount);
  if (!Number.isFinite(a) || a <= 0) return;
  if (isDemoActive()) {
    usePolish.getState().demoCredit(a);
    useDemoLedger.getState().addLedger({ id: demoId('d'), at: Date.now(), label, kind, amount: a, demo: true });
    return;
  }
  useWallet.getState().creditChips(a, label, kind);
}

/** Débite un achat (boutique, bonus payant). En démo, débite le solde démo. */
export function bankSpend(amount: number, label: string): boolean {
  const a = Math.round(amount);
  if (!Number.isFinite(a) || a <= 0) return false;
  if (isDemoActive()) {
    if (!usePolish.getState().demoDebit(a)) return false;
    useDemoLedger.getState().addLedger({ id: demoId('d'), at: Date.now(), label, kind: 'purchase', amount: -a, demo: true });
    return true;
  }
  return useWallet.getState().spendChips(a, label);
}

function demoHistoryEntry(outcome: SpinOutcome, machineName: string, balanceAfter: number): SpinHistoryEntry {
  return {
    id: demoId('s'),
    at: Date.now(),
    machineId: outcome.machineId,
    machineName,
    bet: outcome.bet,
    betPerLine: outcome.betPerLine,
    activeLines: outcome.activeLines,
    lineWin: outcome.lineWinTotal,
    jackpotWin: outcome.jackpotAmount,
    totalWin: outcome.totalWin,
    net: outcome.totalWin - outcome.bet,
    balanceAfter,
    demo: true,
  };
}

/** Début de tour d'une machine à sous : débite la mise du bon solde. */
export function bankSpinStart(machineId: string, bet: number, contribution: number): void {
  if (isDemoActive()) {
    usePolish.getState().demoDebit(bet);
    emitWager(bet);
    return;
  }
  useWallet.getState().applySpinStart(machineId, bet, contribution);
  emitWager(bet);
}

/** Fin de tour d'une machine à sous : crédite le gain et enregistre l'historique. */
export function bankSpinSettle(outcome: SpinOutcome, machineName: string): SpinHistoryEntry {
  useSessionStore.getState().record(outcome.bet, outcome.totalWin);
  if (isDemoActive()) {
    if (outcome.totalWin > 0) usePolish.getState().demoCredit(outcome.totalWin);
    const entry = demoHistoryEntry(outcome, machineName, usePolish.getState().demo.balance);
    useDemoLedger.getState().addSpin(entry, outcome.bet, outcome.totalWin);
    return entry;
  }
  return useWallet.getState().applySpinSettle(outcome, machineName);
}

export type TableRoundInput = {
  game: TableHistoryEntry['game'];
  tableId: string;
  tableName: string;
  detail: string;
  staked: number;
  returned: number;
};

/** Règle une partie de table : crédite le retour et enregistre l'historique du bon solde. */
export function bankSettleTableRound(round: TableRoundInput): TableHistoryEntry {
  useSessionStore.getState().record(round.staked, round.returned);
  if (isDemoActive()) {
    const returned = Math.max(0, Math.round(round.returned));
    const staked = Math.max(0, Math.round(round.staked));
    if (returned > 0) usePolish.getState().demoCredit(returned);
    const entry: TableHistoryEntry = {
      id: demoId('t'),
      at: Date.now(),
      game: round.game,
      tableId: round.tableId,
      tableName: round.tableName,
      detail: round.detail,
      staked,
      returned,
      net: returned - staked,
      balanceAfter: usePolish.getState().demo.balance,
      demo: true,
    };
    useDemoLedger.getState().addTable(entry);
    return entry;
  }
  return useWallet.getState().settleTableRound(round);
}

/** Adapter utilisé par les stores de jeu : même interface que le portefeuille, routée démo/réel. */
export interface Bank {
  readonly balance: number;
  readonly betPerLine: number;
  readonly activeLines: number;
  readonly jackpots: Record<string, number>;
  applySpinStart: (machineId: string, bet: number, contribution: number) => void;
  applySpinSettle: (outcome: SpinOutcome, machineName: string) => SpinHistoryEntry;
  setBetting: (betPerLine: number, activeLines: number) => void;
  stakeChips: (amount: number) => boolean;
  refundChips: (amount: number) => void;
  settleTableRound: (round: TableRoundInput) => TableHistoryEntry;
  creditChips: (amount: number, label: string, kind?: LedgerEntry['kind']) => void;
  spendChips: (amount: number, label: string) => boolean;
  applyServerBalance: (serverBalance: number) => void;
}

export function bank(): Bank {
  return {
    get balance() {
      return bankBalance();
    },
    get betPerLine() {
      return useWallet.getState().betPerLine;
    },
    get activeLines() {
      return useWallet.getState().activeLines;
    },
    get jackpots() {
      return useWallet.getState().jackpots;
    },
    applySpinStart: bankSpinStart,
    applySpinSettle: bankSpinSettle,
    setBetting: (betPerLine, activeLines) => useWallet.getState().setBetting(betPerLine, activeLines),
    stakeChips: bankStake,
    refundChips: bankRefund,
    settleTableRound: bankSettleTableRound,
    creditChips: bankCredit,
    spendChips: bankSpend,
    // Le serveur ne fait jamais foi en démo : le solde réel n'est pas touché.
    applyServerBalance: (serverBalance) => {
      if (!isDemoActive()) useWallet.getState().applyServerBalance(serverBalance);
    },
  };
}
