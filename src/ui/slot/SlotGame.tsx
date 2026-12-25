import { useBankBalance } from '../../economy/bank';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { audio } from '../../audio';
import { getSlotConfig, ROOM_JACKPOT_KEY, sharedJackpot } from '../../data/machines';
import { isGrandSoir } from '../../games/phase29/grandSoir';
import { formatChips, useWallet } from '../../economy/walletStore';
import { getCurrentGame } from '../../game/engineBridge';
import { useSlotStore } from '../../slots/slotStore';
import { buildGrid } from '../../slots/engine';
import { theoreticalSlotRtp } from '../../slots/rtp';
import { downloadObjectAsGLB } from '../../three/utils/glbExport';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import HistoryModal from './HistoryModal';
import PaytableModal from './PaytableModal';
import SlotControls from './SlotControls';
import HelpButton from '../help/HelpButton';
import TableQuickHelp, { QuickHelpButton } from '../table/TableQuickHelp';
import ShortcutBar from '../table/ShortcutBar';
import { useSpecialView } from '../table/SpecialHud';
import ResultGrid from '../widgets/ResultGrid';
import { backToHall } from '../table/backToHall';
import { casinoEventAt, isJackpotHour } from '../../events/casinoEvents';
import { formatBuffRemaining } from '../../game/barDrinks';
import { useNow } from '../phase41/useNow';

type ExportState = 'idle' | 'working' | 'done' | 'error';

/** RTP affiché : valeur fournie par les nouvelles machines, sinon RTP théorique 3 rouleaux. */
function displayedRtp(config: NonNullable<ReturnType<typeof getSlotConfig>>, activeLines: number): number {
  if (typeof config.rtp === 'number') return config.rtp;
  return theoreticalSlotRtp(config, activeLines).total;
}

/**
 * Écran de jeu d'une machine à sous (Phase 23) : panneau épuré, grosses valeurs,
 * le gain est affiché dans la scène (écran de la machine, `setDisplay`) et non
 * en surimpression lourde.
 */
