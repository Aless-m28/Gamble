import { useBankBalance } from '../../economy/bank';
import { useGameStore } from '../../game/store';
import { memo, useEffect, useRef, useState } from 'react';
import { audio } from '../../audio';
import { formatChips, useWallet } from '../../economy/walletStore';
import { BLACKJACK_RULES } from '../../games/blackjack';
import { BACCARAT_RULES } from '../../games/baccarat';
import { CRAPS_RULES } from '../../games/craps';
import { POKER_RULES } from '../../games/poker';
import { ROULETTE_RULES } from '../../games/roulette';
import { tableLimitsFor, useTableStore, type TableGameKind } from '../../games/tableStore';
import { rtpLine } from '../../games/rtp';
import { useChallengesStore } from '../../games/challengeStore';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import BaccaratGame from './BaccaratGame';
import BlackjackGame from './BlackjackGame';
import CrapsGame from './CrapsGame';
import PokerGame from './PokerGame';
import RouletteGame from './RouletteGame';
import TableHistory from './TableHistory';
import TableCompanions from './TableCompanions';
import Table3DView from './Table3DView';
import { readTableViewPreference, saveTableViewPreference } from './tableViewPref';
import HelpButton from '../help/HelpButton';
import { tableHelpId } from '../help/helpContent';
import TableQuickHelp, { QuickHelpButton } from './TableQuickHelp';
import ShortcutBar from './ShortcutBar';
import { backToHall } from './backToHall';
import { readTableSession, writeTableSession } from '../../games/sessionPersist';

/** Règles complètes affichées dans la modale « Règles » (FR). */
function rulesText(kind: TableGameKind): string {
  if (kind === 'roulette') return ROULETTE_RULES;
  if (kind === 'blackjack') return BLACKJACK_RULES;
  if (kind === 'baccarat') return BACCARAT_RULES;
  if (kind === 'poker') return POKER_RULES;
  return CRAPS_RULES;
}

/** Règles complètes en anglais (traduction naturelle, pas mot à mot). */
const RULES_EN: Record<TableGameKind, string> = {
  roulette:
    'European roulette with 37 numbers. Straight 35:1, split 17:1, street 11:1 and corner 8:1, dozen and column 2:1, even-money bets 1:1. ' +
    'Single-zero rule: zero loses every bet, including red/black, odd/even and low/high (no en prison).',
  blackjack:
    'Six-deck shoe. The dealer hits on 16 and stands on 17. A natural blackjack pays 3:2. Insurance pays 2:1. ' +
    'Double and split are allowed (up to 4 hands, split aces get one card). European no-hole-card rule: without insurance, the dealer checks the hole card only at the end.',
  baccarat:
    'Baccarat Punto Banco: Player and Banker each get 2 cards, and a 3rd card follows the fixed drawing table. ' +
    'Closest to 9 wins. Player 1:1, Banker 0.95:1 (5% commission), Tie 8:1. ' +
    'On a Tie, Player and Banker bets are returned.',
  poker:
    'Texas Hold’em against four computer-controlled opponents (tight, aggressive, bluffer and mathematical styles). ' +
    'Each player gets two hole cards, then the flop (3 cards), the turn and the river are dealt in the middle. ' +
    'On each turn: fold, check, call, raise or go all-in. ' +
    'The best 5-card hand out of 7 wins; kickers break ties and the pot is split on an exact tie. ' +
    'Cash game: 10/20 blinds, you play with your Royal Chips balance and opponents reload. ' +
    'Sit & Go: 500 RC entry, 1,000 chips each, blinds go up every 4 hands, eliminations, and 2,000 RC for the winner. ' +
    'Private tables and multiplayer arrive in Phase 5.',
  craps:
    'Two dice, two phases: the come-out roll and then the point. ' +
    'Pass Line: 7 or 11 on the come-out wins 1:1; 2, 3 or 12 loses; otherwise the total becomes the point, which you win by repeating it before a 7. ' +
    'Don’t Pass: the opposite (2 or 3 win, 12 pushes, 7 or 11 lose on the come-out). ' +
    'Come and Don’t Come settle like Pass / Don’t Pass on the next roll, then follow their own number. ' +
    'Odds Pass (point established only): 2:1 on 4/10, 3:2 on 5/9, 6:5 on 6/8. Odds Don’t: 1:2, 2:3, 5:6. ' +
    'Place 6 and Place 8 pay 7:6 and lose on a 7. ' +
    'A 7 during the point phase is a seven-out: all bets are settled and the table returns to the come-out. ' +
    'Winning bets are collected and credited on every roll.',
};

