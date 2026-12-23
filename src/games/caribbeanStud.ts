import type { Rng } from '../slots/rng';
import { compareHands, createPokerDeck, evaluateFive, type Card, type HandValue, type Rank } from './poker';

/**
 * Caribbean Stud Poker — moteur de règles pur (aucune dépendance au rendu).
 * Aucun accès au solde Royal Chips : chaque fonction de tour rend des ordres de
 * débit et de crédit que l'appelant applique à la banque (comme le Turf).
 *
 * --- Règles ---
 * - Ante obligatoire. Le joueur reçoit 5 cartes, le croupier 5 cartes dont la
 *   première est visible (`dealerUpcard`).
 * - Le joueur choisit : Relance (2× l'Ante, `CARIBBEAN_STUD_RAISE_FACTOR`) ou Abandon.
 * - Abandon : l'Ante est perdu.
 * - Le croupier se qualifie avec As-Roi ou mieux (carte haute As-Roi, ou toute
 *   paire ou mieux).
 * - Croupier non qualifié : l'Ante est payé 1:1 et la relance est rendue
 *   (aucun bonus de table, même avec une main forte).
 * - Croupier qualifié :
 *   - main du joueur plus forte : l'Ante paie 1:1 et la relance paie selon la
 *     table de paiement ; plus faible : l'Ante et la relance sont perdus ;
 *     égale : personne ne paie (Ante et relance rendus).
 * - Table de paiement de la relance (table standard complète) : deux paires 2:1,
 *   brelan 3:1, suite 4:1, couleur 5:1, full 7:1, carré 20:1, quinte flush 50:1,
 *   quinte flush royale 100:1, paire ou carte haute gagnante 1:1.
 *   Choix de table : la version réduite « couleur 5:1, full 7:1, carré 20:1,
 *   quinte flush 50:1, royale 100:1, sinon 1:1 » (sans palier pour deux
 *   paires, brelan ni suite) a été mesurée à ~83,6 % de RTP par Ante sur
 *   100 000 donnes, très loin des ~95 % attendus. Les paliers standard
 *   deux paires 2:1, brelan 3:1 et suite 4:1 sont donc rétablis : c'est la
 *   table de paiement US standard de Caribbean Stud Poker.
 * - RTP théorique avec la stratégie simple ci-dessous : avantage maison de
 *   5,225 % de l'Ante, soit un RTP de 94,775 % par Ante (97,445 % du total misé
 *   Ante + relance, « risque joueur » de 2,555 %), conforme à l'ordre de
 *   grandeur attendu (~95 %).
 * - Stratégie de relance (règle simple du Wizard of Odds, à 0,001 point de la
 *   stratégie parfaite) : relancer avec une paire ou mieux ; se coucher en
 *   dessous d'As-Roi ; avec As-Roi sans paire, relancer si la carte visible du
 *   croupier (2 à Dame) reprend l'un des rangs du joueur, ou si elle est un As
 *   ou un Roi et que le joueur tient une Dame ou un Valet, ou si elle ne
 *   reprend aucun rang du joueur, que le joueur tient une Dame et que cette
 *   carte est plus basse que la 4e carte du joueur (rang le plus haut).
 */

export type { Card };

export const CARIBBEAN_STUD_RAISE_FACTOR = 2;

/** Table de paiement standard de la relance (multiplicateurs de gain hors mise). */
export const CARIBBEAN_STUD_PAYTABLE = {
  twoPair: 2,
  threeOfAKind: 3,
  straight: 4,
  flush: 5,
  fullHouse: 7,
  fourOfAKind: 20,
  straightFlush: 50,
  royalFlush: 100,
} as const;

const RANK_ORDER: Readonly<Record<Rank, number>> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

/** Multiplicateur de gain de la relance pour une main gagnante (1:1 par défaut). */
export function caribbeanStudRaiseMultiplier(value: HandValue): number {
  switch (value.category) {
    case 9:
      return CARIBBEAN_STUD_PAYTABLE.royalFlush;
    case 8:
      return CARIBBEAN_STUD_PAYTABLE.straightFlush;
    case 7:
      return CARIBBEAN_STUD_PAYTABLE.fourOfAKind;
    case 6:
      return CARIBBEAN_STUD_PAYTABLE.fullHouse;
    case 5:
      return CARIBBEAN_STUD_PAYTABLE.flush;
    case 4:
      return CARIBBEAN_STUD_PAYTABLE.straight;
    case 3:
      return CARIBBEAN_STUD_PAYTABLE.threeOfAKind;
    case 2:
      return CARIBBEAN_STUD_PAYTABLE.twoPair;
    default:
      return 1;
  }
}

