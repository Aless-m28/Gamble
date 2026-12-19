import type { NpcDef } from '../../models/Npc';
import { getRoom } from '../../../data/rooms';

/**
 * Définition des PNJ décoratifs par salle : marcheurs dans le couloir et le hall,
 * joueurs assis aux tables et au bar, croupiers et barmans debout.
 * Positions calculées à partir des données des tables pour rester cohérentes.
 */

/** Siège d'une table ronde : position et orientation vers le centre. */
function seatAt(tableX: number, tableZ: number, radius: number, angle: number): { position: [number, number]; yaw: number } {
  const x = tableX + Math.cos(angle) * radius;
  const z = tableZ + Math.sin(angle) * radius + 0.1;
  const yaw = Math.atan2(tableX - x, tableZ - z);
  return { position: [x, z], yaw };
}

export function createNpcDefs(): NpcDef[] {
  const defs: NpcDef[] = [];
  const add = (def: NpcDef) => defs.push(def);
  const bj = getRoom('blackjack').spawn;
  const pk = getRoom('poker').spawn;
  const rl = getRoom('roulette').spawn;
  const cr = getRoom('craps').spawn;
  const tr = getRoom('tournaments').spawn;
  const vip = getRoom('vip').spawn;
  const bar = getRoom('bar').spawn;
  const social = getRoom('social').spawn;
  void bj;
  void pk;
  void rl;
  void cr;
  void tr;
  void vip;
  void bar;
  void social;

  // ---------------------------------------------------------------- Couloir
  add({ id: 'corridor-a', room: 'corridor', pose: 'walk', palette: 0, path: [[-33, 0], [33, 0]], speed: 1.25, phase: 0 });
  add({ id: 'corridor-b', room: 'corridor', pose: 'walk', palette: 3, path: [[24, 1.3], [-24, 1.3]], speed: 0.95, phase: 1.7 });

  // ---------------------------------------------------------------- Hall
  add({ id: 'hall-walker', room: 'hall', pose: 'walk', palette: 1, path: [[-10, 10.5], [-10, 16.6], [10, 16.6], [10, 10.5]], speed: 1.05, phase: 0.8 });
  add({
    id: 'hall-guest',
    room: 'hall',
    pose: 'stand',
    palette: 2,
    position: [2.9, 19.3],
    yaw: Math.atan2(-2.9, 1.0),
    phase: 0.4,
  });

  // ---------------------------------------------------------------- Machines à sous
  add({
    id: 'slots-player',
    room: 'slots',
    pose: 'walk',
    palette: 4,
    path: [[-32.25, -9], [-32.25, -22.5]],
    speed: 0.9,
    phase: 2.1,
  });

  // ---------------------------------------------------------------- Blackjack
  {
    const s1 = seatAt(-17.2, -11.5, 1.92, Math.PI * 0.36);
    add({ id: 'bj-player-1', room: 'blackjack', pose: 'sit', palette: 0, position: s1.position, yaw: s1.yaw, phase: 0.2 });
    const s2 = seatAt(-17.2, -11.5, 1.92, Math.PI * 0.72);
    add({ id: 'bj-player-2', room: 'blackjack', pose: 'sit', palette: 5, position: s2.position, yaw: s2.yaw, phase: 1.1 });
    add({ id: 'bj-dealer', room: 'blackjack', pose: 'stand', palette: 1, position: [-13.4, -18.95], yaw: 0, phase: 0.6 });
  }

  // ---------------------------------------------------------------- Poker
  {
    const s1 = seatAt(-8.4, -11.5, 2.12, Math.PI * 0.24);
    add({ id: 'pk-player-1', room: 'poker', pose: 'sit', palette: 2, position: s1.position, yaw: s1.yaw, phase: 0.5 });
    const s2 = seatAt(-8.4, -11.5, 2.12, Math.PI * 0.48);
    add({ id: 'pk-player-2', room: 'poker', pose: 'sit', palette: 3, position: s2.position, yaw: s2.yaw, phase: 1.5 });
  }

  // ---------------------------------------------------------------- Roulette
  {
    add({ id: 'rl-player-1', room: 'roulette', pose: 'sit', palette: 4, position: [0.1, -10.5], yaw: Math.PI, phase: 0.9 });
    add({ id: 'rl-croupier', room: 'roulette', pose: 'stand', palette: 0, position: [3.0, -22.85], yaw: 0, phase: 1.2 });
  }

  // ---------------------------------------------------------------- Craps
  {
    add({ id: 'cr-player-1', room: 'craps', pose: 'sit', palette: 5, position: [12.7, -11.62], yaw: Math.PI, phase: 0.3 });
  }

  // ---------------------------------------------------------------- Tournois
  add({ id: 'tr-speaker', room: 'tournaments', pose: 'stand', palette: 1, position: [22.7, -24.2], groundY: 0.56, yaw: 0, phase: 0.9 });

  // ---------------------------------------------------------------- VIP
  {
    const s1 = seatAt(35, -13, 2.07, Math.PI * 0.36);
    add({ id: 'vip-player-1', room: 'vip', pose: 'sit', palette: 0, position: s1.position, yaw: s1.yaw, phase: 0.4 });
    const s2 = seatAt(35, -13, 2.07, Math.PI * 0.72);
    add({ id: 'vip-player-2', room: 'vip', pose: 'sit', palette: 2, position: s2.position, yaw: s2.yaw, phase: 1.8 });
    add({ id: 'vip-guest', room: 'vip', pose: 'stand', palette: 3, position: [36.9, -20.4], yaw: Math.atan2(-1.9, 0.2), phase: 0.7 });
  }

  // ---------------------------------------------------------------- Bar
  {
    add({ id: 'bar-sitter-1', room: 'bar', pose: 'sit', palette: 4, position: [33.15, 10.5], yaw: Math.PI / 2, phase: 0.6 });
    add({ id: 'bar-sitter-2', room: 'bar', pose: 'sit', palette: 2, position: [33.15, 14.5], yaw: Math.PI / 2, phase: 1.3 });
    add({ id: 'bar-bartender', room: 'bar', pose: 'stand', palette: 1, position: [37.4, 12.0], yaw: -Math.PI / 2, phase: 0.2 });
  }

  // ---------------------------------------------------------------- Espace social
  {
    add({ id: 'social-sitter-1', room: 'social', pose: 'sit', palette: 3, position: [-36.4, 9.0], yaw: Math.PI / 2, phase: 0.3 });
    add({ id: 'social-sitter-2', room: 'social', pose: 'sit', palette: 5, position: [-19.6, 17.5], yaw: -Math.PI / 2, phase: 1.0 });
    add({ id: 'social-guest', room: 'social', pose: 'stand', palette: 0, position: [-30.4, 14.0], yaw: Math.atan2(2.4, -1.0), phase: 0.8 });
  }


  // ---------------------------------------------------------------- Salle Prestige (Phase 20)
  {
    // Croupier privé du Prestige, détaché pour la table de roulette centrale.
    add({ id: 'prestige-dealer', room: 'prestige', pose: 'stand', palette: 0, position: [48.0, 15.15], yaw: 0, phase: 0.8 });
  }

  return defs;
}
