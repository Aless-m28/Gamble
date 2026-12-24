/**
 * Lot 25 — table de roulette 3D « entre amis » (multi P2P, jetons d'entraînement).
 * Réutilise le décor de salle, le croupier et les budgets de la scène de poker 3D.
 * La roue européenne (37 cases) tourne, la bille se pose sur le numéro tiré par
 * l'hôte, et les jetons de chaque joueur sont posés sur le tapis à leur couleur.
 */
import * as THREE from 'three';
import { cappedPixelRatio } from '../../config/settings';
import { ROULETTE_WHEEL_ORDER, type RouletteBet } from '../../games/roulette';
import { createRouletteMatTexture, createRouletteWheelTexture } from '../materials/roomTextures';
import type { SegmentedCharacter } from '../models/SegmentedCharacter';
import type { TableState } from '../../net/p2p/types';
import { buildCharacters, buildRoom } from './pokerSceneStage';
import { PLAYER_CHIP_COLORS, easeInOut, easeOutCubic, type OpponentSlot, type StageHost } from './pokerSceneKit';

export interface RouletteBetLabel {
  id: string;
  name: string;
  total: number;
  color: string;
  x: number;
  y: number;
}

const TABLE_TOP = 0.92;
const TWO_PI = Math.PI * 2;
const MARKER_ANGLE = Math.PI / 2;
const POCKET_Y = 0.236;
const POCKET_RATIO = 0.78;

// Tapis : plan de 3.0 × 1.5 posé à gauche de la roue, sans chevauchement.
const MAT_W = 3.0;
const MAT_D = 1.5;
const MAT_X = -0.72;
const MAT_Z = 0.0;
const WHEEL_X = 1.52;
const WHEEL_Z = 0.0;
const WHEEL_R = 0.62;

