import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { audio } from '../../audio';
import { useBankBalance } from '../../economy/bank';
import { getCurrentGame } from '../../game/engineBridge';
import { useGameStore } from '../../game/store';
import { useProfile } from '../../progression/profileStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import {
  ONBOARDING42_TUTORIAL_STEPS,
  STARTER_ROOM_DEFS,
  isValidOnboardingName,
  tutorialStepAt,
  type StarterRoom,
} from '../../games/phase42/onboarding42';
import { useOnboarding42Store } from '../../games/phase42/onboarding42Store';
import '../../styles/phase42-onboarding.css';

interface OnboardingOverlayProps {
  /** Vrai quand le moteur 3D est prêt (désactive « Entrer au casino » pendant le chargement). */
  ready?: boolean;
}

/**
 * Phase 42 — accueil du premier lancement et tutoriel court non bloquant.
 * Monté en permanence par App : affiche l'accueil tant qu'il n'est pas validé,
 * puis la carte tutoriel (5 gestes) tant qu'elle n'est ni finie ni passée.
 */
export default function OnboardingOverlay({ ready = true }: OnboardingOverlayProps) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const done = useOnboarding42Store((s) => s.done);
  const storedName = useOnboarding42Store((s) => s.name);
  const storedRoom = useOnboarding42Store((s) => s.starterRoom);
  const tutorialDone = useOnboarding42Store((s) => s.tutorialDone);
  const tutorialStep = useOnboarding42Store((s) => s.tutorialStep);
  const completeWelcome = useOnboarding42Store((s) => s.completeWelcome);
  const skipOnboarding = useOnboarding42Store((s) => s.skipOnboarding);
  const nextTutorial = useOnboarding42Store((s) => s.nextTutorial);
  const skipTutorial = useOnboarding42Store((s) => s.skipTutorial);

  const [name, setName] = useState(storedName);
  const [room, setRoom] = useState<StarterRoom>(storedRoom);
  const [error, setError] = useState('');

  // Si l'état persistant change (réinitialisation, autre onglet), on resynchronise le formulaire.
  useEffect(() => {
    if (!done) {
      setName(storedName);
      setRoom(storedRoom);
    }
  }, [done, storedName, storedRoom]);

  const cleanName = useMemo(() => name.trim(), [name]);
  const nameOk = isValidOnboardingName(name);
  const step = tutorialStepAt(tutorialStep);
  const lastStep = ONBOARDING42_TUTORIAL_STEPS.length - 1;

  const enterCasino = () => {
    if (!ready) return;
    if (!nameOk) {
      setError(L(lang, 'Choisissez un nom de 2 à 16 lettres, chiffres, espaces, . _ -', 'Pick a name of 2 to 16 letters, digits, spaces, . _ -'));
      return;
    }
    audio.unlock();
    audio.click();
    useProfile.getState().setProfileName(cleanName);
    completeWelcome({ name: cleanName, room });
    useGameStore.getState().enterGame();
    const game = getCurrentGame();
    if (game) game.teleportToRoom(room);
  };

  const skipAndPlay = () => {
    audio.unlock();
    audio.click();
    useProfile.getState().setProfileName('Joueur');
    skipOnboarding();
    useGameStore.getState().enterGame();
    const game = getCurrentGame();
    if (game) game.teleportToRoom('hall');
  };

  // ---------------------------------------------------------------- Accueil premier lancement
  if (!done) {
    return createPortal(
      <div className="p42-onb-welcome" data-testid="onboarding-welcome">
        <section
          className="p42-onb-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="p42-onb-title"
          aria-describedby="p42-onb-sub"
        >
          <p className="p42-onb-eyebrow">{L(lang, 'Royale Casino · Première visite', 'Royale Casino · First visit')}</p>
          <h1 id="p42-onb-title" className="p42-onb-title">
            {L(lang, 'Bienvenue au Royale Casino ✦', 'Welcome to Royale Casino ✦')}
          </h1>
          <p id="p42-onb-sub" className="p42-onb-sub">
            {L(
              lang,
              'Dites-nous comment vous appeler et choisissez la salle où commencer votre soirée. Tout est en Royal Chips virtuels, offerts pour le plaisir.',
              'Tell us what to call you and pick the room where your evening starts. Everything uses free virtual Royal Chips, just for fun.',
            )}
          </p>

          <div className="p42-onb-balance" role="status">
            <span aria-hidden="true">🪙</span>
            <span>{L(lang, 'Votre solde de départ est déjà en place :', 'Your starting balance is already set:')}</span>
            <strong>{balance.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} RC</strong>
            <small>{L(lang, 'offerts · monnaie 100 % virtuelle, aucune valeur réelle', 'free · 100% virtual currency, no real value')}</small>
          </div>

          <div className="p42-onb-field">
            <label htmlFor="p42-onb-name">{L(lang, 'Votre nom de joueur', 'Your player name')}</label>
            <input
              id="p42-onb-name"
              className="p42-onb-input"
              data-testid="onboarding-name"
              type="text"
              value={name}
              maxLength={16}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') enterCasino();
              }}
              placeholder={L(lang, 'Joueur', 'Player')}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'p42-onb-name-error' : undefined}
            />
            {error && (
              <p id="p42-onb-name-error" className="p42-onb-error" role="alert">
                {error}
              </p>
            )}
          </div>

          <p className="p42-onb-legend" id="p42-onb-rooms-label">
            {L(lang, 'Où voulez-vous commencer ?', 'Where do you want to start?')}
          </p>
          <div className="p42-onb-rooms" role="radiogroup" aria-labelledby="p42-onb-rooms-label">
            {STARTER_ROOM_DEFS.map((r) => {
              const active = room === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`p42-onb-room${active ? ' is-active' : ''}`}
                  data-testid={`onboarding-room-${r.id}`}
                  onClick={() => {
                    audio.unlock();
                    audio.click();
                    setRoom(r.id);
                  }}
                >
                  <span className="p42-onb-room__icon" aria-hidden="true">{r.icon}</span>
                  <span className="p42-onb-room__name">{L(lang, r.fr, r.en)}</span>
                  <span className="p42-onb-room__hint">{L(lang, r.hintFr, r.hintEn)}</span>
                </button>
              );
            })}
          </div>

          <div className="p42-onb-actions">
            <button
              type="button"
              className="p42-onb-btn p42-onb-btn--gold"
              data-testid="onboarding-enter"
              disabled={!ready}
              onClick={enterCasino}
            >
              {ready ? L(lang, 'Entrer au casino →', 'Enter the casino →') : L(lang, 'Chargement…', 'Loading…')}
            </button>
            <button
              type="button"
              className="p42-onb-btn p42-onb-btn--ghost"
              data-testid="onboarding-skip"
              onClick={skipAndPlay}
            >
              {L(lang, 'Passer et jouer tout de suite', 'Skip and play right away')}
            </button>
          </div>
        </section>
      </div>,
      document.body,
    );
  }

  // ---------------------------------------------------------------- Tutoriel court non bloquant
  if (tutorialDone) return null;

  return createPortal(
    <aside
      className="p42-onb-tutorial"
      data-testid="onboarding-tutorial"
      role="region"
      aria-label={L(lang, 'Tutoriel de démarrage', 'Getting started tutorial')}
    >
      <div className="p42-onb-tutorial__head">
        <span className="p42-onb-tutorial__icon" aria-hidden="true">{step.icon}</span>
        <h2 className="p42-onb-tutorial__title">{L(lang, step.title.fr, step.title.en)}</h2>
        <span className="p42-onb-tutorial__step">
          {L(lang, `Étape ${tutorialStep + 1} / ${ONBOARDING42_TUTORIAL_STEPS.length}`, `Step ${tutorialStep + 1} / ${ONBOARDING42_TUTORIAL_STEPS.length}`)}
        </span>
      </div>
      <p className="p42-onb-tutorial__body">{L(lang, step.body.fr, step.body.en)}</p>
      <div className="p42-onb-tutorial__dots" aria-hidden="true">
        {ONBOARDING42_TUTORIAL_STEPS.map((_, i) => (
          <span key={i} className={`p42-onb-tutorial__dot${i <= tutorialStep ? ' is-done' : ''}`} />
        ))}
      </div>
      <div className="p42-onb-tutorial__actions">
        <button
          type="button"
          className="p42-onb-btn p42-onb-btn--ghost"
          data-testid="onboarding-tutorial-skip"
          onClick={() => {
            audio.click();
            skipTutorial();
          }}
        >
          {L(lang, 'Passer le tutoriel', 'Skip tutorial')}
        </button>
        <button
          type="button"
          className="p42-onb-btn p42-onb-btn--gold"
          data-testid="onboarding-next"
          onClick={() => {
            audio.click();
            nextTutorial();
          }}
        >
          {tutorialStep >= lastStep ? L(lang, 'Terminer', 'Finish') : L(lang, 'Suivant', 'Next')}
        </button>
      </div>
    </aside>,
    document.body,
  );
}
