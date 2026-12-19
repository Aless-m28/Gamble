import { useBankBalance } from '../../economy/bank';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { audio } from '../../audio';
import { getSlotConfig } from '../../data/machines';
import { formatChips, useWallet } from '../../economy/walletStore';
import { getCurrentGame } from '../../game/engineBridge';
import { useSlotStore } from '../../slots/slotStore';
import type { SpinOutcome } from '../../slots/resolveSpin';
import type { SlotMachineConfig } from '../../slots/types';
import { downloadObjectAsGLB } from '../../three/utils/glbExport';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import ResultGrid from '../widgets/ResultGrid';
import HistoryModal from './HistoryModal';
import PaytableModal from './PaytableModal';
import SlotControls from './SlotControls';

type ExportState = 'idle' | 'working' | 'done' | 'error';

interface WinBannerProps {
  outcome: SpinOutcome | null;
  lang: Lang;
}

function WinBanner({ outcome, lang }: WinBannerProps) {
  if (!outcome) return null;
  const linesCount = outcome.lineWins.length;
  if (outcome.jackpotHit) {
    return (
      <div className="slot__banner is-jackpot" role="status" aria-live="polite">
        <p className="slot__banner-title">{L(lang, 'Jackpot !', 'Jackpot!')}</p>
        <p className="slot__banner-amount">+{formatChips(outcome.jackpotAmount)}</p>
        <p className="slot__banner-sub">
          {L(lang, 'Cagnotte remportée', 'Jackpot won')}
          {outcome.lineWinTotal > 0
            ? L(lang, ` · +${formatChips(outcome.lineWinTotal)} de lignes`, ` · +${formatChips(outcome.lineWinTotal)} from lines`)
            : ''}
        </p>
      </div>
    );
  }
  if (outcome.totalWin > 0) {
    return (
      <div className="slot__banner is-win" role="status" aria-live="polite">
        <p className="slot__banner-title">
          {linesCount > 1 ? L(lang, `${linesCount} lignes gagnantes`, `${linesCount} winning lines`) : L(lang, 'Gain', 'Win')}
        </p>
        <p className="slot__banner-amount">+{formatChips(outcome.totalWin)}</p>
        <p className="slot__banner-sub">
          {outcome.lineWins.map((win) => `${msg(lang, win.lineName)} · ×${win.multiplier}`).join(' — ')}
        </p>
      </div>
    );
  }
  return (
    <div className="slot__banner is-lose" role="status" aria-live="polite">
      <p className="slot__banner-title">{L(lang, 'Pas de gain', 'No win')}</p>
      <p className="slot__banner-sub">{L(lang, 'Retentez votre chance', 'Better luck next spin')}</p>
    </div>
  );
}

/**
 * Écran de jeu d'une machine à sous : la caméra 3D est braquée sur la machine,
 * cette interface affiche jackpot, solde, commandes, résultat et modales.
 */
export default function SlotGame() {
  const lang = usePolish((s) => s.lang);
  const machineId = useSlotStore((s) => s.machineId);
  const phase = useSlotStore((s) => s.phase);
  const spinToken = useSlotStore((s) => s.spinToken);
  const outcome = useSlotStore((s) => s.outcome);
  const overlay = useSlotStore((s) => s.overlay);
  const notice = useSlotStore((s) => s.notice);
  const closeOverlay = useSlotStore((s) => s.closeOverlay);
  const leaveMachine = useSlotStore((s) => s.leaveMachine);

  const balance = useBankBalance();
  const muted = useWallet((s) => s.muted);
  const activeLines = useWallet((s) => s.activeLines);
  const jackpots = useWallet((s) => s.jackpots);

  const [exportInfo, setExportInfo] = useState<{ machineId: string; state: ExportState } | null>(null);

  const config = getSlotConfig(machineId);
  const settledOutcome = phase === 'result' && outcome ? outcome : null;

  // Raccourci clavier : Espace ou Entrée lance un tour (hors modale et hors bouton focalisé).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && typeof target.closest === 'function' && target.closest('button')) return;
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

  // L'état d'export est rattaché à la machine : il repart automatiquement à zéro quand on change de machine.
  const exportState: ExportState = exportInfo && exportInfo.machineId === config.id ? exportInfo.state : 'idle';
  const setExportState = (state: ExportState) => setExportInfo({ machineId: config.id, state });

  const pool = jackpots[config.id] ?? config.jackpot.seed;
  const ratePercent = Math.round(config.jackpot.contributionRate * 100);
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
    <div className="slot" style={themeVars}>
      <header className="slot__top">
        <div className="slot__title">
          <p className="slot__eyebrow">{L(lang, 'Machine à sous', 'Slot machine')}</p>
          <h1 className="slot__name">{msg(lang, config.name)}</h1>
        </div>

        <div
          className="slot__jackpot"
          title={
            L(lang, `${ratePercent} % de chaque mise totale alimente cette cagnotte`, `${ratePercent}% of every total bet feeds this jackpot`)
          }
        >
          <span className="slot__jackpot-label">{L(lang, 'Jackpot progressif', 'Progressive jackpot')}</span>
          <span className="slot__jackpot-value">{formatChips(pool)}</span>
          <span className="slot__jackpot-unit">
            {L(lang, `Royal Chips · ${ratePercent} % de chaque mise`, `Royal Chips · ${ratePercent}% of every bet`)}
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
            className="slot-icon-btn"
            onClick={toggleMute}
            aria-pressed={muted}
            title={muted ? L(lang, 'Activer le son', 'Turn sound on') : L(lang, 'Couper le son', 'Mute sound')}
          >
            {muted ? L(lang, 'Muet', 'Muted') : L(lang, 'Son', 'Sound')}
          </button>
          <button
            type="button"
            className="slot-icon-btn"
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

      {settledOutcome && <WinBanner key={`banner-${spinToken}`} outcome={settledOutcome} lang={lang} />}

      {settledOutcome && (
        <div className="slot__grid-wrap">
          <p className="slot__grid-label">{L(lang, 'Dernier tour', 'Last spin')}</p>
          <ResultGrid config={config as SlotMachineConfig} outcome={settledOutcome} showWins />
          <p className="slot__grid-hint">
            {settledOutcome.activeLines > 1
              ? L(lang, `Lignes jouées : ${settledOutcome.activeLines}`, `Lines played: ${settledOutcome.activeLines}`)
              : L(lang, 'Ligne jouée : 1', 'Line played: 1')}{' '}
            · {L(lang, `Mise ${formatChips(settledOutcome.bet)} RC`, `Bet ${formatChips(settledOutcome.bet)} RC`)}
          </p>
        </div>
      )}

      <footer className="slot__dock">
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
    </div>
  );
}
