import { useEffect, useMemo, useState } from 'react';
import { audio } from '../../audio';
import { useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { canGoAllIn, evaluateBest, legalActions, totalPot, type PokerAction, type PokerHand } from '../../games/poker';
import {
  LIVE_BOTS,
  LIVE_ENTRANTS,
  LIVE_ENTRY_FEE,
  LIVE_LEVEL_HANDS,
  LIVE_START_STACK,
  formatLiveCountdown,
  liveBlinds,
  livePrizes,
  liveRankLabel,
  liveSlotLabel,
  liveStandings,
  nextLiveSlot,
  type LiveTournament,
} from '../../games/phase41/tournamentLive';
import { useLiveTournamentStore } from '../../games/phase41/tournamentLiveStore';
import { eventPrizeMultiplier, formatEventCountdown, primaryActive } from '../../games/phase41/events41';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { PlayingCard } from '../table/BlackjackGame';
import { useNow } from './useNow';

function seatStatus(hand: PokerHand, index: number): string {
  const p = hand.players[index];
  if (!p) return '';
  if (p.out) return 'Éliminé';
  if (p.folded) return 'Couché';
  if (p.allIn) return 'Tapis';
  if (hand.phase === 'betting' && hand.toAct === index) return 'À l’action';
  if (p.lastAction) return p.lastAction;
  return `Tapis ${formatChips(p.stack)}`;
}

function tableLabel(t: LiveTournament): string {
  if (t.finalTable) return 'Table finale';
  const idx = t.tables.findIndex((tb) => tb.includes('human'));
  return idx === 0 ? 'Table 1' : 'Table 2';
}

function historyDate(at: number, lang: 'fr' | 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(at));
  } catch {
    return '';
  }
}

