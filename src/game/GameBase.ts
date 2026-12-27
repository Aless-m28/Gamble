import * as THREE from 'three';
import { BUILD_PRESET, QUALITY_PRESETS, type QualityLevel, type QualityPreset, type QualityRuntime } from '../config/settings';
import { useWallet } from '../economy/walletStore';
import { CERCLE_MIN_BALANCE, ROOM_LIST, type RoomZone } from '../data/rooms';
import { useSlotStore } from '../slots/slotStore';
import { useTableStore, type TableGameKind } from '../games/tableStore';
import { studRenderState, useStudTableStore, type StudGame } from '../games/stud/studTableStore';
import { cercleRenderState, useCercleTableStore, type CercleGame } from '../games/cercle/cercleTableStore';
import { getTable, tableWorldPose } from '../data/tables';
import { createCasinoEnvironment } from '../three/core/Environment';
import { PostFX } from '../three/core/PostFX';
import { createRenderer } from '../three/core/Renderer';
import { MaterialLibrary } from '../three/materials/MaterialLibrary';
import type { SlotMachine } from '../three/models/SlotMachine';
import { type HallBuild, type Interactable } from '../three/scenes/HallScene';
import { TableCameraRig, isTopCameraKind, tableCameraKindFor } from './camera/tableCamera';
import { setCurrentGame } from './engineBridge';
import { InputManager, isCoarsePointer } from './input/InputManager';
import { zoomFov } from './input/zoom';
import { OnlineAvatars } from '../net/OnlineAvatars';
import { useOnlineStore } from '../net/onlineStore';
import { createAutoQualityState, type AutoQualityState } from './perf/perfLogic';
import { useGameStore, type InteractionPrompt, type SeatKind } from './store';
import { BAR_STOOL_X, BAR_STOOL_ZS, SUNBED_SPOTS } from './seatSpots';
import { totalPot } from '../games/poker';
import { useCareerStore } from '../games/phase20/careerStore';
import { ENCHERES_CHAPTERS_REQUIRED, PRESTIGE_CHAPTERS_REQUIRED, PRESTIGE_LEVEL_REQUIRED, STUDIO_CHAPTERS_REQUIRED, isEncheresUnlocked, isPrestigeUnlocked, isStudioUnlocked } from '../games/phase20/career';
import { L } from '../polish/polish';
import { usePolish } from '../polish/polishStore';
import { audio } from '../audio';
import { initGrandSoirFromUrl } from '../games/phase29/grandSoir';
import { useRankStore } from '../games/phase26/rankStore';
import { isBelvedereUnlocked, BELVEDERE_RANK_REQUIRED } from '../games/phase26/rank';
import { useProfile } from '../progression/profileStore';
import { bankBalance } from '../economy/bank';
import { CollisionSystem } from './systems/CollisionSystem';
import { PlayerController } from './systems/PlayerController';

export const HALL_FOV = 68;

/** Accès Salle Prestige : niveau 5 ou 2 chapitres de carrière terminés. */
initGrandSoirFromUrl(typeof location !== 'undefined' ? location.search : '');

export function belvedereUnlockedNow(): boolean {
  return isBelvedereUnlocked(useRankStore.getState().rank);
}

export function pushBelvedereLockedNotice(): void {
  useProfile.getState().pushToast({
    kind: 'info',
    icon: '🌃',
    text: `Le Belvédère ouvre au rang ${BELVEDERE_RANK_REQUIRED} (votre rang : ${useRankStore.getState().rank}).`,
  });
}

export function prestigeUnlockedNow(): boolean {
  const c = useCareerStore.getState();
  return isPrestigeUnlocked(c.metrics.level, c.completed.length);
}

export function studioUnlockedNow(): boolean {
  return isStudioUnlocked(useCareerStore.getState().completed.length);
}

export function encheresUnlockedNow(): boolean {
  return isEncheresUnlocked(useCareerStore.getState().completed.length);
}

export function pushEncheresLockedNotice(): void {
  const lang = usePolish.getState().lang;
  useProfile.getState().pushToast({
    kind: 'info',
    icon: '🔨',
    text: L(lang,
      `Les Enchères ouvrent après les ${ENCHERES_CHAPTERS_REQUIRED} chapitres des saisons 1 à 5 (${useCareerStore.getState().completed.length}/${ENCHERES_CHAPTERS_REQUIRED}).`,
      `Les Enchères opens after the ${ENCHERES_CHAPTERS_REQUIRED} chapters from seasons 1 to 5 (${useCareerStore.getState().completed.length}/${ENCHERES_CHAPTERS_REQUIRED}).`),
  });
}

