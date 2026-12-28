import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './ui/App';
import BootBoundary from './ui/BootBoundary';
import './styles/tokens.css';
import './styles/base.css';
import './styles/menu.css';
import './styles/hud.css';
import './styles/touch.css';
import './styles/slot.css';
import './styles/tables.css';
import './styles/tables-4b.css';
import './styles/arcade.css';
import './styles/phase3.css';
import './styles/online.css';
import './styles/progression.css';
import './styles/phase7.css';
import './styles/bonus.css';
import './styles/meta.css';
import './styles/social.css';
import './styles/polish.css';
import './styles/p12.css';
import './styles/phase18.css';
import './styles/phase19.css';
import './styles/phase20.css';
import './styles/phase21.css';
import './styles/phase22.css';
import './styles/phase23.css';
import './styles/phase24.css';
import './styles/phase32.css';
import './styles/phase46.css';
import './styles/phase46b.css';
import './styles/phase46c.css';
import './styles/phase46d.css';
import './styles/phase46e.css';
import './styles/turf.css';
import './styles/poker3d.css';
import './styles/lot25.css';
import './styles/lot26.css';
import './styles/lot27.css';
import './styles/lot28.css';
import './styles/lot29.css';
import './styles/lot30.css';
import './styles/lot31.css';
import './styles/lot32.css';
import './styles/lot33.css';
import './styles/lot37.css';
import './styles/lot38.css';
import './styles/lot40.css';
import './styles/lot55.css';
import { registerSW } from './pwa/registerSW';
import { installMapHotkey } from './ui/mapHotkey';
import { installMobileHarden } from './ui/mobile/mobileHarden';

// Lot 21 — un fichier (chunk) manquant hors rendu React affiche le panneau lisible,
// jamais un écran noir. Le panneau est fourni par le filet inline de index.html.
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const raw = event.reason as { message?: unknown } | string | undefined;
    const text = typeof raw === 'string' ? raw : String(raw?.message ?? '');
    if (/Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError/i.test(text)) {
      (window as unknown as { __royaleBootFail?: (kind: string, detail: string) => void }).__royaleBootFail?.(
        'runtime',
        'Un fichier de l’application n’a pas pu être chargé (mise à jour en cours ou connexion interrompue). Recharge la page.',
      );
    }
  });
}

registerSW();
installMapHotkey();
installMobileHarden();

const container = document.getElementById('root');
if (!container) {
  (window as unknown as { __royaleBootFail?: (kind: string, detail: string) => void }).__royaleBootFail?.(
    'runtime',
    'La page est incomplète : l’élément d’affichage du casino est introuvable.',
  );
  throw new Error('Élément #root introuvable');
}

try {
  createRoot(container).render(
    <StrictMode>
      <BootBoundary>
        <App />
      </BootBoundary>
    </StrictMode>,
  );
} catch (err) {
  console.error('Royale boot failed', err);
  (window as unknown as { __royaleBootFail?: (kind: string, detail: string) => void }).__royaleBootFail?.(
    'runtime',
    'Le casino n’a pas pu démarrer (erreur JavaScript au chargement).',
  );
  throw err;
}
