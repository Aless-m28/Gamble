import type { Rng } from '../slots/rng';
import {
  compareHands,
  evaluateBest,
  legalActions,
  type BotStyle,
  type HandValue,
  type PokerAction,
  type PokerHand,
} from './poker';

/**
 * Intelligence des adversaires de poker (Phase 4b).
 * Quatre styles : prudent, agressif, bluffeur, mathématique.
 * Chaque décision mêle une estimation de force et un tirage aléatoire pondéré
 * pour rester imprévisible. Les actions renvoyées sont toujours légales.
 */

const RANK_VALUE: Record<string, number> = {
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

/** Force estimée de la main, entre 0 (très faible) et 1 (monstre). */
export function estimateStrength(hand: PokerHand, index: number): number {
  const p = hand.players[index];
  if (!p || p.cards.length < 2) return 0;
  const [a, b] = p.cards;
  const r1 = RANK_VALUE[a!.rank] ?? 2;
  const r2 = RANK_VALUE[b!.rank] ?? 2;
  const hi = Math.max(r1, r2);
  const lo = Math.min(r1, r2);
  if (hand.community.length === 0) {
    if (r1 === r2) return Math.min(0.95, 0.56 + ((hi - 2) / 12) * 0.38);
    let s = ((hi + lo) / 28) * 0.55;
    if (a!.suit === b!.suit) s += 0.06;
    if (hi - lo <= 2) s += 0.05;
    if (hi === 14 && lo >= 10) s += 0.06;
    if (hi === 14) s += 0.03;
    return Math.max(0.05, Math.min(0.6, s));
  }
  const value: HandValue = evaluateBest([...p.cards, ...hand.community]);
  let s: number;
  switch (value.category) {
    case 0:
      s = 0.1 + ((value.tiebreak[0] ?? 2) / 14) * 0.14;
      break;
    case 1:
      s = 0.34 + ((value.tiebreak[0] ?? 2) / 14) * 0.16;
      break;
    case 2:
      s = 0.58 + ((value.tiebreak[0] ?? 2) / 14) * 0.1;
      break;
    case 3:
      s = 0.7 + ((value.tiebreak[0] ?? 2) / 14) * 0.07;
      break;
    case 4:
      s = 0.8;
      break;
    case 5:
      s = 0.85 + ((value.tiebreak[0] ?? 2) / 14) * 0.04;
      break;
    case 6:
      s = 0.92;
      break;
    case 7:
      s = 0.96;
      break;
    default:
      s = 1;
  }
  // Tirages : 4 cartes de la même couleur ou suite ouverte potentielles.
  const all = [...p.cards, ...hand.community];
  if (value.category < 5) {
    const suits = new Map<string, number>();
    for (const c of all) suits.set(c.suit, (suits.get(c.suit) ?? 0) + 1);
    if (Math.max(...suits.values()) === 4) s += 0.08;
  }
  return Math.min(1, s);
}

interface StyleParams {
  foldBelow: number;
  raiseStrength: number;
  bluffChance: number;
  callStrong: number;
  potFraction: number;
  slowPlay: number;
}

const STYLE_PARAMS: Record<BotStyle, StyleParams> = {
  prudent: { foldBelow: 0.4, raiseStrength: 0.72, bluffChance: 0.04, callStrong: 0.55, potFraction: 0.5, slowPlay: 0.28 },
  agressif: { foldBelow: 0.24, raiseStrength: 0.52, bluffChance: 0.14, callStrong: 0.35, potFraction: 0.95, slowPlay: 0.08 },
  bluffeur: { foldBelow: 0.22, raiseStrength: 0.56, bluffChance: 0.3, callStrong: 0.32, potFraction: 0.7, slowPlay: 0.12 },
  mathematique: { foldBelow: 0.3, raiseStrength: 0.64, bluffChance: 0.07, callStrong: 0.45, potFraction: 0.66, slowPlay: 0.2 },
};

function raiseSize(hand: PokerHand, legal: { minRaiseTo: number; maxRaiseTo: number }, callAmount: number, fraction: number, rng: Rng): number {
  const pot = hand.players.reduce((sum, p) => sum + p.totalBet, 0) + callAmount;
  const target = hand.currentBet + Math.max(hand.minRaise, pot * fraction);
  const rounded = Math.round(target / 5) * 5 + (rng() < 0.25 ? 5 : 0);
  return Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, rounded));
}

