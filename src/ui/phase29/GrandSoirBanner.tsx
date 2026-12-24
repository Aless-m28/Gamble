import { useEffect, useState } from 'react';
import {
  GRAND_SOIR_BANNER_EN,
  GRAND_SOIR_BANNER_FR,
  grandSoirMood,
  isGrandSoir,
  nextGrandSoirText,
  nextGrandSoirTextEn,
} from '../../games/phase29/grandSoir';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

/** Phase 29 — bandeau du Grand Soir (visible dès que l'événement est actif).
 *  Lot 25 — libellés traduits en mode EN. */
export default function GrandSoirBanner() {
  const lang = usePolish((s) => s.lang);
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
      {active
        ? L(lang, GRAND_SOIR_BANNER_FR, GRAND_SOIR_BANNER_EN)
        : L(lang, `LE GRAND SOIR · ${nextGrandSoirText()}`, `THE GRAND SOIR · ${nextGrandSoirTextEn()}`)}
    </div>
  );
}
