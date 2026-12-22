import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { BaccaratRoundResult } from '../../games/baccarat';
import type { BlackjackRound, Card } from '../../games/blackjack';
import type { PokerHand } from '../../games/poker';
import { ROULETTE_WHEEL_ORDER, type RouletteBet } from '../../games/roulette';
import { createCardTexture, createDiceFaceTexture, createPlayingCardTexture } from '../materials/roomTextures';
import { shop39CardBack, shop39ChipColor, shop39Dice } from '../../games/phase39/shop39Store';
import type { RouletteSpin } from '../scenes/rooms/props';
import { useGameStore } from '../../game/store';
import { useTableStore } from '../../games/tableStore';
import { buildSegmentedCharacter, type SegmentedCharacter } from './SegmentedCharacter';

/**
 * Animations 3D des jeux de table (Phase 4a) :
 * - roulette : rotor qui ralentit, bille qui orbite puis tombe dans la case ;
 * - blackjack / baccarat : cartes 3D distribuées depuis le sabot et retournées ;
 * - jetons 3D posés sur le tapis de la roulette.
 * Les cartes et jetons sont créés à l'entrée en jeu et retirés à la sortie.
 */

export interface RouletteRef extends RouletteSpin {
  tableId?: string;
  group?: THREE.Group;
  wheel?: THREE.Group;
  radius?: number;
}

interface CardSlot {
  mesh: THREE.Mesh;
  front: THREE.MeshBasicMaterial;
  back: THREE.MeshBasicMaterial;
  card: Card;
  hidden: boolean;
  x: number;
  z: number;
  phase: 'wait' | 'waitflip' | 'fly' | 'flip' | 'idle';
  t: number;
  delay: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  flipped: boolean;
}

interface RouletteAnim {
  ref: RouletteRef;
  spinning: boolean;
  t: number;
  duration: number;
  startRotor: number;
  targetRotor: number;
  resultIndex: number;
  ballStart: number;
  /** Fraction du tour où la bille quitte la piste et tombe dans sa case. */
  kLand: number;
  /** Nombre de tours de spirale de la bille avant la chute. */
  ballTurns: number;
  /** Décalage angulaire et rayon de la bille au moment de la chute. */
  landOffset: number;
  landRadius: number;
  onDone: (() => void) | null;
}

/** Repère de la roue : la bille tourne dans le sens inverse du rotor. */
const ROULETTE_TWO_PI = Math.PI * 2;
/** Le pointeur (case gagnante) est côté joueur, à +Z dans le repère local de Wheel. */
const ROULETTE_MARKER_ANGLE = Math.PI / 2;
/** Rayon relatif des cases du rotor (identique au modèle Blender et au repli). */
export const ROULETTE_POCKET_RATIO = 0.78;
/** Hauteur (repère local de Wheel) du centre de la bille posée dans une case. */
export const ROULETTE_POCKET_Y = 0.236;

/** Angle local Three.js (autour de +Y) du centre de la case d'index `index` du rotor. */
export function roulettePocketAngle(index: number): number {
  const step = ROULETTE_TWO_PI / ROULETTE_WHEEL_ORDER.length;
  return -Math.PI / 2 + (index + 0.5) * step;
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

const TABLE_TOP = 0.925;
const CRAPS_FELT = 0.904;
const DIE_HALF = 0.15;

/** Orientation (euler) qui place la face de valeur `v` vers le haut du cube [3,4,1,6,2,5]. */
const DICE_REST_EULER: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  2: [-Math.PI / 2, 0, 0],
  3: [0, 0, Math.PI / 2],
  4: [0, 0, -Math.PI / 2],
  5: [Math.PI / 2, 0, 0],
  6: [Math.PI, 0, 0],
};

/** Positions locales des cartes fermées des 5 sièges de poker (0 = joueur humain, en bas). */
export const POKER_SEAT_POS: ReadonlyArray<{ x: number; z: number }> = [
  { x: 0, z: 0.56 },
  { x: -0.88, z: 0.36 },
  { x: -0.46, z: -0.78 },
  { x: 0.46, z: -0.78 },
  { x: 0.88, z: 0.36 },
];
/** Écartement horizontal des deux cartes d'une main (aucun chevauchement). */
export const POKER_HOLE_SPACING = 0.19;
/** Écartement des cartes communes au centre du tapis (cartes de 0,30 m de large). */
export const POKER_BOARD_SPACING = 0.33;
/** Ligne des cartes communes (au-dessus du pot) et ligne des cartes du joueur. */
export const POKER_BOARD_Z = -0.06;
export const POKER_POT_Z = 0.25;

interface CrapsAnim {
  t: number;
  duration: number;
  die1: THREE.Mesh;
  die2: THREE.Mesh;
  from1: THREE.Vector3;
  from2: THREE.Vector3;
  to1: THREE.Vector3;
  to2: THREE.Vector3;
  e1: [number, number, number];
  e2: [number, number, number];
  onDone: (() => void) | null;
  running: boolean;
}

interface FlyingChip {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  delay: number;
  duration: number;
  lift: number;
}

interface PokerBotRig {
  rig: SegmentedCharacter;
  seat: number;
  gesture: number;
  lastBet: number;
  folded: boolean;
  out: boolean;
  turn: boolean;
  winner: boolean;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

const CHIP_COLORS: Record<number, number> = {
  5: 0xc8102e,
  10: 0x1d4ed8,
  20: 0x0f8a3c,
  25: 0x1d4ed8,
  40: 0x0f8a3c,
  50: 0xd4a53a,
  100: 0x111114,
  200: 0xd4a53a,
  250: 0x111114,
  500: 0x7a1fa2,
};

function chipColorFor(amount: number): number {
  let base: number;
  if (CHIP_COLORS[amount] !== undefined) base = CHIP_COLORS[amount] as number;
  else if (amount >= 500) base = 0x7a1fa2;
  else if (amount >= 100) base = 0x111114;
  else if (amount >= 50) base = 0xd4a53a;
  else if (amount >= 20) base = 0x0f8a3c;
  else base = 0xc8102e;
  // Phase 39 — palette de jetons équipée à la boutique.
  return shop39ChipColor(amount, base);
}

/** Position sur le tapis de la roulette (repère local de la table) d'une mise. */
function rouletteChipPosition(bet: RouletteBet): { x: number; z: number } {
  const numberPos = (n: number): { x: number; z: number } => {
    if (n === 0) return { x: -1.48, z: -0.2 };
    const col = Math.floor((n - 1) / 3);
    const row = (n - 1) % 3;
    return { x: -1.34 + col * 0.145, z: -0.52 + row * 0.19 };
  };
  switch (bet.type) {
    case 'red':
      return { x: -1.15, z: 0.4 };
    case 'black':
      return { x: -0.98, z: 0.4 };
    case 'odd':
      return { x: -0.66, z: 0.4 };
    case 'even':
      return { x: -0.49, z: 0.4 };
    case 'low':
      return { x: -1.34, z: 0.4 };
    case 'high':
      return { x: -0.3, z: 0.4 };
    case 'dozen': {
      const avg = bet.numbers.reduce((s, n) => s + n, 0) / Math.max(1, bet.numbers.length);
      return { x: -1.34 + (Math.floor((avg - 1) / 3) + 0.5) * 0.145, z: 0.17 };
    }
    case 'column': {
      const avgRow = bet.numbers.reduce((s, n) => s + ((n - 1) % 3), 0) / Math.max(1, bet.numbers.length);
      return { x: -0.36, z: -0.52 + avgRow * 0.19 };
    }
    default: {
      // Plein, cheval, transversale, carré : moyenne des cases couvertes.
      let sx = 0;
      let sz = 0;
      for (const n of bet.numbers) {
        const p = numberPos(n);
        sx += p.x;
        sz += p.z;
      }
      const len = Math.max(1, bet.numbers.length);
      const jitter = (bet.numbers[0] ?? 1) * 0.013;
      return { x: sx / len + jitter, z: sz / len + jitter * 0.6 };
    }
  }
}

export class TableGames3D {
  readonly group = new THREE.Group();

