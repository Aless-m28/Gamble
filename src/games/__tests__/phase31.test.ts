import { describe, expect, it, beforeEach } from 'vitest';
import { bankLoanBorrow, bankLoanRepay } from '../../economy/bank';
import { QUICK_LOAN_AMOUNTS, parseLoanAmount, useBankLoan } from '../../economy/royalBank';
import { useWallet } from '../../economy/walletStore';
import { usePolish } from '../../polish/polishStore';
import { useDemoLedger } from '../../economy/demoLedger';
import { GAME_INFO } from '../../config/settings';
import { bankBalance } from '../../economy/bank';

describe('Phase 31 — Banque Royale', () => {
  beforeEach(() => {
    usePolish.getState().leaveDemo();
    useWallet.getState().resetWallet();
    useBankLoan.getState().reset();
    useDemoLedger.getState().reset();
  });

  it('propose les boutons rapides 100 / 1 000 / 10 000 / 100 000 RC', () => {
    expect([...QUICK_LOAN_AMOUNTS]).toEqual([100, 1000, 10000, 100000]);
  });

  it('accepte une saisie libre entière positive, y compris très grande', () => {
    expect(parseLoanAmount('100')).toBe(100);
    expect(parseLoanAmount(' 5 000 000 ')).toBe(5000000);
    expect(parseLoanAmount('999999999999')).toBe(999999999999);
    expect(parseLoanAmount('0')).toBeNull();
    expect(parseLoanAmount('-50')).toBeNull();
    expect(parseLoanAmount('abc')).toBeNull();
    expect(parseLoanAmount('12.5')).toBeNull();
  });

  it('crédite immédiatement trois montants différents et met à jour la dette et l’historique', () => {
    const start = useWallet.getState().balance;
    expect(bankLoanBorrow(100)).toBe(100);
    expect(bankLoanBorrow(1000)).toBe(1000);
    expect(bankLoanBorrow(10000)).toBe(10000);
    expect(useWallet.getState().balance).toBe(start + 11100);
    expect(bankBalance()).toBe(start + 11100);
    expect(useBankLoan.getState().realDebt).toBe(11100);
    const ledger = useWallet.getState().ledger.filter((e) => e.kind === 'loan');
    expect(ledger.map((e) => e.amount)).toEqual([10000, 1000, 100]);
    expect(ledger[0]?.label).toContain('Banque Royale');
  });

  it('n’a aucun plafond : un emprunt de 5 000 000 passe', () => {
    const start = useWallet.getState().balance;
    expect(bankLoanBorrow(5_000_000)).toBe(5_000_000);
    expect(useWallet.getState().balance).toBe(start + 5_000_000);
    expect(useBankLoan.getState().realDebt).toBe(5_000_000);
  });

  it('rembourse à titre facultatif et ne bloque jamais le jeu quand la dette reste due', () => {
    const start = GAME_INFO.startingChips;
    bankLoanBorrow(1000);
    const res = bankLoanRepay(300);
    expect(res).toEqual({ ok: true, paid: 300 });
    expect(useBankLoan.getState().realDebt).toBe(700);
    expect(useWallet.getState().balance).toBe(start + 700);
    // La dette restante n'empêche pas une mise ni un nouvel emprunt.
    expect(useWallet.getState().stakeChips(700)).toBe(true);
    expect(bankLoanBorrow(50_000)).toBe(50_000);
  });

  it('fonctionne en mode démo sans toucher le portefeuille réel', () => {
    const realBefore = useWallet.getState().balance;
    usePolish.getState().enterDemo();
    const demoBefore = usePolish.getState().demo.balance;
    expect(bankLoanBorrow(2500)).toBe(2500);
    expect(usePolish.getState().demo.balance).toBe(demoBefore + 2500);
    expect(useWallet.getState().balance).toBe(realBefore);
    expect(useBankLoan.getState().demoDebt).toBe(2500);
    expect(useBankLoan.getState().realDebt).toBe(0);
    const demoLoans = useDemoLedger.getState().ledger.filter((e) => e.kind === 'loan');
    expect(demoLoans).toHaveLength(1);
    expect(demoLoans[0]?.amount).toBe(2500);
    expect(demoLoans[0]?.demo).toBe(true);
  });


});
