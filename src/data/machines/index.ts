import type { SlotMachineConfig } from '../../slots/types';
import { ancientEgypt } from './ancientEgypt';
import { classicSlots } from './classicSlots';
import { cosmicJackpot } from './cosmicJackpot';
import { dragonTreasure } from './dragonTreasure';
import { goldenFortune } from './goldenFortune';
import { luckySeven } from './luckySeven';
import { mythicLegends } from './mythicLegends';
import { neonNights } from './neonNights';
import { pirateGold } from './pirateGold';
import { royalDiamonds } from './royalDiamonds';
import { lasVegasRetro } from './lasVegasRetro';
import { wildWest } from './wildWest';
import { atlantis } from './atlantis';
import { doubleBonus, expandingCrown, royalFive, sharedJackpot } from './phase23';
export { ASTRAL_CASCADE_BETS, ASTRAL_CASCADE_CONFIG, type AstralCascadeConfig } from './astralCascade';
export { PHASE23_SLOT_MACHINE_LIST, ROOM_JACKPOT_KEY, FIVE_LINES, royalFive, doubleBonus, expandingCrown, sharedJackpot } from './phase23';

/**
 * Les 10 machines de la spécification. Chaque configuration est séparée
 * (thème, symboles, bandes, table de paiement, couleurs, musique).
 * Phase 2 : Classic Slots, Golden Fortune et Lucky Seven sont exposées dans le hall.
 */
export const SLOT_MACHINE_LIST: readonly SlotMachineConfig[] = [
  classicSlots,
  goldenFortune,
  luckySeven,
  dragonTreasure,
  royalDiamonds,
  neonNights,
  ancientEgypt,
  cosmicJackpot,
  pirateGold,
  mythicLegends,
];

/** Phase bonus 8 : trois machines exclusives, accessibles depuis le hub « Activités bonus ». */
export const BONUS_SLOT_MACHINE_LIST: readonly SlotMachineConfig[] = [lasVegasRetro, wildWest, atlantis];

/** Les 4 nouvelles machines de la salle (Phase 23). */
export const PHASE23_LIST: readonly SlotMachineConfig[] = [royalFive, doubleBonus, expandingCrown, sharedJackpot];

export const SLOT_MACHINE_MAP: Readonly<Record<string, SlotMachineConfig>> = Object.fromEntries(
  SLOT_MACHINE_LIST.map((config) => [config.id, config]),
);

const BONUS_SLOT_MACHINE_MAP: Readonly<Record<string, SlotMachineConfig>> = Object.fromEntries(
  BONUS_SLOT_MACHINE_LIST.map((config) => [config.id, config]),
);

const PHASE23_SLOT_MACHINE_MAP: Readonly<Record<string, SlotMachineConfig>> = Object.fromEntries(
  PHASE23_LIST.map((config) => [config.id, config]),
);

/** Toutes les machines jouables : les 10 historiques + les 3 bonus + les 4 de la Phase 23. */
export function getSlotConfig(id: string | null | undefined): SlotMachineConfig | null {
  if (!id) return null;
  return SLOT_MACHINE_MAP[id] ?? BONUS_SLOT_MACHINE_MAP[id] ?? PHASE23_SLOT_MACHINE_MAP[id] ?? null;
}
