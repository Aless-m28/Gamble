import type { Rng } from '../slots/rng';
import type { Card, Rank, Suit } from './poker';

/**
 * Casino War — moteur de règles pur (aucune dépendance au rendu).
 * Aucun accès au solde Royal Chips : chaque fonction de tour rend des ordres de
 * débit et de crédit que l'appelant applique à la banque (comme le Turf).
 *
 * --- Règles ---
 * - Mise obligatoire (Ante), plus un pari d'égalité optionnel (voir plus bas).
 * - Sabot de 6 jeux (312 cartes, `CASINO_WAR_DECKS`), mélangé à chaque donne :
 *   c'est le sabot standard du Casino War. Avec ce sabot, les deux premières
 *   cartes sont égales dans 23 cas sur 311 (7,396 %).
 * - Une carte au joueur, une au croupier. La plus haute gagne 1:1 (As fort,
 *   les couleurs ne comptent pas). Plus basse : mise perdue.
 * - Égalité : le joueur choisit l'Abandon ou la Bataille.
 *   - Abandon : moitié de la mise récupérée (arrondie au RC inférieur si la
 *     mise est impaire), soit une perte de la moitié de la mise.
 *   - Bataille : le joueur ajoute une mise égale à l'Ante. Le croupier brûle
 *     3 cartes puis distribue une seconde carte à chacun. Si la carte du joueur
 *     est égale ou supérieure à celle du croupier, la relance est payée 1:1 et
 *     l'Ante est rendu (mise totale 2× Ante, retour 3× Ante, gain net +1 Ante).
 *     Si la carte du croupier est plus haute, les deux mises sont perdues.
 *     Règle standard sans bonus : une seconde égalité compte comme une
 *     victoire de la bataille (relance payée 1:1, Ante rendu). C'est cette
 *     règle qui donne l'avantage maison de 2,88 % sur la mise principale avec
 *     6 jeux : RTP 97,12 % en allant toujours à la bataille (stratégie
 *     optimale, car l'Abandon coûte 0,5 Ante contre environ 0,39 Ante pour la
 *     bataille dans le pire cas, et l'Abandon systématique donne 96,30 %).
 * - Pari d'égalité optionnel à 10:1 : il gagne si les deux premières cartes
 *   sont de même rang. Mise rendue + 10× la mise (retour 11×). Avec 6 jeux, la
 *   probabilité d'égalité est 23/311, soit un RTP théorique de 81,35 %
 *   (avantage maison de 18,65 %) : c'est un pari de démonstration, à ne pas
 *   confondre avec la mise principale. Il est suivi à part dans la mesure du
 *   RTP.
 */

export type { Card };

/** Nombre de jeux du sabot standard du Casino War. */
export const CASINO_WAR_DECKS = 6;
/** Gain du pari d'égalité (hors mise) : 10:1. */
export const CASINO_WAR_TIE_PAYOUT = 10;
/** Nombre maximal de jeux accepté pour un sabot (garde-fou). */
export const CASINO_WAR_MAX_DECKS = 8;

const RANKS: readonly Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS: readonly Suit[] = ['♠', '♥', '♦', '♣'];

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

/** Construit un sabot mélangé de `decks` jeux (6 par défaut, soit 312 cartes). */
export function createCasinoWarShoe(rng: Rng, decks: number = CASINO_WAR_DECKS): Card[] {
  if (!Number.isInteger(decks) || decks < 1 || decks > CASINO_WAR_MAX_DECKS) {
    throw new Error(`createCasinoWarShoe attend un nombre de jeux entre 1 et ${CASINO_WAR_MAX_DECKS}`);
  }
  const shoe: Card[] = [];
  for (let d = 0; d < decks; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) shoe.push({ rank, suit });
    }
  }
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    const tmp = shoe[i] as Card;
    shoe[i] = shoe[j] as Card;
    shoe[j] = tmp;
  }
  return shoe;
}