export function pushStudioLockedNotice(): void {
  const lang = usePolish.getState().lang;
  useProfile.getState().pushToast({
    kind: 'info',
    icon: '🎬',
    text: L(lang,
      `Le Studio ouvre après les ${STUDIO_CHAPTERS_REQUIRED} chapitres des saisons 1 à 4 (${useCareerStore.getState().completed.length}/${STUDIO_CHAPTERS_REQUIRED}).`,
      `The Studio opens after the ${STUDIO_CHAPTERS_REQUIRED} chapters from seasons 1 to 4 (${useCareerStore.getState().completed.length}/${STUDIO_CHAPTERS_REQUIRED}).`),
  });
}

/** Étape 2 — accès au Cercle : solde minimum de 20 000 RC. */
export function cercleUnlockedNow(): boolean {
  return bankBalance() >= CERCLE_MIN_BALANCE;
}

export function pushCercleLockedNotice(): void {
  const lang = usePolish.getState().lang;
  useProfile.getState().pushToast({
    kind: 'info',
    icon: '🎩',
    text: L(lang,
      `Le Cercle est réservé aux membres : solde minimum ${CERCLE_MIN_BALANCE} RC (votre solde : ${Math.floor(bankBalance())} RC).`,
      `Le Cercle is for members only: minimum balance ${CERCLE_MIN_BALANCE} RC (your balance: ${Math.floor(bankBalance())} RC).`),
  });
}

export function pushPrestigeLockedNotice(): void {
  const lang = usePolish.getState().lang;
  useOnlineStore.getState().pushNotice(
    L(lang,
      `Salle Prestige verrouillée : atteignez le niveau ${PRESTIGE_LEVEL_REQUIRED} ou terminez ${PRESTIGE_CHAPTERS_REQUIRED} chapitres de carrière.`,
      `Prestige Room locked: reach level ${PRESTIGE_LEVEL_REQUIRED} or complete ${PRESTIGE_CHAPTERS_REQUIRED} career chapters.`),
    'info',
  );
}
export const ROULETTE_SPIN_SECONDS = 5.2;

// Laisse le navigateur peindre l'écran de chargement. Le délai de secours évite
// qu'un onglet en arrière-plan (où requestAnimationFrame est suspendu) bloque le démarrage.
export const nextFrame = (): Promise<void> =>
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

export const tempMatrix = new THREE.Matrix4();
export const tempFocus = new THREE.Vector3();

/**
 * Moteur du jeu : assemble le renderer, la scène du hall, le joueur, les entrées,
 * le post-processing et la boucle de rendu. Il gère aussi la caméra de jeu des
 * machines à sous (transition hall ↔ machine et animation des rouleaux).
 */

export abstract class GameBase {
  protected abstract handleEscape(): void;
  protected abstract syncFocusRelease(): void;
  protected abstract updateRoomIndicator(): void;
  protected abstract syncInputEnabled(): void;
  protected readonly renderer: THREE.WebGLRenderer;
  protected readonly scene: THREE.Scene;
  protected readonly camera: THREE.PerspectiveCamera;
  protected readonly inputManager: InputManager;
  protected readonly player: PlayerController;
  protected readonly postfx: PostFX;
  protected readonly materials: MaterialLibrary;
  protected readonly environment: THREE.Texture;
  protected readonly onlineAvatars: OnlineAvatars;
  protected hall!: HallBuild;
  protected collision!: CollisionSystem;
  protected preset: QualityPreset;
  /** Qualité appliquée à la volée (sans reconstruire la scène). */
  protected readonly qualityRuntime: QualityRuntime = { floorReflection: true, reflectionInterval: 2 };
  protected autoState: AutoQualityState = createAutoQualityState();
  protected lastAutoCheck = 0;
  /** Phase 28 — dernière application du cycle jour/nuit et de l'affluence (ms). */
  protected lastLifeCheck = -1e9;
  /** Phase 28 — cache du prompt : aucune allocation ni publication sans changement. */
  protected lastPrompt: InteractionPrompt | null = null;
  protected lastTarget: Interactable | null = null;
  protected promptFrame = 0;
  protected lastCompass = '';
  protected lastFogKey = '';

  protected rafId = 0;
  protected lastTime = 0;
  protected elapsed = 0;
  protected active = false;
  protected disposed = false;
  protected resizeQueued = false;
  /** Phase 43 — repli automatique si le contexte WebGL est perdu ou si le rendu échoue. */
  protected contextLost = false;
  protected compatMode = false;
  protected runtimeErrorStreak = 0;

