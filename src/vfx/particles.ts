/**
 * Logique pure des effets visuels (Phase 7) : descriptions de particules
 * éphémères, plafonnées et recyclées côté DOM par `VfxLayer`. Aucune image,
 * aucun asset : uniquement des formes CSS animées (budget mobile maîtrisé).
 */

export type VfxBurstKind = 'win' | 'bigwin' | 'jackpot' | 'achievement' | 'level' | 'chip';
export type VfxShape = 'coin' | 'confetti' | 'spark' | 'star';

export interface ParticleSpec {
  /** Déplacement horizontal en % de la largeur de l'écran. */
  dx: number;
  /** Déplacement vertical (négatif = monte) en % de la hauteur. */
  dy: number;
  /** Rotation finale en degrés. */
  rot: number;
  /** Échelle relative (0.6 à 1.4). */
  scale: number;
  /** Retard d'apparition en ms. */
  delay: number;
  /** Durée de vie en ms. */
  duration: number;
  color: string;
  shape: VfxShape;
}

/** Plafond dur (Phase 22 : moins de bruit visuel) : 24 particules DOM simultanées, même en jackpot. */
export const MAX_PARTICLES = 24;
/** Nombre maximum d'événements VFX gardés en mémoire (les plus anciens sont recyclés). */
export const MAX_VFX_EVENTS = 6;
/** Durée d'affichage d'un événement (ms). */
export const VFX_LIFETIME_MS = 1500;

const COIN_COLORS = ['#f6d98a', '#e7b64a', '#d9a73c', '#ffe9a8'];
const CONFETTI_COLORS = ['#ef5a6f', '#5b9dff', '#39c98a', '#a78bfa', '#f6d98a', '#ff8fb8', '#3fd8d8'];
const STAR_COLORS = ['#fff2c4', '#ffe08a', '#bfe6ff', '#e6d2ff'];

/** Générateur pseudo-aléatoire déterministe (LCG) : tests reproductibles, pas de Math.random. */
function nextSeed(seed: number): number {
  return (seed * 1664525 + 1013904223) >>> 0;
}

function countFor(kind: VfxBurstKind, mobile: boolean): number {
  switch (kind) {
    case 'jackpot': return mobile ? 12 : 24;
    case 'bigwin': return mobile ? 9 : 15;
    case 'achievement': return mobile ? 6 : 10;
    case 'level': return mobile ? 5 : 8;
    case 'win': return mobile ? 3 : 6;
    case 'chip': return 3;
    default: return 0;
  }
}

/** Nombre de particules pour un type d'effet (plafonné à MAX_PARTICLES). */
export function burstCount(kind: VfxBurstKind, mobile = false): number {
  return Math.min(MAX_PARTICLES, Math.max(0, countFor(kind, mobile)));
}

/** Construit une gerbe de particules éphémères. `seed` rend le résultat reproductible. */
export function buildBurst(kind: VfxBurstKind, opts: { mobile?: boolean; seed?: number } = {}): ParticleSpec[] {
  const mobile = opts.mobile ?? false;
  const n = burstCount(kind, mobile);
  if (n === 0) return [];
  let seed = (opts.seed ?? 1) >>> 0;
  const rnd = () => {
    seed = nextSeed(seed);
    return seed / 0xffffffff;
  };
  const out: ParticleSpec[] = [];
  for (let i = 0; i < n; i += 1) {
    const spread = kind === 'win' || kind === 'chip' ? 0.35 : 0.8;
    const angle = (rnd() - 0.5) * Math.PI * spread * 2;
    const power = 0.45 + rnd() * 0.75;
    let shape: VfxShape;
    let color: string;
    if (kind === 'win') { shape = 'coin'; color = COIN_COLORS[Math.floor(rnd() * COIN_COLORS.length)]!; }
    else if (kind === 'chip') { shape = 'spark'; color = STAR_COLORS[Math.floor(rnd() * STAR_COLORS.length)]!; }
    else if (kind === 'achievement' || kind === 'level') { shape = 'star'; color = STAR_COLORS[Math.floor(rnd() * STAR_COLORS.length)]!; }
    else { shape = rnd() > 0.35 ? 'confetti' : 'coin'; color = shape === 'coin' ? COIN_COLORS[Math.floor(rnd() * COIN_COLORS.length)]! : CONFETTI_COLORS[Math.floor(rnd() * CONFETTI_COLORS.length)]!; }
    out.push({
      dx: Math.round(Math.sin(angle) * power * 42 * 10) / 10,
      dy: Math.round((-Math.abs(Math.cos(angle)) * power * (kind === 'win' || kind === 'chip' ? 34 : 62) - 6) * 10) / 10,
      rot: Math.round((rnd() - 0.5) * 900),
      scale: Math.round((0.6 + rnd() * 0.8) * 100) / 100,
      delay: Math.round(rnd() * (kind === 'jackpot' ? 420 : 180)),
      duration: Math.round((kind === 'jackpot' ? 1050 : 850) + rnd() * 350),
      color,
      shape,
    });
  }
  return out;
}

/** Texte flottant affiché au centre (montant gagné ou message). */
export function floatLabel(kind: VfxBurstKind, amount?: number): string | null {
  const gain = typeof amount === 'number' && amount > 0 ? `+${Math.round(amount).toLocaleString('fr-FR')} RC` : null;
  if (kind === 'jackpot') return gain ? `JACKPOT ! ${gain}` : 'JACKPOT !';
  if (kind === 'bigwin') return gain ? `GROS GAIN ! ${gain}` : 'GROS GAIN !';
  if (kind === 'achievement') return 'Succès débloqué !';
  if (kind === 'level') return 'Niveau supérieur !';
  if (kind === 'win') return gain;
  return null;
}

/** Flash lumineux associé à un effet (classe CSS). */
export function flashFor(kind: VfxBurstKind): 'soft' | 'gold' | 'prism' | 'none' {
  if (kind === 'jackpot') return 'prism';
  if (kind === 'bigwin' || kind === 'win' || kind === 'achievement' || kind === 'level') return 'gold';
  return kind === 'chip' ? 'soft' : 'none';
}

/** Ajoute un événement en recyclant les plus anciens au-delà de MAX_VFX_EVENTS. */
export function pushEvent<T extends { id: number; at: number }>(events: T[], event: T, max = MAX_VFX_EVENTS): T[] {
  const next = [...events, event];
  return next.length > max ? next.slice(next.length - max) : next;
}
