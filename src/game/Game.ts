import * as THREE from 'three';
import { BUILD_PRESET, QUALITY_PRESETS, type QualityLevel, type QualityPreset, type QualityRuntime } from '../config/settings';
import { useWallet } from '../economy/walletStore';
import { getRoom, getZoneAt, ROOM_LIST, type RoomId, type RoomZone } from '../data/rooms';
import { useSlotStore } from '../slots/slotStore';
import { useTableStore, type TableGameKind } from '../games/tableStore';
import { getTable } from '../data/tables';
import { preloadModels } from '../three/assets/ModelLibrary';
import { createCasinoEnvironment } from '../three/core/Environment';
import { PostFX } from '../three/core/PostFX';
import { createRenderer } from '../three/core/Renderer';
import { MaterialLibrary } from '../three/materials/MaterialLibrary';
import type { SlotMachine } from '../three/models/SlotMachine';
import { buildHall, type HallBuild, type Interactable } from '../three/scenes/HallScene';
import { setCurrentGame } from './engineBridge';
import { InputManager, isCoarsePointer } from './input/InputManager';
import { OnlineAvatars } from '../net/OnlineAvatars';
import { useOnlineStore } from '../net/onlineStore';
import { perf } from './perf/perfMonitor';
import { autoQualityDecision, createAutoQualityState, type AutoQualityState } from './perf/perfLogic';
import { useGameStore } from './store';
import { audio } from '../audio';
import { CollisionSystem } from './systems/CollisionSystem';
import { findInteractable } from './systems/InteractionSystem';
import { PlayerController } from './systems/PlayerController';

const HALL_FOV = 68;
const MACHINE_FOV = 63;
const TABLE_FOV = 60;
const ROULETTE_SPIN_SECONDS = 5.2;

// Laisse le navigateur peindre l'écran de chargement. Le délai de secours évite
// qu'un onglet en arrière-plan (où requestAnimationFrame est suspendu) bloque le démarrage.
const nextFrame = (): Promise<void> =>
  new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    requestAnimationFrame(finish);
    window.setTimeout(finish, 60);
  });

const tempMatrix = new THREE.Matrix4();
const tempUp = new THREE.Vector3(0, 1, 0);

/**
 * Moteur du jeu : assemble le renderer, la scène du hall, le joueur, les entrées,
 * le post-processing et la boucle de rendu. Il gère aussi la caméra de jeu des
 * machines à sous (transition hall ↔ machine et animation des rouleaux).
 */