/** Compare deux cartes : 'win' si la carte du joueur est plus haute, 'lose' si plus basse, 'tie' si même rang. */
export function compareCasinoWarCards(player: Card, dealer: Card): 'win' | 'lose' | 'tie' {
  const p = RANK_ORDER[player.rank];
  const d = RANK_ORDER[dealer.rank];
  if (p > d) return 'win';
  if (p < d) return 'lose';
  return 'tie';
}

export type CasinoWarDecisionChoice = 'surrender' | 'war';

export interface CasinoWarSettlement {
  /** 'first' : décidée sur la première carte ; 'surrender' : abandon sur égalité ; 'war' : bataille. */
  path: 'first' | 'surrender' | 'war';
  /** Résultat de la première carte ('tie' en cas d'égalité). */
  firstResult: 'win' | 'lose' | 'tie';
  /** Issue de la bataille ('win' si la 2e carte du joueur est ≥ celle du croupier, 'none' sinon). */
  warResult: 'win' | 'lose' | 'none';
  /** Issue finale de la mise principale. */
  result: 'win' | 'lose' | 'surrender';
  ante: number;
  tieBet: number;
  tieBetWon: boolean;
  /** Mise de bataille ajoutée (égale à l'Ante, 0 sinon). */
  warBet: number;
  /** Total misé : mise principale (Ante + bataille) + pari d'égalité. */
  wagered: number;
  /** Total misé sur la mise principale (Ante + bataille). */
  mainWagered: number;
  /** Retour de la mise principale (mise rendue + gains). */
  mainReturned: number;
  /** Retour du pari d'égalité (mise rendue + 10:1, 0 si perdu). */
  tieBetReturned: number;
  /** Somme totale rendue au joueur. */
  returned: number;
  /** Profit net du joueur, pari d'égalité inclus (returned - wagered). */
  net: number;
  /** Profit net de la mise principale (mainReturned - mainWagered). */
  mainNet: number;
  /** Profit net du pari d'égalité (tieBetReturned - tieBet). */
  tieBetNet: number;
}

/**
 * Règlement pur d'une manche terminée.
 * - `playerCards` / `dealerCards` : 1 carte chacun pour 'none' ou 'surrender',
 *   2 cartes chacun pour 'war' (la seconde est la carte de bataille).
 * - `decision` vaut 'none' si les premières cartes diffèrent, 'surrender' ou
 *   'war' si elles sont égales.
 */
export function settleCasinoWar(
  playerCards: readonly Card[],
  dealerCards: readonly Card[],
  bets: { ante: number; tieBet?: number },
  decision: 'none' | 'surrender' | 'war',
): CasinoWarSettlement {
  if (playerCards.length < 1) throw new Error('settleCasinoWar attend une carte du joueur');
  if (dealerCards.length < 1) throw new Error('settleCasinoWar attend une carte du croupier');
  const ante = bets.ante;
  const tieBet = bets.tieBet ?? 0;
  const firstResult = compareCasinoWarCards(playerCards[0] as Card, dealerCards[0] as Card);
  const tieBetWon = tieBet > 0 && firstResult === 'tie';
  const tieBetReturned = tieBetWon ? tieBet * (1 + CASINO_WAR_TIE_PAYOUT) : 0;

  let path: CasinoWarSettlement['path'];
  let warResult: CasinoWarSettlement['warResult'] = 'none';
  let result: CasinoWarSettlement['result'];
  let warBet = 0;
  let mainReturned = 0;

  if (firstResult !== 'tie') {
    if (decision !== 'none') throw new Error('settleCasinoWar : aucune décision possible sans égalité');
    path = 'first';
    result = firstResult;
    mainReturned = firstResult === 'win' ? ante * 2 : 0;
  } else if (decision === 'surrender') {
    // Abandon : moitié de la mise récupérée (arrondie au RC inférieur).
    path = 'surrender';
    result = 'surrender';
    mainReturned = Math.floor(ante / 2);
  } else if (decision === 'war') {
    if (playerCards.length < 2 || dealerCards.length < 2) {
      throw new Error('settleCasinoWar attend une seconde carte chacun pour la bataille');
    }
    const secondResult = compareCasinoWarCards(playerCards[1] as Card, dealerCards[1] as Card);
    path = 'war';
    warBet = ante;
    // Égalité sur la seconde carte : la bataille est gagnante (règle standard sans bonus).
    warResult = secondResult === 'lose' ? 'lose' : 'win';
    if (warResult === 'win') {
      // Ante rendu (push) + relance payée 1:1 = 3× l'Ante.
      result = 'win';
      mainReturned = ante * 3;
    } else {
      result = 'lose';
      mainReturned = 0;
    }
  } else {
    throw new Error('settleCasinoWar : décision requise sur une égalité (surrender ou war)');
  }

  const mainWagered = ante + warBet;
  const wagered = mainWagered + tieBet;
  const returned = mainReturned + tieBetReturned;

  return {
    path,
    firstResult,
    warResult,
    result,
    ante,
    tieBet,
    tieBetWon,
    warBet,
    wagered,
    mainWagered,
    mainReturned,
    tieBetReturned,
    returned,
    net: returned - wagered,
    mainNet: mainReturned - mainWagered,
    tieBetNet: tieBetReturned - tieBet,
  };
}

