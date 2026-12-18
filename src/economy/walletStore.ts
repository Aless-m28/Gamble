import { create } from 'zustand';
import { GAME_INFO } from '../config/settings';

/**
 * Portefeuille virtuel. Source de vérité côté client pour l'instant ;
 * en Phase 5 (multijoueur), le solde fera autorité sur le serveur.
 */
export interface WalletState {
  balance: number;
  currency: string;
  totalWon: number;
  totalLost: number;
}

export const useWallet = create<WalletState>(() => ({
  balance: GAME_INFO.startingChips,
  currency: GAME_INFO.currency,
  totalWon: 0,
  totalLost: 0,
}));

const formatter = new Intl.NumberFormat('fr-FR');

export function formatChips(value: number): string {
  return formatter.format(Math.round(value));
}
