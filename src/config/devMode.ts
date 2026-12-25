/**
 * Lot 31 — drapeau de mise au point. Le paramètre d'URL `?dev=1` (ou `?dev=true`)
 * révèle les entrées, titres et boutons de développement / test. Sans ce drapeau,
 * un joueur ne voit que les fonctions réelles.
 */
export function isDevMode(search?: string): boolean {
  const raw = search ?? (typeof window !== 'undefined' ? window.location.search : '');
  try {
    const value = new URLSearchParams(raw).get('dev');
    return value === '1' || value === 'true';
  } catch {
    return false;
  }
}
