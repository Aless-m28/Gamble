/**
 * Phase bonus 12 — Nouvelles salles & nouveaux jeux : logique pure (testée).
 * 5 jeux complets : Roulette française (La Partage / En Prison), Blackjack Double Exposure,
 * Baccarat Banque, Guerre de cartes, Dé du Kraken (dé original) + machine à sous Cascade 243.
 * 2 salles thématiques : Salon Astral et Taverne du Pirate.
 * Saison 2 « Croisière Astrale » : récompenses et cosmétiques exclusifs.
 * Tout est jouable en solo local ; le serveur porte les mêmes règles (server/src/p12.js).
 */
export type P12GameId = 'roulette-fr' | 'double-exposure' | 'baccarat-banque' | 'war' | 'kraken-dice' | 'cascade-243';
export type Rng = () => number;

// ------------------------------------------------------------------ CARTES
export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
export interface Card { rank: Rank; suit: Suit }
export const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export function makeDeck(): Card[] {
  const out: Card[] = [];
  for (const s of SUITS) for (const r of RANKS) out.push({ rank: r, suit: s });
  return out;
}
export function shuffle<T>(arr: readonly T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)) % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
export function cardValue(c: Card, aceHigh = false): number {
  if (c.rank === 'A') return aceHigh ? 11 : 1;
  if (c.rank === 'J' || c.rank === 'Q' || c.rank === 'K') return 10;
  return Number(c.rank);
}
/** Total blackjack : les as valent 11 puis 1 si nécessaire. */
export function handTotal(cards: readonly Card[]): { total: number; soft: boolean } {
  let total = 0; let aces = 0;
  for (const c of cards) { if (c.rank === 'A') { aces += 1; total += 11; } else total += cardValue(c); }
  let soft = aces > 0;
  while (total > 21 && aces > 0) { total -= 10; aces -= 1; soft = aces > 0; }
  return { total, soft };
}
/** Rang de main de baccara : 0-9 (les figures et dix valent 0). */
export function baccaratTotal(cards: readonly Card[]): number {
  let t = 0;
  for (const c of cards) { if (c.rank === 'A') t += 1; else if (c.rank === 'J' || c.rank === 'Q' || c.rank === 'K' || c.rank === '10') t += 0; else t += Math.min(9, Number(c.rank)); }
  return t % 10;
}
export function isBlackjack(cards: readonly Card[]): boolean { return cards.length === 2 && handTotal(cards).total === 21; }
export function cardLabel(c: Card): string { return `${c.rank}${c.suit === 'S' ? '♠' : c.suit === 'H' ? '♥' : c.suit === 'D' ? '♦' : '♣'}`; }

// ------------------------------------------------------------------ ROULETTE FRANÇAISE (La Partage / En Prison)
export const FR_WHEEL: readonly number[] = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export type FrBet = 'rouge' | 'noir' | 'pair' | 'impair' | 'manque' | 'passe' | 'douzaine1' | 'douzaine2' | 'douzaine3' | 'plein';
export interface RouletteFrInput { bet: number; wager: FrBet; number?: number; rng: Rng; enPrison?: boolean; prison?: boolean }
export interface RouletteFrResult { spin: number; color: 'rouge' | 'noir' | 'vert'; win: number; net: number; outcome: 'gagne' | 'perdu' | 'partage' | 'prison' | 'relance'; keptInPrison: boolean }
export function frWheelSpin(rng: Rng): number { return FR_WHEEL[Math.min(FR_WHEEL.length - 1, Math.floor(rng() * FR_WHEEL.length))]!; }
export function frColor(n: number): 'rouge' | 'noir' | 'vert' { if (n === 0) return 'vert'; return n % 2 === 0 ? 'noir' : 'rouge'; }
export function frPayout(wager: FrBet, n: number): number {
  if (n === 0) return 0;
  switch (wager) {
    case 'rouge': return n % 2 === 1 ? 2 : 0;
    case 'noir': return n % 2 === 0 ? 2 : 0;
    case 'pair': return n % 2 === 0 ? 2 : 0;
    case 'impair': return n % 2 === 1 ? 2 : 0;
    case 'manque': return n <= 18 ? 2 : 0;
    case 'passe': return n >= 19 ? 2 : 0;
    case 'douzaine1': return n <= 12 ? 3 : 0;
    case 'douzaine2': return n >= 13 && n <= 24 ? 3 : 0;
    case 'douzaine3': return n >= 25 ? 3 : 0;
    default: return 0;
  }
}
/**
 * Un tour de roulette française. Sur le 0 :
 *  - La Partage : la moitié de la mise est rendue (partage) ;
 *  - En Prison : la mise entière est mise en prison et rejouée au tour suivant (`prison: true`),
 *    si le 0 tombe encore la mise est perdue.
 */
