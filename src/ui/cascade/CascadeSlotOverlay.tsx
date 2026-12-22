import { useEffect, useRef, useState } from 'react';
import { audio } from '../../audio';
import { bankCredit, bankStake, useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { createRng, randomSeed, type Rng } from '../../slots/rng';
import {
  CASCADE_BET_STEPS,
  CASCADE_DEFAULT_BET,
  CASCADE_FREE_SPINS,
  CASCADE_REELS,
  CASCADE_ROWS,
  CASCADE_SYMBOL_MAP,
  resolveCascadeSpin,
  type CascadeGrid,
  type CascadeSpinResult,
} from '../../games/cascade/cascadeSlot';
import {
  beginBaseSpin,
  beginFreeSpin,
  commitCascade,
  completeFreeSpinAnimation,
  enterFreePhase,
  peekCascadeResume,
  type CascadeResumeSnapshot,
  type CascadeSessionStats,
} from '../../games/phase42/cascadeResume';
import { useCareerStore } from '../../games/phase20/careerStore';
import { useChallengesStore } from '../../games/challengeStore';
import { useProfile } from '../../progression/profileStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import SpecialHud, { useSpecialView, useTablePoint } from '../table/SpecialHud';
import { Table2DQuickActions } from '../table/TableQuickHelp';

const EMPTY_GRID: CascadeGrid = Array.from({ length: CASCADE_REELS }, () => Array.from({ length: CASCADE_ROWS }, () => 'rose' as const));
const RTP_DISPLAY = '95,0';
const EMPTY_STATS: CascadeSessionStats = { spins: 0, freeSpins: 0, won: 0, staked: 0, bonus: 0 };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Phase 35 — Machine à sous « Cascades » (overlay, salle des machines).
 * Phase 40 — vue 3D jouable par défaut devant la machine (HUD transparent,
 * rouleaux animés, mise et tour direct), fenêtre 2D conservée en option.
 * Phase 42 — reprise après rechargement : le tour de base et les tours gratuits
 * sont sauvegardés dès que la mise est débitée / le résultat résolu ; l'overlay
 * reprend automatiquement les animations et tours restants, puis crédite le
 * gain exactement une fois. Fermer l'overlay ou recharger ne perd rien.
 */
export default function CascadeSlotOverlay({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const [viewMode, toggleView] = useSpecialView();
  const { pt } = useTablePoint('cascades');
  const [bet, setBet] = useState(CASCADE_DEFAULT_BET);
  const [grid, setGrid] = useState<CascadeGrid>(EMPTY_GRID);
  const [busy, setBusy] = useState(false);
  const [stepText, setStepText] = useState('');
  const [chain, setChain] = useState(0);
  const [lastWin, setLastWin] = useState(0);
  const [notice, setNotice] = useState('');
  const [freeLeft, setFreeLeft] = useState(0);
  const [freeTotal, setFreeTotal] = useState(0);
  const [session, setSession] = useState<CascadeSessionStats>(EMPTY_STATS);
  const busyRef = useRef(false);
  const tokenRef = useRef(0);

  useEffect(() => () => { tokenRef.current += 1; }, []);

  const animate = async (res: CascadeSpinResult, token: number): Promise<boolean> => {
    setGrid(res.grid);
    setChain(0);
    await sleep(220);
    if (tokenRef.current !== token) return false;
    for (const step of res.steps) {
      setGrid(step.gridAfter);
      setChain(step.chainMultiplier);
      setStepText(
        L(lang,
          `Cascade ${step.index + 1} · multiplicateur ×${step.chainMultiplier} · +${formatChips(step.stepWin)} RC`,
          `Cascade ${step.index + 1} · ×${step.chainMultiplier} multiplier · +${formatChips(step.stepWin)} RC`),
      );
      audio.winSmall();
      await sleep(560);
      if (tokenRef.current !== token) return false;
    }
    return true;
  };

  /** Règlement de secours si le stockage est indisponible (snapshot non écrit). */
  const fallbackSettle = (snap: CascadeResumeSnapshot): CascadeSessionStats => {
    const amount = Math.round(Math.max(0, snap.pendingWin));
    if (amount > 0) bankCredit(amount, 'Cascades · gain', 'bonus');
    useCareerStore.getState().recordCascade({
      bet: snap.bet,
      win: amount,
      freeSpins: snap.freeCount,
      bonusTriggered: snap.bonusTriggered,
    });
    useChallengesStore.getState().record('cascade-play', 1);
    useProfile.getState().refreshAchievements();
    return { ...snap.sessionStats, won: snap.sessionStats.won + amount };
  };

  /**
   * Joue (ou rejoue après rechargement) un snapshot : tour de base, puis tours
   * gratuits restants. Le snapshot est réécrit avant chaque animation ; le
   * crédit final efface le snapshot et crédite une seule fois.
   */
  const playFromSnapshot = async (initial: CascadeResumeSnapshot, token: number, rng: Rng): Promise<boolean> => {
    let snap = initial;
    setBet(snap.bet);
    setFreeLeft(snap.freeLeft);
    setFreeTotal(snap.freeTotal);
    setSession({ ...snap.sessionStats });
    setChain(0);
    if (snap.phase === 'base') {
      const done = await animate(snap.baseResult, token);
      if (!done) return false;
      if (snap.baseResult.freeSpinsAwarded > 0) {
        snap = enterFreePhase(snap);
        setFreeLeft(snap.freeLeft);
        setFreeTotal(snap.freeTotal);
        setSession({ ...snap.sessionStats });
        setNotice(
          L(lang,
            `🎁 ${snap.baseResult.freeSpinsAwarded} tours gratuits déclenchés (×2 sur les gains) !`,
            `🎁 ${snap.baseResult.freeSpinsAwarded} free spins triggered (×2 on wins)!`),
        );
        audio.winBig?.();
        await sleep(700);
        if (tokenRef.current !== token) return false;
      }
    }

    let guard = 0;
    while ((snap.currentFreeResult || snap.freeLeft > 0) && guard++ < 400) {
      let result: CascadeSpinResult;
      if (snap.currentFreeResult) {
        // Tour gratuit déjà résolu et déjà compté dans pendingWin : on ne fait que l'animer.
        result = snap.currentFreeResult;
      } else {
        result = resolveCascadeSpin(rng, snap.bet, true);
        snap = beginFreeSpin(snap, result);
        setFreeLeft(snap.freeLeft);
        setFreeTotal(snap.freeTotal);
        setSession({ ...snap.sessionStats });
        if (result.freeSpinsAwarded > 0) {
          setNotice(
            L(lang,
              `🎁 Re-déclenchement : +${result.freeSpinsAwarded} tours gratuits !`,
              `🎁 Retrigger: +${result.freeSpinsAwarded} free spins!`),
          );
        }
      }
      const freeDone = await animate(result, token);
      if (!freeDone) return false;
      if (snap.currentFreeResult) {
        snap = completeFreeSpinAnimation(snap);
        setFreeLeft(snap.freeLeft);
        setSession({ ...snap.sessionStats });
        await sleep(320);
        if (tokenRef.current !== token) return false;
      }
    }
    if (tokenRef.current !== token) return false;

    const settlement = commitCascade();
    const finalStats = settlement ? settlement.stats : fallbackSettle(snap);
    const totalWin = settlement ? settlement.credited : Math.round(Math.max(0, snap.pendingWin));
    const freeCount = settlement ? settlement.freeCount : snap.freeCount;
    if (totalWin <= 0) audio.lose();
    setLastWin(totalWin);
    setStepText(
      totalWin > 0
        ? L(lang, `Gain total : +${formatChips(totalWin)} RC${freeCount > 0 ? ` (dont ${freeCount} tours gratuits)` : ''}`, `Total win: +${formatChips(totalWin)} RC${freeCount > 0 ? ` (incl. ${freeCount} free spins)` : ''}`)
        : L(lang, 'Aucun alignement gagnant sur ce tour.', 'No winning line on this spin.'),
    );
    setSession(finalStats);
    setFreeLeft(0);
    return true;
  };

  // Reprise automatique au montage si un tour ou des tours gratuits sont en attente.
  useEffect(() => {
    const offer = peekCascadeResume();
    if (!offer) return;
    busyRef.current = true;
    setBusy(true);
    const token = ++tokenRef.current;
    const rng = createRng(randomSeed());
    void playFromSnapshot(offer.snapshot, token, rng).then((done) => {
      if (tokenRef.current !== token || !done) return;
      busyRef.current = false;
      setBusy(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const spin = async () => {
    if (busyRef.current) return;
    audio.unlock();
    const minBet = CASCADE_BET_STEPS[0]!;
    const maxBet = CASCADE_BET_STEPS[CASCADE_BET_STEPS.length - 1]!;
    const safeBet = Math.max(minBet, Math.min(maxBet, Math.floor(bet) || CASCADE_DEFAULT_BET));
    if (!bankStake(safeBet)) {
      setNotice(L(lang, 'Solde insuffisant pour cette mise.', 'Not enough balance for this bet.'));
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setNotice('');
    setLastWin(0);
    setStepText('');
    setFreeLeft(0);
    setFreeTotal(0);
    audio.click();
    const token = ++tokenRef.current;
    const rng = createRng(randomSeed());
    const res = resolveCascadeSpin(rng, safeBet, false);
    // Phase 42 — snapshot écrit immédiatement après le débit, avant toute animation.
    const snap = beginBaseSpin(safeBet, res, session);
    const done = await playFromSnapshot(snap, token, rng);
    if (tokenRef.current !== token || !done) {
      busyRef.current = false;
      setBusy(false);
      return;
    }
    busyRef.current = false;
    setBusy(false);
  };

  // Raccourcis clavier : Échap = quitter, Espace = tourner, 1–4 = mise.
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    // Phase 40 : l'aide rapide ouverte garde la main (Échap la referme sans quitter la table).
    if (typeof document !== 'undefined' && document.querySelector('.t40-qhelp')) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      e.preventDefault();
      onClose();
      return;
    }
    const el = e.target as HTMLElement | null;
    if (el && typeof el.closest === 'function' && el.closest('button') && (k === ' ' || k === 'enter')) return;
    if (k === ' ' || k === 'enter') {
      e.preventDefault();
      if (!busyRef.current) void spin();
      return;
    }
    if (!busyRef.current) {
      const n = Number(k);
      if (Number.isInteger(n) && n >= 1 && n <= CASCADE_BET_STEPS.length) {
        const value = CASCADE_BET_STEPS[n - 1];
        if (value) {
          e.preventDefault();
          setBet(value);
          audio.unlock();
          audio.click();
        }
      }
    }
  };
  useEffect(() => {
    const fn = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, []);

  const rtpObserved = session.staked > 0 ? ((session.won / session.staked) * 100).toFixed(1) : null;

  const meta = (
    <>
      <span className="p34-pill">📊 {L(lang, `RTP mesuré (100 000 tours) : ${RTP_DISPLAY} %`, `Measured RTP (100,000 spins): ${RTP_DISPLAY}%`)}</span>
      <span className="p34-pill">🎁 {L(lang, `${CASCADE_FREE_SPINS} tours gratuits ×2`, `${CASCADE_FREE_SPINS} free spins ×2`)}</span>
      <span className="p34-pill">💧 {L(lang, 'Chaîne ×1 → ×8', 'Chain ×1 → ×8')}</span>
    </>
  );

  const reelsBlock = (
    <div className="p35-reels" data-testid="cascade-reels">
      {Array.from({ length: CASCADE_REELS }, (_, r) => (
        <div className="p35-reel" key={r}>
          {Array.from({ length: CASCADE_ROWS }, (_, row) => {
            const id = grid[r]?.[row] ?? 'rose';
            const sym = CASCADE_SYMBOL_MAP[id];
            return (
              <span
                key={`${r}-${row}`}
                className={`p35-sym${busy ? ' is-tumbling' : ''}`}
                style={{ ['--sym' as string]: sym.color, ['--sym-glow' as string]: sym.glow }}
                title={L(lang, sym.labelFr, sym.labelEn)}
              >
                {sym.emoji}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );

  const statusBlock = (
    <div className="p35-slot-status">
      <span className="p34-pill p34-pill--gold">💰 {L(lang, 'Dernier gain', 'Last win')} : <strong>{formatChips(lastWin)} RC</strong></span>
      {chain > 0 && <span className="p34-pill">💧 {L(lang, 'Multiplicateur de chaîne', 'Chain multiplier')} : <strong>×{chain}</strong></span>}
      {rtpObserved && <span className="p34-pill">🧾 {session.spins} {L(lang, 'tours', 'spins')} · RTP {rtpObserved} %</span>}
      {session.freeSpins > 0 && <span className="p34-pill">🎁 {session.freeSpins} {L(lang, 'tours gratuits joués', 'free spins played')}</span>}
    </div>
  );

  const freeBlock = (freeLeft > 0 || freeTotal > 0) && (
    <p className="p35-free" data-testid="cascade-free">
      🎁 {L(lang, `Tours gratuits : ${freeLeft} restant${freeLeft > 1 ? 's' : ''} sur ${freeTotal}`, `Free spins: ${freeLeft} left of ${freeTotal}`)}
    </p>
  );

  // ---------------------------------------------------------------- VUE 3D (défaut)
  if (viewMode === '3d') {
    const top = pt(0, -0.1, 2.45);
    return (
      <SpecialHud
        id="cascades"
        camKind="cascades"
        testId="cascade-overlay"
        title="Cascades"
        titleEn="Cascades"
        icon="💧"
        eyebrow={L(lang, 'SALLE DES MACHINES · MACHINE À SOUS CASCADES · VUE 3D', 'SLOTS ROOM · CASCADES SLOT · 3D VIEW')}
        meta={meta}
        onClose={onClose}
        onToggle2D={toggleView}
        dock={(
          <>
            {notice && <p className="t3d__notice" role="status">{notice}</p>}
            <div className="t3d__row">
              <div className="p35-bet-row" role="group" aria-label={L(lang, 'Mise', 'Bet')}>
                {CASCADE_BET_STEPS.map((b, i) => (
                  <button
                    key={b}
                    type="button"
                    className={`p34-btn t40-chip${bet === b ? ' is-active' : ''}`}
                    disabled={busy}
                    aria-pressed={bet === b}
                    onClick={() => setBet(b)}
                    data-testid={`cascade-bet-${b}`}
                  >
                    {b} RC <kbd className="t3d__kbd">{i + 1}</kbd>
                  </button>
                ))}
              </div>
              <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={() => void spin()} disabled={busy} data-testid="cascade-spin">
                {busy ? L(lang, 'Cascades en cours…', 'Cascading…') : L(lang, `💧 Tourner (${bet} RC)`, `💧 Spin (${bet} RC)`)} <kbd className="t3d__kbd">Espace</kbd>
              </button>
            </div>
          </>
        )}
      >
        <div className="t40-cascade">
          <div className="t40-tag t40-tag--cabinet" style={{ left: `${top.x * 100}%`, top: `${top.y * 100}%` }}>
            <span className="t3d__tag-title">💧 Cascades</span>
            <span className="t3d__tag-sub">{busy ? L(lang, 'Rouleaux en cascade…', 'Reels cascading…') : L(lang, 'Prête à tourner', 'Ready to spin')}</span>
          </div>
          <div className="t40-panel t40-panel--cascade">
            {freeBlock}
            {reelsBlock}
            {statusBlock}
            {stepText && <p className="p35-step" data-testid="cascade-step">{stepText}</p>}
            <p className="p34-hint">
              {L(lang, 'Symboles : 🔴 0,2× · 🔵 0,3× · 🟢 0,45× · 🟣 0,7× · 🟡 1,35× · 💎 2,7× · ⭐ 4,1× (3 alignés, mise totale).', 'Symbols: 🔴 0.2× · 🔵 0.3× · 🟢 0.45× · 🟣 0.7× · 🟡 1.35× · 💎 2.7× · ⭐ 4.1× (3 in a row, total bet).')}
            </p>
          </div>
        </div>
      </SpecialHud>
    );
  }

  // ---------------------------------------------------------------- VUE 2D (option)
  return (
    <div className="p34-overlay p35-overlay" role="dialog" aria-modal="true" aria-label={L(lang, 'Cascades', 'Cascades')} data-testid="cascade-overlay">
      <div className="p34-card p35-card">
        <header className="p34-head">
          <div>
            <p className="p34-eyebrow">{L(lang, 'SALLE DES MACHINES · MACHINE À SOUS CASCADES · PHASE 35', 'SLOTS ROOM · CASCADES SLOT · PHASE 35')}</p>
            <h2 className="p34-title">💧 {L(lang, 'Cascades', 'Cascades')}</h2>
          </div>
          <Table2DQuickActions id="cascades" onToggleView={toggleView} onClose={onClose} closeTestId="cascade-close" />
        </header>
        <p className="p34-sub">
          {L(lang,
            '5 rouleaux × 3 rangées, 10 lignes de paiement. Les symboles gagnants disparaissent, ceux du dessus tombent et de nouveaux arrivent : chaque cascade monte le multiplicateur (×1 à ×8). 3 symboles Bonus ou plus déclenchent des tours gratuits à ×2 (10 tours, +2 pour 4 Bonus, +5 pour 5 Bonus, re-déclenchement +5). L’Étoile est un joker.',
            '5 reels × 3 rows, 10 paylines. Winning symbols vanish, those above tumble down and new ones drop in: each cascade raises the multiplier (×1 to ×8). 3+ Bonus symbols trigger free spins at ×2 (10 spins, +2 for 4 Bonus, +5 for 5 Bonus, retrigger +5). The Star is a wild.')}
        </p>
        <div className="p34-quiz-meta">
          <span className="p34-pill p34-pill--gold">💳 {L(lang, 'Solde', 'Balance')} : <strong>{formatChips(balance)} RC</strong></span>
          {meta}
        </div>

        <div className="p35-slot-top">
          <div className="p35-bet-row">
            {CASCADE_BET_STEPS.map((b) => (
              <button
                key={b}
                type="button"
                className={`p34-btn${bet === b ? ' p34-btn--gold' : ''}`}
                disabled={busy}
                onClick={() => setBet(b)}
                data-testid={`cascade-bet-${b}`}
              >
                {b} RC
              </button>
            ))}
          </div>
          <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={() => void spin()} disabled={busy} data-testid="cascade-spin">
            {busy ? L(lang, 'Cascades en cours…', 'Cascading…') : L(lang, `💧 Tourner (${bet} RC)`, `💧 Spin (${bet} RC)`)}
          </button>
        </div>

        {freeBlock}
        {notice && <p className="p34-notice" role="status">{notice}</p>}
        {reelsBlock}
        {statusBlock}
        {stepText && <p className="p35-step" data-testid="cascade-step">{stepText}</p>}
        <p className="p34-hint">
          {L(lang, 'Symboles : 🔴 0,2× · 🔵 0,3× · 🟢 0,45× · 🟣 0,7× · 🟡 1,35× · 💎 2,7× · ⭐ 4,1× (3 alignés, mise totale). Retrouvez la machine Cascades dans la salle des machines, ou depuis le plan.', 'Symbols: 🔴 0.2× · 🔵 0.3× · 🟢 0.45× · 🟣 0.7× · 🟡 1.35× · 💎 2.7× · ⭐ 4.1× (3 in a row, total bet). Find the Cascades machine in the slots room, or from the map.')}
        </p>
      </div>
    </div>
  );
}
