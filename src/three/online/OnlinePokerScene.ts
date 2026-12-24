import * as THREE from 'three';
import { createCardTexture, createPlayingCardTexture } from '../materials/roomTextures';
import { shop39CardBack } from '../../games/phase39/shop39Store';
import type { SegmentedCharacter } from '../models/SegmentedCharacter';
import type { Card, PokerState } from '../../net/p2p/types';
import {
  boardCardSpots,
  CARD_H,
  CARD_W,
  POKER3D_TOP,
  POT_X,
  POT_Z,
  SHOE_X,
  SHOE_Y,
  SHOE_Z,
  betSpot,
  onlineHoleCardSpots,
  holeSpot,
  holeCardRot,
  holeCardScale,
  pileOffset,
  slotCenter,
  slotForSeat,
  stackOffset,
  stackSpot,
} from './pokerTableLayout';
import { MAX_CHIPS, canvasTexture, chipBreakdown, easeInOut, easeOutCubic, playerChipColor, roundedCardGeometry, type OpponentSlot, type StageHost } from './pokerSceneKit';
import { tableSfx } from '../../net/p2p/sfx';
import { buildCharacters, buildChips, buildChairs, buildRoom, buildTable } from './pokerSceneStage';

export interface SeatAnchor {
  slot: number;
  /** Position horizontale du label en pourcentage de la largeur du canvas. */
  x: number;
  /** Position verticale du label en pourcentage de la hauteur du canvas. */
  y: number;
}

export type PokerCameraView = 'top' | 'seat';

export interface OnlinePokerSceneOptions {
  quality?: 'low' | 'high';
  onAnchors?: (anchors: SeatAnchor[]) => void;
  onCameraView?: (view: PokerCameraView) => void;
}

interface CardRec {
  key: string;
  mesh: THREE.Mesh;
  face: THREE.MeshBasicMaterial;
  card: Card;
  hidden: boolean;
  /** Orientation à plat (autour de l'axe vertical) : le haut de la carte pointe vers le centre. */
  rot: number;
  /** Échelle finale de la carte (1 pour le tableau et le joueur local, réduite pour les adversaires). */
  scale: number;
  phase: 'wait' | 'fly' | 'flip' | 'waitflip' | 'idle';
  t: number;
  delay: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  flipped: boolean;
}

interface ChipLeg {
  from: THREE.Vector3;
  to: THREE.Vector3;
  delay: number;
  duration: number;
  arc: number;
  hold: number;
}

interface ChipRec {
  pos: THREE.Vector3;
  color: THREE.Color;
  visible: boolean;
  phase: 'wait' | 'move' | 'hold' | 'stay';
  legs: ChipLeg[];
  legIndex: number;
  delayLeft: number;
  t: number;
  holdLeft: number;
  spin: number;
  inPot: boolean;
}

const CARD_FLY = 0.42;

export class OnlinePokerScene implements StageHost {
  private readonly container: HTMLElement;
  readonly low: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly onAnchors?: (anchors: SeatAnchor[]) => void;
  private readonly onCameraView?: (view: PokerCameraView) => void;
  /** Vue par défaut : de dessus, cadrée sur le tapis et les cartes. */
  private cameraMode: PokerCameraView = 'top';
  private readonly disposables: Array<{ dispose(): void }> = [];

  readonly cardGeo: THREE.ShapeGeometry;
  readonly backMat: THREE.MeshBasicMaterial;
  private readonly faceMats = new Map<string, THREE.MeshBasicMaterial>();
  private readonly cards = new Map<string, CardRec>();
  private readonly shoePos = new THREE.Vector3(SHOE_X, SHOE_Y, SHOE_Z);

  chipMesh!: THREE.InstancedMesh;
  private readonly chipRecs: ChipRec[] = [];
  private readonly stackRecs: ChipRec[] = [];
  private potIndex = 0;
  private paidHandNo = -1;
  private lastBetBySeat = new Map<string, number>();
  private betColumnBySlot = new Map<number, number>();

  dealerRig: SegmentedCharacter | null = null;
  readonly opponents: OpponentSlot[] = [];
  private dealerButton: THREE.Group | null = null;
  private turnRing: THREE.Mesh | null = null;
  private turnRingScale = 1;
  private readonly slotBySeatIndex: number[] = [];
  private handNo = -1;
  private lastNewCardAt = -1000;
  private dealSeq = 0;

