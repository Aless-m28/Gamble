import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './ui/App';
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
import { registerSW } from './pwa/registerSW';

registerSW();

const container = document.getElementById('root');
if (!container) throw new Error('Élément #root introuvable');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
