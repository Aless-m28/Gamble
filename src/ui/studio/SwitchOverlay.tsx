import { useEffect, useRef, useState } from 'react';
import { audio } from '../../audio';
import { bankBalance, bankCredit, bankStake, useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { createRng, randomSeed } from '../../slots/rng';
import { handValue, type Card } from '../../games/blackjack';
import {
  SWITCH_LIMITS,
  SWITCH_RULES_FR,
  canSwitchDouble,
  canSwitchHit,
  startSwitchRound,
  swapSecondCards,
  switchDouble,
  switchHit,
  switchStand,
  type SwitchRound,
} from '../../games/blackjackSwitch';
import { useCareerStore } from '../../games/phase20/careerStore';
import { useChallengesStore } from '../../games/challengeStore';
import { useProfile } from '../../progression/profileStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import SpecialHud, { useSpecialView, useTablePoint } from '../table/SpecialHud';
import { Table2DQuickActions } from '../table/TableQuickHelp';

const RED_SUITS = new Set(['♥', '♦']);
const SWITCH_CHIPS = [10, 20, 25, 50, 100, 200] as const;

function PlayingCardMini({ card, hidden = false, dealIn = false, delay = 0 }: { card: Card; hidden?: boolean; dealIn?: boolean; delay?: number }) {
  const lang = usePolish((s) => s.lang);
  const cls = dealIn ? ' t40-deal-in' : '';
  const style = dealIn ? { animationDelay: `${delay}ms` } : undefined;
  if (hidden) return <span className={`p34-playing-card p34-playing-card--back${cls}`} style={style} aria-label={L(lang, 'carte cachée', 'hidden card')}>🂠</span>;
  return (
    <span className={`p34-playing-card${RED_SUITS.has(card.suit) ? ' is-red' : ''}${cls}`} style={style}>
      {card.rank}{card.suit}
    </span>
  );
}

function resultLabel(result: SwitchRound['hands'][number]['result']): string {
  if (result === 'win') return '✅ Gagnée';
  if (result === 'blackjack') return '✨ Blackjack 1:1';
  if (result === 'push') return '🤝 Égalité';
  if (result === 'push22') return '2️⃣2️⃣ Poussée (croupier 22)';
  if (result === 'lose') return '❌ Perdue';
  return '';
}

function HandView({ hand, active, label, dealIn = false }: { hand: SwitchRound['hands'][number]; active: boolean; label: string; dealIn?: boolean }) {
  const v = handValue(hand.cards);
  return (
    <div className={`p34-hand${active ? ' is-active' : ''}${hand.done ? ' is-done' : ''}`} data-testid={`switch-${label}`}>
      <div className="p34-hand-head">
        <strong>{label === 'hand1' ? 'Main 1' : 'Main 2'}</strong>
        <span>{v.total}{v.soft ? ' souple' : ''} · {formatChips(hand.bet)} RC</span>
      </div>
      <div className="p34-cards-row">
        {hand.cards.map((c, i) => <PlayingCardMini key={i} card={c} dealIn={dealIn} delay={i * 90} />)}
      </div>
      <div className="p34-hand-result">{resultLabel(hand.result)}</div>
    </div>
  );
}

/** Phase 34 — Blackjack Switch (3D par défaut depuis la Phase 40, fenêtre 2D en option). */
export default function SwitchOverlay({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const [viewMode, toggleView] = useSpecialView();
  const { pt, cameraView } = useTablePoint('switch');
  const [wager, setWager] = useState(25);
  const [round, setRound] = useState<SwitchRound | null>(null);
  const [notice, setNotice] = useState('');
  const [history, setHistory] = useState<{ wins: number; losses: number; hands: number; rtp: number }>({ wins: 0, losses: 0, hands: 0, rtp: 0 });
  const stakedRef = useRef(0);
  const returnedRef = useRef(0);

  const settleIfNeeded = (next: SwitchRound, w: number) => {
    if (next.phase !== 'settled') {
      setRound(next);
      return;
    }
    setRound(next);
    const returned = next.totalReturned;
    bankCredit(returned, 'Blackjack Switch · règlement', 'bonus');
    const net = returned - next.totalStaked;
    const handsWon = next.hands.filter((h) => h.result === 'win' || h.result === 'blackjack').length;
    const won = net > 0;
    stakedRef.current += next.totalStaked;
    returnedRef.current += returned;
    setHistory((h) => ({
      wins: h.wins + (won ? 1 : 0),
      losses: h.losses + (won ? 0 : 1),
      hands: h.hands + 1,
      rtp: stakedRef.current > 0 ? returnedRef.current / stakedRef.current : 0,
    }));
    useCareerStore.getState().recordSwitch({ won, handsWon });
    useChallengesStore.getState().record('studio-switch-play', 1);
    useProfile.getState().refreshAchievements();
    if (net > 0) { audio.winSmall(); setNotice(L(lang, `Manche gagnée : +${formatChips(net)} RC nets (retour ${formatChips(returned)} RC).`, `Round won: +${formatChips(net)} net RC (returned ${formatChips(returned)} RC).`)); }
    else if (net === 0) { audio.chip(); setNotice(L(lang, `Égalité : mise de ${formatChips(next.totalStaked)} RC rendue.`, `Push: ${formatChips(next.totalStaked)} RC stake returned.`)); }
    else { audio.lose(); setNotice(L(lang, `Manche perdue : ${formatChips(-net)} RC.`, `Round lost: ${formatChips(-net)} RC.`)); }
    void w;
  };

  const start = () => {
    audio.unlock();
    const w = Math.max(SWITCH_LIMITS.min, Math.min(SWITCH_LIMITS.max, Math.floor(wager) || SWITCH_LIMITS.min, Math.floor(balance / 2)));
    if (w < SWITCH_LIMITS.min || !bankStake(w * 2)) {
      setNotice(L(lang, 'Solde insuffisant : il faut au moins 20 RC pour miser sur les deux mains.', 'Not enough balance: at least 20 RC is needed for both hands.'));
      return;
    }
    setNotice('');
    const r = startSwitchRound(createRng(randomSeed()), w);
    setRound(r);
    audio.chip();
    audio.cardDeal();
  };

  const apply = (fn: (r: SwitchRound) => SwitchRound) => {
    if (!round || round.phase !== 'player') return;
    const next = fn(round);
    // Lot 51 — Doubler : la mise supplémentaire de la main est débitée (avec contrôle du solde).
    const extraStake = next.totalStaked - round.totalStaked;
    if (extraStake > 0) {
      if (bankBalance() < extraStake || !bankStake(extraStake)) {
        setNotice(L(lang, 'Solde insuffisant pour doubler cette main.', 'Not enough balance to double this hand.'));
        return;
      }
    }
    settleIfNeeded(next, round.hands[0].bet);
  };

  const active = round?.phase === 'player' ? round.active : null;
  const canAct = round?.phase === 'player';
  const canSwap = canAct && !round!.swapped && round!.hands[0].cards.length === 2 && round!.hands[1].cards.length === 2 && canSwitchHit(round!, round!.active);

  // Raccourcis clavier cohérents : Espace = distribuer, H = tirer, S = rester, D = doubler, X = échanger.
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    // Phase 40 : l'aide rapide ouverte garde la main (Échap la referme sans quitter la table).
    if (typeof document !== 'undefined' && document.querySelector('.t40-qhelp')) return;
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (k === ' ' || k === 'enter') {
      if (el && typeof el.closest === 'function' && el.closest('button')) return;
      if (!canAct) {
        e.preventDefault();
        start();
      }
      return;
    }
    if (!round || round.phase !== 'player') return;
    if (k === 'h' && canSwitchHit(round, round.active)) { e.preventDefault(); apply((r) => switchHit(r, createRng(randomSeed()))); }
    else if (k === 's' && canSwitchHit(round, round.active)) { e.preventDefault(); apply(switchStand); }
    else if (k === 'd' && canSwitchDouble(round, round.active)) { e.preventDefault(); apply((r) => switchDouble(r, createRng(randomSeed()))); }
    else if (k === 'x' && canSwap) { e.preventDefault(); audio.cardFlip(); apply(swapSecondCards); }
  };
  useEffect(() => {
    const fn = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, []);

  // ---------------------------------------------------------------- VUE 3D (défaut)
  if (viewMode === '3d') {
    const dealerAt = pt(0, cameraView === 'top' ? -0.95 : -1.05, 1.0);
    const hand1At = pt(cameraView === 'top' ? -0.5 : -0.42, cameraView === 'top' ? 0.42 : 0.86, 0.96);
    const hand2At = pt(cameraView === 'top' ? 0.5 : 0.42, cameraView === 'top' ? 0.42 : 0.86, 0.96);
    const betAt = pt(0, cameraView === 'top' ? 0.86 : 1.12, 0.95);
    const canHitActive = !!round && round.phase === 'player' && canSwitchHit(round, round.active);
    return (
      <SpecialHud
        id="switch"
        camKind="switch"
        testId="switch-overlay"
        title="Blackjack Switch"
        titleEn="Blackjack Switch"
        icon="🃏"
        eyebrow={L(lang, 'SALLE DE BLACKJACK · TABLE SWITCH · VUE 3D', 'BLACKJACK ROOM · SWITCH TABLE · 3D VIEW')}
        meta={(
          <>
            <span className="p34-pill">📊 RTP 98,09 %</span>
            <span className="p34-pill">✋ {L(lang, '2 mains · échange 2e carte · règle du 22', '2 hands · swap 2nd card · 22 rule')}</span>
            {history.hands > 0 && <span className="p34-pill">🧾 {history.hands} {L(lang, 'manches', 'rounds')} · {history.wins} V / {history.losses} D · RTP {((history.rtp || 0) * 100).toFixed(1)} %</span>}
          </>
        )}
        onClose={onClose}
        onToggle2D={toggleView}
        dock={(
          <>
            {notice && <p className="t3d__notice" role="status">{notice}</p>}
            {canAct && round ? (
              <>
                <p className="t3d__total t3d__total--center">
                  {L(lang, 'Main active', 'Active hand')} : <strong>{round.active + 1}/2</strong>
                  {' · '}{round.swapped ? L(lang, 'Seconde carte échangée ✓', 'Second cards swapped ✓') : L(lang, 'Échange de la 2e carte encore possible', 'Second-card swap still available')}
                </p>
                <div className="t3d__actions t3d__actions--center">
                  <button type="button" className="table-btn table-btn--primary" disabled={!canHitActive} onClick={() => apply((r) => switchHit(r, createRng(randomSeed())))} data-testid="switch-hit">
                    {L(lang, `Tirer (main ${round.active + 1})`, `Hit (hand ${round.active + 1})`)} <kbd className="t3d__kbd">H</kbd>
                  </button>
                  <button type="button" className="table-btn" disabled={!canHitActive} onClick={() => apply(switchStand)} data-testid="switch-stand">
                    {L(lang, `Rester (main ${round.active + 1})`, `Stand (hand ${round.active + 1})`)} <kbd className="t3d__kbd">S</kbd>
                  </button>
                  <button type="button" className="table-btn" disabled={!canSwitchDouble(round, round.active)} onClick={() => apply((r) => switchDouble(r, createRng(randomSeed())))} data-testid="switch-double">
                    {L(lang, 'Doubler', 'Double')} <kbd className="t3d__kbd">D</kbd>
                  </button>
                  <button type="button" className="p34-btn p34-btn--pink" disabled={!canSwap} onClick={() => { audio.cardFlip(); apply(swapSecondCards); }} data-testid="switch-swap">
                    🔄 {L(lang, 'Échanger la 2e carte', 'Swap 2nd card')} <kbd className="t3d__kbd">X</kbd>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="t3d__row">
                  <div className="t3d__chips" role="group" aria-label={L(lang, 'Mise par main', 'Bet per hand')}>
                    {SWITCH_CHIPS.map((v, i) => (
                      <button
                        key={v}
                        type="button"
                        className={`p34-btn t40-chip${wager === v ? ' is-active' : ''}`}
                        aria-pressed={wager === v}
                        title={`${i + 1}`}
                        onClick={() => { setWager(v); audio.unlock(); audio.click(); }}
                        data-testid={`switch-chip-${v}`}
                      >
                        {v} <kbd className="t3d__kbd">{i + 1}</kbd>
                      </button>
                    ))}
                  </div>
                  <p className="t3d__total">
                    {L(lang, 'Mise par main :', 'Bet per hand:')} <strong>{formatChips(wager)} RC</strong>
                    {' · '}{L(lang, 'Total', 'Total')} {formatChips(wager * 2)} RC
                  </p>
                </div>
                <div className="t3d__actions t3d__actions--center">
                  <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={start} data-testid="switch-deal">
                    {round ? L(lang, 'Nouvelle manche (2 × mise)', 'New round (2 × bet)') : L(lang, 'Distribuer les deux mains', 'Deal both hands')} <kbd className="t3d__kbd">Espace</kbd>
                  </button>
                </div>
              </>
            )}
          </>
        )}
      >
        <div className="t40-stage" data-p40-view={cameraView}>
          <div className="t40-tag t40-tag--wide" style={{ left: `${dealerAt.x * 100}%`, top: `${dealerAt.y * 100}%` }} data-testid="switch-dealer">
            <span className="t3d__tag-title">
              {L(lang, 'Croupier', 'Dealer')}{round?.phase === 'settled' ? ` · ${handValue(round.dealer).total}` : ''}
              {round?.phase === 'settled' && handValue(round.dealer).total === 22 ? ` · ${L(lang, 'règle du 22', '22 rule')}` : ''}
            </span>
            <span className="p34-cards-row">
              {round
                ? round.dealer.map((c, i) => <PlayingCardMini key={i} card={c} hidden={i === 1 && round.holeHidden} dealIn={round.holeHidden === false || i === 0} delay={i * 90} />)
                : <span className="t3d__tag-sub">—</span>}
            </span>
          </div>

          {[0, 1].map((idx) => {
            const at = idx === 0 ? hand1At : hand2At;
            const hand = round?.hands[idx];
            const isActive = canAct && active === idx;
            return (
              <div
                key={idx}
                role="button"
                tabIndex={isActive ? 0 : -1}
                aria-disabled={!isActive || !canHitActive}
                className={`t3d__hot t40-hand-hot${isActive ? ' is-live' : ''}${isActive ? '' : ' is-idle'}`}
                style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%` }}
                title={isActive ? L(lang, 'Tirer une carte (H)', 'Hit (H)') : undefined}
                aria-label={L(lang, `Main ${idx + 1}`, `Hand ${idx + 1}`)}
                onClick={() => isActive && canHitActive && apply((r) => switchHit(r, createRng(randomSeed())))}
                onKeyDown={(e) => {
                  if (isActive && canHitActive && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    apply((r) => switchHit(r, createRng(randomSeed())));
                  }
                }}
                data-testid={`switch-hand-zone-${idx + 1}`}
              >
                {hand ? (
                  <HandView hand={hand} active={isActive} label={idx === 0 ? 'hand1' : 'hand2'} dealIn />
                ) : (
                  <span className="t3d__zone-label">{L(lang, `Main ${idx + 1}`, `Hand ${idx + 1}`)}</span>
                )}
                {isActive && <span className="t3d__hint">{L(lang, 'Touchez la main = Tirer', 'Tap the hand = Hit')}</span>}
              </div>
            );
          })}

          <div className="t40-tag" style={{ left: `${betAt.x * 100}%`, top: `${betAt.y * 100}%` }}>
            <span className="t3d__tag-title">{L(lang, 'Mise', 'Bet')}</span>
            <span className="t3d__tag-sub">
              {round ? `${formatChips(round.totalStaked)} RC` : `${formatChips(wager * 2)} RC`}
            </span>
          </div>
        </div>
      </SpecialHud>
    );
  }

  // ---------------------------------------------------------------- VUE 2D (option)
  return (
    <div className="p34-overlay" role="dialog" aria-modal="true" aria-label="Blackjack Switch" data-testid="switch-overlay">
      <div className="p34-card p34-switch-card">
        <header className="p34-head">
          <div>
            <p className="p34-eyebrow">{L(lang, 'SALLE DE BLACKJACK · TABLE SWITCH · PHASE 34', 'BLACKJACK ROOM · SWITCH TABLE · PHASE 34')}</p>
            <h2 className="p34-title">🃏 {L(lang, 'Blackjack Switch', 'Blackjack Switch')}</h2>
          </div>
          <Table2DQuickActions id="switch" onToggleView={toggleView} onClose={onClose} closeTestId="switch-close" />
        </header>
        <p className="p34-sub">{L(lang, SWITCH_RULES_FR, 'Blackjack Switch: two hands, same bet. Before playing, swap the second card between both hands (once). Blackjack pays 1:1, dealer hits soft 17, and a dealer 22 pushes all non-busted hands (except a natural blackjack). Double allowed on any two-card hand.')}</p>
        <div className="p34-quiz-meta">
          <span className="p34-pill">💳 {L(lang, 'Solde', 'Balance')} : {formatChips(balance)} RC</span>
          <span className="p34-pill">📊 {L(lang, 'RTP mesuré (100 000 mains, stratégie de base simplifiée)', 'Measured RTP (100,000 hands, simple basic strategy)')} : <strong>98,09 %</strong></span>
          <span className="p34-pill">✋ {L(lang, '2 mains · échange 2e carte · règle du 22', '2 hands · swap 2nd card · 22 rule')}</span>
          {history.hands > 0 && <span className="p34-pill">🧾 {history.hands} {L(lang, 'manches', 'rounds')} · {history.wins} V / {history.losses} D · RTP {((history.rtp || 0) * 100).toFixed(1)} %</span>}
        </div>

        <div className="p34-switch-top">
          <label className="p34-field">
            {L(lang, `Mise par main (${SWITCH_LIMITS.min}–${SWITCH_LIMITS.max} RC)`, `Bet per hand (${SWITCH_LIMITS.min}–${SWITCH_LIMITS.max} RC)`)}
            <input type="number" min={SWITCH_LIMITS.min} max={SWITCH_LIMITS.max} step={5} value={wager} onChange={(e) => setWager(Number(e.target.value))} disabled={canAct} />
          </label>
          <button type="button" className="p34-btn p34-btn--gold" onClick={start} disabled={canAct} data-testid="switch-deal">
            {round ? L(lang, 'Nouvelle manche (2 × mise)', 'New round (2 × bet)') : L(lang, 'Distribuer les deux mains', 'Deal both hands')}
          </button>
          {round && canSwap && (
            <button type="button" className="p34-btn p34-btn--pink" onClick={() => apply(swapSecondCards)} data-testid="switch-swap">
              🔄 {L(lang, 'Échanger la 2e carte', 'Swap 2nd card')}
            </button>
          )}
        </div>

        {notice && <p className="p34-notice" role="status">{notice}</p>}

        {round && (
          <div className="p34-switch-table">
            <div className="p34-dealer">
              <span className="p34-dealer-label">{L(lang, 'Croupier', 'Dealer')}{round.phase === 'settled' ? ` · ${handValue(round.dealer).total}` : ''}</span>
              <div className="p34-cards-row">
                {round.dealer.map((c, i) => <PlayingCardMini key={i} card={c} hidden={i === 1 && round.holeHidden} />)}
              </div>
              {round.phase === 'settled' && handValue(round.dealer).total === 22 && <span className="p34-pill p34-pill--gold">22 → {L(lang, 'règle du 22 : mains poussées', '22 rule: hands pushed')}</span>}
            </div>
            <div className="p34-hands">
              <HandView hand={round.hands[0]} active={active === 0} label="hand1" />
              <HandView hand={round.hands[1]} active={active === 1} label="hand2" />
            </div>
            {canAct && (
              <div className="p34-actions">
                <button type="button" className="p34-btn p34-btn--gold" disabled={!canSwitchHit(round, round.active)} onClick={() => apply((r) => switchHit(r, createRng(randomSeed())))} data-testid="switch-hit">
                  {L(lang, `Tirer (main ${round.active + 1})`, `Hit (hand ${round.active + 1})`)}
                </button>
                <button type="button" className="p34-btn" disabled={!canSwitchHit(round, round.active)} onClick={() => apply(switchStand)} data-testid="switch-stand">
                  {L(lang, `Rester (main ${round.active + 1})`, `Stand (hand ${round.active + 1})`)}
                </button>
                <button type="button" className="p34-btn" disabled={!canSwitchDouble(round, round.active)} onClick={() => apply((r) => switchDouble(r, createRng(randomSeed())))} data-testid="switch-double">
                  {L(lang, 'Doubler', 'Double')}
                </button>
              </div>
            )}
            {round.phase === 'player' && (
              <p className="p34-hint">
                {round.swapped ? L(lang, 'Seconde carte échangée ✓', 'Second cards swapped ✓') : L(lang, 'Vous pouvez encore échanger la seconde carte avant de tirer.', 'You can still swap the second card before hitting.')}
                {' · '}{L(lang, 'Main active', 'Active hand')} : {round.active + 1}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
