/**
 * Lot 11 — ancres à l'écran du panneau de main et du bandeau de résultat du poker.
 * Le panneau et le bandeau sont placés hors des cartes du joueur et des cinq cartes
 * du tableau, en vue de dessus comme en vue au siège, sur bureau et sur mobile.
 */
export interface PokerHudPoint {
  x: number;
  y: number;
}

export interface PokerHudAnchors {
  /** Vrai sur écran étroit (mobile portrait) : panneau compact. */
  compact: boolean;
  panel: PokerHudPoint;
  result: PokerHudPoint;
}

export function pokerHudAnchors(view: 'top' | 'seat', aspect: number): PokerHudAnchors {
  const compact = aspect < 0.9;
  if (compact) {
    return view === 'top'
      ? { compact, panel: { x: 0.5, y: 0.672 }, result: { x: 0.5, y: 0.736 } }
      : { compact, panel: { x: 0.5, y: 0.729 }, result: { x: 0.5, y: 0.795 } };
  }
  return { compact: false, panel: { x: 0.84, y: 0.7 }, result: { x: 0.5, y: 0.77 } };
}