interface TableHeaderProps {
  kind: TableGameKind;
  roomName: string;
  tableName: string;
  tableId: string;
  limitsNow: number;
  view: '3d' | '2d';
  onToggleView: () => void;
  onOverlay: (overlay: 'rules' | 'history') => void;
  onQuit: () => void;
  onHelp: () => void;
  onHall: () => void;
}

/**
 * Phase 27 — en-tête isolé et mémoïsé : seule cette barre se re-rend quand le solde
 * change à chaque mise, au lieu de tout l'écran de table et de ses effets.
 */
const TableHeader = memo(function TableHeader({ kind, roomName, tableName, tableId, limitsNow, view, onToggleView, onOverlay, onQuit, onHelp, onHall }: TableHeaderProps) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const muted = useWallet((s) => s.muted);
  const cameraView = useTableStore((s) => s.cameraView);
  const toggleMute = () => {
    audio.unlock();
    useWallet.getState().setMuted(!muted);
    if (muted) audio.click();
  };
  const limits = tableLimitsFor(kind, limitsNow, tableId);
  return (
    <header className="slot__top table__top">
      <div className="slot__title">
        <p className="slot__eyebrow">{msg(lang, roomName)}</p>
        <h1 className="slot__name">{msg(lang, tableName)}</h1>
        <p className="table__limits">
          {L(lang, 'Limites', 'Limits')} : {formatChips(limits.min)} – {formatChips(limits.max)} RC
        </p>
      </div>

      <div className="slot__actions">
        <div className="wallet-pill wallet-pill--slot" title={L(lang, 'Solde virtuel', 'Virtual balance')}>
          <span className="wallet-pill__chip" aria-hidden="true" />
          <span className="wallet-pill__value">{formatChips(balance)}</span>
          <span className="wallet-pill__unit">Royal Chips</span>
        </div>
        <button
          type="button"
          className="slot-icon-btn table__travel-btn"
          onClick={() => {
            audio.unlock();
            audio.click();
            useGameStore.getState().toggleFastTravel();
          }}
          title={L(lang, 'Voyage rapide : ouvrir le plan des salles (touche T)', 'Fast travel: open the room map (T key)')}
          aria-label={L(lang, 'Voyage rapide (touche T)', 'Fast travel (T key)')}
        >
          🧭 <span className="table__travel-label">{L(lang, 'Voyage rapide', 'Fast travel')}</span>
        </button>
        <button
          type="button"
          className="slot-icon-btn table__view-btn"
          onClick={() => {
            audio.unlock();
            audio.click();
            onToggleView();
          }}
          title={L(lang, 'Basculer entre la vue de table 3D et la fenêtre 2D', 'Switch between the 3D table view and the 2D window')}
        >
          {view === '3d' ? L(lang, 'Vue 2D', '2D view') : L(lang, 'Vue 3D', '3D view')}
        </button>
        {view === '3d' && (
          <button
            type="button"
            className="slot-icon-btn table__cam-btn"
            onClick={() => {
              audio.unlock();
              audio.click();
              useTableStore.getState().toggleCameraView();
            }}
            title={L(
              lang,
              'Basculer entre la vue de dessus et la vue au siège (touche V)',
              'Switch between top-down view and seat view (V key)',
            )}
          >
            {cameraView === 'top' ? L(lang, 'Vue au siège', 'Seat view') : L(lang, 'Vue de dessus', 'Top view')}
          </button>
        )}
        <QuickHelpButton onClick={onHelp} />
        <button
          type="button"
          className="slot-icon-btn table__hall-btn"
          data-testid="table-hall-btn"
          onClick={() => {
            audio.unlock();
            audio.click();
            onHall();
          }}
          title={L(lang, 'Retourner dans le hall du casino', 'Return to the casino hall')}
        >
          ← {L(lang, 'Hall', 'Hall')}
        </button>
        <HelpButton id={tableHelpId(kind)} />
        <button
          type="button"
          className="slot-icon-btn"
          onClick={toggleMute}
          aria-pressed={muted}
          title={muted ? L(lang, 'Activer le son', 'Turn sound on') : L(lang, 'Couper le son', 'Mute sound')}
        >
          {muted ? L(lang, 'Muet', 'Muted') : L(lang, 'Son', 'Sound')}
        </button>
        <button type="button" className="slot-icon-btn" onClick={() => onOverlay('rules')}>
          {L(lang, 'Règles', 'Rules')}
        </button>
        <button type="button" className="slot-icon-btn" onClick={() => onOverlay('history')}>
          {L(lang, 'Historique', 'History')}
        </button>
        <button type="button" className="slot-icon-btn slot-icon-btn--quit" onClick={onQuit}>
          {L(lang, 'Quitter', 'Leave')}
        </button>
      </div>
    </header>
  );
});