export default function LiveTournamentView() {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const now = useNow(1000);
  const phase = useLiveTournamentStore((s) => s.phase);
  const registeredSlot = useLiveTournamentStore((s) => s.registeredSlot);
  const notice = useLiveTournamentStore((s) => s.notice);
  const history = useLiveTournamentStore((s) => s.history);
  const tournament = useLiveTournamentStore((s) => s.tournament);
  const hand = useLiveTournamentStore((s) => s.hand);
  const prizeMultiplier = useLiveTournamentStore((s) => s.prizeMultiplier);
  const paid = useLiveTournamentStore((s) => s.paid);
  const lastResult = useLiveTournamentStore((s) => s.lastResult);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    audio.unlock();
  }, []);

  useEffect(() => {
    useLiveTournamentStore.getState().tick(now);
  }, [now]);

  const nextSlot = nextLiveSlot(now);
  // Le multiplicateur affiché est celui du créneau visé (figé à l'inscription).
  const slotEvent = primaryActive(nextSlot);
  const slotMultiplier = eventPrizeMultiplier(nextSlot);
  const upcomingPrizes = useMemo(() => livePrizes(slotMultiplier), [slotMultiplier]);
  const blinds = liveBlinds(tournament?.handNumber ?? 1);
  const standings = useMemo(() => (tournament ? liveStandings(tournament) : []), [tournament]);
  const humanRow = standings.find((r) => r.isHuman);
  const aliveCount = standings.filter((r) => !r.out).length;

  const register = () => {
    setActionError(null);
    const res = useLiveTournamentStore.getState().register(Date.now());
    if (!res.ok && res.error === 'insufficient') setActionError('insufficient');
  };

  // ------------------------------------------------------------------ INSCRIPTION
  if (phase === 'idle') {
    const canAfford = balance >= LIVE_ENTRY_FEE;
    return (
      <div className="p41-view p41-live">
        <section className="p41-hero">
          <div>
            <p className="p41-eyebrow">{L(lang, 'Hold’em · 12 joueurs · 2 tables · hors-ligne', 'Hold’em · 12 players · 2 tables · offline')}</p>
            <h3 className="p41-title">{L(lang, '🏆 Tournoi Royal en direct', '🏆 Royal Live Tournament')}</h3>
            <p className="p41-text">
              {L(lang,
                'Un vrai tournoi joué dans le casino : achetez votre place, affrontez 11 bots IA répartis sur deux tables, survivez aux paliers de blindes et montez à la table finale. Le top 3 est payé en Royal Chips.',
                'A real tournament played in the casino: buy your seat, face 11 AI bots across two tables, survive the blind levels and reach the final table. The top 3 is paid in Royal Chips.')}
            </p>
          </div>
          <div className="p41-countdown" data-testid="p41-next-slot">
            <span className="p41-countdown__label">{L(lang, 'Prochain départ', 'Next start')}</span>
            <strong className="p41-countdown__time">{liveSlotLabel(nextSlot)}</strong>
            <span className="p41-countdown__timer" data-testid="p41-countdown">{formatLiveCountdown(nextSlot - now)}</span>
            <span className="p41-countdown__sub">{L(lang, 'Départs toutes les 15 min', 'Starts every 15 min')}</span>
          </div>
        </section>

        <div className="p41-grid p41-grid--stats">
          <div className="p41-stat"><span>{L(lang, 'Buy-in', 'Buy-in')}</span><strong>{formatChips(LIVE_ENTRY_FEE)} RC</strong></div>
          <div className="p41-stat"><span>{L(lang, 'Tapis de départ', 'Starting stack')}</span><strong>{formatChips(LIVE_START_STACK)} jetons</strong></div>
          <div className="p41-stat"><span>{L(lang, 'Places', 'Seats')}</span><strong>{LIVE_ENTRANTS} ({L(lang, 'vous + 11 bots', 'you + 11 bots')})</strong></div>
          <div className="p41-stat"><span>{L(lang, 'Blindes', 'Blinds')}</span><strong>20/40 · ×2 {L(lang, `toutes les ${LIVE_LEVEL_HANDS} mains`, `every ${LIVE_LEVEL_HANDS} hands`)}</strong></div>
        </div>

        <section className="p41-prizes" aria-label={L(lang, 'Dotation', 'Prize pool')}>
          <div className="p41-prizes__head">
            <h4>{L(lang, 'Dotation — top 3', 'Prize pool — top 3')}</h4>
            {slotMultiplier > 1 && slotEvent && (
              <span className="p41-badge p41-badge--event" data-testid="p41-event-multiplier">
                {slotEvent.def.icon} {L(lang, `${slotEvent.def.name.fr} · prix ×${slotMultiplier}`, `${slotEvent.def.name.en} · prizes ×${slotMultiplier}`)}
              </span>
            )}
          </div>
          <div className="p41-podium">
            {upcomingPrizes.map((p) => (
              <div key={p.rank} className={`p41-podium__row p41-podium__row--${p.rank}`}>
                <span className="p41-podium__rank">{p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : '🥉'} {liveRankLabel(p.rank)}</span>
                <strong>{formatChips(p.rc)} RC</strong>
              </div>
            ))}
          </div>
        </section>

        <div className="p41-cta-row">
          <button type="button" className="btn btn--gold p41-cta" data-testid="p41-register" onClick={register} disabled={!canAfford}>
            {L(lang, `S’inscrire au tournoi de ${liveSlotLabel(nextSlot)} · ${formatChips(LIVE_ENTRY_FEE)} RC`, `Enter the ${liveSlotLabel(nextSlot)} tournament · ${formatChips(LIVE_ENTRY_FEE)} RC`)}
          </button>
          <span className="p41-balance">{L(lang, 'Solde', 'Balance')} : <strong>{formatChips(balance)} RC</strong></span>
        </div>
        {(!canAfford || notice === 'insufficient' || actionError === 'insufficient') && (
          <p className="p41-notice p41-notice--warn" role="alert" data-testid="p41-insufficient">
            {L(lang, `Solde insuffisant : il faut ${formatChips(LIVE_ENTRY_FEE)} RC pour le buy-in.`, `Not enough balance: the buy-in is ${formatChips(LIVE_ENTRY_FEE)} RC.`)}
          </p>
        )}
        {notice === 'forfait' && (
          <p className="p41-notice" role="status">{L(lang, 'Tournoi précédent abandonné. Vous pouvez vous réinscrire.', 'Previous tournament forfeited. You can enter again.')}</p>
        )}
        {notice === 'expired-refunded' && (
          <p className="p41-notice" role="status" data-testid="p41-expired-refunded">
            {L(lang, `Tournoi manqué : le buy-in de ${formatChips(LIVE_ENTRY_FEE)} RC vous a été remboursé. Vous pouvez vous réinscrire.`, `Tournament missed: your ${formatChips(LIVE_ENTRY_FEE)} RC buy-in was refunded. You can enter again.`)}
          </p>
        )}

        <section className="p41-rules">
          <h4>{L(lang, 'Déroulement', 'How it works')}</h4>
          <ol>
            <li>{L(lang, 'Inscription débitée du buy-in ; vous êtes attendu à l’heure réelle de départ (ou lancement immédiat avec les bots).', 'Buy-in charged on entry; you are expected at the real start time (or start immediately with the bots).')}</li>
            <li>{L(lang, 'Deux tables de 6 : vous + 5 bots, et 6 bots. Les mains des autres tables se jouent en parallèle.', 'Two 6-seat tables: you + 5 bots, and 6 bots. Other-table hands play out in parallel.')}</li>
            <li>{L(lang, 'Blindes 20/40, doublées toutes les 3 mains. Un joueur à 0 jeton est éliminé et obtient son rang définitif.', 'Blinds 20/40, doubling every 3 hands. A player at 0 chips is eliminated and gets their final rank.')}</li>
            <li>{L(lang, 'Dès qu’il reste 6 joueurs, passage à la table finale (rééquilibrage si besoin).', 'As soon as 6 players remain, move to the final table (rebalanced if needed).')}</li>
            <li>{L(lang, 'Le vainqueur et le top 3 sont payés automatiquement sur votre solde en RC.', 'The winner and top 3 are paid automatically to your RC balance.')}</li>
          </ol>
        </section>

        {history.length > 0 && (
          <section className="p41-history">
            <h4>{L(lang, 'Mes tournois en direct', 'My live tournaments')}</h4>
            <ul>
              {history.slice(0, 5).map((h, i) => (
                <li key={`${h.at}-${i}`}>
                  <span>{historyDate(h.at, lang)}</span>
                  <span>{L(lang, `Rang ${liveRankLabel(h.rank)} / ${h.entrants}`, `Rank ${liveRankLabel(h.rank)} / ${h.entrants}`)}</span>
                  <strong>{h.rc > 0 ? `+${formatChips(h.rc)} RC` : '—'}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  // ------------------------------------------------------------------ SALLE D'ATTENTE
  if (phase === 'registered' && registeredSlot !== null) {
    const msLeft = Math.max(0, registeredSlot - now);
    const multiplier = prizeMultiplier;
    const prizes = livePrizes(multiplier);
    const bots = LIVE_BOTS.slice(0, 11);
    return (
      <div className="p41-view p41-live">
        <section className="p41-hero p41-hero--registered">
          <div>
            <p className="p41-eyebrow">{L(lang, 'Inscription confirmée · buy-in débité', 'Entry confirmed · buy-in charged')}</p>
            <h3 className="p41-title">{L(lang, `Tournoi de ${liveSlotLabel(registeredSlot)} — vous êtes inscrit`, `The ${liveSlotLabel(registeredSlot)} tournament — you are in`)}</h3>
            <p className="p41-text">
              {L(lang,
                'Le départ est automatique au compte à rebours : les 11 bots IA s’assoient et les cartes sont distribuées. Vous pouvez aussi lancer immédiatement, les tables sont prêtes.',
                'The start is automatic when the countdown ends: the 11 AI bots sit down and cards are dealt. You can also start immediately, the tables are ready.')}
            </p>
          </div>
          <div className="p41-countdown">
            <span className="p41-countdown__label">{L(lang, 'Départ dans', 'Starts in')}</span>
            <span className="p41-countdown__timer" data-testid="p41-wait-countdown">{formatLiveCountdown(msLeft)}</span>
            <span className="p41-countdown__sub">{L(lang, `Départ réel à ${liveSlotLabel(registeredSlot)}`, `Real start at ${liveSlotLabel(registeredSlot)}`)}</span>
          </div>
        </section>

        <div className="p41-grid p41-grid--two">
          <section className="p41-card-mini">
            <h4>{L(lang, 'Table 1 — votre table', 'Table 1 — your table')}</h4>
            <ul className="p41-seatlist">
              <li className="is-me">👤 {L(lang, 'Vous', 'You')} · {formatChips(LIVE_START_STACK)}</li>
              {bots.slice(0, 5).map((b) => <li key={b.id}>🤖 {b.name} · {formatChips(LIVE_START_STACK)}</li>)}
            </ul>
          </section>
          <section className="p41-card-mini">
            <h4>{L(lang, 'Table 2 — les autres bots', 'Table 2 — the other bots')}</h4>
            <ul className="p41-seatlist">
              {bots.slice(5).map((b) => <li key={b.id}>🤖 {b.name} · {formatChips(LIVE_START_STACK)}</li>)}
            </ul>
            <p className="p41-hint">
              {L(lang, `Dotation : ${prizes.map((p) => `${liveRankLabel(p.rank)} ${formatChips(p.rc)} RC`).join(' · ')}`, `Prizes: ${prizes.map((p) => `${liveRankLabel(p.rank)} ${formatChips(p.rc)} RC`).join(' · ')}`)}
              {multiplier > 1 ? L(lang, ` · multiplicateur d’événement ×${multiplier} verrouillé à l’inscription`, ` · ×${multiplier} event multiplier locked at entry`) : ''}
            </p>
          </section>
        </div>

        <div className="p41-cta-row">
          <button type="button" className="btn btn--gold p41-cta" data-testid="p41-start-now" onClick={() => useLiveTournamentStore.getState().startNow(Date.now())}>
            {L(lang, 'Démarrer maintenant (bots prêts)', 'Start now (bots ready)')}
          </button>
          <button type="button" className="btn btn--ghost" data-testid="p41-cancel-registration" onClick={() => useLiveTournamentStore.getState().cancelRegistration()}>
            {L(lang, `Se désinscrire (remboursé ${formatChips(LIVE_ENTRY_FEE)} RC)`, `Withdraw (refunded ${formatChips(LIVE_ENTRY_FEE)} RC)`)}
          </button>
        </div>
      </div>
    );
  }

  if (!tournament) {
    return (
      <div className="p41-view">
        <p className="p41-text">{L(lang, 'Aucun tournoi en cours.', 'No tournament in progress.')}</p>
        <button type="button" className="btn btn--gold" onClick={() => useLiveTournamentStore.getState().dismissFinished()}>
          {L(lang, 'Retour à l’inscription', 'Back to entry')}
        </button>
      </div>
    );
  }

  // ------------------------------------------------------------------ TOURNOI EN COURS / TERMINÉ
  const finished = phase === 'finished' && lastResult !== null;
  const legal = hand && hand.phase === 'betting' && hand.toAct === 0 ? legalActions(hand, 0) : null;
  const pot = hand ? totalPot(hand) : 0;
  const human = hand?.players[0];
  const bestName = human && !human.folded && hand && hand.community.length >= 3 && human.cards.length === 2
    ? (() => {
        try {
          return evaluateBest([...human.cards, ...hand.community]).name;
        } catch {
          return null;
        }
      })()
    : null;
  const act = (action: PokerAction) => {
    audio.unlock();
    useLiveTournamentStore.getState().act(action);
  };
  const quickRaise = (fraction: number) => {
    if (!legal || !hand) return 0;
    const target = hand.currentBet + Math.max(hand.minRaise, (pot + legal.callAmount) * fraction);
    const rounded = Math.round(target / 10) * 10;
    return Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, rounded));
  };
  const winnings = hand?.phase === 'complete' ? hand.outcome?.winnings[0] ?? 0 : 0;

  return (
    <div className="p41-view p41-live" data-testid="p41-tournament">
      <section className="p41-livebar">
        <div>
          <p className="p41-eyebrow">
            {L(lang, `Main #${tournament.handNumber} · Palier ${blinds.level}`, `Hand #${tournament.handNumber} · Level ${blinds.level}`)}
            {' · '}{L(lang, 'blindes', 'blinds')} <strong>{blinds.smallBlind}/{blinds.bigBlind}</strong>
            {' · '}{L(lang, `palier suivant dans ${blinds.nextLevelIn} main${blinds.nextLevelIn > 1 ? 's' : ''}`, `next level in ${blinds.nextLevelIn} hand${blinds.nextLevelIn > 1 ? 's' : ''}`)}
          </p>
          <h3 className="p41-title p41-title--live">
            {L(lang, `${tableLabel(tournament)} · ${aliveCount} joueur${aliveCount > 1 ? 's' : ''} en course`, `${tableLabel(tournament)} · ${aliveCount} player${aliveCount > 1 ? 's' : ''} left`)}
            {prizeMultiplier > 1 && <span className="p41-badge p41-badge--event"> ×{prizeMultiplier}</span>}
          </h3>
        </div>
        <div className="p41-livebar__me">
          <div><span>{L(lang, 'Votre tapis', 'Your stack')}</span><strong data-testid="p41-stack">{formatChips(humanRow?.stack ?? 0)}</strong></div>
          <div><span>{L(lang, 'Votre rang', 'Your rank')}</span><strong>{humanRow ? liveRankLabel(humanRow.rank) : '—'} / {LIVE_ENTRANTS}</strong></div>
        </div>
      </section>

      {tournament.notice === 'final-table' && (
        <p className="p41-banner p41-banner--gold" role="status" data-testid="p41-final-table">
          🎉 {L(lang, 'Passage à la table finale ! Les survivants des deux tables sont réunis.', 'Final table time! Survivors from both tables are brought together.')}
        </p>
      )}
      {tournament.notice === 'table-change' && (
        <p className="p41-banner" role="status" data-testid="p41-table-change">
          🔄 {L(lang, 'Changement de table : les joueurs sont rééquilibrés.', 'Table change: players rebalanced.')}
        </p>
      )}

      {finished && lastResult && (
        <section className="p41-recap" data-testid="p41-recap">
          <div className="p41-recap__head">
            <span aria-hidden="true">{lastResult.won ? '👑' : lastResult.top3 ? '🏅' : '🏁'}</span>
            <div>
              <h4>
                {lastResult.won
                  ? L(lang, 'Vainqueur du Tournoi Royal en direct !', 'Royal Live Tournament champion!')
                  : lastResult.top3
                    ? L(lang, `Podium ! Vous terminez ${liveRankLabel(lastResult.rank)}`, `Podium! You finish ${liveRankLabel(lastResult.rank)}`)
                    : L(lang, `Tournoi terminé — ${liveRankLabel(lastResult.rank)} sur ${LIVE_ENTRANTS}`, `Tournament over — ${liveRankLabel(lastResult.rank)} of ${LIVE_ENTRANTS}`)}
              </h4>
              <p className="p41-text">
                {L(lang, `${tournament.handsPlayed} main${tournament.handsPlayed > 1 ? 's' : ''} jouée${tournament.handsPlayed > 1 ? 's' : ''} · vainqueur : ${tournament.entrants.find((e) => e.id === tournament.winnerId)?.name ?? '—'}`, `${tournament.handsPlayed} hand${tournament.handsPlayed > 1 ? 's' : ''} played · winner: ${tournament.entrants.find((e) => e.id === tournament.winnerId)?.name ?? '—'}`)}
              </p>
            </div>
          </div>
          <p className={`p41-recap__gain${lastResult.rc > 0 ? ' is-win' : ''}`} data-testid="p41-payout">
            {lastResult.rc > 0
              ? L(lang, `Gain encaissé : +${formatChips(lastResult.rc)} RC crédités sur votre solde.`, `Prize paid: +${formatChips(lastResult.rc)} RC credited to your balance.`)
              : L(lang, 'Pas de gain cette fois : le top 3 est payé (50 / 30 / 20 % du prize pool).', 'No prize this time: the top 3 is paid (50 / 30 / 20% of the prize pool).')}
          </p>
          <div className="p41-cta-row">
            <button type="button" className="btn btn--gold" data-testid="p41-replay" onClick={() => useLiveTournamentStore.getState().dismissFinished()}>
              {L(lang, 'S’inscrire au prochain tournoi', 'Enter the next tournament')}
            </button>
          </div>
        </section>
      )}

      {!finished && hand && (
        <section className="p41-table" aria-label={L(lang, 'Table du tournoi', 'Tournament table')}>
          <div className="p41-board">
            <div className="p41-board__hand">
              <span className="p41-board__label">{L(lang, 'Votre main', 'Your hand')}</span>
              <div className="p41-cards" data-testid="p41-hole-cards">
                {human?.cards.map((c, i) => <PlayingCard key={`${hand.handNumber}-h-${i}`} card={c} delay={i * 60} />)}
                {(!human || human.out) && <span className="p41-hint">—</span>}
              </div>
              {bestName && <span className="p41-hint">{bestName}</span>}
            </div>
            <div className="p41-board__community">
              <span className="p41-board__label">{L(lang, 'Tapis communautaire', 'Community cards')} · {L(lang, 'pot', 'pot')} <strong data-testid="p41-pot">{formatChips(pot)}</strong></span>
              <div className="p41-cards" data-testid="p41-board-cards">
                {hand.community.length === 0 && <span className="p41-hint">{L(lang, 'Préflop — les cartes tombent au flop.', 'Preflop — the flop comes next.')}</span>}
                {hand.community.map((c, i) => <PlayingCard key={`${hand.handNumber}-c-${i}`} card={c} delay={i * 70} />)}
              </div>
            </div>
          </div>

          {hand.phase === 'betting' && hand.toAct === 0 && legal && (
            <div className="p41-actions" data-testid="p41-actions">
              <button type="button" className="btn btn--ghost p41-action" data-testid="p41-fold" onClick={() => act({ type: 'fold' })}>
                {L(lang, 'Se coucher', 'Fold')}
              </button>
              {legal.canCheck && (
                <button type="button" className="btn btn--ghost p41-action" data-testid="p41-check" onClick={() => act({ type: 'check' })}>
                  {L(lang, 'Parole', 'Check')}
                </button>
              )}
              {legal.canCall && (
                <button type="button" className="btn btn--gold p41-action" data-testid="p41-call" onClick={() => act({ type: 'call' })}>
                  {L(lang, `Suivre ${formatChips(legal.callAmount)}`, `Call ${formatChips(legal.callAmount)}`)}
                </button>
              )}
              {legal.canRaise && (
                <>
                  <button type="button" className="btn btn--gold p41-action" data-testid="p41-raise-min" onClick={() => act({ type: 'raise', to: legal.minRaiseTo })}>
                    {L(lang, `Relancer ${formatChips(legal.minRaiseTo)}`, `Raise ${formatChips(legal.minRaiseTo)}`)}
                  </button>
                  {quickRaise(0.5) > legal.minRaiseTo && (
                    <button type="button" className="btn btn--gold p41-action" data-testid="p41-raise-half" onClick={() => act({ type: 'raise', to: quickRaise(0.5) })}>
                      {L(lang, `½ pot · ${formatChips(quickRaise(0.5))}`, `½ pot · ${formatChips(quickRaise(0.5))}`)}
                    </button>
                  )}
                  {quickRaise(1) > legal.minRaiseTo && (
                    <button type="button" className="btn btn--gold p41-action" data-testid="p41-raise-pot" onClick={() => act({ type: 'raise', to: quickRaise(1) })}>
                      {L(lang, `Pot · ${formatChips(quickRaise(1))}`, `Pot · ${formatChips(quickRaise(1))}`)}
                    </button>
                  )}
                </>
              )}
              {canGoAllIn(legal) && (
                <button type="button" className="btn btn--danger p41-action" data-testid="p41-allin" onClick={() => act({ type: 'allin' })}>
                  {L(lang, `Tapis · ${formatChips(legal.maxRaiseTo)}`, `All-in · ${formatChips(legal.maxRaiseTo)}`)}
                </button>
              )}
            </div>
          )}

          {hand.phase === 'betting' && hand.toAct !== 0 && (
            <p className="p41-hint p41-turn-wait" role="status">{L(lang, 'Les bots réfléchissent…', 'The bots are thinking…')}</p>
          )}

          {hand.phase === 'complete' && (
            <div className="p41-hand-result" data-testid="p41-hand-result">
              <strong>
                {winnings > 0
                  ? L(lang, `Main terminée : vous remportez ${formatChips(winnings)} jetons`, `Hand over: you win ${formatChips(winnings)} chips`)
                  : human?.folded
                    ? L(lang, 'Main terminée : vous vous êtes couché.', 'Hand over: you folded.')
                    : L(lang, 'Main terminée.', 'Hand over.')}
              </strong>
              <span className="p41-hint">{hand.log[hand.log.length - 1] ?? ''}</span>
              {tournament.status === 'running' && (
                <button type="button" className="btn btn--gold p41-action" data-testid="p41-next-hand" onClick={() => useLiveTournamentStore.getState().nextHand()}>
                  {L(lang, 'Main suivante', 'Next hand')}
                </button>
              )}
            </div>
          )}
          <div className="p41-seats" data-testid="p41-seats">
            {hand.players.map((p, i) => (
              <div key={p.id} className={`p41-seat${i === 0 ? ' is-me' : ''}${p.folded ? ' is-folded' : ''}${hand.toAct === i && hand.phase === 'betting' ? ' is-turn' : ''}`}>
                <div className="p41-seat__name">
                  <strong>{i === 0 ? '👤 Vous' : p.name}</strong>
                  <span>{seatStatus(hand, i)}</span>
                </div>
                <div className="p41-seat__cards">
                  {i === 0
                    ? p.cards.map((c, k) => <span key={`${hand.handNumber}-sm-${k}`} className="p41-seat__card">{c.rank}{c.suit}</span>)
                    : p.cards.map((_, k) => <span key={`${hand.handNumber}-smb-${k}`} className="p41-seat__card p41-seat__card--back">🂠</span>)}
                </div>
                <div className="p41-seat__stack">
                  <span>{formatChips(p.stack)}</span>
                  {p.bet > 0 && <em>{L(lang, 'mise', 'bet')} {formatChips(p.bet)}</em>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {!finished && (
        <div className="p41-live-foot">
          <span className="p41-hint">{L(lang, 'Tapis', 'Stack')} : <strong>{formatChips(humanRow?.stack ?? 0)}</strong> · {L(lang, 'Mains jouées', 'Hands played')} : <strong>{tournament.handsPlayed}</strong></span>
          <button
            type="button"
            className="btn btn--ghost p41-forfeit"
            data-testid="p41-forfeit"
            onClick={() => useLiveTournamentStore.getState().forfeit()}
          >
            {L(lang, 'Quitter le tournoi (abandon)', 'Leave tournament (forfeit)')}
          </button>
        </div>
      )}

      <section className="p41-standings" aria-label={L(lang, 'Classement en direct', 'Live standings')}>
        <h4>{L(lang, 'Classement en direct', 'Live standings')} <small>· {aliveCount} / {LIVE_ENTRANTS}</small></h4>
        <ol data-testid="p41-standings">
          {standings.map((row) => (
            <li key={row.id} className={`${row.isHuman ? 'is-me' : ''}${row.out ? ' is-out' : ''}`.trim()} data-testid={row.isHuman ? 'p41-standing-me' : undefined}>
              <span className="p41-standing__rank">{row.rank}</span>
              <span className="p41-standing__name">{row.isHuman ? '👤 Vous' : row.name}</span>
              <span className="p41-standing__stack">{row.out ? L(lang, 'Éliminé', 'Out') : `${formatChips(row.stack)}`}</span>
              <span className="p41-standing__table">{row.out ? '—' : row.table === null ? '—' : tournament.finalTable ? L(lang, 'Finale', 'Final') : `T${(row.table ?? 0) + 1}`}</span>
            </li>
          ))}
        </ol>
      </section>
      {paid > 0 && finished && <span className="p41-hint">{L(lang, `Dernier gain crédité : ${formatChips(paid)} RC`, `Last prize credited: ${formatChips(paid)} RC`)}</span>}
      <p className="p41-hint">{L(lang, `Départ suivant : ${liveSlotLabel(nextSlot)} — ${formatEventCountdown(nextSlot - now)}`, `Next start: ${liveSlotLabel(nextSlot)} — ${formatEventCountdown(nextSlot - now)}`)}</p>
    </div>
  );
}
