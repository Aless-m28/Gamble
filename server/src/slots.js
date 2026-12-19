/** Machines à sous synchronisées : cagnotte partagée par machine et gains diffusés à tous. */
import { randomInt } from './rng.js';

export const SLOT_MACHINES = ['classic-slots', 'diamond-slots', 'treasure-slots', 'pharaoh-slots', 'candy-slots', 'space-slots', 'dragon-slots', 'ocean-slots', 'royal-slots', 'gold-slots'];
export const SLOT_MIN_BET = 10;
export const SLOT_MAX_BET = 500;
const JACKPOT_CONTRIBUTION = 0.05;

const SYMBOLS = [
  { id: '7', weight: 1, triple: null }, // null = jackpot
  { id: 'star', weight: 2, triple: 50 },
  { id: 'diamond', weight: 4, triple: 20 },
  { id: 'club', weight: 6, triple: 10 },
  { id: 'spade', weight: 9, triple: 5 },
  { id: 'cherry', weight: 12, triple: 3 },
];
const TOTAL_WEIGHT = SYMBOLS.reduce((s, x) => s + x.weight, 0);

function pickSymbol(rng) {
  let roll = rng(TOTAL_WEIGHT);
  for (const sym of SYMBOLS) {
    if (roll < sym.weight) return sym;
    roll -= sym.weight;
  }
  return SYMBOLS[SYMBOLS.length - 1];
}

/** Tire 3 rouleaux et calcule le gain (multiplicateur de la mise, jackpot compris). */
export function resolveSlotSpin(bet, pool, rng = randomInt) {
  const reels = [pickSymbol(rng).id, pickSymbol(rng).id, pickSymbol(rng).id];
  let multiplier = 0;
  let jackpot = false;
  const [a, b, c] = reels;
  if (a === b && b === c) {
    const sym = SYMBOLS.find((s) => s.id === a);
    if (sym.triple === null) jackpot = true;
    else multiplier = sym.triple;
  } else {
    const sevens = reels.filter((r) => r === '7').length;
    if (sevens >= 2) multiplier = 4;
  }
  const win = jackpot ? pool : bet * multiplier;
  return { reels, multiplier, jackpot, win, poolAfter: jackpot ? 0 : Math.round((pool + bet * JACKPOT_CONTRIBUTION) * 100) / 100 };
}
