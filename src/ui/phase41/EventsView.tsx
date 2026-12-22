import { useEffect, useState } from 'react';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { dayKey } from '../../progression/catalog';
import {
  EVENTS_41,
  eventCalendar,
  formatEventCountdown,
  formatEventRange,
  formatEventStart,
  nextEventOccurrence,
  type EventOccurrence,
  type SeasonalEventDef,
} from '../../games/phase41/events41';
import { useEvents41Store } from '../../games/phase41/events41Store';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { useNow } from './useNow';

function eventName(lang: 'fr' | 'en', def: SeasonalEventDef): string {
  return L(lang, def.name.fr, def.name.en);
}

function eventTagline(lang: 'fr' | 'en', def: SeasonalEventDef): string {
  return L(lang, def.tagline.fr, def.tagline.en);
}

function eventDescription(lang: 'fr' | 'en', def: SeasonalEventDef): string {
  return L(lang, def.description.fr, def.description.en);
}

function goalLabel(lang: 'fr' | 'en', def: SeasonalEventDef): string {
  return L(lang, def.goal.fr, def.goal.en);
}

function errorText(lang: 'fr' | 'en', code: string | null): string | null {
  if (!code) return null;
  switch (code) {
    case 'no-event': return L(lang, 'Aucun événement actif en ce moment.', 'No event is active right now.');
    case 'already-claimed': return L(lang, 'Déjà réclamé aujourd’hui (ou déjà obtenu pour cet événement).', 'Already claimed today (or already earned for this event).');
    case 'not-complete': return L(lang, 'Objectif pas encore terminé.', 'Goal not complete yet.');
    default: return null;
  }
}

