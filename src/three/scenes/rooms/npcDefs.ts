import type { NpcDef } from '../../models/Npc';
import { getRoom, UPPER_Y } from '../../../data/rooms';
import { isUpperRoom, transformNpcDefs } from '../../../data/roomPlacement';

/**
 * Définition des PNJ décoratifs par salle (Phase 24) : les gens du casino.
 * - Visiteurs (6 variantes Blender) qui circulent dans le hall et la salle des machines.
 * - Joueurs assis aux tables de blackjack, poker, roulette, craps et baccarat.
 * - Croupiers debout derrière CHAQUE table de blackjack, roulette, baccarat et craps.
 * - Barman derrière le comptoir ; clients assis au bar (dont certains lèvent leur verre).
 * - Meneur de la Roue de la Fortune dans le hall.
 * Les chemins de marche restent dans les allées : aucun segment ne traverse
 * une table, une machine à sous, une colonne ou la roue (vérifié par test).
 */

const HALL_WHEEL = { x: -10.8, z: 7.2, half: 1.5 };

/** Siège d'une table ronde : position et orientation vers le centre. */
function seatAt(tableX: number, tableZ: number, radius: number, angle: number): { position: [number, number]; yaw: number } {
  const x = tableX + Math.cos(angle) * radius;
  const z = tableZ + Math.sin(angle) * radius + 0.1;
  const yaw = Math.atan2(tableX - x, tableZ - z);
  return { position: [x, z], yaw };
}

/** Orientations utiles. */
const FACE_NORTH = Math.PI; // toward -Z (table / machine)
const FACE_SOUTH = 0; // toward +Z (players)