export function playRouletteFr(input: RouletteFrInput): RouletteFrResult {
  const bet = Math.max(1, Math.round(input.bet));
  const spin = input.wager === 'plein' && Number.isInteger(input.number) && (input.number as number) >= 0 && (input.number as number) <= 36
    ? (input.number as number) : frWheelSpin(input.rng);
  const color = frColor(spin);
  if (spin === 0) {
    if (input.prison) return { spin, color, win: 0, net: -bet, outcome: 'perdu', keptInPrison: false };
    if (input.wager === 'plein') { const win = bet * 36; return { spin, color, win, net: win - bet, outcome: 'gagne', keptInPrison: false }; }
    if (input.wager === 'rouge' || input.wager === 'noir' || input.wager === 'pair' || input.wager === 'impair' || input.wager === 'manque' || input.wager === 'passe') {
      if (input.enPrison) return { spin, color, win: 0, net: 0, outcome: 'prison', keptInPrison: true };
      const back = Math.floor(bet / 2);
      return { spin, color, win: back, net: back - bet, outcome: 'partage', keptInPrison: false };
    }
    return { spin, color, win: 0, net: -bet, outcome: 'perdu', keptInPrison: false };
  }
  const mult = input.wager === 'plein' ? (spin === input.number ? 36 : 0) : frPayout(input.wager, spin);
  const win = mult * bet;
  return { spin, color, win, net: win - bet, outcome: win > 0 ? 'gagne' : 'perdu', keptInPrison: false };
}

// ------------------------------------------------------------------ BLACKJACK DOUBLE EXPOSURE
export interface DoubleExposureResult {
  player: Card[]; dealer: Card[]; playerTotal: number; dealerTotal: number; win: number; net: number;
  outcome: 'blackjack' | 'gagne' | 'egalite' | 'perdu' | 'trop' | 'croupier_trop';
}
/**
 * Blackjack Double Exposure : croupier a ses 2 cartes visibles dès le départ, le joueur voit
 * les deux mains ; le blackjack naturel du joueur paie 1:1 (règle standard de cette variante),
 * le croupier s'arrête à 17 (18 si 17 est un as mou ? non : 17 dur, et 17+ mou).
 */
export function playDoubleExposure(bet: number, deck: readonly Card[], rng: Rng): DoubleExposureResult {
  const shoe = deck.length >= 5 ? [...deck] : shuffle(makeDeck(), rng);
  const player = [shoe[0]!, shoe[2]!];
  const dealer = [shoe[1]!, shoe[3]!];
  let idx = 4;
  const b = Math.max(1, Math.round(bet));
  let pt = handTotal(player);
  if (pt.total < 21 && !pt.soft) {
    while (pt.total < 17) { player.push(shoe[idx]!); idx += 1; pt = handTotal(player); }
  } else if (pt.total < 21 && pt.soft) {
    while (pt.total < 18) { player.push(shoe[idx]!); idx += 1; pt = handTotal(player); if (!pt.soft) break; }
  }
  let dt = handTotal(dealer);
  while (dt.total < 17) { dealer.push(shoe[idx]!); idx += 1; dt = handTotal(dealer); }
  const pBJ = isBlackjack(player);
  const dBJ = isBlackjack(dealer);
  if (pt.total > 21) return { player, dealer, playerTotal: pt.total, dealerTotal: dt.total, win: 0, net: -b, outcome: 'trop' };
  if (dt.total > 21) return { player, dealer, playerTotal: pt.total, dealerTotal: dt.total, win: b * 2, net: b, outcome: 'croupier_trop' };
  if (pBJ && !dBJ) return { player, dealer, playerTotal: pt.total, dealerTotal: dt.total, win: b * 2, net: b, outcome: 'blackjack' };
  if (pt.total > dt.total) return { player, dealer, playerTotal: pt.total, dealerTotal: dt.total, win: b * 2, net: b, outcome: 'gagne' };
  if (pt.total === dt.total) return { player, dealer, playerTotal: pt.total, dealerTotal: dt.total, win: b, net: 0, outcome: 'egalite' };
  return { player, dealer, playerTotal: pt.total, dealerTotal: dt.total, win: 0, net: -b, outcome: dBJ ? 'perdu' : 'perdu' };
}