  // Phase 36 : cartes et jetons agrandis pour être lisibles depuis le siège du joueur.
  private readonly cardGeo = new THREE.PlaneGeometry(0.3, 0.42);
  private readonly chipGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.024, 18);
  private readonly backTex: THREE.CanvasTexture;
  private readonly backMat: THREE.MeshBasicMaterial;
  private readonly frontMats = new Map<string, THREE.MeshBasicMaterial>();
  private readonly chipMats = new Map<number, THREE.MeshStandardMaterial>();

  private activeTableId: string | null = null;
  private activeKind: 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps' | null = null;
  private activeGroup: THREE.Group | null = null;
  private hiddenStatics: THREE.Object3D[] = [];
  private cards: CardSlot[] = [];
  private cardByKey = new Map<string, CardSlot>();
  private chips: THREE.Mesh[] = [];
  private shoePos = new THREE.Vector3(0.72, TABLE_TOP + 0.06, -0.4);
  private rouletteIdle = 0;
  private roulette: RouletteAnim | null = null;
  private craps: CrapsAnim | null = null;
  /** Phase 37 : croupier en corps segmenté et animé (12 segments, 6 en qualité faible). */
  private dealerRig: SegmentedCharacter | null = null;
  private tableClock = 0;
  /** Distribution en cours (secondes restantes) : le bras du croupier balaye le tapis. */
  private dealT = 0;
  /** Poussée de jetons vers le gagnant (secondes restantes). */
  private pushT = 0;
  private lastBjSettled = false;
  /** Bots assis autour de la table de poker (corps segmentés animés). */
  private pokerBots: PokerBotRig[] = [];
  private botClock = 0;
  /** Animation de mélange du croupier (s restantes). */
  private shuffleT = 0;
  private shuffleA: THREE.Mesh | null = null;
  private shuffleB: THREE.Mesh | null = null;
  private flying: FlyingChip[] = [];
  private lastPokerComplete = false;
  private lastSeatBets: number[] = [];
  private readonly diceFaces: THREE.MeshStandardMaterial[];
  private roulettes: RouletteRef[];
  /** Retrouve le groupe 3D d'une table (pour masquer ses cartes décoratives). */
  findTableRoot: (tableId: string) => THREE.Object3D | null = () => null;

  constructor(roulettes: RouletteRef[]) {
    this.roulettes = roulettes;
    this.group.name = 'TableGames3D';
    this.backTex = createCardTexture('back', shop39CardBack() ?? undefined);
    this.backMat = new THREE.MeshBasicMaterial({ map: this.backTex, side: THREE.DoubleSide });
    const diceLook = shop39Dice() ?? undefined;
    this.diceFaces = [3, 4, 1, 6, 2, 5].map(
      (pips) =>
        new THREE.MeshStandardMaterial({
          map: createDiceFaceTexture(pips, diceLook),
          roughness: 0.35,
          metalness: 0,
          emissive: new THREE.Color(0xfff1d6),
          emissiveIntensity: 0.08,
        }),
    );
  }

  /** Phase 39 — applique un dos de cartes, des dés ou une palette de jetons équipés (sans reconstruire la scène). */
  refreshBoutiqueLook(): void {
    const nextBack = createCardTexture('back', shop39CardBack() ?? undefined);
    const oldBack = this.backMat.map;
    this.backMat.map = nextBack;
    this.backMat.needsUpdate = true;
    if (oldBack && oldBack !== nextBack) oldBack.dispose();
    const diceLook = shop39Dice() ?? undefined;
    const order = [3, 4, 1, 6, 2, 5];
    this.diceFaces.forEach((mat, i) => {
      const old = mat.map;
      mat.map = createDiceFaceTexture(order[i] ?? 1, diceLook);
      mat.needsUpdate = true;
      if (old) old.dispose();
    });
    for (const m of this.chipMats.values()) m.dispose();
    this.chipMats.clear();
  }

  get activeTable(): string | null {
    return this.activeTableId;
  }

