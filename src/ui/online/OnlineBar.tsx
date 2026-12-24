import { useGameStore } from '../../game/store';
import { useOnlineStore } from '../../net/onlineStore';
import { countSeatedPlayers } from '../../net/onlineLogic';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

/**
 * Accès permanent au multi « entre amis » (entraînement, pair à pair).
 * Aucun serveur, aucun compte : le bouton ouvre le salon local.
 */
export default function OnlineBar() {
  const lang = usePolish((s) => s.lang);
  const mode = useOnlineStore((s) => s.mode);
  const roomCode = useOnlineStore((s) => s.roomCode);
  const status = useOnlineStore((s) => s.p2pStatus);
  const table = useOnlineStore((s) => s.table);
  const active = mode !== 'idle';
  const connected = status === 'connected';
  const waiting = active && (status === 'waiting' || status === 'starting' || status === 'connecting');
  const label = active
    ? `${L(lang, 'Salle', 'Room')} ${roomCode || '…'} · ${L(lang, 'entraînement', 'practice')}`
    : L(lang, 'Entre amis · entraînement', 'Play with friends · practice');
  // Lot 17 : pastille = nombre réel de joueurs assis (humains et bots).
  const humans = countSeatedPlayers(table);
  const openLobby = () => useGameStore.getState().openPanel('online');
  return (
    <button
      type="button"
      className={`online-bar${active ? ' online-bar--on' : ''}`}
      onClick={openLobby}
      title={L(lang, 'Ouvrir le multi entre amis (sans serveur, jetons d’entraînement)', 'Open play-with-friends multiplayer (serverless, practice chips)')}
      aria-label={L(lang, `Multi entre amis : ${label}`, `Play with friends: ${msg(lang, label)}`)}
    >
      <span className={`online-bar__dot${connected ? ' online-bar__dot--on' : ''}`} aria-hidden="true" />
      <span className="online-bar__label">{label}</span>
      {active && (
        <span className="online-bar__balance">
          {waiting ? L(lang, 'en attente', 'waiting') : `${humans} ${L(lang, humans > 1 ? 'joueurs' : 'joueur', humans > 1 ? 'players' : 'player')}`}
        </span>
      )}
      {!active && <span className="online-bar__cta">{L(lang, 'Jouer', 'Play')}</span>}
    </button>
  );
}
