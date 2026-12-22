import { useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../../audio';
import { bankCredit, bankStake, useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { getCurrentGame } from '../../game/engineBridge';
import { evaluateBest, legalActions, type PokerHand, type PokerPlayerState } from '../../games/poker';
import {
  HOLDEM4_BUY_IN_RC,
  applyBotAction,
  applyHumanAction,
  chipsToRc,
  defaultHoldem4Session,
  handHistoryRecap,
  startHoldem4Hand,
  tutorialStepFor,
  type Holdem4Session,
  type TutorialStep,
} from '../../games/phase28/holdem4';
import { L, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import HelpButton from '../help/HelpButton';
import { PlayingCard } from '../table/BlackjackGame';

const STYLE_FR: Record<string, { fr: string; en: string }> = {
  humain: { fr: 'Vous', en: 'You' },
  prudent: { fr: 'Prudent', en: 'Tight' },
  agressif: { fr: 'Agressif', en: 'Aggressive' },
  bluffeur: { fr: 'Bluffeur', en: 'Bluffer' },
  mathématique: { fr: 'Mathématique', en: 'Mathematical' },
};
const styleLabel = (lang: Lang, s: string) => (STYLE_FR[s] ? L(lang, STYLE_FR[s]!.fr, STYLE_FR[s]!.en) : s);

function Seat({
  player,
  hand,
  lang,
  isTurn,
  isButton,
}: {
  player: PokerPlayerState;
  hand: PokerHand;
  lang: Lang;
  isTurn: boolean;
  isButton: boolean;
}) {
  const showdown = hand.phase === 'complete' && hand.outcome?.showdown;
  const revealed = !!showdown && !!hand.outcome?.reveal.includes(player.index);
  const won = (hand.outcome?.winnings[player.index] ?? 0) > 0;
  const value = revealed ? hand.outcome?.hands[player.index] : undefined;
  return (
    <div className={`pk-seat${player.folded ? ' is-folded' : ''}${player.out ? ' is-out' : ''}${isTurn ? ' is-turn' : ''}${won ? ' is-winner' : ''}`}>
      <div className="pk-seat__head">
        <span className="pk-seat__style">{styleLabel(lang, player.style)}</span>
        {isButton && <span className="pk-seat__button" title={L(lang, 'Bouton (parle en dernier)', 'Button (acts last)')}>D</span>}
      </div>
      <div className="pk-seat__name">{player.name}</div>
      <div className="pk-seat__cards">
        {player.out ? (
          <span className="pk-seat__out">{L(lang, 'Éliminé', 'Eliminated')}</span>
        ) : player.folded ? (
          <span className="pk-seat__out">{L(lang, 'Couché', 'Folded')}</span>
        ) : (
          player.cards.map((c, i) => <PlayingCard key={`${hand.handNumber}-${i}`} card={c} hidden={!revealed} />)
        )}
      </div>
      <div className="pk-seat__stack">{formatChips(player.stack)} <span>{L(lang, 'jetons', 'chips')}</span></div>
      {player.bet > 0 && <div className="pk-seat__bet">{L(lang, 'Mise', 'Bet')} {formatChips(player.bet)}</div>}
      {value && <div className="pk-seat__handname">{value.name}</div>}
      {player.lastAction && !showdown && <div className="pk-seat__action">{player.lastAction}</div>}
      {won && <div className="pk-seat__win">+{formatChips(hand.outcome?.winnings[player.index] ?? 0)}</div>}
    </div>
  );
}

/**
 * Phase 28 — Table Texas Hold'em 4-max (vous + 3 IA), tutoriel d'une main,
 * historique des mains et gains en RC.
 */
export default function Holdem4Game() {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const [session, setSession] = useState<Holdem4Session | null>(null);
  const [hand, setHand] = useState<PokerHand | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [raiseTo, setRaiseTo] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const botsTimer = useRef<number | null>(null);

  const step = useMemo<TutorialStep>(() => tutorialStepFor(hand), [hand]);

  // Caméra de table : monte au-dessus de la table de poker n°1 tant que la table est ouverte.
  useEffect(() => {
    const game = getCurrentGame();
    if (!game) return;
    game.focusTableById('pk-1');
    return () => game.releaseTableFocus();
  }, []);

  useEffect(() => {
    if (!hand || hand.phase !== 'betting' || hand.toAct <= 0) return;
    const id = window.setTimeout(() => {
      setHand((cur) => (cur && cur.phase === 'betting' && cur.toAct > 0 ? applyBotAction(cur, cur.toAct, Math.random) : cur));
    }, 620);
    botsTimer.current = id;
    return () => window.clearTimeout(id);
  }, [hand]);

  useEffect(() => {
    if (!hand || hand.phase !== 'complete') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronise la session locale avec la main terminée
    setSession((s) => (s ? { ...s, stacks: hand.players.map((p) => p.stack), out: hand.players.map((p) => p.out), button: hand.button, handNumber: hand.handNumber } : s));
    setHistory((h) => (h.some((line) => line.startsWith(`#${hand.handNumber} ·`)) ? h : [handHistoryRecap(hand), ...h].slice(0, 12)));
  }, [hand]);

  useEffect(() => () => { if (botsTimer.current !== null) window.clearTimeout(botsTimer.current); }, []);

  const sit = () => {
    audio.unlock();
    if (!bankStake(HOLDEM4_BUY_IN_RC)) {
      setNotice(L(lang, 'Solde insuffisant pour l’achat de 500 RC.', 'Not enough balance for the 500 RC buy-in.'));
      audio.error();
      return;
    }
    setNotice(null);
    setHistory([]);
    const next = startHoldem4Hand(defaultHoldem4Session(), Math.random);
    if (next) {
      setSession(next.session);
      setHand(next.hand);
      audio.cardDeal();
    }
  };

  const nextHand = () => {
    audio.unlock();
    if (!session) return;
    const next = startHoldem4Hand(session, Math.random);
    if (!next) {
      setNotice(L(lang, 'Plus assez de deux joueurs avec des jetons : encaissez votre tapis.', 'Fewer than two players with chips: cash out your stack.'));
      return;
    }
    setRaiseTo(0);
    setSession(next.session);
    setHand(next.hand);
    audio.cardDeal();
  };

  const cashOut = () => {
    if (!session) return;
    const rc = chipsToRc(hand?.players[0]?.stack ?? session.stacks[0] ?? 0);
    if (rc > 0) bankCredit(rc, 'Hold’em 4-max · encaissement');
    setSession(null);
    setHand(null);
    setHistory([]);
    setNotice(L(lang, `Session encaissée : +${formatChips(rc)} RC reversés sur votre solde.`, `Session cashed out: +${formatChips(rc)} RC paid to your balance.`));
    audio.chip();
  };

  const legal = hand && hand.phase === 'betting' && hand.toAct === 0 ? legalActions(hand, 0) : null;
  const human = hand?.players[0];
  const pot = hand ? hand.players.reduce((sum, p) => sum + p.totalBet, 0) : 0;
  const currentRaise = legal ? (raiseTo === 0 ? legal.minRaiseTo : Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, raiseTo))) : 0;
  const myBest = human && !human.folded && hand && hand.community.length >= 3
    ? (() => { try { return evaluateBest([...human.cards, ...hand.community]).name; } catch { return null; } })()
    : null;

  const act = (action: Parameters<typeof applyHumanAction>[1]) => {
    audio.unlock();
    if (!hand) return;
    const next = applyHumanAction(hand, action);
    if (next === hand) return;
    setRaiseTo(0);
    setHand(next);
    if (action.type === 'fold' || action.type === 'check') audio.click();
    else audio.chip();
  };

  return (
    <div className="p19-holdem p28-holdem">
      <div className="p19-game__head">
        <div>
          <p className="modal__eyebrow">{L(lang, 'Texas Hold’em · 4-max · Phase 28', 'Texas Hold’em · 4-max · Phase 28')}</p>
          <h3>{L(lang, 'Hold’em 4-max : vous contre 3 adversaires IA', '4-max Hold’em: you against 3 AI opponents')}</h3>
        </div>
        <div className="p19-actions p19-actions--tight">
          <HelpButton id="holdem" ctx={{ holdemPhase: hand?.phase ?? 'idle' }} />
          {session && (
            <button type="button" className="table-btn table-btn--small" onClick={cashOut}>
              {L(lang, `Quitter et encaisser ${formatChips(chipsToRc(hand?.players[0]?.stack ?? session.stacks[0] ?? 0))} RC`, `Leave and cash out ${formatChips(chipsToRc(hand?.players[0]?.stack ?? session.stacks[0] ?? 0))} RC`)}
            </button>
          )}
        </div>
      </div>

      <div className="p28-tutorial" role="note" data-tutorial-step={step.id}>
        <span className="p28-tutorial__badge">{L(lang, 'Tutoriel d’une main', 'One-hand tutorial')}</span>
        <strong>{L(lang, step.titleFr, step.titleEn)}</strong>
        <p>{L(lang, step.bodyFr, step.bodyEn)}</p>
      </div>

      {notice && <p className="p19-notice" role="status">{notice}</p>}
      {!session && (
        <div className="p19-actions">
          <button type="button" className="btn btn--gold p28-holdem__start" onClick={sit}>
            {L(lang, `S’asseoir · ${formatChips(HOLDEM4_BUY_IN_RC)} RC (1 000 jetons)`, `Sit down · ${formatChips(HOLDEM4_BUY_IN_RC)} RC (1,000 chips)`)}
          </button>
          <span className="p19-sub">{L(lang, `Solde : ${formatChips(balance)} RC · gains reversés à l’encaissement (2 jetons = 1 RC).`, `Balance: ${formatChips(balance)} RC · winnings paid at cash-out (2 chips = 1 RC).`)}</span>
        </div>
      )}

      {hand && (
        <>
          <div className="p28-holdem__seats p19-holdem__seats pk__seats">
            {hand.players.slice(1).map((p) => (
              <Seat key={p.id} player={p} hand={hand} lang={lang} isTurn={hand.toAct === p.index} isButton={hand.button === p.index} />
            ))}
            {human && (
              <div className="p28-holdem__me">
                <Seat player={human} hand={hand} lang={lang} isTurn={hand.toAct === 0} isButton={hand.button === 0} />
                {myBest && <span className="p28-holdem__best">{L(lang, 'Votre main', 'Your hand')} : {myBest}</span>}
              </div>
            )}
          </div>

          <div className="p28-holdem__board p19-holdem__board">
            <strong>{L(lang, 'Pot', 'Pot')} : {formatChips(pot)}</strong>
            <div className="p28-holdem__cards">
              {hand.community.map((c, i) => <span key={`${hand.handNumber}-b-${i}`} className="p19-card-slot"><PlayingCard card={c} /></span>)}
              {hand.community.length === 0 && <span className="p19-sub">{L(lang, 'Le flop arrive après le premier tour de mise.', 'The flop comes after the first betting round.')}</span>}
            </div>
            <span className="p19-sub">
              {L(lang, `Main #${hand.handNumber} · ${hand.street === 'preflop' ? 'préflop' : hand.street === 'flop' ? 'flop' : hand.street === 'turn' ? 'tour' : hand.street === 'river' ? 'rivière' : 'terminée'}`, `Hand #${hand.handNumber} · ${hand.street}`)}
            </span>
          </div>

          {hand.phase === 'complete' && hand.outcome && (
            <div className="p28-holdem__banner" role="status">
              <strong>
                {(hand.outcome.winnings[0] ?? 0) > 0
                  ? L(lang, `Gain de la main : +${formatChips(hand.outcome.winnings[0] ?? 0)} jetons`, `Hand winnings: +${formatChips(hand.outcome.winnings[0] ?? 0)} chips`)
                  : L(lang, 'Main terminée sans gain', 'Hand over with no winnings')}
              </strong>
              <div className="p19-actions">
                <button type="button" className="btn btn--gold" onClick={nextHand}>{L(lang, 'Main suivante', 'Next hand')}</button>
                <button type="button" className="table-btn table-btn--small" onClick={cashOut}>{L(lang, 'Encaisser en RC', 'Cash out in RC')}</button>
              </div>
            </div>
          )}

          {legal && hand.toAct === 0 && (
            <div className="p28-holdem__actions p19-holdem__actions">
              <button type="button" className="table-btn" onClick={() => act({ type: 'fold' })}>{L(lang, 'Se coucher', 'Fold')}</button>
              <button type="button" className={`table-btn${legal.canCheck ? ' table-btn--primary' : ''}`} disabled={!legal.canCheck} onClick={() => act({ type: 'check' })}>{L(lang, 'Parole', 'Check')}</button>
              <button type="button" className={`table-btn${!legal.canCheck ? ' table-btn--primary' : ''}`} disabled={!legal.canCall} onClick={() => act({ type: 'call' })}>
                {L(lang, `Suivre ${formatChips(legal.callAmount)}`, `Call ${formatChips(legal.callAmount)}`)}
              </button>
              <button type="button" className="table-btn" disabled={!legal.canAllIn} onClick={() => act({ type: 'allin' })}>{L(lang, 'Tapis', 'All-in')}</button>
              {legal.canRaise && (
                <span className="p19-raise">
                  <input
                    type="range"
                    min={legal.minRaiseTo}
                    max={legal.maxRaiseTo}
                    step={Math.max(1, Math.round((legal.maxRaiseTo - legal.minRaiseTo) / 40))}
                    value={currentRaise}
                    onChange={(e) => setRaiseTo(Number(e.target.value))}
                    aria-label={L(lang, 'Montant de la relance', 'Raise amount')}
                  />
                  <button type="button" className="table-btn" onClick={() => act({ type: 'raise', to: currentRaise })}>
                    {L(lang, `Relancer à ${formatChips(currentRaise)}`, `Raise to ${formatChips(currentRaise)}`)}
                  </button>
                </span>
              )}
            </div>
          )}

          {hand.phase === 'betting' && hand.toAct > 0 && (
            <p className="p19-sub p19-thinking">{L(lang, 'Un adversaire réfléchit…', 'An opponent is thinking…')}</p>
          )}

          <details className="p19-details" open>
            <summary>{L(lang, 'Historique des mains', 'Hand history')} ({history.length})</summary>
            <ul>
              {hand.log.slice(-5).map((line, i) => <li key={`log-${i}`}>{line}</li>)}
              {history.map((line, i) => <li key={`h-${i}`}><strong>{line}</strong></li>)}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}
