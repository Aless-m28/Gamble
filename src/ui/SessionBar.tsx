import { useEffect, useState } from 'react';
import { audio } from '../audio';
import { formatChips } from '../economy/walletStore';
import {
  budgetStatus,
  DEMO_RELOAD_AMOUNT,
  reminderDue,
  sessionLoss,
  sessionNet,
  useSessionStore,
} from '../economy/session';
import { L } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

/**
 * Phase 18 — Barre « jeu responsable » : budget de session, suivi de la
 * perte/gain de la session, alertes 80 % / 100 %, rappel de pause optionnel
 * et rechargement gratuit de jetons de démonstration (monnaie virtuelle).
 */
export default function SessionBar() {
  const lang = usePolish((s) => s.lang);
  const demoActive = usePolish((s) => s.demo.active);
  const budget = useSessionStore((s) => s.budget);
  const staked = useSessionStore((s) => s.staked);
  const returned = useSessionStore((s) => s.returned);
  const reminderMinutes = useSessionStore((s) => s.reminderMinutes);
  const startedAt = useSessionStore((s) => s.startedAt);
  const lastReminderAt = useSessionStore((s) => s.lastReminderAt);

  const [open, setOpen] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftReminder, setDraftReminder] = useState('0');
  const [flash, setFlash] = useState<string | null>(null);

  const status = budgetStatus({ budget, staked, returned });
  const net = sessionNet({ staked, returned });
  const loss = sessionLoss({ staked, returned });

  // Rappel de pause optionnel : vérifié toutes les 20 secondes.
  useEffect(() => {
    const check = () => {
      const s = useSessionStore.getState();
      if (reminderDue(s, Date.now()) && !pauseOpen) {
        setPauseOpen(true);
        s.markReminder();
      }
    };
    const id = window.setInterval(check, 20_000);
    check();
    return () => window.clearInterval(id);
  }, [pauseOpen, reminderMinutes, startedAt, lastReminderAt]);

  // Ouvre le panneau depuis un autre bouton (bannière démo, menu).
  useEffect(() => {
    const onOpen = () => {
      setDraft(useSessionStore.getState().budget === null ? '' : String(useSessionStore.getState().budget));
      setOpen(true);
    };
    window.addEventListener('royale-open-session', onOpen);
    return () => window.removeEventListener('royale-open-session', onOpen);
  }, []);

  const openPanel = () => {
    audio.unlock();
    audio.click();
    const s = useSessionStore.getState();
    setDraft(s.budget === null ? '' : String(s.budget));
    setDraftReminder(String(s.reminderMinutes ?? 0));
    setOpen(true);
  };

  const save = () => {
    const value = draft.trim() === '' ? null : Math.round(Number(draft));
    useSessionStore.getState().setBudget(value !== null && Number.isFinite(value) && value > 0 ? value : null);
    const rem = Number(draftReminder);
    useSessionStore.getState().setReminderMinutes(rem > 0 ? rem : null);
    audio.chip();
    setFlash(L(lang, 'Budget de session enregistré.', 'Session budget saved.'));
    setOpen(false);
  };

  const reload = () => {
    audio.unlock();
    const ok = useSessionStore.getState().reloadDemo();
    if (ok) {
      audio.winSmall();
      setFlash(L(lang, `+${DEMO_RELOAD_AMOUNT} RC de démonstration offerts (virtuel, sans achat).`, `+${DEMO_RELOAD_AMOUNT} free demo RC (virtual, no purchase).`));
      window.setTimeout(() => setFlash(null), 4500);
    }
  };

  const statusText =
    status === 'reached'
      ? L(lang, `Limite de session atteinte (${formatChips(budget ?? 0)} RC perdus). Faites une pause ou terminez la session.`, `Session limit reached (${formatChips(budget ?? 0)} RC lost). Take a break or end the session.`)
      : status === 'approaching'
        ? L(lang, `Vous approchez de votre limite de session : ${formatChips(loss)} RC perdus sur ${formatChips(budget ?? 0)} RC.`, `You are approaching your session limit: ${formatChips(loss)} RC lost out of ${formatChips(budget ?? 0)} RC.`)
        : null;

  return (
    <>
      {statusText && (
        <div className={`session-alert${status === 'reached' ? ' is-reached' : ' is-warning'}`} role="alert" aria-live="assertive">
          <strong>{status === 'reached' ? L(lang, 'Limite atteinte', 'Limit reached') : L(lang, 'Attention au budget', 'Budget warning')}</strong>
          <span>{statusText}</span>
        </div>
      )}

      {flash && (
        <div className="session-flash" role="status" aria-live="polite">
          {flash}
        </div>
      )}

      <div className="session-bar" role="region" aria-label={L(lang, 'Session et jeu responsable', 'Session and responsible play')}>
        <span className={`session-bar__net${net >= 0 ? ' is-up' : ' is-down'}`}>
          {L(lang, 'Session', 'Session')} : {net >= 0 ? '+' : '−'}
          {formatChips(Math.abs(net))} RC
        </span>
        {budget !== null && (
          <span className="session-bar__budget">
            {L(lang, 'Budget', 'Budget')} {formatChips(budget)} RC · {L(lang, 'perte', 'loss')} {formatChips(loss)} RC
          </span>
        )}
        <button type="button" className="session-bar__btn" onClick={openPanel}>
          {L(lang, 'Budget et pauses', 'Budget & breaks')}
        </button>
        <button
          type="button"
          className="session-bar__btn session-bar__btn--leave"
          onClick={() => {
            audio.unlock();
            audio.click();
            window.dispatchEvent(new CustomEvent('royale-leave-table'));
          }}
        >
          {L(lang, 'Quitter la table', 'Leave the table')}
        </button>
        {demoActive && (
          <button type="button" className="session-bar__btn session-bar__btn--reload" onClick={reload}>
            {L(lang, `Recharger +${DEMO_RELOAD_AMOUNT} RC démo (gratuit)`, `Reload +${DEMO_RELOAD_AMOUNT} demo RC (free)`)}
          </button>
        )}
      </div>

      {open && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="session-modal-title">
          <div className="modal__card modal__card--wide session-modal">
            <p className="modal__eyebrow">{L(lang, 'Monnaie virtuelle uniquement', 'Virtual currency only')}</p>
            <h2 id="session-modal-title" className="modal__title">
              {L(lang, 'Budget de session et pauses', 'Session budget and breaks')}
            </h2>
            <div className="modal__rule" aria-hidden="true" />
            <p className="table-rules__text">
              {L(
                lang,
                'Fixez la perte maximale que vous acceptez pour cette session. Une alerte s’affiche à 80 % et à 100 % de cette limite. Les Royal Chips sont virtuels et offerts : aucun achat, aucun paiement, aucun argent réel.',
                'Set the maximum loss you accept for this session. A warning shows at 80% and 100% of that limit. Royal Chips are virtual and free: no purchase, no payment, no real money.',
              )}
            </p>
            <div className="session-modal__grid">
              <div>
                <span className="session-modal__label">{L(lang, 'Budget de session (RC)', 'Session budget (RC)')}</span>
                <div className="session-modal__quick">
                  {[500, 1000, 2000, 5000].map((v) => (
                    <button key={v} type="button" className="table-btn table-btn--small" onClick={() => setDraft(String(v))}>
                      {formatChips(v)}
                    </button>
                  ))}
                </div>
                <input
                  className="session-modal__input"
                  type="number"
                  min={1}
                  step={100}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  aria-label={L(lang, 'Budget de session en Royal Chips', 'Session budget in Royal Chips')}
                />
                <button type="button" className="table-btn table-btn--small" onClick={() => setDraft('')}>
                  {L(lang, 'Aucun budget', 'No budget')}
                </button>
              </div>
              <div>
                <span className="session-modal__label">{L(lang, 'Rappel de pause', 'Break reminder')}</span>
                <select className="session-modal__input" value={draftReminder} onChange={(e) => setDraftReminder(e.target.value)}>
                  <option value="0">{L(lang, 'Désactivé', 'Off')}</option>
                  <option value="15">{L(lang, 'Toutes les 15 minutes', 'Every 15 minutes')}</option>
                  <option value="30">{L(lang, 'Toutes les 30 minutes', 'Every 30 minutes')}</option>
                  <option value="60">{L(lang, 'Toutes les 60 minutes', 'Every 60 minutes')}</option>
                </select>
              </div>
            </div>
            <div className="session-modal__stats">
              <span>
                {L(lang, 'Misé', 'Wagered')} : <strong>{formatChips(staked)} RC</strong>
              </span>
              <span>
                {L(lang, 'Rendu', 'Returned')} : <strong>{formatChips(returned)} RC</strong>
              </span>
              <span>
                {L(lang, 'Perte de session', 'Session loss')} : <strong>{formatChips(loss)} RC</strong>
              </span>
            </div>
            {demoActive && (
              <p className="polish-hint">
                {L(
                  lang,
                  'Mode démo : le bouton ci-dessous ajoute 1 000 RC virtuels gratuits. Ce n’est pas un achat et le portefeuille réel n’est jamais touché.',
                  'Demo mode: the button below adds 1,000 free virtual RC. This is not a purchase and the real wallet is never touched.',
                )}
              </p>
            )}
            <div className="modal__actions">
              {demoActive && (
                <button type="button" className="btn btn--ghost" onClick={reload}>
                  {L(lang, `Recharger +${DEMO_RELOAD_AMOUNT} RC démo (gratuit)`, `Reload +${DEMO_RELOAD_AMOUNT} demo RC (free)`)}
                </button>
              )}
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  useSessionStore.getState().resetCounters();
                  audio.click();
                }}
              >
                {L(lang, 'Nouvelle session (compteurs à zéro)', 'New session (reset counters)')}
              </button>
              <button type="button" className="btn btn--gold" onClick={save}>
                {L(lang, 'Enregistrer', 'Save')}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  audio.click();
                  setOpen(false);
                }}
              >
                {L(lang, 'Fermer', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {pauseOpen && (
        <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="session-pause-title">
          <div className="modal__card session-modal">
            <p className="modal__eyebrow">{L(lang, 'Jeu responsable', 'Responsible play')}</p>
            <h2 id="session-pause-title" className="modal__title">
              {L(lang, 'C’est le moment de faire une pause', 'Time to take a break')}
            </h2>
            <div className="modal__rule" aria-hidden="true" />
            <p className="table-rules__text">
              {L(
                lang,
                'Vous jouez depuis un moment. Levez les yeux, étirez-vous, et revenez quand vous voulez. Le casino est un divertissement en monnaie virtuelle.',
                'You have been playing for a while. Look up, stretch, and come back whenever you want. The casino is virtual-currency entertainment.',
              )}
            </p>
            <div className="modal__actions">
              <button
                type="button"
                className="btn btn--gold"
                onClick={() => {
                  audio.click();
                  setPauseOpen(false);
                }}
              >
                {L(lang, 'Continuer à jouer', 'Keep playing')}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  audio.click();
                  setPauseOpen(false);
                  window.dispatchEvent(new CustomEvent('royale-leave-table'));
                }}
              >
                {L(lang, 'Quitter la table', 'Leave the table')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
