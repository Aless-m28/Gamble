import { useEffect, useRef, useState } from 'react';
import { audio } from '../../audio';
import { bankCredit, bankStake, useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { createRng, randomSeed } from '../../slots/rng';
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
import { useCareerStore } from '../../games/phase20/careerStore';
import { useChallengesStore } from '../../games/challengeStore';
import { useProfile } from '../../progression/profileStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import SpecialHud, { useSpecialView, useTablePoint } from '../table/SpecialHud';
import { Table2DQuickActions } from '../table/TableQuickHelp';

const EMPTY_GRID: CascadeGrid = Array.from({ length: CASCADE_REELS }, () => Array.from({ length: CASCADE_ROWS }, () => 'rose' as const));
const RTP_DISPLAY = '95,0';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Phase 35 — Machine à sous « Cascades » (overlay, salle des machines).
 * Phase 40 — vue 3D jouable par défaut devant la machine (HUD transparent,
 * rouleaux animés, mise et tour direct), fenêtre 2D conservée en option.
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
  const [session, setSession] = useState({ spins: 0, freeSpins: 0, won: 0, staked: 0, bonus: 0 });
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
    setSession((s) => ({ ...s, spins: s.spins + 1, staked: s.staked + safeBet }));
    const done = await animate(res, token);
    if (!done) { busyRef.current = false; setBusy(false); return; }

    let totalWin = res.totalWin;
    let freeCount = 0;
    const bonusTriggered = res.freeSpinsAwarded > 0;
    if (bonusTriggered) {
      let pending = res.freeSpinsAwarded;
      setFreeTotal(res.freeSpinsAwarded);
      setFreeLeft(pending);
      setNotice(
        L(lang,
          `🎁 ${res.freeSpinsAwarded} tours gratuits déclenchés (×2 sur les gains) !`,
          `🎁 ${res.freeSpinsAwarded} free spins triggered (×2 on wins)!`),
      );
      audio.winBig?.();
      await sleep(700);
      let guard = 0;
      while (pending > 0 && guard++ < 100 && tokenRef.current === token) {
        pending -= 1;
        setFreeLeft(pending);
        const freeRes = resolveCascadeSpin(rng, safeBet, true);
        freeCount += 1;
        const freeDone = await animate(freeRes, token);
        if (!freeDone) { busyRef.current = false; setBusy(false); return; }
        totalWin += freeRes.totalWin;
        if (freeRes.freeSpinsAwarded > 0) {
          pending += freeRes.freeSpinsAwarded;
          setFreeTotal((t) => t + freeRes.freeSpinsAwarded);
          setNotice(L(lang, `🎁 Re-déclenchement : +${freeRes.freeSpinsAwarded} tours gratuits !`, `🎁 Retrigger: +${freeRes.freeSpinsAwarded} free spins!`));
        }
        await sleep(320);
      }
    }
    if (tokenRef.current !== token) { busyRef.current = false; setBusy(false); return; }

    if (totalWin > 0) bankCredit(totalWin, 'Cascades · gain', 'bonus');
    else audio.lose();
    setLastWin(totalWin);
    setStepText(
      totalWin > 0
        ? L(lang, `Gain total : +${formatChips(totalWin)} RC${freeCount > 0 ? ` (dont ${freeCount} tours gratuits)` : ''}`, `Total win: +${formatChips(totalWin)} RC${freeCount > 0 ? ` (incl. ${freeCount} free spins)` : ''}`)
        : L(lang, 'Aucun alignement gagnant sur ce tour.', 'No winning line on this spin.'),
    );
    setSession((s) => ({ ...s, freeSpins: s.freeSpins + freeCount, won: s.won + totalWin, bonus: s.bonus + (bonusTriggered ? 1 : 0) }));
    useCareerStore.getState().recordCascade({ bet: safeBet, win: totalWin, freeSpins: freeCount, bonusTriggered });
    useChallengesStore.getState().record('cascade-play', 1);
    useProfile.getState().refreshAchievements();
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
    if (viewMode === '3d' && !busyRef.current) {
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