/** Le croupier se qualifie avec As-Roi ou mieux (carte haute As-Roi incluse, ou toute paire+). */
export function dealerQualifiesCaribbeanStud(value: HandValue): boolean {
  if (value.category >= 1) return true;
  return (value.tiebreak[0] ?? 0) === 14 && (value.tiebreak[1] ?? 0) >= 13;
}

/** Stratégie simple de relance (voir l'en-tête du module). */
export function shouldRaiseCaribbeanStud(playerValue: HandValue, dealerUpcard: Card): boolean {
  // Paire ou mieux : toujours relancer.
  if (playerValue.category >= 1) return true;
  // Carte haute : il faut au moins As-Roi pour envisager la relance.
  const ranks = playerValue.tiebreak;
  if ((ranks[0] ?? 0) !== 14 || (ranks[1] ?? 0) !== 13) return false;

  const up = RANK_ORDER[dealerUpcard.rank];
  const matches = ranks.includes(up);
  // 1. Carte visible de 2 à Dame reprise dans la main du joueur.
  if (up >= 2 && up <= 12 && matches) return true;
  // 2. Carte visible As ou Roi avec une Dame ou un Valet en main.
  if (up >= 13 && (ranks[2] ?? 0) >= 11) return true;
  // 3. Carte visible sans correspondance, le joueur tient une Dame et la carte
  //    visible est plus basse que la 4e carte du joueur (rang le plus haut).
  return !matches && (ranks[2] ?? 0) === 12 && up < (ranks[3] ?? 0);
}

export interface CaribbeanStudDeal {
  /** Sabot mélangé de 52 cartes (les cartes distribuées sont les 10 premières). */
  deck: Card[];
  playerCards: Card[];
  dealerCards: Card[];
}

/** Distribue 5 cartes au joueur puis 5 au croupier (la 1re carte du croupier est visible). */
export function dealCaribbeanStud(rng: Rng): CaribbeanStudDeal {
  const deck = createPokerDeck(rng);
  const playerCards = deck.slice(0, 5);
  const dealerCards = deck.slice(5, 10);
  return { deck, playerCards, dealerCards };
}

export type CaribbeanStudAction = 'raise' | 'fold';

export interface CaribbeanStudBets {
  ante: number;
  /** Relance ; par défaut 2× l'Ante. */
  raise?: number;
}

export interface CaribbeanStudSettlement {
  action: CaribbeanStudAction;
  qualified: boolean;
  /** Résultat global de la main. */
  result: 'win' | 'lose' | 'push' | 'fold';
  anteOutcome: 'win' | 'lose' | 'push' | 'fold';
  raiseOutcome: 'win' | 'lose' | 'push' | 'none';
  /** Multiplicateur de gain de la relance (0 si la relance n'est pas payée). */
  raiseMultiplier: number;
  /** Montant de l'Ante. */
  ante: number;
  /** Relance engagée (0 en cas d'Abandon). */
  raise: number;
  /** Total des mises engagées (Ante seul en cas d'Abandon). */
  wagered: number;
  /** Somme totale rendue au joueur (mises rendues + gains). */
  returned: number;
  /** Profit net du joueur (returned - wagered). */
  net: number;
}

/** Règlement pur d'une main terminée du Caribbean Stud Poker. */
export function settleCaribbeanStud(
  action: CaribbeanStudAction,
  playerCards: readonly Card[],
  dealerCards: readonly Card[],
  bets: CaribbeanStudBets,
): CaribbeanStudSettlement {
  if (playerCards.length !== 5) throw new Error('settleCaribbeanStud attend 5 cartes du joueur');
  if (dealerCards.length !== 5) throw new Error('settleCaribbeanStud attend 5 cartes du croupier');
  const playerValue = evaluateFive(playerCards);
  const dealerValue = evaluateFive(dealerCards);
  const qualified = dealerQualifiesCaribbeanStud(dealerValue);
  const ante = bets.ante;
  const raise = action === 'raise' ? (bets.raise ?? ante * CARIBBEAN_STUD_RAISE_FACTOR) : 0;
  const wagered = ante + raise;

  let anteOutcome: CaribbeanStudSettlement['anteOutcome'];
  let raiseOutcome: CaribbeanStudSettlement['raiseOutcome'];
  let result: CaribbeanStudSettlement['result'];
  let raiseMultiplier = 0;
  let returned = 0;

  if (action === 'fold') {
    // Abandon : l'Ante est perdu, aucune relance n'est mise.
    anteOutcome = 'fold';
    raiseOutcome = 'none';
    result = 'fold';
  } else if (!qualified) {
    // Croupier non qualifié : Ante payé 1:1, relance rendue.
    anteOutcome = 'win';
    raiseOutcome = 'push';
    result = 'win';
    returned = ante * 2 + raise;
  } else {
    const cmp = compareHands(playerValue, dealerValue);
    if (cmp > 0) {
      // Main gagnante : Ante 1:1 et relance sur la table de paiement.
      anteOutcome = 'win';
      raiseOutcome = 'win';
      result = 'win';
      raiseMultiplier = caribbeanStudRaiseMultiplier(playerValue);
      returned = ante * 2 + raise * (1 + raiseMultiplier);
    } else if (cmp === 0) {
      // Main égale : personne ne paie.
      anteOutcome = 'push';
      raiseOutcome = 'push';
      result = 'push';
      returned = ante + raise;
    } else {
      anteOutcome = 'lose';
      raiseOutcome = 'lose';
      result = 'lose';
    }
  }

  return {
    action,
    qualified,
    result,
    anteOutcome,
    raiseOutcome,
    raiseMultiplier,
    ante,
    raise,
    wagered,
    returned,
    net: returned - wagered,
  };
}

