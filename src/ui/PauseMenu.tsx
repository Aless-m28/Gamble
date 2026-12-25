import { useState } from 'react';
import { QUALITY_MODE_ORDER, QUALITY_PRESETS, type QualityMode } from '../config/settings';
import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';
import AudioPanel from './AudioPanel';
import ChallengesPanel from './arcade/ChallengesPanel';
import BoutiquePanel from './phase39/BoutiquePanel';
import { L, msg } from '../polish/polish';
import { usePolish } from '../polish/polishStore';
import { isDevMode } from '../config/devMode';
import { readCercleSession, readSlotSession, readStudSession, readTableSession, writeCercleSession, writeSlotSession, writeStudSession, writeTableSession } from '../games/sessionPersist';
import { useTableStore } from '../games/tableStore';
import { useSlotStore } from '../slots/slotStore';

export default function PauseMenu() {
  const quality = useGameStore((s) => s.quality);
  const qualityMode = useGameStore((s) => s.qualityMode);
  const perfVisible = useGameStore((s) => s.perfVisible);
  const isTouch = useGameStore((s) => s.isTouch);
  const lang = usePolish((s) => s.lang);
  const dev = isDevMode();
  const [showChallenges, setShowChallenges] = useState(false);
  const [showBoutique, setShowBoutique] = useState(false);

  const resume = () => getCurrentGame()?.resume();

  const quitToMenu = () => {
    // Lot 37 : quitter vers l'accueil garde la sauvegarde pour proposer « Reprendre ta partie ».
    const tableSnap = readTableSession();
    const slotSnap = readSlotSession();
    const cercleSnap = readCercleSession();
    const studSnap = readStudSession();
    useGameStore.getState().goToMenu();
    const game = getCurrentGame();
    if (game) {
      // Lot 38 : quitter en cours de main ne règle pas la main en abandon et ne
      // crédite aucune récompense ; l'instantané reste intact pour la reprise.
      game.resetPlayer(true);
      game.exitPointerLock();
    } else {
      const table = useTableStore.getState();
      if (table.tableId) table.leaveTable({ preserve: true });
      const slot = useSlotStore.getState();
      if (slot.machineId) slot.leaveMachine();
    }
    if (tableSnap) writeTableSession(tableSnap);
    else if (slotSnap) writeSlotSession(slotSnap);
    else if (cercleSnap) writeCercleSession(cercleSnap);
    else if (studSnap) writeStudSession(studSnap);
  };

  return (
    <>
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div className="modal__card modal__card--pause">
        <p className="modal__eyebrow">Royale Casino</p>
        <h2 id="pause-title" className="modal__title">
          {L(lang, 'Pause', 'Paused')}
        </h2>
        <div className="modal__rule" aria-hidden="true" />

        <section className="pause-section">
          <h3>{L(lang, 'Qualité graphique', 'Graphics quality')}</h3>
          <div className="quality-grid" role="radiogroup" aria-label={L(lang, 'Qualité graphique', 'Graphics quality')}>
            {QUALITY_MODE_ORDER.map((mode) => {
              const label = mode === 'auto' ? 'Auto' : msg(lang, QUALITY_PRESETS[mode as Exclude<QualityMode, 'auto'>].label);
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
                  {mode === 'auto' ? `Auto (${msg(lang, QUALITY_PRESETS[quality].label)})` : label}
                </button>
              );
            })}
          </div>
          <p className="pause-hint">
            {L(lang,
              'Auto baisse le palier si les images ralentissent. Le changement est immédiat : ombres, reflets, bloom et résolution s’adaptent sans recharger la scène.',
              'Auto lowers the preset when frame rate drops. Changes apply instantly: shadows, reflections, bloom and resolution adapt without reloading the scene.')}
          </p>
          {dev && (
            <button
              type="button"
              className={`btn btn--ghost quality-btn${perfVisible ? ' is-active' : ''}`}
              aria-pressed={perfVisible}
              onClick={() => useGameStore.getState().setPerfVisible(!perfVisible)}
            >
              {L(lang, `Diagnostic perf : ${perfVisible ? 'affiché' : 'masqué'}`, `Perf diagnostics: ${perfVisible ? 'shown' : 'hidden'}`)}
            </button>
          )}
        </section>

        <section className="pause-section">
          <h3>{L(lang, 'Son', 'Sound')}</h3>
          <AudioPanel />
        </section>

        <section className="pause-section">
          <h3>{L(lang, 'Progression', 'Progress')}</h3>
          <div className="pause-hub" role="group" aria-label={L(lang, 'Progression', 'Progress')}>
            {([
              ['career', L(lang, '🎬 Carrière', '🎬 Career')],
              ['league', L(lang, '🏆 Ligue hebdomadaire', '🏆 Weekly League')],
              ['profile', L(lang, '👤 Profil', '👤 Profile')],
              ['wallet', L(lang, '💰 Portefeuille', '💰 Wallet')],
              ['missions', L(lang, '📜 Missions', '📜 Missions')],
              ['leaderboard', L(lang, '🏆 Classements', '🏆 Leaderboards')],
              ['achievements', L(lang, '🎖️ Succès', '🎖️ Achievements')],
              ['shop', L(lang, '🛍️ Boutique', '🛍️ Shop')],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" className="btn btn--ghost pause-map-btn" onClick={() => useGameStore.getState().openPanel(id)}>
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="pause-section">
          <h3>{L(lang, 'Multijoueur entre amis', 'Play with friends')}</h3>
          <button
            type="button"
            className="btn btn--ghost pause-map-btn"
            onClick={() => useGameStore.getState().openPanel('online')}
          >
            {L(lang, 'Multi entre amis · poker, blackjack & roulette (entraînement)', 'Play with friends · poker, blackjack & roulette (practice)')}
          </button>
          <p className="pause-hint">
            {L(lang, 'Sans serveur ni compte : l’hôte ouvre la table dans son navigateur, les autres rejoignent par code court (ou code long). Jetons d’entraînement uniquement : le solde solo ne bouge pas.', 'No server, no account: the host opens the table in their browser, friends join with a short code (or a long code). Practice chips only: your solo balance never changes.')}
          </p>
        </section>

        <section className="pause-section">
          <h3>{L(lang, 'Explorer', 'Explore')}</h3>
          <button
            type="button"
            className="btn btn--ghost pause-map-btn"
            onClick={() => useGameStore.getState().openPanel('map')}
          >
            {L(lang, 'Plan du casino · voyage rapide', 'Casino map · fast travel')}
          </button>
          <button
            type="button"
            className="btn btn--gold pause-map-btn p39-pause-boutique"
            onClick={() => setShowBoutique(true)}
          >
            {L(lang, '🛍️ Boutique du Royale · décors, tenues, luxe', '🛍️ Royale Shop · decor, outfits, luxury')}
          </button>
          <p className="pause-hint">{L(lang, 'Le plan permet de se rendre directement dans n’importe laquelle des 21 salles.', 'The map takes you straight to any of the 21 rooms.')}</p>
        </section>

        <section className="pause-section">
          <h3>{L(lang, 'Tournois & événements', 'Tournaments & events')}</h3>
          <button
            type="button"
            className="btn btn--gold pause-map-btn p41-pause-tournament"
            data-testid="pause-p41-tournament"
            onClick={() => useGameStore.getState().openP41('tournament')}
          >
            {L(lang, '🏆 Tournoi Royal en direct · buy-in 300 RC', '🏆 Royal Live Tournament · 300 RC buy-in')}
          </button>
          <button
            type="button"
            className="btn btn--gold pause-map-btn p41-pause-events"
            data-testid="pause-p41-events"
            onClick={() => useGameStore.getState().openP41('events')}
          >
            {L(lang, '🎆 Événements saisonniers · bonus & récompenses exclusives', '🎆 Seasonal events · bonuses & exclusive rewards')}
          </button>
          {dev && (
            <button
              type="button"
              className="btn btn--ghost pause-map-btn"
              data-testid="pause-p41-tracking"
              onClick={() => useGameStore.getState().openP41('tracking')}
            >
              {L(lang, '🎯 Suivi des succès & missions Phase 41', '🎯 Phase 41 achievements & missions tracking')}
            </button>
          )}
        </section>

        <section className="pause-section">
          <h3>{L(lang, 'Défis du jour', 'Daily challenges')}</h3>
          <button type="button" className="btn btn--ghost pause-map-btn" onClick={() => setShowChallenges(true)}>
            {L(lang, 'Voir le défi du jour', 'View today’s challenge')}
          </button>
          <p className="pause-hint">{L(lang, 'Un défi par jour, renouvelé à minuit, avec une récompense en Royal Chips.', 'One challenge per day, renewed at midnight, with a Royal Chips reward.')}</p>
        </section>

        <section className="pause-section">
          <h3>{L(lang, 'Commandes', 'Controls')}</h3>
          <ul className="pause-keys">
            {isTouch ? (
              <>
                <li>
                  <kbd>Joystick</kbd> {L(lang, 'se déplacer', 'move')}
                </li>
                <li>
                  <kbd>{L(lang, 'Glisser à droite', 'Drag right')}</kbd> {L(lang, 'regarder autour', 'look around')}
                </li>
                <li>
                  <kbd>{L(lang, 'Pincer', 'Pinch')}</kbd> {L(lang, 'zoomer (écarter les doigts)', 'zoom (spread your fingers)')}
                </li>
                <li>
                  <kbd>{L(lang, 'Interagir', 'Interact')}</kbd> {L(lang, 'machine, table ou objet', 'machine, table or object')}
                </li>
              </>
            ) : (
              <>
                <li>
                  <kbd>ZQSD</kbd> / <kbd>WASD</kbd> {L(lang, 'se déplacer', 'move')}
                </li>
                <li>
                  <kbd>{L(lang, 'Souris', 'Mouse')}</kbd> {L(lang, 'regarder autour', 'look around')}
                </li>
                <li>
                  <kbd>E</kbd> {L(lang, 'interagir (machine, table, objet)', 'interact (machine, table, object)')}
                </li>
                <li>
                  <kbd>{L(lang, 'Molette', 'Wheel')}</kbd> {L(lang, 'zoomer la caméra', 'zoom the camera')}
                </li>
                <li>
                  <kbd>{L(lang, 'Échap', 'Esc')}</kbd> {L(lang, 'pause', 'pause')}
                </li>
              </>
            )}
          </ul>
        </section>

        <div className="modal__actions modal__actions--stack">
          <button type="button" className="btn btn--gold" onClick={resume}>
            {L(lang, 'Reprendre', 'Resume')}
          </button>
          <button type="button" className="btn btn--ghost" onClick={quitToMenu}>
            {L(lang, 'Retour au menu principal', 'Back to main menu')}
          </button>
        </div>
      </div>
    </div>
    {showChallenges && (
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pause-challenge-title">
        <div className="modal__card modal__card--wide slot-modal">
          <p className="modal__eyebrow">{L(lang, 'Royale Casino · Défis quotidiens', 'Royale Casino · Daily challenges')}</p>
          <h2 id="pause-challenge-title" className="modal__title">
            {L(lang, 'Défi du jour', 'Daily challenge')}
          </h2>
          <div className="modal__rule" aria-hidden="true" />
          <ChallengesPanel />
          <div className="modal__actions">
            <button type="button" className="btn btn--gold" onClick={() => setShowChallenges(false)}>
              {L(lang, 'Fermer', 'Close')}
            </button>
          </div>
        </div>
      </div>
    )}
    {showBoutique && <BoutiquePanel onClose={() => setShowBoutique(false)} />}
    </>
  );
}
