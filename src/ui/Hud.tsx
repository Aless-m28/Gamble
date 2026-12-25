import { useEffect, useRef, useState } from 'react';
import { GAME_INFO } from '../config/settings';
import { zoneName } from '../data/rooms';
import { getTable } from '../data/tables';
import { getCurrentGame } from '../game/engineBridge';
import { formatChips } from '../economy/walletStore';
import { useBankBalance } from '../economy/bank';
import { useGameStore } from '../game/store';
import { L, msg } from '../polish/polish';
import { usePolish } from '../polish/polishStore';
import RankBadge from './phase26/RankBadge';
import RoyalCrest from './RoyalCrest';
import HelpButton from './help/HelpButton';
import { roomHelpId } from './help/roomHelp';
import FullscreenButton from './FullscreenButton';

export default function Hud() {
  const lang = usePolish((s) => s.lang);
  const prompt = useGameStore((s) => s.prompt);
  const isTouch = useGameStore((s) => s.isTouch);
  const room = useGameStore((s) => s.room);
  const balance = useBankBalance();
  // Phase 22 : le HUD s'efface quand le joueur ne fait rien, revient au moindre geste
  // ou dès qu'une interaction est possible. Le centre reste toujours lisible.
  const [quiet, setQuiet] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => {
    const wake = () => {
      setQuiet(false);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setQuiet(true), 3600);
    };
    wake();
    const events: Array<keyof WindowEventMap> = ['keydown', 'mousemove', 'pointerdown', 'wheel', 'touchstart'];
    for (const ev of events) window.addEventListener(ev, wake, { passive: true });
    return () => {
      for (const ev of events) window.removeEventListener(ev, wake);
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  return (
    <div className={`hud${quiet && !prompt ? ' hud--quiet' : ''}`}>
      <div className="hud__top" data-help="hud-room">
        <div className="hud__topleft">
          <div className="brand brand--small">
            <span className="brand__mark" aria-hidden="true">
              <RoyalCrest className="brand__crest" />
            </span>
            <span className="brand__name">{GAME_INFO.title}</span>
          </div>
          {room && (
            <div className="hud__room" role="status" aria-live="polite">
              <span className="hud__room-pin" aria-hidden="true" />
              {msg(lang, zoneName(room))}
            </div>
          )}
        </div>
        <div className="hud__topright">
          <RankBadge compact />
          <div className="wallet-pill wallet-pill--hud" data-help="hud-wallet" title={L(lang, 'Solde virtuel', 'Virtual balance')}>
            <span className="wallet-pill__chip" aria-hidden="true" />
            <span className="wallet-pill__value">{formatChips(balance)}</span>
            <span className="wallet-pill__unit">{GAME_INFO.currency}</span>
          </div>
          <HelpButton id={roomHelpId(room ?? 'hall')} dataHelp="hud-help" />
          <div
            className="hud__compass"
            title={L(
              lang,
              'Boussole : la flèche indique le nord du casino',
              'Compass: the arrow points to the casino’s north',
            )}
            aria-label={L(lang, 'Boussole', 'Compass')}
          >
            <span className="hud__compass-needle" aria-hidden="true">
              <i className="hud__compass-north">N</i>
            </span>
          </div>
        </div>
      </div>

      <FullscreenButton />

      <button
        type="button"
        className="hud__fast-travel"
        data-help="hud-fast-travel"
        title={L(lang, 'Plan du casino / voyage rapide (touches M ou T)', 'Casino map / fast travel (M or T key)')}
        onClick={() => useGameStore.getState().toggleFastTravel()}
      >
        <span aria-hidden="true">🧭</span> {L(lang, 'Plan / Voyage rapide', 'Map / Fast travel')} <kbd>M</kbd>
      </button>

      {(room === 'stud' || room === 'cercle') && (
        <div className="hud__table-travel" role="group" aria-label={L(lang, 'Aller à la table', 'Go to the table')}>
          {(room === 'stud'
            ? ['stud-threecard-1', 'stud-letitride-1']
            : ['cercle-caribbeanstud-1', 'cercle-casinowar-1']
          ).map((id, i) => {
            const t = getTable(id);
            if (!t) return null;
            const short = t.name.split(' · ')[0];
            return (
              <button
                key={id}
                type="button"
                className="btn btn--gold btn--compact hud__table-travel-btn"
                data-testid={`hud-table-travel-${id}`}
                onClick={() => getCurrentGame()?.teleportToTable(id)}
              >
                {i === 0 ? '🃏' : '🎲'} {L(lang, `Aller à ${short}`, `Go to ${short}`)}
              </button>
            );
          })}
        </div>
      )}

      {!isTouch && <div className="hud__crosshair" aria-hidden="true" />}


      {prompt && (
        <div className="hud__prompt" role="status">
          {isTouch ? (
            <span className="hud__prompt-label">{msg(lang, prompt.label)}</span>
          ) : (
            <>
              <kbd>E</kbd>
              <span>{msg(lang, prompt.label)}</span>
            </>
          )}
        </div>
      )}

      <div className="hud__bottom">
        {isTouch ? (
          <p className="hud__hint">
            {L(lang, 'Joystick pour marcher · glissez à droite pour regarder', 'Joystick to walk · drag on the right to look around')}
          </p>
        ) : (
          <p className="hud__hint">
            <kbd>Z</kbd>
            <kbd>Q</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> {L(lang, 'se déplacer', 'move')} · {L(lang, 'souris', 'mouse')} {L(lang, 'regarder', 'look')} · <kbd>E</kbd>{' '}
            {L(lang, 'interagir', 'interact')} · <kbd>M</kbd> {L(lang, 'plan', 'map')} · <kbd>{L(lang, 'Échap', 'Esc')}</kbd> {L(lang, 'menu', 'menu')}
          </p>
        )}
        <button
          type="button"
          data-help="hud-pause"
          className="hud__pause"
          aria-label={L(lang, 'Ouvrir le menu pause', 'Open the pause menu')}
          onClick={() => useGameStore.getState().setPaused(true)}
        >
          {isTouch ? 'Pause' : L(lang, 'Échap', 'Esc')}
        </button>
      </div>
    </div>
  );
}