/* ------------------------------------------------------------------ */
/* Tour de jeu : ordres de débit / crédit et miroir de solde           */
/* ------------------------------------------------------------------ */

/** Ordre de mouvement de solde que le moteur rend à l'appelant (banque Royal Chips). */
export type CasinoWarOrder =
  | { kind: 'debit'; amount: number; reason: 'ante' | 'tie-bet' | 'war'; label: string }
  | { kind: 'credit'; amount: number; reason: 'payout' | 'tie-bet'; label: string };

export type CasinoWarError = 'mise-invalide' | 'solde-insuffisant' | 'action-impossible';

/** État d'une manche. `balance` est le miroir du solde RC pour validation. */
export interface CasinoWarState {
  /** Cartes restantes du sabot après la donne initiale. */
  shoe: Card[];
  decks: number;
  ante: number;
  tieBet: number;
  /** Mise de bataille engagée (0 avant la bataille). */
  warBet: number;
  /** Miroir du solde RC de l'appelant, mis à jour par les ordres émis. */
  balance: number;
  /** 'tie' : égalité sur la première carte, décision attendue ; 'settled' : manche réglée. */
  stage: 'tie' | 'settled';
  playerCards: Card[];
  dealerCards: Card[];
  decision: 'none' | 'surrender' | 'war';
  settlement: CasinoWarSettlement | null;
}

export type CasinoWarStartResult =
  | { ok: true; state: CasinoWarState; orders: CasinoWarOrder[] }
  | { ok: false; error: CasinoWarError };

export type CasinoWarActionResult =
  | { ok: true; state: CasinoWarState; orders: CasinoWarOrder[] }
  | { ok: false; error: CasinoWarError };

/**
 * Mise au point (lot 30) : cartes forcées pour provoquer une égalité réelle ou
 * un résultat de bataille précis. Jamais exposé dans l'interface publique ;
 * uniquement lu depuis le paramètre d'URL `?war=` par le store du Cercle.
 */
export interface CasinoWarRig {
  /** Deux premières cartes forcées : joueur puis croupier. */
  first?: readonly [Card, Card];
  /** Secondes cartes forcées de la bataille (après 3 cartes brûlées). */
  war?: readonly [Card, Card];
}

/**
 * Lit le paramètre d'URL `?war=` : `tie` force une égalité (bataille au hasard),
 * `tie-win` force une égalité puis une bataille gagnée, `tie-lose` une égalité
 * puis une bataille perdue. Tout autre valeur est ignorée.
 */