/* ------------------------------------------------------------------ */
/* Tour de jeu : ordres de débit / crédit et miroir de solde           */
/* ------------------------------------------------------------------ */

/** Ordre de mouvement de solde que le moteur rend à l'appelant (banque Royal Chips). */
export type CaribbeanStudOrder =
  | { kind: 'debit'; amount: number; reason: 'ante' | 'raise'; label: string }
  | { kind: 'credit'; amount: number; reason: 'payout'; label: string };

export type CaribbeanStudError = 'mise-invalide' | 'solde-insuffisant' | 'action-impossible';

/** État d'une main en cours. `balance` est le miroir du solde RC pour validation. */
export interface CaribbeanStudState {
  deck: Card[];
  playerCards: Card[];
  /** Les 5 cartes du croupier ; seule `dealerUpcard` est visible avant le règlement. */
  dealerCards: Card[];
  dealerUpcard: Card;
  playerValue: HandValue;
  dealerValue: HandValue;
  ante: number;
  /** Relance engagée (0 tant que le joueur n'a pas relancé). */
  raise: number;
  /** Miroir du solde RC de l'appelant, mis à jour par les ordres émis. */
  balance: number;
  stage: 'decision' | 'settled';
  action: CaribbeanStudAction | null;
  settlement: CaribbeanStudSettlement | null;
}

export type CaribbeanStudStartResult =
  | { ok: true; state: CaribbeanStudState; orders: CaribbeanStudOrder[] }
  | { ok: false; error: CaribbeanStudError };

export type CaribbeanStudActionResult =
  | { ok: true; state: CaribbeanStudState; orders: CaribbeanStudOrder[] }
  | { ok: false; error: CaribbeanStudError };

/**
 * Démarre une main : valide l'Ante sur le solde fourni, distribue les cartes et
 * rend l'ordre de débit de l'Ante. Le solde réel n'est jamais touché ici.
 */
export function startCaribbeanStudRound(
  rng: Rng,
  options: { ante: number; balance: number },
): CaribbeanStudStartResult {
  const { ante, balance } = options;
  if (!Number.isInteger(ante) || ante < 1) return { ok: false, error: 'mise-invalide' };
  if (!Number.isFinite(balance) || balance < 0) return { ok: false, error: 'mise-invalide' };
  if (balance < ante) return { ok: false, error: 'solde-insuffisant' };

  const { deck, playerCards, dealerCards } = dealCaribbeanStud(rng);
  const state: CaribbeanStudState = {
    deck,
    playerCards,
    dealerCards,
    dealerUpcard: dealerCards[0] as Card,
    playerValue: evaluateFive(playerCards),
    dealerValue: evaluateFive(dealerCards),
    ante,
    raise: 0,
    balance: balance - ante,
    stage: 'decision',
    action: null,
    settlement: null,
  };
  const orders: CaribbeanStudOrder[] = [
    { kind: 'debit', amount: ante, reason: 'ante', label: 'Caribbean Stud · Ante' },
  ];
  return { ok: true, state, orders };
}

/**
 * Relance du joueur (2× l'Ante) : refuse si le solde ne couvre pas la relance
 * (`solde-insuffisant`, état inchangé). Sinon débite la relance, règle la main
 * et crédite le retour éventuel.
 */
export function raiseCaribbeanStud(state: CaribbeanStudState): CaribbeanStudActionResult {
  if (state.stage !== 'decision') return { ok: false, error: 'action-impossible' };
  const raise = state.ante * CARIBBEAN_STUD_RAISE_FACTOR;
  if (state.balance < raise) return { ok: false, error: 'solde-insuffisant' };

  const settlement = settleCaribbeanStud('raise', state.playerCards, state.dealerCards, {
    ante: state.ante,
    raise,
  });
  const orders: CaribbeanStudOrder[] = [
    { kind: 'debit', amount: raise, reason: 'raise', label: 'Caribbean Stud · relance' },
  ];
  if (settlement.returned > 0) {
    orders.push({ kind: 'credit', amount: settlement.returned, reason: 'payout', label: 'Caribbean Stud · gains' });
  }
  const next: CaribbeanStudState = {
    ...state,
    raise,
    balance: state.balance - raise + settlement.returned,
    stage: 'settled',
    action: 'raise',
    settlement,
  };
  return { ok: true, state: next, orders };
}

