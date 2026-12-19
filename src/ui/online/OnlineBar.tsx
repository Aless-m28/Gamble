import { useGameStore } from '../../game/store';
import { statusLabel } from '../../net/onlineLogic';
import { useOnlineStore } from '../../net/onlineStore';

/** Indicateur permanent « hors ligne / solo » ou « en ligne » + accès au salon multijoueur. */
export default function OnlineBar() {
  const configured = useOnlineStore((s) => s.configured);
  const status = useOnlineStore((s) => s.status);
  const online = useOnlineStore((s) => s.lobby.online);
  const profile = useOnlineStore((s) => s.profile);
  const label = statusLabel(status, online, configured);
  const isOnline = status === 'online' && profile !== null;
  const openLobby = () => useGameStore.getState().openPanel('online');

  return (
    <button
      type="button"
      className={`online-bar${isOnline ? ' online-bar--on' : ''}`}
      onClick={openLobby}
      title="Ouvrir le salon multijoueur"
      aria-label={`Multijoueur : ${label}`}
    >
      <span className={`online-bar__dot${isOnline ? ' online-bar__dot--on' : ''}`} aria-hidden="true" />
      <span className="online-bar__label">{label}</span>
      {isOnline && <span className="online-bar__balance">{Math.round(profile.balance)} RC</span>}
      {!isOnline && configured && <span className="online-bar__cta">Se connecter</span>}
    </button>
  );
}
