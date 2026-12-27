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

export type PokerHudMode = 'solo' | 'online';

export function pokerHudAnchors(view: 'top' | 'seat', aspect: number, mode: PokerHudMode = 'solo'): PokerHudAnchors {
  if (mode === 'online') {
    // Lot 12 — table entre amis : le bandeau de résultat reste sous la barre du haut,
    // le panneau de main en bas à droite ; sur mobile, panneau compact en bas à droite.
    const compact = aspect < 1.5;
    if (compact) return { compact, panel: { x: 0.72, y: 0.915 }, result: { x: 0.5, y: 0.25 } };
    return { compact: false, panel: { x: 0.86, y: 0.8 }, result: { x: 0.5, y: 0.22 } };
  }
  // Lot 52 — téléphone (portrait étroit ou paysage bas) : panneau et résultat restent
  // au-dessus du dock, sans recouvrir les cartes du joueur (cadrage compact de la caméra).
  const compact = aspect < 0.9 || aspect > 1.9;
  if (compact) {
    const landscape = aspect > 1.9;
    if (landscape) {
      return view === 'top'
        ? { compact, panel: { x: 0.84, y: 0.5 }, result: { x: 0.5, y: 0.3 } }
        : { compact, panel: { x: 0.84, y: 0.5 }, result: { x: 0.5, y: 0.3 } };
    }
    return view === 'top'
      ? { compact, panel: { x: 0.5, y: 0.607 }, result: { x: 0.5, y: 0.3 } }
      : { compact, panel: { x: 0.5, y: 0.729 }, result: { x: 0.5, y: 0.795 } };
  }
  return { compact: false, panel: { x: 0.84, y: 0.7 }, result: { x: 0.5, y: 0.77 } };
}
