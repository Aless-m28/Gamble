import { createRng, type Rng } from '../../slots/rng';

/**
 * Phase 42 — Trente & Quarante Royal (logique pure, testable).
 *
 * Règles de la maison (sabot de 6 jeux de 52 cartes) :
 * - Deux lignes : NOIR (piques ♠ / trèfles ♣) et ROUGE (cœurs ♥ / carreaux ♦).
 * - Les cartes sont distribuées en alternance (Noir puis Rouge) ; chaque ligne
 *   reçoit des cartes jusqu'à dépasser 30. Son total final est donc entre 31 et 40.
 * - Valeurs : As = 1, 2 à 9 = valeur faciale, 10 / Valet / Dame / Roi = 10.
 * - La ligne au total le plus bas gagne. Totaux égaux = ÉGALITÉ.
 * - Paris : NOIR ou ROUGE paie 1:1 ; en cas d'égalité, la mise est remboursée à
 *   80 % (la banque conserve 20 %). ÉGALITÉ paie 8:1 (mise rendue + 8 × mise).
 *
 * RTP mesurés sur 200 000 donnes (graine 0x42424242, p(égalité) = 10,95 %) :
 * - NOIR : 97,34 % · ROUGE : 98,28 % (moyenne ≈ 97,8 %).
 * - ÉGALITÉ : 98,59 %.
 * Tous les paris restent entre 95 % et 100 % ; voir `simulateTrenteAll`.
 */
export const TRENTE_DECKS = 6;
export const TRENTE_MIN_STAKE = 10;
export const TRENTE_MAX_STAKE = 500;
export const TRENTE_DEFAULT_STAKE = 25;
/** Jetons proposés dans l'interface (bornes 10 à 500 RC, pas de 5). */
export const TRENTE_CHIPS = [10, 20, 50, 100] as const;
/** Égalité : remboursement des mises Noir / Rouge (20 % conservés par la banque). */
export const TRENTE_TIE_MAIN_REFUND = 0.8;
/** Égalité : gain de 8:1 (mise rendue + 8 × mise). */
export const TRENTE_EGALITE_PAYOUT = 8;
/** Nombre minimal de cartes avant de remélanger le sabot. */
export const TRENTE_SHOE_CUT = 40;

export type TrenteSuit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type TrenteRank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 'J' | 'Q' | 'K';
export type TrenteBet = 'noir' | 'rouge' | 'egalite';
export type TrenteOutcome = 'noir' | 'rouge' | 'egalite';

export interface TrenteCard {
  suit: TrenteSuit;
  rank: TrenteRank;
  /** Valeur au Trente & Quarante : As 1, 2-9 faciaux, figures et 10 = 10. */
  value: number;
  /** Identifiant unique dans le sabot (6 exemplaires par carte). */
  id: string;
}

export interface TrenteRoundResult {
  noir: TrenteCard[];
  rouge: TrenteCard[];
  noirTotal: number;
  rougeTotal: number;
  outcome: TrenteOutcome;
}

export interface TrentePayout {
  bet: TrenteBet;
  stake: number;
  outcome: TrenteOutcome;
  /** Montant total rendu (mise comprise) ; 0 si perdu. */
  payout: number;
  /** Gain net = payout − stake (négatif si perdu). */
  net: number;
  won: boolean;
  tie: boolean;
}

export const TRENTE_SUIT_SYMBOL: Readonly<Record<TrenteSuit, string>> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export const TRENTE_SUIT_COLOR: Readonly<Record<TrenteSuit, 'noir' | 'rouge'>> = {
  spades: 'noir',
  clubs: 'noir',
  hearts: 'rouge',
  diamonds: 'rouge',
};

export function trenteRankLabel(rank: TrenteRank): string {
  return String(rank);
}

export function trenteCardLabel(card: TrenteCard): string {
  return `${trenteRankLabel(card.rank)}${TRENTE_SUIT_SYMBOL[card.suit]}`;
}

export function trenteCardValue(rank: TrenteRank): number {
  if (rank === 1) return 1;
  if (typeof rank === 'number') return rank;
  return 10;
}

export function clampTrenteStake(value: number): number {
  if (!Number.isFinite(value)) return TRENTE_MIN_STAKE;
  const rounded = Math.round(value / 5) * 5;
  return Math.min(TRENTE_MAX_STAKE, Math.max(TRENTE_MIN_STAKE, rounded));
}

