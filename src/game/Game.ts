import * as THREE from 'three';
import { BUILD_PRESET, QUALITY_PRESETS, type QualityLevel, type QualityPreset, type QualityRuntime } from '../config/settings';
import { useWallet } from '../economy/walletStore';
import { getRoom, getZoneAt, ROOM_LIST, type RoomId, type RoomZone } from '../data/rooms';
import { useSlotStore } from '../slots/slotStore';
import { useTableStore, type TableGameKind } from '../games/tableStore';
import { getTable } from '../data/tables';
import { dayMomentAt } from '../games/phase28/dayNight';
import { preloadModels } from '../three/assets/ModelLibrary';
import { createCasinoEnvironment } from '../three/core/Environment';
import { PostFX } from '../three/core/PostFX';
import { createRenderer } from '../three/core/Renderer';
import { MaterialLibrary } from '../three/materials/MaterialLibrary';
import type { SlotMachine } from '../three/models/SlotMachine';
import { createHallAssembler, type BuildTimings, type HallBuild, type Interactable } from '../three/scenes/HallScene';
import { roomFog } from '../three/scenes/rooms/artDirection';
import { TableCameraRig, isTopCameraKind, tableCameraKindFor } from './camera/tableCamera';
import { setCurrentGame } from './engineBridge';
import { InputManager, isCoarsePointer } from './input/InputManager';
import { clampZoomOffset, zoomFov } from './input/zoom';
import { eventFogFor } from '../games/phase41/events41';
import { OnlineAvatars } from '../net/OnlineAvatars';
import { useOnlineStore } from '../net/onlineStore';
import { perf } from './perf/perfMonitor';
import { autoQualityDecision, createAutoQualityState, type AutoQualityState } from './perf/perfLogic';
import { useGameStore, type InteractionPrompt, type SeatKind } from './store';
import { totalPot } from '../games/poker';
import { stepSurfaceFor } from '../audio/settings';
import { useCareerStore } from '../games/phase20/careerStore';
import { ENCHERES_CHAPTERS_REQUIRED, PRESTIGE_CHAPTERS_REQUIRED, PRESTIGE_LEVEL_REQUIRED, STUDIO_CHAPTERS_REQUIRED, isEncheresUnlocked, isPrestigeUnlocked, isStudioUnlocked } from '../games/phase20/career';
import { L } from '../polish/polish';
import { usePolish } from '../polish/polishStore';
import { audio } from '../audio';
import { nearSlotsFor } from '../audio/phase28/soundscape';
import { promptChanged, reusePrompt } from './phase28/promptCache';
import { isGrandSoir, initGrandSoirFromUrl } from '../games/phase29/grandSoir';
import { useFortuneWheelStore } from '../games/fortunewheel/fortuneWheelStore';
import { useCabaretStore } from '../games/cabaret/cabaretShow';
import { useRankStore } from '../games/phase26/rankStore';
import { isBelvedereUnlocked, BELVEDERE_RANK_REQUIRED } from '../games/phase26/rank';
import { useDecorStore } from '../games/phase26/decorStore';
import { boutiqueHallState, useShop39Store } from '../games/phase39/shop39Store';
import { isDemoActive } from '../economy/bank';
import { useProfile } from '../progression/profileStore';
import { CollisionSystem } from './systems/CollisionSystem';
import { findInteractable } from './systems/InteractionSystem';
import { PlayerController } from './systems/PlayerController';

const HALL_FOV = 68;

/** Accès Salle Prestige : niveau 5 ou 2 chapitres de carrière terminés. */
initGrandSoirFromUrl(typeof location !== 'undefined' ? location.search : '');

function belvedereUnlockedNow(): boolean {
  return isBelvedereUnlocked(useRankStore.getState().rank);
}

function pushBelvedereLockedNotice(): void {
  useProfile.getState().pushToast({
    kind: 'info',
    icon: '🌃',
    text: `Le Belvédère ouvre au rang ${BELVEDERE_RANK_REQUIRED} (votre rang : ${useRankStore.getState().rank}).`,
  });
}

function prestigeUnlockedNow(): boolean {
  const c = useCareerStore.getState();
  return isPrestigeUnlocked(c.metrics.level, c.completed.length);
}

function studioUnlockedNow(): boolean {
  return isStudioUnlocked(useCareerStore.getState().completed.length);
}

function encheresUnlockedNow(): boolean {
  return isEncheresUnlocked(useCareerStore.getState().completed.length);
}

function pushEncheresLockedNotice(): void {
  const lang = usePolish.getState().lang;
  useProfile.getState().pushToast({
    kind: 'info',
    icon: '🔨',
    text: L(lang,
      `Les Enchères ouvrent après les ${ENCHERES_CHAPTERS_REQUIRED} chapitres des saisons 1 à 5 (${useCareerStore.getState().completed.length}/${ENCHERES_CHAPTERS_REQUIRED}).`,
      `Les Enchères opens after the ${ENCHERES_CHAPTERS_REQUIRED} chapters from seasons 1 to 5 (${useCareerStore.getState().completed.length}/${ENCHERES_CHAPTERS_REQUIRED}).`),
  });
}

function pushStudioLockedNotice(): void {
  const lang = usePolish.getState().lang;
  useProfile.getState().pushToast({
    kind: 'info',
    icon: '🎬',
    text: L(lang,
      `Le Studio ouvre après les ${STUDIO_CHAPTERS_REQUIRED} chapitres des saisons 1 à 4 (${useCareerStore.getState().completed.length}/${STUDIO_CHAPTERS_REQUIRED}).`,
      `The Studio opens after the ${STUDIO_CHAPTERS_REQUIRED} chapters from seasons 1 to 4 (${useCareerStore.getState().completed.length}/${STUDIO_CHAPTERS_REQUIRED}).`),
  });
}

