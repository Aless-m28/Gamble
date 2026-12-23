import type * as THREE from 'three';
import type { AABB } from '../../../game/systems/CollisionSystem';
import type { QualityRuntime } from '../../../config/settings';
import type { RoomId } from '../../../data/rooms';
import type { PlayableGameKind } from '../../../data/tables';
import type { RouletteSpin } from './props';
import type { SlotMachine } from '../../models/SlotMachine';
import type { TableGames3D } from '../../models/TableGames3D';

/** Informations d'une table / objet interactif dont le jeu arrive à la Phase 4. */
export interface TableInfo {
  title: string;
  rules: string;
  roomName: string;
  kind: string;
}

export interface Interactable {
  id: string;
  label: string;
  machineId?: string;
  /** Présent pour les tables Phase 13 : ouvre le jeu p12 dans le hub par-dessus la salle. */
  p12Game?: import('../../../games/p12/games').P12GameId;
  /** Présent pour les machines Phase 14 du Salon Astral (Cascade Astrale, Tour de bonus). */
  astralGame?: import('../../../game/store').AstralGameId;
  /** Phase 24 — grande Roue de la Fortune du hall. */
  fortuneWheel?: boolean;
  /** Phase 30 — table 3D Pai Gow / Chemin de fer : ouvre le jeu par-dessus la scène. */
  p29Game?: 'paigow' | 'chemin';
  p29TableId?: string;
  /** Phase 48 — table du Stud (Three Card Poker ou Let It Ride) jouée en 3D. */
  studGame?: 'threecard' | 'letitride';
  studTableId?: string;
  /** Étape 2 — tables du Cercle (Caribbean Stud ou Casino War) jouées en 3D. */
  cercleGame?: 'caribbeanstud' | 'casinowar';
  cercleTableId?: string;
  /** Phase 31 — guichet de la Banque Royale du hall. */
  bank?: boolean;
  /** Phase 38 — tabouret de bar où s'asseoir (0..2). */
  seatBar?: number;
  /** Phase 38 — entrée du bassin du Lagon. */
  poolEntry?: boolean;
  /** Transat du Lagon où s'allonger (0..3). */
  seatSunbed?: number;
  /** Phase 39 — interaction propre aux nouvelles salles (jukebox Néon 80, télescope Vista, concierge High-Roller). */
  p39Action?: 'juke' | 'telescope' | 'concierge';
  /** Phase 41 — borne du Tournoi Royal en direct (salle des Tournois). */
  p41Action?: 'tournament' | 'events';
  /** Étape 2/3 — guichet du Turf : ouvre la fiche de pari. */
  turfAction?: 'guichet';
  /** Étape 3 — ascenseur : appel depuis le palier ou trajet depuis la cabine. */
  elevatorAction?: 'call' | 'go';
  /** Phase 30 — table 3D utilisée (pour le compteur de succès). */
  /** Présent pour les tables jouables (Phase 4a) : ouvre le jeu de table. */
  game?: PlayableGameKind;
  gameId?: string;
  /** Présent pour les tables et objets : ouvre la fiche « disponible à la Phase 4 ». */
  table?: TableInfo;
  /** Point visé (monde) pour la visée et la distance d'interaction. */
  anchor: THREE.Object3D;
  anchorOffset: THREE.Vector3;
}

/** Temps de construction mesurés (ms) pour le diagnostic et les tests de chargement. */
export interface BuildTimings {
  shellMs: number;
  roomsMs: Record<string, number>;
  finalizeMs: number;
  totalMs: number;
}

export interface VisualStats {
  meshes: number;
  triangles: number;
  lights: number;
  materials: number;
}

export interface HallBuild {
  root: THREE.Group;
  obstacles: AABB[];
  interactables: Interactable[];
  machines: SlotMachine[];
  tableGames: TableGames3D;
  roulettes: Array<RouletteSpin & { tableId?: string }>;
  /** Projecteur qui porte la shadow map unique du casino (hall). */
  shadowLight: THREE.SpotLight | null;
  /** Nombre de maillages par zone après fusion statique (diagnostic). */
  meshCounts: Record<string, number>;
  /** Budget visuel par zone (Phase 22) : maillages, triangles, lumières, matériaux. */
  visualStats: Record<string, VisualStats>;
  /** Temps de construction de la scène (ms). */
  timings: BuildTimings;
  /** Nombre de constructions de chaque salle (doit valoir 1 : cache). */
  roomBuildCounts: Record<string, number>;
  /** Phase 25 : prépare la salle cible et ses voisines (matrices + lumières) et renvoie la durée bloquante en ms. */
  prepareRoom: (roomId: RoomId) => number;
  /** Phase 26 : applique (ou retire) une décoration achetée dans une salle. */
  setRoomDecoration: (roomId: RoomId, itemId: string | null) => void;
  /** Phase 39 : applique les décors, l'avatar et les pièces de luxe achetés dans la boutique. */
  setBoutiqueDecor: (state: import('../../../games/phase39/shop39Store').BoutiqueHallState | null) => void;
  /** Phase 39 : rafraîchit dos de cartes, dés et jetons de TableGames3D après un changement d'équipement. */
  refreshTableLook: () => void;
  /** Applique les options de qualité sans reconstruire la scène. */
  setQuality: (runtime: QualityRuntime) => void;
  /** Phase 28 — applique le cycle jour/nuit (0 = jour, 1 = nuit) aux lumières des salles. */
  setDayNight: (darkness: number) => void;
  /** Phase 29 — guirlandes et décor du Grand Soir (20 h – 23 h). */
  setGrandSoir: (active: boolean) => void;
  /** Phase 28 — règle l'affluence de la foule (0..1). */
  setCrowd: (factor: number) => void;
  /** Phase 28 — fait acquiescer les croupiers de la salle visible. */
  nodDealers: (kind: 'win' | 'lose' | 'push') => void;
  /** Phase 36 — masque les PNJ d'une salle pendant qu'on joue à une table (vue siège). */
  setRoomNpcsHidden: (room: string, hidden: boolean) => void;
  /** Étape 3 — ascenseur fonctionnel (hall ↔ étage). */
  elevator: import('./upperShell').ElevatorApi | null;
  update: (dt: number, elapsed: number, playerX?: number, playerZ?: number, playerY?: number) => void;
  dispose: () => void;
}
