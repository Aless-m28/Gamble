import { useState } from 'react';
import { audio } from '../audio';
import { QUALITY_MODE_ORDER, QUALITY_PRESETS, type QualityMode } from '../config/settings';
import { useWallet } from '../economy/walletStore';
import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';
import ChallengesPanel from './arcade/ChallengesPanel';

export default function PauseMenu() {
  const quality = useGameStore((s) => s.quality);
  const qualityMode = useGameStore((s) => s.qualityMode);
  const perfVisible = useGameStore((s) => s.perfVisible);
  const isTouch = useGameStore((s) => s.isTouch);
  const muted = useWallet((s) => s.muted);
  const [showChallenges, setShowChallenges] = useState(false);

  const toggleSound = () => {
    audio.unlock();
    useWallet.getState().setMuted(!muted);
  };

  const resume = () => getCurrentGame()?.resume();

  const quitToMenu = () => {
    useGameStore.getState().goToMenu();
    const game = getCurrentGame();
    game?.resetPlayer();
    game?.exitPointerLock();
  };

  return (
    <>
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div className="modal__card modal__card--pause">
        <p className="modal__eyebrow">Royale Casino</p>
        <h2 id="pause-title" className="modal__title">
          Pause
        </h2>
        <div className="modal__rule" aria-hidden="true" />

        <section className="pause-section">
          <h3>Qualité graphique</h3>
          <div className="quality-grid" role="radiogroup" aria-label="Qualité graphique">
            {QUALITY_MODE_ORDER.map((mode) => {
              const label = mode === 'auto' ? 'Auto' : QUALITY_PRESETS[mode as Exclude<QualityMode, 'auto'>].label;
              const active = qualityMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`quality-btn${active ? ' is-active' : ''}`}
                  onClick={() => useGameStore.getState().setQualityMode(mode)}
                >
                  {mode === 'auto' ? `Auto (${QUALITY_PRESETS[quality].label})` : label}
                </button>
              );
            })}
          </div>
          <p className="pause-hint">
            Auto baisse le palier si les images ralentissent. Le changement est immédiat : ombres, reflets, bloom et
            résolution s’adaptent sans recharger la scène.
          </p>
          <button
            type="button"
            className={`btn btn--ghost quality-btn${perfVisible ? ' is-active' : ''}`}
            aria-pressed={perfVisible}
            onClick={() => useGameStore.getState().setPerfVisible(!perfVisible)}
          >
            Diagnostic perf : {perfVisible ? 'affiché' : 'masqué'}
          </button>
        </section>

        <section className="pause-section">
          <h3>Son</h3>
          <div className="pause-sound">
            <button
              type="button"
              className={`quality-btn${!muted ? ' is-active' : ''}`}
              aria-pressed={!muted}
              onClick={() => {
                if (!muted) toggleSound();
              }}
            >
              Son activé
            </button>
            <button
              type="button"
              className={`quality-btn${muted ? ' is-active' : ''}`}
              aria-pressed={muted}
              onClick={() => {
                if (muted) toggleSound();
              }}
            >
              Muet
            </button>
          </div>
          <p className="pause-hint">Rouleaux, gains, jackpot et musique d’ambiance sont synthétisés dans le navigateur.</p>
        </section>

        <section className="pause-section">
          <h3>Progression</h3>
          <div className="pause-hub" role="group" aria-label="Progression">
            {([
              ['profile', '👤 Profil'],
              ['wallet', '💰 Portefeuille'],
              ['missions', '📜 Missions'],
              ['leaderboard', '🏆 Classements'],
              ['achievements', '🎖️ Succès'],
              ['shop', '🛍️ Boutique'],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" className="btn btn--ghost pause-map-btn" onClick={() => useGameStore.getState().openPanel(id)}>
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="pause-section">
          <h3>Multijoueur</h3>
          <button
            type="button"
            className="btn btn--ghost pause-map-btn"
            onClick={() => useGameStore.getState().openPanel('online')}
          >
            Salon multijoueur · joueurs en ligne
          </button>
          <p className="pause-hint">
            Rejoignez de vrais joueurs ou ouvrez une table privée avec code. Hors ligne, le casino reste en solo.
          </p>
        </section>

        <section className="pause-section">
          <h3>Explorer</h3>
          <button
            type="button"
            className="btn btn--ghost pause-map-btn"
            onClick={() => useGameStore.getState().openPanel('map')}
          >
            Plan du casino · voyage rapide
          </button>
          <p className="pause-hint">Le plan permet de se rendre directement dans n’importe laquelle des 10 salles.</p>
        </section>

        <section className="pause-section">
          <h3>Défis du jour</h3>
          <button type="button" className="btn btn--ghost pause-map-btn" onClick={() => setShowChallenges(true)}>
            Voir le défi du jour
          </button>
          <p className="pause-hint">Un défi par jour, renouvelé à minuit, avec une récompense en Royal Chips.</p>
        </section>

        <section className="pause-section">
          <h3>Commandes</h3>
          <ul className="pause-keys">
            {isTouch ? (
              <>
                <li>
                  <kbd>Joystick</kbd> se déplacer
                </li>
                <li>
                  <kbd>Glisser à droite</kbd> regarder autour
                </li>
                <li>
                  <kbd>Interagir</kbd> machine, table ou objet
                </li>
              </>
            ) : (
              <>
                <li>
                  <kbd>ZQSD</kbd> / <kbd>WASD</kbd> se déplacer
                </li>
                <li>
                  <kbd>Souris</kbd> regarder autour
                </li>
                <li>
                  <kbd>E</kbd> interagir (machine, table, objet)
                </li>
                <li>
                  <kbd>Échap</kbd> pause
                </li>
              </>
            )}
          </ul>
        </section>

        <div className="modal__actions modal__actions--stack">
          <button type="button" className="btn btn--gold" onClick={resume}>
            Reprendre
          </button>
          <button type="button" className="btn btn--ghost" onClick={quitToMenu}>
            Retour au menu principal
          </button>
        </div>
      </div>
    </div>
    {showChallenges && (
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pause-challenge-title">
        <div className="modal__card modal__card--wide slot-modal">
          <p className="modal__eyebrow">Royale Casino · Défis quotidiens</p>
          <h2 id="pause-challenge-title" className="modal__title">
            Défi du jour
          </h2>
          <div className="modal__rule" aria-hidden="true" />
          <ChallengesPanel />
          <div className="modal__actions">
            <button type="button" className="btn btn--gold" onClick={() => setShowChallenges(false)}>
              Fermer
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