// ------------------------------------------------------------------ BACCARAT BANQUE
export type BanqueBet = 'banque' | 'joueur' | 'egalite';
export interface BaccaratBanqueResult { player: Card[]; banquier: Card[]; playerTotal: number; banquierTotal: number; win: number; net: number; outcome: 'banque' | 'joueur' | 'egalite' }
/** Baccara Banque : la banque est tenue par le casino ; commission de 5 % sur Banque gagnante, Banque paie 0,95:1, Joueur 1:1, Égalité 8:1. */
export function playBaccaratBanque(bet: number, side: BanqueBet, rng: Rng): BaccaratBanqueResult {
  const shoe = shuffle(makeDeck(), rng);
  const player = [shoe[0]!, shoe[2]!];
  const banquier = [shoe[1]!, shoe[3]!];
  let pt = baccaratTotal(player); let bt = baccaratTotal(banquier);
  if (pt < 8 && bt < 8) {
    let pThird: Card | null = null;
    if (pt <= 5) { pThird = shoe[4]!; player.push(pThird); pt = baccaratTotal(player); }
    const pVal = pThird ? (pThird.rank === 'A' ? 1 : Math.min(9, cardValue(pThird) || 0)) : null;
    const drawBanker = pThird === null ? bt <= 5 : (() => {
      if (bt <= 2) return true; if (bt >= 7) return false;
      if (bt === 3) return pVal !== 8; if (bt === 4) return pVal! >= 2 && pVal! <= 7;
      if (bt === 5) return pVal! >= 4 && pVal! <= 7; return pVal! >= 6 && pVal! <= 7;
    })();
    if (drawBanker) { banquier.push(shoe[5]!); bt = baccaratTotal(banquier); }
  }
  const b = Math.max(1, Math.round(bet));
  const outcome = pt > bt ? 'joueur' : bt > pt ? 'banque' : 'egalite';
  let win = 0;
  if (outcome === 'egalite') {
    // Égalité : les mises Joueur et Banque sont rendues (push), la mise Égalité paie 8:1.
    win = side === 'egalite' ? b * 9 : b;
  } else if (side === outcome) {
    if (outcome === 'joueur') win = b * 2;
    else win = Math.floor(b * 1.95);
  }
  return { player, banquier, playerTotal: pt, banquierTotal: bt, win, net: win - b, outcome };
}

// ------------------------------------------------------------------ GUERRE DE CARTES
export interface WarResult { player: Card; dealer: Card; tie: boolean; war: boolean; playerWar: Card[]; dealerWar: Card[]; win: number; net: number; outcome: 'gagne' | 'perdu' | 'egalite' }
/** Guerre de cartes : une carte chacun, plus forte gagne 1:1. Égalité : « bataille » (1 carte cachée + 1 carte visible), ou égalité simple si `simpleTie` (mise rendue). */
export function playWar(bet: number, rng: Rng, simpleTie = false): WarResult {
  const shoe = shuffle(makeDeck(), rng);
  const val = (c: Card) => (c.rank === 'A' ? 14 : cardValue(c));
  const p = shoe[0]!; const d = shoe[1]!;
  const b = Math.max(1, Math.round(bet));
  if (val(p) > val(d)) return { player: p, dealer: d, tie: false, war: false, playerWar: [], dealerWar: [], win: b * 2, net: b, outcome: 'gagne' };
  if (val(p) < val(d)) return { player: p, dealer: d, tie: false, war: false, playerWar: [], dealerWar: [], win: 0, net: -b, outcome: 'perdu' };
  if (simpleTie) return { player: p, dealer: d, tie: true, war: false, playerWar: [], dealerWar: [], win: b, net: 0, outcome: 'egalite' };
  const pw = shoe.slice(2, 4); const dw = shoe.slice(4, 6);
  const wv = (cards: Card[]) => val(cards[1]!);
  if (wv(pw) > wv(dw)) return { player: p, dealer: d, tie: true, war: true, playerWar: pw, dealerWar: dw, win: b * 2, net: b, outcome: 'gagne' };
  if (wv(pw) < wv(dw)) return { player: p, dealer: d, tie: true, war: true, playerWar: pw, dealerWar: dw, win: 0, net: -b, outcome: 'perdu' };
  return { player: p, dealer: d, tie: true, war: true, playerWar: pw, dealerWar: dw, win: b, net: 0, outcome: 'egalite' };
}

