import { useState } from 'react';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { handValue, type BlackjackRound } from '../../games/blackjack';
import { legalActions, type PokerAction, type PokerHand } from '../../games/poker';
import {
  TOURNAMENT_DEFS,
  formatTournamentStart,
  pokerTournamentBlinds,
  prizeForRank,
  rankStandings,
  type TournamentDef,
} from '../../games/phase19/tournaments';
import { useTournamentStore, type ActiveTournament } from '../../games/phase19/tournamentStore';
import { L, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { PlayingCard } from '../table/BlackjackGame';
import HelpButton from '../help/HelpButton';

function defName(lang: Lang, def: TournamentDef): string {
  return L(lang, def.fr, def.en);
}

function dateLabel(at: number, lang: Lang): string {
  try {
    return new Date(at).toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '—';
  }
}

function Standings({ t, lang }: { t: ActiveTournament; lang: Lang }) {
  const rows = t.result ? t.result.standings : rankStandings(t.entrants);
  return (
    <div className="p19-table-wrap">
      <table className="p19-table">
        <thead>
          <tr>
            <th>{L(lang, 'Rang', 'Rank')}</th>
            <th>{L(lang, 'Joueur', 'Player')}</th>
            <th>{L(lang, 'Score', 'Score')}</th>
            <th>{L(lang, 'Récompense', 'Prize')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.isPlayer ? 'is-me' : ''}>
              <td>#{r.rank}</td>
              <td>{r.isPlayer ? L(lang, 'Vous', 'You') : r.name}{r.eliminated ? ` · ${L(lang, 'éliminé', 'eliminated')}` : ''}</td>
              <td>{formatChips(r.score)}</td>
              <td>{formatChips(prizeForRank(t.def, r.rank))} RC</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BjView({ t, lang }: { t: ActiveTournament; lang: Lang }) {
  const bj = t.bj;
  if (!bj) return null;
  const round: BlackjackRound | null = bj.round;
  const playerCards = round?.hands[0]?.cards ?? [];
  const dealerCards = round?.dealer ?? [];
  const pv = handValue(playerCards);
  const dv = handValue(dealerCards);
  const playing = t.phase === 'playing' && round?.phase === 'player';
  return (
    <div className="p19-tourgame">
      <div className="p19-tourgame__status">
        <strong>{L(lang, `Manche ${Math.min(t.def.rounds, t.round + (round?.phase === 'settled' ? 0 : 1))} / ${t.def.rounds}`, `Round ${Math.min(t.def.rounds, t.round + (round?.phase === 'settled' ? 0 : 1))} / ${t.def.rounds}`)}</strong>
        <span>{L(lang, `Mise fixe ${t.def.bet} jetons · croupier tire à 16, reste à 17`, `Fixed bet ${t.def.bet} chips · dealer hits 16, stands 17`)}</span>
      </div>
      {round && (
        <div className="p19-bj">
          <div className="p19-bj__side">
            <span className="p19-sub">{L(lang, 'Votre main', 'Your hand')} · {pv.total}</span>
            <div className="p19-cards">
              {playerCards.map((c, i) => <PlayingCard key={`p-${t.round}-${i}`} card={c} delay={i * 140} />)}
            </div>
          </div>
          <div className="p19-bj__side">
            <span className="p19-sub">{L(lang, 'Croupier', 'Dealer')}{round.holeHidden ? '' : ` · ${dv.total}`}</span>
            <div className="p19-cards">
              {dealerCards.map((c, i) => <PlayingCard key={`d-${t.round}-${i}`} card={c} hidden={round.holeHidden && i === 1} delay={i * 140} />)}
            </div>
          </div>
        </div>
      )}
      {t.lastSummary && <p className="p19-banner is-win" role="status">{t.lastSummary}</p>}
      <div className="p19-actions">
        {playing && (
          <>
            <button type="button" className="table-btn table-btn--primary" onClick={() => { audio.unlock(); useTournamentStore.getState().bjHit(); }}>{L(lang, 'Tirer', 'Hit')}</button>
            <button type="button" className="table-btn" onClick={() => { audio.unlock(); useTournamentStore.getState().bjStand(); }}>{L(lang, 'Rester', 'Stand')}</button>
          </>
        )}
        {t.phase === 'playing' && round?.phase === 'settled' && (
          <button type="button" className="btn btn--gold" onClick={() => useTournamentStore.getState().bjNextRound()}>
            {L(lang, t.round >= t.def.rounds ? 'Voir le résultat' : 'Manche suivante', t.round >= t.def.rounds ? 'See result' : 'Next round')}
          </button>
        )}
      </div>
    </div>
  );
}

function PkView({ t, lang }: { t: ActiveTournament; lang: Lang }) {
  const pk = t.pk;
  const hand: PokerHand | null = pk?.hand ?? null;
  const [raiseTo, setRaiseTo] = useState(0);
  if (!pk || !hand) return null;
  const human = hand.players[0];
  const pot = hand.players.reduce((sum, p) => sum + p.totalBet, 0);
  const legal = hand.phase === 'betting' && hand.toAct === 0 ? legalActions(hand, 0) : null;
  const blinds = pokerTournamentBlinds(hand.handNumber, t.def.rounds);
  const currentRaise = legal ? (raiseTo === 0 ? legal.minRaiseTo : Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, raiseTo))) : 0;
  const showdown = hand.phase === 'complete' && hand.outcome?.showdown;
  const act = (action: PokerAction) => {
    audio.unlock();
    setRaiseTo(0);
    useTournamentStore.getState().pokerAct(action);
  };
  const complete = hand.phase === 'complete';
  return (
    <div className="p19-tourgame">
      <div className="p19-tourgame__status">
        <strong>{L(lang, `Main #${hand.handNumber} · niveau ${blinds.level} · blindes ${blinds.smallBlind}/${blinds.bigBlind}`, `Hand #${hand.handNumber} · level ${blinds.level} · blinds ${blinds.smallBlind}/${blinds.bigBlind}`)}</strong>
        <span>{L(lang, `Pot ${formatChips(pot)} · votre tapis ${formatChips(human?.stack ?? 0)}`, `Pot ${formatChips(pot)} · your stack ${formatChips(human?.stack ?? 0)}`)}</span>
      </div>
      <div className="p19-pk__seats">
        {hand.players.map((p) => {
          const revealed = !!showdown && !!hand.outcome?.reveal.includes(p.index);
          return (
            <div key={p.id} className={`p19-seat${p.folded ? ' is-folded' : ''}${p.out ? ' is-out' : ''}${hand.toAct === p.index ? ' is-turn' : ''}`}>
              <div className="p19-seat__top">
                <strong>{p.index === 0 ? L(lang, 'Vous', 'You') : p.name}</strong>
                <span>{formatChips(p.stack)}</span>
              </div>
              <div className="p19-seat__cards">
                {p.out ? (
                  <span className="p19-seat__out">{L(lang, 'Éliminé', 'Eliminated')}</span>
                ) : p.folded ? (
                  <span className="p19-seat__out">{L(lang, 'Couché', 'Folded')}</span>
                ) : (
                  p.cards.map((c, i) => <PlayingCard key={`${hand.handNumber}-${p.index}-${i}`} card={c} hidden={p.index !== 0 && !revealed} delay={i * 130} />)
                )}
              </div>
              <div className="p19-seat__meta">
                {p.bet > 0 && <span>{L(lang, 'Mise', 'Bet')} {formatChips(p.bet)}</span>}
                {p.lastAction && <em>{p.lastAction}</em>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="p19-pk__board">
        <strong>{L(lang, 'Tableau', 'Board')} :</strong>
        <span className="p19-cards">
          {hand.community.map((c, i) => <PlayingCard key={`${hand.handNumber}-b-${i}`} card={c} delay={i * 170} />)}
        </span>
        {hand.community.length === 0 && <span className="p19-sub">{L(lang, 'Préflop : les cartes arrivent une par une.', 'Preflop: cards arrive one by one.')}</span>}
      </div>
      {t.lastSummary && <p className="p19-sub">{t.lastSummary}</p>}
      {legal && (
        <div className="p19-holdem__actions">
          <button type="button" className="table-btn" onClick={() => act({ type: 'fold' })}>{L(lang, 'Se coucher', 'Fold')}</button>
          <button type="button" className="table-btn" disabled={!legal.canCheck} onClick={() => act({ type: 'check' })}>{L(lang, 'Parole', 'Check')}</button>
          <button type="button" className="table-btn table-btn--primary" disabled={!legal.canCall} onClick={() => act({ type: 'call' })}>{L(lang, `Suivre ${formatChips(legal.callAmount)}`, `Call ${formatChips(legal.callAmount)}`)}</button>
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
              <button type="button" className="table-btn table-btn--primary" onClick={() => act({ type: 'raise', to: currentRaise })}>
                {L(lang, `Relancer à ${formatChips(currentRaise)}`, `Raise to ${formatChips(currentRaise)}`)}
              </button>
            </span>
          )}
        </div>
      )}
      {hand.phase === 'betting' && hand.toAct > 0 && <p className="p19-sub">{L(lang, 'Les adversaires jouent…', 'Opponents are acting…')}</p>}
      {complete && t.phase === 'playing' && (
        <div className="p19-actions">
          <button type="button" className="btn btn--gold" onClick={() => { setRaiseTo(0); useTournamentStore.getState().pokerNextHand(); }}>
            {L(lang, 'Main suivante', 'Next hand')}
          </button>
        </div>
      )}
    </div>
  );
}

function SlView({ t, lang }: { t: ActiveTournament; lang: Lang }) {
  const sl = t.sl;
  if (!sl) return null;
  const out = sl.lastOutcome;
  return (
    <div className="p19-tourgame">
      <div className="p19-tourgame__status">
        <strong>{L(lang, `Tour ${Math.min(sl.spinIndex, t.def.rounds)} / ${t.def.rounds}`, `Spin ${Math.min(sl.spinIndex, t.def.rounds)} / ${t.def.rounds}`)}</strong>
        <span>{L(lang, `Classic Slots · ${t.def.bet} RC par tour · gains cumulés`, `Classic Slots · ${t.def.bet} RC per spin · cumulative winnings`)}</span>
      </div>
      {out && sl.lastGrid && (
        <div className="p19-slots__grid" aria-label={L(lang, 'Dernier tirage', 'Last spin')}>
          {sl.lastGrid.map((col, ci) => (
            <div key={ci} className="p19-slots__col">
              {col.map((sym, ri) => <span key={ri} className="p19-slots__sym">{sym}</span>)}
            </div>
          ))}
        </div>
      )}
      {out && (
        <p className="p19-sub">
          {L(lang, `Gain de votre tour : ${formatChips(out.totalWin)} RC`, `Your spin win: ${formatChips(out.totalWin)} RC`)} · {L(lang, 'IA', 'AI')} : {sl.lastBotWins.map((w) => `${formatChips(w)}`).join(' / ')} RC
        </p>
      )}
      {t.phase === 'playing' && (
        <div className="p19-actions">
          <button type="button" className="btn btn--gold" disabled={sl.spinIndex >= t.def.rounds} onClick={() => { audio.unlock(); useTournamentStore.getState().slotsSpin(); }}>
            {L(lang, `Lancer le tour ${Math.min(t.def.rounds, sl.spinIndex + 1)}`, `Spin ${Math.min(t.def.rounds, sl.spinIndex + 1)}`)}
          </button>
        </div>
      )}
    </div>
  );
}

export default function TournamentsPanel() {
  const lang = usePolish((s) => s.lang);
  const registeredId = useTournamentStore((s) => s.registeredId);
  const startAt = useTournamentStore((s) => s.startAt);
  const active = useTournamentStore((s) => s.active);
  const history = useTournamentStore((s) => s.history);
  const notice = useTournamentStore((s) => s.notice);
  const [now] = useState(() => Date.now());

  const register = (id: string) => {
    audio.unlock();
    useTournamentStore.getState().register(id);
  };

  const begin = () => {
    audio.unlock();
    useTournamentStore.getState().begin();
  };

  return (
    <div className="p19-tournaments">
      <div className="p19-actions p19-actions--tight">
        <HelpButton id="tournoi" ctx={{ tourPhase: active?.phase ?? 'idle' }} />
      </div>
      {active && active.phase === 'finished' && active.result && (
        <div className="p19-result" role="status">
          <p className="modal__eyebrow">{L(lang, 'Tournoi terminé', 'Tournament finished')}</p>
          <h3>{defName(lang, active.def)}</h3>
          <p className="p19-result__rank">
            {L(lang, `Vous terminez ${active.result.rank === 1 ? '1er' : `${active.result.rank}e`} sur ${active.result.entrants}`, `You finish ${active.result.rank === 1 ? '1st' : `${active.result.rank}th`} out of ${active.result.entrants}`)}
          </p>
          <p className="p19-result__prize">
            {active.result.prize > 0
              ? L(lang, `Récompense : ${formatChips(active.result.prize)} RC crédités`, `Prize: ${formatChips(active.result.prize)} RC credited`)
              : L(lang, 'Pas de récompense cette fois.', 'No prize this time.')}
          </p>
          <Standings t={active} lang={lang} />
          <div className="p19-actions">
            <button type="button" className="btn btn--gold" onClick={() => useTournamentStore.getState().clearResult()}>
              {L(lang, 'Retour aux tournois', 'Back to tournaments')}
            </button>
          </div>
        </div>
      )}

      {active && active.phase === 'playing' && (
        <div className="p19-live">
          <div className="p19-game__head">
            <div>
              <p className="modal__eyebrow">{L(lang, 'Tournoi en direct', 'Tournament live')}</p>
              <h3>{defName(lang, active.def)}</h3>
            </div>
            <div className="p19-actions p19-actions--tight">
              <span className="p19-badge">{L(lang, 'Classement en direct', 'Live leaderboard')}</span>
              <button type="button" className="table-btn table-btn--small" onClick={() => useTournamentStore.getState().forfeit()}>
                {L(lang, 'Abandonner', 'Forfeit')}
              </button>
            </div>
          </div>
          <div className="p19-live__grid">
            <div>
              {active.def.kind === 'blackjack' && <BjView t={active} lang={lang} />}
              {active.def.kind === 'poker' && <PkView t={active} lang={lang} />}
              {active.def.kind === 'slots' && <SlView t={active} lang={lang} />}
            </div>
            <div>
              <h4>{L(lang, 'Classement', 'Standings')}</h4>
              <Standings t={active} lang={lang} />
            </div>
          </div>
        </div>
      )}

      {(!active || active.phase === 'finished') && (
        <>
          <div className="p19-tournaments__list">
            {TOURNAMENT_DEFS.map((def) => {
              const registered = registeredId === def.id;
              return (
                <div key={def.id} className={`p19-tcard${registered ? ' is-registered' : ''}`}>
                  <div className="p19-tcard__head">
                    <span className="p19-tcard__icon" aria-hidden="true">{def.icon}</span>
                    <div>
                      <h4>{defName(lang, def)}</h4>
                      <p className="p19-sub">{L(lang, def.descFr, def.descEn)}</p>
                    </div>
                  </div>
                  <div className="p19-tcard__meta">
                    <span>{L(lang, 'Entrée', 'Entry')} : <strong>{formatChips(def.entryFee)} RC</strong></span>
                    <span>{L(lang, 'Départ', 'Start')} : <strong>{formatTournamentStart(registered && startAt ? startAt : now + 15 * 60_000)}</strong></span>
                    <span>{L(lang, 'Prix', 'Prizes')} : <strong>{def.prizes.map((_, i) => formatChips(prizeForRank(def, i + 1))).join(' / ')} RC</strong></span>
                  </div>
                  <div className="p19-actions">
                    {!registered && (
                      <button type="button" className="btn btn--gold" onClick={() => register(def.id)}>
                        {L(lang, `S’inscrire · ${formatChips(def.entryFee)} RC`, `Register · ${formatChips(def.entryFee)} RC`)}
                      </button>
                    )}
                    {registered && (
                      <>
                        <span className="p19-badge">
                          {L(lang, `Inscrit · départ ${formatTournamentStart(startAt ?? now)}`, `Registered · start ${formatTournamentStart(startAt ?? now)}`)}
                        </span>
                        <button type="button" className="btn btn--gold" onClick={begin}>{L(lang, 'Commencer le tournoi', 'Start tournament')}</button>
                        <button type="button" className="table-btn table-btn--small" onClick={() => useTournamentStore.getState().cancelRegistration()}>{L(lang, 'Annuler l’inscription', 'Cancel entry')}</button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {notice === 'insufficient' && <p className="p19-notice p19-notice--warn" role="alert">{L(lang, 'Solde insuffisant pour ce droit d’entrée.', 'Not enough balance for this entry fee.')}</p>}
        </>
      )}

      <div className="p19-section">
        <h4>{L(lang, 'Historique des tournois joués', 'Played tournament history')}</h4>
        {history.length === 0 ? (
          <p className="p19-sub">{L(lang, 'Aucun tournoi joué pour l’instant.', 'No tournament played yet.')}</p>
        ) : (
          <div className="p19-table-wrap">
            <table className="p19-table">
              <thead>
                <tr>
                  <th>{L(lang, 'Date', 'Date')}</th>
                  <th>{L(lang, 'Tournoi', 'Tournament')}</th>
                  <th>{L(lang, 'Rang', 'Rank')}</th>
                  <th>{L(lang, 'Score', 'Score')}</th>
                  <th>{L(lang, 'Récompense', 'Prize')}</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{dateLabel(h.at, lang)}</td>
                    <td>{L(lang, h.nameFr, h.nameEn)}</td>
                    <td>#{h.rank} / {h.entrants}</td>
                    <td>{formatChips(h.score)}</td>
                    <td>{formatChips(h.prize)} RC</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
