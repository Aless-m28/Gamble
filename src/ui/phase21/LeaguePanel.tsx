import { useEffect, useMemo, useState } from 'react';
import { useGameStore } from '../../game/store';
import { useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import {
  LEAGUE_TIERS,
  aggregateLeague,
  leagueTierStatuses,
  leagueWeek,
  leagueWeekNet,
} from '../../games/phase21/league';
import { useLeagueStore } from '../../games/phase21/leagueStore';
import { useCareerStore } from '../../games/phase20/careerStore';
import { useProfile } from '../../progression/profileStore';
import { L, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

const GAME_LABEL: Record<string, { fr: string; en: string; icon: string }> = {
  baccarat: { fr: 'Baccara', en: 'Baccarat', icon: '♦️' },
  craps: { fr: 'Craps', en: 'Craps', icon: '🎲' },
  roulette: { fr: 'Roulette', en: 'Roulette', icon: '🔴' },
  blackjack: { fr: 'Blackjack', en: 'Blackjack', icon: '🃏' },
  poker: { fr: 'Poker', en: 'Poker', icon: '♠️' },
  slots: { fr: 'Machines à sous', en: 'Slots', icon: '🎰' },
  astral: { fr: 'Salon Astral', en: 'Astral Lounge', icon: '🪐' },
  tournament: { fr: 'Tournois', en: 'Tournaments', icon: '🏆' },
  'video-poker': { fr: 'Poker vidéo', en: 'Video poker', icon: '🎥' },
  other: { fr: 'Autres jeux', en: 'Other games', icon: '🎮' },
};

function gameText(lang: Lang, game: string): { label: string; icon: string } {
  const def = GAME_LABEL[game] ?? GAME_LABEL.other!;
  return { label: lang === 'en' ? def.en : def.fr, icon: def.icon };
}

function fmtDay(at: number, lang: Lang): string {
  return new Date(at).toLocaleDateString(lang === 'en' ? 'en-US' : 'fr-FR', { weekday: 'short', day: '2-digit', month: 'short' });
}

function fmtTime(at: number, lang: Lang): string {
  return new Date(at).toLocaleTimeString(lang === 'en' ? 'en-US' : 'fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/**
 * Phase 21 — Ligue hebdomadaire locale : classement des sessions de la semaine
 * (par session, par jeu et global), saisons de 7 jours remises à zéro chaque
 * lundi et paliers de récompenses en RC virtuels.
 */
export default function LeaguePanel() {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const sessions = useLeagueStore((s) => s.sessions);
  const claimed = useLeagueStore((s) => s.claimed);
  const weeks = useLeagueStore((s) => s.weeks);
  const totalSessions = useLeagueStore((s) => s.totalSessions);
  const totalNet = useLeagueStore((s) => s.totalNet);
  const totalTiers = useLeagueStore((s) => s.totalTiers);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    useLeagueStore.getState().refresh();
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const week = useMemo(() => leagueWeek(now), [now]);
  const agg = useMemo(() => aggregateLeague(sessions), [sessions]);
  const tiers = useMemo(() => leagueTierStatuses(sessions, claimed), [sessions, claimed]);
  const weekNet = leagueWeekNet(sessions);
  const msLeft = Math.max(0, week.end - now);
  const daysLeft = Math.floor(msLeft / 86_400_000);
  const hoursLeft = Math.floor((msLeft % 86_400_000) / 3_600_000);
  const locale = lang === 'en' ? 'en-US' : 'fr-FR';

  const claim = (tierId: string) => {
    const res = useLeagueStore.getState().claimTier(tierId);
    if (res.ok && res.tier) {
      setFeedback(L(lang, `Palier réclamé : +${res.reward} RC virtuels.`, `Tier claimed: +${res.reward} virtual RC.`));
      useProfile.getState().pushToast({
        kind: 'reward',
        icon: res.tier.icon,
        text: L(lang, `${res.tier.nameFr} réclamé : +${res.reward} RC`, `${res.tier.nameEn} claimed: +${res.reward} RC`),
      });
      useProfile.getState().refreshAchievements();
      useCareerStore.getState().refresh();
    } else {
      setFeedback(L(lang, 'Ce palier n’est pas encore atteint ou a déjà été réclamé.', 'This tier is not reached yet or was already claimed.'));
    }
  };

  return (
    <div className="modal p20-modal p21-modal" role="dialog" aria-modal="true" aria-labelledby="league-title">
      <div className="modal__card p19-card p20-card p21-card">
        <header className="p19-head p20-head">
          <div>
            <p className="modal__eyebrow">{L(lang, 'Ligue hebdomadaire', 'Weekly League')}</p>
            <h2 id="league-title" className="modal__title p20-title">
              {L(lang, 'La Ligue du Royale', 'The Royale League')}
            </h2>
            <p className="p19-sub">
              {L(lang,
                'Saison locale de 7 jours, remise à zéro automatique chaque lundi. Classement de vos gains nets par session, par jeu et global, avec des paliers à atteindre.',
                'Local 7-day season, automatically reset every Monday. Standings of your net winnings by session, by game and overall, with tiers to reach.')}
            </p>
          </div>
          <div className="p20-head__right">
            <span className="p19-badge" title={L(lang, 'Solde Royal Chips (virtuel)', 'Royal Chips balance (virtual)')}>
              🪙 {balance.toLocaleString(locale)} RC
            </span>
            <span className="p19-badge">
              📅 {L(lang, 'Semaine du', 'Week of')} {new Date(week.start).toLocaleDateString(locale, { day: '2-digit', month: 'short' })}
            </span>
            <button
              type="button"
              className="prog-close"
              aria-label={L(lang, 'Fermer', 'Close')}
              onClick={() => useGameStore.getState().closePanel()}
            >
              ✕
            </button>
          </div>
        </header>

        <div className="p19-body p20-body">
          <section className="p19-section p21-summary">
            <div className="p21-stats">
              <div className="p20-stat">
                <span className={`p20-stat__value${weekNet > 0 ? ' is-up' : weekNet < 0 ? ' is-down' : ''}`}>
                  {weekNet > 0 ? '+' : weekNet < 0 ? '−' : ''}
                  {formatChips(Math.abs(weekNet))} RC
                </span>
                <span className="p20-stat__label">{L(lang, 'Gain net de la semaine', 'Net weekly profit')}</span>
              </div>
              <div className="p20-stat">
                <span className="p20-stat__value">{agg.count}</span>
                <span className="p20-stat__label">{L(lang, 'Sessions cette semaine', 'Sessions this week')}</span>
              </div>
              <div className="p20-stat">
                <span className="p20-stat__value">{agg.wins}</span>
                <span className="p20-stat__label">{L(lang, 'Sessions gagnantes', 'Winning sessions')}</span>
              </div>
              <div className="p20-stat">
                <span className="p20-stat__value">{agg.bestNet > 0 ? '+' : ''}{formatChips(agg.bestNet)} RC</span>
                <span className="p20-stat__label">{L(lang, 'Meilleure session', 'Best session')}</span>
              </div>
              <div className="p20-stat">
                <span className="p20-stat__value">{totalSessions}</span>
                <span className="p20-stat__label">{L(lang, 'Sessions cumulées', 'All-time sessions')}</span>
              </div>
              <div className="p20-stat">
                <span className="p20-stat__value">
                  {totalNet > 0 ? '+' : totalNet < 0 ? '−' : ''}
                  {formatChips(Math.abs(totalNet))} RC
                </span>
                <span className="p20-stat__label">{L(lang, 'Net cumulé', 'All-time net')}</span>
              </div>
            </div>
            <div className="p21-weekbar">
              <div>
                <strong>
                  {L(lang, 'Saison en cours', 'Current season')} · {week.key}
                </strong>
                <p className="p19-sub">
                  {L(lang,
                    `Fin de la semaine dans ${daysLeft} j ${hoursLeft} h — sessions et paliers réclamés seront remis à zéro automatiquement.`,
                    `Week ends in ${daysLeft}d ${hoursLeft}h — sessions and claimed tiers reset automatically.`)}
                </p>
              </div>
              <span className="p20-lock is-open">
                {totalTiers} {L(lang, 'palier(s) réclamé(s)', 'tier(s) claimed')}
              </span>
            </div>
            {feedback && (
              <p className="p21-feedback" role="status">
                {feedback}
              </p>
            )}
          </section>

          <section className="p19-section">
            <h3 className="p21-section-title">{L(lang, 'Paliers de récompenses', 'Reward tiers')}</h3>
            <div className="p21-tiers">
              {tiers.map((t) => {
                const pct = Math.round(t.progress * 100);
                return (
                  <article key={t.id} className={`p21-tier${t.unlocked ? ' is-unlocked' : ''}${t.claimed ? ' is-claimed' : ''}`}>
                    <div className="p21-tier__head">
                      <span className="p21-tier__icon" aria-hidden="true">
                        {t.icon}
                      </span>
                      <div>
                        <strong>{L(lang, t.nameFr, t.nameEn)}</strong>
                        <span className="p21-tier__desc">{L(lang, t.descFr, t.descEn)}</span>
                      </div>
                      <span className="p21-tier__reward">+{t.reward} RC</span>
                    </div>
                    <div className="p20-bar" aria-hidden="true">
                      <span style={{ width: `${pct}%`, background: t.claimed ? '#39c98a' : t.unlocked ? '#f6d77a' : '#8f7bff' }} />
                    </div>
                    <div className="p21-tier__foot">
                      <span>
                        {Math.min(Math.max(0, weekNet), t.threshold).toLocaleString(locale)} / {t.threshold.toLocaleString(locale)} RC
                      </span>
                      {t.claimed ? (
                        <span className="p21-tier__state is-claimed">{L(lang, 'Réclamé ✓', 'Claimed ✓')}</span>
                      ) : t.unlocked ? (
                        <button type="button" className="btn btn--gold p20-replay-btn" onClick={() => claim(t.id)}>
                          {L(lang, `Réclamer +${t.reward} RC`, `Claim +${t.reward} RC`)}
                        </button>
                      ) : (
                        <span className="p21-tier__state">{L(lang, 'À atteindre', 'To reach')}</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <div className="p21-columns">
            <section className="p19-section">
              <h3 className="p21-section-title">
                {L(lang, 'Classement des sessions de la semaine', 'This week’s session standings')}
              </h3>
              {agg.sessions.length === 0 ? (
                <p className="p19-sub">
                  {L(lang,
                    'Aucune session enregistrée cette semaine. Jouez à une table, aux machines ou en tournoi : chaque partie réglée entre dans le classement.',
                    'No session recorded this week. Play a table, slots or a tournament: every settled game enters the standings.')}
                </p>
              ) : (
                <div className="history-table-wrap p21-table-wrap">
                  <table className="history-table p21-table">
                    <thead>
                      <tr>
                        <th scope="col">#</th>
                        <th scope="col">{L(lang, 'Session', 'Session')}</th>
                        <th scope="col">{L(lang, 'Jeu', 'Game')}</th>
                        <th scope="col">{L(lang, 'Misé', 'Staked')}</th>
                        <th scope="col">{L(lang, 'Net', 'Net')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {agg.sessions.slice(0, 20).map((s, i) => {
                        const g = gameText(lang, s.game);
                        return (
                          <tr key={s.id} className={s.net > 0 ? 'is-win' : s.net < 0 ? 'is-lose' : ''}>
                            <td>
                              <strong>{i + 1}</strong>
                            </td>
                            <td>
                              {fmtDay(s.at, lang)} · {fmtTime(s.at, lang)}
                            </td>
                            <td>
                              {g.icon} {g.label}
                            </td>
                            <td>{formatChips(s.staked)}</td>
                            <td>
                              {s.net > 0 ? '+' : s.net < 0 ? '−' : ''}
                              {formatChips(Math.abs(s.net))} RC
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <div className="p21-side">
              <section className="p19-section">
                <h3 className="p21-section-title">{L(lang, 'Par jeu', 'By game')}</h3>
                {agg.byGame.length === 0 ? (
                  <p className="p19-sub">{L(lang, 'Pas encore de gain par jeu cette semaine.', 'No weekly result by game yet.')}</p>
                ) : (
                  <ul className="p21-bygame">
                    {agg.byGame.map((g) => {
                      const t = gameText(lang, g.game);
                      return (
                        <li key={g.game} className={g.net > 0 ? 'is-win' : g.net < 0 ? 'is-lose' : ''}>
                          <span className="p21-bygame__name">
                            {t.icon} {t.label}
                          </span>
                          <span className="p21-bygame__meta">
                            {g.sessions} {L(lang, 'session(s)', 'session(s)')} · {g.wins} {L(lang, 'gagnante(s)', 'win(s)')}
                          </span>
                          <strong>
                            {g.net > 0 ? '+' : g.net < 0 ? '−' : ''}
                            {formatChips(Math.abs(g.net))} RC
                          </strong>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {weeks.length > 0 && (
                <section className="p19-section">
                  <h3 className="p21-section-title">{L(lang, 'Semaines précédentes', 'Previous weeks')}</h3>
                  <ul className="p21-weeks">
                    {weeks.slice(0, 6).map((w) => (
                      <li key={w.weekKey} className={w.net > 0 ? 'is-win' : w.net < 0 ? 'is-lose' : ''}>
                        <span>{w.weekKey}</span>
                        <span>
                          {w.sessions} {L(lang, 'session(s)', 'session(s)')}
                        </span>
                        <strong>
                          {w.net > 0 ? '+' : w.net < 0 ? '−' : ''}
                          {formatChips(Math.abs(w.net))} RC
                        </strong>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>

          <p className="p19-sub p21-note">
            {L(lang,
              'Classement 100 % local à ce navigateur. Les récompenses sont des Royal Chips virtuels offerts (aucun achat réel) et chaque palier ne peut être réclamé qu’une fois par semaine.',
              'Standings are 100% local to this browser. Rewards are free virtual Royal Chips (no real purchases) and each tier can be claimed only once per week.')}
          </p>

          <div className="p20-actions">
            <button type="button" className="btn btn--gold" onClick={() => useGameStore.getState().openPanel('career')}>
              {L(lang, 'Ouvrir la carrière', 'Open career')}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => useGameStore.getState().closePanel()}>
              {L(lang, 'Fermer', 'Close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export { LEAGUE_TIERS };