  protected slotMachineId: string | null = null;
  protected activeTableId: string | null = null;
  /** Salle dont les PNJ sont masqués pendant une partie en vue de table (Phase 36). */
  protected activeTableRoom: string | null = null;
  protected lastZone: RoomZone | null = null;
  /** Phase 38 — pas : distance parcourue cumulée et dernière position du joueur. */
  protected stepAccum = 0;
  protected prevPlayerX = 0;
  protected prevPlayerZ = 12;
  protected lastPrestigeNotice = -99;
  /** Caméra de table : montée 0,6 s au-dessus de la table, retour à la fermeture. */
  protected readonly tableCamera = new TableCameraRig();
  protected winnerTimer: number | null = null;
  protected lastFov = HALL_FOV;
  /** Phase 41 — décalage de zoom caméra (molette / pincement), borné. */
  protected zoomOffset = 0;
  protected readonly hallPos = new THREE.Vector3();
  protected readonly hallQuat = new THREE.Quaternion();
  protected readonly machineQuat = new THREE.Quaternion();

  protected readonly unsubscribe: () => void;
  protected readonly unsubscribeSlot: () => void;
  protected readonly unsubscribeTable: () => void;
  protected unsubscribeStud: () => void = () => {};
  protected unsubscribeCercle: () => void = () => {};
  protected readonly unsubscribeWallet: () => void;
  protected unsubscribeDecor: () => void = () => {};
  protected unsubscribeBoutique: () => void = () => {};
  /** Phase 39 — entrée en Salle Prestige ouverte par un ticket VIP (valable jusqu'à la sortie). */
  protected vipSession = false;

