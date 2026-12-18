import * as THREE from 'three';
import type { BaccaratRoundResult } from '../../games/baccarat';
import type { BlackjackRound, Card } from '../../games/blackjack';
import { ROULETTE_WHEEL_ORDER, type RouletteBet } from '../../games/roulette';
import { createCardTexture, createPlayingCardTexture } from '../materials/roomTextures';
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
  phase: 'wait' | 'fly' | 'flip' | 'idle';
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
  onDone: (() => void) | null;
}

const TABLE_TOP = 0.925;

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

  private readonly cardGeo = new THREE.PlaneGeometry(0.13, 0.185);
  private readonly chipGeo = new THREE.CylinderGeometry(0.043, 0.043, 0.018, 16);
  private readonly backTex: THREE.CanvasTexture;
  private readonly backMat: THREE.MeshBasicMaterial;
  private readonly frontMats = new Map<string, THREE.MeshBasicMaterial>();
  private readonly chipMats = new Map<number, THREE.MeshStandardMaterial>();

  private activeTableId: string | null = null;
  private activeKind: 'roulette' | 'blackjack' | 'baccarat' | null = null;
  private activeGroup: THREE.Group | null = null;
  private hiddenStatics: THREE.Object3D[] = [];
  private cards: CardSlot[] = [];
  private cardByKey = new Map<string, CardSlot>();
  private chips: THREE.Mesh[] = [];
  private shoePos = new THREE.Vector3(0.72, TABLE_TOP + 0.06, -0.4);
  private rouletteIdle = 0;
  private roulette: RouletteAnim | null = null;
  private roulettes: RouletteRef[];
  /** Retrouve le groupe 3D d'une table (pour masquer ses cartes décoratives). */
  findTableRoot: (tableId: string) => THREE.Object3D | null = () => null;

  constructor(roulettes: RouletteRef[]) {
    this.roulettes = roulettes;
    this.group.name = 'TableGames3D';
    this.backTex = createCardTexture('back');
    this.backMat = new THREE.MeshBasicMaterial({ map: this.backTex, side: THREE.DoubleSide });
  }

  get activeTable(): string | null {
    return this.activeTableId;
  }

  get activeGame(): 'roulette' | 'blackjack' | 'baccarat' | null {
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
    }
    this.chips = [];
  }

  /** Entre en jeu à une table : prépare le groupe d'animation et masque les cartes décoratives. */
  enter(tableId: string, kind: 'roulette' | 'blackjack' | 'baccarat', x: number, z: number, rotY: number): void {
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
        if (obj.name === 'static-card' && obj.visible) {
          obj.visible = false;
          this.hiddenStatics.push(obj);
        }
      });
    }
    if (kind === 'blackjack') this.shoePos.set(0.72, TABLE_TOP + 0.07, -0.35);
    if (kind === 'baccarat') this.shoePos.set(0.9, TABLE_TOP + 0.07, -0.55);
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
    this.activeTableId = null;
    this.activeKind = null;
  }

  /** Lance la roulette : la bille tourne, ralentit et se pose dans la case du numéro sorti. */
  spinRoulette(resultNumber: number, duration: number, onDone: () => void): void {
    if (!this.activeTableId || this.activeKind !== 'roulette') return;
    const ref = this.roulettes.find((r) => r.tableId === this.activeTableId);
    if (!ref || !ref.wheel) return;
    const index = Math.max(0, ROULETTE_WHEEL_ORDER.indexOf(resultNumber));
    const step = (Math.PI * 2) / ROULETTE_WHEEL_ORDER.length;
    const alpha = -Math.PI / 2 + (index + 0.5) * step;
    const marker = Math.PI / 2;
    const startRotor = ref.rotor.rotation.y;
    const targetRotorBase = -marker - alpha;
    let delta = (targetRotorBase - startRotor) % (Math.PI * 2);
    if (delta > 0) delta -= Math.PI * 2;
    const targetRotor = startRotor + delta - 8 * Math.PI * 2;
    this.roulette = {
      ref,
      spinning: true,
      t: 0,
      duration: Math.max(0.5, duration),
      startRotor,
      targetRotor,
      resultIndex: index,
      ballStart: Math.atan2(ref.ball.position.z, ref.ball.position.x) || 0,
      onDone,
    };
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
      desired.set(`d-${i}`, { card, hidden: i === 1 && round.holeHidden, x: -0.32 + i * 0.15, z: -0.42 });
    });
    const handCount = round.hands.length;
    round.hands.forEach((hand, h) => {
      const center = (h - (handCount - 1) / 2) * 0.58;
      const len = hand.cards.length;
      const spacing = len > 3 ? 0.085 : 0.15;
      hand.cards.forEach((card, i) => {
        const x = center + (i - (len - 1) / 2) * spacing;
        desired.set(`p-${h}-${i}`, { card, hidden: false, x, z: 0.46 });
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
      desired.set(`bp-${i}`, { card, hidden: false, x: -0.45 + i * 0.16, z: 0.44 });
    });
    round.banker.forEach((card, i) => {
      desired.set(`bb-${i}`, { card, hidden: false, x: -0.45 + i * 0.16, z: -0.44 });
    });
    this.reconcileCards(desired);
  }

  private reconcileCards(desired: Map<string, { card: Card; hidden: boolean; x: number; z: number }>): void {
    if (!this.activeGroup) return;
    const seen = new Set<string>();
    let newIndex = 0;
    for (const [key, want] of desired) {
      seen.add(key);
      const existing = this.cardByKey.get(key);
      if (existing) {
        if (existing.hidden && !want.hidden) {
          existing.hidden = false;
          existing.phase = 'flip';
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
        chip.position.set(pos.x, 0.9 + 0.01 + k * 0.021, pos.z);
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

    // ----- Roulette active
    if (this.activeKind !== 'roulette' || !this.activeTableId) return;
    const ref = this.roulettes.find((r) => r.tableId === this.activeTableId);
    if (!ref || !ref.wheel) return;
    const R = ref.radius ?? 0.56;
    if (this.roulette && this.roulette.spinning) {
      const anim = this.roulette;
      anim.t += dt / anim.duration;
      const k = Math.min(1, anim.t);
      const rotorEase = easeOutCubic(k);
      ref.rotor.rotation.y = anim.startRotor + (anim.targetRotor - anim.startRotor) * rotorEase;
      const step = (Math.PI * 2) / ROULETTE_WHEEL_ORDER.length;
      const alpha = -Math.PI / 2 + (anim.resultIndex + 0.5) * step;
      const pocketAngle = -(alpha + ref.rotor.rotation.y);
      const pocketRadius = R * 0.82;
      const pocket = new THREE.Vector3(Math.cos(pocketAngle) * pocketRadius, 0.205, Math.sin(pocketAngle) * pocketRadius);
      if (k < 0.68) {
        const u = k / 0.68;
        const orbitAngle = anim.ballStart + u * Math.PI * 17;
        const orbitRadius = R * (1.02 - 0.18 * u);
        ref.ball.position.set(Math.cos(orbitAngle) * orbitRadius, 0.235, Math.sin(orbitAngle) * orbitRadius);
      } else {
        const s = (k - 0.68) / 0.32;
        ref.ball.position.lerpVectors(ref.ball.position, pocket, Math.min(1, s * 0.35 + 0.1));
        ref.ball.position.y = 0.205 + Math.abs(Math.sin(s * Math.PI * 2)) * 0.035 * (1 - s);
        if (k >= 1) {
          ref.ball.position.copy(pocket);
          ref.rotor.rotation.y = anim.targetRotor;
          anim.spinning = false;
          const cb = anim.onDone;
          anim.onDone = null;
          cb?.();
        }
      }
      return;
    }
    // Roulette au repos en jeu : la roue tourne doucement, la bille orbite.
    this.rouletteIdle += dt;
    ref.rotor.rotation.y -= dt * 0.35;
    const a = this.rouletteIdle * 1.3;
    ref.ball.position.set(Math.cos(a) * R * 0.88, 0.225, Math.sin(a) * R * 0.88);
  }

  /** Oublie l'état de roulette après un tour (la bille reste dans sa case jusqu'à la sortie). */
  resetRouletteSpin(): void {
    if (this.roulette) {
      this.roulette.spinning = false;
      this.roulette.onDone = null;
    }
    this.roulette = null;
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
    this.frontMats.clear();
    this.chipMats.clear();
  }
}
