/** Clé de persistance du choix de vue (3D sur la table ou fenêtre 2D). */
export const TABLE_VIEW_KEY = 'royale-casino:v2:table-view';
/** Largeur minimale (px) pour la vue 3D : en dessous, la fenêtre 2D sert de secours. */
export const TABLE_VIEW_MIN_WIDTH = 760;

/** Choisit la vue de table : option enregistrée, sinon 3D sur écran large et 2D sur petit écran. */
export function preferredTableView(stored: string | null, width: number): '3d' | '2d' {
  if (stored === '2d' || stored === '3d') return stored;
  return width < TABLE_VIEW_MIN_WIDTH ? '2d' : '3d';
}

export function readTableViewPreference(): '3d' | '2d' {
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(TABLE_VIEW_KEY);
  } catch {
    stored = null;
  }
  return preferredTableView(stored, window.innerWidth);
}

export function saveTableViewPreference(view: '3d' | '2d'): void {
  try {
    window.localStorage.setItem(TABLE_VIEW_KEY, view);
  } catch {
    // Stockage indisponible : le choix reste valable pour la session.
  }
}
