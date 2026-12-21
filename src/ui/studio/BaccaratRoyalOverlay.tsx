import { useEffect, useRef, useState } from 'react';
import { audio } from '../../audio';
import { bankCredit, bankStake, useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { createRng, randomSeed } from '../../slots/rng';
import { createBaccaratShoe, type BaccaratRoundResult } from '../../games/baccarat';
import {
  BACCARAT_ROYAL_PROBS,
  BACCARAT_ROYAL_RTP,
  BACCARAT_ROYAL_RULES,
  baccaratRoyalPayouts,
  dealBaccaratRoyal,
  emptyBaccaratRoyalBets,
  royalHandTotal,
  totalBaccaratRoyalBets,
  type BaccaratRoyalBets,
  type BaccaratRoyalPayouts,
} from '../../games/baccaratRoyal';
import type { Card } from '../../games/blackjack';
import { useCareerStore } from '../../games/phase20/careerStore';
import { useProfile } from '../../progression/profileStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

const RED_SUITS = new Set(['♥', '♦']);
const BET_KEYS: Array<{ key: keyof BaccaratRoyalBets; fr: string; en: string; odds: string; rtp: number; prob: number }> = [
  { key: 'player', fr: 'Joueur', en: 'Player', odds: '1:1', rtp: BACCARAT_ROYAL_RTP.player, prob: BACCARAT_ROYAL_PROBS.player },
  { key: 'banker', fr: 'Banque', en: 'Banker', odds: '0,95:1', rtp: BACCARAT_ROYAL_RTP.banker, prob: BACCARAT_ROYAL_PROBS.banker },
  { key: 'tie', fr: 'Égalité', en: 'Tie', odds: '8:1', rtp: BACCARAT_ROYAL_RTP.tie, prob: BACCARAT_ROYAL_PROBS.tie },
  { key: 'royalPair', fr: 'Paire Royale', en: 'Royal Pair', odds: '11:1', rtp: BACCARAT_ROYAL_RTP.royalPair, prob: BACCARAT_ROYAL_PROBS.royalPair },
];

function CardMini({ card, hidden = false }: { card: Card; hidden?: boolean }) {
  const lang = usePolish((s) => s.lang);
  if (hidden) return <span className="p34-playing-card p34-playing-card--back" aria-label={L(lang, 'carte cachée', 'hidden card')}>🂠</span>;
  return <span className={`p34-playing-card${RED_SUITS.has(card.suit) ? ' is-red' : ''}`}>{card.rank}{card.suit}</span>;
}

interface RoundView {
  round: BaccaratRoundResult;
  bets: BaccaratRoyalBets;
  payouts: BaccaratRoyalPayouts;
  pair: boolean;
}

/**
 * Phase 35 — Baccarat Royal (salle des tables) : Punto Banco 6 jeux
 * (Joueur 1:1, Banque 0,95:1, Égalité 8:1) + pari annexe Paire Royale 11:1.
 * RTP et probabilités mesurés sur 100 000 mains, affichés dans l’overlay.
 */
export default function BaccaratRoyalOverlay({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const [bets, setBets] = useState<BaccaratRoyalBets>({ ...emptyBaccaratRoyalBets(), player: 25 });
  const [view, setView] = useState<RoundView | null>(null);
  const [notice, setNotice] = useState('');
  const [history, setHistory] = useState({ hands: 0, wins: 0, pairs: 0, staked: 0, returned: 0 });
  const shoeRef = useRef<Card[]>([]);
  const rngRef = useRef(createRng(randomSeed()));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const setBet = (key: keyof BaccaratRoyalBets, value: string) => {
    const n = Math.max(0, Math.min(5000, Math.floor(Number(value) || 0)));
    setBets((b) => ({ ...b, [key]: n }));
  };

  const total = totalBaccaratRoyalBets(bets);

  const deal = () => {
    audio.unlock();
    if (total <= 0) {
      setNotice(L(lang, 'Misez au moins 1 RC sur un pari.', 'Bet at least 1 RC on a wager.'));
      return;
    }
    if (total > Math.floor(balance)) {
      setNotice(L(lang, 'Solde insuffisant pour ces mises.', 'Not enough balance for these bets.'));
      return;
    }
    if (!bankStake(total)) {
      setNotice(L(lang, 'Solde insuffisant pour ces mises.', 'Not enough balance for these bets.'));
      return;
    }
    const rng = rngRef.current;
    if (shoeRef.current.length === 0) shoeRef.current = createBaccaratShoe(rng);
    const dealt = dealBaccaratRoyal(shoeRef.current, rng);
    shoeRef.current = dealt.shoe;
    const payouts = baccaratRoyalPayouts(bets, dealt.round);
    if (payouts.totalReturned > 0) bankCredit(payouts.totalReturned, 'Baccarat Royal · règlement', 'bonus');
    const net = payouts.totalReturned - total;
    const pairWon = payouts.lines.some((l) => l.bet === 'royalPair' && l.won);
    if (net > 0) {
      audio.winSmall();
      setNotice(L(lang, `Main gagnée : +${formatChips(net)} RC nets (retour ${formatChips(payouts.totalReturned)} RC).`, `Hand won: +${formatChips(net)} net RC (returned ${formatChips(payouts.totalReturned)} RC).`));
    } else if (net === 0) {
      audio.chip();
      setNotice(L(lang, `Égalité : mise de ${formatChips(total)} RC rendue.`, `Push: ${formatChips(total)} RC returned.`));
    } else {
      audio.lose();
      setNotice(L(lang, `Main perdue : -${formatChips(-net)} RC.`, `Hand lost: -${formatChips(-net)} RC.`));
    }
    setView({ round: dealt.round, bets: { ...bets }, payouts, pair: dealt.pair });
    setHistory((h) => ({
      hands: h.hands + 1,
      wins: h.wins + (net > 0 ? 1 : 0),
      pairs: h.pairs + (pairWon ? 1 : 0),
      staked: h.staked + total,
      returned: h.returned + payouts.totalReturned,
    }));
    useCareerStore.getState().recordBaccaratRoyal({ won: net > 0, pairWon });
    useProfile.getState().refreshAchievements();
  };

  const observedRtp = history.staked > 0 ? ((history.returned / history.staked) * 100).toFixed(1) : null;
  const outcomeLabel = view
    ? view.round.outcome === 'player'
      ? L(lang, 'Joueur gagne', 'Player wins')
      : view.round.outcome === 'banker'
        ? L(lang, 'Banque gagne', 'Banker wins')
        : L(lang, 'Égalité', 'Tie')
    : '';

  return (
    <div className="p34-overlay p35-overlay" role="dialog" aria-modal="true" aria-label={L(lang, 'Baccarat Royal', 'Royal Baccarat')} data-testid="royal-overlay">
      <div className="p34-card p35-card">
        <header className="p34-head">
          <div>
            <p className="p34-eyebrow">{L(lang, 'SALLE DES TABLES · TABLE BACCARAT ROYAL · PHASE 35', 'TABLE ROOM · ROYAL BACCARAT TABLE · PHASE 35')}</p>
            <h2 className="p34-title">👑 {L(lang, 'Baccarat Royal', 'Royal Baccarat')}</h2>
          </div>
          <button type="button" className="p34-btn p34-btn--ghost" onClick={onClose} data-testid="royal-close">
            {L(lang, 'Quitter', 'Leave')}
          </button>
        </header>
        <p className="p34-sub">
          {L(lang, BACCARAT_ROYAL_RULES, 'Royal Baccarat: 6-deck shoe, closest to 9 wins. Player 1:1, Banker 0.95:1 (5% commission), Tie 8:1. Royal Pair side bet: the Player’s first two cards share the same rank, pays 11:1. On a Tie, Player and Banker stakes are returned.')}
        </p>

        <div className="p34-quiz-meta">
          <span className="p34-pill p34-pill--gold">💳 {L(lang, 'Solde', 'Balance')} : <strong>{formatChips(balance)} RC</strong></span>
          <span className="p34-pill">📊 {L(lang, 'RTP mesurés sur 100 000 mains', 'RTP measured on 100,000 hands')}</span>
          {history.hands > 0 && (
            <span className="p34-pill">🧾 {history.hands} {L(lang, 'mains', 'hands')} · {history.wins} {L(lang, 'gagnées', 'won')} · RTP {observedRtp} %</span>
          )}
        </div>

        <div className="p35-odds-table" data-testid="royal-odds">
          <div className="p35-odds-row p35-odds-head">
            <span>{L(lang, 'Pari', 'Bet')}</span>
            <span>{L(lang, 'Paiement', 'Pays')}</span>
            <span>RTP</span>
            <span>{L(lang, 'Probabilité', 'Probability')}</span>
            <span>{L(lang, 'Votre mise (RC)', 'Your bet (RC)')}</span>
          </div>
          {BET_KEYS.map((k) => (
            <div className="p35-odds-row" key={k.key}>
              <span><strong>{L(lang, k.fr, k.en)}</strong></span>
              <span>{k.odds}</span>
              <span>{k.rtp.toFixed(2)} %</span>
              <span>{k.prob.toFixed(2)} %</span>
              <span>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  step={5}
                  value={bets[k.key]}
                  onChange={(e) => setBet(k.key, e.target.value)}
                  aria-label={L(lang, `Mise ${k.fr}`, `${k.en} bet`)}
                  data-testid={`royal-bet-${k.key}`}
                />
              </span>
            </div>
          ))}
        </div>

        <div className="p35-slot-top">
          <span className="p34-pill">🎯 {L(lang, 'Mise totale', 'Total bet')} : <strong>{formatChips(total)} RC</strong></span>
          <button type="button" className="p34-btn p34-btn--gold p34-btn--big" onClick={deal} data-testid="royal-deal">
            🃏 {L(lang, 'Distribuer la main', 'Deal the hand')}
          </button>
          <button
            type="button"
            className="p34-btn"
            onClick={() => { setBets(emptyBaccaratRoyalBets()); setNotice(''); }}
            data-testid="royal-clear"
          >
            {L(lang, 'Effacer les mises', 'Clear bets')}
          </button>
        </div>

        {notice && <p className="p34-notice" role="status">{notice}</p>}

        {view && (
          <div className="p34-switch-table" data-testid="royal-result">
            <div className="p35-royal-hands">
              <div className="p34-hand">
                <div className="p34-hand-head">
                  <strong>{L(lang, 'Joueur', 'Player')}</strong>
                  <span>{royalHandTotal(view.round.player)} {L(lang, 'points', 'points')} · {formatChips(view.bets.player)} RC</span>
                </div>
                <div className="p34-cards-row">
                  {view.round.player.map((c, i) => <CardMini key={i} card={c} />)}
                </div>
                {view.pair && <div className="p35-pair-badge">💎 {L(lang, 'Paire Royale !', 'Royal Pair!')}</div>}
              </div>
              <div className="p34-hand">
                <div className="p34-hand-head">
                  <strong>{L(lang, 'Banque', 'Banker')}</strong>
                  <span>{royalHandTotal(view.round.banker)} {L(lang, 'points', 'points')} · {formatChips(view.bets.banker)} RC</span>
                </div>
                <div className="p34-cards-row">
                  {view.round.banker.map((c, i) => <CardMini key={i} card={c} />)}
                </div>
              </div>
            </div>
            <p className="p35-royal-outcome">
              <strong>{outcomeLabel}</strong>
              {' · '}{L(lang, 'Retour', 'Returned')} : {formatChips(view.payouts.totalReturned)} RC
              {' · '}{L(lang, 'Net', 'Net')} : {view.payouts.net >= 0 ? '+' : ''}{formatChips(view.payouts.net)} RC
            </p>
            <div className="p35-payouts">
              {view.payouts.lines.filter((l) => l.amount > 0).map((l) => (
                <span key={l.bet} className={`p34-pill${l.won ? ' p34-pill--gold' : ''}`}>
                  {l.bet === 'player' ? L(lang, 'Joueur', 'Player') : l.bet === 'banker' ? L(lang, 'Banque', 'Banker') : l.bet === 'tie' ? L(lang, 'Égalité', 'Tie') : L(lang, 'Paire Royale', 'Royal Pair')}
                  {' '}: {l.won ? `✅ +${formatChips(l.returned - l.amount)} RC` : l.returned > 0 ? `↩️ ${formatChips(l.returned)} RC` : `❌ -${formatChips(l.amount)} RC`}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
