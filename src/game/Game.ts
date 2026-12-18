import * as THREE from 'three';
import { QUALITY_PRESETS, type QualityLevel, type QualityPreset } from '../config/settings';
import { createCasinoEnvironment } from '../three/core/Environment';
import { PostFX } from '../three/core/PostFX';
import { createRenderer } from '../three/core/Renderer';
import { MaterialLibrary } from '../three/materials/MaterialLibrary';
import { buildHall, type HallBuild } from '../three/scenes/HallScene';
import { setCurrentGame } from './engineBridge';
import { InputManager, isCoarsePointer } from './input/InputManager';
import { useGameStore } from './store';
import { CollisionSystem } from './systems/CollisionSystem';
import { findInteractable } from './systems/InteractionSystem';
import { PlayerController } from './systems/PlayerController';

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

/**
 * Moteur du jeu : assemble le renderer, la scène du hall, le joueur, les entrées,
 * le post-processing et la boucle de rendu. L'interface React pilote le moteur
 * via le store Zustand et `engineBridge`.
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
  private hall: HallBuild;
  private collision: CollisionSystem;
  private preset: QualityPreset;

  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private active = false;
  private disposed = false;
  private readonly unsubscribe: () => void;
  private resizeQueued = false;

  private constructor(canvas: HTMLCanvasElement, preset: QualityPreset) {
    this.preset = preset;

    this.renderer = createRenderer(canvas, preset);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050508);
    this.scene.fog = new THREE.FogExp2(0x07060a, 0.011);

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.08, 100);

    // Environnement PBR (HDRI procédural) pour reflets et lumière indirecte.
    this.environment = createCasinoEnvironment(this.renderer);
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = preset.envIntensity;

    this.materials = new MaterialLibrary();
    this.hall = buildHall(this.materials, this.renderer, preset);
    this.scene.add(this.hall.root);
    this.collision = new CollisionSystem(this.hall.obstacles);

    this.inputManager = new InputManager(canvas);
    this.player = new PlayerController(this.camera);

    this.postfx = new PostFX(this.renderer, this.scene, this.camera, preset);

    this.inputManager.onEscape = () => this.handleEscape();
    this.inputManager.onPointerLockChange = (locked) => useGameStore.getState().setPointerLocked(locked);

    this.unsubscribe = useGameStore.subscribe((state, prev) => {
      if (state.quality !== prev.quality) this.applyQuality(state.quality);
      const active = state.screen === 'playing' && !state.paused && state.panel === null;
      if (active !== this.active) {
        this.active = active;
        this.inputManager.setEnabled(active);
        if (!active) {
          this.inputManager.exitPointerLock();
          useGameStore.getState().setPrompt(null);
        }
      }
    });

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.handleResize();
  }

  /** Construit le jeu de façon asynchrone pour laisser l'écran de chargement s'afficher. */
  static async create(canvas: HTMLCanvasElement, onProgress: (progress: number, label: string) => void): Promise<Game> {
    const preset = QUALITY_PRESETS[useGameStore.getState().quality];
    onProgress(0.15, 'Initialisation du moteur graphique…');
    await nextFrame();
    const game = new Game(canvas, preset);
    onProgress(0.55, 'Marbre, dorures et lustres…');
    await nextFrame();
    // Pré-compile les shaders pour éviter les à-coups au premier affichage.
    game.renderer.compile(game.scene, game.camera);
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

  private loop = (time: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (time - this.lastTime) / 1000));
    this.lastTime = time;
    this.elapsed += dt;

    this.player.update(dt, this.inputManager, this.collision, this.active);
    this.hall.update(dt, this.elapsed);

    if (this.active) {
      const target = findInteractable(this.camera, this.hall.interactables);
      const store = useGameStore.getState();
      store.setPrompt(target ? { id: target.id, label: target.label, machineId: target.machineId } : null);
      if (this.inputManager.consumeInteract()) this.interact(target);
    } else {
      this.inputManager.consumeInteract();
    }

    this.postfx.render();
  };

  private interact(target: (typeof this.hall.interactables)[number] | null): void {
    if (!target?.machineId) return;
    const machine = this.hall.machines.find((m) => m.id === target.machineId);
    if (!machine) return;
    machine.spin();
    useGameStore.setState({ selectedMachineId: machine.id });
    useGameStore.getState().openPanel('slot');
  }

  private handleEscape(): void {
    const store = useGameStore.getState();
    if (store.screen !== 'playing') return;
    if (store.panel === null) {
      store.setPaused(true);
    } else if (store.panel === 'pause') {
      this.resume();
    } else {
      this.closePanelAndResume();
    }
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
    this.player.reset();
  }

  /** État du joueur (position, orientation) — utilisé par les outils de développement. */
  getPlayerState(): { x: number; z: number; yaw: number; pitch: number } {
    return { x: this.player.position.x, z: this.player.position.y, yaw: this.player.yaw, pitch: this.player.pitch };
  }

  /** Place le joueur à une position et une orientation données (outils de développement). */
  teleport(x: number, z: number, yaw: number, pitch = 0): void {
    this.player.position.set(x, z);
    this.player.yaw = yaw;
    this.player.pitch = pitch;
    this.player.update(0.016, this.inputManager, this.collision, false);
  }

  /** Donne accès au gestionnaire d'entrées pour les contrôles tactiles. */
  get input(): InputManager {
    return this.inputManager;
  }

  /** Relance l'aperçu mécanique d'une machine à sous (sans mise ni gain). */
  previewMachine(id: string): void {
    this.hall.machines.find((m) => m.id === id)?.spin();
  }

  /** Renvoie le groupe 3D d'une machine (pour l'export GLB). */
  getMachineObject(id: string): THREE.Object3D | null {
    return this.hall.machines.find((m) => m.id === id)?.group ?? null;
  }

  private applyQuality(level: QualityLevel): void {
    const preset = QUALITY_PRESETS[level];
    this.preset = preset;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatio));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.scene.environmentIntensity = preset.envIntensity;
    this.postfx.setBloom(preset.bloom, preset.bloomStrength);

    // Reconstruit le hall (reflets au sol, ombres, taille des textures).
    this.scene.remove(this.hall.root);
    this.hall.dispose();
    this.hall = buildHall(this.materials, this.renderer, preset);
    this.scene.add(this.hall.root);
    this.collision = new CollisionSystem(this.hall.obstacles);

    // Les matériaux doivent être recompilés quand on active/désactive les ombres.
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) m.needsUpdate = true;
    });

    this.renderer.compile(this.scene, this.camera);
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
    this.inputManager.exitPointerLock();
    this.inputManager.dispose();
    this.scene.remove(this.hall.root);
    this.hall.dispose();
    this.postfx.dispose();
    this.materials.dispose();
    this.environment.dispose();
    this.renderer.dispose();
    setCurrentGame(null);
  }
}