  protected constructor(canvas: HTMLCanvasElement, preset: QualityPreset) {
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
      if (state.phase4 !== prev.phase4 || state.p12 !== prev.p12 || state.astral !== prev.astral || state.fortuneWheel !== prev.fortuneWheel || state.p29 !== prev.p29 || state.bank !== prev.bank || state.quiz !== prev.quiz || state.bjSwitch !== prev.bjSwitch || state.auction !== prev.auction || state.cascades !== prev.cascades || state.baccaratRoyal !== prev.baccaratRoyal || state.stud !== prev.stud || state.cercle !== prev.cercle || state.p41 !== prev.p41) this.syncFocusRelease();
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

    this.unsubscribeStud = useStudTableStore.subscribe((state, prev) => {
      if (state.tableId !== prev.tableId || state.game !== prev.game) {
        this.handleStudChange(state.tableId, state.game);
        if (state.tableId && state.game) this.hall.tableGames.syncStud(studRenderState(state));
        return;
      }
      if (!state.tableId || !state.game) return;
      if (state.roundKey !== prev.roundKey) this.hall.tableGames.shuffle();
      this.hall.tableGames.syncStud(studRenderState(state));
    });

    this.unsubscribeCercle = useCercleTableStore.subscribe((state, prev) => {
      if (state.tableId !== prev.tableId || state.game !== prev.game) {
        this.handleCercleChange(state.tableId, state.game);
        if (state.tableId && state.game) this.hall.tableGames.syncCercle(cercleRenderState(state));
        return;
      }
      if (!state.tableId || !state.game) return;
      if (state.roundKey !== prev.roundKey) this.hall.tableGames.shuffle();
      this.hall.tableGames.syncCercle(cercleRenderState(state));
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
        // Lot 50 — en phase de mise, la table est vide (pas de cartes de la main précédente) ;
        // à chaque nouvelle donne, les anciennes cartes sont retirées puis les nouvelles arrivent.
        this.hall.tableGames.syncBaccarat(state.baPhase === 'betting' ? null : state.baRound, state.baPhase === 'dealing' && prev.baPhase !== 'dealing');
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
  // ============================================================ MACHINES À SOUS
  protected currentMachine(): SlotMachine | null {
    if (!this.slotMachineId) return null;
    return this.hall.machines.find((m) => m.id === this.slotMachineId) ?? null;
  }

  protected handleMachineChange(id: string | null): void {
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
        // Lot 54 — repère monde de la machine (la salle des machines est décalée dans le bâtiment).
        const pose = machine.worldPose();
        this.tableCamera.focus({
          kind: 'machine',
          x: pose.x,
          z: pose.z,
          rotationY: pose.rotationY,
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

  protected beginSpinAnimation(): void {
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

  protected refreshLcd(): void {
    const machine = this.currentMachine();
    if (!machine) return;
    const wallet = useWallet.getState();
    const slot = useSlotStore.getState();
    const win = slot.phase === 'result' && slot.outcome?.machineId === machine.id ? slot.outcome.totalWin : 0;
    // Lot 51 — en démo, l'écran de la machine affiche le solde démo, pas le vrai.
    machine.setDisplay({ balance: bankBalance(), bet: wallet.betPerLine * wallet.activeLines, win });
  }

  // ============================================================ JEUX DE TABLE (Phase 4a)
  /** Phase 48 — Le Stud : entre dans la table 3D (caméra de dessus) ou en sort. */
  protected handleStudChange(tableId: string | null, game: StudGame | null): void {
    if (tableId && game) {
      const def = getTable(tableId);
      if (def) {
        const camKind = tableCameraKindFor(def.kind);
        if (this.activeTableRoom && this.activeTableRoom !== def.room) this.hall.setRoomNpcsHidden(this.activeTableRoom, false);
        this.activeTableRoom = def.room;
        this.hall.setRoomNpcsHidden(def.room, true);
        const pose = tableWorldPose(def);
        if (camKind) {
          this.tableCamera.focus({
            kind: camKind,
            x: pose.x,
            z: pose.z,
            rotationY: pose.rotationY,
            floorY: pose.floorY,
            view: isTopCameraKind(camKind) ? useTableStore.getState().cameraView : 'seat',
            aspect: this.camera.aspect,
            height: window.innerHeight,
          });
        }
        this.tableCamera.setMood('none');
        this.hall.tableGames.enter(tableId, game, pose.x, pose.z, pose.rotationY);
      }
    } else {
      this.hall.tableGames.leave();
      if (this.activeTableRoom) {
        this.hall.setRoomNpcsHidden(this.activeTableRoom, false);
        this.activeTableRoom = null;
      }
      this.syncFocusRelease();
    }
    this.syncInputEnabled();
  }

  /** Étape 2 — Le Cercle : entre dans la table 3D (caméra de dessus) ou en sort. */
  protected handleCercleChange(tableId: string | null, game: CercleGame | null): void {
    if (tableId && game) {
      const def = getTable(tableId);
      if (def) {
        const camKind = tableCameraKindFor(def.kind);
        if (this.activeTableRoom && this.activeTableRoom !== def.room) this.hall.setRoomNpcsHidden(this.activeTableRoom, false);
        this.activeTableRoom = def.room;
        this.hall.setRoomNpcsHidden(def.room, true);
        const pose = tableWorldPose(def);
        if (camKind) {
          this.tableCamera.focus({
            kind: camKind,
            x: pose.x,
            z: pose.z,
            rotationY: pose.rotationY,
            floorY: pose.floorY,
            view: isTopCameraKind(camKind) ? useTableStore.getState().cameraView : 'seat',
            aspect: this.camera.aspect,
            height: window.innerHeight,
          });
        }
        this.tableCamera.setMood('none');
        this.hall.tableGames.enter(tableId, game, pose.x, pose.z, pose.rotationY);
      }
    } else {
      this.hall.tableGames.leave();
      if (this.activeTableRoom) {
        this.hall.setRoomNpcsHidden(this.activeTableRoom, false);
        this.activeTableRoom = null;
      }
      this.syncFocusRelease();
    }
    this.syncInputEnabled();
  }

  protected handleTableChange(tableId: string | null, kind: TableGameKind | null): void {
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
        const pose = tableWorldPose(def);
        if (camKind) {
          this.tableCamera.focus({
            kind: camKind,
            x: pose.x,
            z: pose.z,
            rotationY: pose.rotationY,
            floorY: pose.floorY,
            view: isTopCameraKind(camKind) ? useTableStore.getState().cameraView : 'seat',
            aspect: this.camera.aspect,
            height: window.innerHeight,
          });
        }
        this.hall.tableGames.enter(tableId, kind, pose.x, pose.z, pose.rotationY);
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
      if (kind === 'baccarat') this.hall.tableGames.syncBaccarat(ts.baPhase === 'betting' ? null : ts.baRound);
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
  protected schedulePokerWinnerReturn(complete: boolean): void {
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

  protected beginRouletteSpin(): void {
    const ts = useTableStore.getState();
    if (ts.kind !== 'roulette' || !ts.rouletteResult) return;
    this.tableCamera.setMood('wheel');
    this.hall.tableGames.spinRoulette(ts.rouletteResult.result, ROULETTE_SPIN_SECONDS, () => {
      useTableStore.getState().finishRoulette();
      this.hall.tableGames.clearRouletteChips();
      this.tableCamera.setMood('none');
    });
  }

  protected beginCrapsRoll(): void {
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
  protected handleSeatChange(seat: SeatKind | null, spot: number, prevSeat: SeatKind | null): void {
    const stoolZ = BAR_STOOL_ZS[Math.max(0, Math.min(BAR_STOOL_ZS.length - 1, spot))] ?? 12;
    const sunbed = SUNBED_SPOTS[Math.max(0, Math.min(SUNBED_SPOTS.length - 1, spot))] ?? SUNBED_SPOTS[0]!;
    if (seat === 'bar') {
      this.player.setPose(BAR_STOOL_X, stoolZ, -Math.PI / 2, -0.04);
      if (prevSeat !== 'bar') audio.stool(false);
      this.lastZone = null;
      this.updateRoomIndicator();
    } else if (seat === 'sunbed') {
      // Le joueur s'allonge : on retient sa place debout au pied sud du transat.
      this.player.setPose(sunbed.x, sunbed.z - 1.15, Math.PI, 0);
      if (prevSeat !== 'sunbed') audio.relaxChime();
      this.lastZone = null;
      this.updateRoomIndicator();
    } else if (seat === 'pool') {
      this.player.setPose(76, 12.5, 0, 0);
      if (prevSeat !== 'pool') audio.splash(false);
      this.lastZone = null;
      this.updateRoomIndicator();
    } else if (prevSeat === 'bar') {
      const st = useGameStore.getState();
      const z = BAR_STOOL_ZS[Math.max(0, Math.min(BAR_STOOL_ZS.length - 1, st.seatSpot))] ?? 12;
      this.player.setPose(BAR_STOOL_X - 0.65, z, -Math.PI / 2, 0);
      audio.stool(true);
      this.lastZone = null;
      this.updateRoomIndicator();
    } else if (prevSeat === 'sunbed') {
      const st = useGameStore.getState();
      const sb = SUNBED_SPOTS[Math.max(0, Math.min(SUNBED_SPOTS.length - 1, st.seatSpot))] ?? SUNBED_SPOTS[0]!;
      this.player.setPose(sb.x, sb.z - 1.15, Math.PI, 0);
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
  protected updateSeatCamera(seat: SeatKind, spot: number, relax: boolean): void {
    const t = this.elapsed;
    let fov: number;
    if (seat === 'bar') {
      const z = BAR_STOOL_ZS[Math.max(0, Math.min(BAR_STOOL_ZS.length - 1, spot))] ?? 12;
      const breathe = Math.sin(t * 0.9) * 0.006;
      this.camera.position.set(33.2, 1.3 + breathe, z + Math.sin(t * 0.42) * 0.004);
      // Regard vers le comptoir (+x) : cocktail, barman et pompes à bière dans le champ.
      this.camera.rotation.set(-0.09 + Math.sin(t * 0.6) * 0.004, -Math.PI / 2 + Math.sin(t * 0.3) * 0.012, 0, 'YXZ');
      fov = 64;
    } else if (seat === 'sunbed') {
      // Allongé au bord du bassin : caméra basse, inclinée, regard vers l'eau.
      const sb = SUNBED_SPOTS[Math.max(0, Math.min(SUNBED_SPOTS.length - 1, spot))] ?? SUNBED_SPOTS[0]!;
      const breathe = Math.sin(t * 0.65) * 0.01;
      const tilt = (spot % 2 === 0 ? 1 : -1) * 0.055 + Math.sin(t * 0.5) * 0.012;
      this.camera.position.set(sb.x + Math.sin(t * 0.17) * 0.02, 0.86 + breathe, sb.z + 0.05);
      this.camera.rotation.set(-0.09 + Math.sin(t * 0.4) * 0.018, sb.yaw + Math.sin(t * 0.22) * 0.04, tilt, 'YXZ');
      fov = 68;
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
  protected updateCameraBlend(dt: number): void {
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

  // ============================================================ QUALITÉ / RENDU
  /** Force la recompilation des matériaux (nécessaire quand on active/désactive les ombres). */
  protected markMaterialsForUpdate(): void {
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
  protected precompileVariants(): void {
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
  protected applyQuality(level: QualityLevel): void {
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

  protected handleResize = (): void => {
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
      this.tableCamera.setAspect(this.camera.aspect, height);
      this.postfx.setSize(width, height);
    });
  };

  protected handleVisibility = (): void => {
    // Évite un grand saut de temps au retour sur l'onglet.
    this.lastTime = performance.now();
  };

  /** Phase 43 — repli automatique : qualité faible (sans bloom, ombres ni reflets). */
  protected enableCompatMode(): void {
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

  protected handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.enableCompatMode();
  };

  protected handleContextRestored = (): void => {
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
    this.unsubscribeStud();
    this.unsubscribeCercle();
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