function pushPrestigeLockedNotice(): void {
  const lang = usePolish.getState().lang;
  useOnlineStore.getState().pushNotice(
    L(lang,
      `Salle Prestige verrouillée : atteignez le niveau ${PRESTIGE_LEVEL_REQUIRED} ou terminez ${PRESTIGE_CHAPTERS_REQUIRED} chapitres de carrière.`,
      `Prestige Room locked: reach level ${PRESTIGE_LEVEL_REQUIRED} or complete ${PRESTIGE_CHAPTERS_REQUIRED} career chapters.`),
    'info',
  );
}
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
const tempFocus = new THREE.Vector3();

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
  private hall!: HallBuild;
  private collision!: CollisionSystem;
  private preset: QualityPreset;
  /** Qualité appliquée à la volée (sans reconstruire la scène). */
  private readonly qualityRuntime: QualityRuntime = { floorReflection: true, reflectionInterval: 2 };
  private autoState: AutoQualityState = createAutoQualityState();
  private lastAutoCheck = 0;
  /** Phase 28 — dernière application du cycle jour/nuit et de l'affluence (ms). */
  private lastLifeCheck = -1e9;
  /** Phase 28 — cache du prompt : aucune allocation ni publication sans changement. */
  private lastPrompt: InteractionPrompt | null = null;
  private lastTarget: Interactable | null = null;
  private promptFrame = 0;
  private lastCompass = '';
  private lastFogKey = '';

  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private active = false;
  private disposed = false;
  private resizeQueued = false;
  /** Phase 43 — repli automatique si le contexte WebGL est perdu ou si le rendu échoue. */
  private contextLost = false;
  private compatMode = false;
  private runtimeErrorStreak = 0;

  private slotMachineId: string | null = null;
  private activeTableId: string | null = null;
  /** Salle dont les PNJ sont masqués pendant une partie en vue de table (Phase 36). */
  private activeTableRoom: string | null = null;
  private lastZone: RoomZone | null = null;
  /** Phase 38 — pas : distance parcourue cumulée et dernière position du joueur. */
  private stepAccum = 0;
  private prevPlayerX = 0;
  private prevPlayerZ = 12;
  private lastPrestigeNotice = -99;
  /** Caméra de table : montée 0,6 s au-dessus de la table, retour à la fermeture. */
  private readonly tableCamera = new TableCameraRig();
  private winnerTimer: number | null = null;
  private lastFov = HALL_FOV;
  /** Phase 41 — décalage de zoom caméra (molette / pincement), borné. */
  private zoomOffset = 0;
  private readonly hallPos = new THREE.Vector3();
  private readonly hallQuat = new THREE.Quaternion();
  private readonly machineQuat = new THREE.Quaternion();

  private readonly unsubscribe: () => void;
  private readonly unsubscribeSlot: () => void;
  private readonly unsubscribeTable: () => void;
  private readonly unsubscribeWallet: () => void;
  private unsubscribeDecor: () => void = () => {};
  private unsubscribeBoutique: () => void = () => {};
  /** Phase 39 — entrée en Salle Prestige ouverte par un ticket VIP (valable jusqu'à la sortie). */
  private vipSession = false;

  private constructor(canvas: HTMLCanvasElement, preset: QualityPreset) {
    this.preset = preset;

    this.renderer = createRenderer(canvas, preset);
    // Phase 43 — si le GPU perd le contexte WebGL (pilote Windows, mémoire, veille),
    // on empêche la perte définitive, on passe en qualité faible et on restaure.
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050508);
    this.scene.fog = new THREE.FogExp2(0x07060a, 0.011);

    // Plan rapproché un peu plus lointain : moins de z-fighting sur les lignes fines.
    this.camera = new THREE.PerspectiveCamera(HALL_FOV, window.innerWidth / window.innerHeight, 0.14, 88);

    // Environnement PBR (HDRI procédural) pour reflets et lumière indirecte.
    this.environment = createCasinoEnvironment(this.renderer);
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = preset.envIntensity;

    this.materials = new MaterialLibrary();
    this.onlineAvatars = new OnlineAvatars();

    this.inputManager = new InputManager(canvas);
    this.player = new PlayerController(this.camera);

    this.postfx = new PostFX(this.renderer, this.scene, this.camera, BUILD_PRESET);

    this.inputManager.onEscape = () => this.handleEscape();
    this.inputManager.onPointerLockChange = (locked) => useGameStore.getState().setPointerLocked(locked);

    this.unsubscribe = useGameStore.subscribe((state, prev) => {
      if (state.quality !== prev.quality) this.applyQuality(state.quality);
      if (state.qualityMode !== prev.qualityMode) this.autoState = createAutoQualityState();
      if (state.phase4 !== prev.phase4 || state.p12 !== prev.p12 || state.astral !== prev.astral || state.fortuneWheel !== prev.fortuneWheel || state.p29 !== prev.p29 || state.bank !== prev.bank || state.quiz !== prev.quiz || state.bjSwitch !== prev.bjSwitch || state.auction !== prev.auction || state.cascades !== prev.cascades || state.baccaratRoyal !== prev.baccaratRoyal) this.syncFocusRelease();
      if (state.seat !== prev.seat || state.seatSpot !== prev.seatSpot) this.handleSeatChange(state.seat, state.seatSpot, prev.seat);
      // Phase 38 — verre commandé : le barman acquiesce et le verre tinte ; détente : accord doux.
      if (state.barDrinks !== prev.barDrinks) {
        audio.orderDrink();
        if (this.hall) this.hall.nodDealers('win');
      }
      if (state.poolRelax && !prev.poolRelax) audio.relaxChime();
      this.syncInputEnabled();
    });

    this.unsubscribeSlot = useSlotStore.subscribe((state, prev) => {
      if (state.machineId !== prev.machineId) this.handleMachineChange(state.machineId);
      if (state.spinToken !== prev.spinToken) this.beginSpinAnimation();
      if (state.phase !== prev.phase) {
        this.refreshLcd();
        // Les barres lumineuses suivent les lignes du tour affiché, pas celles du tour suivant.
        if (this.slotMachineId && state.machineId === prev.machineId) {
          const lines = state.phase === 'result' && state.outcome ? state.outcome.activeLines : useWallet.getState().activeLines;
          this.currentMachine()?.setPaylines(lines);
        }
      }
    });

    this.unsubscribeTable = useTableStore.subscribe((state, prev) => {
      if (state.tableId !== prev.tableId || state.kind !== prev.kind) {
        this.handleTableChange(state.tableId, state.kind);
        return;
      }
      // Phase 40 : le cadrage haut/siège s'applique aussi aux tables spéciales (sans activeTableId).
      if (state.cameraView !== prev.cameraView) this.tableCamera.setView(state.cameraView);
      if (!this.activeTableId) return;
      if (state.rouletteBets !== prev.rouletteBets && state.kind === 'roulette') {
        this.hall.tableGames.syncRouletteChips(state.rouletteBets);
      }
      if (state.rouletteSpinToken !== prev.rouletteSpinToken) {
        this.beginRouletteSpin();
      }
      if (state.bjRound !== prev.bjRound && state.kind === 'blackjack') {
        this.hall.tableGames.syncBlackjack(state.bjRound);
        if (state.bjRound && state.roundToken !== prev.roundToken) {
          // Nouvelle main : le croupier mélange puis distribue.
          this.hall.tableGames.shuffle();
        }
        if (state.bjRound) this.tableCamera.setMood(state.bjRound.phase === 'dealer' ? 'dealer' : 'center');
        // Phase 38 — fin de main : le croupier ramasse les jetons du tapis.
        if (state.bjRound && prev.bjRound && state.bjRound.phase === 'settled' && prev.bjRound.phase !== 'settled') audio.potCollect();
      }
      if (state.kind === 'blackjack' && (state.bjRound !== prev.bjRound || state.bjBet !== prev.bjBet)) {
        const r = state.bjRound;
        const n = r ? r.hands.length : 1;
        const spots = !r
          ? [{ amount: state.bjBet, x: 0.45, z: 0.72 }]
          : r.phase === 'settled'
            ? []
            : r.hands.map((h, i) => ({ amount: h.bet, x: 0.45 + (i - (n - 1) / 2) * 0.24, z: 0.72 }));
        this.hall.tableGames.syncBetChips('blackjack', spots);
      }
      if ((state.baRound !== prev.baRound || state.baPhase !== prev.baPhase || state.baBetting !== prev.baBetting) && state.kind === 'baccarat') {
        this.hall.tableGames.syncBaccarat(state.baRound);
        if (state.baPhase === 'dealing' && prev.baPhase !== 'dealing') this.hall.tableGames.shuffle();
        if (state.baPhase === 'dealing') this.tableCamera.setMood('dealer');
        else if (state.baPhase === 'result') this.tableCamera.setMood('center');
        const b = state.baBetting;
        this.hall.tableGames.syncBetChips(
          'baccarat',
          state.baPhase === 'betting'
            ? [
                { amount: b.player, x: 0.38, z: 0.78 },
                { amount: b.banker, x: 0.15, z: -0.62 },
                { amount: b.tie, x: 0.36, z: 0.18 },
              ]
            : [],
        );
      }
      if (state.crapsBets !== prev.crapsBets && state.kind === 'craps') {
        const cb = state.crapsBets;
        const sum = (arr: readonly { amount: number }[]) => arr.reduce((s, p) => s + p.amount, 0);
        this.hall.tableGames.syncBetChips('craps', [
          { amount: cb.pass, x: 0.95, z: 0.62 },
          { amount: cb.dontPass, x: 0.95, z: -0.62 },
          { amount: cb.come + sum(cb.comePoints), x: -0.9, z: 0.55 },
          { amount: cb.dontCome + sum(cb.dontComePoints), x: -0.9, z: -0.55 },
          { amount: cb.oddsPass, x: 1.35, z: 0.4 },
          { amount: cb.oddsDont, x: 1.35, z: -0.4 },
          { amount: cb.place6, x: -1.25, z: 0.12 },
          { amount: cb.place8, x: -1.25, z: -0.16 },
        ]);
      }
      if (state.pokerHand !== prev.pokerHand && state.kind === 'poker') {
        this.hall.tableGames.syncPoker(state.pokerHand);
        if (state.pokerHand) {
          const newHand = !prev.pokerHand || state.pokerHand.handNumber !== prev.pokerHand.handNumber;
          if (newHand) this.hall.tableGames.shuffle();
          this.tableCamera.setMood(state.pokerHand.phase === 'complete' ? 'winner' : 'center');
          // Phase 37 : en vue de dessus, le plan « gagnant » est une animation qui revient à la vue de dessus.
          this.schedulePokerWinnerReturn(state.pokerHand.phase === 'complete');
          // Phase 38 — le son suit les animations : jetons poussés vers le pot, pot ramassé.
          const prevPot = prev.pokerHand && prev.pokerHand.handNumber === state.pokerHand.handNumber ? totalPot(prev.pokerHand) : 0;
          if (state.pokerHand.phase === 'complete' && prev.pokerHand?.phase !== 'complete') audio.potCollect();
          else if (totalPot(state.pokerHand) > prevPot + 0.5) audio.chipPush();
        } else {
          this.tableCamera.setMood('none');
          this.schedulePokerWinnerReturn(false);
        }
      }
      if (state.crapsRollToken !== prev.crapsRollToken) {
        this.beginCrapsRoll();
      }
      // Phase 28 — les croupiers acquiescent selon le résultat de la main.
      if (state.banner && state.banner !== prev.banner) {
        this.hall.nodDealers(state.banner.net > 0 ? 'win' : state.banner.net < 0 ? 'lose' : 'push');
        if (state.banner.net > 0) audio.winTier(state.banner.net);
      }
    });

    this.unsubscribeWallet = useWallet.subscribe((state, prev) => {
      if (state.activeLines !== prev.activeLines && this.slotMachineId) {
        const slot = useSlotStore.getState();
        const settled = slot.phase === 'result' && slot.outcome && slot.machineId === this.slotMachineId;
        this.currentMachine()?.setPaylines(settled && slot.outcome ? slot.outcome.activeLines : state.activeLines);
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
    onProgress(0.08, 'Initialisation du moteur graphique…');
    await nextFrame();
    // Modèles 3D fabriqués avec Blender (GLB compressés Draco) : chargés une seule fois.
    await preloadModels((loaded, total) => onProgress(0.08 + (loaded / total) * 0.28, 'Chargement des modèles Blender…'));
    await nextFrame();
    const game = new Game(canvas, BUILD_PRESET);
    // Chaque salle est construite UNE fois, une salle par image (sans bloquer une
    // image), et gardée en cache : entrer dans une salle ne reconstruit rien.
    const assembler = createHallAssembler(game.materials, game.renderer, BUILD_PRESET, game.qualityRuntime);
    onProgress(0.38, 'Murs, marbre et couloir…');
    // Phase 29 — construction enchaînée sans attendre de frame : le temps de chargement ne dépend plus du rAF.
    assembler.buildShell();
    const rooms = ROOM_LIST;
    for (let i = 0; i < rooms.length; i++) {
      const room = rooms[i]!;
      onProgress(0.42 + ((i + 1) / (rooms.length + 1)) * 0.32, `Préparation : ${room.name}…`);
      // Phase 29 — toutes les salles sont construites dans la même image : moins d'attentes de frame au chargement.
      assembler.buildRoom(room.id);
    }
    onProgress(0.78, 'Lumières et décor…');
    game.attachHall(assembler.finalize());
    const t = game.hall.timings;
    perf.setBuildTimings(t);
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.info(
        `[perf] construction de la scène : ${t.totalMs.toFixed(1)} ms (coque ${t.shellMs.toFixed(1)} ms, ` +
          `salles ${Object.values(t.roomsMs).reduce((a, b) => a + b, 0).toFixed(1)} ms, finitions ${t.finalizeMs.toFixed(1)} ms)`,
      );
    }
    onProgress(0.9, 'Allumage des lumières…');
    await nextFrame();
    game.postfx.render();
    // Phase 29 — pré-compilation des variantes de shaders différée après l'entrée en jeu
    // (hors temps de chargement mesuré), par petits lots pour ne pas figer une image.
    if (typeof window !== 'undefined') window.setTimeout(() => game.precompileVariants(), 600);
    onProgress(1, 'Bienvenue au Royale Casino');
    await nextFrame();
    return game;
  }

  /** Rattache la scène construite (salle par salle) au moteur. */
  private attachHall(hall: HallBuild): void {
    this.hall = hall;
    this.scene.add(hall.root);
    hall.root.add(this.onlineAvatars.group);
    this.collision = new CollisionSystem(hall.obstacles);
    // Phase 26 — décorations achetées : appliquées salle par salle, aperçu temporaire compris.
    const syncDecor = () => {
      const s = useDecorStore.getState();
      for (const room of ROOM_LIST) {
        const item = s.preview && s.preview.roomId === room.id ? s.preview.itemId : (s.applied[room.id] ?? null);
        hall.setRoomDecoration(room.id, item);
      }
    };
    syncDecor();
    this.unsubscribeDecor = useDecorStore.subscribe(syncDecor);
    // Phase 39 — boutique : décors, avatar et luxe persistants + rafraîchissement des cartes/dés/jetons.
    let lastTableLook = '';
    const syncBoutique = () => {
      const s = useShop39Store.getState();
      hall.setBoutiqueDecor(boutiqueHallState());
      // Ne régénère les textures de table que si le dos de cartes, les dés ou les jetons changent.
      const look = `${s.equipped.cardback ?? ''}|${s.equipped.dice ?? ''}|${s.equipped.chips ?? ''}|${s.equipped.felt ?? ''}`;
      if (look !== lastTableLook) {
        lastTableLook = look;
        hall.refreshTableLook();
      }
    };
    syncBoutique();
    this.unsubscribeBoutique = useShop39Store.subscribe(syncBoutique);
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
    // Phase 27 : onglet en arrière-plan → aucune mise à jour ni rendu 3D inutile.
    if (typeof document !== 'undefined' && document.hidden) return;
    // Phase 43 : contexte WebGL perdu → Three.js se charge de la restauration ;
    // on suspend la boucle pour éviter les erreurs et un écran noir durable.
    if (this.contextLost || this.renderer.getContext().isContextLost()) return;
    this.elapsed += dt;

    const store = useGameStore.getState();
    const inMachine = this.slotMachineId !== null;
    const inTable = this.activeTableId !== null;
    const controlsActive = this.active && !inMachine && !inTable && store.seat === null;

    const frameStart = performance.now();
    // PlayerController remet toujours la caméra sur la tête du joueur ; le mélange
    // vers la caméra de la machine est appliqué ensuite.
    this.player.update(dt, this.inputManager, this.collision, controlsActive);
    // Phase 41 — zoom caméra (molette souris ou pincement tactile).
    if (controlsActive) {
      const zoom = this.inputManager.consumeZoom();
      if (zoom !== 0) this.zoomOffset = clampZoomOffset(this.zoomOffset + zoom);
    }
    // Phase 38 — bruits de pas discrets, selon le revêtement de la salle.
    if (controlsActive) {
      const dxs = this.player.position.x - this.prevPlayerX;
      const dzs = this.player.position.y - this.prevPlayerZ;
      const moved = Math.hypot(dxs, dzs);
      this.stepAccum = moved < 1 ? this.stepAccum + moved : 0;
      if (this.stepAccum >= 1.75) {
        this.stepAccum -= 1.75;
        audio.step(stepSurfaceFor(this.getRoomId() ?? 'corridor'));
      }
    } else {
      this.stepAccum = 0;
    }
    this.prevPlayerX = this.player.position.x;
    this.prevPlayerZ = this.player.position.y;
    this.hall.update(dt, this.elapsed, this.player.position.x, this.player.position.y);
    // Phase 28 — cycle jour/nuit et affluence de la foule, recalculés une fois par seconde.
    if (time - this.lastLifeCheck > 1000) {
      this.lastLifeCheck = time;
      if (this.lastZone) this.applyEventFog(this.lastZone);
      const moment = dayMomentAt(Date.now());
      this.hall.setDayNight(moment.darkness);
      this.hall.setGrandSoir(isGrandSoir());
      this.hall.setCrowd(moment.crowd);
      // Phase 28 — le lit sonore suit la foule et les machines proches (muet tant que l'audio n'est pas débloqué).
      audio.setSoundscape({ crowd: moment.crowd, nearSlots: nearSlotsFor(this.getRoomId() ?? 'corridor') });
    }
    this.onlineAvatars.update(dt, this.elapsed);
    this.updateRoomIndicator();

    if (controlsActive) {
      // Phase 28 — recherche une image sur deux et réutilisation de l'objet prompt :
      // zéro allocation et zéro notification Zustand quand la cible ne change pas.
      this.promptFrame += 1;
      if ((this.promptFrame & 1) === 0) {
        const target = findInteractable(this.camera, this.hall.interactables);
        this.lastTarget = target;
        const next = reusePrompt(this.lastPrompt, target?.id ?? null, target?.label, target?.machineId);
        if (promptChanged(this.lastPrompt, next)) {
          this.lastPrompt = next;
          store.setPrompt(next);
        }
      }
      if (this.inputManager.consumeInteract()) this.interact(this.lastTarget);
    } else {
      this.inputManager.consumeInteract();
      if (this.lastPrompt !== null && (inMachine || inTable || store.seat !== null)) {
        this.lastPrompt = null;
        this.lastTarget = null;
        store.setPrompt(null);
      }
    }

    // Phase 38 — assis au bar ou dans le bassin : caméra posée, le mélange de table est suspendu.
    if (store.seat !== null) this.updateSeatCamera(store.seat, store.seatSpot, store.poolRelax);
    else this.updateCameraBlend(dt);
    const updateEnd = performance.now();
    this.renderer.info.reset();
    try {
      this.postfx.render();
      this.runtimeErrorStreak = 0;
    } catch (err) {
      this.runtimeErrorStreak += 1;
      if (this.runtimeErrorStreak === 1) {
        console.error('3D render failed — compatibility mode', err);
        this.enableCompatMode();
        return;
      }
      console.error('3D render failed in compatibility mode', err);
      this.disposed = true;
      useGameStore.getState().setError(L(usePolish.getState().lang,
        'L’affichage 3D a échoué. Rechargez la page ou passez en qualité faible dans les réglages.',
        'The 3D display failed. Reload the page or switch to low quality in the settings.'));
      return;
    }
    const renderEnd = performance.now();
    perf.updateMs = perf.updateMs * 0.9 + (updateEnd - frameStart) * 0.1;
    perf.postMs = perf.postMs * 0.9 + (renderEnd - updateEnd) * 0.1;
    // Le temps de frame affiché est le temps réel entre deux images (attente GPU/vsync comprise).
    perf.quality = `${this.preset.label}${useGameStore.getState().qualityMode === 'auto' ? ' (auto)' : ''}`;
    perf.recordFrame(wallFrameMs, this.renderer);

    // Qualité Auto : baisse après ~2,5 s de frames lentes, remonte après ~8 s confortables.
    // En mode compatibilité (après perte de contexte), on reste en qualité faible.
    if (store.qualityMode === 'auto' && !this.compatMode && time - this.lastAutoCheck > 500) {
      this.lastAutoCheck = time;
      const decision = autoQualityDecision(this.autoState, time, perf.avgFrameMs(), store.quality, 'high');
      this.autoState = decision.state;
      if (decision.next !== store.quality) useGameStore.getState().setAutoQuality(decision.next);
    }
  };

  private interact(target: Interactable | null): void {
    if (!target) return;
    // Phase 38 — s'asseoir au bar / entrer dans le bassin : pas de plongée de caméra de table.
    if (target.seatBar !== undefined) {
      this.inputManager.exitPointerLock();
      useGameStore.getState().sitAtBar(target.seatBar);
      return;
    }
    if (target.poolEntry) {
      this.inputManager.exitPointerLock();
      useGameStore.getState().enterPool();
      return;
    }
    // Phase 41 — borne du Tournoi Royal en direct (salle des Tournois).
    if (target.p41Action) {
      useGameStore.getState().openP41(target.p41Action);
      this.inputManager.exitPointerLock();
      return;
    }
    // Phase 39 — interactions propres aux nouvelles salles (jukebox, télescope, concierge).
    if (target.p39Action) {
      const shop = useShop39Store.getState();
      if (target.p39Action === 'juke') {
        const on = shop.toggleJuke();
        useProfile.getState().pushToast({ kind: 'info', icon: '🎵', text: on ? 'Jukebox Néon 80 : la piste s’allume et pulse en rythme !' : 'Jukebox Néon 80 : la piste ralentit.' });
      } else if (target.p39Action === 'telescope') {
        const on = shop.toggleScope();
        useProfile.getState().pushToast({ kind: 'info', icon: '🔭', text: on ? 'Télescope : la ville scintille sous vos yeux (les lumières de la skyline s’intensifient).' : 'Télescope rangé.' });
      } else if (target.p39Action === 'concierge') {
        const lines = [
          'Le concierge : « Bienvenue au Cercle d’Or, Monsieur. Le baccara vous attend. »',
          'Le concierge : « La Suite Privée est réservée à nos membres les plus fidèles. »',
          'Le concierge : « Un champagne ? Le bar du Cercle est ouvert à toute heure. »',
        ];
        const line = lines[Math.floor(Math.random() * lines.length)] ?? lines[0]!;
        useProfile.getState().pushToast({ kind: 'info', icon: '🎩', text: line });
      }
      return;
    }
    // Toute interaction avec une table, une machine ou une borne fait monter
    // la caméra au-dessus de la cible (plongée douce, 0,6 s).
    this.focusOnInteractable(target);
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
    if (target.fortuneWheel) {
      useGameStore.getState().openFortuneWheel();
      this.inputManager.exitPointerLock();
      return;
    }
    if (target.p29Game) {
      useGameStore.getState().openP29(target.p29Game, target.p29TableId ?? '');
      this.inputManager.exitPointerLock();
      return;
    }
    if (target.bank) {
      useGameStore.getState().openBank();
      this.inputManager.exitPointerLock();
      return;
    }
    if (target.game && target.gameId) {
      useTableStore.getState().enterTable(target.gameId);
      this.inputManager.exitPointerLock();
      return;
    }
    if (target.table) {
      if (target.table.kind === 'quiz') useGameStore.getState().openQuiz();
      else if (target.table.kind === 'switch') useGameStore.getState().openSwitch();
      else if (target.table.kind === 'auction') {
        if (encheresUnlockedNow()) useGameStore.getState().openAuction();
        else pushEncheresLockedNotice();
      } else if (target.table.kind === 'cascades') useGameStore.getState().openCascades();
      else if (target.table.kind === 'baccarat-royal') useGameStore.getState().openBaccaratRoyal();
      else useGameStore.getState().openPhase4(target.table);
      this.inputManager.exitPointerLock();
    }
  }

  /** Applique la brume / le fond de la salle, teintés par l'événement saisonnier actif (Phase 41). */
  private applyEventFog(zone: string | null): void {
    const baseFog = zone && zone !== 'corridor' ? roomFog(zone as Parameters<typeof roomFog>[0]) : { color: 0x060508, density: 0.008 };
    const fog = eventFogFor(zone ?? 'corridor', baseFog.color, baseFog.density, Date.now());
    const key = `${zone ?? 'corridor'}:${fog.color}:${fog.density}`;
    if (key === this.lastFogKey) return;
    this.lastFogKey = key;
    this.scene.background = new THREE.Color(fog.color);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(fog.color);
      this.scene.fog.density = fog.density;
    }
  }

  /** Met à jour le nom de la salle affiché dans le HUD et l'aiguille de la boussole. */
  private updateRoomIndicator(): void {
    let zone = getZoneAt(this.player.position.x, this.player.position.y);
    // Salle Prestige verrouillée : la porte reste fermée, le joueur est refoulé dans le couloir.
    // Phase 39 : une entrée VIP achetée à la boutique ouvre la salle pour cette visite.
    if (zone === 'prestige' && !prestigeUnlockedNow() && !this.vipSession) {
      if (!isDemoActive() && useShop39Store.getState().consumeVip()) {
        this.vipSession = true;
        useProfile.getState().pushToast({ kind: 'info', icon: '🎟️', text: 'Entrée VIP utilisée : bienvenue en Salle Prestige.' });
      } else {
        const gate = getRoom('prestige').door;
        this.player.setPose(gate.x, 2.2, Math.PI, 0);
        zone = 'corridor';
        if (this.elapsed - this.lastPrestigeNotice > 4) {
          this.lastPrestigeNotice = this.elapsed;
          pushPrestigeLockedNotice();
        }
      }
    }
    if (zone !== 'prestige') this.vipSession = false;
    // Phase 26 — Belvédère verrouillé tant que le rang requis n'est pas atteint.
    if (zone === 'belvedere' && !belvedereUnlockedNow()) {
      const gate = getRoom('belvedere').door;
      this.player.setPose(gate.x, 2.2, Math.PI, 0);
      zone = 'corridor';
      if (this.elapsed - this.lastPrestigeNotice > 4) {
        this.lastPrestigeNotice = this.elapsed;
        pushBelvedereLockedNotice();
      }
    }
    // Phase 35 — Les Enchères ouvrent après les 70 chapitres des saisons 1 à 5.
    if (zone === 'encheres' && !encheresUnlockedNow()) {
      const gate = getRoom('encheres').door;
      this.player.setPose(gate.x, 2.2, Math.PI, 0);
      zone = 'corridor';
      if (this.elapsed - this.lastPrestigeNotice > 4) {
        this.lastPrestigeNotice = this.elapsed;
        pushEncheresLockedNotice();
      }
    }
    // Phase 34 — Le Studio ouvre après les 60 chapitres des saisons 1 à 4.
    if (zone === 'studio' && !studioUnlockedNow()) {
      const gate = getRoom('studio').door;
      this.player.setPose(gate.x, 2.2, Math.PI, 0);
      zone = 'corridor';
      if (this.elapsed - this.lastPrestigeNotice > 4) {
        this.lastPrestigeNotice = this.elapsed;
        pushStudioLockedNotice();
      }
    }
    if (zone !== this.lastZone) {
      if (zone) useCareerStore.getState().recordVisit(zone);
      if (zone === 'cabaret') useCabaretStore.getState().enter();
      if (zone === 'prestige') useCareerStore.getState().enterPrestige();
      this.lastZone = zone;
      useGameStore.getState().setRoom(zone);
      // Ambiance sonore propre à la salle (hall, machines, tables, bar, VIP…).
      audio.setAmbience(zone ?? 'corridor');
    }
    // Phase 22 : une brume légère propre à chaque salle (palette unifiée).
    // Phase 41 : la brume et le fond prennent la teinte de l'événement saisonnier actif
    // (réévaluée chaque seconde pour suivre le début / la fin d'un événement sans changer de salle).
    this.applyEventFog(zone);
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

  /** Choisit la cible de la caméra de table pour un objet interactif. */
  private focusOnInteractable(target: Interactable): void {
    if (target.machineId) {
      const machine = this.hall.machines.find((m) => m.id === target.machineId);
      if (machine) {
        this.tableCamera.focus({
          kind: 'machine',
          x: machine.group.position.x,
          z: machine.group.position.z,
          rotationY: machine.group.rotation.y,
        });
        return;
      }
    }
    // Phase 40 : l'identifiant `table-<id>` couvre aussi les tables spéciales (Studio, Enchères, Baccarat Royal, Cascades).
    const tableId = target.gameId ?? target.p29TableId ?? (target.id.startsWith('table-') ? target.id.slice('table-'.length) : undefined);
    const def = tableId ? getTable(tableId) : undefined;
    if (def) {
      const kind = tableCameraKindFor(def.kind === 'paigow' ? 'poker' : def.kind === 'cheminfer' ? 'baccarat' : def.kind);
      if (kind) {
        // Phase 37 : vue de dessus par défaut sur les tables jouables (siège en option).
        this.tableCamera.focus({
          kind,
          x: def.position[0],
          z: def.position[1],
          rotationY: def.rotationY,
          view: isTopCameraKind(kind) ? useTableStore.getState().cameraView : 'seat',
          aspect: this.camera.aspect,
        });
        return;
      }
    }
    // Machines astrales, bornes et objets de salle : on cadre depuis leur ancre.
    target.anchor.getWorldPosition(tempFocus);
    this.tableCamera.focus({ kind: 'anchor', x: tempFocus.x, y: tempFocus.y, z: tempFocus.z });
  }

  /** Rend la vue normale quand plus aucune interface de table / machine n'est ouverte. */
  private syncFocusRelease(): void {
    const s = useGameStore.getState();
    const uiOpen = s.phase4 !== null || s.p12 !== null || s.astral !== null || s.fortuneWheel || s.p29 !== null || s.bank || s.quiz || s.bjSwitch || s.auction || s.cascades || s.baccaratRoyal || s.p41 !== null;
    if (this.slotMachineId === null && this.activeTableId === null && !uiOpen) this.tableCamera.release();
  }

  // ============================================================ MACHINES À SOUS
  private currentMachine(): SlotMachine | null {
    if (!this.slotMachineId) return null;
    return this.hall.machines.find((m) => m.id === this.slotMachineId) ?? null;
  }

  private handleMachineChange(id: string | null): void {
    const wasInMachine = this.slotMachineId !== null;
    const previousId = this.slotMachineId;
    this.slotMachineId = id;
    if (previousId && previousId !== id) {
      const previous = this.hall.machines.find((m) => m.id === previousId);
      previous?.releasePaylines();
    }
    if (id) {
      const machine = this.currentMachine();
      if (machine) {
        this.tableCamera.focus({
          kind: 'machine',
          x: machine.group.position.x,
          z: machine.group.position.z,
          rotationY: machine.group.rotation.y,
        });
        machine.setPaylines(useWallet.getState().activeLines);
      }
      this.refreshLcd();
    } else if (wasInMachine) {
      this.refreshLcd();
      this.syncFocusRelease();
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
  private handleTableChange(tableId: string | null, kind: TableGameKind | null): void {
    const wasInTable = this.activeTableId !== null;
    this.schedulePokerWinnerReturn(false);
    if (tableId && kind) {
      const def = getTable(tableId);
      this.activeTableId = tableId;
      if (def) {
        const camKind = tableCameraKindFor(def.kind);
        if (this.activeTableRoom && this.activeTableRoom !== def.room) this.hall.setRoomNpcsHidden(this.activeTableRoom, false);
        this.activeTableRoom = def.room;
        this.hall.setRoomNpcsHidden(def.room, true);
        if (camKind) {
          this.tableCamera.focus({
            kind: camKind,
            x: def.position[0],
            z: def.position[1],
            rotationY: def.rotationY,
            view: isTopCameraKind(camKind) ? useTableStore.getState().cameraView : 'seat',
            aspect: this.camera.aspect,
          });
        }
        this.hall.tableGames.enter(tableId, kind, def.position[0], def.position[1], def.rotationY);
      }
      const ts = useTableStore.getState();
      // Phase 36 : plan de caméra initial propre à chaque table.
      if (kind === 'roulette') this.tableCamera.setMood('wheel');
      else if (kind === 'craps') this.tableCamera.setMood('dice');
      else if (kind === 'poker' && ts.pokerHand) this.tableCamera.setMood(ts.pokerHand.phase === 'complete' ? 'winner' : 'center');
      else if (kind === 'blackjack' && ts.bjRound) this.tableCamera.setMood(ts.bjRound.phase === 'dealer' ? 'dealer' : 'center');
      else if (kind === 'baccarat' && ts.baPhase === 'dealing') this.tableCamera.setMood('dealer');
      else this.tableCamera.setMood('none');
      // Phase 37 : en vue de dessus, on entre directement sur le tapis entier (les humeurs sont des animations ponctuelles).
      if (useTableStore.getState().cameraView === 'top') this.tableCamera.setMood('none');
      if (kind === 'poker' && ts.pokerHand?.phase === 'betting') this.hall.tableGames.shuffle();
      if (kind === 'roulette') this.hall.tableGames.syncRouletteChips(ts.rouletteBets);
      if (kind === 'blackjack') this.hall.tableGames.syncBlackjack(ts.bjRound);
      if (kind === 'baccarat') this.hall.tableGames.syncBaccarat(ts.baRound);
      if (kind === 'poker') this.hall.tableGames.syncPoker(ts.pokerHand);
      if (kind === 'roulette' && ts.roulettePhase === 'spinning' && ts.rouletteResult) this.beginRouletteSpin();
    } else {
      this.activeTableId = null;
      if (this.activeTableRoom) {
        this.hall.setRoomNpcsHidden(this.activeTableRoom, false);
        this.activeTableRoom = null;
      }
      this.hall.tableGames.resetRouletteSpin();
      this.hall.tableGames.leave();
      this.syncFocusRelease();
    }
    this.syncInputEnabled();
    if (wasInTable && tableId === null) {
      const store = useGameStore.getState();
      if (store.screen === 'playing' && this.active && !isCoarsePointer()) {
        this.inputManager.requestPointerLock();
      }
    }
  }

  /** Phase 37 : 3 s après l'annonce du gagnant au poker, la caméra revient au repos (vertical), dans les deux vues. */
  private schedulePokerWinnerReturn(complete: boolean): void {
    if (this.winnerTimer !== null) {
      window.clearTimeout(this.winnerTimer);
      this.winnerTimer = null;
    }
    if (!complete) return;
    this.winnerTimer = window.setTimeout(() => {
      this.winnerTimer = null;
      const s = useTableStore.getState();
      if (s.pokerHand?.phase === 'complete') this.tableCamera.setMood('none');
    }, 3000);
  }

  private beginRouletteSpin(): void {
    const ts = useTableStore.getState();
    if (ts.kind !== 'roulette' || !ts.rouletteResult) return;
    this.tableCamera.setMood('wheel');
    this.hall.tableGames.spinRoulette(ts.rouletteResult.result, ROULETTE_SPIN_SECONDS, () => {
      useTableStore.getState().finishRoulette();
      this.hall.tableGames.clearRouletteChips();
      this.tableCamera.setMood('none');
    });
  }

  private beginCrapsRoll(): void {
    const ts = useTableStore.getState();
    if (ts.kind !== 'craps' || ts.crapsPhase !== 'rolling' || !ts.crapsRoll) return;
    this.tableCamera.setMood('dice');
    this.hall.tableGames.rollDice(ts.crapsRoll.dice[0], ts.crapsRoll.dice[1], 1.6, () => {
      audio.diceLand();
      useTableStore.getState().finishCrapsRoll();
      this.tableCamera.setMood('none');
    });
  }

  // ============================================================ PHASE 38 — BAR & BASSIN
  /** Change de siège : installe le joueur sur le tabouret / dans l'eau, ou le relève. */
  private handleSeatChange(seat: SeatKind | null, spot: number, prevSeat: SeatKind | null): void {
    const stoolZ = [9.2, 12, 14.8][Math.max(0, Math.min(2, spot))] ?? 12;
    if (seat === 'bar') {
      this.player.setPose(33.15, stoolZ, -Math.PI / 2, -0.04);
      if (prevSeat !== 'bar') audio.stool(false);
      this.lastZone = null;
      this.updateRoomIndicator();
    } else if (seat === 'pool') {
      this.player.setPose(76, 12.5, 0, 0);
      if (prevSeat !== 'pool') audio.splash(false);
      this.lastZone = null;
      this.updateRoomIndicator();
    } else if (prevSeat === 'bar') {
      const st = useGameStore.getState();
      this.player.setPose(32.5, [9.2, 12, 14.8][Math.max(0, Math.min(2, st.seatSpot))] ?? 12, -Math.PI / 2, 0);
      audio.stool(true);
      this.lastZone = null;
      this.updateRoomIndicator();
    } else if (prevSeat === 'pool') {
      this.player.setPose(76, 8.45, 0, 0);
      audio.splash(true);
      this.lastZone = null;
      this.updateRoomIndicator();
    }
    this.syncInputEnabled();
  }

  /** Phase 38 — caméra posée : au comptoir du bar (assise) ou dans le bassin du Lagon. */
  private updateSeatCamera(seat: SeatKind, spot: number, relax: boolean): void {
    const t = this.elapsed;
    let fov = HALL_FOV;
    if (seat === 'bar') {
      const z = [9.2, 12, 14.8][Math.max(0, Math.min(2, spot))] ?? 12;
      const breathe = Math.sin(t * 0.9) * 0.006;
      this.camera.position.set(33.2, 1.3 + breathe, z + Math.sin(t * 0.42) * 0.004);
      // Regard vers le comptoir (+x) : cocktail, barman et pompes à bière dans le champ.
      this.camera.rotation.set(-0.09 + Math.sin(t * 0.6) * 0.004, -Math.PI / 2 + Math.sin(t * 0.3) * 0.012, 0, 'YXZ');
      fov = 64;
    } else {
      const bob = Math.sin(t * (relax ? 0.75 : 1.25)) * (relax ? 0.022 : 0.034);
      const drift = Math.sin(t * 0.33) * 0.035;
      this.camera.position.set(75.6 + drift, 1.0 + bob, 12.6 + Math.sin(t * 0.41) * 0.02);
      // Regard vers le fond du Lagon (+z) : panneau, bar à cocktails et bassin.
      const pitch = relax ? 0.14 + Math.sin(t * 0.4) * 0.015 : -0.05 + Math.sin(t * 0.7) * 0.01;
      const yaw = Math.PI + Math.sin(t * 0.22) * 0.05;
      const roll = Math.sin(t * 0.55) * (relax ? 0.022 : 0.011);
      this.camera.rotation.set(pitch, yaw, roll, 'YXZ');
      fov = relax ? 72 : 66;
    }
    if (Math.abs(fov - this.lastFov) > 0.01) {
      this.lastFov = fov;
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Phase 38 — se lever du tabouret ou sortir du bassin (bouton UI, Échap). */
  leaveSeat(relock = false): void {
    const s = useGameStore.getState();
    if (!s.seat) return;
    s.leaveSeat();
    this.syncInputEnabled();
    if (relock && !isCoarsePointer()) this.inputManager.requestPointerLock();
  }

  /** Anime la caméra entre la vue du joueur (hall) et la vue au-dessus de la table / machine. */
  private updateCameraBlend(dt: number): void {
    const step = this.tableCamera.update(dt);
    if (!step) {
      const fov = zoomFov(HALL_FOV, this.zoomOffset);
      if (Math.abs(fov - this.lastFov) > 0.01) {
        this.lastFov = fov;
        this.camera.fov = fov;
        this.camera.updateProjectionMatrix();
      }
      return;
    }
    // La pose « hall » vient d'être appliquée par PlayerController.
    this.hallPos.copy(this.camera.position);
    this.hallQuat.copy(this.camera.quaternion);
    const { pose, blend: s } = step;
    // Légère respiration de la caméra au-dessus de la table.
    const swayX = Math.sin(this.elapsed * 0.6) * 0.018 * s;
    const swayY = Math.sin(this.elapsed * 0.9) * 0.012 * s;
    this.camera.position.set(
      THREE.MathUtils.lerp(this.hallPos.x, pose.eye.x + swayX, s),
      THREE.MathUtils.lerp(this.hallPos.y, pose.eye.y + swayY, s),
      THREE.MathUtils.lerp(this.hallPos.z, pose.eye.z, s),
    );
    tempMatrix.lookAt(pose.eye, pose.look, pose.up);
    this.machineQuat.setFromRotationMatrix(tempMatrix);
    this.camera.quaternion.slerpQuaternions(this.hallQuat, this.machineQuat, s);
    const fov = zoomFov(HALL_FOV + (pose.fov - HALL_FOV) * s, this.zoomOffset);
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
      !s.fortuneWheel &&
      !s.p29 &&
      !s.bank &&
      !s.quiz &&
      !s.bjSwitch &&
      !s.auction &&
      !s.cascades &&
      !s.baccaratRoyal &&
      s.p41 === null &&
      s.seat === null &&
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
    if (store.p41) {
      store.closeP41();
      return;
    }
    if (store.phase4) {
      this.closePhase4();
      return;
    }
    if (store.astral) {
      this.closeAstral();
      return;
    }
    if (store.fortuneWheel) {
      this.closeFortuneWheel();
      return;
    }
    if (store.p12) {
      this.closeP12();
      return;
    }
    if (store.bank) {
      this.closeBank();
      return;
    }
    if (store.panel === 'map') {
      // Phase 37 : Échap referme le voyage rapide (ouvert depuis la pause ou directement).
      store.closePanel();
      return;
    }
    if (store.panel === 'pause') {
      this.resume();
      return;
    }
    // Phase 38 : Échap se lève du tabouret ou sort du bassin avant tout le reste.
    if (store.seat) {
      this.leaveSeat(true);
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
    this.syncFocusRelease();
    if (!isCoarsePointer()) this.inputManager.requestPointerLock();
  }

  /** Ferme la table Phase 13 (hub p12) et rend la main au joueur. */
  closeP12(): void {
    useGameStore.getState().closeP12();
    this.syncFocusRelease();
    if (!isCoarsePointer()) this.inputManager.requestPointerLock();
  }

  /** Ferme le jeu du Salon Astral (Phase 14) et rend la main au joueur. */
  closeAstral(): void {
    useGameStore.getState().closeAstral();
    this.syncFocusRelease();
    if (!isCoarsePointer()) this.inputManager.requestPointerLock();
  }

  /** Ferme la Roue de la Fortune du hall et rend la main au joueur. */
  closeFortuneWheel(): void {
    useFortuneWheelStore.getState().setOpen(false);
    useGameStore.getState().closeFortuneWheel();
    this.syncFocusRelease();
    if (!isCoarsePointer()) this.inputManager.requestPointerLock();
  }

  /** Phase 31 — ferme la Banque Royale (bouton Fermer ou Échap) et rend la vue de marche. */
  closeBank(): void {
    useGameStore.getState().closeBank();
    this.syncFocusRelease();
    if (!isCoarsePointer() && this.active) this.inputManager.requestPointerLock();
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
    useGameStore.getState().leaveSeat();
    useSlotStore.getState().leaveMachine();
    useTableStore.getState().leaveTable();
    this.tableCamera.reset();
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
    if (roomId === 'prestige' && !prestigeUnlockedNow()) {
      // Phase 39 : une entrée VIP achetée à la boutique autorise le voyage vers la Salle Prestige (jamais consommée en démo).
      if (!isDemoActive() && useShop39Store.getState().consumeVip()) {
        this.vipSession = true;
        useProfile.getState().pushToast({ kind: 'info', icon: '🎟️', text: 'Entrée VIP utilisée : bienvenue en Salle Prestige.' });
      } else {
        pushPrestigeLockedNotice();
        return;
      }
    } else if (roomId !== 'prestige') {
      this.vipSession = false;
    }
    if (roomId === 'belvedere' && !belvedereUnlockedNow()) {
      pushBelvedereLockedNotice();
      return;
    }
    if (roomId === 'studio' && !studioUnlockedNow()) {
      pushStudioLockedNotice();
      return;
    }
    if (roomId === 'encheres' && !encheresUnlockedNow()) {
      pushEncheresLockedNotice();
      return;
    }
    // Phase 38 : voyage rapide depuis un siège → on se relève d'abord.
    if (useGameStore.getState().seat) useGameStore.getState().leaveSeat();
    // Phase 25 — fin des gels : la salle cible et sa voisine sont préparées
    // (matrices + lumières) avant le saut, puis un fondu couvre le passage.
    // Un seul moteur 3D reste monté : aucune scène n'est recréée.
    const t0 = performance.now();
    this.hall.prepareRoom(roomId);
    const prepMs = performance.now() - t0;
    const slot = useSlotStore.getState();
    if (slot.machineId) slot.leaveMachine();
    useTableStore.getState().leaveTable();
    this.tableCamera.reset();
    const spawn = getRoom(roomId).spawn;
    this.player.setPose(spawn.x, spawn.z, spawn.yaw, 0);
    this.lastZone = null;
    this.updateRoomIndicator();
    const fadeMs = 380;
    perf.recordRoomSwitch(prepMs, fadeMs);
    useGameStore.getState().notifyRoomSwitch(prepMs);
  }

  /** Phase 40 — retour clair vers le hall depuis n'importe quelle table, machine ou overlay. */
  returnToHall(): void {
    const g = useGameStore.getState();
    if (g.panel) g.closePanel();
    const table = useTableStore.getState();
    if (table.overlay) table.closeOverlay();
    if (table.tableId) table.leaveTable();
    useSlotStore.getState().leaveMachine();
    if (g.phase4) g.closePhase4();
    if (g.p12) g.closeP12();
    if (g.astral) g.closeAstral();
    if (g.fortuneWheel) g.closeFortuneWheel();
    if (g.p29) g.closeP29();
    if (g.bank) g.closeBank();
    if (g.quiz) g.closeQuiz();
    if (g.bjSwitch) g.closeSwitch();
    if (g.auction) g.closeAuction();
    if (g.cascades) g.closeCascades();
    if (g.baccaratRoyal) g.closeBaccaratRoyal();
    if (g.seat) g.leaveSeat();
    this.teleportToRoom('hall');
    this.syncFocusRelease();
    this.syncInputEnabled();
    const after = useGameStore.getState();
    if (after.screen === 'playing' && !after.error && this.active && !isCoarsePointer()) {
      this.inputManager.requestPointerLock();
    }
  }

  /** Phase 28 — cadre la caméra au-dessus d'une table (Hold'em 4-max, etc.). */
  focusTableById(tableId: string): boolean {
    const def = getTable(tableId);
    if (!def) return false;
    const kind = tableCameraKindFor(def.kind);
    if (!kind) return false;
    this.tableCamera.focus({
      kind,
      x: def.position[0],
      z: def.position[1],
      rotationY: def.rotationY,
      view: isTopCameraKind(kind) ? useTableStore.getState().cameraView : 'seat',
      aspect: this.camera.aspect,
    });
    return true;
  }

  /** Phase 28 — rend la caméra normale si aucune table ni machine n'est ouverte. */
  releaseTableFocus(): void {
    if (this.activeTableId === null && this.slotMachineId === null) this.tableCamera.release();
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
    if (useGameStore.getState().seat) useGameStore.getState().leaveSeat();
    this.tableCamera.reset();
    this.player.setPose(x, z, yaw, pitch);
    this.lastZone = null;
    this.updateRoomIndicator();
  }

  /** Temps de construction de la scène (diagnostic). */
  getBuildTimings(): BuildTimings {
    return this.hall.timings;
  }

  /** Diagnostic : maillages d'une salle (nom, matériau, ombre). */
  getRoomDebug(roomId: RoomId): Array<{ name: string; mat: string; cast: boolean }> {
    const group = this.hall.root.getObjectByName(`Room_${roomId}`);
    const out: Array<{ name: string; mat: string; cast: boolean }> = [];
    group?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        const mat = m.material as THREE.Material;
        out.push({ name: m.name, mat: mat?.name || mat?.type, cast: m.castShadow });
      }
    });
    return out;
  }

  /** Budget visuel par zone (Phase 22) : maillages, triangles, lumières, matériaux. */
  getVisualStats(): Record<string, { meshes: number; triangles: number; lights: number; materials: number }> {
    return this.hall.visualStats;
  }

  /** Compteurs de la dernière image rendue (draw calls, triangles, programmes). */
  getRenderStats(): { calls: number; triangles: number; lines: number; points: number; programs: number; geometries: number; textures: number } {
    const info = this.renderer.info;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      lines: info.render.lines,
      points: info.render.points,
      programs: info.programs?.length ?? 0,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
    };
  }

  /** Nombre de constructions par salle : 1 pour chacune (cache). */
  getRoomBuildCounts(): Record<string, number> {
    return this.hall.roomBuildCounts;
  }

  /** État de la caméra de table (diagnostic / tests d'intégration). */
  getCameraState(): { focused: boolean; idle: boolean; blend: number; eyeY: number; fov: number; x: number; z: number } {
    return {
      focused: this.tableCamera.focused,
      idle: this.tableCamera.idle,
      blend: this.tableCamera.blend,
      eyeY: this.camera.position.y,
      fov: this.camera.fov,
      x: this.player.position.x,
      z: this.player.position.y,
    };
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
    // Pré-compile la variante de chaque salle (2 lumières, matériaux propres) :
    // entrer dans une salle ne compile aucun shader et ne crée aucune texture.
    for (const room of ROOM_LIST) {
      this.hall.update(0, 0, room.spawn.x, room.spawn.z);
      this.renderer.compile(this.scene, this.camera);
    }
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
      this.tableCamera.setAspect(this.camera.aspect);
      this.postfx.setSize(width, height);
    });
  };

  private handleVisibility = (): void => {
    // Évite un grand saut de temps au retour sur l'onglet.
    this.lastTime = performance.now();
  };

  /** Phase 43 — repli automatique : qualité faible (sans bloom, ombres ni reflets). */
  private enableCompatMode(): void {
    this.compatMode = true;
    const g = useGameStore.getState();
    if (g.quality !== 'low') g.setAutoQuality('low');
    this.applyQuality('low');
    useProfile.getState().pushToast({
      kind: 'info',
      icon: '🛟',
      text: L(usePolish.getState().lang,
        'Affichage simplifié activé automatiquement pour garder la salle visible.',
        'Simplified display enabled automatically to keep the room visible.'),
    });
  }

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.enableCompatMode();
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.runtimeErrorStreak = 0;
    this.lastFogKey = '';
    this.applyQuality('low');
    this.renderer.shadowMap.needsUpdate = true;
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.unsubscribe();
    this.unsubscribeSlot();
    this.unsubscribeTable();
    this.unsubscribeWallet();
    this.unsubscribeDecor();
    this.unsubscribeBoutique();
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
