import { randomInt, type Rng } from '../../slots/rng';
import { createPokerDeck, evaluateBest, type Card, type HandValue, type PokerHand, type Rank, type SeatDef, type Suit } from '../poker';

/**
 * Phase 19 — Texas Hold'em 6-max : 1 joueur et 5 adversaires IA, blindes qui
 * montent toutes les 5 mains. Réutilise l'évaluateur exact et le moteur de
 * main de la Phase 4b ; ajoute les cotes du pot et l'équité estimée.
 */
export const HOLDEM_SEATS = 6;
export const HOLDEM_STACK = 2000;
export const HOLDEM_BUY_IN = 500;
export const HOLDEM_LEVEL_HANDS = 5;
export const HOLDEM_MAX_LEVEL = 5;

export const HOLDEM_BOTS: readonly SeatDef[] = [
  { id: 'vera', name: 'Comtesse Vera', style: 'prudent', stack: HOLDEM_STACK },
  { id: 'marco', name: 'Marco « Lux »', style: 'agressif', stack: HOLDEM_STACK },
  { id: 'dorian', name: 'Dorian Bluff', style: 'bluffeur', stack: HOLDEM_STACK },
  { id: 'ada', name: 'Prof. Ada', style: 'mathematique', stack: HOLDEM_STACK },
  { id: 'bruno', name: 'Bruno Tonnerre', style: 'agressif', stack: HOLDEM_STACK },
];

/** Plafond de relance normal et plafond du soir d'exhibition (RC de tapis par main). */
export const HOLDEM_RAISE_CAP = 400;
export const HOLDEM_EXHIBITION_CAP = 1000;

/** Les 5 IA fortes du Soir d'exhibition (Phase 30), avec identifiants de siège stables. */
export const HOLDEM_EXHIBITION_SEATS: readonly SeatDef[] = [
  { id: 'humain', name: 'Vous', style: 'humain', stack: HOLDEM_STACK },
  { id: 'sonia', name: 'Sonia la Légende', style: 'mathematique', stack: HOLDEM_STACK },
  { id: 'marco', name: 'Marco « Lux »', style: 'agressif', stack: HOLDEM_STACK },
  { id: 'dorian', name: 'Dorian Bluff', style: 'bluffeur', stack: HOLDEM_STACK },
  { id: 'vera', name: 'Comtesse Vera', style: 'prudent', stack: HOLDEM_STACK },
  { id: 'aurelien', name: 'Aurélien du VIP', style: 'mathematique', stack: HOLDEM_STACK },
];

export const HOLDEM_SEATS_DEFS: readonly SeatDef[] = [
  { id: 'humain', name: 'Vous', style: 'humain', stack: HOLDEM_STACK },
  ...HOLDEM_BOTS,
];

/** Niveau de blindes : 1 à 5, une hausse toutes les 5 mains. */
export function holdemLevel(handNumber: number): number {
  const n = Math.max(1, Math.floor(handNumber));
  return Math.min(HOLDEM_MAX_LEVEL, Math.floor((n - 1) / HOLDEM_LEVEL_HANDS));
}

/** Blindes de la main (10/20, 20/40, 40/80, 80/160, 160/320, 320/640). */
export function holdemBlinds(handNumber: number): { smallBlind: number; bigBlind: number; level: number; nextLevelIn: number } {
  const level = holdemLevel(handNumber);
  const mult = 2 ** level;
  const n = Math.max(1, Math.floor(handNumber));
  const nextLevelIn = HOLDEM_LEVEL_HANDS - (((n - 1) % HOLDEM_LEVEL_HANDS) + 1) + 1;
  return { smallBlind: 10 * mult, bigBlind: 20 * mult, level: level + 1, nextLevelIn };
}

/** Cotes du pot : montant à suivre / (pot actuel + montant à suivre). */
export function potOdds(hand: PokerHand, index: number): number {
  const p = hand.players[index];
  if (!p || hand.phase !== 'betting') return 0;
  const call = Math.max(0, Math.min(p.stack, hand.currentBet - p.bet));
  if (call <= 0) return 0;
  const pot = hand.players.reduce((sum, q) => sum + q.totalBet, 0);
  return call / (pot + call);
}

/** Pourcentage du pot à payer pour suivre (0–100). */
export function potOddsPercent(hand: PokerHand, index: number): number {
  return Math.round(potOdds(hand, index) * 100);
}

const FULL_DECK: ReadonlyArray<Card> = (() => {
  const deck: Card[] = [];
  const ranks: Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const suits: Suit[] = ['♠', '♥', '♦', '♣'];
  for (const suit of suits) for (const rank of ranks) deck.push({ rank, suit });
  return deck;
})();

