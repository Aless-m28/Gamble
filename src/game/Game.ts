import * as THREE from 'three';
import { BUILD_PRESET } from '../config/settings';
import { getRoom, getZoneAt, floorHeightAt, ROOM_LIST, roomFloorY, UPPER_Y, type RoomId, type RoomZone } from '../data/rooms';
import { useSlotStore } from '../slots/slotStore';
import { useTableStore } from '../games/tableStore';
import { useStudTableStore } from '../games/stud/studTableStore';
import { useCercleTableStore } from '../games/cercle/cercleTableStore';
import { readTableSession, writeTableSession } from '../games/sessionPersist';
import { getTable, tableWorldPose } from '../data/tables';
import { dayMomentAt } from '../games/phase28/dayNight';
import { preloadModels } from '../three/assets/ModelLibrary';
import { createHallAssembler, type BuildTimings, type HallBuild, type Interactable } from '../three/scenes/HallScene';
import { roomFog } from '../three/scenes/rooms/artDirection';
import { isTopCameraKind, tableCameraKindFor } from './camera/tableCamera';
import { setCurrentGame } from './engineBridge';
import { InputManager, isCoarsePointer } from './input/InputManager';
import { clampZoomOffset } from './input/zoom';
import { eventFogFor } from '../games/phase41/events41';
import { useOnlineStore } from '../net/onlineStore';
import { perf } from './perf/perfMonitor';
import { autoQualityDecision } from './perf/perfLogic';
import { useGameStore } from './store';
import { stepSurfaceFor } from '../audio/settings';
import { useCareerStore } from '../games/phase20/careerStore';
import { L } from '../polish/polish';
import { usePolish } from '../polish/polishStore';
import { audio } from '../audio';
import { nearSlotsFor } from '../audio/phase28/soundscape';
import { promptChanged, reusePrompt } from './phase28/promptCache';
import { isGrandSoir } from '../games/phase29/grandSoir';
import { useFortuneWheelStore } from '../games/fortunewheel/fortuneWheelStore';
import { useTurfRoomStore } from '../games/turf/turfRoomStore';
import { useCabaretStore } from '../games/cabaret/cabaretShow';
import { useDecorStore } from '../games/phase26/decorStore';
import { boutiqueHallState, useShop39Store } from '../games/phase39/shop39Store';
import { isDemoActive } from '../economy/bank';
import { useProfile } from '../progression/profileStore';
import { CollisionSystem } from './systems/CollisionSystem';
import { placedSpawn, placementFor, transformDoor, doorOutwardNormal, transformPointAroundCenter } from '../data/roomPlacement';
import { findInteractable } from './systems/InteractionSystem';
import { GameBase, belvedereUnlockedNow, pushBelvedereLockedNotice, prestigeUnlockedNow, studioUnlockedNow, encheresUnlockedNow, pushEncheresLockedNotice, pushStudioLockedNotice, pushPrestigeLockedNotice, cercleUnlockedNow, pushCercleLockedNotice, nextFrame, tempFocus } from './GameBase';

export class Game extends GameBase {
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
    // Étape 3 : hauteur du sol (escalier, mezzanine, étage) et cabine d'ascenseur.
    this.player.setFloorResolver((x, z, y) => {
      const ev = this.hall.elevator;
      if (ev && ev.isInside(x, z)) return ev.cabinY();
      return floorHeightAt(x, z, y);
    });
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
    // Étape 3 : collisions du niveau courant (rez-de-chaussée ou étage).
    this.collision.setLevel(this.player.y > UPPER_Y * 0.5 ? 1 : 0);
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
    this.hall.update(dt, this.elapsed, this.player.position.x, this.player.position.y, this.player.y);
    // Cabine d'ascenseur en mouvement : le joueur monte avec elle.
    const elev = this.hall.elevator;
    if (elev && elev.isInside(this.player.position.x, this.player.position.y)) {
      if (Math.abs(elev.cabinY() - this.player.y) > 0.001) this.player.setY(elev.cabinY());
    }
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

