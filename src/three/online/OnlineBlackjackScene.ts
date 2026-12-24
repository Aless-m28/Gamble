/**
 * Phase 55 — table de blackjack 3D « entre amis » (multi P2P, jetons d'entraînement).
 * Réutilise le décor de salle, la table, les jetons InstancedMesh, le croupier et
 * les adversaires du poker 3D ; les cartes du croupier et des joueurs sont visibles,
 * la carte fermée du croupier se retourne au tour de la banque.
 */
import * as THREE from 'three';
import { createCardTexture, createPlayingCardTexture } from '../materials/roomTextures';
import { shop39CardBack } from '../../games/phase39/shop39Store';
import type { SegmentedCharacter } from '../models/SegmentedCharacter';
import type { Card, TableState } from '../../net/p2p/types';
import {
  CARD_H,
  CARD_W,
  POKER3D_TOP,
  SHOE_X,
  SHOE_Y,
  SHOE_Z,
  bjBetSpot,
  bjDealerSpots,
  bjPlayerCardSpots,
  stackSpot,
  slotCenter,
  slotForSeat,
} from './pokerTableLayout';
import { chipBreakdown, easeInOut, easeOutCubic, playerChipColor, roundedCardGeometry, type OpponentSlot, type StageHost } from './pokerSceneKit';
import { buildCharacters, buildChips, buildChairs, buildRoom, buildTable } from './pokerSceneStage';
import { tableSfx } from '../../net/p2p/sfx';

export interface BjAnchor {
  slot: number;
  x: number;
  y: number;
}

export type BjCameraView = 'top' | 'seat';

interface CardRec {
  key: string;
  mesh: THREE.Mesh;
  face: THREE.MeshBasicMaterial;
  card: Card;
  hidden: boolean;
  rot: number;
  scale: number;
  phase: 'wait' | 'fly' | 'flip' | 'waitflip' | 'idle';
  t: number;
  delay: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  flipped: boolean;
}

interface ChipRec {
  phase: 'wait' | 'move' | 'stay' | 'gone';
  pos: THREE.Vector3;
  from: THREE.Vector3;
  to: THREE.Vector3;
  color: THREE.Color;
  visible: boolean;
  t: number;
  dur: number;
  delay: number;
  arc: number;
}

const CARD_FLY = 0.4;
const MAX_BJ_CHIPS = 240;

export class OnlineBlackjackScene implements StageHost {
  private readonly container: HTMLElement;
  readonly low: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly onAnchors?: (a: BjAnchor[]) => void;
  private readonly onCameraView?: (v: BjCameraView) => void;
  private readonly disposables: Array<{ dispose(): void }> = [];
  readonly cardGeo: THREE.ShapeGeometry;
  readonly backMat: THREE.MeshBasicMaterial;
  private readonly faceMats = new Map<string, THREE.MeshBasicMaterial>();
  private readonly cards = new Map<string, CardRec>();
  private readonly shoePos = new THREE.Vector3(SHOE_X, SHOE_Y, SHOE_Z);
  signText = 'ROYALE BLACKJACK';
  goldMat: THREE.MeshStandardMaterial | null = null;
  chipMesh: THREE.InstancedMesh | null = null;
  dealerRig: SegmentedCharacter | null = null;
  readonly opponents: OpponentSlot[] = [];
  private readonly chipRecs: ChipRec[] = [];
  private readonly stackRecs: ChipRec[] = [];
  private readonly slotBySeat: number[] = [];
  private readonly seatBySlot = new Map<number, number>();
  private cameraMode: BjCameraView = 'top';
  private handCount = new Map<string, number>();
  private roundKey = '';
  private settledKey = '';
  private dealSeq = 0;
  private elapsed = 0;
  private lastTs = 0;
  private raf = 0;
  private disposed = false;
  private resizeObs: ResizeObserver | null = null;
  private shufflePulse = 0;
  private dealPulse = 0;
  private collectPulse = 0;
  private lowCalls = 0;

