/**
 * Phase 18 — Documentation des probabilités et du RTP (taux de retour joueur)
 * de chaque jeu, en monnaie virtuelle uniquement. Les valeurs sont vérifiées
 * par la simulation statistique de src/games/__tests__/phase18.statistics.test.ts.
 */
export interface RtpInfo {
  fr: string;
  en: string;
}

/** RTP documenté, affiché dans les règles et l'interface de chaque jeu. */
export const GAME_RTP: Readonly<Record<string, RtpInfo>> = {
  roulette: {
    fr: 'RTP 97,30 % (roue européenne à un seul zéro, 37 cases équiprobables à 1/37 ; tous les paiements ont la même marge de 1/37).',
    en: 'RTP 97.30% (single-zero European wheel, 37 equally likely pockets at 1/37; every payout has the same 1/37 house edge).',
  },
  blackjack: {
    fr: 'RTP ≈ 99,5 % avec la stratégie de base optimale (≈ 97,1 % avec la stratégie simple utilisée par les tests). Blackjack naturel 3:2, assurance 2:1.',
    en: 'RTP ≈ 99.5% with optimal basic strategy (≈ 97.1% with the simple strategy used by the tests). Natural blackjack 3:2, insurance 2:1.',
  },
  baccarat: {
    fr: 'RTP affichés sur 6 jeux : Joueur 98,76 %, Banque 98,94 % (commission 5 %), Égalité 85,64 % (paiement 8:1) ; les mises Joueur et Banque sont rendues en cas d’égalité.',
    en: 'Displayed RTP on 6 decks: Player 98.76%, Banker 98.94% (5% commission), Tie 85.64% (8:1 payout); Player and Banker bets push on a tie.',
  },
  poker: {
    fr: 'Cash game sans marge du casino (RTP 100 % hors choix des joueurs). Sit & Go : 5 inscriptions de 500 RC pour 2 000 RC de prix, soit un retour moyen de 80 % pour un joueur moyen.',
    en: 'Cash game with no house edge (100% RTP before player choices). Sit & Go: five 500 RC entries for a 2,000 RC prize, an average 80% return for an average player.',
  },
  craps: {
    fr: 'RTP Pass Line 98,59 % (7/11 au come-out gagne 1:1, 2/3/12 perd, le point doit être répété avant un 7), Don’t Pass 98,64 % (12 annule), Odds 100 % (cotes réelles), Place 6/8 98,48 %. Dés équilibrés, résultat honnête.',
    en: 'RTP Pass Line 98.59% (7/11 on the come-out wins 1:1, 2/3/12 loses, the point must repeat before a 7), Don’t Pass 98.64% (12 pushes), Odds 100% (true odds), Place 6/8 98.48%. Fair dice, honest result.',
  },
  wheel: {
    fr: 'Rue de 38 secteurs équiprobables (0 et 00 inclus) : RTP 94,7 % sur toutes les mises.',
    en: '38 equally likely segments (0 and 00 included): 94.7% RTP on every bet.',
  },
  sicbo: {
    fr: 'RTP ≈ 97,2 % sur Petit/Grand, 81 à 85 % sur les sommes, 86,1 % sur Brelan tous, 83,8 % sur Brelan précis, 81,5 % sur Paire précise, 92,1 % sur Simple numéro.',
    en: 'RTP ≈ 97.2% on Small/Big, 81–85% on sums, 86.1% on Any triple, 83.8% on Specific triple, 81.5% on Specific pair, 92.1% on Single number.',
  },
  keno: {
    fr: 'RTP de 55 % à 90 % selon le nombre de numéros cochés (75 % à 1 numéro, 90,2 % à 3, 69,2 % à 8, 74,2 % à 9, 64,6 % à 10).',
    en: 'RTP from 55% to 90% depending on picks (75% with 1 number, 90.2% with 3, 69.2% with 8, 74.2% with 9, 64.6% with 10).',
  },
  lottery: {
    fr: 'RTP 50,4 % : 3 numéros → 500 RC, 4 numéros → 25 000 RC, 5 numéros → 9 000 000 RC pour un billet de 20 RC.',
    en: '50.4% RTP: 3 numbers → 500 RC, 4 numbers → 25,000 RC, 5 numbers → 9,000,000 RC for a 20 RC ticket.',
  },
  highcard: {
    fr: 'RTP 99,3 % : une carte chacun, égalité remboursée, victoire payée 1:1.',
    en: '99.3% RTP: one card each, tie pushes, win pays 1:1.',
  },
  videoPoker: {
    fr: 'RTP ≈ 96,8 % avec la stratégie de base (99,54 % avec la stratégie optimale) sur une table Jacks or Better 9/6.',
    en: 'RTP ≈ 96.8% with basic strategy (99.54% with optimal strategy) on a 9/6 Jacks or Better paytable.',
  },
  slots: {
    fr: 'RTP de 91,9 % à 97,6 % selon la machine (lignes + jackpot progressif de départ).',
    en: 'RTP from 91.9% to 97.6% depending on the machine (lines + seeded progressive jackpot).',
  },
  astralCascade: {
    fr: 'RTP ≈ 94,5 % (cascades et multiplicateurs ×1 → ×8 inclus).',
    en: 'RTP ≈ 94.5% (cascades and ×1 → ×8 multipliers included).',
  },
  astralBonus: {
    fr: 'RTP 94,8 % (relances gratuites incluses).',
    en: 'RTP 94.8% (free respins included).',
  },
  rouletteFr: {
    fr: 'RTP 98,65 % sur les chances simples avec La Partage ; En Prison : ≈ 98,65 % avec deux tours de prison.',
    en: 'RTP 98.65% on even-money bets with La Partage; En Prison: ≈ 98.65% with two prison spins.',
  },
  doubleExposure: {
    fr: 'RTP ≈ 92,2 % (blackjack naturel du joueur payé 1:1, les deux cartes du croupier visibles).',
    en: 'RTP ≈ 92.2% (player natural blackjack pays 1:1, both dealer cards visible).',
  },
  baccaratBanque: {
    fr: 'RTP ≈ 99,0 % sur Joueur, ≈ 98,9 % sur Banque (commission 5 %), ≈ 83,9 % sur Égalité.',
    en: 'RTP ≈ 99.0% on Player, ≈ 98.9% on Banker (5% commission), ≈ 83.9% on Tie.',
  },
  war: {
    fr: 'RTP ≈ 100,0 % avec la bataille en cas d’égalité, 99,3 % en égalité simple.',
    en: 'RTP ≈ 100.0% with war on ties, 99.3% with simple ties.',
  },
  krakenDice: {
    fr: 'RTP ≈ 97,2 % (Tentacule), 97,2 % (Kraken), 92,6 % (Tempête), 97,2 % (Trésor).',
    en: 'RTP ≈ 97.2% (Tentacle), 97.2% (Kraken), 92.6% (Storm), 97.2% (Treasure).',
  },
  precision: {
    fr: 'Jeu d’adresse : le RTP dépend de la précision du joueur (aucun tirage caché).',
    en: 'Skill game: RTP depends on player accuracy (no hidden draw).',
  },
  rouletteAnnounced: {
    fr: 'RTP 97,30 % (36/37) sur toutes les mises annoncées (voisins du zéro, tiers, orphelins, voisins en pleine piste).',
    en: 'RTP 97.30% (36/37) on every call bet (neighbours of zero, thirds, orphans, full-track neighbours).',
  },
  multiVideoPoker: {
    fr: 'RTP ≈ 96,8 % avec la stratégie de base (99,54 % optimal) sur table Jacks or Better 9/6 multi-mains.',
    en: 'RTP ≈ 96.8% with basic strategy (99.54% optimal) on a multi-hand 9/6 Jacks or Better paytable.',
  },
};

