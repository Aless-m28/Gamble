import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';

/**
 * Fiche d'une table ou d'un objet interactif : nom, règle en une ligne et
 * état clairement annoncé « disponible à la Phase 4 ». Aucun bouton factice,
 * aucune simulation de résultat.
 */
export default function Phase4Modal() {
  const info = useGameStore((s) => s.phase4);
  if (!info) return null;
  const close = () => {
    const game = getCurrentGame();
    if (game) game.closePhase4();
    else useGameStore.getState().closePhase4();
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="phase4-title">
      <div className="modal__card modal__card--phase4">
        <p className="modal__eyebrow">{info.roomName}</p>
        <h2 id="phase4-title" className="modal__title">
          {info.title}
        </h2>
        <div className="modal__rule" aria-hidden="true" />
        <p className="modal__text">{info.rules}</p>
        <div className="phase4-badge" role="status">
          <span className="phase4-badge__dot" aria-hidden="true" />
          Disponible à la Phase 4
        </div>
        <p className="modal__note">
          Ce jeu n’est pas encore ouvert. Aucune partie n’est simulée et aucun Royal Chip n’est engagé.
          En attendant, les machines à sous de la salle des machines sont jouables.
        </p>
        <div className="modal__actions">
          <button type="button" className="btn btn--gold" onClick={close}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