  get activeGame(): 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps' | null {
    return this.activeKind;
  }

  /** Vrai si la roulette de cette table est pilotée par le jeu (et non par l'animation d'ambiance). */
  handlesRoulette(tableId: string | undefined): boolean {
    return !!tableId && this.activeTableId === tableId && this.activeKind === 'roulette';
  }

  private frontMat(card: Card): THREE.MeshBasicMaterial {
    const key = `${card.rank}${card.suit}`;
    let mat = this.frontMats.get(key);
    if (!mat) {
      const tex = createPlayingCardTexture(card.rank, card.suit);
      mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
      this.frontMats.set(key, mat);
    }
    return mat;
  }

  private chipMat(color: number): THREE.MeshStandardMaterial {
    let mat = this.chipMats.get(color);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.15, emissive: color, emissiveIntensity: 0.12 });
      this.chipMats.set(color, mat);
    }
    return mat;
  }

  private clearCards(): void {
    if (this.activeGroup) {
      for (const slot of this.cards) this.activeGroup.remove(slot.mesh);
    }
    this.cards = [];
    this.cardByKey.clear();
  }

  private clearChips(): void {
    if (this.activeGroup) {
      for (const chip of this.chips) this.activeGroup.remove(chip);
      for (const f of this.flying) this.activeGroup.remove(f.mesh);
    }
    this.chips = [];
    this.flying = [];
  }

  /** Entre en jeu à une table : prépare le groupe d'animation et masque les cartes décoratives. */
  enter(tableId: string, kind: 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps', x: number, z: number, rotY: number): void {
    this.leave();
    this.activeTableId = tableId;
    this.activeKind = kind;
    const g = new THREE.Group();
    g.name = 'ActiveTableGame';
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.group.add(g);
    this.activeGroup = g;
    // Masque les cartes statiques de cette table pour laisser place aux cartes animées.
    const root = this.findTableRoot(tableId);
    if (root) {
      root.traverse((obj) => {
        if ((obj.name === 'static-card' || (kind === 'craps' && obj.name === 'static-die')) && obj.visible) {
          obj.visible = false;
          this.hiddenStatics.push(obj);
        }
      });
    }
    if (kind === 'blackjack') this.shoePos.set(0.72, TABLE_TOP + 0.07, -0.35);
    if (kind === 'baccarat') this.shoePos.set(0.9, TABLE_TOP + 0.07, -0.55);
    if (kind === 'poker') this.shoePos.set(-0.95, TABLE_TOP + 0.08, -0.15);
    if (kind === 'craps') this.setupCraps();
    // Phase 36 : un croupier animé est présent à chaque table jouée.
    this.setupDealer(kind);
    this.lastPokerComplete = false;
    this.lastSeatBets = [];
    this.lastBjSettled = false;
    this.dealT = 0;
    this.pushT = 0;
    this.botClock = 0;
  }

  /** Installe le croupier segmenté derrière la table et, au poker, les bots assis autour du tapis. */
  private setupDealer(kind: 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps'): void {
    if (!this.activeGroup || this.dealerRig) return;
    const low = useGameStore.getState().quality === 'low';
    const palette = kind === 'roulette' ? 5 : kind === 'blackjack' ? 0 : kind === 'baccarat' ? 1 : kind === 'poker' ? 3 : 4;
    const rig = buildSegmentedCharacter('dealer', { palette, variant: palette, low });
    const dealer = rig.group;
    if (kind === 'craps') {
      dealer.position.set(-2.55, 0, 0.05);
      dealer.rotation.y = Math.PI / 2;
    } else if (kind === 'roulette') {
      dealer.position.set(0, 0, -2.05);
    } else if (kind === 'blackjack') {
      dealer.position.set(0, 0, -1.9);
    } else {
      // Poker et baccara : croupier derrière le bord du tapis (rayon 1,5 m).
      dealer.position.set(0, 0, -2.08);
    }
    this.activeGroup.add(dealer);
    this.dealerRig = rig;
    this.setupPokerBots(low);
  }

  /**
   * Phase 37 : quatre bots assis autour du tapis de poker, bustes et bras articulés.
   * En qualité faible ils sont masqués (comme les PNJ statiques des salles) pour que
   * la table de poker reste sous 60 draw calls (croupier simplifié à 6 segments seul).
   * En qualité moyenne/haute ils ne s'affichent qu'en vue de dessus : en vue au siège,
   * les PNJ statiques de la salle (déjà assis aux places) restent seuls, sans doublon.
   */
  private setupPokerBots(low: boolean): void {
    this.pokerBots = [];
    if (!this.activeGroup || this.activeKind !== 'poker' || low) return;
    for (let seat = 1; seat <= 4; seat++) {
      const p = POKER_SEAT_POS[seat] ?? POKER_SEAT_POS[0]!;
      const len = Math.hypot(p.x, p.z) || 1;
      const rx = (p.x / len) * 1.66;
      const rz = (p.z / len) * 1.66;
      const rig = buildSegmentedCharacter('bot-sit', { palette: 1 + ((seat * 2 + 1) % 7), variant: seat + 1, low });
      rig.group.position.set(rx, 0.02, rz);
      rig.group.rotation.y = Math.atan2(-rx, -rz);
      const parts = rig.parts;
      parts.armL.rotation.set(-0.95, 0.12, -0.22);
      parts.armR.rotation.set(-0.95, -0.12, 0.22);
      if (parts.foreL) parts.foreL.rotation.x = -1.05;
      if (parts.foreR) parts.foreR.rotation.x = -1.05;
      parts.head.rotation.x = 0.12;
      this.activeGroup.add(rig.group);
      this.pokerBots.push({ rig, seat, gesture: 0, lastBet: 0, folded: false, out: false, turn: false, winner: false });
    }
  }

  /** Le croupier mélange les cartes (riffle) et s'apprête à distribuer. */
  shuffle(): void {
    if (!this.activeGroup) return;
    this.shuffleT = 1.15;
    if (!this.shuffleA) {
      this.shuffleA = new THREE.Mesh(this.cardGeo, this.backMat);
      this.shuffleA.renderOrder = 3;
      this.shuffleB = new THREE.Mesh(this.cardGeo, this.backMat);
      this.shuffleB.renderOrder = 3;
      this.activeGroup.add(this.shuffleA);
      this.activeGroup.add(this.shuffleB);
    }
    const a = this.shuffleA;
    const b = this.shuffleB;
    if (a && b) {
      a.visible = true;
      b.visible = true;
      // Deux piles de cartes posées près du sabot, côté croupier.
      a.position.set(this.shoePos.x - 0.18, TABLE_TOP + 0.02, this.shoePos.z - 0.05);
      b.position.set(this.shoePos.x + 0.02, TABLE_TOP + 0.02, this.shoePos.z - 0.05);
      for (const m of [a, b]) {
        m.rotation.set(-Math.PI / 2, 0, 0);
        m.scale.set(0.8, 0.8, 0.8);
      }
    }
  }

  /** Prépare les deux dés 3D et le croupier animé de la table de craps. */
  private setupCraps(): void {
    if (!this.activeGroup) return;
    const dieGeo = new RoundedBoxGeometry(0.3, 0.3, 0.3, 3, 0.04);
    const mkDie = (value: number, x: number, z: number): THREE.Mesh => {
      const die = new THREE.Mesh(dieGeo, this.diceFaces);
      die.castShadow = true;
      die.position.set(x, CRAPS_FELT + DIE_HALF, z);
      const e = DICE_REST_EULER[value] ?? DICE_REST_EULER[1]!;
      die.rotation.set(e[0], e[1], e[2]);
      this.activeGroup?.add(die);
      return die;
    };
    const die1 = mkDie(1, 0.55, 0.16);
    const die2 = mkDie(6, 0.95, -0.2);
    this.craps = {
      t: 0,
      duration: 0,
      die1,
      die2,
      from1: die1.position.clone(),
      from2: die2.position.clone(),
      to1: new THREE.Vector3(0.55, CRAPS_FELT + DIE_HALF, 0.16),
      to2: new THREE.Vector3(0.95, CRAPS_FELT + DIE_HALF, -0.2),
      e1: [0, 0, 0],
      e2: [Math.PI, 0, 0],
      onDone: null,
      running: false,
    };
  }

  /** Lance les dés de craps : ils roulent, rebondissent et s'arrêtent sur les faces tirées. */
  rollDice(d1: number, d2: number, duration: number, onDone: () => void): void {
    if (!this.craps || this.activeKind !== 'craps') return;
    const c = this.craps;
    c.t = 0;
    c.duration = Math.max(0.4, duration);
    c.from1.set(-0.1, CRAPS_FELT + DIE_HALF + 0.28, 0.05);
    c.from2.set(0.5, CRAPS_FELT + DIE_HALF + 0.34, -0.32);
    c.e1 = DICE_REST_EULER[Math.max(1, Math.min(6, Math.round(d1)))] ?? DICE_REST_EULER[1]!;
    c.e2 = DICE_REST_EULER[Math.max(1, Math.min(6, Math.round(d2)))] ?? DICE_REST_EULER[1]!;
    c.onDone = onDone;
    c.running = true;
    // Le croupier arme son bras puis lance (animation dans animateDealer).
  }

  /** Quitte la table : retire cartes, jetons et rend la main aux animations d'ambiance. */
  leave(): void {
    if (this.roulette?.spinning) return;
    this.clearCards();
    this.clearChips();
    for (const obj of this.hiddenStatics) obj.visible = true;
    this.hiddenStatics = [];
    if (this.activeGroup) {
      this.group.remove(this.activeGroup);
      this.activeGroup = null;
    }
    this.roulette = null;
    this.rouletteIdle = 0;
    this.craps = null;
    this.dealerRig = null;
    this.pokerBots = [];
    this.dealT = 0;
    this.pushT = 0;
    this.lastBjSettled = false;
    this.shuffleT = 0;
    this.shuffleA = null;
    this.shuffleB = null;
    this.lastPokerComplete = false;
    this.lastSeatBets = [];
    this.activeTableId = null;
    this.activeKind = null;
  }

  /** Lance la roulette : la bille tourne, ralentit et se pose dans la case du numéro sorti. */
  spinRoulette(resultNumber: number, duration: number, onDone: () => void): boolean {
    if (!this.activeTableId || this.activeKind !== 'roulette') return false;
    const ref = this.roulettes.find((r) => r.tableId === this.activeTableId);
    if (!ref || !ref.wheel) return false;
    const index = ROULETTE_WHEEL_ORDER.indexOf(resultNumber);
    if (index < 0) return false;
    const rotor = ref.rotor;
    const startRotor = rotor.rotation.y;
    // Rotation locale de la roue pour amener la case du numéro tiré sous le pointeur.
    // La rotation autour de +Y retire l'angle : angle monde = angle local - rotation.
    const base = roulettePocketAngle(index) - ROULETTE_MARKER_ANGLE;
    const targetRotor = base + ROULETTE_TWO_PI * (Math.floor((startRotor - base) / ROULETTE_TWO_PI) - 8);
    const bp = ref.ball.position;
    const ballStart = Math.abs(bp.x) + Math.abs(bp.z) > 1e-4 ? Math.atan2(bp.z, bp.x) : -Math.PI / 2;
    this.roulette = {
      ref,
      spinning: true,
      t: 0,
      duration: Math.max(0.5, duration),
      startRotor,
      targetRotor,
      resultIndex: index,
      ballStart,
      kLand: 0.66,
      ballTurns: 8.5,
      landOffset: 0,
      landRadius: 0,
      onDone,
    };
    return true;
  }

  /** Met à jour les cartes visibles du blackjack (croupier, mains du joueur, carte cachée). */
  /**
   * Phase 37 : anime le croupier segmenté — respiration, tête tournée vers les
   * joueurs, mélange (deux bras + poignets), distribution (bras droit + main),
   * poussée des jetons (deux avant-bras), lancer des dés (épaule + coude + main).
   */
  private animateDealer(dt: number): void {
    const rig = this.dealerRig;
    if (!rig) return;
    const p = rig.parts;
    const t = this.tableClock;
    if (this.dealT > 0) this.dealT = Math.max(0, this.dealT - dt);
    if (this.pushT > 0) this.pushT = Math.max(0, this.pushT - dt);
    rig.group.position.y = Math.sin(t * 2.1) * 0.011;
    let lean = Math.sin(t * 1.05) * 0.018;
    let headYaw = Math.sin(t * 0.52) * 0.34 + Math.sin(t * 0.19 + 1) * 0.12;
    let headPitch = 0.14 + Math.sin(t * 0.7) * 0.05;
    let aLx = -0.98 + Math.sin(t * 1.3) * 0.035;
    let aLy = 0.1;
    let aLz = -0.16;
    let fLx = -0.78 + Math.sin(t * 1.3 + 0.4) * 0.04;
    let aRx = -0.82 + Math.sin(t * 1.25 + 0.8) * 0.05;
    let aRy = -0.12;
    let aRz = 0.16;
    let fRx = -0.92 + Math.sin(t * 1.25) * 0.045;
    let handR = -0.1;
    if (this.shuffleT > 0) {
      // Riffle : les deux bras mélangent au-dessus du sabot, les poignets battent les piles.
      this.shuffleT = Math.max(0, this.shuffleT - dt);
      const k = 1 - this.shuffleT / 1.15;
      const riffle = Math.sin(k * Math.PI * 8);
      const env = Math.sin(Math.min(1, k) * Math.PI);
      const beat = Math.sin(k * Math.PI * 4);
      lean = 0.13 * env;
      headPitch = 0.3 + Math.abs(beat) * 0.05;
      headYaw = Math.sin(k * Math.PI * 2) * 0.14;
      aRx = -1.0 - 0.12 * env + beat * 0.12;
      aRy = 0.18 * env;
      aRz = 0.12 - beat * 0.08;
      fRx = -0.82 + riffle * 0.34;
      aLx = -1.0 - 0.12 * env - beat * 0.12;
      aLy = -0.18 * env;
      aLz = -0.12 + beat * 0.08;
      fLx = -0.82 - riffle * 0.34;
      handR = -0.1 + riffle * 0.35;
      if (this.shuffleA && this.shuffleB) {
        const mid = this.shoePos.x - 0.08;
        this.shuffleA.position.x = mid - 0.1 + Math.max(0, riffle) * 0.06;
        this.shuffleA.position.y = TABLE_TOP + 0.02 + Math.abs(riffle) * 0.035;
        this.shuffleB.position.x = mid + 0.1 - Math.max(0, -riffle) * 0.06;
        this.shuffleB.position.y = TABLE_TOP + 0.02 + Math.abs(riffle) * 0.035;
        this.shuffleA.rotation.z = riffle * 0.25;
        this.shuffleB.rotation.z = -riffle * 0.25;
      }
      if (this.shuffleT === 0) {
        if (this.shuffleA) this.shuffleA.visible = false;
        if (this.shuffleB) this.shuffleB.visible = false;
      }
    } else if (this.activeKind === 'craps' && this.craps?.running) {
      // Geste de lancer des dés : armé (épaule en arrière), puis fouetté (épaule, coude, main).
      const c = this.craps;
      const k = Math.min(1, c.t / c.duration);
      const wind = k < 0.28 ? k / 0.28 : 1;
      const thr = k >= 0.28 ? Math.min(1, (k - 0.28) / 0.4) : 0;
      aRx = -2.1 + wind * 1.4 + thr * 1.9;
      fRx = -1.5 + wind * 0.5 + thr * 1.0;
      handR = -0.4 + thr * 0.7;
      lean = -0.06 * wind + 0.16 * thr;
      headPitch = 0.22 + 0.1 * thr;
      headYaw = -0.28 * thr;
    } else if (this.dealT > 0) {
      // Distribution : le bras droit puise au sabot, balaye vers le tapis, la main lâche la carte.
      const k = 1 - this.dealT / 0.58;
      const env = Math.sin(Math.min(1, k) * Math.PI);
      const flick = Math.sin(k * Math.PI * 2);
      aRx = -0.82 - env * 0.42 - flick * 0.08;
      aRy = -0.1 + env * 0.32;
      fRx = -0.92 + env * 0.42 - flick * 0.25;
      handR = -0.1 - flick * 0.5;
      lean = 0.06 + env * 0.06;
      headYaw = 0.3 * env + Math.sin(t * 0.52) * 0.1;
      headPitch = 0.24 + env * 0.06;
    } else if (this.pushT > 0) {
      // Pousse les jetons vers le gagnant : les deux avant-bras glissent vers l'avant.
      const k = 1 - this.pushT / 1.0;
      const env = Math.sin(Math.min(1, k) * Math.PI);
      aRx = -0.82 - env * 0.5;
      aRy = -0.1 + env * 0.3;
      fRx = -0.92 + env * 0.62;
      aLx = -0.98 - env * 0.42;
      aLy = 0.1 - env * 0.28;
      fLx = -0.78 + env * 0.56;
      lean = 0.1 + env * 0.1;
      headPitch = 0.3 + env * 0.08;
      headYaw *= 0.3;
    }
    p.torso.rotation.x = lean;
    p.head.rotation.set(headPitch, headYaw, Math.sin(t * 0.4) * 0.03);
    p.armL.rotation.set(aLx, aLy, aLz);
    p.armR.rotation.set(aRx, aRy, aRz);
    if (p.foreL) p.foreL.rotation.x = fLx;
    if (p.foreR) p.foreR.rotation.x = fRx;
    if (p.handL) p.handL.rotation.x = -0.08;
    if (p.handR) p.handR.rotation.x = handR;
  }

  /**
   * Phase 37 : anime les bots assis au poker — respiration, tête qui tourne vers
   * le joueur / ses cartes, bras qui poussent les jetons, buste couché quand le
   * bot se couche, demi-levée bras levés quand il gagne.
   */
  private animatePokerBots(dt: number): void {
    this.botClock += dt;
    const t = this.botClock;
    const topView = useTableStore.getState().cameraView === 'top';
    for (const bot of this.pokerBots) {
      bot.rig.group.visible = topView;
      const p = bot.rig.parts;
      const ph = bot.seat * 1.3;
      if (bot.gesture > 0) bot.gesture = Math.max(0, bot.gesture - dt);
      let lean = 0.1 + Math.sin(t * 1.1 + ph) * 0.02;
      let headYaw = Math.sin(t * 0.5 + ph) * 0.3;
      let headPitch = 0.12;
      let aLx = -0.95;
      let aLy = 0.12;
      let aLz = -0.22;
      let aRx = -0.95;
      let aRy = -0.12;
      let aRz = 0.22;
      let fLx = -1.05;
      let fRx = -1.05;
      let rise = 0;
      if (bot.out) {
        // Éliminé : buste affaissé, bras le long du corps.
        lean = 0.02;
        headPitch = 0.32;
        headYaw = 0;
        aLx = -0.15;
        aRx = -0.15;
        fLx = -0.25;
        fRx = -0.25;
      } else if (bot.folded) {
        // Couché : se penche en arrière, tête basse, bras croisés.
        lean = -0.16;
        headPitch = 0.34;
        headYaw *= 0.25;
        aLy = 0.55;
        aRy = -0.55;
        fLx = -1.45;
        fRx = -1.45;
      } else if (bot.winner) {
        // Gagnant : se lève à moitié et lève les deux bras.
        rise = 0.1 + Math.abs(Math.sin(t * 3.2 + ph)) * 0.04;
        lean = -0.05;
        headPitch = -0.12;
        headYaw = Math.sin(t * 2.2) * 0.3;
        aRx = -2.55 + Math.sin(t * 4 + ph) * 0.12;
        aRy = -0.2;
        aRz = 0.35;
        fRx = -0.35;
        aLx = -2.35 + Math.sin(t * 4 + ph + 1) * 0.12;
        aLy = 0.2;
        aLz = -0.35;
        fLx = -0.4;
      } else if (bot.gesture > 0) {
        // Pousse ses jetons : avant-bras tendu vers le tapis.
        const k = 1 - bot.gesture / 0.7;
        const env = Math.sin(Math.min(1, k) * Math.PI);
        lean = 0.12 + env * 0.1;
        aRx = -0.95 - env * 0.25;
        fRx = -1.05 + env * 0.72;
        headPitch = 0.22;
        headYaw = 0;
      } else if (bot.turn) {
        // À son tour : tête tournée vers le joueur, main qui hésite au-dessus du tapis.
        headYaw = Math.sin(t * 0.9 + ph) * 0.12;
        headPitch = -0.04;
        aRx = -1.35 + Math.sin(t * 5.5) * 0.16;
        fRx = -0.7 + Math.sin(t * 5.5 + 1) * 0.2;
        lean = 0.15;
      }
      p.torso.rotation.x = lean;
      p.head.rotation.set(headPitch, headYaw, Math.sin(t * 0.5 + ph) * 0.03);
      p.armL.rotation.set(aLx, aLy, aLz);
      p.armR.rotation.set(aRx, aRy, aRz);
      if (p.foreL) p.foreL.rotation.x = fLx;
      if (p.foreR) p.foreR.rotation.x = fRx;
      if (p.handL) p.handL.rotation.x = -0.1;
      if (p.handR) p.handR.rotation.x = -0.1;
      bot.rig.group.position.y = 0.02 + rise;
    }
  }

  syncBlackjack(round: BlackjackRound | null): void {
    if (!this.activeGroup || this.activeKind !== 'blackjack') return;
    if (!round) {
      this.clearCards();
      this.lastBjSettled = false;
      return;
    }
    if (round.phase === 'settled' && !this.lastBjSettled) this.pushT = Math.max(this.pushT, 0.95);
    this.lastBjSettled = round.phase === 'settled';
    const desired = new Map<string, { card: Card; hidden: boolean; x: number; z: number }>();
    round.dealer.forEach((card, i) => {
      desired.set(`d-${i}`, { card, hidden: i === 1 && round.holeHidden, x: -0.48 + i * 0.3, z: -0.44 });
    });
    const handCount = round.hands.length;
    round.hands.forEach((hand, h) => {
      const center = (h - (handCount - 1) / 2) * 1.0;
      const len = hand.cards.length;
      const spacing = len > 3 ? 0.16 : 0.32;
      hand.cards.forEach((card, i) => {
        const x = center + (i - (len - 1) / 2) * spacing;
        desired.set(`p-${h}-${i}`, { card, hidden: false, x, z: 0.56 });
      });
    });
    this.reconcileCards(desired);
  }

  /** Met à jour les cartes du baccarat (Joueur en bas, Banque en haut). */
  syncBaccarat(round: BaccaratRoundResult | null): void {
    if (!this.activeGroup || this.activeKind !== 'baccarat') return;
    if (!round) {
      this.clearCards();
      return;
    }
    const desired = new Map<string, { card: Card; hidden: boolean; x: number; z: number }>();
    round.player.forEach((card, i) => {
      desired.set(`bp-${i}`, { card, hidden: false, x: -0.62 + i * 0.31, z: 0.5 });
    });
    round.banker.forEach((card, i) => {
      desired.set(`bb-${i}`, { card, hidden: false, x: -0.9 + i * 0.31, z: -0.5 });
    });
    this.reconcileCards(desired);
  }

  /** Met à jour les cartes et jetons 3D du poker (cartes communes au centre, cartes fermées par siège). */
  syncPoker(hand: PokerHand | null): void {
    if (!this.activeGroup || this.activeKind !== 'poker') return;
    if (!hand) {
      this.clearCards();
      this.clearChips();
      return;
    }
    // Les clés incluent le numéro de main : à chaque nouvelle donne, les anciennes
    // cartes sont retirées et les nouvelles arrivent du sabot (aucune carte figée).
    const handKey = hand.handNumber;
    const desired = new Map<string, { card: Card; hidden: boolean; x: number; z: number }>();
    hand.community.forEach((card, i) => {
      const offset = (i - (hand.community.length - 1) / 2) * POKER_BOARD_SPACING;
      desired.set(`c-${handKey}-${i}`, { card, hidden: false, x: offset, z: POKER_BOARD_Z });
    });
    const reveal = new Set(hand.outcome?.reveal ?? []);
    hand.players.forEach((p, seat) => {
      const pos = POKER_SEAT_POS[seat] ?? POKER_SEAT_POS[0]!;
      p.cards.forEach((card, j) => {
        const hidden = seat !== 0 && !reveal.has(seat);
        const dx = j === 0 ? -POKER_HOLE_SPACING : j === 1 ? POKER_HOLE_SPACING : (j - 1) * POKER_HOLE_SPACING * 2;
        desired.set(`h-${handKey}-${seat}-${j}`, { card, hidden, x: pos.x + dx, z: pos.z });
      });
    });
    this.reconcileCards(desired);
    // Jetons : pot au centre (entre le tableau et les cartes du joueur) et mises devant chaque joueur.
    this.clearChips();
    const pot = hand.players.reduce((sum, p) => sum + p.totalBet, 0);
    const mat = this.chipMat(chipColorFor(Math.max(20, pot)));
    const potStack = Math.min(7, Math.max(1, Math.round(pot / 40)));
    for (let k = 0; k < potStack; k++) {
      const chip = new THREE.Mesh(this.chipGeo, mat);
      chip.position.set(0.05 + (k % 2) * 0.04, TABLE_TOP + 0.012 + k * 0.026, POKER_POT_Z);
      this.activeGroup.add(chip);
      this.chips.push(chip);
    }
    // Phase 36 : les nouveaux jetons misés glissent du siège vers le pot.
    const complete = hand.phase === 'complete';
    hand.players.forEach((p) => {
      const prev = this.lastSeatBets[p.index] ?? 0;
      if (p.bet > prev && !complete) {
        const seat = POKER_SEAT_POS[p.index] ?? POKER_SEAT_POS[0]!;
        const source = p.index === 0 ? { x: 0.46, z: 0.56 } : { x: seat.x * 0.55, z: seat.z * 0.55 };
        const n = Math.min(4, Math.max(1, Math.round((p.bet - prev) / 40)));
        for (let k = 0; k < n; k++) {
          this.spawnFlyingChip(
            chipColorFor(Math.max(20, p.bet)),
            new THREE.Vector3(source.x, TABLE_TOP + 0.03, source.z),
            new THREE.Vector3(0.05 + (k % 2) * 0.04, TABLE_TOP + 0.012 + (potStack + k) * 0.024, POKER_POT_Z),
            k * 0.07,
            0.55,
          );
        }
      }
    });
    this.lastSeatBets = hand.players.map((p) => p.bet);
    // Phase 37 : état des bots assis (couché, à son tour, pousse ses jetons, gagnant).
    for (const bot of this.pokerBots) {
      const p = hand.players[bot.seat];
      if (!p) continue;
      if (p.bet > bot.lastBet && !complete) bot.gesture = 0.7;
      bot.lastBet = p.bet;
      bot.folded = p.folded;
      bot.out = p.out;
      bot.turn = hand.phase === 'betting' && hand.toAct === p.index;
      bot.winner = complete && (hand.outcome?.winnings[p.index] ?? 0) > 0;
    }
    for (const p of hand.players) {
      if (p.bet <= 0) continue;
      const pos = POKER_SEAT_POS[p.index] ?? POKER_SEAT_POS[0]!;
      // Au siège du joueur, les jetons se posent à droite des cartes pour ne rien masquer.
      const spot = p.index === 0 ? { x: 0.46, z: 0.56 } : { x: pos.x * 0.55, z: pos.z * 0.55 };
      const stack = Math.min(4, Math.max(1, Math.round(p.bet / 40)));
      const m = this.chipMat(chipColorFor(Math.max(20, p.bet)));
      for (let k = 0; k < stack; k++) {
        const chip = new THREE.Mesh(this.chipGeo, m);
        chip.position.set(spot.x, TABLE_TOP + 0.014 + k * 0.026, spot.z);
        this.activeGroup.add(chip);
        this.chips.push(chip);
      }
    }
    // Phase 36 : fin de main, le croupier ramasse le pot et le pousse vers le gagnant.
    if (complete && !this.lastPokerComplete && hand.outcome) {
      this.pushT = Math.max(this.pushT, 1.0);
      const entries = Object.entries(hand.outcome.winnings).filter(([, amount]) => amount > 0);
      entries.forEach(([idx], w) => {
        const winner = hand.players[Number(idx)];
        const seat = POKER_SEAT_POS[winner ? winner.index : 0] ?? POKER_SEAT_POS[0]!;
        const dest = winner && winner.index === 0 ? { x: 0.46, z: 0.56 } : { x: seat.x * 0.72, z: seat.z * 0.72 };
        const stack = Math.min(8, potStack);
        for (let k = 0; k < stack; k++) {
          this.spawnFlyingChip(
            chipColorFor(Math.max(20, pot)),
            new THREE.Vector3(0.05, TABLE_TOP + 0.02 + k * 0.024, POKER_POT_Z),
            new THREE.Vector3(dest.x + (k % 2) * 0.045, TABLE_TOP + 0.02 + (k % 3) * 0.026, dest.z),
            w * 0.18 + k * 0.055,
            0.62,
          );
        }
      });
    }
    this.lastPokerComplete = complete;
  }

  /** Crée un jeton animé qui vole d'un point à un autre (mise vers le pot, pot vers le gagnant). */
  private spawnFlyingChip(color: number, from: THREE.Vector3, to: THREE.Vector3, delay: number, duration: number): void {
    if (!this.activeGroup) return;
    const mesh = new THREE.Mesh(this.chipGeo, this.chipMat(color));
    mesh.position.copy(from);
    mesh.castShadow = false;
    this.activeGroup.add(mesh);
    this.flying.push({
      mesh,
      from: from.clone(),
      to: to.clone(),
      t: 0,
      delay,
      duration: Math.max(0.2, duration),
      lift: 0.16 + Math.max(0, delay) * 0.1,
    });
  }

  private reconcileCards(desired: Map<string, { card: Card; hidden: boolean; x: number; z: number }>): void {
    if (!this.activeGroup) return;
    const seen = new Set<string>();
    let newIndex = 0;
    let revealIndex = 0;
    for (const [key, want] of desired) {
      seen.add(key);
      const existing = this.cardByKey.get(key);
      if (existing) {
        // Une clé déjà présente doit refléter la carte demandée : sans cette mise à jour,
        // une carte visible restait figée sur la main précédente.
        const cardChanged = existing.card.rank !== want.card.rank || existing.card.suit !== want.card.suit;
        if (cardChanged) {
          existing.card = want.card;
          existing.front = this.frontMat(want.card);
        }
        if (existing.hidden && !want.hidden) {
          // Retournement carte par carte (effet lisible à l'abattage).
          existing.hidden = false;
          existing.phase = 'waitflip';
          existing.delay = 0.08 + revealIndex * 0.16;
          revealIndex += 1;
          existing.t = 0;
          existing.flipped = false;
          existing.mesh.material = existing.back;
        } else if (!existing.hidden && want.hidden) {
          // Carte masquée à nouveau (nouvelle donne avec la même clé) : dos visible.
          existing.hidden = true;
          existing.mesh.material = existing.back;
          existing.mesh.rotation.x = Math.PI / 2;
          existing.phase = 'idle';
          existing.t = 0;
          existing.flipped = false;
        } else if (!want.hidden && cardChanged) {
          // Carte visible remplacée par une autre : texture et face mises à jour immédiatement.
          existing.mesh.material = existing.front;
          existing.mesh.rotation.x = -Math.PI / 2;
          existing.phase = 'idle';
          existing.t = 0;
          existing.flipped = true;
        } else if (want.hidden) {
          existing.mesh.material = existing.back;
        }
        existing.x = want.x;
        existing.z = want.z;
        existing.to.set(want.x, existing.to.y, want.z);
        if (existing.phase === 'idle') {
          existing.mesh.position.copy(existing.to);
          existing.mesh.scale.setScalar(1);
          existing.mesh.rotation.x = existing.hidden ? Math.PI / 2 : -Math.PI / 2;
        }
        continue;
      }
      const front = this.frontMat(want.card);
      const mesh = new THREE.Mesh(this.cardGeo, want.hidden ? this.backMat : front);
      mesh.renderOrder = 3;
      const from = this.shoePos.clone();
      from.x += newIndex * 0.012;
      const to = new THREE.Vector3(want.x, TABLE_TOP + 0.012 + newIndex * 0.0015, want.z);
      mesh.position.copy(from);
      mesh.rotation.x = Math.PI / 2;
      mesh.scale.setScalar(0.75);
      this.activeGroup.add(mesh);
      const slot: CardSlot = {
        mesh,
        front,
        back: this.backMat,
        card: want.card,
        hidden: want.hidden,
        x: want.x,
        z: want.z,
        phase: 'wait',
        t: 0,
        delay: newIndex * 0.13,
        from,
        to,
        flipped: false,
      };
      this.cards.push(slot);
      this.cardByKey.set(key, slot);
      newIndex += 1;
    }
    if (newIndex > 0) this.dealT = Math.max(this.dealT, 0.58);
    // Retire les cartes qui ne sont plus dans la main (nouvelle donne, split…).
    for (let i = this.cards.length - 1; i >= 0; i--) {
      const slot = this.cards[i] as CardSlot;
      const key = [...this.cardByKey.entries()].find(([, s]) => s === slot)?.[0];
      if (key && !seen.has(key)) {
        this.activeGroup.remove(slot.mesh);
        this.cardByKey.delete(key);
        this.cards.splice(i, 1);
      }
    }
  }

  /** Place les jetons 3D des mises de roulette sur le tapis. */
  syncRouletteChips(bets: readonly RouletteBet[]): void {
    if (!this.activeGroup || this.activeKind !== 'roulette') return;
    this.clearChips();
    for (const bet of bets) {
      const pos = rouletteChipPosition(bet);
      const stacks = 1 + Math.min(5, Math.floor(Math.max(0, bet.amount - 1) / 25));
      const color = chipColorFor(bet.amount);
      const mat = this.chipMat(color);
      for (let k = 0; k < stacks; k++) {
        const chip = new THREE.Mesh(this.chipGeo, mat);
        chip.position.set(pos.x, 0.9 + 0.012 + k * 0.026, pos.z);
        chip.castShadow = false;
        this.activeGroup.add(chip);
        this.chips.push(chip);
      }
    }
  }

  /** Place les jetons 3D des mises posées sur le tapis (blackjack, baccara, craps). */
  syncBetChips(kind: 'blackjack' | 'baccarat' | 'craps', spots: readonly { amount: number; x: number; z: number }[]): void {
    if (!this.activeGroup || this.activeKind !== kind) return;
    this.clearChips();
    const top = kind === 'craps' ? CRAPS_FELT : TABLE_TOP;
    for (const spot of spots) {
      if (spot.amount <= 0) continue;
      const stacks = 1 + Math.min(5, Math.floor((spot.amount - 1) / 25));
      const mat = this.chipMat(chipColorFor(spot.amount));
      for (let k = 0; k < stacks; k++) {
        const chip = new THREE.Mesh(this.chipGeo, mat);
        chip.position.set(spot.x, top + 0.012 + k * 0.026, spot.z);
        chip.castShadow = false;
        this.activeGroup.add(chip);
        this.chips.push(chip);
      }
    }
  }

  clearRouletteChips(): void {
    this.clearChips();
  }

  /** Animation par image (appelée par la boucle du jeu). */
  update(dt: number): void {
    // ----- Cartes
    for (const slot of this.cards) {
      if (slot.phase === 'wait') {
        slot.delay -= dt;
        if (slot.delay <= 0) {
          slot.phase = 'fly';
          slot.t = 0;
        }
        continue;
      }
      if (slot.phase === 'waitflip') {
        slot.delay -= dt;
        if (slot.delay <= 0) {
          slot.phase = 'flip';
          slot.t = 0;
        }
        continue;
      }
      if (slot.phase === 'fly') {
        slot.t += dt / 0.34;
        const k = Math.min(1, slot.t);
        const e = easeOutCubic(k);
        slot.mesh.position.lerpVectors(slot.from, slot.to, e);
        slot.mesh.position.y += Math.sin(k * Math.PI) * 0.07;
        slot.mesh.scale.setScalar(0.75 + 0.25 * e);
        if (k >= 1) {
          slot.mesh.position.copy(slot.to);
          slot.mesh.scale.setScalar(1);
          if (slot.hidden) {
            slot.phase = 'idle';
            slot.mesh.rotation.x = Math.PI / 2;
          } else {
            slot.phase = 'flip';
            slot.t = 0;
          }
        }
        continue;
      }
      if (slot.phase === 'flip') {
        slot.t += dt / 0.24;
        const k = Math.min(1, slot.t);
        const e = easeInOut(k);
        slot.mesh.rotation.x = Math.PI / 2 - Math.PI * e;
        slot.mesh.position.y = slot.to.y + Math.sin(k * Math.PI) * 0.06;
        if (!slot.flipped && k >= 0.5) {
          slot.mesh.material = slot.front;
          slot.flipped = true;
        }
        if (k >= 1) {
          slot.mesh.rotation.x = -Math.PI / 2;
          slot.mesh.position.copy(slot.to);
          slot.phase = 'idle';
        }
      }
    }

    // ----- Jetons en vol (mise vers le pot, pot vers le gagnant)
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i] as FlyingChip;
      if (f.delay > 0) {
        f.delay -= dt;
        f.mesh.visible = false;
        continue;
      }
      f.mesh.visible = true;
      f.t += dt / f.duration;
      const k = Math.min(1, f.t);
      const e = easeInOut(k);
      f.mesh.position.lerpVectors(f.from, f.to, e);
      f.mesh.position.y += Math.sin(k * Math.PI) * f.lift;
      f.mesh.rotation.x = k * Math.PI * 2;
      if (k >= 1) {
        f.mesh.position.copy(f.to);
        f.mesh.rotation.x = 0;
        if (this.activeGroup) this.activeGroup.remove(f.mesh);
        this.flying.splice(i, 1);
      }
    }

    // ----- Croupier segmenté (toutes tables), bots de poker, mélange et dés de craps
    this.tableClock += dt;
    if (this.dealerRig) this.animateDealer(dt);
    if (this.pokerBots.length > 0) this.animatePokerBots(dt);
    if (this.activeKind === 'craps') {
      const c = this.craps;
      if (c && c.running) {
        c.t += dt;
        const k = Math.min(1, c.t / c.duration);
        const e = easeOutCubic(k);
        const bounce = Math.abs(Math.sin(k * Math.PI * 3)) * 0.55 * (1 - k);
        c.die1.position.lerpVectors(c.from1, c.to1, e);
        c.die1.position.y += bounce;
        c.die2.position.lerpVectors(c.from2, c.to2, e);
        c.die2.position.y += bounce * 0.85;
        const spin = 1 - e;
        c.die1.rotation.set(c.e1[0] + spin * Math.PI * 4, c.e1[1] + spin * Math.PI * 2, c.e1[2] + spin * Math.PI * 3);
        c.die2.rotation.set(c.e2[0] + spin * Math.PI * 5, c.e2[1] + spin * Math.PI * 2, c.e2[2] + spin * Math.PI * 2);
        if (k >= 1) {
          c.die1.position.copy(c.to1);
          c.die2.position.copy(c.to2);
          c.die1.rotation.set(c.e1[0], c.e1[1], c.e1[2]);
          c.die2.rotation.set(c.e2[0], c.e2[1], c.e2[2]);
          c.running = false;
          const cb = c.onDone;
          c.onDone = null;
          cb?.();
        }
      }
      return;
    }
    if (this.activeKind !== 'roulette' || !this.activeTableId) return;
    const ref = this.roulettes.find((r) => r.tableId === this.activeTableId);
    if (!ref || !ref.wheel) return;
    const R = ref.radius ?? 0.56;
    if (this.roulette && this.roulette.spinning) {
      const anim = this.roulette;
      anim.t += dt / anim.duration;
      const k = Math.min(1, anim.t);
      // Le rotor ralentit progressivement (décélération forte en fin de tour).
      const rotorEase = 1 - Math.pow(1 - k, 4);
      const rotorRot = anim.startRotor + (anim.targetRotor - anim.startRotor) * rotorEase;
      ref.rotor.rotation.y = rotorRot;
      // La case gagnante est à l'angle local fixe ; sa position monde suit le rotor.
      const pocketLocal = roulettePocketAngle(anim.resultIndex);
      const pocketWorld = pocketLocal - rotorRot;
      const pocketR = R * ROULETTE_POCKET_RATIO;
      if (k < anim.kLand) {
        // Spirale : la bille tourne en sens inverse du rotor, de plus en plus lentement,
        // et descend de la piste vers le centre de la roue.
        const u = k / anim.kLand;
        const slow = 1 - Math.pow(1 - u, 2.2);
        const angle = anim.ballStart + slow * anim.ballTurns * ROULETTE_TWO_PI;
        const radius = R * (0.98 - 0.12 * easeInOut(u));
        ref.ball.position.set(Math.cos(angle) * radius, 0.242 - 0.006 * u, Math.sin(angle) * radius);
        const rotorAtLand = anim.startRotor + (anim.targetRotor - anim.startRotor) * (1 - Math.pow(1 - anim.kLand, 4));
        anim.landOffset = wrapAngle(angle - (pocketLocal - rotorAtLand));
        anim.landRadius = radius;
      } else {
        // Chute dans la case : la bille rejoint l'angle de la case (qui ralentit encore),
        // rebondit légèrement sur les cloisons puis s'immobilise dessus.
        const s = Math.min(1, (k - anim.kLand) / (1 - anim.kLand));
        const ease = easeInOut(s);
        const angle = pocketWorld + anim.landOffset * (1 - ease);
        const radius = anim.landRadius + (pocketR - anim.landRadius) * easeOutCubic(s);
        const bounce = Math.abs(Math.sin(s * Math.PI * 2.5)) * 0.028 * (1 - s);
        const y = ROULETTE_POCKET_Y + bounce + 0.006 * (1 - ease);
        ref.ball.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        if (k >= 1) {
          const restAngle = pocketLocal - anim.targetRotor;
          ref.ball.position.set(Math.cos(restAngle) * pocketR, ROULETTE_POCKET_Y, Math.sin(restAngle) * pocketR);
          ref.rotor.rotation.y = anim.targetRotor;
          anim.spinning = false;
          const cb = anim.onDone;
          anim.onDone = null;
          cb?.();
        }
      }
      return;
    }
    // Après un tour, la bille reste posée dans sa case tant qu'on n'a pas quitté la table.
    if (this.roulette && !this.roulette.spinning) return;
    // Roulette au repos en jeu : la roue tourne doucement, la bille orbite.
    this.rouletteIdle += dt;
    ref.rotor.rotation.y -= dt * 0.35;
    const a = this.rouletteIdle * 1.3;
    ref.ball.position.set(Math.cos(a) * R * 0.9, 0.24, Math.sin(a) * R * 0.9);
  }

  /** Oublie l'état de roulette après un tour (la bille reste dans sa case jusqu'à la sortie). */
  resetRouletteSpin(): void {
    if (this.roulette) {
      this.roulette.spinning = false;
      this.roulette.onDone = null;
    }
    this.roulette = null;
    if (this.craps) {
      this.craps.running = false;
      this.craps.onDone = null;
      this.craps = null;
    }
  }

  dispose(): void {
    this.leave();
    this.cardGeo.dispose();
    this.chipGeo.dispose();
    this.backTex.dispose();
    this.backMat.dispose();
    for (const m of this.frontMats.values()) {
      m.map?.dispose();
      m.dispose();
    }
    for (const m of this.chipMats.values()) m.dispose();
    for (const m of this.diceFaces) {
      m.map?.dispose();
      m.dispose();
    }
    this.frontMats.clear();
    this.chipMats.clear();
  }
}
