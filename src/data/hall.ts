/**
 * Données du hall principal. Plus tard, les autres salles suivront le même modèle
 * (données déclaratives + scène 3D dédiée).
 */

export interface SlotMachineDef {
  id: string;
  name: string;
  accent: number;
  accentEmissive: number;
  bodyColor: number;
  headerText: string;
  symbols: string[];
  position: [number, number];
  rotationY: number;
}

export const HALL_SIZE = {
  width: 30, // axe X : -15 → 15
  depth: 44, // axe Z : -22 → 22
  height: 7.5,
} as const;

export const PLAYER_SPAWN = { x: 0, z: 17.5, yaw: 0 } as const;

export const SLOT_MACHINES: SlotMachineDef[] = [
  {
    id: 'classic-slots',
    name: 'Classic Slots',
    accent: 0xc8102e,
    accentEmissive: 0xff2a44,
    bodyColor: 0x14090c,
    headerText: 'CLASSIC SLOTS',
    symbols: ['7', '★', '♦', '♣', '♠'],
    position: [5.6, 1.5],
    rotationY: -0.42,
  },
  {
    id: 'golden-fortune',
    name: 'Golden Fortune',
    accent: 0x1f8a4c,
    accentEmissive: 0x2ee07a,
    bodyColor: 0x0b1410,
    headerText: 'GOLDEN FORTUNE',
    symbols: ['♛', '☘', '♦', '★', '7'],
    position: [8.4, 3.4],
    rotationY: -0.42,
  },
  {
    id: 'lucky-seven',
    name: 'Lucky Seven',
    accent: 0x7a3cf0,
    accentEmissive: 0xb07bff,
    bodyColor: 0x100c1c,
    headerText: 'LUCKY SEVEN',
    symbols: ['7', '♦', '★', '♠', '♣'],
    position: [-5.6, 1.5],
    rotationY: 0.42,
  },
];