  private dealPulse = 0;
  private shufflePulse = 0;
  private collectPulse = 0;
  private elapsed = 0;
  private lastTs = 0;
  private raf = 0;
  private disposed = false;
  private resizeObs: ResizeObserver | null = null;
  private anchors: SeatAnchor[] = [];

  constructor(container: HTMLElement, opts: OnlinePokerSceneOptions = {}) {
    this.container = container;
    this.low = opts.quality === 'low';
    this.onAnchors = opts.onAnchors;
    this.onCameraView = opts.onCameraView;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.low,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !this.low;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.low ? 0.85 : 1.5));
    this.renderer.domElement.className = 'p3d__canvas';
    this.renderer.domElement.setAttribute('aria-label', 'Table de poker 3D');
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(45, 16 / 10, 0.1, 70);
    this.camera.up.set(0, 0, -1);
    this.camera.position.set(0, POKER3D_TOP + 5.2, -0.3);
    this.camera.lookAt(0, POKER3D_TOP, -0.3);

    this.scene.background = new THREE.Color(0x070a14);
    this.scene.fog = new THREE.Fog(0x070a14, 11, 26);

    this.cardGeo = roundedCardGeometry(CARD_W, CARD_H, 0.028);
    this.disposables.push(this.cardGeo);
    this.backMat = new THREE.MeshBasicMaterial({
      map: createCardTexture('back', shop39CardBack() ?? undefined),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.disposables.push(this.backMat);

    this.buildRoom();
    this.buildTable();
    this.buildChips();
    this.buildCharacters();
    this.buildChairs();
    this.buildTableMarkers();

    this.resize();
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);

    this.installDebug();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  // ------------------------------------------------------------ CONSTRUCTION

  track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  mat(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    return this.track(new THREE.MeshStandardMaterial(params));
  }

  goldMat: THREE.MeshStandardMaterial | null = null;

  private buildRoom(): void {
    buildRoom(this);
  }
  private buildTable(): void {
    buildTable(this);
  }
  private buildChips(): void {
    buildChips(this);
  }
  private buildCharacters(): void {
    buildCharacters(this);
  }
  private buildChairs(): void {
    buildChairs(this);
  }

  /** Bouton du donneur et anneau lumineux du joueur actif, posés sur le tapis. */
  private buildTableMarkers(): void {
    const btn = new THREE.Group();
    btn.name = 'DealerButton';
    const baseMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe3bd55, metalness: 0.65, roughness: 0.32, emissive: 0x3a2a08, emissiveIntensity: 0.35 }));
    const base = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.11, 0.12, 0.026, 24)), baseMat);
    base.position.y = 0.013;
    btn.add(base);
    const labelTex = this.track(
      canvasTexture(128, 128, (ctx) => {
        ctx.clearRect(0, 0, 128, 128);
        ctx.fillStyle = '#17120a';
        ctx.font = '800 92px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('D', 64, 70);
      }),
    );
    const label = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(0.19, 0.19)),
      this.track(new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, toneMapped: false })),
    );
    label.rotation.x = -Math.PI / 2;
    label.position.y = 0.0275;
    btn.add(label);
    btn.visible = false;
    this.scene.add(btn);
    this.dealerButton = btn;

    const ringMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffd772, transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide }));
    const ring = new THREE.Mesh(this.track(new THREE.RingGeometry(0.26, 0.33, 32)), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = POKER3D_TOP + 0.006;
    ring.visible = false;
    ring.renderOrder = 2;
    this.scene.add(ring);
    this.turnRing = ring;
  }

  // ------------------------------------------------------------ API

  /** Synchronise l'affichage 3D avec l'état public reçu de l'hôte. */
  sync(poker: PokerState, youId: string | null): void {
    if (this.disposed) return;
    const now = performance.now();
    const handChanged = this.handNo !== poker.handNo;
    if (handChanged) {
      tableSfx('shuffle');
      this.handNo = poker.handNo;
      // Chaque nouvelle main (et le rechargement) repart en vue du dessus.
      this.setCameraView('top');
      this.clearCards();
      this.clearChips();
      this.paidHandNo = -1;
      this.potIndex = 0;
      this.dealSeq = 0;
      this.lastNewCardAt = -1000;
      this.lastBetBySeat.clear();
      this.betColumnBySlot.clear();
      this.shufflePulse = 1.1;
    }

    const seats = poker.seats;
    const n = seats.length;
    const myIdx = youId ? seats.findIndex((s) => s.id === youId) : -1;
    this.slotBySeatIndex.length = 0;
    for (let si = 0; si < n; si++) this.slotBySeatIndex[si] = slotForSeat(si, myIdx, n);

    // Bouton du donneur : posé sur le tapis devant le siège du bouton.
    if (this.dealerButton) {
      const showBtn = n > 1 && poker.phase !== 'waiting' && poker.button >= 0 && poker.button < n;
      this.dealerButton.visible = showBtn;
      if (showBtn) {
        const bs = slotForSeat(poker.button, myIdx, n);
        const bc = slotCenter(bs);
        this.dealerButton.position.set(bc.x * 0.34, POKER3D_TOP + 0.004, bc.z * 0.34);
        this.dealerButton.rotation.y = Math.atan2(-bc.x, -bc.z);
      }
    }
    // Anneau doré pulsé autour de la mise du joueur qui doit parler.
    if (this.turnRing) {
      const showRing = poker.phase === 'betting' && poker.actor !== null && poker.actor >= 0 && poker.actor < n;
      this.turnRing.visible = showRing;
      if (showRing) {
        const as = slotForSeat(poker.actor as number, myIdx, n);
        // Étape 9 : l'anneau entoure les cartes du joueur actif (et non la zone de mise,
        // qui pouvait passer sous le tableau). Il reste visible dans les deux vues.
        const ac = holeSpot(as);
        this.turnRing.position.set(ac.x, POKER3D_TOP + 0.006, ac.z);
        this.turnRingScale = as === 0 ? 1.5 : 1.12;
        this.turnRing.scale.setScalar(this.turnRingScale);
      }
    }

    if (poker.phase === 'waiting' || n === 0) {
      this.clearCards();
    }

    // ---- Personnages assis
    const activeBySlot = new Map<number, number>();
    for (let si = 0; si < n; si++) {
      const slot = this.slotBySeatIndex[si] ?? 0;
      activeBySlot.set(slot, si);
    }
    const winnerIds = new Set(poker.lastResult?.winners ?? []);
    for (const op of this.opponents) {
      const si = activeBySlot.get(op.slot);
      const show = si !== undefined && op.slot !== 0;
      op.active = show;
      op.seatIndex = si ?? -1;
      if (op.rig) op.rig.group.visible = show;
      if (op.merged) op.merged.visible = show;
      if (!show || si === undefined) continue;
      const seat = seats[si];
      if (!seat) continue;
      const wasTurn = op.turn;
      op.folded = seat.folded;
      op.allIn = seat.allIn;
      op.turn = poker.phase === 'betting' && poker.actor === seat.seat;
      if (op.turn && !wasTurn) op.gesture = 0.7;
      op.winner = winnerIds.has(seat.id) && poker.phase === 'complete';
    }
    // Gestes de mise chez les adversaires : quand leur mise augmente.
    for (let si = 0; si < n; si++) {
      const seat = seats[si];
      if (!seat) continue;
      const prev = this.lastBetBySeat.get(seat.id) ?? 0;
      const slot = this.slotBySeatIndex[si] ?? 0;
      if (seat.bet > prev && slot !== 0) {
        const op = this.opponents.find((o) => o.slot === slot);
        if (op) op.gesture = 0.75;
      }
    }

    // ---- Cartes (tableau + mains)
    interface Want {
      card: Card;
      hidden: boolean;
      to: THREE.Vector3;
      kind: 'board' | 'hole';
      order: number;
      rot: number;
      scale: number;
    }
    const desired = new Map<string, Want>();
    const board = poker.community;
    const boardSpots = boardCardSpots(board.length);
    board.forEach((card, i) => {
      const pos = boardSpots[i];
      if (!pos) return;
      desired.set(`b-${poker.handNo}-${i}`, {
        card,
        hidden: false,
        to: new THREE.Vector3(pos.x, pos.y, pos.z),
        kind: 'board',
        order: 0,
        rot: 0,
        scale: 1,
      });
    });
    const holeHandNo = poker.handNo;
    for (let si = 0; si < n; si++) {
      const seat = seats[si];
      if (!seat || seat.folded) continue;
      const slot = this.slotBySeatIndex[si] ?? 0;
      const visible = seat.hole.length > 0;
      // Étape 9 : un adversaire non dévoilé n'a qu'une seule carte cachée, centrée devant lui ;
      // au dévoilement (abattage) il montre ses deux cartes. Le joueur local garde ses deux cartes.
      const revealed = slot === 0 ? true : visible;
      const spots = onlineHoleCardSpots(slot, revealed);
      const rot = holeCardRot(slot);
      const scale = holeCardScale(slot);
      const count = slot === 0 ? (visible ? seat.hole.length : 2) : revealed ? 2 : 1;
      for (let j = 0; j < count && j < 2; j++) {
        const spot = spots[j] ?? spots[0]!;
        const card = seat.hole[j] ?? { r: 'A', s: '♠' };
        desired.set(`h-${holeHandNo}-${seat.id}-${j}`, {
          card,
          hidden: slot === 0 ? !visible : !revealed,
          to: new THREE.Vector3(spot.x, POKER3D_TOP + 0.007 + j * 0.0014, spot.z),
          kind: 'hole',
          order: j * Math.max(1, n) + ((si - (myIdx >= 0 ? myIdx : 0) + n) % Math.max(1, n)),
          rot,
          scale,
        });
      }
    }

    // Retire les cartes qui ne sont plus voulues (pli, nouvelle main, siège libéré).
    for (const [key, rec] of [...this.cards]) {
      if (!desired.has(key)) {
        rec.mesh.parent?.remove(rec.mesh);
        this.cards.delete(key);
      }
    }
    // Fait évoluer les cartes existantes (retournement à l'abattage).
    let revealOrder = 0;
    for (const [key, want] of desired) {
      const rec = this.cards.get(key);
      if (!rec) continue;
      const changed = rec.card.r !== want.card.r || rec.card.s !== want.card.s;
      if (changed) {
        rec.card = want.card;
        rec.face = this.frontMat(want.card);
        if (!rec.hidden && (rec.phase === 'idle' || rec.phase === 'flip')) rec.mesh.material = rec.face;
      }
      rec.rot = want.rot;
      rec.scale = want.scale;
      if (rec.hidden && !want.hidden && rec.phase === 'idle') {
        rec.hidden = false;
        rec.phase = 'waitflip';
        rec.delay = 0.08 + revealOrder * 0.16;
        revealOrder += 1;
        rec.t = 0;
        rec.flipped = false;
        rec.mesh.material = this.backMat;
        rec.mesh.rotation.set(Math.PI / 2, rec.rot, 0);
        rec.mesh.scale.setScalar(rec.scale);
      } else if (rec.hidden && want.hidden) {
        rec.mesh.material = this.backMat;
      }
      if (rec.phase === 'idle' && want.hidden) {
        rec.mesh.rotation.set(Math.PI / 2, rec.rot, 0);
        rec.mesh.scale.setScalar(rec.scale);
      }
      rec.to.copy(want.to);
      if (rec.phase === 'idle' && !want.hidden) {
        rec.mesh.position.copy(rec.to);
        rec.mesh.rotation.set(-Math.PI / 2, rec.rot, 0);
        rec.mesh.scale.setScalar(rec.scale);
      }
      // Carte cachée dont la valeur n'était qu'un substitut : rien à retourner.
      if (!want.hidden && rec.phase === 'idle') rec.mesh.material = rec.face;
    }

    // Crée les nouvelles cartes (distribution depuis le sabot, une par une).
    const freshBoard: Array<{ key: string; want: Want }> = [];
    for (const [key, want] of desired) {
      if (this.cards.has(key)) continue;
      if (want.kind === 'board') {
        freshBoard.push({ key, want });
      } else {
        this.spawnCard(key, want, want.order * 0.17);
        this.lastNewCardAt = now;
      }
    }
    for (const { key, want } of freshBoard) {
      const sequential = now - this.lastNewCardAt < 700;
      const order = sequential ? this.dealSeq : 0;
      this.spawnCard(key, want, order * 0.22);
      this.dealSeq = order + 1;
      this.lastNewCardAt = now;
    }
    if (freshBoard.length === 0 && now - this.lastNewCardAt > 700) this.dealSeq = 0;

    // ---- Jetons de mise et pot
    for (let si = 0; si < n; si++) {
      const seat = seats[si];
      if (!seat) continue;
      const slot = this.slotBySeatIndex[si] ?? 0;
      const prev = handChanged ? 0 : (this.lastBetBySeat.get(seat.id) ?? 0);
      if (seat.bet > prev) {
        const delta = seat.bet - prev;
        this.pushBetChips(seat.id, slot, delta);
      }
      this.lastBetBySeat.set(seat.id, seat.bet);
    }
    // Rangement du pot au centre, puis ramassage par le ou les gagnants.
    if (poker.phase === 'complete' && poker.lastResult && this.paidHandNo !== poker.handNo) {
      this.paidHandNo = poker.handNo;
      const winnerIds2 = poker.lastResult.winners;
      const potRecs = this.chipRecs.filter((r) => r.inPot);
      if (winnerIds2.length > 0 && potRecs.length > 0) {
        winnerIds2.forEach((wid, wi) => {
          const wIdx = seats.findIndex((s) => s.id === wid);
          const wSlot = wIdx >= 0 ? (this.slotBySeatIndex[wIdx] ?? 0) : 0;
          const dest = betSpot(wSlot);
          const mine = potRecs.filter((_, k) => k % winnerIds2.length === wi);
          mine.forEach((rec, k) => {
            const off = stackOffset(k % 9);
            const to = new THREE.Vector3(dest.x + off.x, POKER3D_TOP + 0.014 + (k % 3) * 0.024, dest.z + off.z);
            rec.inPot = false;
            const from = rec.phase === 'stay' || rec.phase === 'hold' || rec.phase === 'move' ? rec.pos.clone() : new THREE.Vector3(POT_X, POKER3D_TOP + 0.02, POT_Z);
            rec.legs = [{ from, to, delay: 0.12 + k * 0.045, duration: 0.55, arc: 0.16, hold: 0 }];
            rec.legIndex = 0;
            rec.phase = 'wait';
            rec.delayLeft = rec.legs[0]!.delay;
            rec.visible = false;
          });
        });
        this.collectPulse = 1.0;
        tableSfx('pot');
        tableSfx(youId && winnerIds2.includes(youId) ? 'win' : 'lose');
      }
    }

    // Tas de jetons posés devant chaque joueur (cave restante).
    this.buildStackChips(seats);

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

  private spawnCard(
    key: string,
    want: { card: Card; hidden: boolean; to: THREE.Vector3; rot: number; scale: number },
    delay: number,
  ): void {
    const face = this.frontMat(want.card);
    const mesh = new THREE.Mesh(this.cardGeo, this.backMat);
    mesh.renderOrder = 4;
    // Ordre YXZ : la carte se retourne autour de son propre axe de largeur, puis s'oriente à plat.
    mesh.rotation.order = 'YXZ';
    const from = this.shoePos.clone();
    from.x += (Math.random() - 0.5) * 0.02;
    from.z += (Math.random() - 0.5) * 0.02;
    mesh.position.copy(from);
    mesh.rotation.set(Math.PI / 2, want.rot, 0);
    mesh.scale.setScalar(0.92 * want.scale);
    this.scene.add(mesh);
    const rec: CardRec = {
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
    };
    this.cards.set(key, rec);
  }

  private clearCards(): void {
    for (const rec of this.cards.values()) rec.mesh.parent?.remove(rec.mesh);
    this.cards.clear();
  }

  private clearChips(): void {
    this.chipRecs.length = 0;
    this.stackRecs.length = 0;
  }

  private pushBetChips(seatId: string, slot: number, amount: number): void {
    const values = chipBreakdown(amount);
    if (values.length > 0) tableSfx('chip');
    const spot = betSpot(slot);
    const src = stackSpot(slot);
    const color = playerChipColor(slot);
    for (let vi = 0; vi < values.length; vi++) {
      const col = this.betColumnBySlot.get(slot) ?? 0;
      this.betColumnBySlot.set(slot, col + 1);
      // Les jetons misés forment une pile compacte devant le joueur, à sa couleur.
      const off = pileOffset(col);
      const betPos = new THREE.Vector3(spot.x + off.x, POKER3D_TOP + 0.014 + off.level * 0.025, spot.z + off.z);
      const potSlot = this.potIndex++;
      const potOff = stackOffset(potSlot);
      const potPos = new THREE.Vector3(POT_X + potOff.x, POKER3D_TOP + 0.014 + potOff.level * 0.025, POT_Z + potOff.z);
      const stackOff = pileOffset(col);
      const from = new THREE.Vector3(src.x + stackOff.x, POKER3D_TOP + 0.02 + stackOff.level * 0.024, src.z + stackOff.z);
      const rec: ChipRec = {
        pos: from.clone(),
        color: color.clone(),
        visible: false,
        phase: 'wait',
        legs: [
          { from: from.clone(), to: betPos.clone(), delay: 0.02, duration: 0.32, arc: 0.09, hold: 0.75 },
          { from: betPos.clone(), to: potPos.clone(), delay: 0, duration: 0.42, arc: 0.12, hold: 0 },
        ],
        legIndex: 0,
        delayLeft: 0.02,
        t: 0,
        holdLeft: 0,
        spin: 0,
        inPot: true,
      };
      rec.pos.copy(from);
      this.chipRecs.push(rec);
      void seatId;
    }
  }

  private buildStackChips(seats: PokerState['seats']): void {
    this.stackRecs.length = 0;
    for (let si = 0; si < seats.length; si++) {
      const seat = seats[si];
      if (!seat || seat.stack <= 0) continue;
      const slot = this.slotBySeatIndex[si] ?? 0;
      const spot = stackSpot(slot);
      const count = Math.min(6, 2 + Math.floor(seat.stack / 350));
      const color = playerChipColor(slot);
      for (let k = 0; k < count; k++) {
        const off = pileOffset(k);
        this.stackRecs.push({
          pos: new THREE.Vector3(spot.x + off.x, POKER3D_TOP + 0.014 + off.level * 0.025, spot.z + off.z),
          color: color.clone(),
          visible: true,
          phase: 'stay',
          legs: [],
          legIndex: 0,
          delayLeft: 0,
          t: 0,
          holdLeft: 0,
          spin: 0,
          inPot: false,
        });
      }
    }
  }

  // ------------------------------------------------------------ BOUCLE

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
    if (this.turnRing && this.turnRing.visible) {
      const pulse = 1 + Math.sin(this.elapsed * 4.2) * 0.09;
      this.turnRing.scale.setScalar(this.turnRingScale * pulse);
      const rm = this.turnRing.material as THREE.MeshBasicMaterial;
      rm.opacity = 0.5 + (Math.sin(this.elapsed * 4.2) * 0.5 + 0.5) * 0.35;
    }
    this.renderer.render(this.scene, this.camera);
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
      if (rec.phase === 'stay') continue;
      if (rec.phase === 'wait') {
        rec.delayLeft -= dt;
        if (rec.delayLeft <= 0) {
          rec.phase = 'move';
          rec.visible = true;
          rec.t = 0;
        }
        continue;
      }
      if (rec.phase === 'hold') {
        rec.holdLeft -= dt;
        if (rec.holdLeft <= 0) {
          rec.legIndex += 1;
          const next = rec.legs[rec.legIndex];
          if (next) {
            rec.phase = 'wait';
            rec.delayLeft = next.delay;
            rec.visible = false;
          } else {
            rec.phase = 'stay';
          }
        }
        continue;
      }
      if (rec.phase === 'move') {
        const leg = rec.legs[rec.legIndex];
        if (!leg) {
          rec.phase = 'stay';
          continue;
        }
        rec.t += dt / Math.max(0.05, leg.duration);
        const k = Math.min(1, rec.t);
        const e = easeInOut(k);
        rec.pos.lerpVectors(leg.from, leg.to, e);
        rec.pos.y += Math.sin(k * Math.PI) * leg.arc;
        rec.spin += dt * 7 * (1 - k);
        if (k >= 1) {
          rec.pos.copy(leg.to);
          rec.spin = 0;
          if (leg.hold > 0) {
            rec.phase = 'hold';
            rec.holdLeft = leg.hold;
          } else if (rec.legIndex + 1 < rec.legs.length) {
            rec.legIndex += 1;
            const next = rec.legs[rec.legIndex]!;
            rec.phase = 'wait';
            rec.delayLeft = next.delay;
            rec.visible = false;
          } else {
            rec.phase = 'stay';
          }
        }
      }
    }
    // Mise à jour de l'InstancedMesh (un seul appel de dessin pour tous les jetons).
    const dummy = new THREE.Object3D();
    let count = 0;
    const write = (rec: ChipRec) => {
      if (!rec.visible || count >= MAX_CHIPS) return;
      dummy.position.copy(rec.pos);
      dummy.rotation.set(0, rec.spin, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      this.chipMesh.setMatrixAt(count, dummy.matrix);
      this.chipMesh.setColorAt(count, rec.color);
      count += 1;
    };
    for (const rec of this.stackRecs) write(rec);
    for (const rec of this.chipRecs) write(rec);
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
    let headYaw = Math.sin(t * 0.52) * 0.28 + Math.sin(t * 0.19 + 1) * 0.1;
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
      const flick = Math.sin(k * Math.PI * 2);
      aRx = -0.82 - reach * 0.55 + sweep * 0.92;
      aRy = -0.1 + reach * 0.28 - sweep * 0.34;
      aRz = 0.16 - reach * 0.12;
      fRx = -0.92 + reach * 0.56 - sweep * 0.78;
      handRx = -0.1 - reach * 0.45 + sweep * 0.5;
      handRz = -0.3 * reach + 0.45 * sweep - flick * 0.15;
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
      let aLy = 0.12;
      const aLz = -0.22;
      let aRx = -0.95 + breath * 0.8;
      let aRy = -0.12;
      let aRz = 0.22;
      let fLx = -1.05;
      let fRx = -1.05;
      let handRx = -0.1;
      let handRz = 0.05;
      let rise = 0;
      if (op.folded) {
        lean = -0.12;
        headPitch = 0.32;
        headYaw *= 0.25;
        aLy = 0.5;
        aRy = -0.5;
        fLx = -1.4;
        fRx = -1.4;
      } else if (op.winner) {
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
      } else if (op.turn) {
        headYaw = Math.sin(t * 0.9 + ph) * 0.14;
        headPitch = 0.1 + Math.sin(t * 0.7 + ph) * 0.12;
        aRx = -1.3 + Math.sin(t * 5.2) * 0.15;
        fRx = -0.76 + Math.sin(t * 5.2 + 1) * 0.2;
        handRx = -0.25 + Math.sin(t * 5.2 + 0.5) * 0.18;
        handRz = 0.2;
        lean = 0.16 + Math.sin(t * 1.4 + ph) * 0.02;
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

  // ------------------------------------------------------------ CAMÉRA

  /** Vue du dessus (défaut) ou vue au siège, sans changer les règles ni le HUD. */
  setCameraView(view: PokerCameraView): void {
    if (this.cameraMode === view) return;
    this.cameraMode = view;
    this.applyCamera();
    this.updateAnchors();
    this.onCameraView?.(view);
  }

  toggleCameraView(): PokerCameraView {
    this.setCameraView(this.cameraMode === 'top' ? 'seat' : 'top');
    return this.cameraMode;
  }

  getCameraView(): PokerCameraView {
    return this.cameraMode;
  }

  /** Place la caméra selon la vue et le ratio de l'écran (aucun lacet ni roulis en vue du dessus). */
  private applyCamera(): void {
    const aspect = Math.max(0.35, this.camera.aspect || 1.6);
    if (this.cameraMode === 'top') {
      const fov = 45;
      const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      // Cadre : tapis complet, cartes du joueur et du tableau, croupier (nord) et joueurs (côtés).
      const halfH = 2.12;
      const halfW = 2.55;
      const dist = Math.max(halfH / tan, halfW / (tan * aspect));
      const z = -0.3;
      this.camera.fov = fov;
      this.camera.up.set(0, 0, -1);
      this.camera.position.set(0, POKER3D_TOP + dist, z);
      this.camera.lookAt(0, POKER3D_TOP, z);
    } else {
      this.camera.fov = 46;
      this.camera.up.set(0, 1, 0);
      this.camera.position.set(0, 2.7, 3.65);
      this.camera.lookAt(0, 0.96, -0.32);
    }
    // La suspension au-dessus de la table masquerait le tapis et les cartes vues de dessus.
    const lamp = this.scene.getObjectByName('PokerLamp');
    if (lamp) lamp.visible = this.cameraMode !== 'top';
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  // ------------------------------------------------------------ ANCRES / DEBUG

  private updateAnchors(): void {
    this.camera.updateMatrixWorld();
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    const out: SeatAnchor[] = [];
    // Lot 12 : sur écran étroit, les étiquettes occupent deux rangées en haut du tapis,
    // le joueur local reste en bas à gauche : aucune étiquette ne recouvre une carte.
    if (w < 520) {
      const activeOpp = Array.from(new Set(this.slotBySeatIndex.filter((s) => s > 0)));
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
      this.anchors = out;
      this.onAnchors?.(out);
      return;
    }
    for (let slot = 0; slot < 7; slot++) {
      if (slot === 0) {
        // Le joueur local est derrière la caméra : son étiquette va dans le coin bas-gauche,
        // à l'écart de ses deux cartes restées au centre.
        out.push({ slot, x: 98, y: Math.round(h - 34) });
        continue;
      }
      const p = slotCenter(slot);
      const v = new THREE.Vector3(p.x * 1.12, 1.74, p.z * 1.12).project(this.camera);
      // Lot 12 : projection NDC corrigée (x = (ndc + 1) / 2) : les étiquettes des côtés
      // sortent vraiment de la table au lieu de retomber sur les cartes.
      const x = Math.max(64, Math.min(w - 64, (v.x * 0.5 + 0.5) * w));
      const y = Math.max(36, Math.min(h - 36, (1 - (v.y * 0.5 + 0.5)) * h));
      out.push({ slot, x: Math.round(x), y: Math.round(y) });
    }
    this.anchors = out;
    this.onAnchors?.(out);
  }

  /** Ancre de label (pixels dans le canvas) pour un siège de la main. */
  anchorForSeat(seatIndex: number): SeatAnchor {
    const slot = this.slotBySeatIndex[seatIndex] ?? 0;
    return this.anchors.find((a) => a.slot === slot) ?? { slot, x: 0, y: 0 };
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
      __royalePoker3D?: {
        stats: () => { calls: number; triangles: number };
        debug: () => Record<string, unknown>;
        setCamera: (view: PokerCameraView) => void;
      };
    };
    w.__royalePoker3D = {
      stats: () => ({ calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles }),
      setCamera: (view: PokerCameraView) => this.setCameraView(view),
      debug: () => ({
        stats: { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles },
        quality: this.low ? 'low' : 'high',
        camera: {
          view: this.cameraMode,
          x: Number(this.camera.position.x.toFixed(3)),
          y: Number(this.camera.position.y.toFixed(3)),
          z: Number(this.camera.position.z.toFixed(3)),
          fov: this.camera.fov,
        },
        handNo: this.handNo,
        cards: [...this.cards.values()].map((c) => ({
          key: c.key,
          x: Number(c.mesh.position.x.toFixed(3)),
          y: Number(c.mesh.position.y.toFixed(3)),
          z: Number(c.mesh.position.z.toFixed(3)),
          rotX: Number(c.mesh.rotation.x.toFixed(3)),
          rotZ: Number(c.mesh.rotation.z.toFixed(3)),
          hidden: c.hidden,
          phase: c.phase,
        })),
        chips: this.chipRecs.length + this.stackRecs.length,
        anchors: this.anchors,
        dealer: !!this.dealerRig,
        seated: this.opponents.filter((o) => o.active).length,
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
    this.clearChips();
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
    this.renderer.dispose();
    this.renderer.domElement.remove();
    const w = window as unknown as { __royalePoker3D?: unknown };
    if (w.__royalePoker3D) delete w.__royalePoker3D;
  }
}
