/**
 * Règles autoritaires des jeux de table (copie serveur, testée par test/rules.test.js).
 * Aucune de ces fonctions ne lit d'entrée du navigateur : seules les intentions
 * validées par la table les appellent.
 */
import { shuffle } from './rng.js';

// ============================================================ ROULETTE
export const ROULETTE_TYPES = ['straight', 'split', 'street', 'corner', 'red', 'black', 'odd', 'even', 'low', 'high', 'dozen', 'column'];
export const ROULETTE_PAYOUTS = { straight: 35, split: 17, street: 8, corner: 8, red: 1, black: 1, odd: 1, even: 1, low: 1, high: 1, dozen: 2, column: 2 };
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const isRed = (n) => REDS.has(n);

export function rouletteBetNumbers(type, selector) {
  switch (type) {
    case 'straight':
      return [typeof selector === 'number' ? selector : Array.isArray(selector) ? selector[0] ?? -1 : -1];
    case 'split':
    case 'street':
    case 'corner':
      return Array.isArray(selector) ? [...selector] : [];
    case 'red':
      return [...REDS].sort((a, b) => a - b);
    case 'black':
      return range(1, 36).filter((n) => !REDS.has(n));
    case 'odd':
      return range(1, 36).filter((n) => n % 2 === 1);
    case 'even':
      return range(2, 36).filter((n) => n % 2 === 0);
    case 'low':
      return range(1, 18);
    case 'high':
      return range(19, 36);
    case 'dozen': {
      const d = typeof selector === 'number' ? Math.min(3, Math.max(1, Math.trunc(selector))) : 1;
      return range((d - 1) * 12 + 1, (d - 1) * 12 + 12);
    }
    case 'column': {
      const c = typeof selector === 'number' ? Math.min(3, Math.max(1, Math.trunc(selector))) : 1;
      return range(1, 36).filter((n) => ((n - 1) % 3) + 1 === c);
    }
    default:
      return [];
  }
}

export function isValidRouletteBet(type, numbers) {
  if (!ROULETTE_TYPES.includes(type) || !Array.isArray(numbers)) return false;
  const ok = (n) => Number.isInteger(n) && n >= 0 && n <= 36;
  if (numbers.length === 0 || !numbers.every(ok) || new Set(numbers).size !== numbers.length) return false;
  const sorted = [...numbers].sort((a, b) => a - b);
  const same = (ref) => sorted.length === ref.length && sorted.every((v, i) => v === ref[i]);
  switch (type) {
    case 'straight':
      return sorted.length === 1;
    case 'split': {
      if (sorted.length !== 2) return false;
      const [a, b] = sorted;
      if (a === 0) return b >= 1 && b <= 3;
      return (a % 3 === b % 3 && b - a === 3) || (Math.floor((a - 1) / 3) === Math.floor((b - 1) / 3) && b - a === 1);
    }
    case 'street': {
      if (sorted.length !== 3) return false;
      if (same([0, 1, 2]) || same([0, 2, 3])) return true;
      const [a, b, c] = sorted;
      return a >= 1 && (a - 1) % 3 === 0 && b === a + 1 && c === a + 2 && c <= 36;
    }
    case 'corner': {
      if (sorted.length !== 4) return false;
      const [a, b, c, d] = sorted;
      return a >= 1 && (a - 1) % 3 <= 1 && b === a + 1 && c === a + 3 && d === a + 4 && d <= 36;
    }
    case 'red':
      return same(rouletteBetNumbers('red'));
    case 'black':
      return same(rouletteBetNumbers('black'));
    case 'odd':
      return same(rouletteBetNumbers('odd'));
    case 'even':
      return same(rouletteBetNumbers('even'));
    case 'low':
      return same(range(1, 18));
    case 'high':
      return same(range(19, 36));
    case 'dozen':
      return [1, 13, 25].some((start) => same(range(start, start + 11)));
    case 'column':
      return [1, 2, 3].some((c) => same(rouletteBetNumbers('column', c)));
    default:
      return false;
  }
}

