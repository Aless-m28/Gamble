import { useMemo, useState } from 'react';
import { bankBalance, bankLoanBorrow, bankLoanRepay, isDemoActive } from '../../economy/bank';
import { QUICK_LOAN_AMOUNTS, parseLoanAmount, useBankLoan } from '../../economy/royalBank';
import { formatChips, useWallet } from '../../economy/walletStore';
import { useDemoLedger } from '../../economy/demoLedger';
import { usePolish } from '../../polish/polishStore';
import { L } from '../../polish/polish';
import RoyalCrest from '../RoyalCrest';

/**
 * Phase 31 — Guichet de la Banque Royale : emprunt illimité (boutons rapides
 * 100 / 1 000 / 10 000 / 100 000 RC ou saisie libre), crédit immédiat,
 * remboursement facultatif, dette toujours affichée mais jamais bloquante.
 */
export function BankPanel({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const demo = usePolish((s) => s.demo.active);
  const demoBalance = usePolish((s) => s.demo.balance);
  const realBalance = useWallet((s) => s.balance);
  const realLedger = useWallet((s) => s.ledger);
  const demoLedger = useDemoLedger((s) => s.ledger);
  const realDebt = useBankLoan((s) => s.realDebt);
  const demoDebt = useBankLoan((s) => s.demoDebt);
  const [raw, setRaw] = useState('');
  const [last, setLast] = useState<string | null>(null);
  const balance = demo ? demoBalance : realBalance;
  const debt = demo ? demoDebt : realDebt;
  const entries = useMemo(
    () => (demo ? demoLedger : realLedger).filter((e) => e.kind === 'loan' || e.kind === 'repay').slice(0, 5),
    [demo, demoLedger, realLedger],
  );

  const borrow = (amount: number | null) => {
    if (amount === null) {
      setLast(L(lang, 'Montant invalide : entrez un nombre entier positif.', 'Invalid amount: enter a positive whole number.'));
      return;
    }
    const ok = bankLoanBorrow(amount);
    if (ok === null) {
      setLast(L(lang, 'Montant invalide.', 'Invalid amount.'));
      return;
    }
    setRaw('');
    setLast(L(lang, `Emprunté +${formatChips(amount)} RC — crédité tout de suite.`, `Borrowed +${formatChips(amount)} RC — credited at once.`));
  };

  const repay = () => {
    const amount = parseLoanAmount(raw);
    if (amount === null) {
      setLast(L(lang, 'Entrez un montant entier positif à rembourser.', 'Enter a positive whole amount to repay.'));
      return;
    }
    const res = bankLoanRepay(amount);
    if (res.ok) {
      setRaw('');
      setLast(L(lang, `Remboursé ${formatChips(res.paid)} RC.`, `Repaid ${formatChips(res.paid)} RC.`));
    } else {
      setLast(L(lang, 'Solde insuffisant pour ce remboursement (facultatif).', 'Not enough balance for this repayment (optional).'));
    }
  };

  const typed = parseLoanAmount(raw);

  return (
    <div className="modal bank-modal" role="dialog" aria-modal="true" aria-labelledby="bank-title" data-testid="bank-panel">
      <div className="modal__card modal__card--wide bank-card">
        <div className="bank-head">
          <span className="bank-head__crest" aria-hidden="true">
            <RoyalCrest />
          </span>
          <div>
            <p className="modal__eyebrow">🏦 {L(lang, 'Banque Royale · Hall principal', 'Royal Bank · Main hall')}</p>
            <h2 id="bank-title" className="modal__title">{L(lang, 'La Banque Royale', 'The Royal Bank')}</h2>
          </div>
        </div>
        <div className="modal__rule" aria-hidden="true" />
        <p className="bank-lead">
          {L(lang,
            'Empruntez autant que vous voulez, sans plafond et sans condition. L’argent arrive tout de suite sur votre solde en Royal Chips.',
            'Borrow as much as you want, with no cap and no condition. The money arrives at once on your Royal Chips balance.')}
        </p>
        <div className="bank-stats">
          <div>
            <small>{L(lang, 'Solde Royal Chips', 'Royal Chips balance')}</small>
            <strong data-testid="bank-balance">{formatChips(balance)} RC</strong>
          </div>
          <div>
            <small>{L(lang, 'Dette (jamais bloquante)', 'Debt (never blocks play)')}</small>
            <strong className={debt > 0 ? 'is-debt' : ''} data-testid="bank-debt">{formatChips(debt)} RC</strong>
          </div>
          <div>
            <small>{L(lang, 'Mode', 'Mode')}</small>
            <strong>{demo ? L(lang, 'Démo', 'Demo') : L(lang, 'Compte normal', 'Normal account')}</strong>
          </div>
        </div>
        <div className="bank-quick" role="group" aria-label={L(lang, 'Montants rapides', 'Quick amounts')}>
          {QUICK_LOAN_AMOUNTS.map((amount) => (
            <button
              key={amount}
              type="button"
              className="btn btn--gold bank-quick__btn"
              data-testid={`bank-quick-${amount}`}
              onClick={() => borrow(amount)}
            >
              +{amount.toLocaleString('fr-FR')} RC
            </button>
          ))}
        </div>
        <label className="bank-free">
          <span>{L(lang, 'Ou saisissez librement un montant (RC)', 'Or type any amount (RC)')}</span>
          <input
            type="text"
            inputMode="numeric"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder={L(lang, 'Ex. 5000000', 'E.g. 5000000')}
            data-testid="bank-amount-input"
            aria-label={L(lang, 'Montant en Royal Chips', 'Amount in Royal Chips')}
          />
        </label>
        {typed !== null && (
          <p className="bank-preview" data-testid="bank-preview">
            {L(lang, 'Montant de l’emprunt :', 'Loan amount:')} <strong>{formatChips(typed)} RC</strong> · {L(lang, 'remboursement facultatif, jamais bloquant.', 'optional repayment, never blocking.')}
          </p>
        )}
        <p className="bank-warn" role="note">
          ⚠️ {L(lang, 'Avant de confirmer : l’emprunt est crédité tout de suite sur votre solde. La dette reste affichée et ne bloque jamais une mise, un achat ou un jeu.', 'Before you confirm: the loan is credited at once to your balance. The debt stays visible and never blocks a bet, a purchase or a game.')}
        </p>
        <div className="bank-actions">
          <button type="button" className="btn btn--gold btn--large" data-testid="bank-borrow" onClick={() => borrow(typed)}>
            {L(lang,
              typed ? `Emprunter ${formatChips(typed)} RC` : 'Emprunter',
              typed ? `Borrow ${formatChips(typed)} RC` : 'Borrow')}
          </button>
          <button type="button" className="btn btn--ghost" data-testid="bank-repay" onClick={repay} disabled={debt <= 0}>
            {L(lang, 'Rembourser (facultatif)', 'Repay (optional)')}
          </button>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            {L(lang, 'Fermer', 'Close')}
          </button>
        </div>
        {last && <p className="bank-last" role="status" data-testid="bank-last">{last}</p>}
        <div className="bank-history">
          <h3>{L(lang, 'Derniers emprunts et remboursements', 'Latest borrowings and repayments')}</h3>
          {entries.length === 0 ? (
            <p className="bank-empty">{L(lang, 'Aucune opération pour l’instant.', 'No operation yet.')}</p>
          ) : (
            <ul data-testid="bank-history">
              {entries.map((e) => (
                <li key={e.id}>
                  <span>{e.label}</span>
                  <strong className={e.amount >= 0 ? 'is-win' : 'is-loss'}>
                    {e.amount >= 0 ? '+' : ''}{formatChips(e.amount)} RC
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="bank-note">
          {L(lang,
            'Monnaie virtuelle uniquement. La dette est un simple compteur : elle ne bloque jamais une mise, un achat ou un jeu.',
            'Virtual currency only. Debt is a simple counter: it never blocks a bet, a purchase or a game.')}
        </p>
      </div>
    </div>
  );
}

/** Vrai si la banque est ouverte sur le mode courant (démo ou réel). */
export function currentBankDebt(): number {
  const s = useBankLoan.getState();
  return isDemoActive() ? s.demoDebt : s.realDebt;
}

void bankBalance;
