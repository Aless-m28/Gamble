import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';
import { L, msg } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

/**
 * Fiche d'une table ou d'un objet interactif : nom, règle en une ligne et
 * état clairement annoncé « disponible à la Phase 4 ». Aucun bouton factice,
 * aucune simulation de résultat.
 */
export default function Phase4Modal() {
  const info = useGameStore((s) => s.phase4);
  const lang = usePolish((s) => s.lang);
  if (!info) return null;
  const close = () => {
    const game = getCurrentGame();
    if (game) game.closePhase4();
    else useGameStore.getState().closePhase4();
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="phase4-title">
      <div className="modal__card modal__card--phase4">
        <p className="modal__eyebrow">{msg(lang, info.roomName)}</p>
        <h2 id="phase4-title" className="modal__title">
          {msg(lang, info.title)}
        </h2>
        <div className="modal__rule" aria-hidden="true" />
        <p className="modal__text">{msg(lang, info.rules)}</p>
        <div className="phase4-badge" role="status">
          <span className="phase4-badge__dot" aria-hidden="true" />
          {L(lang, 'Emplacement décoratif', 'Decorative spot')}
        </div>
        <p className="modal__note">
          {L(lang,
            'Cet emplacement est décoratif : aucun jeu n’y est proposé et aucun Royal Chip n’est engagé. Toutes les tables, bornes et stands du casino sont jouables.',
            'This spot is decorative: no game is offered here and no Royal Chip is at stake. Every table, machine and stand in the casino is playable.')}
        </p>
        <div className="modal__actions">
          <button type="button" className="btn btn--gold" onClick={close}>
            {L(lang, 'Fermer', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
