import { useGameStore } from '../../game/store';
import { statusLabel } from '../../net/onlineLogic';
import { useOnlineStore } from '../../net/onlineStore';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

/** Indicateur permanent « hors ligne / solo » ou « en ligne » + accès au salon multijoueur. */
export default function OnlineBar() {
  const lang = usePolish((s) => s.lang);
  const configured = useOnlineStore((s) => s.configured);
  const status = useOnlineStore((s) => s.status);
  const online = useOnlineStore((s) => s.lobby.online);
  const profile = useOnlineStore((s) => s.profile);
  const rawLabel = statusLabel(status, online, configured);
  const label = lang === 'en'
    ? rawLabel
      .replace(/^Hors ligne · solo$/, 'Offline · solo')
      .replace(/^En ligne · (\d+) joueurs?$/, (_, n) => `Online · ${n} player${Number(n) > 1 ? 's' : ''}`)
      .replace(/^Connexion…$/, 'Connecting…')
      .replace(/^Serveur injoignable · solo$/, 'Server unreachable · solo')
    : rawLabel;
  const isOnline = status === 'online' && profile !== null;
  const openLobby = () => useGameStore.getState().openPanel('online');

  return (
    <button
      type="button"
      className={`online-bar${isOnline ? ' online-bar--on' : ''}`}
      onClick={openLobby}
      title={L(lang, 'Ouvrir le salon multijoueur', 'Open the multiplayer lobby')}
      aria-label={L(lang, `Multijoueur : ${label}`, `Multiplayer: ${msg(lang, label)}`)}
    >
      <span className={`online-bar__dot${isOnline ? ' online-bar__dot--on' : ''}`} aria-hidden="true" />
      <span className="online-bar__label">{label}</span>
      {isOnline && <span className="online-bar__balance">{Math.round(profile.balance)} RC</span>}
      {!isOnline && configured && <span className="online-bar__cta">{L(lang, 'Se connecter', 'Sign in')}</span>}
    </button>
  );
}
