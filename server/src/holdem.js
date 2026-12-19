/**
 * Texas Hold'em (cash game et Sit & Go) côté serveur : évaluation des mains,
 * tours de mise, relances, all-in, cagnottes secondaires (side pots) et partage.
 * Les joueurs ne choisissent que leur action ; le moteur valide chaque coup.
 */
import { shuffle } from './rng.js';

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['♠', '♥', '♦', '♣'];
export function createDeck(rng) {
  const deck = [];
  for (const s of SUITS) for (const r of RANKS) deck.push({ r, s });
  return shuffle(deck, rng);
}
const rankVal = (r) => RANKS.indexOf(r) + 2;

/** Évalue exactement 5 cartes -> { cat, tie } ; plus grand = meilleur. */
export function evaluateFive(cards) {
  const ranks = cards.map((c) => rankVal(c.r)).sort((a, b) => b - a);
  const flush = cards.every((c) => c.s === cards[0].s);
  const counts = new Map();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  // Quinte (roue A-2-3-4-5 acceptée).
  const uniq = [...new Set(ranks)];
  let straight = false;
  let high = uniq[0];
  if (uniq.length === 5) {
    let consecutive = true;
    for (let i = 0; i < 4; i++) if (uniq[i] - uniq[i + 1] !== 1) consecutive = false;
    if (consecutive) straight = true;
    else if (uniq[0] === 14 && uniq[1] === 5 && uniq[2] === 4 && uniq[3] === 3 && uniq[4] === 2) { straight = true; high = 5; }
  }
  if (straight && flush) return { cat: 8, tie: [high] };
  if (groups[0][1] === 4) return { cat: 7, tie: [groups[0][0], groups[1][0]] };
  if (groups[0][1] === 3 && groups[1][1] === 2) return { cat: 6, tie: [groups[0][0], groups[1][0]] };
  if (flush) return { cat: 5, tie: ranks };
  if (straight) return { cat: 4, tie: [high] };
  if (groups[0][1] === 3) return { cat: 3, tie: [groups[0][0], ...groups.slice(1).map((g) => g[0])] };
  if (groups[0][1] === 2 && groups[1][1] === 2) return { cat: 2, tie: [groups[0][0], groups[1][0], groups[2][0]] };
  if (groups[0][1] === 2) return { cat: 1, tie: [groups[0][0], ...groups.slice(1).map((g) => g[0])] };
  return { cat: 0, tie: ranks };
}
export function compareValues(a, b) {
  if (a.cat !== b.cat) return a.cat - b.cat;
  for (let i = 0; i < Math.max(a.tie.length, b.tie.length); i++) {
    const d = (a.tie[i] ?? 0) - (b.tie[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
/** Meilleure main de 5 cartes parmi 5 à 7 cartes. */
export function evaluateBest(cards) {
  let best = null;
  const n = cards.length;
  const pick = (start, chosen) => {
    if (chosen.length === 5) {
      const v = evaluateFive(chosen);
      if (!best || compareValues(v, best) > 0) best = v;
      return;
    }
    for (let i = start; i < n; i++) pick(i + 1, [...chosen, cards[i]]);
  };
  pick(0, []);
  return best;
}

/**
 * Crée une main. `players` : [{ id, name, isBot, level, stack }].
 * Renvoie l'état de la main (sans les cartes cachées des adversaires).
 */
export function createHand({ players, sb, bb, button, rng }) {
  const seats = players.map((p) => ({
    id: p.id, name: p.name, isBot: !!p.isBot, level: p.level ?? null, stack: p.stack,
    hole: [], folded: false, allIn: false, bet: 0, totalBet: 0, acted: false,
  }));
  const deck = createDeck(rng);
  const n = seats.length;
  const sbIdx = n === 2 ? button : (button + 1) % n;
  const bbIdx = (sbIdx + 1) % n;
  const post = (idx, amount, allIn) => {
    const p = seats[idx];
    const pay = Math.min(p.stack, amount);
    p.stack -= pay;
    p.bet += pay;
    p.totalBet += pay;
    if (allIn || p.stack === 0) { p.allIn = true; if (p.stack === 0) p.allIn = true; }
  };
  post(sbIdx, sb);
  post(bbIdx, bb);
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) seats[(button + 1 + i) % n].hole.push(deck.pop());
  const hand = {
    seats, deck, sb, bb, button, phase: 'preflop', community: [], pot: 0,
    currentBet: bb, minRaise: bb, actor: null, boardDone: false, result: null,
  };
  hand.actor = nextActor(hand, bbIdx);
  // Cas particulier : tout le monde est all-in dès les blindes.
  if (hand.actor === null) runBoard(hand);
  return hand;
}

const canAct = (p) => !p.folded && !p.allIn;
function nextActor(hand, from) {
  const n = hand.seats.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    const p = hand.seats[i];
    if (canAct(p) && (!p.acted || p.bet < hand.currentBet)) return i;
  }
  return null;
}

/** Actions légales pour le joueur `idx` (null si ce n'est pas son tour). */
export function legalActions(hand, idx) {
  if (hand.phase === 'showdown' || hand.phase === 'handover' || hand.actor !== idx) return null;
  const p = hand.seats[idx];
  if (!p || !canAct(p)) return null;
  const toCall = Math.min(p.stack, hand.currentBet - p.bet);
  return {
    canCheck: hand.currentBet === p.bet,
    call: toCall,
    canFold: true,
    canRaise: p.stack > toCall,
    minRaise: hand.currentBet + hand.minRaise,
    maxRaise: p.bet + p.stack,
    canAllIn: p.stack > 0,
  };
}

function collect(hand) {
  for (const p of hand.seats) {
    hand.pot += p.bet;
    p.bet = 0;
    p.acted = false;
  }
  hand.currentBet = 0;
  hand.minRaise = hand.bb;
}

/** Applique une action validée. Renvoie { ok } ou { ok:false, error }. */
export function act(hand, idx, action) {
  const legal = legalActions(hand, idx);
  if (!legal) return { ok: false, error: "Ce n'est pas votre tour." };
  const p = hand.seats[idx];
  const type = action?.type;
  if (type === 'fold') {
    p.folded = true;
    p.acted = true;
  } else if (type === 'check') {
    if (!legal.canCheck) return { ok: false, error: 'Impossible de checker : une mise est à suivre.' };
    p.acted = true;
  } else if (type === 'call') {
    const pay = legal.call;
    p.stack -= pay;
    p.bet += pay;
    p.totalBet += pay;
    if (p.stack === 0) p.allIn = true;
    p.acted = true;
  } else if (type === 'raise') {
    const to = action.amount;
    if (!Number.isInteger(to)) return { ok: false, error: 'Montant invalide.' };
    const maxTo = legal.maxRaise;
    const minTo = Math.min(legal.minRaise, maxTo);
    if (to < minTo && to !== maxTo) return { ok: false, error: `Relance minimale : ${minTo}.` };
    if (to > maxTo) return { ok: false, error: 'Relance supérieure à votre tapis.' };
    if (to <= hand.currentBet) return { ok: false, error: 'Relance trop faible.' };
    const pay = to - p.bet;
    p.stack -= pay;
    p.bet = to;
    p.totalBet += pay;
    if (p.stack === 0) p.allIn = true;
    const raiseBy = to - hand.currentBet;
    if (raiseBy >= hand.minRaise) hand.minRaise = raiseBy;
    hand.currentBet = to;
    for (let i = 0; i < hand.seats.length; i++) if (i !== idx && canAct(hand.seats[i])) hand.seats[i].acted = false;
    p.acted = true;
  } else if (type === 'allin') {
    const to = p.bet + p.stack;
    const pay = p.stack;
    p.stack = 0;
    p.bet = to;
    p.totalBet += pay;
    p.allIn = true;
    if (to > hand.currentBet) {
      const raiseBy = to - hand.currentBet;
      if (raiseBy >= hand.minRaise) hand.minRaise = raiseBy;
      hand.currentBet = to;
      for (let i = 0; i < hand.seats.length; i++) if (i !== idx && canAct(hand.seats[i])) hand.seats[i].acted = false;
    }
    p.acted = true;
  } else {
    return { ok: false, error: 'Action inconnue.' };
  }

  const live = hand.seats.filter((s) => !s.folded);
  if (live.length === 1) return endHand(hand, live[0]);
  const next = nextActor(hand, idx);
  if (next === null) {
    // Tour terminé : on collecte et on passe à la rue suivante (ou on court le tableau).
    collect(hand);
    if (hand.phase === 'river') return showdown(hand);
    const actors = hand.seats.filter(canAct).length;
    if (actors <= 1) return runBoard(hand);
    dealNext(hand);
    hand.actor = nextActor(hand, hand.button);
    if (hand.actor === null) return runBoard(hand);
  } else {
    hand.actor = next;
  }
  return { ok: true };
}

function dealNext(hand) {
  if (hand.phase === 'preflop') { hand.community.push(hand.deck.pop(), hand.deck.pop(), hand.deck.pop()); hand.phase = 'flop'; }
  else if (hand.phase === 'flop') { hand.community.push(hand.deck.pop()); hand.phase = 'turn'; }
  else if (hand.phase === 'turn') { hand.community.push(hand.deck.pop()); hand.phase = 'river'; }
}
function runBoard(hand) {
  collect(hand);
  while (hand.phase !== 'river' && hand.phase !== 'showdown' && hand.phase !== 'handover') dealNext(hand);
  return showdown(hand);
}

/** Cagnottes : chaque niveau de mise forme une cagnotte avec ses ayants droit. */
export function buildPots(seats) {
  const levels = [...new Set(seats.filter((s) => s.totalBet > 0).map((s) => s.totalBet))].sort((a, b) => a - b);
  const pots = [];
  let prev = 0;
  for (const level of levels) {
    const contributors = seats.filter((s) => s.totalBet >= level);
    const amount = (level - prev) * contributors.length;
    if (amount > 0) pots.push({ amount, eligible: contributors.filter((s) => !s.folded).map((s) => s.id) });
    prev = level;
  }
  return pots;
}

function endHand(hand, winner) {
  collect(hand);
  winner.stack += hand.pot;
  hand.result = { type: 'fold', winners: [winner.id], pot: hand.pot, payouts: { [winner.id]: hand.pot }, revealed: [] };
  hand.pot = 0;
  hand.phase = 'handover';
  hand.actor = null;
  return { ok: true };
}

function showdown(hand) {
  const contenders = hand.seats.filter((s) => !s.folded);
  const evaluated = contenders.map((p) => {
    const all = [...p.hole, ...hand.community];
    return { id: p.id, hole: p.hole, value: all.length >= 5 ? evaluateBest(all) : null, hand: all.length >= 5 ? describe(evaluateBest(all)) : '' };
  });
  const pots = buildPots(hand.seats);
  const payouts = {};
  for (const pot of pots) {
    const runners = evaluated.filter((e) => pot.eligible.includes(e.id) && e.value);
    if (runners.length === 0) continue;
    let best = runners[0].value;
    for (const r of runners) if (compareValues(r.value, best) > 0) best = r.value;
    const winners = runners.filter((r) => compareValues(r.value, best) === 0);
    const share = Math.floor(pot.amount / winners.length);
    let remainder = pot.amount - share * winners.length;
    // Le reste (jeton impair) va au premier gagnant après le bouton.
    const ordered = [...winners].sort((a, b) => seatOrderFromButton(hand, a.id) - seatOrderFromButton(hand, b.id));
    for (const w of ordered) {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder--;
      payouts[w.id] = (payouts[w.id] ?? 0) + share + extra;
    }
  }
  for (const p of hand.seats) if (payouts[p.id]) p.stack += payouts[p.id];
  const winners = [...new Set(evaluated.filter((e) => payouts[e.id]).map((e) => e.id))];
  hand.result = {
    type: 'showdown',
    winners,
    pot: pots.reduce((s, p) => s + p.amount, 0),
    payouts,
    revealed: evaluated.map((e) => ({ id: e.id, hole: e.hole, hand: e.hand })),
  };
  hand.pot = 0;
  hand.phase = 'showdown';
  hand.actor = null;
  return { ok: true };
}
function seatOrderFromButton(hand, id) {
  const idx = hand.seats.findIndex((s) => s.id === id);
  return (idx - hand.button - 1 + hand.seats.length) % hand.seats.length;
}

const CAT_LABEL = ['Carte haute', 'Paire', 'Deux paires', 'Brelan', 'Quinte', 'Couleur', 'Full', 'Carré', 'Quinte flush'];
const RANK_LABEL = { 11: 'Valet', 12: 'Dame', 13: 'Roi', 14: 'As' };
export function describe(v) {
  if (!v) return '';
  const main = CAT_LABEL[v.cat];
  if (v.cat === 5 || v.cat === 0) return `${main} (${RANK_LABEL[v.tie[0]] ?? v.tie[0]})`;
  if (v.cat === 4 || v.cat === 8) return `${main} (${RANK_LABEL[v.tie[0]] ?? v.tie[0]})`;
  const top = v.tie[0];
  return `${main} (${RANK_LABEL[top] ?? top})`;
}