function cardKey(c: Card): string {
  return `${c.rank}${c.suit}`;
}

function drawFrom(pool: Card[], rng: Rng): Card {
  const idx = randomInt(rng, pool.length);
  const card = pool[idx] as Card;
  pool[idx] = pool[pool.length - 1] as Card;
  pool.pop();
  return card;
}

/**
 * Équité estimée de la main du siège `index` contre des adversaires aux
 * cartes inconnues (Monte Carlo, fonctions pures). Les adversaires reçoivent
 * des cartes aléatoires : les bots ne voient jamais les cartes cachées.
 */
export function estimateEquity(hand: PokerHand, index: number, rng: Rng, iterations = 160): number {
  const hero = hand.players[index];
  if (!hero || hero.folded || hero.out) return 0;
  const opponents = hand.players.filter((p) => p.index !== index && !p.folded && !p.out).length;
  if (opponents === 0) return 1;
  const known = new Set<string>([...hero.cards, ...hand.community].map(cardKey));
  const pool = FULL_DECK.filter((c) => !known.has(cardKey(c)));
  const iters = Math.max(1, Math.round(iterations));
  let score = 0;
  for (let i = 0; i < iters; i++) {
    const cards = pool.slice();
    const board = hand.community.slice();
    while (board.length < 5) board.push(drawFrom(cards, rng));
    let heroBest: HandValue;
    try {
      heroBest = evaluateBest([...hero.cards, ...board]);
    } catch {
      continue;
    }
    let beaten = false;
    let tied = 0;
    for (let o = 0; o < opponents; o++) {
      const oppCards = [drawFrom(cards, rng), drawFrom(cards, rng)];
      const oppBest = evaluateBest([...oppCards, ...board]);
      if (oppBest.category > heroBest.category || (oppBest.category === heroBest.category && compareValues(oppBest.tiebreak, heroBest.tiebreak) > 0)) {
        beaten = true;
        break;
      }
      if (oppBest.category === heroBest.category && compareValues(oppBest.tiebreak, heroBest.tiebreak) === 0) tied += 1;
    }
    if (beaten) continue;
    score += tied === 0 ? 1 : 1 / (tied + 1);
  }
  return score / iters;
}

function compareValues(a: readonly number[], b: readonly number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Équité en pourcentage arrondi pour l'affichage. */
export function equityPercent(hand: PokerHand, index: number, rng: Rng, iterations = 160): number {
  return Math.round(estimateEquity(hand, index, rng, iterations) * 100);
}

export function holdemDeck(rng: Rng): Card[] {
  return createPokerDeck(rng);
}

export const HOLDEM_RULES_FR =
  'Texas Hold’em 6-max : vous affrontez 5 adversaires IA (styles prudent, agressif, bluffeur, mathématique, agressif). ' +
  'Chaque joueur reçoit 2 cartes fermées, puis le flop (3 cartes), le turn et la rivière sont révélés une carte à la fois. ' +
  'Actions : se coucher, parole, suivre, relancer ou tapis. Les blindes commencent à 10/20 et doublent toutes les 5 mains (20/40, 40/80, 80/160, 160/320, 320/640). ' +
  'Les cotes du pot et l’équité estimée (simulation Monte Carlo des cartes adverses inconnues) sont affichées à chaque décision. ' +
  'La meilleure combinaison de 5 cartes parmi 7 gagne ; les pots secondaires et le partage des jetons impairs sont gérés exactement. ' +
  'Achat de session : 500 RC pour 2 000 jetons ; à la sortie ou à l’élimination, les jetons restants sont reversés sur le solde virtuel (1 jeton = 0,25 RC).';

export const HOLDEM_RULES_EN =
  '6-max Texas Hold’em: you face 5 AI opponents (tight, aggressive, bluffer, mathematical, aggressive styles). ' +
  'Each player gets 2 hole cards, then the flop (3 cards), turn and river are revealed one card at a time. ' +
  'Actions: fold, check, call, raise or all-in. Blinds start at 10/20 and double every 5 hands (20/40, 40/80, 80/160, 160/320, 320/640). ' +
  'Pot odds and estimated equity (Monte Carlo simulation of unknown opponent cards) are shown on every decision. ' +
  'The best 5-card hand out of 7 wins; side pots and odd-chip splitting are handled exactly. ' +
  'Session buy-in: 500 RC for 2,000 chips; on leaving or elimination, remaining chips are paid back to your virtual balance (1 chip = 0.25 RC).';
