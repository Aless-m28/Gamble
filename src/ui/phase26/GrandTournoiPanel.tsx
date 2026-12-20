import { useEffect, useState } from 'react';
import { formatChips } from '../../economy/walletStore';
import {
  BOT_PROFILE_LABELS,
  GRAND_GAME_INFO,
  GRAND_PRIZES,
  GRAND_ROUNDS,
  GRAND_START_STACK,
  canEnterGrandTournoi,
  formatGrandResultDate,
  grandGameForDay,
  msUntilNextGrandTournoi,
  prizeForGrandRank,
  rankGrandEntrants,
  type GrandActive,
  type GrandChoice,
} from '../../games/phase26/grandTournoi';
import { useGrandTournoiStore } from '../../games/phase26/grandTournoiStore';
import { formatCountdown } from '../../games/phase26/rank';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import HelpButton from '../help/HelpButton';

function liveNow(): number {
  return Date.now();
}

export function Countdown({ now, lang }: { now: number; lang: 'fr' | 'en' }) {
  const left = msUntilNextGrandTournoi(now);
  return (
    <p className="p26-countdown" role="timer" aria-live="off" data-testid="grand-countdown">
      {L(lang, 'Prochain tournoi dans', 'Next tournament in')}{' '}
      <strong>{formatCountdown(left)}</strong>
    </p>
  );
}

