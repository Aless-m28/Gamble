import crypto from 'node:crypto';

/** Nombre entier aléatoire dans [0, max[ (crypto côté serveur, jamais le navigateur). */
export function randomInt(max) {
  return crypto.randomInt(max);
}

/** Mélange de Fisher-Yates ; `rng` est injectable pour les tests. */
export function shuffle(array, rng = randomInt) {
  const out = [...array];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/** Source aléatoire déterministe (tests) : mulberry32. */
export function seededRng(seed) {
  let a = seed >>> 0;
  return (max) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * max);
  };
}