/** Abandon du joueur : l'Ante déjà débité est perdu, aucun ordre n'est émis. */
export function foldCaribbeanStud(state: CaribbeanStudState): CaribbeanStudActionResult {
  if (state.stage !== 'decision') return { ok: false, error: 'action-impossible' };
  const settlement = settleCaribbeanStud('fold', state.playerCards, state.dealerCards, { ante: state.ante });
  const next: CaribbeanStudState = {
    ...state,
    stage: 'settled',
    action: 'fold',
    settlement,
  };
  return { ok: true, state: next, orders: [] };
}

export type CaribbeanStudDecision = (
  playerValue: HandValue,
  playerCards: readonly Card[],
  dealerUpcard: Card,
) => CaribbeanStudAction;

export interface CaribbeanStudRound {
  playerCards: Card[];
  dealerCards: Card[];
  playerValue: HandValue;
  dealerValue: HandValue;
  qualified: boolean;
  action: CaribbeanStudAction;
  settlement: CaribbeanStudSettlement;
  /** Ordres émis pendant la main (débit de l'Ante, relance éventuelle, gains). */
  orders: CaribbeanStudOrder[];
}

/**
 * Joue une main complète pour la simulation : distribution, décision
 * (stratégie simple par défaut) et règlement, en passant par les fonctions de
 * tour (les ordres sont donc émis). Le solde de simulation couvre toujours
 * l'Ante et la relance.
 */
export function playCaribbeanStud(
  rng: Rng,
  options: { ante?: number; decision?: CaribbeanStudDecision } = {},
): CaribbeanStudRound {
  const ante = options.ante ?? 1;
  const decision: CaribbeanStudDecision =
    options.decision ?? ((value, _cards, upcard) => (shouldRaiseCaribbeanStud(value, upcard) ? 'raise' : 'fold'));
  const started = startCaribbeanStudRound(rng, { ante, balance: ante * (1 + CARIBBEAN_STUD_RAISE_FACTOR) });
  if (!started.ok) throw new Error(`playCaribbeanStud : mise refusée (${started.error})`);
  const first = started.state;
  const action = decision(first.playerValue, first.playerCards, first.dealerUpcard);
  const resolved = action === 'raise' ? raiseCaribbeanStud(first) : foldCaribbeanStud(first);
  if (!resolved.ok) throw new Error(`playCaribbeanStud : action refusée (${resolved.error})`);
  const settlement = resolved.state.settlement as CaribbeanStudSettlement;
  return {
    playerCards: first.playerCards,
    dealerCards: first.dealerCards,
    playerValue: first.playerValue,
    dealerValue: first.dealerValue,
    qualified: settlement.qualified,
    action,
    settlement,
    orders: [...started.orders, ...resolved.orders],
  };
}

export interface CaribbeanStudRtpResult {
  /** RTP en pourcentage par unité d'Ante : 100 + net / total des Antes (≈94,8 %). */
  rtpPerAnte: number;
  /** RTP en pourcentage sur le total misé (Ante + relances) : ≈97,4 %. */
  rtp: number;
  hands: number;
  raises: number;
  folds: number;
  totalAnte: number;
  totalWagered: number;
  totalReturned: number;
  totalNet: number;
}

/** Simulation RTP avec la stratégie simple, sur `hands` mains (100 000 par défaut). */
export function measureCaribbeanStudRtp(rng: Rng, hands = 100_000): CaribbeanStudRtpResult {
  let raises = 0;
  let folds = 0;
  let totalAnte = 0;
  let totalWagered = 0;
  let totalReturned = 0;
  let totalNet = 0;
  for (let i = 0; i < hands; i++) {
    const round = playCaribbeanStud(rng);
    totalAnte += round.settlement.ante;
    totalWagered += round.settlement.wagered;
    totalReturned += round.settlement.returned;
    totalNet += round.settlement.net;
    if (round.action === 'raise') raises++;
    else folds++;
  }
  return {
    rtpPerAnte: totalAnte > 0 ? 100 + (totalNet / totalAnte) * 100 : 0,
    rtp: totalWagered > 0 ? (totalReturned / totalWagered) * 100 : 0,
    hands,
    raises,
    folds,
    totalAnte,
    totalWagered,
    totalReturned,
    totalNet,
  };
}