/**
 * Écran d'un jeu de table (Phase 4a) : la caméra 3D est braquée sur la table,
 * cette interface affiche le tapis / les mains, les commandes, le résultat et les modales.
 */
export default function TableGame() {
  const lang = usePolish((s) => s.lang);
  const kind = useTableStore((s) => s.kind);
  const tableId = useTableStore((s) => s.tableId);
  const tableName = useTableStore((s) => s.tableName);
  const roomName = useTableStore((s) => s.roomName);
  const overlay = useTableStore((s) => s.overlay);
  const banner = useTableStore((s) => s.banner);
  const roundToken = useTableStore((s) => s.roundToken);
  // Lot 39 — main suspendue quand le menu pause est ouvert (dont pause auto en arrière-plan).
  const paused = useGameStore((s) => s.paused);

  // Roulette : filet de sécurité si le rendu 3D ne rappelle pas la fin du tour.
  const rouletteSpinToken = useTableStore((s) => s.rouletteSpinToken);
  useEffect(() => {
    if (paused || kind !== 'roulette' || rouletteSpinToken === 0) return;
    const id = window.setTimeout(() => {
      useTableStore.getState().finishRoulette();
    }, 5600);
    return () => window.clearTimeout(id);
  }, [paused, kind, rouletteSpinToken]);

  // Blackjack : le croupier retourne sa carte cachée puis tire UNE carte à la fois
  // (environ une carte toutes les 950 ms) avant d'annoncer le résultat.
  const bjRound = useTableStore((s) => s.bjRound);
  useEffect(() => {
    if (paused || kind !== 'blackjack' || !bjRound || bjRound.phase !== 'dealer') return;
    const id = window.setTimeout(() => {
      useTableStore.getState().bjDealerStep();
    }, 950);
    return () => window.clearTimeout(id);
  }, [paused, kind, bjRound]);

  // Baccarat (Phase 21) : le croupier distribue carte par carte (environ 600 ms par étape),
  // puis règle la main automatiquement après la dernière carte.
  const baDealToken = useTableStore((s) => s.baDealToken);
  const baDealPhase = useTableStore((s) => s.baPhase);
  const baStep = useTableStore((s) => s.baStep);
  useEffect(() => {
    if (paused || kind !== 'baccarat' || baDealToken === 0 || baDealPhase !== 'dealing') return;
    const id = window.setTimeout(() => {
      useTableStore.getState().advanceBaccarat();
    }, 600);
    return () => window.clearTimeout(id);
  }, [paused, kind, baDealToken, baDealPhase, baStep]);

  // Poker : les adversaires jouent chacun leur tour avec un court temps de réflexion.
  const pokerHand = useTableStore((s) => s.pokerHand);
  const pokerToAct = pokerHand && pokerHand.phase === 'betting' ? pokerHand.toAct : -1;
  const pokerHandNumber = pokerHand?.handNumber ?? 0;
  useEffect(() => {
    if (paused || kind !== 'poker' || pokerToAct <= 0) return;
    const id = window.setTimeout(() => {
      useTableStore.getState().pokerBotAct();
    }, 950);
    return () => window.clearTimeout(id);
  }, [paused, kind, pokerToAct, pokerHandNumber, pokerHand]);

  // Défis quotidiens : progression comptée à chaque manche terminée.
  const roulettePhase = useTableStore((s) => s.roulettePhase);
  const baPhase = useTableStore((s) => s.baPhase);
  const crapsPhase = useTableStore((s) => s.crapsPhase);
  const crapsRoll = useTableStore((s) => s.crapsRoll);
  const lastPokerHand = useRef(0);
  useEffect(() => {
    if (kind === 'roulette' && roulettePhase === 'result') useChallengesStore.getState().record('roulette-round', 1);
  }, [kind, roulettePhase]);
  useEffect(() => {
    if (kind === 'baccarat' && baPhase === 'result') useChallengesStore.getState().record('baccarat-round', 1);
  }, [kind, baPhase]);
  useEffect(() => {
    if (kind === 'craps' && crapsPhase === 'result' && crapsRoll && banner?.won) useChallengesStore.getState().record('craps-win', 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, crapsPhase, roundToken]);
  useEffect(() => {
    if (kind === 'blackjack' && bjRound?.phase === 'settled') useChallengesStore.getState().record('bj-hand', 1);
  }, [kind, bjRound]);
  useEffect(() => {
    if (kind === 'poker' && pokerHand?.phase === 'complete' && pokerHand.handNumber !== lastPokerHand.current) {
      lastPokerHand.current = pokerHand.handNumber;
      useChallengesStore.getState().record('poker-hand', 1);
    }
  }, [kind, pokerHand]);

  // Craps : filet de sécurité si le rendu 3D ne rappelle pas la fin du lancer.
  const crapsRollToken = useTableStore((s) => s.crapsRollToken);
  useEffect(() => {
    if (paused || kind !== 'craps' || crapsRollToken === 0) return;
    const id = window.setTimeout(() => {
      useTableStore.getState().finishCrapsRoll();
    }, 2100);
    return () => window.clearTimeout(id);
  }, [paused, kind, crapsRollToken]);

  // Lot 38 : quitter la table en cours de main conserve l'instantané (main, mise)
  // sans abandon ni règlement, pour « Reprendre ta partie ».
  const leavePreserving = () => {
    const snap = readTableSession();
    useTableStore.getState().leaveTable({ preserve: true });
    if (snap) writeTableSession(snap);
  };
  useEffect(() => {
    const onLeave = () => leavePreserving();
    window.addEventListener('royale-leave-table', onLeave);
    return () => window.removeEventListener('royale-leave-table', onLeave);
  }, []);

  const [limitsNow] = useState(() => Date.now());
  const [helpOpen, setHelpOpen] = useState(false);
  // Phase 36 : vue de table 3D par défaut sur écran large, fenêtre 2D en secours ou par choix.
  const [view, setView] = useState<'3d' | '2d'>(() => readTableViewPreference());
  const toggleView = () => {
    setView((v) => {
      const next = v === '3d' ? '2d' : '3d';
      saveTableViewPreference(next);
      return next;
    });
  };

  if (!kind) return null;
  const table3d = view === '3d';

  const quit = () => {
    audio.unlock();
    // Lot 38 : quitter la table garde la sauvegarde de la main en cours.
    leavePreserving();
  };


  const openOverlay = (o: 'rules' | 'history') => {
    audio.unlock();
    audio.click();
    useTableStore.getState().openOverlay(o);
  };

  return (
    <div className={`table table--${kind}${table3d ? ' table--3d' : ''}`}>
      <TableHeader
        kind={kind}
        roomName={roomName ?? ''}
        tableName={tableName ?? ''}
        tableId={tableId ?? ''}
        limitsNow={limitsNow}
        view={view}
        onToggleView={toggleView}
        onOverlay={openOverlay}
        onQuit={quit}
        onHelp={() => setHelpOpen(true)}
        onHall={backToHall}
      />

      {!table3d && <ShortcutBar id={kind} max={5} />}

      {banner && (
        <div
          key={`banner-${roundToken}`}
          className={`table__banner ${banner.won ? 'is-win' : banner.net === 0 ? 'is-push' : 'is-lose'}`}
          role="status"
          aria-live="polite"
        >
          <strong className="table__banner-title">{msg(lang, banner.title)}</strong>
          {!banner.hideNet && (
            <span className="table__banner-net">
              {banner.net >= 0 ? '+' : '−'}
              {formatChips(Math.abs(banner.net))} RC
            </span>
          )}
          <span className="table__banner-detail">{msg(lang, banner.detail)}</span>
        </div>
      )}

      {!table3d && <TableCompanions kind={kind} />}

      {table3d ? (
        kind === 'poker' && !pokerHand ? (
          <PokerGame />
        ) : (
          <Table3DView kind={kind} />
        )
      ) : (
        <>
          {kind === 'roulette' && <RouletteGame />}
          {kind === 'blackjack' && <BlackjackGame />}
          {kind === 'baccarat' && <BaccaratGame />}
          {kind === 'poker' && <PokerGame />}
          {kind === 'craps' && <CrapsGame />}
        </>
      )}

      {overlay === 'rules' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="table-rules-title">
          <div className="modal__card modal__card--wide slot-modal">
            <p className="modal__eyebrow">{msg(lang, tableName)}</p>
            <h2 id="table-rules-title" className="modal__title">
              {L(lang, 'Règles du jeu', 'Game rules')}
            </h2>
            <div className="modal__rule" aria-hidden="true" />
            <p className="table-rules__text">{lang === 'en' ? RULES_EN[kind] : rulesText(kind)}</p>
            <p className="table-rules__rtp">{rtpLine(kind, lang)}</p>
            <div className="modal__actions">
              <button
                type="button"
                className="btn btn--gold"
                onClick={() => {
                  audio.click();
                  useTableStore.getState().closeOverlay();
                }}
              >
                {L(lang, 'Fermer', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {overlay === 'history' && (
        <TableHistory
          onClose={() => {
            audio.click();
            useTableStore.getState().closeOverlay();
          }}
        />
      )}

      {helpOpen && <TableQuickHelp id={kind} onClose={() => setHelpOpen(false)} />}
    </div>
  );
}