export function createNpcDefs(): NpcDef[] {
  const defs: NpcDef[] = [];
  const add = (def: NpcDef) => defs.push(def);
  const look = (x: number, z: number, tx: number, tz: number): number => Math.atan2(tx - x, tz - z);
  void getRoom;

  // ---------------------------------------------------------------- Couloir
  add({ id: 'corridor-a', room: 'corridor', pose: 'walk', palette: 0, variant: 1, path: [[-74, -5], [-12, -5]], speed: 1.25, phase: 0 });
  add({ id: 'corridor-b', room: 'corridor', pose: 'walk', palette: 3, variant: 4, path: [[12, -3.6], [58, -3.6]], speed: 0.95, phase: 1.7 });

  // ---------------------------------------------------------------- Hall
  // Visiteurs qui circulent autour du tapis central (cols ±5.6, réception z 20.3 et roue x -10.8).
  add({
    id: 'hall-walker-1',
    room: 'hall',
    pose: 'walk',
    palette: 2,
    variant: 3,
    path: [[-4.2, 16.6], [4.2, 16.6], [4.2, 10.2], [-4.2, 10.2]],
    speed: 1.05,
    phase: 0.8,
  });
  add({
    id: 'hall-walker-2',
    room: 'hall',
    pose: 'walk',
    palette: 4,
    variant: 2,
    path: [[7.2, 16.2], [14.2, 16.2], [14.2, 19.6], [8.2, 19.6]],
    speed: 0.95,
    phase: 2.4,
  });
  add({
    id: 'hall-walker-3',
    room: 'hall',
    pose: 'walk',
    palette: 5,
    variant: 6,
    path: [[-14.4, 17.0], [-8.0, 17.0], [-8.0, 20.2], [-14.4, 20.2]],
    speed: 1.0,
    phase: 4.1,
  });
  // Badauds debout qui regardent la Roue de la Fortune.
  add({
    id: 'hall-guest-1',
    room: 'hall',
    pose: 'stand',
    palette: 0,
    variant: 1,
    position: [-8.3, 8.7],
    yaw: look(-8.3, 8.7, HALL_WHEEL.x, HALL_WHEEL.z),
    phase: 0.4,
  });
  add({
    id: 'hall-guest-2',
    room: 'hall',
    pose: 'stand',
    palette: 3,
    variant: 5,
    position: [-13.2, 9.0],
    yaw: look(-13.2, 9.0, HALL_WHEEL.x, HALL_WHEEL.z),
    phase: 1.6,
  });
  // Léo, meneur de la Roue de la Fortune, debout à côté de la roue, face aux visiteurs.
  add({
    id: 'hall-host',
    room: 'hall',
    pose: 'stand',
    role: 'host',
    palette: 1,
    variant: 1,
    position: [-8.0, 6.2],
    yaw: look(-8.0, 6.2, 0, 17.5),
    phase: 2.2,
  });

  // ---------------------------------------------------------------- Machines à sous
  // Deux visiteurs dans les allées entre les rangées (aucune machine traversée).
  add({
    id: 'slots-walker-1',
    room: 'slots',
    pose: 'walk',
    palette: 4,
    variant: 3,
    path: [[-34.8, -10.8], [-34.8, -22.6]],
    speed: 0.9,
    phase: 2.1,
  });
  add({
    id: 'slots-walker-2',
    room: 'slots',
    pose: 'walk',
    palette: 1,
    variant: 2,
    path: [[-37.2, -13.2], [-21.6, -13.2], [-21.6, -20.3], [-37.2, -20.3]],
    speed: 0.85,
    phase: 0.5,
  });
  // Budget draw calls de la salle des machines : seuls les deux marcheurs GLB
  // animent la salle ; aucun PNJ fixe supplémentaire (plafond < 150 draw calls).

  // ---------------------------------------------------------------- Blackjack (3 tables, 3 croupiers)
  {
    const t1 = [-17.2, -11.5] as const;
    const t2 = [-13.4, -17.0] as const;
    const t3 = [-17.2, -22.5] as const;
    const s1 = seatAt(t1[0], t1[1], 1.92, Math.PI * 0.36);
    add({ id: 'bj-player-1', room: 'blackjack', pose: 'sit', palette: 0, variant: 1, position: s1.position, yaw: s1.yaw, phase: 0.2 });
    const s2 = seatAt(t1[0], t1[1], 1.92, Math.PI * 0.72);
    add({ id: 'bj-player-2', room: 'blackjack', pose: 'sit', palette: 5, variant: 5, position: s2.position, yaw: s2.yaw, phase: 1.1 });
    const s3 = seatAt(t2[0], t2[1], 1.92, Math.PI * 0.55);
    add({ id: 'bj-player-3', room: 'blackjack', pose: 'sit', palette: 2, variant: 3, position: s3.position, yaw: s3.yaw, phase: 2.0 });
    const s4 = seatAt(t3[0], t3[1], 1.92, Math.PI * 0.5);
    add({ id: 'bj-player-4', room: 'blackjack', pose: 'sit', palette: 3, variant: 2, position: s4.position, yaw: s4.yaw, phase: 0.7 });
    add({ id: 'bj-dealer-1', room: 'blackjack', pose: 'stand', role: 'dealer', palette: 0, position: [t1[0], t1[1] - 1.75], yaw: FACE_SOUTH, phase: 0.3 });
    add({ id: 'bj-dealer-2', room: 'blackjack', pose: 'stand', role: 'dealer', palette: 1, position: [t2[0], t2[1] - 1.75], yaw: FACE_SOUTH, phase: 1.4 });
    add({ id: 'bj-dealer-3', room: 'blackjack', pose: 'stand', role: 'dealer', palette: 2, position: [t3[0], t3[1] - 1.75], yaw: FACE_SOUTH, phase: 2.5 });
  }

  // ---------------------------------------------------------------- Poker (joueurs assis)
  {
    const p1 = [-8.4, -11.5] as const;
    const p2 = [-4.6, -17.5] as const;
    const p3 = [-8.4, -22.5] as const;
    const s1 = seatAt(p1[0], p1[1], 2.12, Math.PI * 0.24);
    add({ id: 'pk-player-1', room: 'poker', pose: 'sit', palette: 2, variant: 3, position: s1.position, yaw: s1.yaw, phase: 0.5 });
    const s2 = seatAt(p1[0], p1[1], 2.12, Math.PI * 0.48);
    add({ id: 'pk-player-2', room: 'poker', pose: 'sit', palette: 3, variant: 4, position: s2.position, yaw: s2.yaw, phase: 1.5 });
    const s3 = seatAt(p2[0], p2[1], 2.12, Math.PI * 0.5);
    add({ id: 'pk-player-3', room: 'poker', pose: 'sit', palette: 1, variant: 1, position: s3.position, yaw: s3.yaw, phase: 2.3 });
    const s4 = seatAt(p3[0], p3[1], 2.12, Math.PI * 0.5);
    add({ id: 'pk-player-4', room: 'poker', pose: 'sit', palette: 4, variant: 5, position: s4.position, yaw: s4.yaw, phase: 0.9 });
  }

  // ---------------------------------------------------------------- Roulette (3 tables, 3 croupiers)
  {
    const r1 = [0.6, -12.0] as const;
    const r2 = [5.4, -12.0] as const;
    const r3 = [3.0, -21.0] as const;
    add({ id: 'rl-player-1', room: 'roulette', pose: 'sit', palette: 4, variant: 2, position: [r1[0] - 0.5, r1[1] + 1.5], yaw: FACE_NORTH, phase: 0.9 });
    add({ id: 'rl-player-2', room: 'roulette', pose: 'sit', palette: 0, variant: 6, position: [r2[0] + 0.5, r2[1] + 1.5], yaw: FACE_NORTH, phase: 1.7 });
    add({ id: 'rl-player-3', room: 'roulette', pose: 'sit', palette: 2, variant: 1, position: [r3[0] + 0.2, r3[1] + 1.5], yaw: FACE_NORTH, phase: 2.6 });
    add({ id: 'rl-dealer-1', room: 'roulette', pose: 'stand', role: 'dealer', palette: 0, position: [r1[0], r1[1] - 1.85], yaw: FACE_SOUTH, phase: 0.2 });
    add({ id: 'rl-dealer-2', room: 'roulette', pose: 'stand', role: 'dealer', palette: 1, position: [r2[0], r2[1] - 1.85], yaw: FACE_SOUTH, phase: 1.2 });
    add({ id: 'rl-dealer-3', room: 'roulette', pose: 'stand', role: 'dealer', palette: 2, position: [r3[0], r3[1] - 1.85], yaw: FACE_SOUTH, phase: 2.2 });
  }

  // ---------------------------------------------------------------- Craps (2 tables, 2 croupiers)
  {
    const c1 = [12.5, -13.0] as const;
    const c2 = [12.5, -22.0] as const;
    add({ id: 'cr-player-1', room: 'craps', pose: 'sit', palette: 5, variant: 3, position: [c1[0] + 0.2, c1[1] + 1.38], yaw: FACE_NORTH, phase: 0.3 });
    add({ id: 'cr-player-2', room: 'craps', pose: 'sit', palette: 3, variant: 6, position: [c2[0] + 0.2, c2[1] + 1.38], yaw: FACE_NORTH, phase: 1.9 });
    add({ id: 'craps-dealer-1', room: 'craps', pose: 'stand', role: 'dealer', palette: 0, position: [c1[0], c1[1] - 1.6], yaw: FACE_SOUTH, phase: 0.6 });
    add({ id: 'craps-dealer-2', room: 'craps', pose: 'stand', role: 'dealer', palette: 1, position: [c2[0], c2[1] - 1.6], yaw: FACE_SOUTH, phase: 1.6 });
  }

  // ---------------------------------------------------------------- Tournois
  add({ id: 'tr-speaker', room: 'tournaments', pose: 'stand', role: 'host', palette: 1, variant: 5, position: [22.7, -24.2], groundY: 0.56, yaw: FACE_SOUTH, phase: 0.9 });

  // ---------------------------------------------------------------- VIP (baccarat : croupier + joueurs)
  {
    const s1 = seatAt(35, -13, 2.07, Math.PI * 0.36);
    add({ id: 'vip-player-1', room: 'vip', pose: 'sit', palette: 0, variant: 1, position: s1.position, yaw: s1.yaw, phase: 0.4 });
    const s2 = seatAt(35, -13, 2.07, Math.PI * 0.72);
    add({ id: 'vip-player-2', room: 'vip', pose: 'sit', palette: 2, variant: 4, position: s2.position, yaw: s2.yaw, phase: 1.8 });
    add({ id: 'vip-guest', room: 'vip', pose: 'stand', palette: 3, variant: 5, position: [36.9, -20.4], yaw: look(36.9, -20.4, 35, -13), phase: 0.7 });
    add({ id: 'baccarat-dealer', room: 'vip', pose: 'stand', role: 'dealer', palette: 1, position: [35, -15.2], yaw: FACE_SOUTH, phase: 0.5 });
    // Phase 30 — croupier animé de la table de Chemin de fer.
    add({ id: 'chemin-de-fer-dealer', room: 'vip', pose: 'stand', role: 'dealer', palette: 2, position: [35, -22.35], yaw: FACE_SOUTH, phase: 1.1 });
  }

  // ---------------------------------------------------------------- Bar (barman + clients, verre levé)
  {
    // Les trois tabourets du comptoir sont libres pour le joueur : les clients
    // trinquent sur le canapé ouest ou debout au bout du comptoir.
    add({ id: 'bar-sitter-1', room: 'bar', pose: 'drink', palette: 4, variant: 2, position: [24.15, 13.0], yaw: Math.PI / 2, phase: 0.6, groundY: -0.025 });
    add({ id: 'bar-sitter-2', room: 'bar', pose: 'stand', palette: 2, variant: 5, position: [32.8, 7.3], yaw: -Math.PI / 2, phase: 1.3 });
    add({ id: 'bar-sitter-3', room: 'bar', pose: 'drink', palette: 0, variant: 1, position: [24.15, 11.0], yaw: Math.PI / 2, phase: 2.4, groundY: -0.025 });
    add({ id: 'bar-bartender', room: 'bar', pose: 'stand', role: 'dealer', palette: 1, position: [37.4, 12.0], yaw: -Math.PI / 2, phase: 0.2 });
  }

  // ---------------------------------------------------------------- Espace social
  {
    add({ id: 'social-sitter-1', room: 'social', pose: 'drink', palette: 3, variant: 4, position: [-36.4, 9.0], yaw: Math.PI / 2, phase: 0.3 });
    add({ id: 'social-sitter-2', room: 'social', pose: 'sit', palette: 5, variant: 6, position: [-19.6, 17.5], yaw: -Math.PI / 2, phase: 1.0 });
    add({ id: 'social-guest', room: 'social', pose: 'stand', palette: 0, variant: 3, position: [-30.4, 14.0], yaw: look(-30.4, 14.0, -28, 13), phase: 0.8 });
  }

  // ---------------------------------------------------------------- Le Cabaret d'Or (Phase 25)
  {
    // Léo mène le spectacle sur scène ; les visiteurs sont assis face à la scène.
    add({ id: 'cabaret-host', room: 'cabaret', pose: 'stand', role: 'host', palette: 1, variant: 5, position: [60.15, 18.05], groundY: 0.56, yaw: FACE_NORTH, phase: 0.4 });
    add({ id: 'cabaret-sitter-1', room: 'cabaret', pose: 'drink', palette: 0, variant: 1, position: [60.08, 10.2], yaw: FACE_SOUTH, phase: 0.3 });
    add({ id: 'cabaret-sitter-2', room: 'cabaret', pose: 'sit', palette: 2, variant: 4, position: [58.31, 11.22], yaw: FACE_SOUTH, phase: 1.1 });
    add({ id: 'cabaret-sitter-3', room: 'cabaret', pose: 'drink', palette: 4, variant: 2, position: [65.19, 9.18], yaw: FACE_SOUTH, phase: 1.9 });
    add({ id: 'cabaret-sitter-4', room: 'cabaret', pose: 'sit', palette: 3, variant: 6, position: [64.04, 10.82], yaw: FACE_SOUTH, phase: 2.5 });
    add({ id: 'cabaret-sitter-5', room: 'cabaret', pose: 'sit', palette: 1, variant: 3, position: [57.53, 13.93], yaw: FACE_SOUTH, phase: 0.8 });
    add({ id: 'cabaret-sitter-6', room: 'cabaret', pose: 'drink', palette: 5, variant: 5, position: [59.44, 13.16], yaw: FACE_SOUTH, phase: 1.5 });
    add({ id: 'cabaret-sitter-7', room: 'cabaret', pose: 'sit', palette: 2, variant: 1, position: [64.44, 13.12], yaw: FACE_SOUTH, phase: 2.1 });
    add({ id: 'cabaret-sitter-8', room: 'cabaret', pose: 'drink', palette: 0, variant: 4, position: [63.12, 15.49], yaw: FACE_SOUTH, phase: 2.8 });
  }

  // ---------------------------------------------------------------- Le Belvédère (Phase 26)
  {
    // Quatre croupiers dédiés : un par table neuve.
    add({ id: 'belvedere-dealer-bj1', room: 'belvedere', pose: 'stand', role: 'dealer', palette: 0, position: [71.4, -16.15], yaw: FACE_SOUTH, phase: 0.4 });
    add({ id: 'belvedere-dealer-bj2', room: 'belvedere', pose: 'stand', role: 'dealer', palette: 1, position: [80.6, -16.15], yaw: FACE_SOUTH, phase: 1.2 });
    add({ id: 'belvedere-dealer-roulette', room: 'belvedere', pose: 'stand', role: 'dealer', palette: 2, position: [71.4, -23.15], yaw: FACE_SOUTH, phase: 2.0 });
    add({ id: 'belvedere-dealer-baccarat', room: 'belvedere', pose: 'stand', role: 'dealer', palette: 0, position: [80.6, -23.15], yaw: FACE_SOUTH, phase: 2.8 });
    // Deux joueurs attablés et deux visiteurs qui regardent la ville.
    const s1 = seatAt(71.4, -14.2, 1.92, Math.PI * 0.45);
    add({ id: 'belvedere-player-1', room: 'belvedere', pose: 'sit', palette: 3, variant: 2, position: s1.position, yaw: s1.yaw, phase: 0.7 });
    const s2 = seatAt(80.6, -21.2, 2.07, Math.PI * 0.6);
    add({ id: 'belvedere-player-2', room: 'belvedere', pose: 'sit', palette: 5, variant: 4, position: s2.position, yaw: s2.yaw, phase: 1.7 });
    add({ id: 'belvedere-guest-1', room: 'belvedere', pose: 'stand', palette: 4, variant: 1, position: [75.2, -25.2], yaw: FACE_NORTH, phase: 0.5 });
    add({ id: 'belvedere-guest-2', room: 'belvedere', pose: 'stand', palette: 2, variant: 6, position: [77.0, -25.4], yaw: FACE_NORTH, phase: 2.2 });
  }

  // ---------------------------------------------------------------- Le Lagon (Phase 29)
  {
    add({ id: 'lagoon-bartender', room: 'lagoon', pose: 'stand', role: 'dealer', palette: 2, position: [79.6, 12.5], yaw: (-Math.PI / 2), phase: 0.3 });
    // Phase 30 — croupier animé de la table de Pai Gow.
    add({ id: 'lagoon-paigow-dealer', room: 'lagoon', pose: 'stand', role: 'dealer', palette: 0, position: [72, 16.95], yaw: FACE_SOUTH, phase: 0.9 });
    add({ id: 'lagoon-guest-1', room: 'lagoon', pose: 'drink', palette: 1, variant: 3, position: [78.2, 10.2], yaw: (-Math.PI / 2), phase: 0.9 });
    add({ id: 'lagoon-guest-2', room: 'lagoon', pose: 'stand', palette: 4, variant: 5, position: [71.4, 9.0], yaw: (Math.PI / 2), phase: 1.5 });
    add({ id: 'lagoon-guest-3', room: 'lagoon', pose: 'sit', palette: 5, variant: 2, position: [71.0, 8.3], yaw: (Math.PI / 2), phase: 2.1 });
    add({ id: 'lagoon-guest-4', room: 'lagoon', pose: 'drink', palette: 0, variant: 6, position: [71.2, 15.4], yaw: (Math.PI / 2), phase: 2.8 });
  }

  // ---------------------------------------------------------------- Salle Prestige (Phase 20)
  {
    // Croupier privé de la roulette centrale et croupier du blackjack privé.
    add({ id: 'prestige-dealer', room: 'prestige', pose: 'stand', role: 'dealer', palette: 0, position: [48.0, 15.15], yaw: FACE_SOUTH, phase: 0.8 });
    add({ id: 'prestige-bj-dealer', room: 'prestige', pose: 'stand', role: 'dealer', palette: 1, position: [43.8, 10.75], yaw: FACE_SOUTH, phase: 1.8 });
  }

  // ---------------------------------------------------------------- Phase 28 : foule supplémentaire
  // Marcheurs « crowd » : affichés selon l'affluence (cycle jour/nuit).
  // Ils réutilisent les chemins déjà validés (aucun obstacle traversé).
  add({ id: 'crowd-corridor-c', room: 'corridor', pose: 'walk', palette: 1, variant: 5, path: [[-2, -20], [-2, -80]], speed: 1.1, phase: 2.2, crowd: true });
  add({ id: 'crowd-corridor-d', room: 'corridor', pose: 'walk', palette: 4, variant: 2, path: [[-2, 2], [-2, -12]], speed: 1.0, phase: 3.1, crowd: true });
  add({
    id: 'crowd-hall-walker-4',
    room: 'hall',
    pose: 'walk',
    palette: 1,
    variant: 6,
    path: [[-4.2, 16.6], [4.2, 16.6], [4.2, 10.2], [-4.2, 10.2]],
    speed: 1.0,
    phase: 3.3,
    crowd: true,
  });
  add({
    id: 'crowd-hall-walker-5',
    room: 'hall',
    pose: 'walk',
    palette: 2,
    variant: 1,
    path: [[7.2, 16.2], [14.2, 16.2], [14.2, 19.6], [8.2, 19.6]],
    speed: 0.92,
    phase: 5.0,
    crowd: true,
  });

  // ---------------------------------------------------------------- Le Studio (Phase 34)
  // Léo anime le Grand Quiz derrière le pupitre, quatre spectateurs dans les gradins.
  add({ id: 'studio-host', room: 'studio', pose: 'stand', role: 'host', palette: 1, variant: 5, position: [90, 16.6], yaw: 0, phase: 0.4 });
  add({ id: 'studio-sitter-1', room: 'studio', pose: 'sit', palette: 0, variant: 2, position: [86.1, 7.4], yaw: Math.PI / 2, phase: 0.5 });
  add({ id: 'studio-sitter-2', room: 'studio', pose: 'drink', palette: 2, variant: 4, position: [86.1, 9.3], yaw: Math.PI / 2, phase: 1.3 });
  add({ id: 'studio-sitter-3', room: 'studio', pose: 'sit', palette: 3, variant: 1, position: [93.9, 7.4], yaw: -Math.PI / 2, phase: 2.0 });
  add({ id: 'studio-sitter-4', room: 'studio', pose: 'drink', palette: 5, variant: 6, position: [93.9, 9.3], yaw: -Math.PI / 2, phase: 2.7 });
  add({ id: 'studio-cam-op', room: 'studio', pose: 'stand', palette: 4, variant: 3, position: [87.2, 13.4], yaw: Math.atan2(1.5, 2), phase: 1.1 });

  // ---------------------------------------------------------------- Les Enchères (Phase 35)
  // Maître Bellac derrière l'estrade, les 3 enchérisseurs IA à leurs pupitres, des spectateurs dans l'allée.
  // Deux palettes seulement (0 et 4) : les matériaux teintés sont partagés et
  // fusionnés en un petit nombre de maillages, pour tenir le budget de draws.
  add({ id: 'encheres-commissaire', room: 'encheres', pose: 'stand', role: 'host', palette: 0, variant: 5, position: [90, -25.2], yaw: FACE_SOUTH, phase: 0.3 });
  add({ id: 'encheres-bidder-vera', room: 'encheres', pose: 'sit', palette: 4, variant: 2, position: [86.7, -14.05], yaw: FACE_NORTH, phase: 0.6 });
  add({ id: 'encheres-bidder-marco', room: 'encheres', pose: 'sit', palette: 0, variant: 1, position: [90, -14.05], yaw: FACE_NORTH, phase: 1.4 });
  add({ id: 'encheres-bidder-dorian', room: 'encheres', pose: 'sit', palette: 4, variant: 4, position: [93.3, -14.05], yaw: FACE_NORTH, phase: 2.2 });
  add({ id: 'encheres-guest-1', room: 'encheres', pose: 'stand', palette: 0, variant: 3, position: [86.6, -9.4], yaw: Math.atan2(2.4, -6.6), phase: 0.7 });
  add({ id: 'encheres-guest-2', room: 'encheres', pose: 'stand', palette: 4, variant: 6, position: [93.4, -9.2], yaw: Math.atan2(-2.4, -6.6), phase: 1.5 });
  add({ id: 'encheres-guest-3', room: 'encheres', pose: 'drink', palette: 0, variant: 2, position: [87.4, -6.8], yaw: Math.atan2(1.6, -8.2), phase: 2.3 });
  add({ id: 'encheres-guest-4', room: 'encheres', pose: 'drink', palette: 4, variant: 5, position: [92.6, -6.8], yaw: Math.atan2(-1.6, -8.2), phase: 3.1 });

  // ---------------------------------------------------------------- Néon 80 (Phase 39)
  // DJ derrière la console, danseuse sur la piste, deux joueurs autour de la roulette et du High Card.
  add({ id: 'neon80-dj', room: 'neon80', pose: 'stand', role: 'host', palette: 0, variant: 4, position: [102, -25.1], yaw: FACE_SOUTH, phase: 0.4 });
  add({ id: 'neon80-dancer', room: 'neon80', pose: 'walk', palette: 2, variant: 6, path: [[99.4, -12.2], [104.6, -12.2], [104.6, -15.4], [99.4, -15.4]], speed: 1.05, phase: 0.6 });
  add({ id: 'neon80-guest-1', room: 'neon80', pose: 'stand', palette: 5, variant: 3, position: [97.4, -21.9], yaw: look(97.4, -21.9, 99.6, -20.4), phase: 1.1 });
  add({ id: 'neon80-guest-2', room: 'neon80', pose: 'drink', palette: 1, variant: 2, position: [105.4, -17.2], yaw: look(105.4, -17.2, 104.9, -20.4), phase: 2.0 });
  add({ id: 'neon80-roulette-dealer', room: 'neon80', pose: 'stand', role: 'dealer', palette: 1, position: [99.6, -22.5], yaw: FACE_SOUTH, phase: 1.5 });

  // ---------------------------------------------------------------- Terrasse Vista (Phase 39)
  add({ id: 'vista-waiter', room: 'vista', pose: 'stand', role: 'host', palette: 0, variant: 5, position: [118.4, -12.4], yaw: look(118.4, -12.4, 114, -11), phase: 0.5 });
  add({ id: 'vista-guest-scope', room: 'vista', pose: 'stand', palette: 4, variant: 2, position: [112.4, -22.6], yaw: look(112.4, -22.6, 110.6, -23.8), phase: 1.4 });
  add({ id: 'vista-guest-drink', room: 'vista', pose: 'drink', palette: 2, variant: 5, position: [116.9, -12.0], yaw: look(116.9, -12.0, 114, -12.5), phase: 2.3 });
  add({ id: 'vista-guest-stand', room: 'vista', pose: 'stand', palette: 1, variant: 1, position: [111.2, -10.8], yaw: look(111.2, -10.8, 114, -6), phase: 3.0 });
  add({ id: 'vista-bj-dealer', room: 'vista', pose: 'stand', role: 'dealer', palette: 1, position: [111.9, -20.4], yaw: FACE_SOUTH, phase: 0.8 });
  add({ id: 'vista-roulette-dealer', room: 'vista', pose: 'stand', role: 'dealer', palette: 0, position: [116.2, -20.4], yaw: FACE_SOUTH, phase: 1.7 });

  // ---------------------------------------------------------------- Club High-Roller (Phase 39)
  // Concierge derrière le bureau d'accueil, croupiers de roulette et de baccara, deux membres du cercle.
  add({ id: 'highroller-concierge', room: 'highroller', pose: 'stand', role: 'host', palette: 0, variant: 3, position: [108, 21.25], yaw: FACE_NORTH, phase: 0.3 });
  add({ id: 'highroller-roulette-dealer', room: 'highroller', pose: 'stand', role: 'dealer', palette: 1, position: [101.6, 8.4], yaw: FACE_SOUTH, phase: 0.9 });
  add({ id: 'highroller-baccara-dealer', room: 'highroller', pose: 'stand', role: 'dealer', palette: 0, position: [101.6, 15.2], yaw: FACE_SOUTH, phase: 1.8 });
  add({ id: 'highroller-guest-1', room: 'highroller', pose: 'drink', palette: 4, variant: 6, position: [104.8, 17.4], yaw: look(104.8, 17.4, 101.6, 17.4), phase: 2.4 });
  add({ id: 'highroller-guest-2', room: 'highroller', pose: 'stand', palette: 1, variant: 2, position: [114.6, 9.8], yaw: look(114.6, 9.8, 109, 13), phase: 3.2 });

  // ---------------------------------------------------------------- Le Stud (Phase 48)
  // Barman derrière le comptoir, croupiers des deux tables, deux habitués du comptoir.
  add({ id: 'stud-barman', room: 'stud', pose: 'stand', role: 'host', palette: 0, variant: 3, position: [126, 21.1], yaw: FACE_NORTH, phase: 0.3 });
  add({ id: 'stud-dealer-threecard', room: 'stud', pose: 'stand', role: 'dealer', palette: 2, position: [123.4, 11.4], yaw: FACE_SOUTH, phase: 0.9 });
  add({ id: 'stud-dealer-letitride', room: 'stud', pose: 'stand', role: 'dealer', palette: 1, position: [128.6, 11.4], yaw: FACE_SOUTH, phase: 1.8 });
  add({ id: 'stud-guest-1', room: 'stud', pose: 'drink', palette: 4, variant: 6, position: [124.3, 19.4], yaw: look(124.3, 19.4, 126, 20.6), phase: 2.4 });
  add({ id: 'stud-guest-2', room: 'stud', pose: 'stand', palette: 1, variant: 2, position: [121.7, 15.9], yaw: look(121.7, 15.9, 123.4, 13.4), phase: 3.2 });

  // ---------------------------------------------------------------- Le Turf (étape 2)
  // Deux turfistes le long de la piste, un habitué du guichet et un hôte à l'accueil.
  add({ id: 'turf-punter-1', room: 'turf', pose: 'stand', palette: 2, variant: 4, position: [129.95, -11.8], yaw: look(129.95, -11.8, 126.5, -13.2), phase: 0.5 });
  add({ id: 'turf-punter-2', room: 'turf', pose: 'drink', palette: 5, variant: 1, position: [129.95, -23.0], yaw: look(129.95, -23.0, 126.5, -21.6), phase: 1.6 });
  add({ id: 'turf-punter-3', room: 'turf', pose: 'stand', palette: 1, variant: 6, position: [122.6, -8.4], yaw: look(122.6, -8.4, 124.5, -12.0), phase: 2.3 });
  add({ id: 'turf-host', room: 'turf', pose: 'stand', role: 'host', palette: 0, variant: 3, position: [122.6, -6.4], yaw: look(122.6, -6.4, 121.0, -6.2), phase: 3.1 });

  // ---------------------------------------------------------------- Le Cercle (étape 2)
  // Hôte à l'accueil, croupiers des deux tables, un membre du club près des tables.
  add({ id: 'cercle-host', room: 'cercle', pose: 'stand', role: 'host', palette: 0, variant: 3, position: [135.6, -7.6], yaw: look(135.6, -7.6, 138, -5.5), phase: 0.4 });
  add({ id: 'cercle-dealer-caribbean', room: 'cercle', pose: 'stand', role: 'dealer', palette: 2, position: [135.4, -18.65], yaw: FACE_SOUTH, phase: 1.0 });
  add({ id: 'cercle-dealer-war', room: 'cercle', pose: 'stand', role: 'dealer', palette: 1, position: [140.6, -18.65], yaw: FACE_SOUTH, phase: 1.9 });
  add({ id: 'cercle-guest', room: 'cercle', pose: 'drink', palette: 4, variant: 6, position: [141.3, -9.4], yaw: look(141.3, -9.4, 139.6, -12.2), phase: 2.6 });

  // Étape 3 : les PNJ des salles déplacées à l'étage montent avec leur salle.
  return transformNpcDefs(defs, (id) => getRoom(id).bounds).map((def) =>
    def.room !== 'corridor' && isUpperRoom(def.room)
      ? { ...def, groundY: (def.groundY ?? 0) + UPPER_Y }
      : def,
  );
}