/** Crée un sabot de 6 jeux (312 cartes) mélangé avec le générateur fourni. */
export function createTrenteShoe(rng: Rng): TrenteCard[] {
  const cards: TrenteCard[] = [];
  const suits: TrenteSuit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
  const ranks: TrenteRank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K'];
  for (let deck = 0; deck < TRENTE_DECKS; deck += 1) {
    for (const suit of suits) {
      for (const rank of ranks) {
        cards.push({ suit, rank, value: trenteCardValue(rank), id: `${suit}-${rank}-${deck}` });
      }
    }
  }
  // Mélange de Fisher-Yates : la fin du tableau est le dessus du sabot (pop).
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = cards[i]!;
    cards[i] = cards[j]!;
    cards[j] = tmp;
  }
  return cards;
}

/**
 * Construit un sabot dont les cartes seront tirées dans l'ordre exact donné
 * (la première carte de `drawOrder` est celle du dessus). Utilisé par les tests
 * et le mode déterministe : le reste du sabot est complété par des 5 neutres.
 */
export function createTrenteStackedShoe(drawOrder: readonly TrenteCard[]): TrenteCard[] {
  const filler: TrenteCard[] = [];
  for (let i = 0; i < 60; i += 1) {
    filler.push({ suit: 'spades', rank: 5, value: 5, id: `filler-${i}` });
  }
  // pop() tire la fin : on met l'ordre de tirage à l'envers à la fin.
  return [...filler, ...[...drawOrder].reverse()];
}

export function trenteOutcome(noirTotal: number, rougeTotal: number): TrenteOutcome {
  if (noirTotal === rougeTotal) return 'egalite';
  return noirTotal < rougeTotal ? 'noir' : 'rouge';
}

/** Tire une carte du sabot (copie locale) ; remélange un sabot complet s'il est vide. */
function drawCard(deck: TrenteCard[], rng: Rng): TrenteCard {
  if (deck.length === 0) deck.push(...createTrenteShoe(rng));
  return deck.pop()!;
}

/**
 * Résout une donne complète à partir d'un sabot (non muté : une copie est
 * utilisée) et du générateur. Chaque ligne s'arrête dès que son total dépasse 30.
 */
export function resolveTrenteRound(
  rng: Rng,
  shoe: readonly TrenteCard[],
): { round: TrenteRoundResult; shoe: TrenteCard[] } {
  const deck = shoe.slice();
  const noir: TrenteCard[] = [];
  const rouge: TrenteCard[] = [];
  let noirTotal = 0;
  let rougeTotal = 0;
  let guard = 0;
  while ((noirTotal <= 30 || rougeTotal <= 30) && guard < 200) {
    guard += 1;
    if (noirTotal <= 30) {
      const card = drawCard(deck, rng);
      noir.push(card);
      noirTotal += card.value;
    }
    if (rougeTotal <= 30) {
      const card = drawCard(deck, rng);
      rouge.push(card);
      rougeTotal += card.value;
    }
  }
  return {
    round: {
      noir,
      rouge,
      noirTotal,
      rougeTotal,
      outcome: trenteOutcome(noirTotal, rougeTotal),
    },
    shoe: deck,
  };
}

/** Paiement total rendu (mise comprise) pour un pari et une issue donnés. */
export function trentePayout(bet: TrenteBet, stake: number, outcome: TrenteOutcome): TrentePayout {
  const safeStake = Math.max(0, Math.round(stake));
  let payout = 0;
  if (bet === 'noir') {
    if (outcome === 'noir') payout = safeStake * 2;
    else if (outcome === 'egalite') payout = Math.round(safeStake * TRENTE_TIE_MAIN_REFUND);
  } else if (bet === 'rouge') {
    if (outcome === 'rouge') payout = safeStake * 2;
    else if (outcome === 'egalite') payout = Math.round(safeStake * TRENTE_TIE_MAIN_REFUND);
  } else if (outcome === 'egalite') {
    payout = safeStake * (1 + TRENTE_EGALITE_PAYOUT);
  }
  return {
    bet,
    stake: safeStake,
    outcome,
    payout,
    net: payout - safeStake,
    won: payout > safeStake,
    tie: outcome === 'egalite',
  };
}

/** Paiement d'une donne complète à partir des totaux. */
export function settleTrenteBet(bet: TrenteBet, stake: number, round: TrenteRoundResult): TrentePayout {
  return trentePayout(bet, stake, round.outcome);
}