// ------------------------------------------------------------------ DÉ DU KRAKEN (jeu de dés original)
export type KrakenBet = 'tentacule' | 'kraken' | 'tempete' | 'tresor';
export interface KrakenResult { d1: number; d2: number; d3: number; sum: number; kind: 'kraken' | 'tempete' | 'tentacule' | 'tresor' | 'rien'; multiplier: number; win: number; net: number }
/**
 * Dé du Kraken : 3 dés. Mises :
 *  - tentacule : un triplet (3 dés identiques) paie ×8 ;
 *  - kraken : somme 12 ou 15 paie ×4 ;
 *  - tempete : somme ≥ 16 ou ≤ 5 paie ×2 ;
 *  - tresor : un double + un 6 paie ×3 ;
 *  - sinon perdu. Le triplet de 6 (666) est « Kraken royal » : ×12.
 */
export function playKrakenDice(bet: number, wager: KrakenBet, rng: Rng): KrakenResult {
  const roll = () => 1 + Math.min(5, Math.floor(rng() * 6));
  const d1 = roll(); const d2 = roll(); const d3 = roll();
  const sum = d1 + d2 + d3;
  const triple = d1 === d2 && d2 === d3;
  const double6 = ((d1 === d2 || d1 === d3 || d2 === d3) && (d1 === 6 || d2 === 6 || d3 === 6) && !triple);
  const b = Math.max(1, Math.round(bet));
  let kind: KrakenResult['kind'] = 'rien'; let multiplier = 0;
  if (wager === 'tentacule' && triple) { kind = 'tentacule'; multiplier = d1 === 6 ? 40 : 34; }
  else if (wager === 'kraken' && (sum === 12 || sum === 15)) { kind = 'kraken'; multiplier = 6; }
  else if (wager === 'tempete' && (sum >= 16 || sum <= 5)) { kind = 'tempete'; multiplier = 10; }
  else if (wager === 'tresor' && double6) { kind = 'tresor'; multiplier = 7; }
  const win = multiplier * b;
  return { d1, d2, d3, sum, kind, multiplier, win, net: win - b };
}

