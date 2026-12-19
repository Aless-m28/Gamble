/**
 * Phase 14 — « Tour de bonus Astral » (machine astral_bonus_wheel du Salon Astral).
 * Logique pure (testée) : 3 niveaux de mise, roue de 12 secteurs (petits gains,
 * multi ×2 / ×3, jackpot, tour perdu, relance gratuite), tirage déterministe
 * par générateur aléatoire injecté. Monnaie virtuelle uniquement.
 */
import type { Rng } from './games';

export type AstralBonusLevelId = 'bronze' | 'argent' | 'or';

export interface AstralBonusLevel {
  id: AstralBonusLevelId;
  label: { fr: string; en: string };
  /** Mise débitée par tour (Royal Chips virtuels). */
  bet: number;
  /** Gain fixe du secteur jackpot. */
  jackpot: number;
  color: string;
}

export const ASTRAL_BONUS_LEVELS: readonly AstralBonusLevel[] = [
  { id: 'bronze', label: { fr: 'Bronze · 25 RC', en: 'Bronze · 25 RC' }, bet: 25, jackpot: 500, color: '#cd7f32' },
  { id: 'argent', label: { fr: 'Argent · 50 RC', en: 'Silver · 50 RC' }, bet: 50, jackpot: 1000, color: '#c0c7d4' },
  { id: 'or', label: { fr: 'Or · 100 RC', en: 'Gold · 100 RC' }, bet: 100, jackpot: 2500, color: '#ffd45e' },
];

export type AstralSectorKind = 'gain' | 'mult2' | 'mult3' | 'jackpot' | 'lost' | 'respin';

export interface AstralWheelSector {
  id: string;
  kind: AstralSectorKind;
  label: { fr: string; en: string };
  /** Multiplicateur de la mise pour les secteurs gagnants (0 pour perdu / relance). */
  mult: number;
}

/** 12 secteurs dans le sens horaire à partir du haut de la roue. */
export const ASTRAL_WHEEL_SECTORS: readonly AstralWheelSector[] = [
  { id: 'gain-1', kind: 'gain', label: { fr: 'Petit gain ×1,5', en: 'Small win ×1.5' }, mult: 1.5 },
  { id: 'mult2-1', kind: 'mult2', label: { fr: 'Multi ×2', en: 'Multi ×2' }, mult: 2 },
  { id: 'lost-1', kind: 'lost', label: { fr: 'Tour perdu', en: 'Lost round' }, mult: 0 },
  { id: 'gain-2', kind: 'gain', label: { fr: 'Petit gain ×1,5', en: 'Small win ×1.5' }, mult: 1.5 },
  { id: 'respin-1', kind: 'respin', label: { fr: 'Relance gratuite', en: 'Free respin' }, mult: 0 },
  { id: 'mult3-1', kind: 'mult3', label: { fr: 'Multi ×3', en: 'Multi ×3' }, mult: 3 },
  { id: 'gain-3', kind: 'gain', label: { fr: 'Petit gain ×1,5', en: 'Small win ×1.5' }, mult: 1.5 },
  { id: 'jackpot-1', kind: 'jackpot', label: { fr: 'Jackpot astral', en: 'Astral jackpot' }, mult: 0 },
  { id: 'gain-4', kind: 'gain', label: { fr: 'Petit gain ×1,5', en: 'Small win ×1.5' }, mult: 1.5 },
  { id: 'mult2-2', kind: 'mult2', label: { fr: 'Multi ×2', en: 'Multi ×2' }, mult: 2 },
  { id: 'lost-2', kind: 'lost', label: { fr: 'Tour perdu', en: 'Lost round' }, mult: 0 },
  { id: 'respin-2', kind: 'respin', label: { fr: 'Relance gratuite', en: 'Free respin' }, mult: 0 },
];

export const ASTRAL_WHEEL_SECTORS_COUNT = ASTRAL_WHEEL_SECTORS.length;

export function astralBonusLevel(id: string): AstralBonusLevel {
  return ASTRAL_BONUS_LEVELS.find((l) => l.id === id) ?? ASTRAL_BONUS_LEVELS[0]!;
}

/** Index du secteur tiré (0..11) pour un générateur aléatoire donné. */
export function astralWheelIndex(rng: Rng): number {
  return Math.min(ASTRAL_WHEEL_SECTORS.length - 1, Math.max(0, Math.floor(rng() * ASTRAL_WHEEL_SECTORS.length)));
}

/** Gain versé par un secteur pour une mise et un jackpot donnés. */
export function astralSectorPayout(sector: AstralWheelSector, bet: number, jackpot: number): number {
  const b = Math.max(1, Math.round(bet));
  switch (sector.kind) {
    case 'gain': return Math.max(0, Math.floor(b * sector.mult));
    case 'mult2': return b * 2;
    case 'mult3': return b * 3;
    case 'jackpot': return Math.max(0, Math.round(jackpot));
    default: return 0;
  }
}

export interface AstralBonusSpin {
  level: AstralBonusLevelId;
  bet: number;
  sectorIndex: number;
  sector: AstralWheelSector;
  payout: number;
  net: number;
  /** Vrai si ce tour a été joué grâce à une relance gratuite (aucune mise débitée). */
  free: boolean;
  /** Vrai si le prochain tour est une relance gratuite (aucune mise débitée). */
  freeSpin: boolean;
  jackpot: boolean;
}

/**
 * Un tour de la roue : choisit un secteur parmi les 12 et applique son effet.
 * `free` indique que la mise ne doit pas être débitée (relance gratuite gagnée
 * au tour précédent).
 */
export function spinAstralBonus(levelId: string, rng: Rng, free = false): AstralBonusSpin {
  const level = astralBonusLevel(levelId);
  const sectorIndex = astralWheelIndex(rng);
  const sector = ASTRAL_WHEEL_SECTORS[sectorIndex]!;
  const payout = astralSectorPayout(sector, level.bet, level.jackpot);
  return {
    level: level.id,
    bet: level.bet,
    sectorIndex,
    sector,
    payout,
    net: payout - (free ? 0 : level.bet),
    free,
    freeSpin: sector.kind === 'respin',
    jackpot: sector.kind === 'jackpot',
  };
}

/** Angle (radians) de la roue pour amener le secteur tiré sous le pointeur (en haut). */
export function astralWheelAngle(sectorIndex: number, segments = ASTRAL_WHEEL_SECTORS.length): number {
  const seg = (Math.PI * 2) / Math.max(1, segments);
  const idx = ((Math.floor(sectorIndex) % segments) + segments) % segments;
  return Math.PI * 2 * (segments - 1) - idx * seg - seg / 2;
}

/** Description courte du résultat pour le journal. */
export function describeAstralBonus(spin: AstralBonusSpin, lang: 'fr' | 'en' = 'fr'): string {
  const label = spin.sector.label[lang];
  if (spin.sector.kind === 'lost') return `Tour de bonus Astral · ${label}`;
  if (spin.sector.kind === 'respin') return `Tour de bonus Astral · ${label} (prochain tour offert)`;
  return `Tour de bonus Astral · ${label}${spin.jackpot ? ' 🎉' : ''} · ${spin.payout} RC`;
}