export interface TrenteSimResult {
  bet: TrenteBet;
  rounds: number;
  staked: number;
  returned: number;
  rtp: number;
  wins: number;
  ties: number;
  losses: number;
}

export interface TrenteAllSimResult {
  seed: number;
  rounds: number;
  stake: number;
  /** Probabilité observée d'égalité. */
  tieRate: number;
  results: Record<TrenteBet, TrenteSimResult>;
}

/**
 * Simule `rounds` donnes complètes (sabots de 6 jeux réalistes) et mesure le
 * RTP des trois paris. Déterministe pour une graine donnée.
 */
export function simulateTrenteAll(rounds = 200_000, seed = 0x42424242, stake = 10): TrenteAllSimResult {
  const rng = createRng(seed);
  const safeStake = Math.max(1, Math.round(stake));
  const sums = {
    noir: { returned: 0, wins: 0, ties: 0, losses: 0 },
    rouge: { returned: 0, wins: 0, ties: 0, losses: 0 },
    egalite: { returned: 0, wins: 0, ties: 0, losses: 0 },
  };
  let ties = 0;
  let shoe = createTrenteShoe(rng);
  for (let i = 0; i < rounds; i += 1) {
    if (shoe.length < TRENTE_SHOE_CUT) shoe = createTrenteShoe(rng);
    const resolved = resolveTrenteRound(rng, shoe);
    shoe = resolved.shoe;
    const outcome = resolved.round.outcome;
    if (outcome === 'egalite') ties += 1;
    for (const bet of ['noir', 'rouge', 'egalite'] as const) {
      const p = trentePayout(bet, safeStake, outcome);
      sums[bet].returned += p.payout;
      if (p.won) sums[bet].wins += 1;
      else if (p.payout > 0) sums[bet].ties += 1;
      else sums[bet].losses += 1;
    }
  }
  const staked = rounds * safeStake;
  const build = (bet: TrenteBet): TrenteSimResult => ({
    bet,
    rounds,
    staked,
    returned: sums[bet].returned,
    rtp: staked > 0 ? sums[bet].returned / staked : 0,
    wins: sums[bet].wins,
    ties: sums[bet].ties,
    losses: sums[bet].losses,
  });
  return {
    seed,
    rounds,
    stake: safeStake,
    tieRate: rounds > 0 ? ties / rounds : 0,
    results: {
      noir: build('noir'),
      rouge: build('rouge'),
      egalite: build('egalite'),
    },
  };
}

/** Simulation d'un seul pari (mêmes donnes que `simulateTrenteAll`). */
export function simulateTrenteRtp(
  rounds: number,
  rngOrSeed: Rng | number = 0x42424242,
  bet: TrenteBet = 'noir',
  stake = 10,
): TrenteSimResult {
  const seed = typeof rngOrSeed === 'number' ? rngOrSeed : Math.floor(rngOrSeed() * 0xffffffff);
  return simulateTrenteAll(rounds, seed, stake).results[bet];
}

/** Règles complètes affichées dans l'interface (FR). */
export const TRENTE_RULES_FR =
  'Trente & Quarante Royal : sabot de 6 jeux. Deux lignes, NOIR (♠♣) et ROUGE (♥♦), reçoivent des cartes en alternance jusqu’à dépasser 30 — total final entre 31 et 40. As = 1, 2 à 9 = valeur faciale, 10 et figures = 10. La ligne au total le plus bas gagne. ' +
  'NOIR ou ROUGE paie 1:1 ; en cas d’égalité, ces mises sont remboursées à 80 %. ÉGALITÉ paie 8:1. ' +
  'RTP mesuré sur 200 000 donnes : NOIR ≈ 97,3 %, ROUGE ≈ 98,3 %, ÉGALITÉ ≈ 98,6 %.';

export const TRENTE_RULES_EN =
  'Trente & Quarante Royal: 6-deck shoe. Two rows, BLACK (♠♣) and RED (♥♦), draw cards alternately until they pass 30 — final total between 31 and 40. Ace = 1, 2 to 9 = face value, 10 and court cards = 10. The lowest total wins. ' +
  'BLACK or RED pays 1:1; on a tie those bets get 80% of their stake back. TIE pays 8:1. ' +
  'Measured RTP over 200,000 deals: BLACK ≈ 97.3%, RED ≈ 98.3%, TIE ≈ 98.6%.';
