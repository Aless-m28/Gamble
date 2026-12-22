import { useState } from 'react';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { evaluateBest, legalActions } from '../../games/poker';
import { HOLDEM_BUY_IN, HOLDEM_RULES_EN, HOLDEM_RULES_FR, HOLDEM_STACK, holdemBlinds } from '../../games/phase19/holdem';
import { useHoldemStore } from '../../games/phase19/holdemStore';
import { isGrandSoir } from '../../games/phase29/grandSoir';
import { L, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { PlayingCard } from '../table/BlackjackGame';
import HelpButton from '../help/HelpButton';

const STYLE_FR: Record<string, { fr: string; en: string }> = {
  humain: { fr: 'Vous', en: 'You' },
  prudent: { fr: 'Prudent', en: 'Tight' },
  agressif: { fr: 'Agressif', en: 'Aggressive' },
  bluffeur: { fr: 'Bluffeur', en: 'Bluffer' },
  mathematique: { fr: 'Mathématique', en: 'Mathematical' },
};

function styleLabel(lang: Lang, style: string): string {
  const s = STYLE_FR[style];
  return s ? L(lang, s.fr, s.en) : style;
}

export default function HoldemTable() {
  const lang = usePolish((s) => s.lang);
  const active = useHoldemStore((s) => s.active);
  const finished = useHoldemStore((s) => s.finished);
  const hand = useHoldemStore((s) => s.hand);
  const handNumber = useHoldemStore((s) => s.handNumber);
  const stacks = useHoldemStore((s) => s.stacks);
  const banner = useHoldemStore((s) => s.banner);
  const potOdds = useHoldemStore((s) => s.potOdds);
  const equity = useHoldemStore((s) => s.equity);
  const cashout = useHoldemStore((s) => s.cashout);
  const exhibition = useHoldemStore((s) => s.exhibition);
  const notice = useHoldemStore((s) => s.notice);
  const [raiseTo, setRaiseTo] = useState(0);

  const start = () => {
    audio.unlock();
    setRaiseTo(0);
    useHoldemStore.getState().start();
  };

  if (!active) {
    return (
      <div className="p19-game">
        <div className="p19-game__head">
          <div>
            <p className="modal__eyebrow">{L(lang, 'Texas Hold’em · 6-max', 'Texas Hold’em · 6-max')}</p>
            <h3>{L(lang, 'Hold’em 6-max : 5 adversaires IA', '6-max Hold’em: 5 AI opponents')}</h3>
            {isGrandSoir() && <p className="p19-notice" data-testid="exhibition-next">{L(lang, 'Soir d’exhibition : 5 IA fortes, plafond de relance 1 000 jetons, relances plus larges.', 'Exhibition night: 5 strong AIs, 1,000-chip raise cap, wider raises.')}</p>}
          </div>
          <div className="p19-actions p19-actions--tight">
            <HelpButton id="holdem" ctx={{ holdemPhase: 'idle' }} />
            <span className="p19-badge">{L(lang, `Achat ${formatChips(HOLDEM_BUY_IN)} RC · ${formatChips(HOLDEM_STACK)} jetons`, `Buy-in ${formatChips(HOLDEM_BUY_IN)} RC · ${formatChips(HOLDEM_STACK)} chips`)}</span>
          </div>
        </div>
        <p className="p19-text">{L(lang, HOLDEM_RULES_FR, HOLDEM_RULES_EN)}</p>
        {finished === 'busted' && (
          <p className="p19-notice" role="status">{L(lang, 'Tapis épuisé : la session est terminée.', 'Out of chips: the session is over.')}</p>
        )}
        {finished === 'cashed' && (
          <p className="p19-notice" role="status">{L(lang, `Session terminée · ${formatChips(cashout)} RC reversés sur votre solde.`, `Session ended · ${formatChips(cashout)} RC paid back to your balance.`)}</p>
        )}
        {notice === 'insufficient' && (
          <p className="p19-notice p19-notice--warn" role="alert">{L(lang, 'Solde insuffisant pour l’achat de session.', 'Not enough balance for the session buy-in.')}</p>
        )}
        <div className="p19-actions">
          <button type="button" className="btn btn--gold" onClick={start}>
            {L(lang, `S’asseoir · ${formatChips(HOLDEM_BUY_IN)} RC`, `Sit down · ${formatChips(HOLDEM_BUY_IN)} RC`)}
          </button>
        </div>
      </div>
    );
  }

  if (!hand) return null;
  const blinds = holdemBlinds(handNumber);
  const human = hand.players[0];
  const pot = hand.players.reduce((sum, p) => sum + p.totalBet, 0);
  const legal = hand.phase === 'betting' && hand.toAct === 0 ? legalActions(hand, 0) : null;
  const complete = hand.phase === 'complete';
  const showdown = complete && hand.outcome?.showdown;
  const currentRaise = legal ? (raiseTo === 0 ? legal.minRaiseTo : Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, raiseTo))) : 0;
  const myBest = human && !human.folded && hand.community.length >= 3 ? (() => {
    try {
      return evaluateBest([...human.cards, ...hand.community]).name;
    } catch {
      return null;
    }
  })() : null;

  const act = (action: Parameters<ReturnType<typeof useHoldemStore.getState>['act']>[0]) => {
    audio.unlock();
    setRaiseTo(0);
    useHoldemStore.getState().act(action);
  };

  const quickRaise = (fraction: number) => {
    if (!legal) return;
    const target = hand.currentBet + Math.max(hand.minRaise, (pot + legal.callAmount) * fraction);
    const rounded = Math.round(target / 10) * 10;
    setRaiseTo(Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, rounded)));
  };

  return (
    <div className="p19-game p19-holdem">
      <div className="p19-game__head">
        <div>
          <p className="modal__eyebrow">{L(lang, exhibition ? 'Texas Hold’em · Soir d’exhibition' : 'Texas Hold’em · 6-max', exhibition ? 'Texas Hold’em · Exhibition night' : 'Texas Hold’em · 6-max')}</p>
          <h3>{L(lang, `Main #${handNumber} · niveau ${blinds.level} · blindes ${blinds.smallBlind}/${blinds.bigBlind}`, `Hand #${handNumber} · level ${blinds.level} · blinds ${blinds.smallBlind}/${blinds.bigBlind}`)}</h3>
          {exhibition && <p className="p19-sub" data-testid="exhibition-mode">{L(lang, 'Soir d’exhibition · 5 IA fortes · plafond de relance 1 000 jetons', 'Exhibition night · 5 strong AIs · 1,000-chip raise cap')}</p>}
          <p className="p19-sub">
            {L(lang, `Palier suivant dans ${blinds.nextLevelIn} main(s) · pot ${formatChips(pot)} jetons · votre tapis ${formatChips(human?.stack ?? 0)}`, `Next level in ${blinds.nextLevelIn} hand(s) · pot ${formatChips(pot)} chips · your stack ${formatChips(human?.stack ?? 0)}`)}
          </p>
        </div>
        <div className="p19-actions p19-actions--tight">
          <HelpButton id="holdem" ctx={{ holdemPhase: hand?.phase ?? 'idle' }} />
          <button type="button" className="table-btn table-btn--small" onClick={() => useHoldemStore.getState().leave()}>
            {L(lang, 'Quitter et encaisser', 'Leave and cash out')}
          </button>
        </div>
      </div>

      <div className="p19-holdem__seats">
        {hand.players.slice(1).map((p) => {
          const revealed = !!showdown && !!hand.outcome?.reveal.includes(p.index);
          const won = (hand.outcome?.winnings[p.index] ?? 0) > 0;
          return (
            <div key={p.id} className={`p19-seat${p.folded ? ' is-folded' : ''}${p.out ? ' is-out' : ''}${hand.toAct === p.index ? ' is-turn' : ''}${won ? ' is-winner' : ''}`}>
              <div className="p19-seat__top">
                <strong>{p.name}</strong>
                <span>{styleLabel(lang, p.style)}</span>
              </div>
              <div className="p19-seat__cards">
                {p.out ? (
                  <span className="p19-seat__out">{L(lang, 'Éliminé', 'Eliminated')}</span>
                ) : p.folded ? (
                  <span className="p19-seat__out">{L(lang, 'Couché', 'Folded')}</span>
                ) : (
                  p.cards.map((c, i) => <PlayingCard key={`${handNumber}-${p.index}-${i}`} card={c} hidden={!revealed} delay={i * 140} />)
                )}
              </div>
              <div className="p19-seat__meta">
                <span>{L(lang, 'Tapis', 'Stack')} {formatChips(p.stack)}</span>
                {p.bet > 0 && <span>{L(lang, 'Mise', 'Bet')} {formatChips(p.bet)}</span>}
                {p.lastAction && <em>{p.lastAction}</em>}
              </div>
            </div>
          );
        })}
        <div className={`p19-seat p19-seat--me${hand.toAct === 0 ? ' is-turn' : ''}`}>
          <div className="p19-seat__top">
            <strong>{L(lang, 'Vous', 'You')}</strong>
            <span>{myBest ?? styleLabel(lang, 'humain')}</span>
          </div>
          <div className="p19-seat__cards">
            {human?.cards.map((c, i) => (
              <PlayingCard key={`${handNumber}-me-${i}`} card={c} delay={i * 140} />
            ))}
          </div>
          <div className="p19-seat__meta">
            <span>{L(lang, 'Tapis', 'Stack')} {formatChips(human?.stack ?? 0)}</span>
            {human && human.bet > 0 && <span>{L(lang, 'Mise', 'Bet')} {formatChips(human.bet)}</span>}
            {human?.lastAction && <em>{human.lastAction}</em>}
          </div>
        </div>
      </div>

      <div className="p19-holdem__board">
        <div className="p19-holdem__pot">
          <strong>{L(lang, 'Pot', 'Pot')} : {formatChips(pot)}</strong>
          {hand.street !== 'preflop' && (
            <span className="p19-holdem__cards">
              {hand.community.map((c, i) => (
                <span key={`${handNumber}-board-${i}`} className="p19-card-slot">
                  <PlayingCard card={c} delay={i * 170} />
                </span>
              ))}
            </span>
          )}
          {hand.street === 'preflop' && <span className="p19-sub">{L(lang, 'Les cartes du tableau arrivent une par une…', 'Board cards arrive one by one…')}</span>}
        </div>
        <div className="p19-odds">
          <span>{L(lang, 'Cotes du pot', 'Pot odds')} : <strong>{potOdds}%</strong></span>
          <span>{L(lang, 'Équité estimée', 'Estimated equity')} : <strong>{equity}%</strong></span>
          <small>{L(lang, 'Estimation Monte Carlo contre des cartes adverses inconnues (aucun bot ne voit vos cartes).', 'Monte Carlo estimate against unknown opponent cards (no bot sees your cards).')}</small>
        </div>
      </div>

      {complete && banner && (
        <div className={`p19-banner${banner.won ? ' is-win' : ''}`} role="status">
          <strong>{banner.won ? L(lang, `Main gagnée · ${banner.net >= 0 ? '+' : ''}${formatChips(banner.net)} jetons`, `Hand won · ${banner.net >= 0 ? '+' : ''}${formatChips(banner.net)} chips`) : L(lang, `Main perdue · ${formatChips(banner.net)} jetons`, `Hand lost · ${formatChips(banner.net)} chips`)}</strong>
          <span>{banner.detail}</span>
        </div>
      )}

      {hand.phase === 'betting' && hand.toAct === 0 && legal && (
        <div className="p19-holdem__actions">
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
              <button type="button" className="table-btn table-btn--small" onClick={() => setRaiseTo(legal.minRaiseTo)}>{L(lang, 'Min', 'Min')}</button>
              <button type="button" className="table-btn table-btn--small" onClick={() => quickRaise(0.5)}>{L(lang, '½ pot', '½ pot')}</button>
              <button type="button" className="table-btn table-btn--small" onClick={() => quickRaise(1)}>{L(lang, 'Pot', 'Pot')}</button>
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

      {complete && (
        <div className="p19-actions">
          <button type="button" className="btn btn--gold" onClick={() => useHoldemStore.getState().nextHand()}>
            {L(lang, 'Main suivante', 'Next hand')}
          </button>
          <span className="p19-sub">{L(lang, `Jetons : ${formatChips(stacks[0] ?? 0)} · valeur de sortie ${formatChips(Math.floor(((stacks[0] ?? 0) * HOLDEM_BUY_IN) / HOLDEM_STACK))} RC`, `Chips: ${formatChips(stacks[0] ?? 0)} · cash-out value ${formatChips(Math.floor(((stacks[0] ?? 0) * HOLDEM_BUY_IN) / HOLDEM_STACK))} RC`)}</span>
        </div>
      )}

      <details className="p19-details">
        <summary>{L(lang, 'Journal de la main', 'Hand log')}</summary>
        <ul>
          {hand.log.slice(-10).map((line, i) => <li key={i}>{line}</li>)}
        </ul>
      </details>
    </div>
  );
}
