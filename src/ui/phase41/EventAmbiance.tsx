import { useEffect, useState } from 'react';
import { primaryActive } from '../../games/phase41/events41';
import { useNow } from './useNow';

/**
 * Phase 41 — décor et ambiance de salle liés à l'événement saisonnier actif.
 * Le thème est posé sur <html data-p41-event="…"> (styles CSS dédiés : halo,
 * guirlandes, projecteurs) et un calque décoratif non interactif est rendu
 * au-dessus de la scène 3D, sous le HUD.
 */
export default function EventAmbiance() {
  const now = useNow(5000);
  const active = primaryActive(now);
  const theme = active?.def.theme ?? null;
  const eventId = active?.def.id ?? null;
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const root = document.documentElement;
    if (theme) root.dataset.p41Event = theme;
    else delete root.dataset.p41Event;
    return () => {
      delete root.dataset.p41Event;
    };
  }, [theme]);

  if (!mounted) return null;
  return (
    <div
      className={`p41-ambiance${theme ? ` p41-ambiance--${theme}` : ''}`}
      data-testid="p41-ambiance"
      data-event={eventId ?? 'none'}
      data-theme={theme ?? 'none'}
      aria-hidden="true"
    >
      {theme && (
        <>
          <span className="p41-ambiance__glow" />
          <span className="p41-ambiance__garland" />
          <span className="p41-ambiance__beam p41-ambiance__beam--a" />
          <span className="p41-ambiance__beam p41-ambiance__beam--b" />
        </>
      )}
    </div>
  );
}
