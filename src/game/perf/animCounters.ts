/**
 * Phase 47 (lot 8) — compteurs des animations actives, mis à jour à chaque image par
 * les systèmes concernés. Lus dans la console (`window.__royaleAnims`) pour vérifier
 * qu'aucune animation ne tourne dans une salle masquée ou après la sortie d'une table.
 * Aucun effet sur le jeu.
 */
export interface AnimCounters {
  /** Marcheurs de la salle affichée animés à l'image courante. */
  npcWalkers: number;
  /** Personnages debout/assis de la salle affichée animés à l'image courante. */
  npcSwayers: number;
  /** Personnages de table actifs (croupier, joueur de roulette, bots de poker visibles). */
  tableChars: number;
}

export const animCounters: AnimCounters = {
  npcWalkers: 0,
  npcSwayers: 0,
  tableChars: 0,
};

declare global {
  interface Window {
    __royaleAnims?: AnimCounters;
  }
}

if (typeof window !== 'undefined') {
  window.__royaleAnims = animCounters;
}
