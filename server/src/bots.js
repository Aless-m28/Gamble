/**
 * Bots pilotés par le serveur : 4 niveaux, profils variés, stratégies distinctes.
 * Chaque bot ne fait que proposer une intention ; la table la valide comme pour un humain.
 */
import { evaluateBest } from './holdem.js';

export const BOT_LEVELS = {
  debutant: { label: 'Débutant', betFraction: [0.08, 0.16], mistakeRate: 0.35 },
  intermediaire: { label: 'Intermédiaire', betFraction: [0.04, 0.08], mistakeRate: 0.15 },
  avance: { label: 'Avancé', betFraction: [0.025, 0.05], mistakeRate: 0.07 },
  expert: { label: 'Expert', betFraction: [0.012, 0.025], mistakeRate: 0.02 },
};
export const BOT_LEVEL_KEYS = Object.keys(BOT_LEVELS);

export const BOT_PROFILES = [
  { id: 'bot-leo', name: 'Léo', avatar: 'fox', level: 'debutant' },
  { id: 'bot-mila', name: 'Mila', avatar: 'panda', level: 'debutant' },
  { id: 'bot-hugo', name: 'Hugo', avatar: 'owl', level: 'debutant' },
  { id: 'bot-nina', name: 'Nina', avatar: 'tiger', level: 'intermediaire' },
  { id: 'bot-sacha', name: 'Sacha', avatar: 'wolf', level: 'intermediaire' },
  { id: 'bot-lina', name: 'Lina', avatar: 'falcon', level: 'intermediaire' },
  { id: 'bot-marco', name: 'Marco', avatar: 'shark', level: 'avance' },
  { id: 'bot-elena', name: 'Elena', avatar: 'viper', level: 'avance' },
  { id: 'bot-yanis', name: 'Yanis', avatar: 'wolf', level: 'avance' },
  { id: 'bot-victoire', name: 'Victoire', avatar: 'falcon', level: 'expert' },
  { id: 'bot-gaspard', name: 'Gaspard', avatar: 'owl', level: 'expert' },
  { id: 'bot-adele', name: 'Adèle', avatar: 'tiger', level: 'expert' },
];

const between = (rng, lo, hi) => lo + (hi - lo) * (rng(1000) / 1000);
const chance = (rng, p) => rng(10000) / 10000 < p;
const clampBet = (v, min, max, balance) => Math.max(min, Math.min(max, Math.floor(v), Math.floor(balance)));

/** Choisit des bots pour compléter une table (profils et niveaux mélangés). */
export function pickBots(count, level = null, exclude = []) {
  const pool = BOT_PROFILES.filter((b) => !exclude.includes(b.id) && (!level || b.level === level));
  const list = [...pool];
  const out = [];
  while (out.length < count && list.length > 0) {
    const i = Math.floor(Math.random() * list.length);
    const [b] = list.splice(i, 1);
    out.push({ ...b, isBot: true });
  }
  return out;
}

/** Mise de roulette du bot : renvoie des mises {type, selector, amount}. */
export function botRouletteBets(level, rng, balance, minBet, maxBet) {
  const cfg = BOT_LEVELS[level] ?? BOT_LEVELS.intermediaire;
  const stake = clampBet(balance * between(rng, ...cfg.betFraction), minBet, maxBet, balance);
  const bets = [];
  switch (level) {
    case 'debutant': {
      // Le débutant mise au hasard, parfois sur un plein, souvent une seule zone.
      const r = rng(10);
      if (r < 4) bets.push({ type: 'straight', selector: rng(37), amount: stake });
      else if (r < 7) bets.push({ type: 'red', selector: 0, amount: stake });
      else bets.push({ type: 'dozen', selector: 1 + rng(3), amount: stake });
      break;
    }
    case 'intermediaire':
      if (chance(rng, 0.6)) bets.push({ type: rng(2) ? 'red' : 'black', selector: 0, amount: stake });
      else if (chance(rng, 0.5)) bets.push({ type: 'dozen', selector: 1 + rng(3), amount: stake });
      else bets.push({ type: 'straight', selector: rng(37), amount: Math.max(minBet, Math.floor(stake / 2)) });
      break;
    case 'avance': {
      const even = rng(2) ? 'red' : 'black';
      bets.push({ type: even, selector: 0, amount: clampBet(stake * 0.7, minBet, maxBet, balance) });
      if (chance(rng, 0.5)) bets.push({ type: 'column', selector: 1 + rng(3), amount: clampBet(stake * 0.3, minBet, maxBet, balance) });
      break;
    }
    default: {
      // Expert : mises plates et serrées sur les chances simples, filet sur une douzaine.
      bets.push({ type: rng(2) ? 'red' : 'black', selector: 0, amount: stake });
      if (chance(rng, 0.3)) bets.push({ type: 'dozen', selector: 1 + rng(3), amount: clampBet(stake * 0.25, minBet, maxBet, balance) });
      break;
    }
  }
  // Ne jamais dépasser le solde.
  let total = bets.reduce((s, b) => s + b.amount, 0);
  while (total > balance && bets.length > 0) {
    const b = bets[bets.length - 1];
    const cut = Math.min(b.amount, total - balance);
    b.amount -= cut;
    if (b.amount < minBet) bets.pop();
    total = bets.reduce((s, x) => s + x.amount, 0);
  }
  return bets;
}

