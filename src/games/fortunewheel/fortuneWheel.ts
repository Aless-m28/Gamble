import { randomInt, type Rng } from '../../slots/rng';

/**
 * Phase 24 — Roue de la Fortune du hall.
 * 54 secteurs équiprobables, gains variés, RTP mathématique exact :
 * somme des multiplicateurs / 54 = 52,5 / 54 = 97,222… %.
 * La même liste `FORTUNE_SECTORS` sert au calcul des gains, au RTP affiché
 * et au dessin de la roue 3D (un seul calcul, aucune divergence possible).
 */

export const FORTUNE_SECTORS_COUNT = 54;
export const FORTUNE_SPIN_MS = 4600;
export const FORTUNE_BETS = [10, 20, 50, 100, 200] as const;
export const FORTUNE_POINTER = -Math.PI / 2;

export interface FortuneSector {
  index: number;
  multiplier: number;
  label: string;
  color: string;
  /** Vrai pour les gros multiplicateurs (texture et HUD). */
  highlight: boolean;
}

const COUNTS: ReadonlyArray<[number, number]> = [
  [0, 24],
  [0.5, 12],
  [1, 6],
  [1.5, 5],
  [2, 2],
  [3, 2],
  [5, 1],
  [8, 1],
  [10, 1],
];

export function sectorLabel(multiplier: number): string {
  if (multiplier === 0) return '0';
  return `×${Number.isInteger(multiplier) ? multiplier : String(multiplier)}`;
}

function sectorColor(multiplier: number, index: number): string {
  if (multiplier === 0) return index % 2 === 0 ? '#1b1626' : '#2a1622';
  if (multiplier === 0.5) return '#7a1f2b';
  if (multiplier === 1) return '#8a5a1c';
  if (multiplier === 1.5) return '#a8711f';
  if (multiplier === 2) return '#b8862b';
  if (multiplier === 3) return '#caa03a';
  if (multiplier === 5) return '#6d35b8';
  if (multiplier === 8) return '#a8328c';
  return '#f1df9c';
}

/** Ordre déterministe mélangé (LCG fixe) pour répartir les gains sur la roue. */
function buildSectors(): FortuneSector[] {
  const mults: number[] = [];
  for (const [multiplier, count] of COUNTS) {
    for (let i = 0; i < count; i++) mults.push(multiplier);
  }
  let seed = 0x24c0ffee;
  for (let i = mults.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = mults[i]!;
    mults[i] = mults[j]!;
    mults[j] = tmp;
  }
  return mults.map((multiplier, index) => ({
    index,
    multiplier,
    label: sectorLabel(multiplier),
    color: sectorColor(multiplier, index),
    highlight: multiplier >= 5,
  }));
}

export const FORTUNE_SECTORS: readonly FortuneSector[] = buildSectors();

/** Somme des multiplicateurs sur un cycle complet (52,5 pour 54 secteurs). */
export const FORTUNE_MULTIPLIER_SUM = FORTUNE_SECTORS.reduce((sum, s) => sum + s.multiplier, 0);

/** RTP théorique en pourcentage (97,222… %). */
export const FORTUNE_RTP = (FORTUNE_MULTIPLIER_SUM / FORTUNE_SECTORS_COUNT) * 100;

/** RTP arrondi affiché (2 décimales) : 97,22 %. */
export const FORTUNE_RTP_DISPLAY = Math.round(FORTUNE_RTP * 100) / 100;

export const FORTUNE_RULES = {
  fr:
    'Roue de 54 secteurs strictement équiprobables (1 chance sur 54 chacun). Chaque secteur porte un multiplicateur : ' +
    'la mise est multipliée par ce multiplicateur (0 = mise perdue, ×1 = mise remboursée). ' +
    'Somme des multiplicateurs : 52,5 pour 54 secteurs, soit un RTP mathématique de 52,5 / 54 = 97,22 %. ' +
    'La mise est réglable de 10 à 200 RC, l’historique garde les 20 derniers tours et le mode démo utilise un solde fictif séparé.',
  en:
    'Wheel with 54 strictly equally likely sectors (1 chance in 54 each). Each sector carries a multiplier: ' +
    'the bet is multiplied by it (0 = lost bet, ×1 = stake returned). ' +
    'Multiplier sum: 52.5 across 54 sectors, giving a mathematical RTP of 52.5 / 54 = 97.22%. ' +
    'The bet is adjustable from 10 to 200 RC, history keeps the last 20 spins and demo mode uses a separate fictional balance.',
} as const;

export interface FortuneOutcome {
  index: number;
  sector: FortuneSector;
  bet: number;
  multiplier: number;
  returned: number;
  net: number;
}

/** Tirage uniforme : 1 secteur sur 54, sans pondération cachée. */
export function spinFortuneIndex(rng: Rng): number {
  return randomInt(rng, FORTUNE_SECTORS_COUNT);
}

/** Résout un tour honnête : le secteur tiré détermine le gain. */
export function resolveFortune(bet: number, index: number): FortuneOutcome {
  const safeIndex = ((Math.floor(index) % FORTUNE_SECTORS_COUNT) + FORTUNE_SECTORS_COUNT) % FORTUNE_SECTORS_COUNT;
  const sector = FORTUNE_SECTORS[safeIndex]!;
  const stake = Math.max(0, Math.round(bet));
  const returned = Math.round(stake * sector.multiplier);
  return {
    index: safeIndex,
    sector,
    bet: stake,
    multiplier: sector.multiplier,
    returned,
    net: returned - stake,
  };
}

export function spinFortune(rng: Rng, bet: number): FortuneOutcome {
  return resolveFortune(bet, spinFortuneIndex(rng));
}

/** Angle cible (radians, autour de l'axe Z) pour amener le secteur sous le pointeur. */
export function targetWheelAngle(index: number, turns = 7): number {
  const step = (Math.PI * 2) / FORTUNE_SECTORS_COUNT;
  // Le secteur 0 est centré en haut (pointeur) quand la roue est à 0.
  return turns * Math.PI * 2 - index * step;
}

export function fortuneRtpLine(lang: 'fr' | 'en'): string {
  const sum = FORTUNE_MULTIPLIER_SUM.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR');
  const rtp = FORTUNE_RTP_DISPLAY.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return lang === 'en'
    ? `Mathematical RTP: ${rtp}% — ${sum} / ${FORTUNE_SECTORS_COUNT} sectors`
    : `RTP mathématique : ${rtp} % — ${sum} / ${FORTUNE_SECTORS_COUNT} secteurs`;
}
