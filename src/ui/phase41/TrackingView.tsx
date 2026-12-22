import { useMemo, useState } from 'react';
import { useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import {
  PHASE41_ACHIEVEMENTS,
  PHASE41_DAILY_MISSIONS,
  PHASE41_WEEKLY_MISSIONS,
} from '../../progression/catalog';
import { achievementContext, missionClaimed, missionProgress } from '../../progression/engine';
import { useActiveProfile } from '../../progression/profileStore';
import { claimMissionAction } from '../../progression/actions';
import { useCareerStore } from '../../games/phase20/careerStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

/**
 * Phase 41 — écran de suivi clair : nouveaux succès (tournoi en direct +
 * événements), missions quotidiennes et hebdomadaires dédiées, progression en
 * direct et récompenses RC / XP.
 */
export default function TrackingView() {
  const lang = usePolish((s) => s.lang);
  const profile = useActiveProfile();
  const balance = useBankBalance();
  // Abonnement aux métriques de carrière pour rafraîchir le contexte des succès.
  const careerTick = useCareerStore((s) => s.metrics.liveTournamentsPlayed + s.metrics.liveTournamentHands + s.metrics.eventBonusesClaimed + s.metrics.eventExclusivesClaimed);
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const ctx = useMemo(
    () => achievementContext(profile, balance),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile, balance, careerTick],
  );

  const unlockedCount = PHASE41_ACHIEVEMENTS.filter((a) => profile.achievements[a.id]).length;
  const dailyDone = PHASE41_DAILY_MISSIONS.filter((m) => missionProgress(profile, m) >= m.target).length;
  const weeklyDone = PHASE41_WEEKLY_MISSIONS.filter((m) => missionProgress(profile, m) >= m.target).length;

  const claim = async (id: string, name: string, reward: number) => {
    setBusy(id);
    setFeedback(null);
    try {
      const res = await claimMissionAction(id);
      if (res.ok) setFeedback(L(lang, `Mission « ${name} » réclamée : +${formatChips(reward)} RC crédités !`, `Mission “${name}” claimed: +${formatChips(reward)} RC credited!`));
      else if (res.error) setFeedback(L(lang, res.error, res.error));
    } finally {
      setBusy(null);
    }
  };

  const renderMission = (m: (typeof PHASE41_DAILY_MISSIONS)[number]) => {
    const prog = missionProgress(profile, m);
    const claimed = missionClaimed(profile, m);
    const done = prog >= m.target;
    return (
      <li key={m.id} className={`p41-mission${claimed ? ' is-claimed' : done ? ' is-done' : ''}`} data-testid={`p41-mission-${m.id}`}>
        <span className="p41-mission__icon" aria-hidden="true">{m.icon}</span>
        <div className="p41-mission__info">
          <strong>{L(lang, m.name, m.name)}</strong>
          <small>{L(lang, m.description, m.description)}</small>
          <div className="p41-progress"><span style={{ width: `${Math.min(100, Math.round((prog / m.target) * 100))}%` }} /></div>
          <small>{Math.min(prog, m.target)} / {m.target} · +{m.reward} RC · +{m.xp} XP</small>
        </div>
        {claimed ? (
          <span className="p41-mission__done">✓ {L(lang, 'Réclamée', 'Claimed')}</span>
        ) : (
          <button
            type="button"
            className={`btn ${done ? 'btn--gold' : 'btn--ghost'} p41-action`}
            data-testid={`p41-claim-${m.id}`}
            disabled={!done || busy === m.id}
            onClick={() => void claim(m.id, m.name, m.reward)}
          >
            {done ? (busy === m.id ? '…' : L(lang, 'Réclamer', 'Claim')) : L(lang, 'En cours', 'In progress')}
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="p41-view p41-tracking" data-testid="p41-tracking">
      <section className="p41-track-head">
        <div>
          <p className="p41-eyebrow">{L(lang, 'Suivi Phase 41', 'Phase 41 tracking')}</p>
          <h3 className="p41-title">{L(lang, 'Succès & missions Tournoi / Événements', 'Tournament / Events achievements & missions')}</h3>
          <p className="p41-text">
            {L(lang,
              'Tout ce qui est ajouté cette phase, au même endroit : succès permanents, missions quotidiennes et hebdomadaires avec récompenses en Royal Chips. Les compteurs se mettent à jour en direct.',
              'Everything added this phase in one place: permanent achievements, daily and weekly missions with Royal Chips rewards. Counters update live.')}
          </p>
        </div>
        <div className="p41-track-stats">
          <div><span>{L(lang, 'Succès P41', 'P41 achievements')}</span><strong data-testid="p41-track-ach">{unlockedCount} / {PHASE41_ACHIEVEMENTS.length}</strong></div>
          <div><span>{L(lang, 'Missions du jour', 'Daily missions')}</span><strong>{dailyDone} / {PHASE41_DAILY_MISSIONS.length}</strong></div>
          <div><span>{L(lang, 'Missions de la semaine', 'Weekly missions')}</span><strong>{weeklyDone} / {PHASE41_WEEKLY_MISSIONS.length}</strong></div>
        </div>
      </section>

      {feedback && <p className="p41-notice" role="status" data-testid="p41-track-feedback">{feedback}</p>}

      <section className="p41-track-section">
        <h4>🏆 {L(lang, 'Succès — Tournoi en direct & événements', 'Achievements — Live tournament & events')}</h4>
        <ul className="p41-ach-list" data-testid="p41-achievements">
          {PHASE41_ACHIEVEMENTS.map((a) => {
            const p = a.progress(ctx);
            const unlocked = !!profile.achievements[a.id];
            return (
              <li key={a.id} className={`p41-ach${unlocked ? ' is-unlocked' : ''}`} data-testid={`p41-ach-${a.id}`}>
                <span className="p41-ach__icon" aria-hidden="true">{a.icon}</span>
                <div className="p41-ach__info">
                  <strong>{a.name} {unlocked && <em className="p41-badge p41-badge--live">✓ {L(lang, 'Débloqué', 'Unlocked')}</em>}</strong>
                  <small>{a.description}</small>
                  <div className="p41-progress"><span style={{ width: `${Math.min(100, Math.round((p.value / p.target) * 100))}%` }} /></div>
                  <small>{p.value} / {p.target} · +{a.xp} XP · +{a.reward ?? 0} RC</small>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="p41-track-section">
        <h4>📜 {L(lang, 'Missions quotidiennes', 'Daily missions')} <small>· {L(lang, 'remises à zéro chaque jour', 'reset every day')}</small></h4>
        <ul className="p41-missions">{PHASE41_DAILY_MISSIONS.map(renderMission)}</ul>
      </section>

      <section className="p41-track-section">
        <h4>🗓️ {L(lang, 'Missions hebdomadaires', 'Weekly missions')} <small>· {L(lang, 'remises à zéro le lundi', 'reset on Monday')}</small></h4>
        <ul className="p41-missions">{PHASE41_WEEKLY_MISSIONS.map(renderMission)}</ul>
      </section>
      <p className="p41-hint">
        {L(lang, 'Les nouveaux succès et missions apparaissent aussi dans Profil → Succès et Missions. Récompenses versées sur le solde Royal Chips.', 'The new achievements and missions also appear in Profile → Achievements and Missions. Rewards are paid to your Royal Chips balance.')}
        {' '}{L(lang, 'Solde', 'Balance')} : {formatChips(balance)} RC.
      </p>
    </div>
  );
}
