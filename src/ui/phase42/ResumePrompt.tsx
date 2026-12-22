import { useCallback, useEffect, useState } from 'react';
import { audio } from '../../audio';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { useOnboarding42Store } from '../../games/phase42/onboarding42Store';
import type { ResumeKind, ResumeOfferView } from '../../games/phase42/resumeActions';
import '../../styles/phase42.css';

/**
 * Phase 42 — proposition claire au rechargement : « Reprendre la main » ou
 * « Abandonner la mise ». La modale n'apparaît que si un snapshot de partie
 * en cours existe ; chaque action règle l'argent une seule fois.
 */
export default function ResumePrompt() {
  const lang = usePolish((s) => s.lang);
  const onboardingDone = useOnboarding42Store((s) => s.done || s.skipped);
  const [offers, setOffers] = useState<ResumeOfferView[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!onboardingDone) return;
    let alive = true;
    const run = async () => {
      try {
        const mod = await import('../../games/phase42/resumeActions');
        if (!alive) return;
        const found = mod.collectResumeOffers();
        if (alive && found.length > 0) setOffers(found);
      } catch (err) {
        console.warn('[resume] lecture des parties en cours impossible', err);
      }
    };
    const id = window.setTimeout(() => void run(), 120);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [onboardingDone]);

  const act = useCallback(async (kind: ResumeKind, action: 'resume' | 'abandon') => {
    if (busy) return;
    setBusy(true);
    audio.unlock();
    audio.click();
    try {
      const mod = await import('../../games/phase42/resumeActions');
      const res = action === 'resume' ? mod.resumeOffer(kind) : mod.abandonOffer(kind);
      setOffers((prev) => prev.filter((o) => o.kind !== kind));
      if (action === 'abandon') setMessage(res.text ?? (res.ok ? 'Partie abandonnée et réglée.' : 'Rien à abandonner.'));
      else if (!res.ok) setMessage('La partie n’a pas pu être reprise.');
    } finally {
      setBusy(false);
    }
  }, [busy]);

  if (offers.length === 0) {
    return message ? (
      <div className="p42-resume-toast" role="status" data-testid="resume-toast">
        {message}
        <button type="button" className="p42-resume-toast__close" onClick={() => setMessage(null)} aria-label={L(lang, 'Fermer', 'Close')}>×</button>
      </div>
    ) : null;
  }

  return (
    <div className="p42-resume" role="dialog" aria-modal="true" aria-labelledby="resume-title" data-testid="resume-prompt">
      <div className="p42-resume__card">
        <p className="p42-resume__eyebrow">{L(lang, 'Royale Casino · Reprise de partie', 'Royale Casino · Game recovery')}</p>
        <h2 id="resume-title" className="p42-resume__title">
          {L(lang, 'Une partie est en cours', 'A game is in progress')}
        </h2>
        <div className="p42-resume__rule" aria-hidden="true" />
        <p className="p42-resume__intro">
          {L(lang,
            'Votre dernière partie a été sauvegardée avant le rechargement. Reprenez-la exactement où vous en étiez, ou abandonnez la mise : dans les deux cas, votre solde est réglé une seule fois, sans perte ni duplication.',
            'Your last game was saved before the reload. Resume exactly where you left off, or abandon the stake: either way your balance is settled once, with no loss or duplication.')}
        </p>

        {offers.map((offer) => (
          <section key={offer.kind} className="p42-resume__offer" data-testid={`resume-offer-${offer.kind}`}>
            <header className="p42-resume__offer-head">
              <span className="p42-resume__icon" aria-hidden="true">{offer.icon}</span>
              <div>
                <h3>{offer.title}</h3>
                <p>{offer.detail}</p>
              </div>
            </header>
            <ul className="p42-resume__hints">
              <li><strong>{L(lang, 'Reprendre', 'Resume')} :</strong> {offer.resumeHint}</li>
              <li><strong>{L(lang, 'Abandonner', 'Abandon')} :</strong> {offer.abandonHint}</li>
            </ul>
            <div className="p42-resume__actions">
              <button
                type="button"
                className="btn btn--gold p42-resume__btn"
                data-testid={`resume-accept-${offer.kind}`}
                disabled={busy}
                onClick={() => void act(offer.kind, 'resume')}
              >
                ▶ {L(lang, 'Reprendre la main', 'Resume the hand')}
              </button>
              <button
                type="button"
                className="btn btn--ghost p42-resume__btn"
                data-testid={`resume-abandon-${offer.kind}`}
                disabled={busy}
                onClick={() => void act(offer.kind, 'abandon')}
              >
                {L(lang, 'Abandonner la mise', 'Abandon the stake')}
              </button>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