export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly inputManager: InputManager;
  private readonly player: PlayerController;
  private readonly postfx: PostFX;
  private readonly materials: MaterialLibrary;
  private readonly environment: THREE.Texture;
  private readonly onlineAvatars: OnlineAvatars;
  private hall: HallBuild;
  private collision: CollisionSystem;
  private preset: QualityPreset;
  /** Qualité appliquée à la volée (sans reconstruire la scène). */
  private readonly qualityRuntime: QualityRuntime = { floorReflection: true, reflectionInterval: 2 };
  private autoState: AutoQualityState = createAutoQualityState();
  private lastAutoCheck = 0;
  private lastCompass = '';

  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private active = false;
  private disposed = false;
  private resizeQueued = false;

  private slotMachineId: string | null = null;
  private activeTableId: string | null = null;
  private lastZone: RoomZone | null = null;
  private camBlend = 0;
  private lastFov = HALL_FOV;
  private readonly hallPos = new THREE.Vector3();
  private readonly hallQuat = new THREE.Quaternion();
  private readonly machinePos = new THREE.Vector3();
  private readonly machineQuat = new THREE.Quaternion();

  private readonly unsubscribe: () => void;
  private readonly unsubscribeSlot: () => void;
  private readonly unsubscribeTable: () => void;
  private readonly unsubscribeWallet: () => void;

  private constructor(canvas: HTMLCanvasElement, preset: QualityPreset) {
    this.preset = preset;

    this.renderer = createRenderer(canvas, preset);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050508);
    this.scene.fog = new THREE.FogExp2(0x07060a, 0.011);

    this.camera = new THREE.PerspectiveCamera(HALL_FOV, window.innerWidth / window.innerHeight, 0.08, 100);

    // Environnement PBR (HDRI procédural) pour reflets et lumière indirecte.
    this.environment = createCasinoEnvironment(this.renderer);
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = preset.envIntensity;

    this.materials = new MaterialLibrary();
    // La scène est toujours construite avec le preset « complet » ; la qualité
    // choisie n'active/désactive que des éléments au fil de l'eau.
    this.hall = buildHall(this.materials, this.renderer, BUILD_PRESET, this.qualityRuntime);
    this.scene.add(this.hall.root);
    this.onlineAvatars = new OnlineAvatars();
    this.hall.root.add(this.onlineAvatars.group);
    this.collision = new CollisionSystem(this.hall.obstacles);

    this.inputManager = new InputManager(canvas);
    this.player = new PlayerController(this.camera);

    this.postfx = new PostFX(this.renderer, this.scene, this.camera, BUILD_PRESET);

    this.inputManager.onEscape = () => this.handleEscape();
    this.inputManager.onPointerLockChange = (locked) => useGameStore.getState().setPointerLocked(locked);

    this.unsubscribe = useGameStore.subscribe((state, prev) => {
      if (state.quality !== prev.quality) this.applyQuality(state.quality);
      if (state.qualityMode !== prev.qualityMode) this.autoState = createAutoQualityState();
      this.syncInputEnabled();
    });

    this.unsubscribeSlot = useSlotStore.subscribe((state, prev) => {
      if (state.machineId !== prev.machineId) this.handleMachineChange(state.machineId);
      if (state.spinToken !== prev.spinToken) this.beginSpinAnimation();
      if (state.phase !== prev.phase) this.refreshLcd();
    });

    this.unsubscribeTable = useTableStore.subscribe((state, prev) => {
      if (state.tableId !== prev.tableId || state.kind !== prev.kind) {
        this.handleTableChange(state.tableId, state.kind);
        return;
      }
      if (!this.activeTableId) return;
      if (state.rouletteBets !== prev.rouletteBets && state.kind === 'roulette') {
        this.hall.tableGames.syncRouletteChips(state.rouletteBets);
      }
      if (state.rouletteSpinToken !== prev.rouletteSpinToken) {
        this.beginRouletteSpin();
      }
      if (state.bjRound !== prev.bjRound && state.kind === 'blackjack') {
        this.hall.tableGames.syncBlackjack(state.bjRound);
      }
      if ((state.baRound !== prev.baRound || state.baPhase !== prev.baPhase) && state.kind === 'baccarat') {
        this.hall.tableGames.syncBaccarat(state.baRound);
      }
      if (state.pokerHand !== prev.pokerHand && state.kind === 'poker') {
        this.hall.tableGames.syncPoker(state.pokerHand);
      }
      if (state.crapsRollToken !== prev.crapsRollToken) {
        this.beginCrapsRoll();
      }
    });

    this.unsubscribeWallet = useWallet.subscribe((state, prev) => {
      if (state.activeLines !== prev.activeLines && this.slotMachineId) {
        this.currentMachine()?.setPaylines(state.activeLines);
      }
      if (
        state.balance !== prev.balance ||
        state.betPerLine !== prev.betPerLine ||
        state.activeLines !== prev.activeLines
      ) {
        this.refreshLcd();
      }
    });

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.handleResize();
  }

  /** Construit le jeu de façon asynchrone pour laisser l'écran de chargement s'afficher. */
  static async create(canvas: HTMLCanvasElement, onProgress: (progress: number, label: string) => void): Promise<Game> {
    onProgress(0.12, 'Initialisation du moteur graphique…');
    await nextFrame();
    // Modèles 3D fabriqués avec Blender (GLB compressés Draco).
    await preloadModels((loaded, total) => onProgress(0.12 + (loaded / total) * 0.3, 'Chargement des modèles Blender…'));
    await nextFrame();
    const game = new Game(canvas, BUILD_PRESET);
    onProgress(0.55, 'Marbre, dorures et lustres…');
    await nextFrame();
    // Pré-compile toutes les variantes de shaders (couloir, salle, avec et sans
    // ombres) pendant l'écran de chargement : plus aucune compilation en jeu.
    game.precompileVariants();
    onProgress(0.85, 'Allumage des lumières…');
    await nextFrame();
    game.postfx.render();
    onProgress(1, 'Bienvenue au Royale Casino');
    await nextFrame();
    return game;
  }

  start(): void {
    setCurrentGame(this);
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  // ============================================================ BOUCLE
  private loop = (time: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (time - this.lastTime) / 1000));
    const wallFrameMs = Math.max(0, time - this.lastTime);
    this.lastTime = time;
    this.elapsed += dt;

    const store = useGameStore.getState();
    const inMachine = this.slotMachineId !== null;
    const inTable = this.activeTableId !== null;
    const controlsActive = this.active && !inMachine && !inTable;

    const frameStart = performance.now();
    // PlayerController remet toujours la caméra sur la tête du joueur ; le mélange
    // vers la caméra de la machine est appliqué ensuite.
    this.player.update(dt, this.inputManager, this.collision, controlsActive);
    this.hall.update(dt, this.elapsed, this.player.position.x, this.player.position.y);
    this.onlineAvatars.update(dt, this.elapsed);
    this.updateRoomIndicator();

    if (controlsActive) {
      const target = findInteractable(this.camera, this.hall.interactables);
      store.setPrompt(target ? { id: target.id, label: target.label, machineId: target.machineId } : null);
      if (this.inputManager.consumeInteract()) this.interact(target);
    } else {
      this.inputManager.consumeInteract();
      if (inMachine || inTable) store.setPrompt(null);
    }

    this.updateCameraBlend(dt);
    const updateEnd = performance.now();
    this.renderer.info.reset();
    this.postfx.render();
    const renderEnd = performance.now();
    perf.updateMs = perf.updateMs * 0.9 + (updateEnd - frameStart) * 0.1;
    perf.postMs = perf.postMs * 0.9 + (renderEnd - updateEnd) * 0.1;
    // Le temps de frame affiché est le temps réel entre deux images (attente GPU/vsync comprise).
    perf.quality = `${this.preset.label}${useGameStore.getState().qualityMode === 'auto' ? ' (auto)' : ''}`;
    perf.recordFrame(wallFrameMs, this.renderer);

    // Qualité Auto : baisse après ~2,5 s de frames lentes, remonte après ~8 s confortables.
    if (store.qualityMode === 'auto' && time - this.lastAutoCheck > 500) {
      this.lastAutoCheck = time;
      const decision = autoQualityDecision(this.autoState, time, perf.avgFrameMs(), store.quality, 'high');
      this.autoState = decision.state;
      if (decision.next !== store.quality) useGameStore.getState().setAutoQuality(decision.next);
    }
  };

  private interact(target: Interactable | null): void {
    if (!target) return;
    if (target.machineId) {
      useSlotStore.getState().enterMachine(target.machineId);
      return;
    }
    if (target.p12Game) {
      useGameStore.getState().openP12(target.p12Game, target.id);
      this.inputManager.exitPointerLock();
      return;
    }
    if (target.astralGame) {
      useGameStore.getState().openAstral(target.astralGame);
      this.inputManager.exitPointerLock();
      return;
    }
    if (target.game && target.gameId) {
      useTableStore.getState().enterTable(target.gameId);
      this.inputManager.exitPointerLock();
      return;
    }
    if (target.table) {
      useGameStore.getState().openPhase4(target.table);
      this.inputManager.exitPointerLock();
    }
  }

  /** Met à jour le nom de la salle affiché dans le HUD et l'aiguille de la boussole. */
  private updateRoomIndicator(): void {
    const zone = getZoneAt(this.player.position.x, this.player.position.y);
    if (zone !== this.lastZone) {
      this.lastZone = zone;
      useGameStore.getState().setRoom(zone);
      // Ambiance sonore propre à la salle (hall, machines, tables, bar, VIP…).
      audio.setAmbience(zone ?? 'corridor');
      // Brume et fond propres aux salles thématiques (Phase 13 : Astral, Taverne).
      const def = zone && zone !== 'corridor' ? getRoom(zone) : null;
      const fog = def?.fog;
      this.scene.background = new THREE.Color(fog ? fog.color : 0x050508);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.set(fog ? fog.color : '#07060a');
        this.scene.fog.density = fog ? fog.density : 0.011;
      }
    }
    // Présence en ligne : envoie la position (au plus 8 fois par seconde) à la salle courante.
    useOnlineStore.getState().syncPresence(zone, this.player.position.x, this.player.position.y, this.player.yaw);
    // La boussole CSS n'est mise à jour que quand l'angle change réellement (0,1°).
    const compass = `${THREE.MathUtils.radToDeg(this.player.yaw).toFixed(1)}deg`;
    if (compass !== this.lastCompass) {
      this.lastCompass = compass;
      document.documentElement.style.setProperty('--compass-rot', compass);
    }
    perf.room = zone ?? '—';
    perf.meshesInRoom = this.hall.meshCounts[zone ?? 'shell'] ?? this.hall.meshCounts.shell ?? 0;
  }

  // ============================================================ MACHINES À SOUS
  private currentMachine(): SlotMachine | null {
    if (!this.slotMachineId) return null;
    return this.hall.machines.find((m) => m.id === this.slotMachineId) ?? null;
  }

  /** Calcule la pose de caméra face à une machine (position + orientation). */
  private computeMachinePose(machine: SlotMachine): void {
    const ry = machine.group.rotation.y;
    const gx = machine.group.position.x;
    const gz = machine.group.position.z;
    const toWorld = (lx: number, ly: number, lz: number) =>
      new THREE.Vector3(gx + lx * Math.cos(ry) + lz * Math.sin(ry), ly, gz - lx * Math.sin(ry) + lz * Math.cos(ry));
    const eye = toWorld(0, 1.48, 2.55);
    const look = toWorld(0, 1.66, 0.32);
    this.machinePos.copy(eye);
    tempMatrix.lookAt(eye, look, tempUp);
    this.machineQuat.setFromRotationMatrix(tempMatrix);
  }

  private handleMachineChange(id: string | null): void {
    const wasInMachine = this.slotMachineId !== null;
    this.slotMachineId = id;
    if (id) {
      const machine = this.currentMachine();
      if (machine) {
        this.computeMachinePose(machine);
        machine.setPaylines(useWallet.getState().activeLines);
      }
      this.refreshLcd();
    } else if (wasInMachine) {
      this.refreshLcd();
    }
    this.syncInputEnabled();
    if (wasInMachine && id === null) {
      const store = useGameStore.getState();
      if (store.screen === 'playing' && this.active && !isCoarsePointer()) {
        // Retour dans le hall : on rend la souris au joueur (geste clavier ou clic).
        this.inputManager.requestPointerLock();
      }
    }
  }

  private beginSpinAnimation(): void {
    const state = useSlotStore.getState();
    const machine = this.currentMachine();
    const outcome = state.outcome;
    if (!machine || !outcome) return;
    this.refreshLcd();
    machine.spinTo(
      outcome.stops,
      (reel) => {
        useSlotStore.getState().notifyReelStopped(reel);
      },
      () => {
        const finished = useSlotStore.getState().outcome;
        if (finished) machine.flashWin(finished.lineWins.map((win) => win.lineId), finished.jackpotHit);
        this.refreshLcd();
      },
    );
  }

  private refreshLcd(): void {
    const machine = this.currentMachine();
    if (!machine) return;
    const wallet = useWallet.getState();
    const slot = useSlotStore.getState();
    const win = slot.phase === 'result' && slot.outcome?.machineId === machine.id ? slot.outcome.totalWin : 0;
    machine.setDisplay({ balance: wallet.balance, bet: wallet.betPerLine * wallet.activeLines, win });
  }

  // ============================================================ JEUX DE TABLE (Phase 4a)
  /** Calcule la pose de caméra face à une table de jeu. */
  private computeTablePose(tableId: string): void {
    const def = getTable(tableId);
    if (!def) return;
    const ry = def.rotationY;
    const gx = def.position[0];
    const gz = def.position[1];
    const toWorld = (lx: number, ly: number, lz: number) =>
      new THREE.Vector3(gx + lx * Math.cos(ry) + lz * Math.sin(ry), ly, gz - lx * Math.sin(ry) + lz * Math.cos(ry));
    let eye: THREE.Vector3;
    let look: THREE.Vector3;
    if (def.kind === 'roulette') {
      eye = toWorld(0.15, 1.95, 3.0);
      look = toWorld(0.15, 0.78, -0.15);
    } else if (def.kind === 'poker') {
      eye = toWorld(0, 2.0, 3.05);
      look = toWorld(0, 0.9, 0.05);
    } else if (def.kind === 'craps') {
      eye = toWorld(0.25, 2.35, 3.55);
      look = toWorld(0.25, 0.9, -0.05);
    } else {
      eye = toWorld(0, 1.78, 2.95);
      look = toWorld(0, 0.82, 0.05);
    }
    this.machinePos.copy(eye);
    tempMatrix.lookAt(eye, look, tempUp);
    this.machineQuat.setFromRotationMatrix(tempMatrix);
  }

  private handleTableChange(tableId: string | null, kind: TableGameKind | null): void {
    const wasInTable = this.activeTableId !== null;
    if (tableId && kind) {
      const def = getTable(tableId);
      this.activeTableId = tableId;
      if (def) {
        this.computeTablePose(tableId);
        this.hall.tableGames.enter(tableId, kind, def.position[0], def.position[1], def.rotationY);
      }
      const ts = useTableStore.getState();
      if (kind === 'roulette') this.hall.tableGames.syncRouletteChips(ts.rouletteBets);
      if (kind === 'blackjack') this.hall.tableGames.syncBlackjack(ts.bjRound);
      if (kind === 'baccarat') this.hall.tableGames.syncBaccarat(ts.baRound);
      if (kind === 'poker') this.hall.tableGames.syncPoker(ts.pokerHand);
      if (kind === 'roulette' && ts.roulettePhase === 'spinning' && ts.rouletteResult) this.beginRouletteSpin();
    } else {
            this.activeTableId = null;
      this.hall.tableGames.resetRouletteSpin();
      this.hall.tableGames.leave();
    }
    this.syncInputEnabled();
    if (wasInTable && tableId === null) {
      const store = useGameStore.getState();
      if (store.screen === 'playing' && this.active && !isCoarsePointer()) {
        this.inputManager.requestPointerLock();
      }
    }
  }

  private beginRouletteSpin(): void {
    const ts = useTableStore.getState();
    if (ts.kind !== 'roulette' || !ts.rouletteResult) return;
    this.hall.tableGames.spinRoulette(ts.rouletteResult.result, ROULETTE_SPIN_SECONDS, () => {
      useTableStore.getState().finishRoulette();
      this.hall.tableGames.clearRouletteChips();
    });
  }

  private beginCrapsRoll(): void {
    const ts = useTableStore.getState();
    if (ts.kind !== 'craps' || ts.crapsPhase !== 'rolling' || !ts.crapsRoll) return;
    this.hall.tableGames.rollDice(ts.crapsRoll.dice[0], ts.crapsRoll.dice[1], 1.6, () => {
      useTableStore.getState().finishCrapsRoll();
    });
  }

  /** Mélange la caméra entre la tête du joueur (hall) et la vue de la machine ou de la table. */
  private updateCameraBlend(dt: number): void {
    const machine = this.currentMachine();
    const target = machine || this.activeTableId ? 1 : 0;
    if (this.camBlend === 0 && target === 0) {
      return;
    }
    // La pose « hall » vient d'être appliquée par PlayerController.
    this.hallPos.copy(this.camera.position);
    this.hallQuat.copy(this.camera.quaternion);

    const k = 1 - Math.exp(-7 * dt);
    this.camBlend += (target - this.camBlend) * k;
    if (target === 0 && this.camBlend < 0.01) this.camBlend = 0;
    if (target === 1 && this.camBlend > 0.999) this.camBlend = 1;
    const focusFov = this.activeTableId ? TABLE_FOV : MACHINE_FOV;

    const s = this.camBlend * this.camBlend * (3 - 2 * this.camBlend);
    if (s > 0) {
      // Légère respiration de la caméra face à la machine.
      const swayX = Math.sin(this.elapsed * 0.6) * 0.018;
      const swayY = Math.sin(this.elapsed * 0.9) * 0.012;
      this.camera.position.set(
        THREE.MathUtils.lerp(this.hallPos.x, this.machinePos.x + swayX, s),
        THREE.MathUtils.lerp(this.hallPos.y, this.machinePos.y + swayY, s),
        THREE.MathUtils.lerp(this.hallPos.z, this.machinePos.z, s),
      );
      this.camera.quaternion.slerpQuaternions(this.hallQuat, this.machineQuat, s);
    }
    const fov = HALL_FOV + (focusFov - HALL_FOV) * s;
    if (Math.abs(fov - this.lastFov) > 0.01) {
      this.lastFov = fov;
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  // ============================================================ ENTRÉES / PANNEAUX
  private syncInputEnabled(): void {
    const s = useGameStore.getState();
    const enabled =
      s.screen === 'playing' &&
      !s.paused &&
      s.panel === null &&
      s.phase4 === null &&
      s.p12 === null &&
      s.astral === null &&
      this.slotMachineId === null &&
      this.activeTableId === null;
    if (enabled === this.active) return;
    this.active = enabled;
    this.inputManager.setEnabled(enabled);
    if (!enabled) {
      this.inputManager.exitPointerLock();
      useGameStore.getState().setPrompt(null);
    }
  }

  private handleEscape(): void {
    const store = useGameStore.getState();
    if (store.phase4) {
      this.closePhase4();
      return;
    }
    if (store.astral) {
      this.closeAstral();
      return;
    }
    if (store.p12) {
      this.closeP12();
      return;
    }
    if (store.panel === 'pause') {
      this.resume();
      return;
    }
    const slot = useSlotStore.getState();
    if (slot.machineId) {
      if (slot.overlay) {
        slot.closeOverlay();
        return;
      }
      // Pendant la rotation, on ne quitte pas la machine : le tour se termine.
      slot.leaveMachine();
      return;
    }
    const table = useTableStore.getState();
    if (table.tableId) {
      if (table.overlay) {
        table.closeOverlay();
        return;
      }
      // Pendant une animation (roue, distribution, croupier), on reste à table.
      if (!table.leaveTable()) {
        table.clearNotice();
        return;
      }
      return;
    }
    if (store.screen !== 'playing') return;
    if (store.panel === null) {
      store.setPaused(true);
    } else {
      this.closePanelAndResume();
    }
  }

  /** Ferme la fiche « Phase 4 » et rend la main au joueur. */
  closePhase4(): void {
    useGameStore.getState().closePhase4();
    if (!isCoarsePointer()) this.inputManager.requestPointerLock();
  }

  /** Ferme la table Phase 13 (hub p12) et rend la main au joueur. */
  closeP12(): void {
    useGameStore.getState().closeP12();
    if (!isCoarsePointer()) this.inputManager.requestPointerLock();
  }

  /** Ferme le jeu du Salon Astral (Phase 14) et rend la main au joueur. */
  closeAstral(): void {
    useGameStore.getState().closeAstral();
    if (!isCoarsePointer()) this.inputManager.requestPointerLock();
  }

  /** Ferme le panneau courant et rend la main au joueur (verrouille la souris sur PC). */
  closePanelAndResume(): void {
    useGameStore.getState().closePanel();
    if (!isCoarsePointer()) {
      // Appelé depuis un geste utilisateur (bouton) : le verrouillage est autorisé.
      this.inputManager.requestPointerLock();
    }
  }

  resume(): void {
    const store = useGameStore.getState();
    if (store.panel === 'pause') store.closePanel();
    if (!isCoarsePointer()) this.input.requestPointerLock();
  }

  requestPointerLock(): void {
    this.inputManager.requestPointerLock();
  }

  exitPointerLock(): void {
    this.inputManager.exitPointerLock();
  }

  /** Remet le joueur au point d'apparition (retour au menu puis nouvelle partie). */
  resetPlayer(): void {
    useSlotStore.getState().leaveMachine();
    useTableStore.getState().leaveTable();
    this.player.reset();
    this.lastZone = null;
    this.updateRoomIndicator();
  }

  /** État du joueur (position, orientation) — utilisé par les outils de développement. */
  getPlayerState(): { x: number; z: number; yaw: number; pitch: number } {
    return { x: this.player.position.x, z: this.player.position.y, yaw: this.player.yaw, pitch: this.player.pitch };
  }

  /** Téléporte le joueur dans une salle (plan du casino), à son point d'arrivée. */
  teleportToRoom(roomId: RoomId): void {
    const slot = useSlotStore.getState();
    if (slot.machineId) slot.leaveMachine();
    useTableStore.getState().leaveTable();
    const spawn = getRoom(roomId).spawn;
    this.player.setPose(spawn.x, spawn.z, spawn.yaw, 0);
    this.lastZone = null;
    this.updateRoomIndicator();
  }

  /** État des rouleaux de la machine active (diagnostic). */
  getSlotDebug(): { animating: boolean; reels: Array<{ spinning: boolean; elapsed: number; duration: number }> } | null {
    return this.currentMachine()?.debugState() ?? null;
  }

  /** Salle (ou couloir) où se trouve le joueur. */
  getRoomId(): RoomZone | null {
    return getZoneAt(this.player.position.x, this.player.position.y);
  }

  /** Liste des identifiants de salles (outils de développement). */
  getRoomIds(): RoomId[] {
    return ROOM_LIST.map((r) => r.id);
  }

  /** Place le joueur à une position et une orientation données (outils de développement). */
  teleport(x: number, z: number, yaw: number, pitch = 0): void {
    this.player.setPose(x, z, yaw, pitch);
    this.lastZone = null;
    this.updateRoomIndicator();
  }

  /** Donne accès au gestionnaire d'entrées pour les contrôles tactiles. */
  get input(): InputManager {
    return this.inputManager;
  }

  /** Renvoie le groupe 3D d'une machine (pour l'export GLB). */
  getMachineObject(id: string): THREE.Object3D | null {
    return this.hall.machines.find((m) => m.id === id)?.group ?? null;
  }

  // ============================================================ QUALITÉ / RENDU
  /** Force la recompilation des matériaux (nécessaire quand on active/désactive les ombres). */
  private markMaterialsForUpdate(): void {
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) m.needsUpdate = true;
    });
  }

  /**
   * Pré-compile pendant l'écran de chargement les deux dispositions de lumières
   * (couloir = 4 ponctuelles, salle = 2 ponctuelles) avec et sans ombres.
   */
  private precompileVariants(): void {
    const shadowLight = this.hall.shadowLight;
    this.renderer.shadowMap.enabled = true;
    if (shadowLight) shadowLight.castShadow = true;
    // Variante couloir (4 PointLights) puis variante salle (2 PointLights).
    this.hall.update(0, 0, 0, 0);
    this.renderer.compile(this.scene, this.camera);
    this.hall.update(0, 0, 0, 12);
    this.renderer.compile(this.scene, this.camera);
    // Variante sans ombres (palier Faible / Moyenne).
    this.renderer.shadowMap.enabled = false;
    if (shadowLight) shadowLight.castShadow = false;
    this.markMaterialsForUpdate();
    this.renderer.compile(this.scene, this.camera);
    this.renderer.shadowMap.enabled = true;
    if (shadowLight) shadowLight.castShadow = true;
    this.markMaterialsForUpdate();
    // Applique la qualité réelle (aucune reconstruction).
    this.applyQuality(useGameStore.getState().quality);
    // Replace la visibilité sur la salle d'apparition.
    const pos = this.player.position;
    this.hall.update(0, 0, pos.x, pos.y);
  }

  /** Applique un palier de qualité à la volée : aucun objet n'est reconstruit. */
  private applyQuality(level: QualityLevel): void {
    const preset = QUALITY_PRESETS[level];
    const shadowChanged = this.preset.shadows !== preset.shadows;
    this.preset = preset;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatio));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.scene.environmentIntensity = preset.envIntensity;
    this.postfx.setBloom(preset.bloom, preset.bloomStrength, preset.bloomScale);
    this.hall.setQuality({ floorReflection: preset.floorReflection, reflectionInterval: preset.reflectionInterval });

    const light = this.hall.shadowLight;
    if (light) {
      if (preset.shadows && light.shadow.mapSize.x !== preset.shadowMapSize) {
        light.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
        light.shadow.map?.dispose();
        light.shadow.map = null;
      }
      light.castShadow = preset.shadows;
    }
    // La shadow map statique est recalculée une seule fois après un changement.
    this.renderer.shadowMap.needsUpdate = true;

    if (shadowChanged) {
      this.markMaterialsForUpdate();
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResize();
    useGameStore.getState().setPrompt(null);
  }

  private handleResize = (): void => {
    if (this.resizeQueued) return;
    this.resizeQueued = true;
    requestAnimationFrame(() => {
      this.resizeQueued = false;
      if (this.disposed) return;
      const width = window.innerWidth;
      const height = window.innerHeight;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.preset.pixelRatio));
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.postfx.setSize(width, height);
    });
  };

  private handleVisibility = (): void => {
    // Évite un grand saut de temps au retour sur l'onglet.
    this.lastTime = performance.now();
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.unsubscribe();
    this.unsubscribeSlot();
    this.unsubscribeTable();
    this.unsubscribeWallet();
    this.inputManager.exitPointerLock();
    this.inputManager.dispose();
    this.hall.root.remove(this.onlineAvatars.group);
    this.onlineAvatars.dispose();
    this.scene.remove(this.hall.root);
    this.hall.dispose();
    this.postfx.dispose();
    this.materials.dispose();
    this.environment.dispose();
    this.renderer.dispose();
    setCurrentGame(null);
  }
}