export function warDebugRig(search: string): CasinoWarRig | null {
  const mode = (new URLSearchParams(search).get('war') ?? '').toLowerCase();
  if (!mode.startsWith('tie')) return null;
  const first: readonly [Card, Card] = [
    { rank: '8', suit: '♠' },
    { rank: '8', suit: '♥' },
  ];
  if (mode === 'tie-win') {
    return {
      first,
      war: [
        { rank: 'K', suit: '♣' },
        { rank: '5', suit: '♦' },
      ],
    };
  }
  if (mode === 'tie-lose') {
    return {
      first,
      war: [
        { rank: '5', suit: '♣' },
        { rank: 'K', suit: '♦' },
      ],
    };
  }
  if (mode === 'tie') return { first };
  return null;
}

/**
 * Démarre une manche : valide l'Ante et le pari d'égalité optionnel sur le solde
 * fourni, tire une carte à chacun depuis un sabot mélangé et rend les ordres de
 * débit. Si les cartes diffèrent, la manche est réglée tout de suite (crédit du
 * retour éventuel). En cas d'égalité, la manche attend l'Abandon ou la Bataille.
 */
export function startCasinoWarRound(
  rng: Rng,
  options: { ante: number; tieBet?: number; balance: number; decks?: number; rig?: CasinoWarRig },
): CasinoWarStartResult {
  const { ante, balance } = options;
  const tieBet = options.tieBet ?? 0;
  const decks = options.decks ?? CASINO_WAR_DECKS;
  if (!Number.isInteger(ante) || ante < 1) return { ok: false, error: 'mise-invalide' };
  if (!Number.isInteger(tieBet) || tieBet < 0) return { ok: false, error: 'mise-invalide' };
  if (!Number.isFinite(balance) || balance < 0) return { ok: false, error: 'mise-invalide' };
  if (!Number.isInteger(decks) || decks < 1 || decks > CASINO_WAR_MAX_DECKS) {
    return { ok: false, error: 'mise-invalide' };
  }
  if (balance < ante + tieBet) return { ok: false, error: 'solde-insuffisant' };

  const shoe = createCasinoWarShoe(rng, decks);
  const rig = options.rig;
  if (rig?.first && shoe.length >= 2) {
    shoe[0] = { ...rig.first[0] };
    shoe[1] = { ...rig.first[1] };
  }
  if (rig?.war && shoe.length >= 7) {
    // La bataille brûle shoe[2..4] puis tire shoe[5] (joueur) et shoe[6] (croupier).
    shoe[5] = { ...rig.war[0] };
    shoe[6] = { ...rig.war[1] };
  }
  const playerCard = shoe[0] as Card;
  const dealerCard = shoe[1] as Card;
  const remaining = shoe.slice(2);

  const orders: CasinoWarOrder[] = [
    { kind: 'debit', amount: ante, reason: 'ante', label: 'Casino War · mise' },
  ];
  if (tieBet > 0) {
    orders.push({ kind: 'debit', amount: tieBet, reason: 'tie-bet', label: 'Casino War · pari d’égalité' });
  }
  let mirror = balance - ante - tieBet;

  const base = {
    shoe: remaining,
    decks,
    ante,
    tieBet,
    warBet: 0,
    playerCards: [playerCard],
    dealerCards: [dealerCard],
  };

  if (compareCasinoWarCards(playerCard, dealerCard) !== 'tie') {
    const settlement = settleCasinoWar([playerCard], [dealerCard], { ante, tieBet }, 'none');
    if (settlement.mainReturned > 0) {
      orders.push({ kind: 'credit', amount: settlement.mainReturned, reason: 'payout', label: 'Casino War · gains' });
    }
    if (settlement.tieBetReturned > 0) {
      orders.push({ kind: 'credit', amount: settlement.tieBetReturned, reason: 'tie-bet', label: 'Casino War · pari d’égalité gagnant' });
    }
    mirror += settlement.returned;
    const state: CasinoWarState = {
      ...base,
      balance: mirror,
      stage: 'settled',
      decision: 'none',
      settlement,
    };
    return { ok: true, state, orders };
  }

  const state: CasinoWarState = {
    ...base,
    balance: mirror,
    stage: 'tie',
    decision: 'none',
    settlement: null,
  };
  return { ok: true, state, orders };
}