/** Valide une intention de mise {type, selector, amount} et renvoie la mise normalisée. */
export function normalizeRouletteBet(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Mise invalide.' };
  const type = raw.type;
  if (!ROULETTE_TYPES.includes(type)) return { ok: false, error: 'Type de mise inconnu.' };
  const amount = raw.amount;
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, error: 'Montant de mise invalide.' };
  const numbers = rouletteBetNumbers(type, raw.selector);
  if (!isValidRouletteBet(type, numbers)) return { ok: false, error: 'Zone de mise invalide.' };
  return { ok: true, bet: { type, numbers, amount } };
}

export function drawRouletteNumber(rng) {
  return rng(37);
}

export function evaluateRoulette(bets, result) {
  if (!Number.isInteger(result) || result < 0 || result > 36) throw new Error('Numéro invalide');
  const lines = bets.map((bet) => {
    const won = bet.numbers.includes(result);
    return { type: bet.type, amount: bet.amount, won, returned: won ? bet.amount * (ROULETTE_PAYOUTS[bet.type] + 1) : 0 };
  });
  const totalBet = lines.reduce((s, l) => s + l.amount, 0);
  const totalReturned = lines.reduce((s, l) => s + l.returned, 0);
  return { result, totalBet, totalReturned, net: totalReturned - totalBet, lines };
}

// ============================================================ BACCARAT
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export function makeShoe(decks, rng) {
  const shoe = [];
  for (let d = 0; d < decks; d++) for (const s of SUITS) for (const r of RANKS) shoe.push({ r, s });
  return shuffle(shoe, rng);
}
export function baccaratValue(card) {
  if (card.r === 'A') return 1;
  if (['10', 'J', 'Q', 'K'].includes(card.r)) return 0;
  return Number(card.r);
}
export const baccaratTotal = (cards) => cards.reduce((s, c) => s + baccaratValue(c), 0) % 10;
const playerDraws = (total) => total <= 5;
function bankerDraws(total, playerThird) {
  if (total >= 8) return false;
  if (playerThird === null) return total <= 5;
  if (total <= 2) return true;
  if (total === 3) return playerThird !== 8;
  if (total === 4) return playerThird >= 2 && playerThird <= 7;
  if (total === 5) return playerThird >= 4 && playerThird <= 7;
  if (total === 6) return playerThird === 6 || playerThird === 7;
  return false;
}
export function playBaccarat(shoe) {
  const deck = [...shoe];
  const draw = () => deck.pop();
  const player = [draw(), draw()];
  const banker = [draw(), draw()];
  const natural = baccaratTotal(player) >= 8 || baccaratTotal(banker) >= 8;
  let third = null;
  if (!natural) {
    if (playerDraws(baccaratTotal(player))) {
      const card = draw();
      player.push(card);
      third = baccaratValue(card);
    }
    if (bankerDraws(baccaratTotal(banker), third)) banker.push(draw());
  }
  const pt = baccaratTotal(player);
  const bt = baccaratTotal(banker);
  const outcome = pt > bt ? 'player' : bt > pt ? 'banker' : 'tie';
  return { round: { player, banker, playerTotal: pt, bankerTotal: bt, outcome, natural }, shoe: deck };
}
export const baccaratBankerProfit = (bet) => Math.round(bet * 0.95 * 100) / 100;
export function baccaratPayouts(bets, outcome) {
  const b = { player: bets.player ?? 0, banker: bets.banker ?? 0, tie: bets.tie ?? 0 };
  const lines = [
    { bet: 'player', amount: b.player, won: outcome === 'player' && b.player > 0, returned: outcome === 'player' ? b.player * 2 : outcome === 'tie' ? b.player : 0 },
    { bet: 'banker', amount: b.banker, won: outcome === 'banker' && b.banker > 0, returned: outcome === 'banker' ? b.banker + baccaratBankerProfit(b.banker) : outcome === 'tie' ? b.banker : 0 },
    { bet: 'tie', amount: b.tie, won: outcome === 'tie' && b.tie > 0, returned: outcome === 'tie' ? b.tie * 9 : 0 },
  ];
  const totalBet = b.player + b.banker + b.tie;
  const totalReturned = Math.round(lines.reduce((s, l) => s + l.returned, 0) * 100) / 100;
  return { totalBet, totalReturned, net: Math.round((totalReturned - totalBet) * 100) / 100, lines };
}