function StandingsTable({ active, final, lang }: { active: GrandActive; final: boolean; lang: 'fr' | 'en' }) {
  const rows = active.result ? active.result.standings : rankGrandEntrants(active.entrants);
  return (
    <div className="p26-standings-wrap">
      <table className="p26-standings" data-testid="grand-standings">
        <thead>
          <tr>
            <th>{L(lang, 'Rang', 'Rank')}</th>
            <th>{L(lang, 'Joueur', 'Player')}</th>
            <th>{L(lang, 'Profil', 'Profile')}</th>
            <th>{L(lang, 'Tapis', 'Stack')}</th>
            <th>{L(lang, 'Dernier coup', 'Last round')}</th>
            {final && <th>{L(lang, 'Gain', 'Prize')}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={`${r.isPlayer ? 'is-me' : ''}${r.eliminated ? ' is-out' : ''}`} data-player={r.isPlayer ? 'me' : undefined}>
              <td>#{r.rank}</td>
              <td>
                {r.isPlayer ? L(lang, 'Vous', 'You') : r.name}
                {r.eliminated ? <span className="p26-out-tag"> · {L(lang, 'éliminé', 'eliminated')}</span> : null}
              </td>
              <td>
                {r.profile ? `${BOT_PROFILE_LABELS[r.profile].icon} ${L(lang, BOT_PROFILE_LABELS[r.profile].fr, BOT_PROFILE_LABELS[r.profile].en)}` : L(lang, 'Joueur', 'Player')}
              </td>
              <td>{formatChips(r.stack)}</td>
              <td>
                {r.lastResult || '—'}
                {r.lastDelta !== 0 ? ` (${r.lastDelta > 0 ? '+' : ''}${r.lastDelta})` : ''}
              </td>
              {final && <td>{r.prize > 0 ? `${formatChips(r.prize)} RC` : '—'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function GrandTournoiPanel({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const active = useGrandTournoiStore((s) => s.active);
  const lastResult = useGrandTournoiStore((s) => s.lastResult);
  const lastDay = useGrandTournoiStore((s) => s.lastDay);
  const bestRank = useGrandTournoiStore((s) => s.bestRank);
  const played = useGrandTournoiStore((s) => s.played);
  const notice = useGrandTournoiStore((s) => s.notice);
  const [now, setNow] = useState(liveNow);

  useEffect(() => {
    const id = window.setInterval(() => setNow(liveNow()), 1000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const todayGame = grandGameForDay(now);
  const info = GRAND_GAME_INFO[todayGame];
  const canEnter = canEnterGrandTournoi({ lastDay, bestRank, played, history: [] }, now);
  const me = active?.entrants.find((e) => e.isPlayer);
  const finished = active?.phase === 'finished' || (!active && !!lastResult);

  const enter = () => {
    useGrandTournoiStore.getState().enter(liveNow());
  };
  const playRound = () => {
    useGrandTournoiStore.getState().playRound(liveNow());
  };
  const setBet = (bet: number) => useGrandTournoiStore.getState().setBet(bet);
  const setChoice = (choice: GrandChoice) => useGrandTournoiStore.getState().setChoice(choice);

  return (
    <div className="modal p26-modal" role="dialog" aria-modal="true" aria-labelledby="p26-grand-title">
      <div className="modal__card p26-card p26-card--grand">
        <header className="p26-head">
          <div>
            <p className="modal__eyebrow">{L(lang, 'Phase 26 · Grand Tournoi quotidien · Monnaie virtuelle uniquement', 'Phase 26 · Daily Grand Tournament · Virtual currency only')}</p>
            <h2 id="p26-grand-title" className="modal__title">🏟️ {L(lang, 'Le Grand Tournoi', 'The Grand Tournament')}</h2>
          </div>
          <div className="p19-head__actions">
            <HelpButton id="tournoi" ctx={{ grandActive: !!active && active.phase !== 'finished', grandPhase: active?.phase ?? 'idle' }} />
            <button type="button" className="prog-close" aria-label={L(lang, 'Fermer', 'Close')} onClick={onClose}>✕</button>
          </div>
        </header>

        <div className="p26-summary">
          <div className="p26-summary__game" style={{ ['--game-accent' as string]: info.accent }}>
            <span aria-hidden="true">{info.icon}</span>
            <div>
              <strong>{L(lang, 'Jeu du jour', 'Today’s game')} : {L(lang, info.fr, info.en)}</strong>
              <small>{L(lang, 'Rotation quotidienne : blackjack → roulette → sic bo', 'Daily rotation: blackjack → roulette → sic bo')}</small>
            </div>
          </div>
          <Countdown now={now} lang={lang} />
        </div>

        {!active && !finished && (
          <section className="p26-panel">
            <p className="p19-text">
              {L(lang,
                `Tournoi gratuit, une inscription par jour calendaire. ${GRAND_START_STACK} jetons pour chacun des 16 joueurs (vous et 15 IA), ${GRAND_ROUNDS} manches, mises qui montent (50, 100, 200). Élimination dès zéro jeton, classement en direct, gains en RC pour les 5 premiers.`,
                `Free tournament, one entry per calendar day. ${GRAND_START_STACK} chips for each of the 16 players (you and 15 AI), ${GRAND_ROUNDS} rounds, rising bets (50, 100, 200). Eliminated at zero chips, live leaderboard, RC prizes for the top 5.`)}
            </p>
            <div className="p26-grid2">
              <div>
                <h3 className="p26-h3">🎯 {L(lang, 'Les 5 récompenses', 'The 5 prizes')}</h3>
                <ol className="p26-prizes">
                  {GRAND_PRIZES.map((p, i) => (
                    <li key={i}><span>#{i + 1}</span><strong>{formatChips(p)} RC</strong></li>
                  ))}
                </ol>
              </div>
              <div>
                <h3 className="p26-h3">🤖 {L(lang, 'Les 15 adversaires IA', 'The 15 AI opponents')}</h3>
                <ul className="p26-bots">
                  {['prudent', 'agressif', 'mathematique', 'bluffeur'].map((p) => {
                    const pr = BOT_PROFILE_LABELS[p as keyof typeof BOT_PROFILE_LABELS];
                    return (
                      <li key={p}>
                        <span aria-hidden="true">{pr.icon}</span> <strong>{L(lang, pr.fr, pr.en)}</strong>{' '}
                        <small>{L(lang, '· 4 adversaires environ', '· about 4 opponents')}</small>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
            {notice && <p className="p19-notice p19-notice--warn" role="alert">{notice}</p>}
            {lastDay && lastDay === new Date(now).toLocaleDateString('sv-SE') && !canEnter ? (
              <p className="p26-done">{L(lang, 'Vous avez déjà joué le Grand Tournoi aujourd’hui. Le prochain tournoi est gratuit et arrive à minuit.', 'You already played today’s Grand Tournament. The next free tournament starts at midnight.')}</p>
            ) : (
              <div className="p26-actions">
                <button type="button" className="btn btn--gold btn--large" data-testid="grand-enter" onClick={enter} disabled={!canEnter}>
                  {L(lang, 'S’inscrire gratuitement', 'Enter for free')}
                </button>
              </div>
            )}
          </section>
        )}

        {active && active.phase === 'bet' && me && (
          <section className="p26-panel">
            <div className="p26-roundbar">
              <strong data-testid="grand-round">{L(lang, `Manche ${Math.min(GRAND_ROUNDS, active.round)} / ${GRAND_ROUNDS}`, `Round ${Math.min(GRAND_ROUNDS, active.round)} / ${GRAND_ROUNDS}`)}</strong>
              <span>{L(lang, `Mise minimale ${active.minBet} jetons`, `Minimum bet ${active.minBet} chips`)}</span>
              <span>{L(lang, `Votre tapis : ${formatChips(me.stack)} jetons`, `Your stack: ${formatChips(me.stack)} chips`)}</span>
            </div>
            <div className="p26-play">
              <div className="p26-bet">
                <label htmlFor="grand-bet" className="p26-label">{L(lang, 'Votre mise', 'Your bet')} : <strong>{active.bet}</strong> {L(lang, 'jetons', 'chips')}</label>
                <input
                  id="grand-bet"
                  data-testid="grand-bet"
                  type="range"
                  min={Math.min(active.minBet, me.stack)}
                  max={Math.max(1, me.stack)}
                  step={10}
                  value={active.bet}
                  onChange={(e) => setBet(Number(e.target.value))}
                />
                <div className="p26-quick">
                  {[active.minBet, active.minBet * 2, Math.floor(me.stack / 2)].filter((v, i, a) => v > 0 && v <= me.stack && a.indexOf(v) === i).map((v) => (
                    <button key={v} type="button" className={`p26-chip${active.bet === v ? ' is-active' : ''}`} onClick={() => setBet(v)}>
                      {v === Math.floor(me.stack / 2) && v !== active.minBet && v !== active.minBet * 2 ? L(lang, 'Moitié', 'Half') : `${v}`}
                    </button>
                  ))}
                </div>
              </div>
              <div className="p26-choice">
                {active.game === 'roulette' && (
                  <>
                    <span className="p26-label">{L(lang, 'Votre pari', 'Your bet')}</span>
                    <div className="p26-choice__btns">
                      <button type="button" className={`p26-choice-btn p26-choice-btn--red${active.choice === 'rouge' ? ' is-active' : ''}`} data-testid="choice-rouge" onClick={() => setChoice('rouge')}>🔴 {L(lang, 'Rouge', 'Red')} · 1:1</button>
                      <button type="button" className={`p26-choice-btn${active.choice === 'noir' ? ' is-active' : ''}`} data-testid="choice-noir" onClick={() => setChoice('noir')}>⚫ {L(lang, 'Noir', 'Black')} · 1:1</button>
                    </div>
                    <small>{L(lang, 'Roulette européenne 37 numéros, le zéro fait perdre.', 'European roulette, 37 numbers, zero loses.')}</small>
                  </>
                )}
                {active.game === 'sicbo' && (
                  <>
                    <span className="p26-label">{L(lang, 'Votre pari', 'Your bet')}</span>
                    <div className="p26-choice__btns">
                      <button type="button" className={`p26-choice-btn${active.choice === 'petit' ? ' is-active' : ''}`} data-testid="choice-petit" onClick={() => setChoice('petit')}>🔹 {L(lang, 'Petit (4–10)', 'Small (4–10)')} · 1:1</button>
                      <button type="button" className={`p26-choice-btn${active.choice === 'grand' ? ' is-active' : ''}`} data-testid="choice-grand" onClick={() => setChoice('grand')}>🔸 {L(lang, 'Grand (11–17)', 'Big (11–17)')} · 1:1</button>
                    </div>
                    <small>{L(lang, 'Trois dés ; un brelan fait perdre Petit et Grand.', 'Three dice; any triple loses Small and Big.')}</small>
                  </>
                )}
                {active.game === 'blackjack' && (
                  <>
                    <span className="p26-label">{L(lang, 'Votre main', 'Your hand')}</span>
                    <p className="p19-text">{L(lang, 'Stratégie de base : tirer sous 17, rester à 17 ou plus. Blackjack naturel payé 3:2, égalité rembourse la mise.', 'Basic strategy: hit under 17, stand on 17 or more. Natural blackjack pays 3:2, push returns the stake.')}</p>
                  </>
                )}
              </div>
            </div>
            <div className="p26-actions">
              <button type="button" className="btn btn--gold btn--large" data-testid="grand-play" onClick={playRound} disabled={active.bet <= 0}>
                {L(lang, `Jouer la manche ${Math.min(GRAND_ROUNDS, active.round)}`, `Play round ${Math.min(GRAND_ROUNDS, active.round)}`)}
              </button>
            </div>
            {active.lastSummary && <p className="p19-banner is-win" role="status">{active.lastSummary}</p>}
            {active.roundLog.length > 0 && (
              <ul className="p26-log">
                {active.roundLog.map((l, i) => <li key={i}>{l}</li>)}
              </ul>
            )}
            <h3 className="p26-h3">📊 {L(lang, 'Classement en direct', 'Live leaderboard')}</h3>
            <StandingsTable active={active} final={false} lang={lang} />
          </section>
        )}

        {finished && (active?.result || lastResult) && (
          <section className="p26-panel">
            {(() => {
              const res = (active?.result ?? lastResult)!;
              const resActive: GrandActive = active ?? {
                game: res.game,
                day: res.day,
                startedAt: res.at,
                round: GRAND_ROUNDS,
                phase: 'finished',
                minBet: 50,
                bet: 0,
                choice: 'auto',
                entrants: res.standings,
                lastSummary: '',
                roundLog: [],
                result: res,
              };
              return (
                <>
                  <div className="p26-result" role="status" data-testid="grand-result">
                    <p className="modal__eyebrow">{L(lang, 'Tournoi terminé', 'Tournament finished')}</p>
                    <h3>
                      {L(lang, 'Vous terminez', 'You finish')} <strong>#{res.rank}</strong> / 16 · {L(lang, GRAND_GAME_INFO[res.game].fr, GRAND_GAME_INFO[res.game].en)}
                    </h3>
                    <p>
                      {res.prize > 0
                        ? L(lang, `Récompense : +${formatChips(res.prize)} RC crédités`, `Prize: +${formatChips(res.prize)} RC credited`)
                        : L(lang, 'Pas de gain cette fois — retentez demain, le tournoi est gratuit.', 'No prize this time — try again tomorrow, the tournament is free.')}
                      {' '}· {L(lang, 'Tapis final', 'Final stack')} : {formatChips(res.stack)} · {formatGrandResultDate(res.at, lang)}
                    </p>
                  </div>
                  <h3 className="p26-h3">🏁 {L(lang, 'Classement final', 'Final standings')}</h3>
                  <StandingsTable active={resActive} final={true} lang={lang} />
                  <p className="p26-done">
                    {L(lang, `Meilleur classement : ${bestRank ? `#${bestRank}` : '—'} · ${played} tournoi${played > 1 ? 's' : ''} joué${played > 1 ? 's' : ''}. Le prochain Grand Tournoi est gratuit.`, `Best finish: ${bestRank ? `#${bestRank}` : '—'} · ${played} tournament${played > 1 ? 's' : ''} played. The next Grand Tournament is free.`)}
                  </p>
                  <div className="p26-actions">
                    <button type="button" className="btn btn--gold" data-testid="grand-close" onClick={() => { useGrandTournoiStore.getState().clearResult(); onClose(); }}>
                      {L(lang, 'Fermer', 'Close')}
                    </button>
                    <span className="p26-countdown">{L(lang, 'Prochain tournoi dans', 'Next tournament in')} <strong>{formatCountdown(msUntilNextGrandTournoi(now))}</strong></span>
                  </div>
                </>
              );
            })()}
          </section>
        )}

        <p className="modal__note">{L(lang, 'Gratuit, aucune dépense : les jetons du tournoi sont fictifs, seuls les gains en RC des 5 premiers sont crédités. Une seule inscription par jour calendaire.', 'Free, no cost: tournament chips are fictional, only the top-5 RC prizes are credited. One entry per calendar day.')}</p>
      </div>
    </div>
  );
}

export { prizeForGrandRank };