/**
 * Abandon sur égalité : rend la moitié de l'Ante (arrondie au RC inférieur) et
 * règle le pari d'égalité s'il est présent. Refusé hors d'une égalité en attente.
 */
export function surrenderCasinoWar(state: CasinoWarState): CasinoWarActionResult {
  if (state.stage !== 'tie') return { ok: false, error: 'action-impossible' };
  const settlement = settleCasinoWar(state.playerCards, state.dealerCards, { ante: state.ante, tieBet: state.tieBet }, 'surrender');
  const orders: CasinoWarOrder[] = [];
  if (settlement.mainReturned > 0) {
    orders.push({ kind: 'credit', amount: settlement.mainReturned, reason: 'payout', label: 'Casino War · abandon (moitié de la mise)' });
  }
  if (settlement.tieBetReturned > 0) {
    orders.push({ kind: 'credit', amount: settlement.tieBetReturned, reason: 'tie-bet', label: 'Casino War · pari d’égalité gagnant' });
  }
  const next: CasinoWarState = {
    ...state,
    balance: state.balance + settlement.returned,
    stage: 'settled',
    decision: 'surrender',
    settlement,
  };
  return { ok: true, state: next, orders };
}

/**
 * Bataille sur égalité : exige une mise égale à l'Ante sur le solde
 * (`solde-insuffisant` sinon, état inchangé). Brûle 3 cartes, tire une seconde
 * carte à chacun, débite la mise de bataille puis crédite le retour.
 */
export function goToWarCasinoWar(state: CasinoWarState): CasinoWarActionResult {
  if (state.stage !== 'tie') return { ok: false, error: 'action-impossible' };
  if (state.balance < state.ante) return { ok: false, error: 'solde-insuffisant' };
  if (state.shoe.length < 5) return { ok: false, error: 'action-impossible' };

  const remaining = state.shoe.slice();
  remaining.splice(0, 3); // trois cartes brûlées
  const playerSecond = remaining.shift() as Card;
  const dealerSecond = remaining.shift() as Card;
  const playerCards = [...state.playerCards, playerSecond];
  const dealerCards = [...state.dealerCards, dealerSecond];

  const settlement = settleCasinoWar(playerCards, dealerCards, { ante: state.ante, tieBet: state.tieBet }, 'war');
  const orders: CasinoWarOrder[] = [
    { kind: 'debit', amount: settlement.warBet, reason: 'war', label: 'Casino War · bataille' },
  ];
  if (settlement.mainReturned > 0) {
    orders.push({ kind: 'credit', amount: settlement.mainReturned, reason: 'payout', label: 'Casino War · gains' });
  }
  if (settlement.tieBetReturned > 0) {
    orders.push({ kind: 'credit', amount: settlement.tieBetReturned, reason: 'tie-bet', label: 'Casino War · pari d’égalité gagnant' });
  }
  const next: CasinoWarState = {
    ...state,
    shoe: remaining,
    warBet: settlement.warBet,
    playerCards,
    dealerCards,
    balance: state.balance - settlement.warBet + settlement.returned,
    stage: 'settled',
    decision: 'war',
    settlement,
  };
  return { ok: true, state: next, orders };
}

export type CasinoWarDecision = (state: CasinoWarState) => CasinoWarDecisionChoice;

export interface CasinoWarRound {
  playerCards: Card[];
  dealerCards: Card[];
  decision: 'none' | 'surrender' | 'war';
  settlement: CasinoWarSettlement;
  /** Ordres émis pendant la manche (mises, bataille éventuelle, gains). */
  orders: CasinoWarOrder[];
}

/**
 * Joue une manche complète pour la simulation : donne, décision sur égalité
 * (aller à la bataille par défaut : stratégie optimale) et règlement, en
 * passant par les fonctions de tour (les ordres sont donc émis). Le solde de
 * simulation couvre toujours l'Ante, la bataille et le pari d'égalité.
 */
