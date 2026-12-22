import { Component, type ErrorInfo, type ReactNode } from 'react';
import { L } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

interface BootBoundaryProps {
  children: ReactNode;
}

interface BootBoundaryState {
  error: Error | null;
}

/**
 * Phase 40 — filet de sécurité React : si un chunk JavaScript manque ou si le
 * rendu échoue, on affiche un message lisible avec bouton de rechargement au
 * lieu d'un écran noir.
 */
export default class BootBoundary extends Component<BootBoundaryProps, BootBoundaryState> {
  state: BootBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BootBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error('[Royale] Erreur de rendu au démarrage', error, info);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    const lang = usePolish.getState().lang;
    return (
      <div className="fatal-error" role="alert" data-testid="boot-boundary-error">
        <div className="fatal-error__card">
          <h2>{L(lang, 'Le casino n’a pas pu s’afficher', 'The casino could not be displayed')}</h2>
          <p>
            {L(lang,
              'Un fichier de l’application n’a pas pu être chargé (connexion interrompue ou mise à jour en cours). Rechargez la page pour récupérer la dernière version.',
              'An application file could not be loaded (connection lost or update in progress). Reload the page to get the latest version.')}
          </p>
          <button type="button" className="btn btn--gold" onClick={() => window.location.reload()}>
            {L(lang, 'Recharger la page', 'Reload the page')}
          </button>
        </div>
      </div>
    );
  }
}