// ------------------------------------------------------------------ MACHINE À SOUS CASCADE 243
export interface CascadeSymbol { id: string; weight: number; pay: [number, number, number, number, number] }
export const CASCADE_SYMBOLS: readonly CascadeSymbol[] = [
  { id: 'ankh', weight: 2, pay: [0, 0, 0.022, 0.074, 0.22] },
  { id: 'comete', weight: 4, pay: [0, 0, 0.017, 0.055, 0.165] },
  { id: 'cristal', weight: 7, pay: [0, 0, 0.013, 0.04, 0.11] },
  { id: 'planete', weight: 10, pay: [0, 0, 0.009, 0.03, 0.083] },
  { id: 'etoile', weight: 14, pay: [0, 0.007, 0.011, 0.033, 0.092] },
];
export const CASCADE_COLS = 5; export const CASCADE_ROWS = 3;
export type CascadeGrid = string[][]; // [col][row]
export function cascadeWeightTotal(): number { return CASCADE_SYMBOLS.reduce((s, x) => s + x.weight, 0); }
export function cascadePick(rng: Rng): string {
  let r = rng() * cascadeWeightTotal();
  for (const s of CASCADE_SYMBOLS) { r -= s.weight; if (r < 0) return s.id; }
  return CASCADE_SYMBOLS[CASCADE_SYMBOLS.length - 1]!.id;
}
export function cascadeSpin(rng: Rng): CascadeGrid {
  return Array.from({ length: CASCADE_COLS }, () => Array.from({ length: CASCADE_ROWS }, () => cascadePick(rng)));
}
/** 243 façons : chaque colonne doit contenir le symbole, gain = paiement(nb colonnes) × multiplicateur de cascade. */
export function cascadeWays(grid: CascadeGrid, cascade = 1): { win: number; hits: Array<{ symbol: string; cols: number; ways: number; pay: number }> } {
  let win = 0; const hits: Array<{ symbol: string; cols: number; ways: number; pay: number }> = [];
  for (const sym of CASCADE_SYMBOLS) {
    let cols = 0; let ways = 1;
    for (let c = 0; c < CASCADE_COLS; c++) {
      const count = grid[c]!.filter((x) => x === sym.id).length;
      if (count === 0) break;
      cols += 1; ways *= count;
    }
    if (cols >= 3) {
      const pay = Math.round(sym.pay[cols - 1]! * cascade * 100) / 100;
      win += Math.round(ways * pay * 100) / 100;
      hits.push({ symbol: sym.id, cols, ways, pay });
    }
  }
  return { win, hits };
}
/** Retire les symboles gagnants, fait tomber les autres et remplit par le haut. */
export function cascadeDrop(grid: CascadeGrid, symbols: string[], rng: Rng): CascadeGrid {
  return grid.map((col) => {
    const kept = col.filter((x) => !symbols.includes(x));
    const add = Array.from({ length: col.length - kept.length }, () => cascadePick(rng));
    return [...kept, ...add].slice(0, col.length);
  });
}
export interface CascadeResult { bet: number; spins: number; totalWin: number; net: number; finalGrid: CascadeGrid; cascades: number }
/** Un tour complet : cascades successives tant que de nouvelles combinaisons apparaissent (max 8). */
export function playCascade(bet: number, rng: Rng): CascadeResult {
  const b = Math.max(1, Math.round(bet));
  let grid = cascadeSpin(rng); let total = 0; let spins = 0; let cascade = 1;
  while (spins < 8) {
    const res = cascadeWays(grid, cascade);
    if (res.win <= 0 || res.hits.length === 0) break;
    total += res.win; spins += 1; cascade = Math.min(8, cascade + 1);
    grid = cascadeDrop(grid, res.hits.map((h) => h.symbol), rng);
  }
  const totalWin = Math.round(total * b);
  return { bet: b, spins, totalWin, net: totalWin - b, finalGrid: grid, cascades: Math.max(0, spins) };
}

// ------------------------------------------------------------------ SALLES THÉMATIQUES
export interface P12Room {
  id: 'astral' | 'taverne';
  name: { fr: string; en: string };
  tagline: { fr: string; en: string };
  ambience: 'astral' | 'taverne';
  lightColor: string; fogColor: string;
  machines: Array<{ id: P12GameId; name: { fr: string; en: string } }>;
  models: string[];
  drawCallsBudget: number;
}
export const P12_ROOMS: readonly P12Room[] = [
  {
    id: 'astral', name: { fr: 'Salon Astral', en: 'Astral Lounge' }, tagline: { fr: 'Station orbitale, néons violets et gravité douce.', en: 'Orbital station, violet neon and soft gravity.' },
    ambience: 'astral', lightColor: '#8f7bff', fogColor: '#080a1e',
    machines: [{ id: 'roulette-fr', name: { fr: 'Roulette française', en: 'French Roulette' } }, { id: 'double-exposure', name: { fr: 'Blackjack Double Exposure', en: 'Double Exposure Blackjack' } }, { id: 'cascade-243', name: { fr: 'Cascade 243', en: 'Cascade 243' } }],
    models: ['astral_holo_table.glb', 'astral_pod.glb', 'astral_lamp.glb'], drawCallsBudget: 70,
  },
  {
    id: 'taverne', name: { fr: 'Taverne du Pirate', en: 'Pirate Tavern' }, tagline: { fr: 'Rhumerie enfumée, tonneaux et dés du Kraken.', en: 'Smoky rum bar, barrels and Kraken dice.' },
    ambience: 'taverne', lightColor: '#ffb25e', fogColor: '#1a0f08',
    machines: [{ id: 'kraken-dice', name: { fr: 'Dé du Kraken', en: 'Kraken Dice' } }, { id: 'war', name: { fr: 'Guerre de cartes', en: 'Card War' } }, { id: 'baccarat-banque', name: { fr: 'Baccarat Banque', en: 'Baccarat Banque' } }],
    models: ['pirate_table.glb', 'pirate_barrel.glb', 'pirate_cannon.glb'], drawCallsBudget: 80,
  },
];
export function p12Room(id: string): P12Room | undefined { return P12_ROOMS.find((r) => r.id === id); }
export const P12_GAME_NAMES: Record<P12GameId, { fr: string; en: string }> = {
  'roulette-fr': { fr: 'Roulette française', en: 'French Roulette' },
  'double-exposure': { fr: 'Blackjack Double Exposure', en: 'Double Exposure Blackjack' },
  'baccarat-banque': { fr: 'Baccarat Banque', en: 'Baccarat Banque' },
  'war': { fr: 'Guerre de cartes', en: 'Card War' },
  'kraken-dice': { fr: 'Dé du Kraken', en: 'Kraken Dice' },
  'cascade-243': { fr: 'Cascade 243', en: 'Cascade 243' },
};
/** Ambiances sonores des nouvelles salles : motifs de fréquences (Hz) et durées (s) pour le moteur audio. */
export const P12_AMBIENCES: Record<'astral' | 'taverne', { baseHz: number; notes: number[]; padMs: number; label: { fr: string; en: string } }> = {
  astral: { baseHz: 55, notes: [220, 330, 440, 660], padMs: 900, label: { fr: 'Nappe spatiale', en: 'Space pad' } },
  taverne: { baseHz: 98, notes: [146.8, 174.6, 220, 261.6], padMs: 700, label: { fr: 'Accordéon de taverne', en: 'Tavern accordion' } },
};

