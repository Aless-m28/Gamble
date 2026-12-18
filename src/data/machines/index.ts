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

export const SLOT_MACHINE_MAP: Readonly<Record<string, SlotMachineConfig>> = Object.fromEntries(
  SLOT_MACHINE_LIST.map((config) => [config.id, config]),
);

export function getSlotConfig(id: string | null | undefined): SlotMachineConfig | null {
  if (!id) return null;
  return SLOT_MACHINE_MAP[id] ?? null;
}
