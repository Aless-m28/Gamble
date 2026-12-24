/**
 * Phase 29 — LE GRAND SOIR : événement quotidien de 20 h à 23 h (heure locale).
 * Lots du tournoi quotidien ×2, jackpot progressif ×2, table d'exhibition
 * Hold'em à 5 IA fortes, décor de soirée (guirlandes, musique plus dense).
 * Mode démo : horloge forcée par `?p29=21` (heure) ou `setDemoHour`.
 */
export const GRAND_SOIR_START_HOUR = 20;
export const GRAND_SOIR_END_HOUR = 23;
export const GRAND_SOIR_START_MS = GRAND_SOIR_START_HOUR * 3_600_000;
export const GRAND_SOIR_END_MS = GRAND_SOIR_END_HOUR * 3_600_000;
export const GRAND_SOIR_BANNER_FR = 'LE GRAND SOIR · 20 h – 23 h · lots doublés, jackpot ×2, table d’exhibition Hold’em';
/** Lot 25 — même bandeau en anglais. */
export const GRAND_SOIR_BANNER_EN = 'THE GRAND SOIR · 8 pm – 11 pm · double prizes, jackpot ×2, Hold’em exhibition table';
export const GRAND_SOIR_EXHIBITION_BOTS = [
  { name: 'Sonia la Légende', style: 'mathematique', rating: 5 },
  { name: 'Marco « Lux »', style: 'agressif', rating: 5 },
  { name: 'Dorian Bluff', style: 'bluffeur', rating: 4 },
  { name: 'Comtesse Vera', style: 'prudent', rating: 4 },
  { name: 'Aurélien du VIP', style: 'mathematique', rating: 5 },
] as const;

let demoHour: number | null = null;

/** Force l'heure (0–23.99) pour la démo et les tests ; `null` rend l'heure réelle. */
export function setDemoHour(hour: number | null): void {
  demoHour = hour === null || !Number.isFinite(hour) ? null : ((hour % 24) + 24) % 24;
}

export function getDemoHour(): number | null {
  return demoHour;
}

/** Heure locale courante (ou forcée). */
export function currentHour(now: Date = new Date()): number {
  if (demoHour !== null) return demoHour;
  return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
}

export function isGrandSoirHour(hour: number): boolean {
  return hour >= GRAND_SOIR_START_HOUR && hour < GRAND_SOIR_END_HOUR;
}

export function isGrandSoir(now: Date = new Date()): boolean {
  return isGrandSoirHour(currentHour(now));
}

/** Lit `?p29=21` ou `?p29=21.5` dans l'URL (mode démo). */
export function initGrandSoirFromUrl(search: string): void {
  const m = /[?&]p29=(\d+(?:\.\d+)?)/.exec(search);
  if (m) setDemoHour(Number(m[1]));
}

/** Multiplicateur des lots du tournoi quotidien pendant le Grand Soir. */
export function tournamentPrizeMultiplier(now: Date = new Date()): number {
  return isGrandSoir(now) ? 2 : 1;
}

/** Vitesse du jackpot progressif pendant le Grand Soir (×2). */
export function jackpotSpeed(now: Date = new Date()): number {
  return isGrandSoir(now) ? 2 : 1;
}

/** Avance le jackpot d'un pas (contribution × vitesse). */
export function grandSoirJackpotTick(baseIncrement: number, now: Date = new Date()): number {
  return baseIncrement * jackpotSpeed(now);
}

/** Décor de soirée : guirlandes, lumières chaudes et musique plus dense. */
export function grandSoirMood(now: Date = new Date()): { active: boolean; garlands: boolean; musicDensity: number; accent: string } {
  const active = isGrandSoir(now);
  return { active, garlands: active, musicDensity: active ? 1.6 : 1, accent: active ? '#ff7ab8' : '#d4a53a' };
}

export function nextGrandSoirText(now: Date = new Date()): string {
  if (isGrandSoir(now)) return 'En cours jusqu’à 23 h';
  const h = currentHour(now);
  return h < GRAND_SOIR_START_HOUR ? 'Ce soir dès 20 h' : 'Demain dès 20 h';
}

/** Lot 25 — version anglaise de l'état affiché par le bandeau du Grand Soir. */
export function nextGrandSoirTextEn(now: Date = new Date()): string {
  if (isGrandSoir(now)) return 'On now until 11 pm';
  const h = currentHour(now);
  return h < GRAND_SOIR_START_HOUR ? 'Tonight from 8 pm' : 'Tomorrow from 8 pm';
}
