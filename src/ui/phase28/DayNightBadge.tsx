import { useEffect, useState } from 'react';
import { dayMomentAt, type DayMoment } from '../../games/phase28/dayNight';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

/**
 * Phase 28 — indicateur discret du cycle jour/nuit du casino (6 min par jour).
 * Le moteur 3D applique le même cycle aux lumières des salles.
 */
export default function DayNightBadge() {
  const lang = usePolish((s) => s.lang);
  const [moment, setMoment] = useState<DayMoment>(() => dayMomentAt(Date.now()));
  useEffect(() => {
    const id = window.setInterval(() => setMoment(dayMomentAt(Date.now())), 5000);
    return () => window.clearInterval(id);
  }, []);
  const icon = moment.phase === 'night' ? '🌙' : moment.phase === 'day' ? '☀️' : moment.phase === 'dawn' ? '🌅' : '🌇';
  return (
    <div className="p28-daynight-badge" data-day-phase={moment.phase} aria-live="off" title={L(lang, 'Cycle jour/nuit du casino (6 min)', 'Casino day/night cycle (6 min)')}>
      <span aria-hidden="true">{icon}</span> {L(lang, moment.labelFr, moment.labelEn)}
      <span className="p28-daynight-badge__crowd">· {L(lang, 'affluence', 'crowd')} {Math.round(moment.crowd * 100)} %</span>
    </div>
  );
}