/** Blackjack : renvoie 'hit' | 'stand' | 'double'. */
export function botBlackjackAction(level, total, soft, isTwoCards, dealerUp, rng) {
  const cfg = BOT_LEVELS[level] ?? BOT_LEVELS.intermediaire;
  // Stratégie de base simplifiée (croupier : tire jusqu'à 17, sans carte cachée).
  const basic = () => {
    if (soft) {
      if (total >= 19) return 'stand';
      if (total === 18) return dealerUp >= 9 ? 'hit' : 'stand';
      if (isTwoCards && total <= 18 && total >= 13 && dealerUp <= 6) return 'double';
      return 'hit';
    }
    if (total >= 17) return 'stand';
    if (total >= 13) return dealerUp <= 6 ? 'stand' : 'hit';
    if (total === 12) return dealerUp >= 4 && dealerUp <= 6 ? 'stand' : 'hit';
    if (total === 11) return isTwoCards ? 'double' : 'hit';
    if (total === 10) return isTwoCards && dealerUp <= 9 ? 'double' : 'hit';
    if (total === 9) return isTwoCards && dealerUp >= 3 && dealerUp <= 6 ? 'double' : 'hit';
    return 'hit';
  };
  if (level === 'debutant') {
    // Le débutant suit une règle naïve et fait des erreurs.
    if (chance(rng, cfg.mistakeRate)) return total >= 12 && total <= 16 && dealerUp >= 7 ? 'stand' : total < 17 ? 'hit' : 'stand';
    return total >= 17 ? 'stand' : 'hit';
  }
  if (level === 'intermediaire' && chance(rng, cfg.mistakeRate)) {
    // Erreur classique : reste sur 12-16 contre une carte forte.
    if (total >= 12 && total <= 16) return 'stand';
  }
  if ((level === 'avance' || level === 'expert') && chance(rng, cfg.mistakeRate)) {
    // Rarissime : tire sur 17 dur.
    if (!soft && total === 17 && dealerUp >= 10) return 'hit';
  }
  const move = basic();
  if (move === 'double' && level === 'expert' && dealerUp >= 10 && total < 11) return 'hit';
  return move;
}

/** Baccarat : renvoie {player, banker, tie}. */
export function botBaccaratBets(level, rng, balance, minBet, maxBet) {
  const cfg = BOT_LEVELS[level] ?? BOT_LEVELS.intermediaire;
  const stake = clampBet(balance * between(rng, ...cfg.betFraction), minBet, maxBet, balance);
  const bets = { player: 0, banker: 0, tie: 0 };
  if (level === 'debutant') {
    const r = rng(10);
    if (r < 4) bets.player = stake;
    else if (r < 8) bets.banker = stake;
    else bets.tie = Math.max(minBet, Math.floor(stake / 4));
  } else if (level === 'intermediaire') {
    bets[rng(2) ? 'player' : 'banker'] = stake;
    if (chance(rng, 0.2)) bets.tie = Math.max(minBet, Math.floor(stake / 4));
  } else {
    // Avancé et expert : la Banque (commission 5 %) est le choix mathématique.
    bets.banker = level === 'expert' ? clampBet(stake, minBet, maxBet, balance) : stake;
    if (level === 'avance' && chance(rng, 0.1)) bets.player = Math.max(minBet, Math.floor(stake / 2));
  }
  return bets;
}

