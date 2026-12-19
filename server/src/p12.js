/** Phase bonus 12 — logique autoritaire serveur (miroir de src/games/p12/games.ts, sans rendu). */
export const FR_WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const CASCADE_SYMBOLS = [
  { id: 'ankh', weight: 2, pay: [0, 0, 20, 80, 300] }, { id: 'comete', weight: 4, pay: [0, 0, 12, 40, 150] },
  { id: 'cristal', weight: 7, pay: [0, 0, 8, 25, 90] }, { id: 'planete', weight: 10, pay: [0, 0, 5, 15, 50] },
  { id: 'etoile', weight: 14, pay: [0, 4, 12, 30, 100] },
];
export const ASTRAL_CASCADE_BETS = [10, 25, 50, 100, 250];
export const ASTRAL_CASCADE_MAX_CASCADES = 8;
export const ASTRAL_CASCADE_JACKPOT_CASCADES = 4;
export const ASTRAL_BONUS_LEVELS = [
  { id: 'bronze', bet: 25, jackpot: 500 }, { id: 'argent', bet: 50, jackpot: 1000 }, { id: 'or', bet: 100, jackpot: 2500 },
];
export const ASTRAL_WHEEL_SECTORS = [
  { id: 'gain-1', kind: 'gain', mult: 1.5 }, { id: 'mult2-1', kind: 'mult2', mult: 2 }, { id: 'lost-1', kind: 'lost', mult: 0 },
  { id: 'gain-2', kind: 'gain', mult: 1.5 }, { id: 'respin-1', kind: 'respin', mult: 0 }, { id: 'mult3-1', kind: 'mult3', mult: 3 },
  { id: 'gain-3', kind: 'gain', mult: 1.5 }, { id: 'jackpot-1', kind: 'jackpot', mult: 0 }, { id: 'gain-4', kind: 'gain', mult: 1.5 },
  { id: 'mult2-2', kind: 'mult2', mult: 2 }, { id: 'lost-2', kind: 'lost', mult: 0 }, { id: 'respin-2', kind: 'respin', mult: 0 },
];
export function astralCascadeMultiplier(cascade) { return Math.max(1, Math.min(ASTRAL_CASCADE_MAX_CASCADES, Math.floor(cascade) || 1)); }
const CASCADE_PICK_TOTAL = CASCADE_SYMBOLS.reduce((s, x) => s + x.weight, 0);
export function cascadePickServer(rng = Math.random) {
  let r = rng() * CASCADE_PICK_TOTAL;
  for (const s of CASCADE_SYMBOLS) { r -= s.weight; if (r < 0) return s.id; }
  return CASCADE_SYMBOLS[CASCADE_SYMBOLS.length - 1].id;
}
export function cascadeSpinServer(rng = Math.random) {
  return Array.from({ length: 5 }, () => Array.from({ length: 3 }, () => cascadePickServer(rng)));
}
export function cascadeDropServer(grid, symbols, rng = Math.random) {
  return grid.map((col) => {
    const kept = col.filter((x) => !symbols.includes(x));
    const add = Array.from({ length: col.length - kept.length }, () => cascadePickServer(rng));
    return [...kept, ...add].slice(0, col.length);
  });
}
/** Moteur autoritaire de Cascade Astrale 243 : cascades successives, multiplicateur croissant (×1 → ×8). */
export function playAstralCascadeServer(bet, rng = Math.random, startGrid = null) {
  const b = Math.max(1, Math.round(bet || 0));
  let grid = Array.isArray(startGrid) && startGrid.length === 5 ? startGrid.map((c) => [...c]) : cascadeSpinServer(rng);
  let total = 0, cascades = 0, maxMultiplier = 0;
  for (let cascade = 1; cascade <= ASTRAL_CASCADE_MAX_CASCADES; cascade += 1) {
    const mult = astralCascadeMultiplier(cascade);
    const res = cascadeWays(grid, mult);
    if (res.win <= 0 || res.hits.length === 0) break;
    total += res.win; cascades += 1; maxMultiplier = mult;
    grid = cascadeDropServer(grid, res.hits.map((h) => h.symbol), rng);
  }
  return { bet: b, cascades, maxMultiplier, totalWin: total, net: total - b, finalGrid: grid, jackpot: cascades >= ASTRAL_CASCADE_JACKPOT_CASCADES };
}
/** Un tour de la roue de bonus astrale (12 secteurs, 3 niveaux de mise, relance gratuite). */
export function spinAstralBonusServer(levelId, rng = Math.random, free = false) {
  const level = ASTRAL_BONUS_LEVELS.find((l) => l.id === levelId) || ASTRAL_BONUS_LEVELS[0];
  const index = Math.min(ASTRAL_WHEEL_SECTORS.length - 1, Math.max(0, Math.floor(rng() * ASTRAL_WHEEL_SECTORS.length)));
  const sector = ASTRAL_WHEEL_SECTORS[index];
  let payout = 0;
  if (sector.kind === 'gain') payout = Math.floor(level.bet * sector.mult);
  else if (sector.kind === 'mult2') payout = level.bet * 2;
  else if (sector.kind === 'mult3') payout = level.bet * 3;
  else if (sector.kind === 'jackpot') payout = level.jackpot;
  return { level: level.id, bet: level.bet, sectorIndex: index, sector, payout, net: payout - (free ? 0 : level.bet), free, freeSpin: sector.kind === 'respin', jackpot: sector.kind === 'jackpot' };
}
export const SEASON2_REWARDS = [
  { tier: 1, xp: 0, kind: 'chips', value: 300 }, { tier: 2, xp: 600, kind: 'cosmetic', cosmetic: 'table-nebula' },
  { tier: 3, xp: 1500, kind: 'cosmetic', cosmetic: 'emote-comet' }, { tier: 4, xp: 3000, kind: 'chips', value: 800 },
  { tier: 5, xp: 5000, kind: 'cosmetic', cosmetic: 'effect-kraken' }, { tier: 6, xp: 8000, kind: 'title', cosmetic: 'title-astral-legend' },
];
export function frColor(n) { return n === 0 ? 'vert' : n % 2 === 0 ? 'noir' : 'rouge'; }
export function frPayout(wager, n) {
  if (n === 0) return 0;
  switch (wager) {
    case 'rouge': return n % 2 === 1 ? 2 : 0; case 'noir': return n % 2 === 0 ? 2 : 0;
    case 'pair': return n % 2 === 0 ? 2 : 0; case 'impair': return n % 2 === 1 ? 2 : 0;
    case 'manque': return n <= 18 ? 2 : 0; case 'passe': return n >= 19 ? 2 : 0;
    case 'douzaine1': return n <= 12 ? 3 : 0; case 'douzaine2': return n >= 13 && n <= 24 ? 3 : 0;
    case 'douzaine3': return n >= 25 ? 3 : 0; default: return 0;
  }
}
export function playRouletteFr(input, rng = Math.random) {
  const bet = Math.max(1, Math.round(input.bet || 0));
  const wager = input.wager || 'rouge';
  const allowed = ['rouge', 'noir', 'pair', 'impair', 'manque', 'passe', 'douzaine1', 'douzaine2', 'douzaine3', 'plein'];
  if (!allowed.includes(wager)) return { ok: false, error: 'Pari inconnu.' };
  const spin = wager === 'plein' && Number.isInteger(input.number) && input.number >= 0 && input.number <= 36 ? input.number : FR_WHEEL[Math.min(36, Math.floor(rng() * 37))];
  const color = frColor(spin);
  if (spin === 0) {
    if (input.prison) return { ok: true, spin, color, win: 0, net: -bet, outcome: 'perdu' };
    if (input.enPrison) return { ok: true, spin, color, win: 0, net: 0, outcome: 'prison', keptInPrison: true };
    if (wager === 'plein') return { ok: true, spin, color, win: bet * 36, net: bet * 35, outcome: 'gagne' };
    if (['rouge', 'noir', 'pair', 'impair', 'manque', 'passe'].includes(wager)) { const back = Math.floor(bet / 2); return { ok: true, spin, color, win: back, net: back - bet, outcome: 'partage' }; }
    return { ok: true, spin, color, win: 0, net: -bet, outcome: 'perdu' };
  }
  const win = (wager === 'plein' ? (spin === input.number ? 36 : 0) : frPayout(wager, spin)) * bet;
  return { ok: true, spin, color, win, net: win - bet, outcome: win > 0 ? 'gagne' : 'perdu' };
}
export function playKrakenDice(bet, wager = 'kraken', rng = Math.random) {
  const b = Math.max(1, Math.round(bet || 0));
  const roll = () => 1 + Math.min(5, Math.floor(rng() * 6));
  const d1 = roll(), d2 = roll(), d3 = roll(); const sum = d1 + d2 + d3;
  const triple = d1 === d2 && d2 === d3;
  const double6 = ((d1 === d2 || d1 === d3 || d2 === d3) && (d1 === 6 || d2 === 6 || d3 === 6) && !triple);
  let kind = 'rien', multiplier = 0;
  if (triple && d1 === 6) { kind = 'kraken'; multiplier = 12; }
  else if (triple && wager === 'tentacule') { kind = 'tentacule'; multiplier = 8; }
  else if (wager === 'kraken' && (sum === 12 || sum === 15)) { kind = 'kraken'; multiplier = 4; }
  else if (wager === 'tempete' && (sum >= 16 || sum <= 5)) { kind = 'tempete'; multiplier = 2; }
  else if (wager === 'tresor' && double6) { kind = 'tresor'; multiplier = 3; }
  return { ok: true, d1, d2, d3, sum, kind, multiplier, win: multiplier * b, net: multiplier * b - b };
}
export function cascadeWays(grid, cascade = 1) {
  let win = 0; const hits = [];
  for (const sym of CASCADE_SYMBOLS) {
    let cols = 0, ways = 1;
    for (let c = 0; c < 5; c++) { const count = (grid[c] || []).filter((x) => x === sym.id).length; if (!count) break; cols += 1; ways *= count; }
    if (cols >= 3) { const pay = sym.pay[cols - 1] * cascade; win += ways * pay; hits.push({ symbol: sym.id, cols, ways, pay }); }
  }
  return { win, hits };
}
export function seasonTier(xp) { let tier = 0; for (const r of SEASON2_REWARDS) if (xp >= r.xp) tier = r.tier; return tier; }
export function claimableSeasonRewards(xp, claimed = []) { return SEASON2_REWARDS.filter((r) => xp >= r.xp && !claimed.includes(r.tier)); }
/** Applique un tour p12 au joueur (solde autoritaire) : débit, crédit, journal et progression de saison. */
export function playP12Round(user, input = {}, now = Date.now()) {
  const game = String(input.game || '');
  let bet = Math.max(1, Math.round(Number(input.bet) || 0));
  if (!['roulette-fr', 'kraken-dice', 'cascade-243', 'astral-cascade', 'astral-bonus'].includes(game)) return { ok: false, error: 'Jeu inconnu ou non autoritaire.' };
  if (game === 'astral-bonus') {
    const lvl = ASTRAL_BONUS_LEVELS.find((l) => l.id === input.level) || ASTRAL_BONUS_LEVELS[0];
    bet = input.free ? 0 : lvl.bet;
  }
  if ((user.balance || 0) < bet) return { ok: false, error: 'Solde insuffisant.' };
  if (!user.p12) user.p12 = { seasonXp: 0, claimed: [], plays: 0, log: [] };
  let win = 0; let detail = '';
  if (game === 'roulette-fr') { const r = playRouletteFr({ ...input, bet }, input.rng || Math.random); win = r.win; detail = `${r.spin} ${r.color} ${r.outcome}`; }
  else if (game === 'kraken-dice') { const r = playKrakenDice(bet, input.wager, input.rng || Math.random); win = r.win; detail = `${r.d1}+${r.d2}+${r.d3}=${r.sum} ${r.kind}`; }
  else if (game === 'astral-cascade') { const r = playAstralCascadeServer(bet, input.rng || Math.random, input.grid || null); win = r.totalWin; detail = `${r.cascades} cascade(s) ×${r.maxMultiplier || 1}`; }
  else if (game === 'astral-bonus') { const r = spinAstralBonusServer(input.level, input.rng || Math.random, Boolean(input.free)); win = r.payout; detail = r.sector.kind; }
  else { const grid = input.grid || Array.from({ length: 5 }, () => Array.from({ length: 3 }, () => 'etoile')); const r = cascadeWays(grid, 1); win = r.win; detail = `${r.hits.length} combinaison(s)`; }
  user.balance = Math.min(1e9, user.balance - bet + win);
  user.p12.seasonXp += Math.max(1, Math.floor(bet / 10));
  user.p12.plays += 1;
  user.p12.log = [{ game, bet, win, detail, at: now }, ...user.p12.log].slice(0, 30);
  return { ok: true, game, bet, win, net: win - bet, detail, balance: user.balance, seasonTier: seasonTier(user.p12.seasonXp) };
}
export function claimP12Season(user, tier) {
  const r = SEASON2_REWARDS.find((x) => x.tier === tier);
  if (!r) return { ok: false, error: 'Palier inconnu.' };
  if (!user.p12) user.p12 = { seasonXp: 0, claimed: [], plays: 0, log: [] };
  if (user.p12.seasonXp < r.xp) return { ok: false, error: 'Palier non atteint.' };
  if (user.p12.claimed.includes(tier)) return { ok: false, error: 'Déjà réclamé.' };
  user.p12.claimed.push(tier);
  if (r.kind === 'chips') user.balance = (user.balance || 0) + r.value;
  return { ok: true, tier, cosmetic: r.cosmetic || null, chips: r.kind === 'chips' ? r.value : 0 };
}
