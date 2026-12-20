import { useState } from 'react';
import { audio } from '../../audio';
import { bank, useBankBalance } from '../../economy/bank';
import { useSessionStore } from '../../economy/session';
import { formatChips } from '../../economy/walletStore';
import { useProfile } from '../../progression/profileStore';
import { useCareerStore } from '../../games/phase20/careerStore';
import { createRng, randomSeed } from '../../slots/rng';
import { videoPokerLabel, type PlayingCard } from '../../games/bonus/videoPoker';
import {
  MULTI_VIDEO_BET_PER_HAND,
  MULTI_VIDEO_HAND_CHOICES,
  MULTI_VIDEO_RTP_TEXT_EN,
  MULTI_VIDEO_RTP_TEXT_FR,
  dealMultiVideoPoker,
  playMultiVideoHands,
  type MultiVideoDeal,
  type MultiVideoHandResult,
  type MultiVideoResult,
} from '../../games/phase19/multiVideoPoker';
import { L, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { PlayingCard as TableCard } from '../table/BlackjackGame';
import HelpButton from '../help/HelpButton';

function toTableCard(card: PlayingCard) {
  const rankMap: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const suitMap: Record<string, string> = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' };
  return { rank: (rankMap[card.rank] ?? String(card.rank)) as '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A', suit: (suitMap[card.suit] ?? '♠') as '♠' | '♥' | '♦' | '♣' };
}

function handLabel(lang: Lang, hand: MultiVideoHandResult['hand']): string {
  const fr: Record<string, string> = {
    'royal-flush': 'Quinte royale', 'straight-flush': 'Quinte couleur', 'four-of-a-kind': 'Carré', 'full-house': 'Full',
    flush: 'Couleur', straight: 'Suite', 'three-of-a-kind': 'Brelan', 'two-pair': 'Deux paires', 'jacks-or-better': 'Paire de Valets ou mieux', nothing: 'Rien',
  };
  return L(lang, fr[hand] ?? videoPokerLabel(hand), videoPokerLabel(hand));
}

export default function MultiVideoPokerGame() {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const [handCount, setHandCount] = useState<number>(5);
  const [deal, setDeal] = useState<MultiVideoDeal | null>(null);
  const [held, setHeld] = useState<boolean[]>([false, false, false, false, false]);
  const [result, setResult] = useState<MultiVideoResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const totalBet = MULTI_VIDEO_BET_PER_HAND * handCount;
  const phase: 'idle' | 'holding' | 'result' = result ? 'result' : deal ? 'holding' : 'idle';

  const onDeal = () => {
    audio.unlock();
    if (totalBet > balance) {
      setNotice(L(lang, 'Solde insuffisant pour cette mise.', 'Not enough balance for this bet.'));
      audio.error();
      return;
    }
    if (!bank().stakeChips(totalBet)) {
      setNotice(L(lang, 'Solde insuffisant pour cette mise.', 'Not enough balance for this bet.'));
      audio.error();
      return;
    }
    useSessionStore.getState().record(totalBet, 0);
    const rng = createRng(randomSeed());
    setDeal(dealMultiVideoPoker(rng, handCount));
    setHeld([false, false, false, false, false]);
    setResult(null);
    setNotice(null);
    audio.cardDeal();
  };

  const onDraw = () => {
    audio.unlock();
    if (!deal) return;
    const played = playMultiVideoHands(deal.base, held, deal.decks, MULTI_VIDEO_BET_PER_HAND);
    if (played.totalWin > 0) {
      bank().creditChips(played.totalWin, 'Gain poker vidéo multi-mains', 'bonus');
      audio.winSmall();
    } else {
      audio.lose();
    }
    useSessionStore.getState().record(0, played.totalWin);
    useProfile.getState().recordGame({
      game: 'arcade',
      label: 'Poker vidéo multi-mains',
      bet: played.totalBet,
      win: played.totalWin,
      detail: `${handCount} mains · ${played.hands.filter((h) => h.multiplier > 0).length} gagnante(s)`,
    });
    useCareerStore.getState().recordVideoPoker(played.totalWin > 0);
    setResult(played);
  };

  const toggleHold = (i: number) => {
    if (phase !== 'holding') return;
    audio.click();
    setHeld((prev) => prev.map((v, idx) => (idx === i ? !v : v)));
  };

  return (
    <div className="p19-game p19-video">
      <div className="p19-game__head">
        <div>
          <p className="modal__eyebrow">{L(lang, 'Poker vidéo · Jacks or Better 9/6', 'Video poker · Jacks or Better 9/6')}</p>
          <h3>{L(lang, 'Poker vidéo multi-mains', 'Multi-hand video poker')}</h3>
          <HelpButton id="videopoker" ctx={{ videoPhase: phase }} />
        </div>
        <span className="p19-badge">{L(lang, `${totalBet} RC par donne`, `${totalBet} RC per deal`)}</span>
      </div>
      <p className="p19-text">{L(lang, MULTI_VIDEO_RTP_TEXT_FR, MULTI_VIDEO_RTP_TEXT_EN)}</p>

      <div className="p19-toolbar">
        <span className="p19-sub">{L(lang, 'Nombre de mains', 'Number of hands')}</span>
        {MULTI_VIDEO_HAND_CHOICES.map((h) => (
          <button
            key={h}
            type="button"
            className={`table-btn table-btn--small${handCount === h ? ' is-active' : ''}`}
            disabled={phase === 'holding'}
            onClick={() => { setHandCount(h); setResult(null); setDeal(null); }}
          >
            {h} {L(lang, 'mains', 'hands')}
          </button>
        ))}
        <span className="p19-sub">
          {L(lang, `Mise : ${MULTI_VIDEO_BET_PER_HAND} RC × ${handCount} = ${formatChips(totalBet)} RC`, `Bet: ${MULTI_VIDEO_BET_PER_HAND} RC × ${handCount} = ${formatChips(totalBet)} RC`)}
        </span>
      </div>

      {deal && (
        <div className="p19-video__base">
          <div className="p19-video__label">
            <strong>{L(lang, 'Main de base', 'Base hand')}</strong>
            <span>{phase === 'holding' ? L(lang, 'Touchez les cartes à garder puis tirez.', 'Tap cards to hold, then draw.') : L(lang, 'Cartes gardées en surbrillance.', 'Held cards are highlighted.')}</span>
          </div>
          <div className="p19-video__cards">
            {deal.base.map((card, i) => (
              <button
                key={`base-${i}`}
                type="button"
                className={`p19-holdcard${held[i] ? ' is-held' : ''}${result && result.hands[0] && !held[i] ? ' is-drawn' : ''}`}
                disabled={phase !== 'holding'}
                aria-pressed={held[i]}
                onClick={() => toggleHold(i)}
                title={L(lang, held[i] ? 'Gardée' : 'À remplacer', held[i] ? 'Held' : 'To replace')}
              >
                <TableCard card={toTableCard(result ? (result.hands[0]?.cards[i] ?? card) : card)} delay={i * 80} />
                <span>{held[i] ? L(lang, 'GARDÉE', 'HELD') : L(lang, 'TIRER', 'DRAW')}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {result && (
        <div className="p19-video__hands">
          {result.hands.map((h, hi) => (
            <div key={hi} className={`p19-video__row${h.win > 0 ? ' is-win' : ''}`}>
              <span className="p19-video__handno">#{hi + 1}</span>
              <span className="p19-video__rowcards">
                {h.cards.map((c, i) => <TableCard key={i} card={toTableCard(c)} delay={i * 60} />)}
              </span>
              <span className="p19-video__result">
                <strong>{handLabel(lang, h.hand)}</strong>
                <small>{h.multiplier > 0 ? `${h.multiplier}× · +${formatChips(h.win)} RC` : `0×`}</small>
              </span>
            </div>
          ))}
        </div>
      )}

      {notice && <p className="p19-notice p19-notice--warn" role="alert">{notice}</p>}
      {result && (
        <div className={`p19-banner${result.totalWin > 0 ? ' is-win' : ''}`} role="status">
          <strong>
            {result.totalWin > 0
              ? L(lang, `Gain total ${formatChips(result.totalWin)} RC sur ${formatChips(result.totalBet)} RC misés`, `Total win ${formatChips(result.totalWin)} RC on ${formatChips(result.totalBet)} RC staked`)
              : L(lang, `Aucun gain sur ${formatChips(result.totalBet)} RC misés`, `No win on ${formatChips(result.totalBet)} RC staked`)}
          </strong>
          <span>{L(lang, `RTP du tour : ${(result.rtp * 100).toFixed(1)} %`, `Round RTP: ${(result.rtp * 100).toFixed(1)}%`)}</span>
        </div>
      )}

      <div className="p19-actions">
        {!deal && (
          <button type="button" className="btn btn--gold" onClick={onDeal}>
            {L(lang, `Distribuer · ${formatChips(totalBet)} RC`, `Deal · ${formatChips(totalBet)} RC`)}
          </button>
        )}
        {phase === 'holding' && (
          <button type="button" className="btn btn--gold" onClick={onDraw}>
            {L(lang, 'Tirer les cartes', 'Draw cards')}
          </button>
        )}
        {phase === 'result' && (
          <button type="button" className="btn btn--gold" onClick={onDeal}>
            {L(lang, 'Nouvelle donne', 'New deal')}
          </button>
        )}
      </div>
    </div>
  );
}
