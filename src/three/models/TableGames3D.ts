import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { BaccaratRoundResult } from '../../games/baccarat';
import type { BlackjackRound, Card } from '../../games/blackjack';
import type { PokerHand } from '../../games/poker';
import { ROULETTE_WHEEL_ORDER, type RouletteBet } from '../../games/roulette';
import { createCardTexture, createDiceFaceTexture, createPlayingCardTexture } from '../materials/roomTextures';
import type { RouletteSpin } from '../scenes/rooms/props';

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
const POKER_SEAT_POS: ReadonlyArray<{ x: number; z: number }> = [
  { x: 0, z: 0.86 },
  { x: -0.88, z: 0.2 },
  { x: -0.46, z: -0.78 },
  { x: 0.46, z: -0.78 },
  { x: 0.88, z: 0.2 },
];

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

/** Construit un croupier stylisé (gilet bordeaux, nœud papillon doré, bras droit mobile). */
function buildDealer(): { dealer: THREE.Group; armPivot: THREE.Group } {
  const dealer = new THREE.Group();
  const vest = new THREE.MeshStandardMaterial({ color: 0x6d1020, roughness: 0.55, metalness: 0.05 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.7, metalness: 0 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe6b98f, roughness: 0.7, metalness: 0 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x14141a, roughness: 0.6, metalness: 0.1 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd4a53a, roughness: 0.3, metalness: 0.7 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = dealer) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  add(new THREE.CylinderGeometry(0.13, 0.16, 0.78, 12), dark, 0, 0.39, 0);
  add(new THREE.CylinderGeometry(0.17, 0.21, 0.58, 14), vest, 0, 1.03, 0);
  add(new THREE.CylinderGeometry(0.08, 0.13, 0.16, 12), shirt, 0, 1.32, 0.03);
  add(new THREE.BoxGeometry(0.1, 0.05, 0.04), gold, 0, 1.33, 0.13);
  add(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 10), skin, 0, 1.44, 0);
  add(new THREE.SphereGeometry(0.145, 16, 12), skin, 0, 1.6, 0);
  add(new THREE.SphereGeometry(0.15, 14, 10), dark, 0, 1.66, -0.03);
  // Bras gauche posé sur le rail.
  const leftArm = add(new THREE.CylinderGeometry(0.05, 0.055, 0.52, 10), vest, -0.23, 1.12, 0.12);
  leftArm.rotation.x = 0.9;
  leftArm.rotation.z = -0.25;
  add(new THREE.SphereGeometry(0.055, 10, 8), skin, -0.26, 1.02, 0.36);
  // Bras droit mobile (lancer des dés, distribution, mélange).
  const armPivot = new THREE.Group();
  armPivot.position.set(0.23, 1.26, 0.02);
  dealer.add(armPivot);
  const rightArm = add(new THREE.CylinderGeometry(0.05, 0.055, 0.52, 10), vest, 0, -0.24, 0.06, armPivot);
  rightArm.rotation.x = -0.25;
  const rightHand = add(new THREE.SphereGeometry(0.06, 10, 8), skin, 0, -0.5, 0.12, armPivot);
  rightHand.name = 'dealer-hand';
  armPivot.rotation.x = -0.35;
  return { dealer, armPivot };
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
  if (CHIP_COLORS[amount] !== undefined) return CHIP_COLORS[amount] as number;
  if (amount >= 500) return 0x7a1fa2;
  if (amount >= 100) return 0x111114;
  if (amount >= 50) return 0xd4a53a;
  if (amount >= 20) return 0x0f8a3c;
  return 0xc8102e;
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
  private dealer: THREE.Group | null = null;
  private dealerArm: THREE.Group | null = null;
  private tableClock = 0;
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
    this.backTex = createCardTexture('back');
    this.backMat = new THREE.MeshBasicMaterial({ map: this.backTex, side: THREE.DoubleSide });
    this.diceFaces = [3, 4, 1, 6, 2, 5].map(
      (pips) =>
        new THREE.MeshStandardMaterial({
          map: createDiceFaceTexture(pips),
          roughness: 0.35,
          metalness: 0,
          emissive: new THREE.Color(0xfff1d6),
          emissiveIntensity: 0.08,
        }),
    );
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
  }

  /** Installe le croupier derrière la table (le craps a déjà le sien côté lanceur). */
  private setupDealer(kind: 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps'): void {
    if (!this.activeGroup || this.dealer) return;
    const { dealer, armPivot } = buildDealer();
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
    this.dealer = dealer;
    this.dealerArm = armPivot;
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
    // Le croupier arme son bras puis lance.
    if (this.dealerArm) this.dealerArm.rotation.x = -2.2;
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
    this.dealer = null;
    this.dealerArm = null;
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
  syncBlackjack(round: BlackjackRound | null): void {
    if (!this.activeGroup || this.activeKind !== 'blackjack') return;
    if (!round) {
      this.clearCards();
      return;
    }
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
    const desired = new Map<string, { card: Card; hidden: boolean; x: number; z: number }>();
    hand.community.forEach((card, i) => {
      desired.set(`c-${i}`, { card, hidden: false, x: -0.62 + i * 0.31, z: 0.0 });
    });
    const reveal = new Set(hand.outcome?.reveal ?? []);
    hand.players.forEach((p, seat) => {
      const pos = POKER_SEAT_POS[seat] ?? POKER_SEAT_POS[0]!;
      p.cards.forEach((card, j) => {
        const hidden = seat !== 0 && !reveal.has(seat);
        desired.set(`h-${seat}-${j}`, { card, hidden, x: pos.x + (j === 0 ? -0.16 : 0.16), z: pos.z });
      });
    });
    this.reconcileCards(desired);
    // Jetons : pot au centre et mises devant chaque joueur.
    this.clearChips();
    const pot = hand.players.reduce((sum, p) => sum + p.totalBet, 0);
    const mat = this.chipMat(chipColorFor(Math.max(20, pot)));
    const potStack = Math.min(7, Math.max(1, Math.round(pot / 40)));
    for (let k = 0; k < potStack; k++) {
      const chip = new THREE.Mesh(this.chipGeo, mat);
      chip.position.set(0.05 + (k % 2) * 0.04, TABLE_TOP + 0.012 + k * 0.026, 0.42);
      this.activeGroup.add(chip);
      this.chips.push(chip);
    }
    // Phase 36 : les nouveaux jetons misés glissent du siège vers le pot.
    const complete = hand.phase === 'complete';
    hand.players.forEach((p) => {
      const prev = this.lastSeatBets[p.index] ?? 0;
      if (p.bet > prev && !complete) {
        const seat = POKER_SEAT_POS[p.index] ?? POKER_SEAT_POS[0]!;
        const n = Math.min(4, Math.max(1, Math.round((p.bet - prev) / 40)));
        for (let k = 0; k < n; k++) {
          this.spawnFlyingChip(
            chipColorFor(Math.max(20, p.bet)),
            new THREE.Vector3(seat.x * 0.8, TABLE_TOP + 0.03, seat.z * 0.8),
            new THREE.Vector3(0.05 + (k % 2) * 0.04, TABLE_TOP + 0.012 + (potStack + k) * 0.024, 0.42),
            k * 0.07,
            0.55,
          );
        }
      }
    });
    this.lastSeatBets = hand.players.map((p) => p.bet);
    for (const p of hand.players) {
      if (p.bet <= 0) continue;
      const pos = POKER_SEAT_POS[p.index] ?? POKER_SEAT_POS[0]!;
      const stack = Math.min(4, Math.max(1, Math.round(p.bet / 40)));
      const m = this.chipMat(chipColorFor(Math.max(20, p.bet)));
      for (let k = 0; k < stack; k++) {
        const chip = new THREE.Mesh(this.chipGeo, m);
        chip.position.set(pos.x * 0.55, TABLE_TOP + 0.014 + k * 0.026, pos.z * 0.55);
        this.activeGroup.add(chip);
        this.chips.push(chip);
      }
    }
    // Phase 36 : fin de main, le croupier ramasse le pot et le pousse vers le gagnant.
    if (complete && !this.lastPokerComplete && hand.outcome) {
      const entries = Object.entries(hand.outcome.winnings).filter(([, amount]) => amount > 0);
      entries.forEach(([idx], w) => {
        const winner = hand.players[Number(idx)];
        const seat = POKER_SEAT_POS[winner ? winner.index : 0] ?? POKER_SEAT_POS[0]!;
        const stack = Math.min(8, potStack);
        for (let k = 0; k < stack; k++) {
          this.spawnFlyingChip(
            chipColorFor(Math.max(20, pot)),
            new THREE.Vector3(0.05, TABLE_TOP + 0.02 + k * 0.024, 0.42),
            new THREE.Vector3(seat.x * 0.72 + (k % 2) * 0.045, TABLE_TOP + 0.02 + (k % 3) * 0.026, seat.z * 0.72),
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
        if (existing.hidden && !want.hidden) {
          // Retournement carte par carte (effet lisible à l'abattage).
          existing.hidden = false;
          existing.phase = 'waitflip';
          existing.delay = 0.08 + revealIndex * 0.16;
          revealIndex += 1;
          existing.t = 0;
          existing.flipped = false;
        }
        existing.x = want.x;
        existing.z = want.z;
        existing.to.set(want.x, existing.to.y, want.z);
        continue;
      }
      const front = this.frontMat(want.card);
      const mesh = new THREE.Mesh(this.cardGeo, want.hidden ? this.backMat : front);
      mesh.renderOrder = 3;
      const from = this.shoePos.clone();
      from.x += newIndex * 0.012;
      const to = new THREE.Vector3(want.x, TABLE_TOP + 0.006 + newIndex * 0.002, want.z);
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

    // ----- Croupier (toutes tables), mélange et dés de craps
    this.tableClock += dt;
    if (this.dealer && this.dealerArm) {
      this.dealer.position.y = Math.sin(this.tableClock * 2.1) * 0.012;
      if (this.shuffleT > 0) {
        // Riffle : le bras mélange au-dessus du sabot, les deux piles se croisent.
        this.shuffleT = Math.max(0, this.shuffleT - dt);
        const k = 1 - this.shuffleT / 1.15;
        const riffle = Math.sin(k * Math.PI * 8);
        this.dealerArm.rotation.x = -0.9 + Math.sin(k * Math.PI * 4) * 0.35;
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
        // Geste de lancer des dés.
        const c = this.craps;
        const k = Math.min(1, c.t / c.duration);
        if (k < 0.28) this.dealerArm.rotation.x = -2.2 + (k / 0.28) * 3.1;
        else this.dealerArm.rotation.x = 0.9 - Math.min(1, (k - 0.28) / 0.4) * 1.25;
      } else {
        // Bras au repos, léger balancement ; petite distribution quand des cartes arrivent.
        const dealing = this.cards.some((c) => c.phase === 'fly' || c.phase === 'wait' || c.phase === 'waitflip' || c.phase === 'flip');
        const base = dealing ? 0.25 + Math.sin(this.tableClock * 7) * 0.18 : -0.35 + Math.sin(this.tableClock * 1.4) * 0.05;
        this.dealerArm.rotation.x = base;
      }
    }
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