function pocketAngle(index: number): number {
  const step = TWO_PI / ROULETTE_WHEEL_ORDER.length;
  return -Math.PI / 2 + (index + 0.5) * step;
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Position (pixels de la texture 1024×512) d'une mise sur le tapis. */
export function rouletteMatPixel(bet: Pick<RouletteBet, 'type' | 'numbers'>): { px: number; py: number } {
  const x0 = 70;
  const y0 = 70;
  const cw = 84;
  const ch = 84;
  const numPos = (n: number): { px: number; py: number } => {
    if (n === 0) return { px: x0 - 31, py: y0 + ch * 1.5 };
    const col = Math.floor((n - 1) / 3);
    const row = (n - 1) % 3;
    return { px: x0 + col * cw + cw / 2, py: y0 + row * ch + ch / 2 };
  };
  const avg = (): { px: number; py: number } => {
    let sx = 0;
    let sy = 0;
    for (const n of bet.numbers) {
      const p = numPos(n);
      sx += p.px;
      sy += p.py;
    }
    const len = Math.max(1, bet.numbers.length);
    return { px: sx / len, py: sy / len };
  };
  switch (bet.type) {
    case 'red':
    case 'black':
    case 'odd':
    case 'even':
    case 'low':
    case 'high': {
      const idx = { low: 0, high: 1, even: 2, odd: 3, red: 4, black: 5 }[bet.type];
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bw = (cw * 12) / 2;
      return { px: x0 + col * bw + bw / 2 - 2, py: y0 + 3 * ch + row * 54 + 25 };
    }
    default:
      return avg();
  }
}

/** Position monde d'une mise sur le tapis (repère de la table). */
export function rouletteMatWorld(bet: Pick<RouletteBet, 'type' | 'numbers'>, lift = 0.03): { x: number; y: number; z: number } {
  const { px, py } = rouletteMatPixel(bet);
  const u = px / 1024;
  const v = py / 512;
  return { x: MAT_X + (u - 0.5) * MAT_W, y: TABLE_TOP + lift, z: MAT_Z + (v - 0.5) * MAT_D };
}

interface SpinAnim {
  spinning: boolean;
  t: number;
  duration: number;
  startRotor: number;
  targetRotor: number;
  resultIndex: number;
  ballStart: number;
  kLand: number;
  ballTurns: number;
  landOffset: number;
  landRadius: number;
  onDone: (() => void) | null;
}

export class OnlineRouletteScene implements StageHost {
  private readonly container: HTMLElement;
  readonly low: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly onLabels?: (labels: RouletteBetLabel[]) => void;
  private readonly disposables: Array<{ dispose(): void }> = [];
  // Champs exigés par StageHost (le décor de salle et le croupier les utilisent).
  cardGeo!: THREE.ShapeGeometry;
  backMat!: THREE.MeshBasicMaterial;
  goldMat: THREE.MeshStandardMaterial | null = null;
  chipMesh: THREE.InstancedMesh | null = null;
  dealerRig: SegmentedCharacter | null = null;
  readonly opponents: OpponentSlot[] = [];
  signText = 'ROYALE ROULETTE';

  private readonly rotor = new THREE.Group();
  private readonly ball: THREE.Mesh;
  private readonly chipInst: THREE.InstancedMesh;
  private spinAnim: SpinAnim | null = null;
  private idleT = 0;
  private lastTable: TableState | null = null;
  private raf = 0;
  private lastTs = 0;
  private resizeObs: ResizeObserver | null = null;
  private disposed = false;

  constructor(container: HTMLElement, opts: { quality?: 'low' | 'high'; onLabels?: (labels: RouletteBetLabel[]) => void } = {}) {
    this.container = container;
    this.low = opts.quality === 'low';
    this.onLabels = opts.onLabels;
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.low, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(cappedPixelRatio(window.devicePixelRatio || 1, this.low, window.innerWidth, window.innerHeight));
    this.renderer.domElement.className = 'p3d__canvas';
    this.renderer.domElement.setAttribute('aria-label', 'Table de roulette 3D');
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(45, 16 / 10, 0.1, 70);
    this.camera.up.set(0, 0, -1);
    this.scene.background = new THREE.Color(0x070a14);
    this.scene.fog = new THREE.Fog(0x070a14, 12, 28);

    // Champs factices pour l'interface StageHost (aucune carte à cette table).
    this.cardGeo = new THREE.ShapeGeometry(new THREE.Shape());
    this.backMat = new THREE.MeshBasicMaterial();
    this.disposables.push(this.cardGeo, this.backMat);

    buildRoom(this);
    buildCharacters(this);
    // Vue du dessus : la suspension du plafond masquerait la roue et le tapis.
    const lamp = this.scene.getObjectByName('PokerLamp');
    if (lamp) lamp.visible = false;

    // Table de roulette : caisse en bois, tapis de mise, roue et bille.
    const wood = this.mat({ color: 0x4a2413, roughness: 0.5, metalness: 0.08 });
    const darkWood = this.mat({ color: 0x26130b, roughness: 0.62, metalness: 0.05 });
    const gold = this.goldMat ?? this.mat({ color: 0xc9a13b, roughness: 0.28, metalness: 0.88 });
    const table = new THREE.Group();
    table.name = 'RouletteTable3D';
    this.scene.add(table);
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.72, 2.5), darkWood);
    base.position.set(0, 0.36, 0);
    table.add(base);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(4.58, 0.08, 2.58), gold);
    trim.position.set(0, 0.74, 0);
    table.add(trim);
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.56, 0.1, 2.56), wood);
    top.position.set(0, 0.84, 0);
    table.add(top);
    for (const sz of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(4.66, 0.1, 0.13), this.mat({ color: 0x3d141c, roughness: 0.52 }));
      rail.position.set(0, 0.93, sz * 1.24);
      table.add(rail);
    }
    const feltTex = this.track(createRouletteMatTexture());
    const feltMat = this.track(
      new THREE.MeshPhysicalMaterial({
        map: feltTex,
        roughness: 0.88,
        metalness: 0,
        clearcoat: 0.3,
        clearcoatRoughness: 0.36,
        envMapIntensity: 0.55,
      }),
    );
    const felt = new THREE.Mesh(new THREE.PlaneGeometry(MAT_W, MAT_D), feltMat);
    felt.rotation.x = -Math.PI / 2;
    felt.position.set(MAT_X, TABLE_TOP - 0.004, MAT_Z);
    table.add(felt);

    const wheel = new THREE.Group();
    wheel.position.set(WHEEL_X, TABLE_TOP, WHEEL_Z);
    table.add(wheel);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_R * 1.08, WHEEL_R * 0.96, 0.16, 36), wood);
    basin.position.y = 0.08;
    wheel.add(basin);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R * 1.06, 0.04, 10, 40), gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.16;
    wheel.add(ring);
    const rotorTex = this.track(createRouletteWheelTexture());
    const rotorMat = this.track(new THREE.MeshStandardMaterial({ map: rotorTex, roughness: 0.4, metalness: 0.15 }));
    this.rotor.position.y = 0.171;
    wheel.add(this.rotor);
    const rotorDisc = new THREE.Mesh(new THREE.CircleGeometry(WHEEL_R * 0.95, 40), rotorMat);
    rotorDisc.rotation.x = -Math.PI / 2;
    this.rotor.add(rotorDisc);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.24, 18), gold);
    turret.position.y = 0.32;
    wheel.add(turret);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), gold);
    cap.position.y = 0.47;
    wheel.add(cap);
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 14, 10),
      this.track(new THREE.MeshBasicMaterial({ color: 0xfff6e0, toneMapped: false })),
    );
    this.ball.position.set(WHEEL_R * 0.72, 0.22, 0);
    wheel.add(this.ball);

    // Jetons des mises : un InstancedMesh, une couleur par siège.
    const chipGeo = this.track(new THREE.CylinderGeometry(0.052, 0.052, 0.024, 18));
    const chipMat = this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.18 }));
    this.chipInst = new THREE.InstancedMesh(chipGeo, chipMat, 360);
    this.chipInst.name = 'RouletteChips';
    this.chipInst.frustumCulled = false;
    this.chipInst.count = 0;
    this.chipInst.setColorAt(0, new THREE.Color(0xffffff));
    this.scene.add(this.chipInst);

    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => this.resize());
      this.resizeObs.observe(container);
    }
    this.lastTs = performance.now();
    this.raf = requestAnimationFrame((ts) => this.frame(ts));
  }

  // ---------------------------------------------------------------- StageHost
  track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  mat(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial(params);
    this.disposables.push(m);
    return m;
  }

  private resize(): void {
    const w = Math.max(120, this.container.clientWidth);
    const h = Math.max(120, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    const tan = Math.tan((45 * Math.PI) / 360);
    const dist = Math.max(1.52 / tan, 2.38 / (tan * Math.max(0.6, aspect)), 3.9);
    this.camera.position.set(0, TABLE_TOP + dist, 0.0);
    this.camera.lookAt(0, TABLE_TOP, 0.0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.emitLabels();
  }

  /** Synchronise les jetons des mises et leurs étiquettes (pseudo + total). */
  sync(table: TableState): void {
    this.lastTable = table;
    const r = table.roulette;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let count = 0;
    const labels: RouletteBetLabel[] = [];
    if (r) {
      for (const player of r.totalByPlayer) {
        const seatIndex = table.seats.findIndex((s) => s?.id === player.id);
        const slot = seatIndex >= 0 ? seatIndex : 0;
        const baseColor = PLAYER_CHIP_COLORS[slot % PLAYER_CHIP_COLORS.length] ?? 0x2457c5;
        const bets = r.bets[player.id] ?? [];
        let first = true;
        for (const bet of bets) {
          const pos = rouletteMatWorld(bet, 0.016);
          const stack = Math.min(4, Math.max(1, Math.ceil(bet.amount / 50)));
          // Léger décalage par siège pour que les mises superposées restent lisibles.
          const off = (slot - 2.5) * 0.022;
          for (let k = 0; k < stack && count < 360; k++) {
            dummy.position.set(pos.x + off, pos.y + k * 0.026, pos.z + off * 0.6);
            dummy.rotation.set(0, slot * 0.7, 0);
            dummy.updateMatrix();
            this.chipInst.setMatrixAt(count, dummy.matrix);
            color.setHex(baseColor);
            this.chipInst.setColorAt(count, color);
            count++;
          }
          if (first) {
            first = false;
            const p = new THREE.Vector3(pos.x + off, pos.y + stack * 0.026 + 0.05, pos.z);
            p.project(this.camera);
            labels.push({
              id: player.id,
              name: player.name,
              total: player.total,
              color: `#${baseColor.toString(16).padStart(6, '0')}`,
              x: (p.x * 0.5 + 0.5) * 100,
              y: (-p.y * 0.5 + 0.5) * 100,
            });
          }
        }
      }
    }
    this.chipInst.count = count;
    this.chipInst.instanceMatrix.needsUpdate = true;
    if (this.chipInst.instanceColor) this.chipInst.instanceColor.needsUpdate = true;
    this.onLabels?.(labels);
  }

  private emitLabels(): void {
    if (!this.lastTable) return;
    this.sync(this.lastTable);
  }

  /** Lance la bille vers le numéro tiré par l'hôte (durée en secondes). */
  spin(resultNumber: number, duration: number, onDone?: () => void): boolean {
    const index = ROULETTE_WHEEL_ORDER.indexOf(resultNumber);
    if (index < 0) return false;
    const startRotor = this.rotor.rotation.y;
    const base = pocketAngle(index) - MARKER_ANGLE;
    const targetRotor = base + TWO_PI * (Math.floor((startRotor - base) / TWO_PI) - 8);
    const ballStart = Math.atan2(this.ball.position.z, this.ball.position.x);
    this.spinAnim = {
      spinning: true,
      t: 0,
      duration: Math.max(1, duration),
      startRotor,
      targetRotor,
      resultIndex: index,
      ballStart,
      kLand: 0.68,
      ballTurns: 8.5,
      landOffset: 0,
      landRadius: 0,
      onDone: onDone ?? null,
    };
    return true;
  }

  private frame(ts: number): void {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    const anim = this.spinAnim;
    const R = WHEEL_R;
    if (anim && anim.spinning) {
      anim.t += dt / anim.duration;
      const k = Math.min(1, anim.t);
      const rotorEase = 1 - Math.pow(1 - k, 4);
      const rotorRot = anim.startRotor + (anim.targetRotor - anim.startRotor) * rotorEase;
      this.rotor.rotation.y = rotorRot;
      const pocketLocal = pocketAngle(anim.resultIndex);
      const pocketWorld = pocketLocal - rotorRot;
      const pocketR = R * POCKET_RATIO;
      if (k < anim.kLand) {
        const u = k / anim.kLand;
        const slow = 1 - Math.pow(1 - u, 2.2);
        const angle = anim.ballStart + slow * anim.ballTurns * TWO_PI;
        const radius = R * (0.98 - 0.12 * easeInOut(u));
        this.ball.position.set(Math.cos(angle) * radius, 0.238 - 0.006 * u, Math.sin(angle) * radius);
        const rotorAtLand = anim.startRotor + (anim.targetRotor - anim.startRotor) * (1 - Math.pow(1 - anim.kLand, 4));
        anim.landOffset = wrapAngle(angle - (pocketLocal - rotorAtLand));
        anim.landRadius = radius;
      } else {
        const s = Math.min(1, (k - anim.kLand) / (1 - anim.kLand));
        const ease = easeInOut(s);
        const angle = pocketWorld + anim.landOffset * (1 - ease);
        const radius = anim.landRadius + (pocketR - anim.landRadius) * easeOutCubic(s);
        const bounce = Math.abs(Math.sin(s * Math.PI * 2.5)) * 0.026 * (1 - s);
        const y = POCKET_Y + bounce + 0.006 * (1 - ease);
        this.ball.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        if (k >= 1) {
          const restAngle = pocketLocal - anim.targetRotor;
          this.ball.position.set(Math.cos(restAngle) * pocketR, POCKET_Y, Math.sin(restAngle) * pocketR);
          this.rotor.rotation.y = anim.targetRotor;
          anim.spinning = false;
          const cb = anim.onDone;
          anim.onDone = null;
          cb?.();
        }
      }
    } else if (!anim) {
      // Roue au repos : rotation lente du rotor et bille en orbite.
      this.idleT += dt;
      this.rotor.rotation.y -= dt * 0.3;
      const a = this.idleT * 1.15;
      this.ball.position.set(Math.cos(a) * R * 0.9, 0.238, Math.sin(a) * R * 0.9);
    }
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame((next) => this.frame(next));
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        // rien
      }
    }
    this.chipInst.dispose();
    try {
      this.renderer.dispose();
    } catch {
      // rien
    }
    if (this.renderer.domElement.parentElement === this.container) this.container.removeChild(this.renderer.domElement);
  }
}
