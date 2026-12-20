import { useBankBalance } from '../../economy/bank';
import { useEffect } from 'react';
import { audio } from '../../audio';
import { TABLE_LIST } from '../../data/tables';
import { formatChips, useWallet } from '../../economy/walletStore';
import { useDemoLedger } from '../../economy/demoLedger';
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
import { arcadeRtpKey, rtpLine } from '../../games/rtp';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import type { TableInfo } from '../../three/scenes/rooms/types';
import ChallengesPanel from './ChallengesPanel';
import { HighCardGame, SicBoGame, WheelGame } from './ArcadeGames';
import { KenoGame, LotteryGame, PrecisionGame } from './ArcadeCasino';
import HelpButton from '../help/HelpButton';
import type { HelpId } from '../help/helpContent';

function arcadeHelpId(kind: ArcadeKind): HelpId {
  if (kind === 'wheel') return 'roue';
  if (kind === 'sicbo') return 'sicbo';
  if (kind === 'keno') return 'keno';
  if (kind === 'lottery') return 'bingo';
  if (kind === 'challenge') return 'challenge';
  if (kind === 'barstop' || kind === 'target') return 'precision';
  return 'highcard';
}

function gameLabel(lang: Lang, game: string): string {
  switch (game) {
    case 'wheel':
      return L(lang, 'Roue de la Fortune', 'Wheel of Fortune');
    case 'highcard':
      return 'High Card';
    case 'sicbo':
      return 'Sic Bo';
    case 'keno':
      return 'Keno';
    case 'lottery':
      return L(lang, 'Loterie virtuelle', 'Virtual lottery');
    case 'challenge':
      return L(lang, 'Défi du jour', 'Daily challenge');
    case 'barstop':
      return L(lang, 'Arrêt parfait', 'Perfect stop');
    case 'target':
      return L(lang, 'Lancer sur cible', 'Target throw');
    case 'roulette':
      return L(lang, 'Roulette', 'Roulette');
    case 'blackjack':
      return 'Blackjack';
    case 'baccarat':
      return 'Baccarat';
    case 'poker':
      return L(lang, 'Poker Texas Hold’em', 'Texas Hold’em Poker');
    case 'craps':
      return 'Craps';
    case 'precision':
      return L(lang, 'Mini-jeu de précision', 'Precision mini-game');
    default:
      return game;
  }
}

function rulesFor(kind: ArcadeKind, lang: Lang): string {
  switch (kind) {
    case 'wheel':
      return msg(lang, WHEEL_RULES);
    case 'highcard':
      return msg(lang, HIGH_CARD_RULES);
    case 'sicbo':
      return msg(lang, SICBO_RULES);
    case 'keno':
      return msg(lang, KENO_RULES);
    case 'lottery':
      return msg(lang, LOTTERY_RULES);
    case 'challenge':
      return msg(lang, CHALLENGES_RULES);
    case 'barstop':
      return msg(lang, BARSTOP_RULES);
    case 'target':
      return msg(lang, TARGET_RULES);
  }
}

