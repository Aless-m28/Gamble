import { useEffect, useState } from 'react';
import { GRAND_SOIR_BANNER_FR, grandSoirMood, isGrandSoir, nextGrandSoirText } from '../../games/phase29/grandSoir';

/** Phase 29 — bandeau du Grand Soir (visible dès que l'événement est actif). */
export default function GrandSoirBanner() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 5000);
    return () => window.clearInterval(id);
  }, []);
  void tick;
  const active = isGrandSoir();
  const mood = grandSoirMood();
  return (
    <div className={`p29-soir${active ? ' is-active' : ''}`} data-testid="grand-soir-banner" role="status" aria-live="polite" style={{ borderColor: mood.accent }}>
      <span aria-hidden="true">{active ? '🎉' : '🌙'}</span>
      {active ? GRAND_SOIR_BANNER_FR : `LE GRAND SOIR · ${nextGrandSoirText()}`}
    </div>
  );
}