export function playCasinoWar(
  rng: Rng,
  options: { ante?: number; tieBet?: number; decks?: number; decision?: CasinoWarDecision } = {},
): CasinoWarRound {
  const ante = options.ante ?? 1;
  const tieBet = options.tieBet ?? 0;
  const decks = options.decks ?? CASINO_WAR_DECKS;
  const decision: CasinoWarDecision = options.decision ?? (() => 'war');
  const started = startCasinoWarRound(rng, { ante, tieBet, decks, balance: ante * 2 + tieBet });
  if (!started.ok) throw new Error(`playCasinoWar : mise refusée (${started.error})`);
  const orders = [...started.orders];
  let final = started.state;
  if (final.stage === 'tie') {
    const choice = decision(final);
    const resolved = choice === 'surrender' ? surrenderCasinoWar(final) : goToWarCasinoWar(final);
    if (!resolved.ok) throw new Error(`playCasinoWar : action refusée (${resolved.error})`);
    orders.push(...resolved.orders);
    final = resolved.state;
  }
  return {
    playerCards: final.playerCards,
    dealerCards: final.dealerCards,
    decision: final.decision,
    settlement: final.settlement as CasinoWarSettlement,
    orders,
  };
}

export interface CasinoWarRtpResult {
  hands: number;
  /** RTP de la mise principale (Ante + bataille) en pourcentage : ≈97,1 % avec 6 jeux. */
  rtp: number;
  mainWagered: number;
  mainReturned: number;
  mainNet: number;
  /** Pari d'égalité optionnel (1 RC par main) : RTP ≈81,35 % (avantage maison 18,65 %). */
  tieBet: { wagered: number; returned: number; rtp: number; wins: number };
  firstTies: number;
  wars: number;
  warWins: number;
  warLosses: number;
  surrenders: number;
}

/**
 * Simulation du RTP sur `hands` manches (100 000 par défaut / 6 jeux).
 * La mise principale est mesurée seule, avec une mise de référence de 2 RC
 * (Ante = 2 RC) pour que la moitié rendue en cas d'Abandon soit entière ; le
 * pari d'égalité (1 RC par main par défaut) est mesuré à part pour documenter
 * son avantage maison.
 */
export function measureCasinoWarRtp(
  rng: Rng,
  hands = 100_000,
  options: { ante?: number; decks?: number; tieBet?: number; decision?: CasinoWarDecision } = {},
): CasinoWarRtpResult {
  const decks = options.decks ?? CASINO_WAR_DECKS;
  // Mise de référence 2 RC : la moitié rendue en cas d'Abandon est alors un RC entier.
  const ante = options.ante ?? 2;
  const tieBet = options.tieBet ?? 1;
  const decision = options.decision ?? (() => 'war' as const);
  let mainWagered = 0;
  let mainReturned = 0;
  let mainNet = 0;
  let tieWagered = 0;
  let tieReturned = 0;
  let tieWins = 0;
  let firstTies = 0;
  let wars = 0;
  let warWins = 0;
  let warLosses = 0;
  let surrenders = 0;
  for (let i = 0; i < hands; i++) {
    const round = playCasinoWar(rng, { ante, tieBet, decks, decision });
    const s = round.settlement;
    mainWagered += s.mainWagered;
    mainReturned += s.mainReturned;
    mainNet += s.mainNet;
    tieWagered += s.tieBet;
    tieReturned += s.tieBetReturned;
    if (s.tieBetWon) tieWins++;
    if (s.firstResult === 'tie') firstTies++;
    if (s.path === 'war') {
      wars++;
      if (s.warResult === 'win') warWins++;
      else warLosses++;
    } else if (s.path === 'surrender') {
      surrenders++;
    }
  }
  return {
    hands,
    rtp: mainWagered > 0 ? (mainReturned / mainWagered) * 100 : 0,
    mainWagered,
    mainReturned,
    mainNet,
    tieBet: {
      wagered: tieWagered,
      returned: tieReturned,
      rtp: tieWagered > 0 ? (tieReturned / tieWagered) * 100 : 0,
      wins: tieWins,
    },
    firstTies,
    wars,
    warWins,
    warLosses,
    surrenders,
  };
}