function formatTime(lang: Lang, at: number): string {
  return at
    ? new Date(at).toLocaleTimeString(lang === 'en' ? 'en-US' : 'fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '—';
}

/**
 * Écran plein d'un jeu Phase 4c, ouvert depuis son objet 3D (stand, borne, table).
 * La scène 3D reste derrière ; cet écran gère le jeu, le portefeuille, les règles et l'historique.
 */
export default function ArcadeOverlay({ info }: { info: TableInfo }) {
  const lang = usePolish((s) => s.lang);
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
  const balance = useBankBalance();
  const muted = useWallet((s) => s.muted);
  const realHistory = useWallet((s) => s.tableHistory);
  const demoHistory = useDemoLedger((s) => s.tableHistory);
  const demoActive = usePolish((s) => s.demo.active);
  const historyAll = demoActive ? demoHistory : realHistory;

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

  useEffect(() => {
    const onLeave = () => {
      const st = useArcadeStore.getState();
      if (st.wheelSpinning) st.finishWheel();
      if (st.hcBusy) st.finishHighCard();
      if (st.sicboRolling) st.finishSicbo();
      if (st.kenoDrawing) st.finishKeno();
      if (st.precState === 'running') st.stopPrecision();
      st.close();
      const game = getCurrentGame();
      if (game) game.closePhase4();
      else useGameStore.getState().closePhase4();
    };
    window.addEventListener('royale-leave-table', onLeave);
    return () => window.removeEventListener('royale-leave-table', onLeave);
  }, [kind]);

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
    // Phase 18 : on peut quitter à tout moment ; une animation en cours est
    // réglée immédiatement (gain crédité) avant de fermer l'écran.
    const st = useArcadeStore.getState();
    if (st.wheelSpinning) st.finishWheel();
    if (st.hcBusy) st.finishHighCard();
    if (st.sicboRolling) st.finishSicbo();
    if (st.kenoDrawing) st.finishKeno();
    if (st.precState === 'running') st.stopPrecision();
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
          <p className="slot__eyebrow">{roomName}{demoActive ? ` · ${L(lang, 'Mode démo', 'Demo mode')}` : ''}</p>
          <h1 className="slot__name">{msg(lang, tableName)}</h1>
        </div>
        <div className="slot__actions">
          <div className="wallet-pill wallet-pill--slot" title={L(lang, 'Solde virtuel', 'Virtual balance')}>
            <span className="wallet-pill__chip" aria-hidden="true" />
            <span className="wallet-pill__value">{formatChips(balance)}</span>
            <span className="wallet-pill__unit">Royal Chips</span>
          </div>
          <HelpButton id={arcadeHelpId(kind)} />
          <button
            type="button"
            className={`slot-icon-btn${demoActive ? ' is-active' : ''}`}
            aria-pressed={demoActive}
            disabled={wheelSpinning || hcBusy || sicboRolling || kenoDrawing}
            onClick={() => {
              audio.unlock();
              audio.click();
              const polish = usePolish.getState();
              if (polish.demo.active) polish.leaveDemo();
              else polish.enterDemo();
            }}
            title={L(lang, 'Mode démo : solde fictif séparé du solde réel', 'Demo mode: play money separate from your real balance')}
          >
            {demoActive ? L(lang, 'Démo · actif', 'Demo · on') : L(lang, 'Mode démo', 'Demo mode')}
          </button>
          <button
            type="button"
            className="slot-icon-btn"
            onClick={toggleMute}
            aria-pressed={muted}
            title={muted ? L(lang, 'Activer le son', 'Turn sound on') : L(lang, 'Couper le son', 'Mute sound')}
          >
            {muted ? L(lang, 'Muet', 'Muted') : L(lang, 'Son', 'Sound')}
          </button>
          <button type="button" className="slot-icon-btn" onClick={() => openOverlay('rules')}>
            {L(lang, 'Règles', 'Rules')}
          </button>
          <button type="button" className="slot-icon-btn" onClick={() => openOverlay('history')}>
            {L(lang, 'Historique', 'History')}
          </button>
          <button type="button" className="slot-icon-btn slot-icon-btn--quit" onClick={quit}>
            {L(lang, 'Quitter', 'Leave')}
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
          <strong className="table__banner-title">{msg(lang, banner.title)}</strong>
          <span className="table__banner-net">
            {banner.net >= 0 ? '+' : '−'}
            {formatChips(Math.abs(banner.net))} RC
          </span>
          <span className="table__banner-detail">{msg(lang, banner.detail)}</span>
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

      {notice && kind === 'challenge' && <p className="table-dock__warn ch__notice">{msg(lang, notice)}</p>}

      {overlay === 'rules' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="arcade-rules-title">
          <div className="modal__card modal__card--wide slot-modal">
            <p className="modal__eyebrow">{msg(lang, tableName)}</p>
            <h2 id="arcade-rules-title" className="modal__title">
              {L(lang, 'Règles du jeu', 'Game rules')}
            </h2>
            <div className="modal__rule" aria-hidden="true" />
            <p className="table-rules__text">{rulesFor(kind, lang)}</p>
            <p className="table-rules__rtp">{rtpLine(arcadeRtpKey(kind), lang)}</p>
            <div className="modal__actions">
              <button
                type="button"
                className="btn btn--gold"
                onClick={() => {
                  audio.click();
                  useArcadeStore.getState().closeOverlay();
                }}
              >
                {L(lang, 'Fermer', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {overlay === 'history' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="arcade-history-title">
          <div className="modal__card modal__card--wide slot-modal">
            <p className="modal__eyebrow">{L(lang, `${msg(lang, tableName)} · Vos parties`, `${msg(lang, tableName)} · Your rounds`)}</p>
            <h2 id="arcade-history-title" className="modal__title">
              {L(lang, 'Historique', 'History')}
            </h2>
            <div className="modal__rule" aria-hidden="true" />
            <div className="history-stats">
              <div>
                <span className="history-stats__label">{L(lang, 'Parties jouées', 'Rounds played')}</span>
                <span className="history-stats__value">{entries.length}</span>
              </div>
              <div>
                <span className="history-stats__label">{L(lang, 'Misé', 'Wagered')}</span>
                <span className="history-stats__value">{formatChips(totalStaked)}</span>
              </div>
              <div>
                <span className="history-stats__label">{L(lang, 'Rendu', 'Returned')}</span>
                <span className="history-stats__value history-stats__value--win">{formatChips(totalReturned)}</span>
              </div>
              <div>
                <span className="history-stats__label">{L(lang, 'Résultat net', 'Net result')}</span>
                <span className={`history-stats__value ${net >= 0 ? 'history-stats__value--win' : 'history-stats__value--lose'}`}>
                  {net >= 0 ? '+' : '−'}
                  {formatChips(Math.abs(net))}
                </span>
              </div>
            </div>
            <p className="slot-modal__hint">
              {entries.length > 0
                ? L(
                    lang,
                    'Les 60 dernières parties tous jeux confondus sont conservées dans ce navigateur.',
                    'The last 60 rounds across all games are kept in this browser.',
                  )
                : L(lang, 'Aucune partie jouée ici pour le moment.', 'No rounds played here yet.')}
            </p>
            {entries.length > 0 && (
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead>
                    <tr>
                      <th scope="col">{L(lang, 'Heure', 'Time')}</th>
                      <th scope="col">{L(lang, 'Détail', 'Details')}</th>
                      <th scope="col">{L(lang, 'Misé', 'Wagered')}</th>
                      <th scope="col">{L(lang, 'Rendu', 'Returned')}</th>
                      <th scope="col">{L(lang, 'Net', 'Net')}</th>
                      <th scope="col">{L(lang, 'Solde', 'Balance')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.slice(0, 30).map((entry) => (
                      <tr key={entry.id} className={entry.net > 0 ? 'is-win' : 'is-lose'}>
                        <td>
                          {formatTime(lang, entry.at)}
                          {entry.demo && <em> · {L(lang, 'démo', 'demo')}</em>}
                          <span className="history-table__detail">{gameLabel(lang, entry.game)}</span>
                        </td>
                        <td className="history-table__detail-cell">{msg(lang, entry.detail)}</td>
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
                {L(lang, 'Fermer', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
