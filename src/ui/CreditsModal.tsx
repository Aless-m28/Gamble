import { GAME_INFO } from '../config/settings';
import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';
import { L, msg } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

export default function CreditsModal() {
  const lang = usePolish((s) => s.lang);
  const close = () => {
    const store = useGameStore.getState();
    if (store.screen === 'playing') getCurrentGame()?.closePanelAndResume();
    else store.closePanel();
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="credits-title">
      <div className="modal__card">
        <p className="modal__eyebrow">{L(lang, 'À propos', 'About')}</p>
        <h2 id="credits-title" className="modal__title">
          {L(lang, 'Crédits', 'Credits')}
        </h2>
        <div className="modal__rule" aria-hidden="true" />
        <p className="modal__text">{msg(lang, GAME_INFO.creditsBody)}</p>
        <dl className="modal__facts">
          <div>
            <dt>{L(lang, 'Monnaie', 'Currency')}</dt>
            <dd>{GAME_INFO.currency} {L(lang, '(virtuelle)', '(virtual)')}</dd>
          </div>
          <div>
            <dt>{L(lang, 'Solde de départ', 'Starting balance')}</dt>
            <dd>{GAME_INFO.startingChips.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} Royal Chips</dd>
          </div>
          <div>
            <dt>Technologies</dt>
            <dd>TypeScript · React · Three.js · Vite · Zustand · Vitest</dd>
          </div>
          <div>
            <dt>{L(lang, 'Modèles 3D', '3D models')}</dt>
            <dd>{L(lang, 'Générés par code en meshes et matériaux PBR, exportables en GLB', 'Generated in code as meshes and PBR materials, exportable as GLB')}</dd>
          </div>
        </dl>
        <p className="modal__note">
          {L(lang,
            'Le casino compte 21 salles reliées par l’Avenue Royale : hall, salle des machines à sous (machines jouables avec jackpot progressif et machine Cascades), blackjack (dont Baccarat Royal et Blackjack Switch), poker, roulette, craps, tournois, salon VIP, bar, espace social, Salon Astral, Taverne du Pirate, Salle Prestige, Cabaret d’Or (spectacle automatique, Keno et Sic Bo), le Belvédère (salle haute limite, 4 tables, débloquée au rang 3), le Studio (Grand Quiz du Royal), Les Enchères (vente aux enchères de lots uniques), Néon 80 (piste de danse et High Card), la Terrasse Vista (télescope et vue panoramique) et le Club High-Roller (salon privé, baccara et roulette). La Boutique du Royale vend décors, tenues, objets de table, thèmes, consommables et pièces de collection en Royal Chips virtuels. Aucun achat, aucun gain réel.',
            'The casino has 15 rooms linked by the Royal Avenue: hall, slot floor (playable machines with progressive jackpots), blackjack, poker, roulette, craps, tournaments, VIP lounge, bar, social lounge, Astral Lounge, Pirate Tavern, Prestige Room, Cabaret d’Or (automatic show, Keno and Sic Bo) and the Belvedere (high-limit room, 4 tables, unlocked at rank 3). No purchases, no real winnings.')}
        </p>
        <div className="modal__actions">
          <button type="button" className="btn btn--gold" onClick={close}>
            {L(lang, 'Fermer', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