export default function SlotGame() {
  const lang = usePolish((s) => s.lang);
  const machineId = useSlotStore((s) => s.machineId);
  const phase = useSlotStore((s) => s.phase);
  const spinToken = useSlotStore((s) => s.spinToken);
  const outcome = useSlotStore((s) => s.outcome);
  const overlay = useSlotStore((s) => s.overlay);
  const notice = useSlotStore((s) => s.notice);
  const jackpotBonus = useSlotStore((s) => s.jackpotBonus);
  const closeOverlay = useSlotStore((s) => s.closeOverlay);
  // Étape 2 — horloge locale (1 s) : affiche l'Heure du Jackpot pendant l'événement.
  const now = useNow(1000);
  const leaveMachine = useSlotStore((s) => s.leaveMachine);

  const balance = useBankBalance();
  const muted = useWallet((s) => s.muted);
  const activeLines = useWallet((s) => s.activeLines);
  const jackpots = useWallet((s) => s.jackpots);

  const [exportInfo, setExportInfo] = useState<{ machineId: string; state: ExportState } | null>(null);
  // Phase 40 : vue 3D par défaut sur écran large (HUD transparent devant la machine), panneau 2D en option.
  const [viewMode, toggleView] = useSpecialView();
  const [helpOpen, setHelpOpen] = useState(false);
  const [phoneLandscape, setPhoneLandscape] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 900px) and (max-height: 520px) and (orientation: landscape)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 900px) and (max-height: 520px) and (orientation: landscape)');
    const onChange = () => setPhoneLandscape(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const config = getSlotConfig(machineId);
  const settledOutcome = phase === 'result' && outcome ? outcome : null;
  // Nombre de lignes du tour affiché : après un tour, on garde celles du résultat même si
  // le joueur règle déjà les lignes du tour suivant.
  const shownLines = settledOutcome?.activeLines ?? activeLines;
  // Grille lisible des 3 rangées : résultat du tour, ou aperçu au repos en vue 2D.
  const previewGrid = !settledOutcome && config ? buildGrid(config, config.strips.map(() => 0)) : undefined;
  const showGrid = Boolean(settledOutcome) || viewMode === '2d' || phoneLandscape;
  const rowLabel = (row: number) => (row === 0 ? L(lang, 'Haut', 'Top') : row === 1 ? L(lang, 'Milieu', 'Middle') : L(lang, 'Bas', 'Bottom'));

  // Raccourci clavier : Espace ou Entrée lance un tour (hors modale et hors bouton focalisé).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && typeof target.closest === 'function' && target.closest('button')) return;
      if (typeof document !== 'undefined' && document.querySelector('.t40-qhelp')) return;
      const slot = useSlotStore.getState();
      if (!slot.machineId || slot.overlay || slot.phase === 'spinning') return;
      e.preventDefault();
      audio.unlock();
      slot.spin();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!config) return null;

  const exportState: ExportState = exportInfo && exportInfo.machineId === config.id ? exportInfo.state : 'idle';
  const setExportState = (state: ExportState) => setExportInfo({ machineId: config.id, state });

  const isShared = config.id === sharedJackpot.id;
  const commonPool = jackpots[ROOM_JACKPOT_KEY] ?? sharedJackpot.jackpot.seed;
  const machinePool = jackpots[config.id] ?? config.jackpot.seed;
  const pool = isShared ? commonPool : machinePool;
  const ratePercent = Math.round(config.jackpot.contributionRate * 100);
  const rtpPercent = (displayedRtp(config, activeLines) * 100).toFixed(1).replace('.', ',');
  const themeVars = {
    '--slot-accent': config.theme.accent,
    '--slot-glow': config.theme.glow,
    '--slot-panel': config.theme.panel,
  } as CSSProperties;

  const toggleMute = () => {
    audio.unlock();
    useWallet.getState().setMuted(!muted);
    if (muted) audio.click();
  };

  const quit = () => {
    audio.unlock();
    leaveMachine();
  };

  const exportGlb = async () => {
    const object = getCurrentGame()?.getMachineObject(config.id);
    if (!object) return;
    setExportState('working');
    try {
      await downloadObjectAsGLB(object, `royale-casino-${config.id}.glb`);
      setExportState('done');
    } catch (err) {
      console.error('Export GLB impossible', err);
      setExportState('error');
    }
  };

  return (
    <div className={`slot slot--${viewMode}`} style={themeVars} data-p40-view={viewMode}>
      <header className="slot__top">
        <div className="slot__title">
          <p className="slot__eyebrow">
            {L(lang, 'Machine à sous', 'Slot machine')} · {L(lang, `RTP ${rtpPercent} %`, `RTP ${rtpPercent}%`)}
          </p>
          <h1 className="slot__name">{msg(lang, config.name)}</h1>
          <p className="slot__tagline">{msg(lang, config.tagline)}</p>
          {isJackpotHour(now) && (
            <p className="slot__event" data-testid="slot-event-banner" role="status">
              🎰 {L(lang, 'Heure du Jackpot', 'Jackpot Hour')} · {formatBuffRemaining(Math.max(0, (casinoEventAt(now).active?.endsAt ?? now) - now))}{' '}
              {L(lang, 'restantes', 'left')} · {L(lang, 'jackpot +25 % en RC', 'jackpot +25% in RC')} · {L(lang, 'XP de carrière ×1,5', 'career XP ×1.5')}
            </p>
          )}
        </div>

        <div
          className="slot__jackpot"
          title={
            isShared
              ? L(lang, `${ratePercent} % de chaque mise des 12 machines alimente la cagnotte commune`, `${ratePercent}% of every bet on all 12 machines feeds the shared jackpot`)
              : L(lang, `${ratePercent} % de chaque mise totale alimente cette cagnotte`, `${ratePercent}% of every total bet feeds this jackpot`)
          }
        >
          <span className="slot__jackpot-label">
            {isShared ? L(lang, 'Jackpot commun', 'Shared jackpot') : L(lang, 'Jackpot progressif', 'Progressive jackpot')}
          </span>
          <span className="slot__jackpot-value">
            {formatChips(pool)}
            {isGrandSoir() && (
              <small data-testid="slot-soir-x2" style={{ marginLeft: 6, fontSize: 11, color: '#ffd166' }}>
                {L(lang, 'Grand Soir · contribution ×2', 'The Grand Soir · ×2 contribution')}
              </small>
            )}
          </span>
          <span className="slot__jackpot-unit">
            {isShared
              ? L(lang, `Royal Chips · graine ${formatChips(config.jackpot.seed)} · 1 chance sur 5 000 par tour`, `Royal Chips · seed ${formatChips(config.jackpot.seed)} · 1 in 5,000 per spin`)
              : L(lang, `Royal Chips · ${ratePercent} % de chaque mise`, `Royal Chips · ${ratePercent}% of every bet`)}
          </span>
        </div>

        <div className="slot__actions">
          <div className="wallet-pill wallet-pill--slot" title={L(lang, 'Solde virtuel', 'Virtual balance')}>
            <span className="wallet-pill__chip" aria-hidden="true" />
            <span className="wallet-pill__value">{formatChips(balance)}</span>
            <span className="wallet-pill__unit">Royal Chips</span>
          </div>
          <button
            type="button"
            className="slot-icon-btn slot__view-btn"
            data-testid="slot-view-btn"
            onClick={toggleView}
            title={L(lang, 'Basculer entre le HUD 3D transparent et le panneau 2D', 'Switch between the transparent 3D HUD and the 2D panel')}
          >
            {viewMode === '3d' ? L(lang, 'Vue 2D', '2D view') : L(lang, 'Vue 3D', '3D view')}
          </button>
          <QuickHelpButton onClick={() => setHelpOpen(true)} />
          <button
            type="button"
            className="slot-icon-btn slot__hall-btn"
            data-testid="slot-hall-btn"
            onClick={() => {
              audio.unlock();
              audio.click();
              backToHall();
            }}
            title={L(lang, 'Retourner dans le hall du casino', 'Return to the casino hall')}
          >
            ← {L(lang, 'Hall', 'Hall')}
          </button>
          <HelpButton id="machines" />
          <button
            type="button"
            className="slot-icon-btn slot-icon-btn--sound"
            onClick={toggleMute}
            aria-pressed={muted}
            title={muted ? L(lang, 'Activer le son', 'Turn sound on') : L(lang, 'Couper le son', 'Mute sound')}
          >
            {muted ? L(lang, 'Muet', 'Muted') : L(lang, 'Son', 'Sound')}
          </button>
          <button
            type="button"
            className="slot-icon-btn slot-icon-btn--glb"
            onClick={exportGlb}
            disabled={exportState === 'working'}
            title={L(
              lang,
              'Télécharger le modèle 3D de cette machine au format GLB',
              'Download this machine’s 3D model as a GLB file',
            )}
          >
            {exportState === 'working' ? 'GLB…' : exportState === 'done' ? 'GLB ✓' : 'GLB'}
          </button>
          <button type="button" className="slot-icon-btn slot-icon-btn--quit" onClick={quit}>
            {L(lang, 'Quitter', 'Leave')}
          </button>
        </div>
      </header>

      {settledOutcome && (
        <p
          key={`last-${spinToken}`}
          className={`slot__last${settledOutcome.totalWin > 0 ? ' is-win' : ''}${settledOutcome.jackpotHit ? ' is-jackpot' : ''}`}
          role="status"
          aria-live="polite"
        >
          {settledOutcome.jackpotHit
            ? L(lang, `Jackpot ! +${formatChips(settledOutcome.jackpotAmount)} RC`, `Jackpot! +${formatChips(settledOutcome.jackpotAmount)} RC`)
            : settledOutcome.totalWin > 0
              ? L(lang, `Gain +${formatChips(settledOutcome.totalWin)} RC`, `Win +${formatChips(settledOutcome.totalWin)} RC`)
              : L(lang, 'Pas de gain', 'No win')}
          {settledOutcome.jackpotHit && jackpotBonus > 0
            ? L(lang, ` · Heure du Jackpot : +${formatChips(jackpotBonus)} RC bonus (+25 %)`, ` · Jackpot Hour: +${formatChips(jackpotBonus)} RC bonus (+25%)`)
            : ''}
          {settledOutcome.featureTriggered && !settledOutcome.jackpotHit
            ? settledOutcome.expandedReels?.length
              ? L(lang, ' · couronne expansible', ' · expanding crown')
              : L(lang, ' · bonus doublé', ' · doubled bonus')
            : ''}
        </p>
      )}

      {showGrid && (
        <div className={`slot__grid-wrap${viewMode === '2d' ? ' slot__grid-wrap--2d' : ''}`} data-testid="slot-result-grid">
          <p className="slot__grid-label">{settledOutcome ? L(lang, 'Résultat des 3 rangées', 'Result of the 3 rows') : L(lang, 'Rouleaux · 3 rangées', 'Reels · 3 rows')}</p>
          <ResultGrid
            key={`${spinToken}-${config.id}`}
            config={config}
            outcome={settledOutcome}
            grid={previewGrid}
            showWins={Boolean(settledOutcome)}
          />
          <div className="slot__grid-wins">
            {settledOutcome ? (
              settledOutcome.lineWins.length > 0 ? (
                settledOutcome.lineWins.map((win) => {
                  const line = config.paylines.find((p) => p.id === win.lineId);
                  const rows = line ? line.rows.map(rowLabel).join(' · ') : '';
                  const label = config.symbols.find((s) => s.id === win.symbol)?.label ?? win.symbol;
                  return (
                    <p key={`win-${win.lineId}`} className="slot__grid-win">
                      {L(lang, `Ligne ${win.lineId} · ${rows} · ${label} ×${win.count} · +${formatChips(win.amount)} RC`, `Line ${win.lineId} · ${rows} · ${label} ×${win.count} · +${formatChips(win.amount)} RC`)}
                    </p>
                  );
                })
              ) : (
                <p className="slot__grid-hint">{L(lang, `Aucune ligne gagnante · ${shownLines} ligne${shownLines > 1 ? 's' : ''} active${shownLines > 1 ? 's' : ''}`, `No winning line · ${shownLines} active line${shownLines > 1 ? 's' : ''}`)}</p>
              )
            ) : (
              <p className="slot__grid-hint">
                {L(lang, `Lignes actives : ${activeLines} / ${config.paylines.length} · haut, milieu, bas`, `Active lines: ${activeLines} / ${config.paylines.length} · top, middle, bottom`)}
              </p>
            )}
          </div>
        </div>
      )}

      <footer className="slot__dock">
        <ShortcutBar id="machine" max={2} />
        {notice && (
          <p className="slot__notice" role="alert">
            {msg(lang, notice)}
          </p>
        )}
        <SlotControls config={config} />
        {exportState === 'error' && (
          <p className="slot__notice" role="alert">
            {L(
              lang,
              'L’export GLB a échoué. Consultez la console du navigateur pour le détail.',
              'GLB export failed. See the browser console for details.',
            )}
          </p>
        )}
      </footer>

      {overlay === 'paytable' && <PaytableModal config={config} activeLines={activeLines} onClose={closeOverlay} />}
      {overlay === 'history' && <HistoryModal config={config} onClose={closeOverlay} />}
      {helpOpen && <TableQuickHelp id="machine" onClose={() => setHelpOpen(false)} />}
    </div>
  );
}