/** Choisit l'action d'un adversaire à partir de l'état de la main. */
export function decideBotAction(hand: PokerHand, index: number, rng: Rng): PokerAction {
  const p = hand.players[index];
  const legal = legalActions(hand, index);
  if (!p || hand.toAct !== index) return { type: 'check' };
  const style = (p.style === 'humain' ? 'mathematique' : p.style) as BotStyle;
  const baseParams = STYLE_PARAMS[style];
  // Soir d'exhibition : les 5 IA fortes relancent plus large et plus souvent.
  const exhibition = (hand.maxBetCap ?? 0) >= 800;
  const params = exhibition
    ? { foldBelow: Math.max(0.16, baseParams.foldBelow - 0.06), raiseStrength: baseParams.raiseStrength - 0.07, bluffChance: baseParams.bluffChance + 0.04, callStrong: baseParams.callStrong + 0.12, potFraction: baseParams.potFraction * 1.3, slowPlay: baseParams.slowPlay * 0.45 }
    : baseParams;
  const strength = estimateStrength(hand, index);
  const noise = (rng() - 0.5) * 0.14;
  const perceived = Math.max(0, Math.min(1, strength + noise));
  const potBefore = hand.players.reduce((sum, q) => sum + q.totalBet, 0);
  const potOdds = legal.callAmount > 0 ? legal.callAmount / (potBefore + legal.callAmount) : 0;
  const canRaise = legal.canRaise && legal.maxRaiseTo > hand.currentBet;
  const raisesThisStreet = Math.max(0, Math.round((hand.currentBet - hand.bigBlind) / Math.max(1, hand.bigBlind)));
  const potCommitted = p.totalBet;
  const stackAtRisk = p.stack + p.bet;

  const wantRaise = (threshold: number): boolean => {
    if (!canRaise) return false;
    if (perceived >= threshold && rng() > params.slowPlay) return true;
    return false;
  };

  // ----- Check possible et main faible ou moyenne : parfois check, parfois bluff.
  if (legal.canCheck) {
    const bluff = canRaise && rng() < params.bluffChance && raisesThisStreet < (exhibition ? 6 : 4) && stackAtRisk > hand.bigBlind * 2;
    if (wantRaise(params.raiseStrength) || bluff) {
      const fraction = style === 'bluffeur' ? 0.4 + rng() * 0.8 : params.potFraction * (0.85 + rng() * 0.3);
      return { type: 'raise', to: raiseSize(hand, legal, 0, fraction, rng) };
    }
    return { type: 'check' };
  }

  // ----- Il faut suivre ou se coucher.
  const priceTooHigh = legal.callAmount > p.stack * 0.62 && strength < 0.78;
  const potOddsFold = style === 'mathematique' && strength < potOdds * 0.92 && strength < 0.62;
  const foldThreshold = Math.max(params.foldBelow, style === 'mathematique' ? Math.min(potOdds, 0.55) : 0);
  let fold = perceived < foldThreshold || priceTooHigh || potOddsFold;

  // Un bluffeur peut suivre ou relancer avec une main faible pour rester imprévisible.
  if (fold && style === 'bluffeur' && rng() < 0.3 && legal.callAmount <= p.stack * 0.3) fold = false;

  if (!fold && wantRaise(params.raiseStrength + (legal.callAmount > 0 ? 0.04 : 0)) && raisesThisStreet < (exhibition ? 7 : 5)) {
    const fraction = style === 'bluffeur' ? 0.4 + rng() * 0.9 : params.potFraction * (0.85 + rng() * 0.35);
    return { type: 'raise', to: raiseSize(hand, legal, legal.callAmount, fraction, rng) };
  }

  // Bluff : relance avec une main faible (surtout bluffeur, parfois agressif).
  if (fold && canRaise && rng() < params.bluffChance * 0.75 && raisesThisStreet < (exhibition ? 5 : 3) && potCommitted < stackAtRisk * 0.4) {
    return { type: 'raise', to: raiseSize(hand, legal, legal.callAmount, 0.55, rng) };
  }

  if (fold) return { type: 'fold' };

  // Suivre : parfois tapis quand le tapis restant est petit par rapport à la mise.
  // Un tapis n'est légal que si le joueur peut relancer au-dessus de la mise courante ;
  // sinon « suivre » met déjà tout son tapis (callAmount est plafonné au tapis restant).
  if (canRaise && legal.canCall && rng() < 0.08 && legal.callAmount >= p.stack * 0.8 && strength > 0.55) {
    return { type: 'allin' };
  }
  return { type: 'call' };
}

/** Compare deux mains pour un affichage de vainqueur (null si égalité). */
export function strongerHand(a: HandValue, b: HandValue): number {
  return compareHands(a, b);
}
