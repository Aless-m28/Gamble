import { useEffect, useState } from 'react';
import { formatChips, useWallet } from '../../economy/walletStore';
import { CHALLENGES_RULES, dailyChallenge, msUntilMidnight } from '../../games/challenges';
import { claimDailyChallenge } from '../../games/challengeActions';
import { useChallengesStore } from '../../games/challengeStore';
import { audio } from '../../audio';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

function countdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Panneau du défi du jour : progression, récompense, réclamation et compte à rebours. */
export default function ChallengesPanel() {
  const lang = usePolish((s) => s.lang);
  const state = useChallengesStore((s) => s.state);
  const now = useChallengesStore((s) => s.now);
  const variant = useChallengesStore((s) => s.variant);
  const balance = useWallet((s) => s.balance);
  const [claimedNow, setClaimedNow] = useState<number | null>(null);

  useEffect(() => {
    useChallengesStore.getState().tick();
    const id = window.setInterval(() => useChallengesStore.getState().tick(), 1000);
    return () => window.clearInterval(id);
  }, []);

  const at = now;
  const def = dailyChallenge(at, variant);
  const progress = Math.max(0, Math.min(def.target, state.progress));
  const complete = progress >= def.target;
  const claimed = state.claimed;
  const pct = Math.round((progress / def.target) * 100);
  const remaining = countdown(msUntilMidnight(at));

  const claim = () => {
    audio.unlock();
    const reward = claimDailyChallenge();
    if (reward > 0) setClaimedNow(reward);
  };

  return (
    <div className="ch">
      <div className="ch__head">
        <span className="ch__badge">{L(lang, 'Défi du jour', 'Daily challenge')}</span>
        <span className="ch__clock" title={L(lang, 'Temps restant avant le prochain défi', 'Time left before the next challenge')}>
          {L(lang, 'Nouveau défi dans', 'New challenge in')} <strong>{remaining}</strong>
        </span>
      </div>

      <h3 className="ch__title">{msg(lang, def.title)}</h3>

      <div className="ch__progress" role="progressbar" aria-valuemin={0} aria-valuemax={def.target} aria-valuenow={progress} aria-label={L(lang, 'Progression du défi', 'Challenge progress')}>
        <span className="ch__progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="ch__meta">
        {L(lang, 'Progression :', 'Progress:')} <strong>{formatChips(progress)}</strong> / {formatChips(def.target)}
        <span className="ch__reward">
          {L(lang, 'Récompense :', 'Reward:')} <strong>+{formatChips(def.reward)} RC</strong>
        </span>
      </p>

      {claimed ? (
        <p className="ch__done" role="status">
          ✔ {L(lang, `Défi réclamé · +${formatChips(def.reward)} Royal Chips crédités. Revenez demain pour un nouveau défi.`, `Challenge claimed · +${formatChips(def.reward)} Royal Chips credited. Come back tomorrow for a new challenge.`)}
        </p>
      ) : complete ? (
        <div className="ch__claim">
          <button type="button" className="table-btn table-btn--primary ch__claim-btn" onClick={claim}>
            {L(lang, `Réclamer +${formatChips(def.reward)} RC`, `Claim +${formatChips(def.reward)} RC`)}
          </button>
          {claimedNow !== null && (
            <p className="ch__done" role="status">
              +{formatChips(claimedNow)} {L(lang, `Royal Chips crédités · solde ${formatChips(balance)} RC`, `Royal Chips credited · balance ${formatChips(balance)} RC`)}
            </p>
          )}
        </div>
      ) : (
        <p className="ch__hint">
          {L(
            lang,
            `Objectif en cours : ${pct} % — le défi se remplit automatiquement en jouant. La récompense sera créditée en Royal Chips.`,
            `Current progress: ${pct}% — the challenge fills up automatically as you play. The reward is paid in Royal Chips.`,
          )}
        </p>
      )}

      <p className="ch__rules">{msg(lang, CHALLENGES_RULES)}</p>
    </div>
  );
}
