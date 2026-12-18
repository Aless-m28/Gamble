import { useEffect } from 'react';
import { audio } from '../../audio';
import { TABLE_LIST } from '../../data/tables';
import { formatChips, useWallet } from '../../economy/walletStore';
import { getCurrentGame } from '../../game/engineBridge';
import { useGameStore } from '../../game/store';
import { isArcadeKind, useArcadeStore, type ArcadeKind } from '../../games/arcadeStore';
import { BARSTOP_RULES, TARGET_RULES } from '../../games/precision';
import { HIGH_CARD_RULES } from '../../games/highcard';
import { KENO_RULES } from '../../games/keno';
import { LOTTERY_RULES } from '../../games/lottery';
import { SICBO_RULES } from '../../games/sicbo';
import { WHEEL_RULES } from '../../games/wheel';
import { CHALLENGES_RULES } from '../../games/challenges';
import type { TableInfo } from '../../three/scenes/rooms/types';
import ChallengesPanel from './ChallengesPanel';
import { HighCardGame, SicBoGame, WheelGame } from './ArcadeGames';
import { KenoGame, LotteryGame, PrecisionGame } from './ArcadeCasino';

const GAME_LABEL: Record<string, string> = {
  wheel: 'Roue de la Fortune',
  highcard: 'High Card',
  sicbo: 'Sic Bo',
  keno: 'Keno',
  lottery: 'Loterie virtuelle',
  challenge: 'Défi du jour',
  barstop: 'Arrêt parfait',
  target: 'Lancer sur cible',
  roulette: 'Roulette',
  blackjack: 'Blackjack',
  baccarat: 'Baccarat',
  poker: 'Poker Texas Hold’em',
  craps: 'Craps',
  precision: 'Mini-jeu de précision',
};

function rulesFor(kind: ArcadeKind): string {
  switch (kind) {
    case 'wheel':
      return WHEEL_RULES;
    case 'highcard':
      return HIGH_CARD_RULES;
    case 'sicbo':
      return SICBO_RULES;
    case 'keno':
      return KENO_RULES;
    case 'lottery':
      return LOTTERY_RULES;
    case 'challenge':
      return CHALLENGES_RULES;
    case 'barstop':
      return BARSTOP_RULES;
    case 'target':
      return TARGET_RULES;
  }
}

function formatTime(at: number): string {
  return at ? new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
}

/**
 * Écran plein d'un jeu Phase 4c, ouvert depuis son objet 3D (stand, borne, table).
 * La scène 3D reste derrière ; cet écran gère le jeu, le portefeuille, les règles et l'historique.
 */
