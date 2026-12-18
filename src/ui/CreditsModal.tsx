import { GAME_INFO } from '../config/settings';
import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';

export default function CreditsModal() {
  const close = () => {
    const store = useGameStore.getState();
    if (store.screen === 'playing') getCurrentGame()?.closePanelAndResume();
    else store.closePanel();
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="credits-title">
      <div className="modal__card">
        <p className="modal__eyebrow">À propos</p>
        <h2 id="credits-title" className="modal__title">
          Crédits
        </h2>
        <div className="modal__rule" aria-hidden="true" />
        <p className="modal__text">{GAME_INFO.creditsBody}</p>
        <dl className="modal__facts">
          <div>
            <dt>Monnaie</dt>
            <dd>{GAME_INFO.currency} (virtuelle)</dd>
          </div>
          <div>
            <dt>Solde de départ</dt>
            <dd>{GAME_INFO.startingChips.toLocaleString('fr-FR')} Royal Chips</dd>
          </div>
          <div>
            <dt>Technologies</dt>
            <dd>TypeScript · React · Three.js · Vite · Zustand</dd>
          </div>
          <div>
            <dt>Modèles 3D</dt>
            <dd>Générés par code en meshes et matériaux PBR, exportables en GLB</dd>
          </div>
        </dl>
        <p className="modal__note">
          Phase 1 — Fondations : hall principal explorable, contrôles PC et mobile, premier modèle 3D. Les jeux
          d’argent (machines à sous, tables) arrivent dans les phases suivantes.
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