/** Ligne de RTP prête à afficher dans les règles d’un jeu. */
export function rtpLine(key: string, lang: 'fr' | 'en'): string {
  const info = GAME_RTP[key];
  if (!info) return '';
  return lang === 'en' ? info.en : info.fr;
}

/** RTP numérique de référence (fraction de la mise) pour les tests et l’affichage. */
export const GAME_RTP_VALUES: Readonly<Record<string, number>> = {
  roulette: 36 / 37,
  baccaratPlayer: 0.9876,
  baccaratBanker: 0.9894,
  baccaratTie: 0.8564,
  crapsPass: 0.9859,
  crapsDontPass: 0.9864,
  crapsOdds: 1,
  wheel: 36 / 38,
  kenoSpread: 0.902,
  lottery: 0.5,
  highcard: 0.993,
  videoPoker: 0.9677,
  slotsMin: 0.92,
  astralCascade: 0.945,
  astralBonus: 0.9479,
  rouletteFr: 36.5 / 37,
  doubleExposure: 0.922,
  war: 0.9997,
  krakenMin: 0.9259,
  rouletteAnnounced: 36 / 37,
  multiVideoPoker: 0.9677,
};

/** Clé RTP pour un jeu arcade (Phase 4c). */
export function arcadeRtpKey(kind: string): string {
  if (kind === 'wheel') return 'wheel';
  if (kind === 'highcard') return 'highcard';
  if (kind === 'sicbo') return 'sicbo';
  if (kind === 'keno') return 'keno';
  if (kind === 'lottery') return 'lottery';
  if (kind === 'barstop' || kind === 'target') return 'precision';
  return '';
}