/** Craps : renvoie {pass, dontPass}. */
export function botCrapsBets(level, rng, balance, minBet, maxBet) {
  const cfg = BOT_LEVELS[level] ?? BOT_LEVELS.intermediaire;
  const stake = clampBet(balance * between(rng, ...cfg.betFraction), minBet, maxBet, balance);
  if (level === 'debutant') return rng(5) === 0 ? { pass: 0, dontPass: stake } : { pass: stake, dontPass: 0 };
  if (level === 'intermediaire') {
    const pass = chance(rng, 0.8) ? stake : 0;
    const dontPass = pass === 0 || chance(rng, 0.25) ? Math.max(minBet, Math.floor(stake / 2)) : 0;
    return { pass, dontPass };
  }
  return { pass: stake, dontPass: 0 };
}

/**
 * Poker Texas Hold'em : renvoie une intention {type:'fold'|'check'|'call'|'raise', amount?}.
 * `ctx` : { hole, community, legal, pot, rng }
 */
export function botPokerAction(level, ctx) {
  const { hole, community, legal, pot, rng } = ctx;
  const cfg = BOT_LEVELS[level] ?? BOT_LEVELS.intermediaire;
  const raiseTo = (mult) => Math.min(legal.maxRaise, Math.max(legal.minRaise, Math.round((legal.call + pot * mult) / 10) * 10 || legal.minRaise));
  const cards = [...hole, ...community];
  // Force de la main entre 0 et 1.
  let strength;
  if (community.length === 0) {
    const [a, b] = hole.map((c) => '23456789TJQKA'.indexOf(c.r === '10' ? 'T' : c.r) + 2).sort((x, y) => y - x);
    const pair = a === b;
    const suited = hole[0].s === hole[1].s;
    strength = Math.min(1, (a + b) / 30 + (pair ? 0.3 : 0) + (suited ? 0.06 : 0));
  } else {
    const v = evaluateBest(cards);
    strength = Math.min(1, v.cat / 8 + (v.tie[0] ?? 0) / 40);
  }
  const toCall = legal.call;

  if (level === 'debutant') {
    // Joue presque tout, paie trop souvent, relance au hasard.
    if (toCall === 0) {
      if (chance(rng, 0.15)) return { type: 'raise', amount: legal.minRaise };
      return { type: 'check' };
    }
    if (chance(rng, 0.08 + cfg.mistakeRate * 0.2)) return { type: 'fold' };
    if (chance(rng, 0.1) && legal.canRaise) return { type: 'raise', amount: legal.minRaise };
    return { type: 'call' };
  }
  if (level === 'intermediaire') {
    if (toCall === 0) {
      if (strength > 0.55 && legal.canRaise && chance(rng, 0.55)) return { type: 'raise', amount: raiseTo(0.5) };
      return strength > 0.3 && chance(rng, 0.25) && legal.canRaise ? { type: 'raise', amount: legal.minRaise } : { type: 'check' };
    }
    const odds = toCall / (pot + toCall);
    if (strength < odds + 0.12) return { type: 'fold' };
    if (strength > 0.7 && legal.canRaise && chance(rng, 0.5)) return { type: 'raise', amount: raiseTo(0.6) };
    return { type: 'call' };
  }
  if (level === 'avance') {
    const bluff = chance(rng, 0.12);
    if (toCall === 0) {
      if (strength > 0.6 || bluff) return legal.canRaise && chance(rng, 0.6) ? { type: 'raise', amount: raiseTo(strength > 0.6 ? 0.7 : 0.45) } : { type: 'check' };
      return { type: 'check' };
    }
    if (strength < 0.45 + toCall / (pot + toCall) * 0.5) return { type: 'fold' };
    if (strength > 0.72 && legal.canRaise && chance(rng, 0.6)) return { type: 'raise', amount: raiseTo(0.8) };
    return { type: 'call' };
  }
  // Expert : serré, agressif avec les bonnes mains, calcule les cotes, bluffe très peu.
  const potOdds = toCall / (pot + toCall || 1);
  if (toCall === 0) {
    if (strength > 0.68 && legal.canRaise) return { type: 'raise', amount: raiseTo(strength > 0.85 ? 0.9 : 0.6) };
    if (chance(rng, 0.06) && legal.canRaise) return { type: 'raise', amount: legal.minRaise };
    return { type: 'check' };
  }
  if (strength < potOdds + 0.18) return { type: 'fold' };
  if (strength > 0.78 && legal.canRaise && chance(rng, 0.65)) return { type: 'raise', amount: raiseTo(1) };
  return { type: 'call' };
}
