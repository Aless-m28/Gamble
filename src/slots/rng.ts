/**
 * Générateur pseudo-aléatoire déterministe (mulberry32).
 * En ligne, la graine viendra du serveur autoritaire ; côté client elle est
 * tirée de `crypto.getRandomValues` quand il est disponible.
 */
export type Rng = () => number;

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tire une graine 32 bits. Utilise `crypto` si présent, sinon `Math.random`. */
export function randomSeed(): number {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return buf[0] ?? 0;
  }
  return Math.floor(Math.random() * 0xffffffff);
}

/** Entier dans [0, maxExclusive). */
export function randomInt(rng: Rng, maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error(`maxExclusive invalide : ${maxExclusive}`);
  }
  const value = Math.floor(rng() * maxExclusive);
  return Math.min(maxExclusive - 1, Math.max(0, value));
}