function scheduleText(lang: 'fr' | 'en', def: SeasonalEventDef): string {
  const s = def.schedule;
  if (s.kind === 'annual') {
    const start = new Date(2026, s.month - 1, s.day);
    const end = new Date(2026, s.month - 1, s.day + s.durationDays - 1);
    const fmt = (d: Date, l: 'fr' | 'en') => new Intl.DateTimeFormat(l === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short' }).format(d);
    return L(lang, `Chaque année du ${fmt(start, 'fr')} au ${fmt(end, 'fr')} (${s.durationDays} jours)`, `Every year, ${fmt(start, 'en')} to ${fmt(end, 'en')} (${s.durationDays} days)`);
  }
  if (s.kind === 'weekly') {
    const daysFr = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    const daysEn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const endHour = (s.startHour + s.durationHours) % 24;
    const days = s.durationHours >= 24 ? Math.round(s.durationHours / 24) : 0;
    const fr = days > 0
      ? `Chaque semaine : ${daysFr[s.weekday]} ${s.startHour} h → ${daysFr[(s.weekday + days) % 7]} ${endHour} h`
      : `Chaque semaine : ${daysFr[s.weekday]} ${s.startHour} h → ${endHour} h`;
    const en = days > 0
      ? `Every week: ${daysEn[s.weekday]} ${s.startHour}:00 → ${daysEn[(s.weekday + days) % 7]} ${endHour}:00`
      : `Every week: ${daysEn[s.weekday]} ${s.startHour}:00 → ${endHour}:00`;
    return L(lang, fr, en);
  }
  return L(lang, 'Dates spéciales', 'Special dates');
}

function NextCard({ occ, now, lang }: { occ: EventOccurrence | null; now: number; lang: 'fr' | 'en' }) {
  if (!occ) return null;
  return (
    <section className="p41-next-event" data-testid="p41-next-event">
      <div className="p41-next-event__head">
        <span className="p41-next-event__icon" aria-hidden="true">{occ.def.icon}</span>
        <div>
          <p className="p41-eyebrow">{L(lang, 'Prochain événement', 'Next event')}</p>
          <h4>{eventName(lang, occ.def)}</h4>
          <p className="p41-next-event__dates">{formatEventRange(occ, lang)}</p>
        </div>
        <div className="p41-next-event__timer">
          <span>{L(lang, 'Dans', 'In')}</span>
          <strong>{formatEventCountdown(occ.start - now)}</strong>
        </div>
      </div>
      <p className="p41-text">{eventTagline(lang, occ.def)}</p>
      <div className="p41-chips">
        <span className="p41-badge">🎁 {L(lang, `Bonus ${formatChips(occ.def.bonusRc)} RC / jour`, `${formatChips(occ.def.bonusRc)} RC daily bonus`)}</span>
        <span className="p41-badge">⚡ {L(lang, `XP ×${occ.def.xpMultiplier}`, `XP ×${occ.def.xpMultiplier}`)}</span>
        <span className="p41-badge">🏆 {L(lang, `Prix tournoi ×${occ.def.prizeMultiplier}`, `Tournament prizes ×${occ.def.prizeMultiplier}`)}</span>
        <span className="p41-badge">{occ.def.reward.badge} {L(lang, `Exclusif : ${occ.def.reward.titleFr} + ${formatChips(occ.def.reward.rc)} RC`, `Exclusive: ${occ.def.reward.titleEn} + ${formatChips(occ.def.reward.rc)} RC`)}</span>
      </div>
      <p className="p41-hint">{scheduleText(lang, occ.def)} · {L(lang, 'Début', 'Starts')} {formatEventStart(occ.start, lang)}</p>
    </section>
  );
}

export default function EventsView() {
  const lang = usePolish((s) => s.lang);
  const now = useNow(1000);
  const progress = useEvents41Store((s) => s.progress);
  const bonusDays = useEvents41Store((s) => s.bonusDays);
  const exclusives = useEvents41Store((s) => s.exclusives);
  const badges = useEvents41Store((s) => s.badges);
  const bonusClaims = useEvents41Store((s) => s.bonusClaims);
  const bonusRcTotal = useEvents41Store((s) => s.bonusRcTotal);
  const notice = useEvents41Store((s) => s.notice);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    audio.unlock();
  }, []);

  const entries = eventCalendar(now);
  const activeEntry = entries.find((e) => e.active) ?? null;
  const nextOcc = nextEventOccurrence(now);
  const active = activeEntry?.def ?? null;
  const occ = activeEntry?.current ?? null;
  const key = occ?.key ?? '';
  const prog = key ? progress[key] ?? 0 : 0;
  const claimedExclusive = key ? !!exclusives[key] : false;
  const today = dayKey(now);
  const bonusClaimedToday = active ? bonusDays[active.id] === today : false;

  const claimBonus = () => {
    setFeedback(null);
    const res = useEvents41Store.getState().claimBonus(Date.now());
    if (res.ok && res.rc) setFeedback(L(lang, `+${formatChips(res.rc)} RC crédités sur votre solde !`, `+${formatChips(res.rc)} RC credited to your balance!`));
  };
  const claimExclusive = () => {
    setFeedback(null);
    const res = useEvents41Store.getState().claimExclusive(Date.now());
    if (res.ok && res.rc) setFeedback(L(lang, `Récompense exclusive « ${res.title} » : +${formatChips(res.rc)} RC crédités !`, `Exclusive reward “${res.title}”: +${formatChips(res.rc)} RC credited!`));
  };

  return (
    <div className="p41-view p41-events">
      {active && occ ? (
        <section className="p41-event-hero" style={{ ['--p41-accent' as string]: active.accent }} data-testid="p41-active-event" data-event={active.id}>
          <div className="p41-event-hero__top">
            <span className="p41-event-hero__icon" aria-hidden="true">{active.icon}</span>
            <div>
              <p className="p41-eyebrow">{L(lang, 'Événement en cours', 'Event in progress')} · <span className="p41-live-dot">{L(lang, 'EN DIRECT', 'LIVE')}</span></p>
              <h3 className="p41-title">{eventName(lang, active)}</h3>
              <p className="p41-event-hero__dates" data-testid="p41-active-dates">{formatEventRange(occ, lang)}</p>
            </div>
            <div className="p41-event-hero__timer">
              <span>{L(lang, 'Se termine dans', 'Ends in')}</span>
              <strong>{formatEventCountdown(occ.end - now)}</strong>
            </div>
          </div>
          <p className="p41-event-hero__tagline">{eventTagline(lang, active)}</p>
          <p className="p41-text">{eventDescription(lang, active)}</p>

          <div className="p41-event-bonuses">
            <div className="p41-bonus">
              <span className="p41-bonus__label">🎁 {L(lang, 'Bonus quotidien', 'Daily bonus')}</span>
              <strong>{formatChips(active.bonusRc)} RC</strong>
              <button
                type="button"
                className={`btn ${bonusClaimedToday ? 'btn--ghost' : 'btn--gold'} p41-action`}
                data-testid="p41-claim-bonus"
                disabled={bonusClaimedToday}
                onClick={claimBonus}
              >
                {bonusClaimedToday ? L(lang, '✓ Bonus du jour réclamé', '✓ Daily bonus claimed') : L(lang, `Réclamer ${formatChips(active.bonusRc)} RC`, `Claim ${formatChips(active.bonusRc)} RC`)}
              </button>
            </div>
            <div className="p41-bonus">
              <span className="p41-bonus__label">⚡ {L(lang, 'Multiplicateur XP', 'XP multiplier')}</span>
              <strong>×{active.xpMultiplier}</strong>
              <span className="p41-hint">{L(lang, 'Pendant l’événement (plafonné ×2)', 'During the event (capped at ×2)')}</span>
            </div>
            <div className="p41-bonus">
              <span className="p41-bonus__label">🏆 {L(lang, 'Prix du tournoi en direct', 'Live tournament prizes')}</span>
              <strong>×{active.prizeMultiplier}</strong>
              <span className="p41-hint">{L(lang, 'Appliqué à la dotation du prochain tournoi', 'Applied to the next tournament prize pool')}</span>
            </div>
          </div>

          <div className="p41-goal" data-testid="p41-event-goal">
            <div className="p41-goal__head">
              <span><strong>{L(lang, 'Objectif exclusif', 'Exclusive goal')}</strong> · {goalLabel(lang, active)}</span>
              <span>{Math.min(prog, active.goal.target)} / {active.goal.target}</span>
            </div>
            <div className="p41-progress"><span style={{ width: `${Math.min(100, Math.round((prog / active.goal.target) * 100))}%` }} /></div>
            <div className="p41-goal__reward">
              <span>
                <span aria-hidden="true">{active.reward.badge}</span> {L(lang, `Récompense exclusive : « ${active.reward.titleFr} » + ${formatChips(active.reward.rc)} RC`, `Exclusive reward: “${active.reward.titleEn}” + ${formatChips(active.reward.rc)} RC`)}
              </span>
              <button
                type="button"
                className={`btn ${claimedExclusive ? 'btn--ghost' : 'btn--gold'} p41-action`}
                data-testid="p41-claim-exclusive"
                disabled={claimedExclusive || prog < active.goal.target}
                onClick={claimExclusive}
              >
                {claimedExclusive
                  ? L(lang, '✓ Récompense obtenue', '✓ Reward earned')
                  : prog >= active.goal.target
                    ? L(lang, `Réclamer +${formatChips(active.reward.rc)} RC`, `Claim +${formatChips(active.reward.rc)} RC`)
                    : L(lang, 'Objectif en cours', 'Goal in progress')}
              </button>
            </div>
            <p className="p41-hint">
              {L(lang, 'Décor & ambiance de salle modifiés (teinte de brume 3D, lumières et décor CSS) tant que l’événement est actif.', 'Room decor & ambiance changed (3D fog tint, lights and CSS decor) while the event is active.')}
            </p>
          </div>

          {(feedback || notice) && (
            <p className={`p41-notice${notice && !feedback ? ' p41-notice--warn' : ''}`} role="status" data-testid="p41-event-feedback">
              {feedback ?? errorText(lang, notice)}
            </p>
          )}
        </section>
      ) : (
        <section className="p41-event-hero p41-event-hero--quiet" data-testid="p41-no-event">
          <div className="p41-event-hero__top">
            <span className="p41-event-hero__icon" aria-hidden="true">🌙</span>
            <div>
              <p className="p41-eyebrow">{L(lang, 'Calendrier saisonnier', 'Seasonal calendar')}</p>
              <h3 className="p41-title">{L(lang, 'Aucun événement en cours', 'No event in progress')}</h3>
              <p className="p41-text">{L(lang, 'Le prochain événement arrive bientôt : consultez ses dates et ses bonus ci-dessous.', 'The next event is coming soon: check its dates and bonuses below.')}</p>
            </div>
          </div>
        </section>
      )}

      <NextCard occ={nextOcc} now={now} lang={lang} />

      <section className="p41-calendar">
        <h4>{L(lang, 'Calendrier des événements', 'Event calendar')}</h4>
        <ul data-testid="p41-calendar">
          {EVENTS_41.map((def) => {
            const entry = entries.find((e) => e.def.id === def.id);
            const current = entry?.current ?? null;
            const isActive = !!entry?.active;
            return (
              <li key={def.id} className={`p41-calendar__item${isActive ? ' is-active' : ''}`}>
                <span className="p41-calendar__icon" aria-hidden="true">{def.icon}</span>
                <div className="p41-calendar__info">
                  <strong>{eventName(lang, def)} {isActive && <em className="p41-badge p41-badge--live">{L(lang, 'En cours', 'Live')}</em>}</strong>
                  <span>{current ? formatEventRange(current, lang) : L(lang, 'Prochainement', 'Coming soon')}</span>
                  <small>{scheduleText(lang, def)}</small>
                </div>
                <div className="p41-calendar__meta">
                  <span>🎁 {formatChips(def.bonusRc)} RC/{L(lang, 'jour', 'day')}</span>
                  <span>🏆 ×{def.prizeMultiplier} · ⚡ ×{def.xpMultiplier}</span>
                  <span>{def.reward.badge} {L(lang, def.reward.titleFr, def.reward.titleEn)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="p41-badges">
        <h4>{L(lang, 'Mes récompenses exclusives', 'My exclusive rewards')} <small>· {bonusClaims} {L(lang, 'bonus réclamé(s)', 'bonus claimed')} · {formatChips(bonusRcTotal)} RC</small></h4>
        {badges.length === 0 ? (
          <p className="p41-hint">{L(lang, 'Terminez l’objectif d’un événement actif pour décrocher son badge exclusif et son titre.', 'Complete an active event goal to earn its exclusive badge and title.')}</p>
        ) : (
          <ul className="p41-badge-list" data-testid="p41-badges">
            {badges.slice().reverse().map((b) => (
              <li key={b.id}>
                <span aria-hidden="true">{b.badge}</span>
                <div>
                  <strong>{L(lang, b.titleFr, b.titleEn)}</strong>
                  <small>{L(lang, 'Récompense exclusive · ', 'Exclusive reward · ')}{formatEventRange({ start: b.at, end: b.at + 1 }, lang)}</small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