// ------------------------------------------------------------------ SAISON 2 / EVENT DE FIN D'ANNÉE
export interface SeasonReward { tier: number; xp: number; label: { fr: string; en: string }; kind: 'chips' | 'cosmetic' | 'title'; value: number; cosmetic?: string }
export const SEASON2_ID = 'croisiere-astrale';
export const SEASON2_NAME = { fr: 'Saison 2 — Croisière Astrale', en: 'Season 2 — Astral Cruise' };
export const SEASON2_REWARDS: readonly SeasonReward[] = [
  { tier: 1, xp: 0, label: { fr: '300 RC de bienvenue', en: '300 RC welcome' }, kind: 'chips', value: 300 },
  { tier: 2, xp: 600, label: { fr: 'Tapis de table « Nébuleuse »', en: '“Nebula” table felt' }, kind: 'cosmetic', value: 0, cosmetic: 'table-nebula' },
  { tier: 3, xp: 1500, label: { fr: 'Émote « Comète »', en: '“Comet” emote' }, kind: 'cosmetic', value: 0, cosmetic: 'emote-comet' },
  { tier: 4, xp: 3000, label: { fr: '800 RC de croisière', en: '800 RC cruise bonus' }, kind: 'chips', value: 800 },
  { tier: 5, xp: 5000, label: { fr: 'Effet « Tempête du Kraken »', en: '“Kraken Storm” effect' }, kind: 'cosmetic', value: 0, cosmetic: 'effect-kraken' },
  { tier: 6, xp: 8000, label: { fr: 'Titre « Légende Astrale »', en: '“Astral Legend” title' }, kind: 'title', value: 0, cosmetic: 'title-astral-legend' },
];
export function seasonTier(xp: number): number {
  let tier = 0;
  for (const r of SEASON2_REWARDS) if (xp >= r.xp) tier = r.tier;
  return tier;
}
export function seasonProgress(xp: number): { tier: number; nextXp: number | null; ratio: number } {
  const tier = seasonTier(xp);
  const next = SEASON2_REWARDS.find((r) => r.tier === tier + 1);
  const cur = SEASON2_REWARDS.find((r) => r.tier === tier);
  if (!next) return { tier, nextXp: null, ratio: 1 };
  const from = cur?.xp ?? 0;
  return { tier, nextXp: next.xp, ratio: Math.max(0, Math.min(1, (xp - from) / (next.xp - from))) };
}
/** Récompenses réclamables : paliers atteints non encore réclamés. */
export function claimableSeasonRewards(xp: number, claimed: readonly number[]): SeasonReward[] {
  return SEASON2_REWARDS.filter((r) => xp >= r.xp && !claimed.includes(r.tier));
}
