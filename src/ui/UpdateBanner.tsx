import { useEffect, useState } from 'react';
import { applyUpdate, getPwaState, subscribePwa } from '../pwa/registerSW';
import { L } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

/**
 * Phase 40 — bannière « Une nouvelle version est disponible — Recharger ».
 * Affichée dès qu'une version plus récente est publiée (version.json) ou
 * qu'un service worker attend ; le bouton recharge vers la nouvelle version.
 */
export default function UpdateBanner() {
  const lang = usePolish((s) => s.lang);
  const [state, setState] = useState(() => getPwaState());
  useEffect(() => subscribePwa(() => setState(getPwaState())), []);
  if (!state.updateAvailable) return null;
  return (
    <div className="update-banner" role="status" aria-live="polite" data-testid="update-banner">
      <span className="update-banner__dot" aria-hidden="true" />
      <span>{L(lang, 'Une nouvelle version est disponible.', 'A new version is available.')}</span>
      <button
        type="button"
        className="update-banner__reload"
        data-testid="update-reload"
        onClick={() => applyUpdate()}
      >
        {L(lang, 'Recharger', 'Reload')}
      </button>
    </div>
  );
}