export default function ArcadeOverlay({ info }: { info: TableInfo }) {
  const kind = isArcadeKind(info.kind) ? info.kind : null;
  const def = TABLE_LIST.find((t) => t.name === info.title);
  const tableId = def?.id ?? info.kind;

  const tableName = useArcadeStore((s) => s.tableName) || info.title;
  const roomName = useArcadeStore((s) => s.roomName) || info.roomName;
  const overlay = useArcadeStore((s) => s.overlay);
  const banner = useArcadeStore((s) => s.banner);
  const roundToken = useArcadeStore((s) => s.roundToken);
  const notice = useArcadeStore((s) => s.notice);
  const wheelSpinning = useArcadeStore((s) => s.wheelSpinning);
  const hcBusy = useArcadeStore((s) => s.hcBusy);
  const sicboRolling = useArcadeStore((s) => s.sicboRolling);
  const kenoDrawing = useArcadeStore((s) => s.kenoDrawing);
  const balance = useWallet((s) => s.balance);
  const muted = useWallet((s) => s.muted);
  const historyAll = useWallet((s) => s.tableHistory);

  // Ouvre la session du jeu et la referme en quittant l'écran.
  useEffect(() => {
    if (!kind) return;
    useArcadeStore.getState().open(kind, tableId, info.title, info.roomName);
    return () => {
      useArcadeStore.getState().close();
    };
  }, [kind, tableId, info.title, info.roomName]);

  // Filets de sécurité de fin d'animation (même délai que les animations CSS).
  useEffect(() => {
    if (!wheelSpinning) return;
    const id = window.setTimeout(() => useArcadeStore.getState().finishWheel(), 3350);
    return () => window.clearTimeout(id);
  }, [wheelSpinning]);

  useEffect(() => {
    if (!hcBusy) return;
    const id = window.setTimeout(() => useArcadeStore.getState().finishHighCard(), 1700);
    return () => window.clearTimeout(id);
  }, [hcBusy]);

  useEffect(() => {
    if (!sicboRolling) return;
    const id = window.setTimeout(() => useArcadeStore.getState().finishSicbo(), 1850);
    return () => window.clearTimeout(id);
  }, [sicboRolling]);

  useEffect(() => {
    if (!kenoDrawing) return;
    const id = window.setTimeout(() => useArcadeStore.getState().finishKeno(), 2850);
    return () => window.clearTimeout(id);
  }, [kenoDrawing]);

  if (!kind) return null;

  const close = () => {
    useArcadeStore.getState().close();
    const game = getCurrentGame();
    if (game) game.closePhase4();
    else useGameStore.getState().closePhase4();
  };

  const toggleMute = () => {
    audio.unlock();
    useWallet.getState().setMuted(!muted);
    if (muted) audio.click();
  };

  const quit = () => {
    audio.unlock();
    if (useArcadeStore.getState().busy) {
      useArcadeStore.setState({ notice: 'Impossible de quitter pendant une animation : attendez la fin.' });
      audio.error();
      return;
    }
    close();
  };

  const openOverlay = (o: 'rules' | 'history') => {
    audio.unlock();
    audio.click();
    useArcadeStore.getState().openOverlay(o);
  };

  const entries = historyAll.filter((e) => (kind === 'challenge' ? e.game === 'challenge' : e.tableId === tableId));
  const totalStaked = entries.reduce((sum, e) => sum + e.staked, 0);
  const totalReturned = entries.reduce((sum, e) => sum + e.returned, 0);
  const net = totalReturned - totalStaked;
  const isPrecision = kind === 'barstop' || kind === 'target';

  return (
    <div className={`arcade arcade--${kind}`}>
      <header className="slot__top table__top">
        <div className="slot__title">
          <p className="slot__eyebrow">{roomName}</p>
          <h1 className="slot__name">{tableName}</h1>
        </div>
        <div className="slot__actions">
          <div className="wallet-pill wallet-pill--slot" title="Solde virtuel">
            <span className="wallet-pill__chip" aria-hidden="true" />
            <span className="wallet-pill__value">{formatChips(balance)}</span>
            <span className="wallet-pill__unit">Royal Chips</span>
          </div>
          <button type="button" className="slot-icon-btn" onClick={toggleMute} aria-pressed={muted} title={muted ? 'Activer le son' : 'Couper le son'}>
            {muted ? 'Muet' : 'Son'}
          </button>
          <button type="button" className="slot-icon-btn" onClick={() => openOverlay('rules')}>
            Règles
          </button>
          <button type="button" className="slot-icon-btn" onClick={() => openOverlay('history')}>
            Historique
          </button>
          <button type="button" className="slot-icon-btn slot-icon-btn--quit" onClick={quit}>
            Quitter
          </button>
        </div>
      </header>

      {banner && (
        <div
          key={`banner-${roundToken}`}
          className={`table__banner ${banner.won ? 'is-win' : banner.net === 0 ? 'is-push' : 'is-lose'}`}
          role="status"
          aria-live="polite"
        >
          <strong className="table__banner-title">{banner.title}</strong>
          <span className="table__banner-net">
            {banner.net >= 0 ? '+' : '−'}
            {formatChips(Math.abs(banner.net))} RC
          </span>
          <span className="table__banner-detail">{banner.detail}</span>
        </div>
      )}

      {kind === 'wheel' && <WheelGame />}
      {kind === 'highcard' && <HighCardGame />}
      {kind === 'sicbo' && <SicBoGame />}
      {kind === 'keno' && <KenoGame />}
      {kind === 'lottery' && <LotteryGame />}
      {isPrecision && <PrecisionGame />}
      {kind === 'challenge' && (
        <div className="table-stage ch-wrap">
          <ChallengesPanel />
        </div>
      )}

      {notice && kind === 'challenge' && <p className="table-dock__warn ch__notice">{notice}</p>}

      {overlay === 'rules' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="arcade-rules-title">
          <div className="modal__card modal__card--wide slot-modal">
            <p className="modal__eyebrow">{tableName}</p>
            <h2 id="arcade-rules-title" className="modal__title">
              Règles du jeu
            </h2>
            <div className="modal__rule" aria-hidden="true" />
            <p className="table-rules__text">{rulesFor(kind)}</p>
            <div className="modal__actions">
              <button
                type="button"
                className="btn btn--gold"
                onClick={() => {
                  audio.click();
                  useArcadeStore.getState().closeOverlay();
                }}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {overlay === 'history' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="arcade-history-title">
          <div className="modal__card modal__card--wide slot-modal">
            <p className="modal__eyebrow">{tableName} · Vos parties</p>
            <h2 id="arcade-history-title" className="modal__title">
              Historique
            </h2>
            <div className="modal__rule" aria-hidden="true" />
            <div className="history-stats">
              <div>
                <span className="history-stats__label">Parties jouées</span>
                <span className="history-stats__value">{entries.length}</span>
              </div>
              <div>
                <span className="history-stats__label">Misé</span>
                <span className="history-stats__value">{formatChips(totalStaked)}</span>
              </div>
              <div>
                <span className="history-stats__label">Rendu</span>
                <span className="history-stats__value history-stats__value--win">{formatChips(totalReturned)}</span>
              </div>
              <div>
                <span className="history-stats__label">Résultat net</span>
                <span className={`history-stats__value ${net >= 0 ? 'history-stats__value--win' : 'history-stats__value--lose'}`}>
                  {net >= 0 ? '+' : '−'}
                  {formatChips(Math.abs(net))}
                </span>
              </div>
            </div>
            <p className="slot-modal__hint">
              {entries.length > 0
                ? 'Les 60 dernières parties tous jeux confondus sont conservées dans ce navigateur.'
                : 'Aucune partie jouée ici pour le moment.'}
            </p>
            {entries.length > 0 && (
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead>
                    <tr>
                      <th scope="col">Heure</th>
                      <th scope="col">Détail</th>
                      <th scope="col">Misé</th>
                      <th scope="col">Rendu</th>
                      <th scope="col">Net</th>
                      <th scope="col">Solde</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.slice(0, 30).map((entry) => (
                      <tr key={entry.id} className={entry.net > 0 ? 'is-win' : 'is-lose'}>
                        <td>
                          {formatTime(entry.at)}
                          <span className="history-table__detail">{GAME_LABEL[entry.game] ?? entry.game}</span>
                        </td>
                        <td className="history-table__detail-cell">{entry.detail}</td>
                        <td>{formatChips(entry.staked)}</td>
                        <td>{entry.returned > 0 ? `+${formatChips(entry.returned)}` : '0'}</td>
                        <td>
                          {entry.net >= 0 ? '+' : '−'}
                          {formatChips(Math.abs(entry.net))}
                        </td>
                        <td>{formatChips(entry.balanceAfter)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="modal__actions">
              <button
                type="button"
                className="btn btn--gold"
                onClick={() => {
                  audio.click();
                  useArcadeStore.getState().closeOverlay();
                }}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