// ============================================================ BLACKJACK
export const BJ_RANK_VALUE = { A: 11, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 10, Q: 10, K: 10 };
export function bjHandValue(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += BJ_RANK_VALUE[c.r];
    if (c.r === 'A') aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0, bust: total > 21 };
}
export const isBlackjack = (cards) => cards.length === 2 && bjHandValue(cards).total === 21;

/** Ouvre une main de blackjack (6 jeux, croupier sans carte cachée : une seule carte visible). */
export function startBlackjack(shoe, bet) {
  const deck = [...shoe];
  const draw = () => deck.pop();
  const player = [draw(), draw()];
  const dealer = [draw()];
  return { shoe: deck, bet, player, dealer, doubled: false, settled: false };
}
export function bjHit(hand) {
  if (hand.settled || bjHandValue(hand.player).bust) return hand;
  const deck = [...hand.shoe];
  const player = [...hand.player, deck.pop()];
  return { ...hand, shoe: deck, player };
}
export function bjDouble(hand) {
  if (hand.settled || hand.doubled) return hand;
  const next = bjHit({ ...hand, doubled: true });
  return { ...next, bet: hand.bet * 2 };
}
export function bjPlayDealer(hand) {
  if (hand.settled) return hand;
  const deck = [...hand.shoe];
  const dealer = [...hand.dealer];
  // Le croupier tire sa seconde carte puis complète jusqu'à 17.
  while (dealer.length < 2) dealer.push(deck.pop());
  while (bjHandValue(dealer).total < 17) dealer.push(deck.pop());
  return { ...hand, shoe: deck, dealer };
}
/** Règle finale : renvoie le montant total rendu (mise incluse), blackjack payé 3:2. */
export function bjSettle(hand) {
  const p = bjHandValue(hand.player);
  const d = bjHandValue(hand.dealer);
  const bj = isBlackjack(hand.player) && !hand.doubled;
  if (p.bust) return { outcome: 'lose', returned: 0 };
  if (bj && !isBlackjack(hand.dealer)) return { outcome: 'blackjack', returned: hand.bet * 2.5 };
  if (isBlackjack(hand.dealer) && !bj) return { outcome: 'lose', returned: 0 };
  if (bj && isBlackjack(hand.dealer)) return { outcome: 'push', returned: hand.bet };
  if (d.bust || p.total > d.total) return { outcome: 'win', returned: hand.bet * 2 };
  if (p.total === d.total) return { outcome: 'push', returned: hand.bet };
  return { outcome: 'lose', returned: 0 };
}

// ============================================================ CRAPS (Pass / Don't Pass)
export function rollDice(rng) {
  return [rng(6) + 1, rng(6) + 1];
}
export const isPointNumber = (t) => [4, 5, 6, 8, 9, 10].includes(t);

/**
 * Résout un lancer. `round` = { phase: 'comeout'|'point', point }.
 * Renvoie { phase, point, events[], returns: { pass, dontPass } } (mise incluse).
 */
export function resolveCraps(round, total) {
  const events = [];
  const returns = { pass: 0, dontPass: 0 };
  if (round.phase === 'comeout') {
    if (total === 7 || total === 11) {
      returns.pass = 1;
      events.push('pass-win');
      return { phase: 'comeout', point: null, events, returns };
    }
    if (total === 2 || total === 3 || total === 12) {
      returns.dontPass = total === 12 ? 0 : 1;
      if (total === 12) events.push('dont-push');
      events.push('pass-lose');
      return { phase: 'comeout', point: null, events, returns };
    }
    events.push('point-etabli');
    return { phase: 'point', point: total, events, returns };
  }
  if (total === round.point) {
    returns.pass = 1;
    events.push('pass-win-point');
    return { phase: 'comeout', point: null, events, returns };
  }
  if (total === 7) {
    returns.dontPass = 1;
    events.push('seven-out');
    return { phase: 'comeout', point: null, events, returns };
  }
  events.push('relance');
  return { phase: 'point', point: round.point, events, returns };
}