    // Lot 53 — garde-fou : aucune vue de table ne doit survivre sans table, machine
    // ou panneau de jeu ouvert (retour de table, Échap, fermeture d'overlay…).
    if (this.tableCamera.focused && this.activeTableId === null && this.slotMachineId === null) {
      const uiOpen =
        store.phase4 !== null ||
        store.p12 !== null ||
        store.astral !== null ||
        store.fortuneWheel ||
        store.p29 !== null ||
        store.stud !== null ||
        store.cercle !== null ||
        store.bank ||
        store.quiz ||
        store.bjSwitch ||
        store.auction ||
        store.cascades ||
        store.baccaratRoyal ||
        store.p41 !== null ||
        useOnlineStore.getState().table !== null;
      if (!uiOpen) this.tableCamera.release();
    }
    // Phase 38 — assis au bar ou dans le bassin : caméra posée, le mélange de table est suspendu.
    if (store.seat !== null) this.updateSeatCamera(store.seat, store.seatSpot, store.poolRelax);
    else this.updateCameraBlend(dt);
    // Étape 2 — Le Turf : caméra de poursuite de la tête de course ou vue large des tribunes.
    // Hors de la salle (ou en jeu), la caméra revient automatiquement sur le joueur.
    const turfCam = useTurfRoomStore.getState().cam;
    if (this.getRoomId() !== 'turf' || store.seat !== null || inMachine || inTable) {
      this.turfCamReady = false;
      if (turfCam !== 'player') useTurfRoomStore.getState().setCam('player');
    } else if (turfCam !== 'player') {
      this.updateTurfCamera(dt, turfCam);
    }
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
    if (target.seatSunbed !== undefined) {
      this.inputManager.exitPointerLock();
      useGameStore.getState().sitAtSunbed(target.seatSunbed);
      return;
    }
    // Étape 3 — ascenseur : appel depuis le palier ou trajet depuis la cabine.
    if (target.elevatorAction) {
      this.hall.elevator?.interact(this.player.position.x, this.player.position.y, this.player.y);
      return;
    }
    // Phase 41 — borne du Tournoi Royal en direct (salle des Tournois).
    if (target.p41Action) {
      useGameStore.getState().openP41(target.p41Action);
      this.inputManager.exitPointerLock();
      return;
    }
    // Étape 3 — guichet du Turf : ouvre la fiche de pari (la course continue de tourner).
    if (target.turfAction === 'guichet') {
      this.inputManager.exitPointerLock();
      useTurfRoomStore.getState().openShop();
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
    if (target.studGame) {
      useStudTableStore.getState().enter(target.studGame, target.studTableId ?? '');
      useGameStore.getState().openStud(target.studGame, target.studTableId ?? '');
      this.inputManager.exitPointerLock();
      return;
    }
    if (target.cercleGame) {
      useCercleTableStore.getState().enter(target.cercleGame, target.cercleTableId ?? '');
      useGameStore.getState().openCercle(target.cercleGame, target.cercleTableId ?? '');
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

  // ============================================================ ÉTAPE 2 — CAMÉRAS DU TURF
  private readonly turfCamPos = new THREE.Vector3();
  private readonly turfCamLook = new THREE.Vector3();
  private readonly turfCamAux = new THREE.Vector3();
  private turfCamReady = false;
  /** Étape 2 — session d'accès au Cercle (solde minimum vérifié à l'entrée). */
  private cercleSession = false;
  private lastCercleNotice = -99;

  /** Caméra « suivre la course » (derrière la tête de course) ou « tribunes » (vue large depuis l'est). */
  private updateTurfCamera(dt: number, mode: 'follow' | 'stands'): void {
    const leader = useTurfRoomStore.getState().leader;
    let ex: number;
    let ey: number;
    let ez: number;
    let lx: number;
    let ly: number;
    let lz: number;
    let fov: number;
    if (mode === 'follow' && leader) {
      ex = leader.x - leader.fx * 3.0;
      ey = 1.8;
      ez = leader.z - leader.fz * 3.0;
      lx = leader.x + leader.fx * 2.2;
      ly = 0.7;
      lz = leader.z + leader.fz * 2.2;
      fov = 56;
    } else {
      // Vue des tribunes : plongée fixe sur la piste, cadre entièrement contenu dans la salle
      // (le cône de vue reste sous les murs : rien de la salle voisine n'entre dans le frustum).
      ex = 128.8;
      ey = 5.0;
      ez = -16.2;
      lx = 125.9;
      ly = 0.2;
      lz = -17.6;
      fov = 50;
    }
    if (!this.turfCamReady) {
      this.turfCamPos.set(ex, ey, ez);
      this.turfCamLook.set(lx, ly, lz);
      this.turfCamReady = true;
    } else {
      const k = 1 - Math.exp(-5 * dt);
      this.turfCamPos.lerp(this.turfCamAux.set(ex, ey, ez), k);
      this.turfCamLook.lerp(this.turfCamAux.set(lx, ly, lz), k);
    }
    this.camera.position.copy(this.turfCamPos);
    this.camera.lookAt(this.turfCamLook);
    if (Math.abs(fov - this.lastFov) > 0.01) {
      this.lastFov = fov;
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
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
  protected updateRoomIndicator(): void {
    const level: 0 | 1 = this.player.y > UPPER_Y * 0.5 ? 1 : 0;
    let zone = getZoneAt(this.player.position.x, this.player.position.y, level);
    if (useGameStore.getState().playerFloor !== level) useGameStore.getState().setPlayerFloor(level);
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
      const room = getRoom('belvedere');
      const door = transformDoor(room, placementFor('belvedere'));
      const n = doorOutwardNormal(room.door.side, placementFor('belvedere').rotation);
      this.player.setPose(door.x + n[0] * 1.3, door.z + n[1] * 1.3, Math.atan2(-n[0], -n[1]), 0, UPPER_Y);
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
    // Étape 2 — Le Cercle : solde minimum de 20 000 RC à l'entrée ; la session reste ouverte tant qu'on y est.
    if (zone === 'cercle') {
      if (!this.cercleSession && !cercleUnlockedNow()) {
        const gate = getRoom('cercle').door;
        this.player.setPose(gate.x, 2.2, Math.PI, 0);
        zone = 'corridor';
        if (this.elapsed - this.lastCercleNotice > 4) {
          this.lastCercleNotice = this.elapsed;
          pushCercleLockedNotice();
        }
      } else {
        this.cercleSession = true;
      }
    }
    if (zone !== 'cercle') this.cercleSession = false;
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
        // Lot 54 — repère monde de la machine (la salle des machines est décalée dans le bâtiment).
        const pose = machine.worldPose();
        this.tableCamera.focus({
          kind: 'machine',
          x: pose.x,
          z: pose.z,
          rotationY: pose.rotationY,
        });
        return;
      }
    }
    // Phase 40 : l'identifiant `table-<id>` couvre aussi les tables spéciales (Studio, Enchères, Baccarat Royal, Cascades).
    const tableId = target.gameId ?? target.p29TableId ?? target.studTableId ?? target.cercleTableId ?? (target.id.startsWith('table-') ? target.id.slice('table-'.length) : undefined);
    const def = tableId ? getTable(tableId) : undefined;
    if (def) {
      const kind = tableCameraKindFor(def.kind === 'paigow' ? 'poker' : def.kind === 'cheminfer' ? 'baccarat' : def.kind);
      if (kind) {
        // Phase 37 : vue de dessus par défaut sur les tables jouables (siège en option).
        const pose = tableWorldPose(def);
        this.tableCamera.focus({
          kind,
          x: pose.x,
          z: pose.z,
          rotationY: pose.rotationY,
          floorY: pose.floorY,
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
  protected syncFocusRelease(): void {
    const s = useGameStore.getState();
    const uiOpen = s.phase4 !== null || s.p12 !== null || s.astral !== null || s.fortuneWheel || s.p29 !== null || s.stud !== null || s.cercle !== null || s.bank || s.quiz || s.bjSwitch || s.auction || s.cascades || s.baccaratRoyal || s.p41 !== null;
    if (!s.stud && useStudTableStore.getState().tableId !== null) useStudTableStore.getState().leave();
    if (!s.cercle && useCercleTableStore.getState().tableId !== null) useCercleTableStore.getState().leave();
    if (this.slotMachineId === null && this.activeTableId === null && !uiOpen) this.tableCamera.release();
  }

  // ============================================================ ENTRÉES / PANNEAUX
  protected syncInputEnabled(): void {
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
      !s.stud &&
      !s.cercle &&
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

  /** Lot 32 — point d'entrée public pour le bouton retour Android / navigateur. */
  handleBackButton(): void {
    this.handleEscape();
  }

  protected handleEscape(): void {
    const store = useGameStore.getState();
    if (useTurfRoomStore.getState().shopOpen) {
      useTurfRoomStore.getState().closeShop();
      return;
    }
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
    if (store.p29) {
      store.closeP29();
      return;
    }
    if (store.stud) {
      store.closeStud();
      return;
    }
    if (store.cercle) {
      store.closeCercle();
      useCercleTableStore.getState().leave();
      return;
    }
    if (store.quiz) {
      store.closeQuiz();
      return;
    }
    if (store.bjSwitch) {
      store.closeSwitch();
      return;
    }
    if (store.auction) {
      store.closeAuction();
      return;
    }
    if (store.cascades) {
      store.closeCascades();
      return;
    }
    if (store.baccaratRoyal) {
      store.closeBaccaratRoyal();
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
      // Lot 39 : quitter en cours de main (Échap / retour) garde la sauvegarde
      // sans règlement, remboursement ni abandon, pour « Reprendre ta partie ».
      const snap = readTableSession();
      table.leaveTable({ preserve: true });
      if (snap) writeTableSession(snap);
      return;
    }
    if (useOnlineStore.getState().table) {
      useOnlineStore.getState().leaveTable();
      return;
    }
    if (store.panel !== null) {
      this.closePanelAndResume();
      return;
    }
    if (store.screen !== 'playing') return;
    // Lot 32 : Échap / retour Android ne met plus la pause par surprise ;
    // sans panneau ouvert, on revient au hall (ou on y reste).
    if (store.room && store.room !== 'hall') {
      this.returnToHall();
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
  resetPlayer(preserveSession = false): void {
    useGameStore.getState().leaveSeat();
    useSlotStore.getState().leaveMachine();
    useTableStore.getState().leaveTable(preserveSession ? { preserve: true } : undefined);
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
    if (roomId === 'cercle' && !cercleUnlockedNow()) {
      pushCercleLockedNotice();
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
    const spawn = placedSpawn(getRoom(roomId));
    this.player.setPose(spawn.x, spawn.z, spawn.yaw, 0, roomFloorY(roomId));
    this.lastZone = null;
    this.updateRoomIndicator();
    const fadeMs = 380;
    perf.recordRoomSwitch(prepMs, fadeMs);
    useGameStore.getState().notifyRoomSwitch(prepMs);
  }

  /** Lot 29 — bouton « Aller à la table » : depuis la porte du Stud ou du Cercle,
   *  place le joueur juste devant la table choisie, regard vers elle (prompt immédiat). */
  teleportToTable(tableId: string): void {
    const def = getTable(tableId);
    if (!def) return;
    const room = getRoom(def.room);
    // Côté porte de la salle : sud (z max) ou nord (z min) en repère local.
    const approach = room.door.side === 'south' ? -1 : 1;
    const stand = transformPointAroundCenter(
      room.bounds,
      def.position[0],
      def.position[1] + approach * 2.4,
      placementFor(def.room),
    );
    const center = transformPointAroundCenter(room.bounds, def.position[0], def.position[1], placementFor(def.room));
    const yaw = Math.atan2(-(center.x - stand.x), -(center.z - stand.z));
    this.player.setPose(stand.x, stand.z, yaw, 0, roomFloorY(def.room));
    this.lastZone = null;
    this.updateRoomIndicator();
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
    if (g.stud) g.closeStud();
    if (g.cercle) g.closeCercle();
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
    const pose = tableWorldPose(def);
    this.tableCamera.focus({
      kind,
      x: pose.x,
      z: pose.z,
      rotationY: pose.rotationY,
      floorY: pose.floorY,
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
    return getZoneAt(this.player.position.x, this.player.position.y, this.player.y > UPPER_Y * 0.5 ? 1 : 0);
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

}
