import { useEffect, useRef, useState } from 'react';
import { audio } from '../../audio';
import { bankCredit, bankStake, useBankBalance } from '../../economy/bank';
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

const RED_SUITS = new Set(['♥', '♦']);

function PlayingCardMini({ card, hidden = false }: { card: Card; hidden?: boolean }) {
  const lang = usePolish((s) => s.lang);
  if (hidden) return <span className="p34-playing-card p34-playing-card--back" aria-label={L(lang, 'carte cachée', 'hidden card')}>🂠</span>;
  return (
    <span className={`p34-playing-card${RED_SUITS.has(card.suit) ? ' is-red' : ''}`}>
      {card.rank}{card.suit}
    </span>
  );
}

function HandView({ hand, active, label }: { hand: SwitchRound['hands'][number]; active: boolean; label: string }) {
  const v = handValue(hand.cards);
  return (
    <div className={`p34-hand${active ? ' is-active' : ''}${hand.done ? ' is-done' : ''}`} data-testid={`switch-${label}`}>
      <div className="p34-hand-head">
        <strong>{label === 'hand1' ? 'Main 1' : 'Main 2'}</strong>
        <span>{v.total}{v.soft ? ' souple' : ''} · {formatChips(hand.bet)} RC</span>
      </div>
      <div className="p34-cards-row">
        {hand.cards.map((c, i) => <PlayingCardMini key={i} card={c} />)}
      </div>
      <div className="p34-hand-result">
        {hand.result === 'win' && '✅ Gagnée'}
        {hand.result === 'blackjack' && '✨ Blackjack 1:1'}
        {hand.result === 'push' && '🤝 Égalité'}
        {hand.result === 'push22' && '2️⃣2️⃣ Poussée (croupier 22)'}
        {hand.result === 'lose' && '❌ Perdue'}
      </div>
    </div>
  );
}

/** Phase 34 — Blackjack Switch (overlay, deux mains, échange de la seconde carte, règle du 22). */
export default function SwitchOverlay({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const [wager, setWager] = useState(25);
  const [round, setRound] = useState<SwitchRound | null>(null);
  const [notice, setNotice] = useState('');
  const [history, setHistory] = useState<{ wins: number; losses: number; hands: number; rtp: number }>({ wins: 0, losses: 0, hands: 0, rtp: 0 });
  const stakedRef = useRef(0);
  const returnedRef = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
  };

  const apply = (fn: (r: SwitchRound) => SwitchRound) => {
    if (!round || round.phase !== 'player') return;
    settleIfNeeded(fn(round), round.hands[0].bet);
  };

  const active = round?.phase === 'player' ? round.active : null;
  const canAct = round?.phase === 'player';
  const canSwap = canAct && !round!.swapped && round!.hands[0].cards.length === 2 && round!.hands[1].cards.length === 2;

  return (
    <div className="p34-overlay" role="dialog" aria-modal="true" aria-label="Blackjack Switch" data-testid="switch-overlay">
      <div className="p34-card p34-switch-card">
        <header className="p34-head">
          <div>
            <p className="p34-eyebrow">{L(lang, 'SALLE DE BLACKJACK · TABLE SWITCH · PHASE 34', 'BLACKJACK ROOM · SWITCH TABLE · PHASE 34')}</p>
            <h2 className="p34-title">🃏 {L(lang, 'Blackjack Switch', 'Blackjack Switch')}</h2>
          </div>
          <button type="button" className="p34-btn p34-btn--ghost" onClick={onClose} data-testid="switch-close">
            {L(lang, 'Quitter', 'Leave')}
          </button>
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
