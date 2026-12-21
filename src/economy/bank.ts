import { useWallet } from './walletStore';
import type { SpinHistoryEntry, TableHistoryEntry, LedgerEntry } from './walletPersistence';
import { usePolish } from '../polish/polishStore';
import { useDemoLedger } from './demoLedger';
import type { SpinOutcome } from '../slots/resolveSpin';
import { useSessionStore } from './session';
import { emitWager } from '../games/phase26/rankBus';
import { useBankLoan } from './royalBank';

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

export function bankLoanBorrow(amount: number): number | null {
  const a = Math.round(amount);
  if (!Number.isFinite(a) || !Number.isSafeInteger(a) || a <= 0) return null;
  const demo = isDemoActive();
  if (demo) usePolish.getState().demoCredit(a);
  else useWallet.getState().creditChips(a, 'Emprunt à la Banque Royale', 'loan');
  if (demo) {
    useDemoLedger.getState().addLedger({ id: demoId('d'), at: Date.now(), label: 'Emprunt à la Banque Royale', kind: 'loan', amount: a, demo: true });
  }
  useBankLoan.getState().addDebt(demo, a);
  return a;
}

/** Rembourse une partie ou la totalité de la dette (facultatif ; jamais bloquant). */
export function bankLoanRepay(amount: number): { ok: boolean; paid: number } {
  const a = Math.round(amount);
  if (!Number.isFinite(a) || a <= 0) return { ok: false, paid: 0 };
  const demo = isDemoActive();
  const debt = demo ? useBankLoan.getState().demoDebt : useBankLoan.getState().realDebt;
  const bal = bankBalance();
  const paid = Math.min(a, debt, bal);
  if (paid <= 0) return { ok: false, paid: 0 };
  const ok = bankSpend(paid, 'Remboursement à la Banque Royale', 'repay');
  if (!ok) return { ok: false, paid: 0 };
  useBankLoan.getState().reduceDebt(demo, paid);
  return { ok: true, paid };
}

/** Débite un achat (boutique, bonus payant). En démo, débite le solde démo. */
export function bankSpend(amount: number, label: string, kind: LedgerEntry['kind'] = 'purchase'): boolean {
  const a = Math.round(amount);
  if (!Number.isFinite(a) || a <= 0) return false;
  if (isDemoActive()) {
    if (!usePolish.getState().demoDebit(a)) return false;
    useDemoLedger.getState().addLedger({ id: demoId('d'), at: Date.now(), label, kind, amount: -a, demo: true });
    return true;
  }
  return useWallet.getState().spendChips(a, label, kind);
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

/** Phase 39 — hook optionnel d'une boutique (Jeton de chance) appliqué après le règlement de base. */
export type TableRoundBonusHook = (round: TableRoundInput) => { bonus: number; label: string } | null;
let tableRoundBonusHook: TableRoundBonusHook | null = null;
/** Enregistre (ou retire) le hook de bonus de main ; branché par shop39Store. */
export function setTableRoundBonusHook(fn: TableRoundBonusHook | null): void {
  tableRoundBonusHook = fn;
}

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
    return applyTableRoundBonus(round, entry);
  }
  return applyTableRoundBonus(round, useWallet.getState().settleTableRound(round));
}

/** Applique le bonus éventuel (hors RTP de base : crédité à part) et renvoie l'entrée de base. */
function applyTableRoundBonus(round: TableRoundInput, entry: TableHistoryEntry): TableHistoryEntry {
  const hook = tableRoundBonusHook;
  if (!hook) return entry;
  const res = hook(round);
  if (res && res.bonus > 0) bankCredit(res.bonus, res.label, 'bonus');
  return entry;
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
  spendChips: (amount: number, label: string, kind?: LedgerEntry['kind']) => boolean;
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