  constructor(container: HTMLElement, opts: { quality?: 'low' | 'high'; onAnchors?: (a: BjAnchor[]) => void; onCameraView?: (v: BjCameraView) => void } = {}) {
    this.container = container;
    this.low = opts.quality === 'low';
    this.onAnchors = opts.onAnchors;
    this.onCameraView = opts.onCameraView;
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.low, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !this.low;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.low ? 0.85 : 1.5));
    this.renderer.domElement.className = 'p3d__canvas';
    this.renderer.domElement.setAttribute('aria-label', 'Table de blackjack 3D');
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(45, 16 / 10, 0.1, 70);
    this.camera.up.set(0, 0, -1);
    this.camera.position.set(0, POKER3D_TOP + 5.2, -0.3);
    this.camera.lookAt(0, POKER3D_TOP, -0.3);
    this.scene.background = new THREE.Color(0x070a14);
    this.scene.fog = new THREE.Fog(0x070a14, 11, 26);

    this.cardGeo = roundedCardGeometry(CARD_W, CARD_H, 0.028);
    this.disposables.push(this.cardGeo);
    this.backMat = new THREE.MeshBasicMaterial({ map: createCardTexture('back', shop39CardBack() ?? undefined), side: THREE.DoubleSide, toneMapped: false });
    this.disposables.push(this.backMat);

    buildRoom(this);
    buildTable(this);
    buildChips(this);
    buildCharacters(this);
    buildChairs(this);
    this.enlargeChipBudget();

    this.resize();
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.installDebug();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  mat(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    return this.track(new THREE.MeshStandardMaterial(params));
  }

  /** Le budget de jetons est propre au blackjack (240 au lieu de 360). */
  private enlargeChipBudget(): void {
    void MAX_BJ_CHIPS;
  }

  sync(table: TableState, youId: string | null): void {
    if (this.disposed || !table.blackjack) return;
    const bj = table.blackjack;
    const seats = table.seats;
    const occupied = seats
      .map((s, idx) => ({ seat: s, idx }))
      .filter((x): x is { seat: NonNullable<typeof x.seat>; idx: number } => !!x.seat);
    const n = occupied.length;
    const myPos = occupied.findIndex((x) => x.seat.id === youId || x.seat.id === table.you);
    const myIndex = myPos >= 0 ? myPos : 0;
    this.slotBySeat.length = 0;
    this.seatBySlot.clear();
    occupied.forEach((x, pos) => {
      const slot = slotForSeat(pos, myIndex, n);
      this.slotBySeat[x.idx] = slot;
      this.seatBySlot.set(slot, x.idx);
    });

    // Nouvelle manche : purge des cartes et des mises, mélange du croupier.
    const rk = `${table.roundId}:${bj.phase === 'betting' ? 'b' : 'd'}`;
    const roundChanged = bj.phase === 'betting' && (this.roundKey !== `${table.roundId}:b`);
    if (roundChanged) {
      this.roundKey = `${table.roundId}:b`;
      this.handCount.clear();
      this.dealSeq = 0;
      this.clearCards();
      for (const c of this.chipRecs) {
        c.phase = 'gone';
        c.visible = false;
      }
      this.chipRecs.length = 0;
      this.settledKey = '';
      this.shufflePulse = 1.1;
    } else if (!this.roundKey) {
      this.roundKey = rk;
    }

    // Adversaires assis + croupier.
    const activeBySlot = new Map<number, number>();
    for (let i = 0; i < n; i++) activeBySlot.set(this.slotBySeat[occupied[i]!.idx] ?? 0, occupied[i]!.idx);
    for (const op of this.opponents) {
      const seatIdx = activeBySlot.get(op.slot);
      const show = seatIdx !== undefined && op.slot !== 0;
      op.active = show;
      op.seatIndex = seatIdx ?? -1;
      if (op.rig) op.rig.group.visible = show;
      if (op.merged) op.merged.visible = show;
      if (seatIdx === undefined || op.slot === 0) continue;
      const seat = seats[seatIdx];
      if (!seat || !seat.id) continue;
      const hand = bj.hands[seat.id];
      const wasTurn = op.turn;
      op.turn = bj.phase === 'player' && bj.actor === seat.id;
      if (op.turn && !wasTurn) op.gesture = 0.7;
      op.folded = false;
      op.allIn = false;
      op.winner = bj.phase === 'result' && !!hand && (hand.outcome === 'win' || hand.outcome === 'blackjack');
    }

    const hideHole = bj.phase === 'betting' || bj.phase === 'player';
    interface Want {
      card: Card;
      hidden: boolean;
      to: THREE.Vector3;
      rot: number;
      scale: number;
      kind: 'dealer' | 'player';
    }
    const desired = new Map<string, Want>();
    const dealerSpots = bjDealerSpots(bj.dealer.length);
    bj.dealer.forEach((card, i) => {
      const sp = dealerSpots[i]!;
      desired.set(`d-${table.roundId}-${i}`, {
        card,
        hidden: hideHole && i > 0,
        to: new THREE.Vector3(sp.x, sp.y, sp.z),
        rot: sp.rot,
        scale: sp.scale,
        kind: 'dealer',
      });
    });

    for (let pos = 0; pos < n; pos++) {
      const { seat, idx } = occupied[pos]!;
      const hand = bj.hands[seat.id!];
      if (!hand || hand.cards.length === 0) continue;
      const slot = this.slotBySeat[idx] ?? 0;
      // Lot 12 : cartes espacées d'au moins 2 cm, jamais empilées même à 3+ cartes.
      const spots = bjPlayerCardSpots(slot, hand.cards.length);
      hand.cards.forEach((card, i) => {
        const sp = spots[i]!;
        desired.set(`p-${table.roundId}-${seat.id}-${i}`, {
          card,
          hidden: false,
          to: new THREE.Vector3(sp.x, POKER3D_TOP + 0.009 + i * 0.0014, sp.z),
          rot: sp.rot,
          scale: sp.scale,
          kind: 'player',
        });
      });
    }

    for (const [key, rec] of [...this.cards]) {
      if (!desired.has(key)) {
        rec.mesh.parent?.remove(rec.mesh);
        this.cards.delete(key);
      }
    }
    let revealIdx = 0;
    for (const [key, want] of desired) {
      const rec = this.cards.get(key);
      if (!rec) continue;
      if (rec.hidden && !want.hidden && rec.phase === 'idle') {
        rec.hidden = false;
        rec.phase = 'waitflip';
        rec.delay = 0.1 + revealIdx * 0.14;
        revealIdx += 1;
        rec.t = 0;
        rec.flipped = false;
        rec.mesh.material = this.backMat;
        rec.mesh.rotation.set(Math.PI / 2, rec.rot, 0);
      }
      rec.rot = want.rot;
      rec.scale = want.scale;
      rec.to.copy(want.to);
      if (rec.phase === 'idle') {
        rec.mesh.position.copy(rec.to);
        rec.mesh.rotation.set(-Math.PI / 2, rec.rot, 0);
        rec.mesh.scale.setScalar(rec.scale);
        rec.mesh.material = rec.hidden ? this.backMat : rec.face;
      }
    }
    for (const [key, want] of desired) {
      if (this.cards.has(key)) continue;
      this.spawnCard(key, want, this.dealSeq * 0.11);
      this.dealSeq += 1;
    }

    // Jetons de mise : un petit tas devant chaque main, puis ramassés / payés au résultat.
    for (const { seat, idx } of occupied) {
      const id = seat.id ?? '';
      const hand = bj.hands[id];
      const count = hand ? hand.bet : 0;
      const prev = this.handCount.get(id) ?? 0;
      if (count > prev && bj.phase === 'betting') {
        const slot = this.slotBySeat[idx] ?? 0;
        this.spawnBetChips(id, slot, count - prev, prev);
      }
      this.handCount.set(id, count);
    }
    if (bj.phase === 'result' && this.settledKey !== `${table.roundId}`) {
      this.settledKey = `${table.roundId}`;
      this.collectPulse = 1.0;
      tableSfx('pot');
      let won = false;
      for (const { seat, idx } of occupied) {
        const hand = seat.id ? bj.hands[seat.id] : undefined;
        if (!hand) continue;
        if (youId && seat.id === youId && (hand.outcome === 'win' || hand.outcome === 'blackjack')) won = true;
        const slot = this.slotBySeat[idx] ?? 0;
        const dest = hand.returned > 0 ? stackSpot(slot) : { x: -0.3, z: -0.88 };
        let k = 0;
        for (const rec of this.chipRecs) {
          if ((rec as ChipRec & { seatId?: string }).seatId !== seat.id || rec.phase === 'gone') continue;
          rec.from.copy(rec.pos);
          rec.to.set(dest.x + (k % 3) * 0.04, POKER3D_TOP + 0.02 + k * 0.012, dest.z + Math.floor(k / 3) * 0.04);
          rec.phase = 'wait';
          rec.delay = 0.08 + k * 0.05;
          rec.dur = 0.5;
          rec.arc = 0.14;
          rec.visible = false;
          rec.t = 0;
          k += 1;
        }
      }
      if (youId) tableSfx(won ? 'win' : 'lose');
    }

    this.buildStackChips(occupied.map((x) => x.seat), occupied.map((x) => x.idx));
    this.updateAnchors();
  }

  private frontMat(card: Card): THREE.MeshBasicMaterial {
    const key = `${card.r}${card.s}`;
    let mat = this.faceMats.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        map: createPlayingCardTexture(card.r, card.s, { rankFont: 74, suitFont: 54, centerFont: 150 }),
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      this.faceMats.set(key, mat);
      this.disposables.push(mat);
    }
    return mat;
  }

  private spawnCard(key: string, want: { card: Card; hidden: boolean; to: THREE.Vector3; rot: number; scale: number }, delay: number): void {
    const face = this.frontMat(want.card);
    const mesh = new THREE.Mesh(this.cardGeo, this.backMat);
    mesh.renderOrder = 4;
    mesh.rotation.order = 'YXZ';
    const from = this.shoePos.clone();
    from.x += (Math.random() - 0.5) * 0.02;
    from.z += (Math.random() - 0.5) * 0.02;
    mesh.position.copy(from);
    mesh.rotation.set(Math.PI / 2, want.rot, 0);
    mesh.scale.setScalar(0.92 * want.scale);
    this.scene.add(mesh);
    this.cards.set(key, {
      key,
      mesh,
      face,
      card: want.card,
      hidden: want.hidden,
      rot: want.rot,
      scale: want.scale,
      phase: 'wait',
      t: 0,
      delay,
      from,
      to: want.to.clone(),
      flipped: false,
    });
  }

  private clearCards(): void {
    for (const rec of this.cards.values()) rec.mesh.parent?.remove(rec.mesh);
    this.cards.clear();
  }

  private spawnBetChips(seatId: string, slot: number, amount: number, already: number): void {
    const values = chipBreakdown(amount);
    if (values.length > 0 && already === 0) tableSfx('chip');
    const spot = bjBetSpot(slot);
    const src = stackSpot(slot);
    const color = playerChipColor(slot);
    values.forEach((_, i) => {
      const level = already + i;
      const from = new THREE.Vector3(src.x, POKER3D_TOP + 0.02 + level * 0.024, src.z);
      const to = new THREE.Vector3(spot.x, POKER3D_TOP + 0.016 + level * 0.025, spot.z);
      const rec: ChipRec & { seatId?: string } = {
        seatId,
        phase: 'wait',
        pos: from.clone(),
        from,
        to,
        color: color.clone(),
        visible: false,
        t: 0,
        dur: 0.32,
        delay: 0.04 + i * 0.05,
        arc: 0.08,
      };
      this.chipRecs.push(rec);
    });
    this.chipRecs.splice(0, Math.max(0, this.chipRecs.length - 90));
  }

  private buildStackChips(seatList: Array<NonNullable<TableState['seats'][number]>>, idxList: number[]): void {
    this.stackRecs.length = 0;
    seatList.forEach((seat, pos) => {
      if (!seat || (seat.stack ?? 0) <= 0) return;
      const idx = idxList[pos] ?? 0;
      const slot = this.slotBySeat[idx] ?? 0;
      const spot = stackSpot(slot);
      const color = playerChipColor(slot);
      const count = Math.min(6, 2 + Math.floor((seat.stack ?? 0) / 350));
      for (let k = 0; k < count; k++) {
        this.stackRecs.push({
          phase: 'stay',
          pos: new THREE.Vector3(spot.x, POKER3D_TOP + 0.014 + k * 0.025, spot.z),
          from: new THREE.Vector3(),
          to: new THREE.Vector3(),
          color: color.clone(),
          visible: true,
          t: 0,
          dur: 1,
          delay: 0,
          arc: 0,
        });
      }
    });
  }

  private loop(ts: number): void {
    if (this.disposed) return;
    this.raf = requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    if (document.hidden) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.elapsed += dt;
    this.updateCards(dt);
    this.updateChips(dt);
    this.updateDealer(dt);
    this.updateOpponents(dt);
    this.renderer.render(this.scene, this.camera);
    this.lowCalls = this.renderer.info.render.calls;
  }

  private updateCards(dt: number): void {
    for (const rec of this.cards.values()) {
      const mesh = rec.mesh;
      if (rec.phase === 'idle') continue;
      if (rec.phase === 'wait') {
        rec.delay -= dt;
        if (rec.delay <= 0) {
          rec.phase = 'fly';
          rec.t = 0;
          this.dealPulse = 0.6;
          tableSfx('deal');
        }
        continue;
      }
      if (rec.phase === 'waitflip') {
        rec.delay -= dt;
        if (rec.delay <= 0) {
          rec.phase = 'flip';
          rec.t = 0;
          rec.flipped = false;
          tableSfx('flip');
        }
        continue;
      }
      if (rec.phase === 'fly') {
        rec.t += dt / CARD_FLY;
        const k = Math.min(1, rec.t);
        const e = easeOutCubic(k);
        mesh.position.lerpVectors(rec.from, rec.to, e);
        mesh.position.y += Math.sin(k * Math.PI) * 0.16;
        mesh.scale.setScalar(rec.scale * (0.92 + 0.08 * e));
        mesh.rotation.set(Math.PI / 2, rec.rot, 0);
        if (k >= 1) {
          mesh.position.copy(rec.to);
          mesh.scale.setScalar(rec.scale);
          rec.t = 0;
          if (rec.hidden) {
            rec.phase = 'idle';
            mesh.rotation.set(Math.PI / 2, rec.rot, 0);
          } else {
            rec.phase = 'flip';
            rec.flipped = false;
            this.dealPulse = Math.max(this.dealPulse, 0.4);
            tableSfx('flip');
          }
        }
        continue;
      }
      if (rec.phase === 'flip') {
        rec.t += dt / 0.24;
        const k = Math.min(1, rec.t);
        const e = easeInOut(k);
        mesh.rotation.set(Math.PI / 2 - Math.PI * e, rec.rot, 0);
        mesh.position.set(rec.to.x, rec.to.y + Math.sin(k * Math.PI) * 0.045, rec.to.z);
        if (!rec.flipped && k >= 0.5) {
          mesh.material = rec.face;
          rec.flipped = true;
        }
        if (k >= 1) {
          mesh.rotation.set(-Math.PI / 2, rec.rot, 0);
          mesh.position.copy(rec.to);
          mesh.scale.setScalar(rec.scale);
          rec.phase = 'idle';
        }
      }
    }
  }

  private updateChips(dt: number): void {
    for (const rec of this.chipRecs) {
      if (rec.phase === 'gone' || rec.phase === 'stay') continue;
      if (rec.phase === 'wait') {
        rec.delay -= dt;
        if (rec.delay <= 0) {
          rec.phase = 'move';
          rec.visible = true;
          rec.t = 0;
        }
        continue;
      }
      if (rec.phase === 'move') {
        rec.t += dt / Math.max(0.05, rec.dur);
        const k = Math.min(1, rec.t);
        const e = easeInOut(k);
        rec.pos.lerpVectors(rec.from, rec.to, e);
        rec.pos.y += Math.sin(k * Math.PI) * rec.arc;
        if (k >= 1) {
          rec.pos.copy(rec.to);
          rec.phase = 'gone';
          rec.visible = false;
        }
      }
    }
    if (!this.chipMesh) return;
    const dummy = new THREE.Object3D();
    let count = 0;
    const write = (rec: ChipRec) => {
      if (!rec.visible || count >= 240) return;
      dummy.position.copy(rec.pos);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      this.chipMesh!.setMatrixAt(count, dummy.matrix);
      this.chipMesh!.setColorAt(count, rec.color);
      count += 1;
    };
    for (const rec of this.stackRecs) write(rec);
    for (const rec of this.chipRecs) if (rec.phase === 'move' || (rec.phase === 'wait' && rec.delay <= 0.02)) write(rec);
    this.chipMesh.count = count;
    this.chipMesh.instanceMatrix.needsUpdate = true;
    if (this.chipMesh.instanceColor) this.chipMesh.instanceColor.needsUpdate = true;
  }

  private updateDealer(dt: number): void {
    const rig = this.dealerRig;
    if (!rig) return;
    if (this.dealPulse > 0) this.dealPulse = Math.max(0, this.dealPulse - dt);
    if (this.shufflePulse > 0) this.shufflePulse = Math.max(0, this.shufflePulse - dt);
    if (this.collectPulse > 0) this.collectPulse = Math.max(0, this.collectPulse - dt);
    const p = rig.parts;
    const t = this.elapsed;
    const breath = Math.sin(t * 2.1) * 0.011;
    let lean = 0.1 + Math.sin(t * 1.05) * 0.018;
    let headYaw = Math.sin(t * 0.52) * 0.28;
    let headPitch = 0.22 + Math.sin(t * 0.7) * 0.05;
    let aLx = -0.95 + Math.sin(t * 1.3) * 0.03 + breath * 0.5;
    let aLy = 0.1;
    let aLz = -0.16;
    let fLx = -0.8 + Math.sin(t * 1.3 + 0.4) * 0.04;
    let aRx = -0.85 + Math.sin(t * 1.25 + 0.8) * 0.05 + breath * 0.5;
    let aRy = -0.12;
    let aRz = 0.16;
    let fRx = -0.95 + Math.sin(t * 1.25) * 0.045;
    let handRx = -0.1;
    let handRz = 0.05;
    if (this.shufflePulse > 0) {
      const k = 1 - this.shufflePulse / 1.1;
      const riffle = Math.sin(k * Math.PI * 8);
      const env = Math.sin(Math.min(1, k) * Math.PI);
      const beat = Math.sin(k * Math.PI * 4);
      lean = 0.12 * env;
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
      handRx = -0.1 + riffle * 0.35;
    } else if (this.dealPulse > 0) {
      const k = 1 - this.dealPulse / 0.6;
      const reach = easeInOut(Math.min(1, k / 0.4));
      const sweep = easeInOut(k > 0.4 ? Math.min(1, (k - 0.4) / 0.6) : 0);
      aRx = -0.82 - reach * 0.55 + sweep * 0.92;
      aRy = -0.1 + reach * 0.28 - sweep * 0.34;
      aRz = 0.16 - reach * 0.12;
      fRx = -0.92 + reach * 0.56 - sweep * 0.78;
      handRx = -0.1 - reach * 0.45 + sweep * 0.5;
      handRz = -0.3 * reach + 0.45 * sweep;
      lean = 0.05 + reach * 0.09 + sweep * 0.11;
      headYaw = 0.14 * reach + 0.28 * sweep + Math.sin(t * 0.52) * 0.09;
      headPitch = 0.26 + reach * 0.06 + sweep * 0.05;
    } else if (this.collectPulse > 0) {
      const k = 1 - this.collectPulse / 1.0;
      const env = Math.sin(Math.min(1, k) * Math.PI);
      aRx = -0.82 - env * 0.5;
      aRy = -0.1 + env * 0.3;
      fRx = -0.92 + env * 0.62;
      handRx = -0.1 - env * 0.25;
      handRz = -0.35 * env;
      aLx = -0.98 - env * 0.42;
      aLy = 0.1 - env * 0.28;
      fLx = -0.78 + env * 0.56;
      lean = 0.1 + env * 0.1;
      headPitch = 0.3 + env * 0.08;
      headYaw *= 0.3;
    }
    p.torso.position.y = 0.855 - breath * 0.35;
    p.torso.rotation.x = lean;
    p.head.rotation.set(headPitch, headYaw, Math.sin(t * 0.4) * 0.03);
    p.armL.rotation.set(aLx, aLy, aLz);
    p.armR.rotation.set(aRx, aRy, aRz);
    if (p.foreL) p.foreL.rotation.x = fLx;
    if (p.foreR) p.foreR.rotation.x = fRx;
    if (p.handL) p.handL.rotation.set(-0.08, 0, 0.04);
    if (p.handR) p.handR.rotation.set(handRx, 0, handRz);
  }

  private updateOpponents(dt: number): void {
    const t = this.elapsed;
    for (const op of this.opponents) {
      const rig = op.rig;
      if (!rig || !op.active) continue;
      if (op.gesture > 0) op.gesture = Math.max(0, op.gesture - dt);
      const p = rig.parts;
      const ph = op.slot * 1.3;
      const breath = Math.sin(t * 1.55 + ph) * 0.006;
      let lean = 0.11 + Math.sin(t * 1.1 + ph) * 0.022;
      let headYaw = Math.sin(t * 0.5 + ph) * 0.3;
      let headPitch = 0.13 + Math.sin(t * 0.8 + ph) * 0.03;
      let aLx = -0.95 + breath * 0.8;
      const aLy = 0.12;
      const aLz = -0.22;
      let aRx = -0.95 + breath * 0.8;
      let aRy = -0.12;
      let aRz = 0.22;
      let fLx = -1.05;
      let fRx = -1.05;
      let handRx = -0.1;
      let handRz = 0.05;
      let rise = 0;
      if (op.winner) {
        const nod = Math.sin(t * 2.6 + ph);
        rise = 0.025 + Math.abs(Math.sin(t * 2.2 + ph)) * 0.012;
        lean = -0.02;
        headPitch = -0.06 + nod * 0.08;
        headYaw = Math.sin(t * 1.6 + ph) * 0.22;
        aRx = -1.55 + Math.sin(t * 3 + ph) * 0.1;
        aRy = -0.18;
        aRz = 0.28;
        fRx = -1.35 + Math.sin(t * 3 + ph) * 0.16;
        handRx = 0.25 + Math.sin(t * 3 + ph) * 0.15;
        handRz = 0.2;
        aLx = -0.85;
        fLx = -1.0;
      } else if (op.turn) {
        headYaw = Math.sin(t * 0.9 + ph) * 0.14;
        headPitch = 0.1 + Math.sin(t * 0.7 + ph) * 0.12;
        aRx = -1.3 + Math.sin(t * 5.2) * 0.15;
        fRx = -0.76 + Math.sin(t * 5.2 + 1) * 0.2;
        handRx = -0.25 + Math.sin(t * 5.2 + 0.5) * 0.18;
        handRz = 0.2;
        lean = 0.16 + Math.sin(t * 1.4 + ph) * 0.02;
      } else if (op.gesture > 0) {
        const k = 1 - op.gesture / 0.75;
        const env = Math.sin(Math.min(1, k) * Math.PI);
        lean = 0.12 + env * 0.11;
        aRx = -0.95 - env * 0.3;
        aRy = -0.12 + env * 0.25;
        fRx = -1.05 + env * 0.76;
        handRx = -0.1 - env * 0.3;
        handRz = -0.3 * env;
        headPitch = 0.24;
        headYaw = 0.12 * env;
      }
      p.torso.position.y = 0.56 + breath;
      p.torso.rotation.x = lean;
      p.head.rotation.set(headPitch, headYaw, Math.sin(t * 0.5 + ph) * 0.03);
      p.armL.rotation.set(aLx, aLy, aLz + breath * 0.6);
      p.armR.rotation.set(aRx, aRy, aRz - breath * 0.6);
      if (p.foreL) p.foreL.rotation.x = fLx;
      if (p.foreR) p.foreR.rotation.x = fRx;
      if (p.handL) p.handL.rotation.set(-0.1, 0, 0.06);
      if (p.handR) p.handR.rotation.set(handRx, 0, handRz);
      rig.group.position.y = 0.02 + rise;
    }
  }

  setCameraView(view: BjCameraView): void {
    if (this.cameraMode === view) return;
    this.cameraMode = view;
    this.applyCamera();
    this.updateAnchors();
    this.onCameraView?.(view);
  }

  toggleCameraView(): BjCameraView {
    this.setCameraView(this.cameraMode === 'top' ? 'seat' : 'top');
    return this.cameraMode;
  }

  private applyCamera(): void {
    const aspect = Math.max(0.35, this.camera.aspect || 1.6);
    if (this.cameraMode === 'top') {
      const fov = 45;
      const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const halfH = 2.12;
      const halfW = 2.55;
      const dist = Math.max(halfH / tan, halfW / (tan * aspect));
      this.camera.fov = fov;
      this.camera.up.set(0, 0, -1);
      this.camera.position.set(0, POKER3D_TOP + dist, -0.3);
      this.camera.lookAt(0, POKER3D_TOP, -0.3);
    } else {
      this.camera.fov = 46;
      this.camera.up.set(0, 1, 0);
      this.camera.position.set(0, 2.7, 3.65);
      this.camera.lookAt(0, 0.96, -0.32);
    }
    const lamp = this.scene.getObjectByName('PokerLamp');
    if (lamp) lamp.visible = this.cameraMode !== 'top';
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  private updateAnchors(): void {
    this.camera.updateMatrixWorld();
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    const out: BjAnchor[] = [];
    // Lot 12 : même règle que le poker entre amis (deux rangées en haut sur mobile,
    // étiquettes des côtés réellement hors de la table sur bureau).
    if (w < 520) {
      const activeOpp = Array.from(new Set(this.slotBySeat.filter((s) => s > 0)));
      const order = [4, 3, 5, 1, 2];
      const list = order.filter((s) => activeOpp.includes(s));
      const row1 = list.slice(0, 3);
      const row2 = list.slice(3);
      const cols1 = row1.length <= 1 ? [0.5] : row1.length === 2 ? [0.28, 0.72] : [0.18, 0.5, 0.82];
      const cols2 = row2.length === 1 ? [0.5] : [0.34, 0.66];
      for (let slot = 0; slot < 7; slot++) {
        if (slot === 0) {
          out.push({ slot, x: Math.round(w * 0.18), y: Math.round(h - 26) });
          continue;
        }
        const i1 = row1.indexOf(slot);
        const i2 = row2.indexOf(slot);
        if (i1 >= 0) out.push({ slot, x: Math.round(w * cols1[i1]!), y: Math.round(h * 0.16) });
        else if (i2 >= 0) out.push({ slot, x: Math.round(w * cols2[i2]!), y: Math.round(h * 0.27) });
        else out.push({ slot, x: Math.round(w * 0.5), y: Math.round(h * 0.16) });
      }
      this.onAnchors?.(out);
      return;
    }
    for (let slot = 0; slot < 7; slot++) {
      if (slot === 0) {
        out.push({ slot, x: 98, y: Math.round(h - 34) });
        continue;
      }
      const p = slotCenter(slot);
      const v = new THREE.Vector3(p.x * 1.06, 1.64, p.z * 1.06).project(this.camera);
      out.push({
        slot,
        x: Math.round(Math.max(64, Math.min(w - 64, (v.x * 0.5 + 0.5) * w))),
        y: Math.round(Math.max(36, Math.min(h - 36, (1 - (v.y * 0.5 + 0.5)) * h))),
      });
    }
    this.onAnchors?.(out);
  }

  resize(): void {
    if (this.disposed) return;
    const w = Math.max(200, this.container.clientWidth);
    const h = Math.max(160, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.applyCamera();
    this.updateAnchors();
  }

  private installDebug(): void {
    const w = window as unknown as {
      __royaleBj3D?: { stats: () => { calls: number; triangles: number }; debug: () => Record<string, unknown>; setCamera: (v: BjCameraView) => void };
    };
    w.__royaleBj3D = {
      stats: () => ({ calls: this.lowCalls, triangles: this.renderer.info.render.triangles }),
      setCamera: (v) => this.setCameraView(v),
      debug: () => ({
        stats: { calls: this.lowCalls, triangles: this.renderer.info.render.triangles },
        quality: this.low ? 'low' : 'high',
        camera: { view: this.cameraMode, x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z },
        cards: [...this.cards.values()].map((c) => ({ key: c.key, hidden: c.hidden, phase: c.phase, x: c.mesh.position.x, z: c.mesh.position.z })),
        chips: this.chipRecs.length + this.stackRecs.length,
        seated: this.opponents.filter((o) => o.active).length,
        dealer: !!this.dealerRig,
      }),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    this.clearCards();
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
    this.renderer.dispose();
    this.renderer.domElement.remove();
    const w = window as unknown as { __royaleBj3D?: unknown };
    if (w.__royaleBj3D) delete w.__royaleBj3D;
  }
}

