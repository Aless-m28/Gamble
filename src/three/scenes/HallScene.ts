import * as THREE from 'three';
import type { QualityPreset, QualityRuntime } from '../../config/settings';
import { BUILDING, ROOM_LIST, getZoneAt, type RoomId } from '../../data/rooms';
import { decorItem } from '../../games/phase26/decorations';
import { NpcSystem } from '../models/Npc';
import type { SlotMachine } from '../models/SlotMachine';
import { TableGames3D } from '../models/TableGames3D';
import type { AABB } from '../../game/systems/CollisionSystem';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { SceneKit } from './rooms/kit';
import { createNpcDefs } from './rooms/npcDefs';
import { buildRoom } from './rooms/roomBuilders';
import { refreshBoutiqueFelt } from './rooms/propsTables';
import { buildShell } from './rooms/shell';
import { mergeStaticMeshes } from './staticMerge';
import { createDustMotes } from './rooms/roomAtmosphere';
import { RoomBuildCache } from './roomCache';
import type { BuildTimings, HallBuild, Interactable, VisualStats } from './rooms/types';
import { shop39Item } from '../../games/phase39/shop39';
import type { BoutiqueHallState } from '../../games/phase39/shop39Store';
import { buildBoutiqueAvatar, buildBoutiqueHallItem } from './rooms/p39Decor';

export type { BuildTimings, HallBuild, Interactable, TableInfo, VisualStats } from './rooms/types';
export { getZoneAt };

interface RoomGroup {
  id: string;
  group: THREE.Group;
  lights: Array<THREE.PointLight | THREE.SpotLight>;
}

/** Demi-largeur (m) de la fenêtre de salles visibles autour du joueur dans le couloir. */
const CORRIDOR_VIEW_RANGE = 9;

const clock = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * Assembleur de la scène du Royale Casino. La scène est construite UNE seule
 * fois, salle par salle : le chargement peut étaler les étapes sur plusieurs
 * images (aucune image bloquée), puis chaque entrée dans une salle ne fait
 * qu'afficher/masquer le groupe déjà en cache et allumer ses lumières.
 */
export interface HallAssembler {
  /** Construit la coque et le couloir. */
  buildShell(): void;
  /** Construit une salle (une seule fois grâce au cache) et la garde en mémoire. */
  buildRoom(roomId: RoomId): void;
  /** Termine (jeux de table, PNJ, diagnostics, visibilité) et renvoie la scène. */
  finalize(): HallBuild;
  /** Temps mesurés jusqu'ici (ms). */
  timings(): BuildTimings;
}

class HallAssemblerImpl implements HallAssembler {
  private readonly root = new THREE.Group();
  private readonly obstacles: AABB[] = [];
  private readonly interactables: Interactable[] = [];
  private readonly machines: SlotMachine[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly extras: Array<{ dispose(): void }> = [];
  /** Phase 38 — poussière/étincelles par salle (1 Points shader par salle, masqué en faible). */
  private readonly dustMotes: Array<{ roomId: RoomId; points: THREE.Points; material: THREE.ShaderMaterial }> = [];

  private readonly roomGroups: RoomGroup[] = [];
  private readonly roulettes: Array<{ rotor: THREE.Object3D; ball: THREE.Object3D; speed: number; tableId?: string; group?: THREE.Group; wheel?: THREE.Group; radius?: number }> = [];
  private readonly fountains: Array<{ water: THREE.Object3D; jet: THREE.Object3D }> = [];
  private readonly roomAnimations: Array<{ roomId: string; fn: (dt: number, elapsed: number) => void }> = [];
  /** Phase 39 — groupes dynamiques de la boutique (décors, luxe, avatar) par clé logique. */
  private readonly boutiqueEntries = new Map<string, { sig: string; group: THREE.Group }>();
  private readonly roomCache = new RoomBuildCache<RoomGroup>();

  private onRoomBuilt: ((roomId: RoomId) => void) | null = null;
  private shellGroup: THREE.Group | null = null;
  private corridorLights: THREE.PointLight[] = [];
  private reflectorsByZone: SceneKit['reflectorsByZone'] = [];
  private shellMs = 0;
  private finalizeMs = 0;
  private readonly roomsMs: Record<string, number> = {};
  private readonly startTime = clock();
  private readonly mats: MaterialLibrary;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly preset: QualityPreset;
  private readonly runtime: QualityRuntime;

  constructor(mats: MaterialLibrary, renderer: THREE.WebGLRenderer, preset: QualityPreset, runtime: QualityRuntime) {
    this.mats = mats;
    this.renderer = renderer;
    this.preset = preset;
    this.runtime = runtime;
    this.root.name = 'CasinoScene';
  }

  private get shared() {
    return {
      mats: this.mats,
      preset: this.preset,
      obstacles: this.obstacles,
      interactables: this.interactables,
      geos: this.geos,
      extras: this.extras,
    };
  }

  timings(): BuildTimings {
    return {
      shellMs: this.shellMs,
      roomsMs: { ...this.roomsMs },
      finalizeMs: this.finalizeMs,
      totalMs: clock() - this.startTime,
    };
  }

  buildShell(): void {
    if (this.shellGroup) return;
    const t0 = clock();
    const shellGroup = new THREE.Group();
    shellGroup.name = 'Shell';
    this.root.add(shellGroup);
    const shellKit = new SceneKit({ ...this.shared, root: shellGroup, lightBudget: 6 });
    buildShell(shellKit, this.renderer);
    this.corridorLights = shellKit.corridorLights;
    this.reflectorsByZone = shellKit.reflectorsByZone;
    mergeStaticMeshes(shellGroup, this.geos);
    this.shellGroup = shellGroup;
    this.shellMs = clock() - t0;
  }

  buildRoom(roomId: RoomId): void {
    const room = ROOM_LIST.find((r) => r.id === roomId);
    if (!room) return;
    const t0 = clock();
    const fresh = !this.roomCache.has(room.id);
    // Cache : une salle déjà construite est réutilisée telle quelle.
    const built = this.roomCache.getOrBuild(room.id, () => {
      const group = new THREE.Group();
      group.name = `Room_${room.id}`;
      this.root.add(group);
      const kit = new SceneKit({ ...this.shared, root: group, lightBudget: room.id === 'slots' || room.id === 'cabaret' || room.id === 'hall' ? 3 : 2 });
      buildRoom(kit, room);
      // Phase 38 — poussière fine et étincelles en suspension (hors fusion, masquées en faible).
      const dust = createDustMotes(room);
      group.add(dust.points);
      this.geos.push(dust.geometry);
      this.extras.push({ dispose: () => dust.material.dispose() });
      this.dustMotes.push({ roomId: room.id, points: dust.points, material: dust.material });
      for (const fn of kit.animations) this.roomAnimations.push({ roomId: room.id, fn });
      // Fusions : mobilier/décor statiques par matériau, puis parties statiques de chaque machine.
      mergeStaticMeshes(group, this.geos);
      for (const machine of kit.machines) mergeStaticMeshes(machine.group, this.geos);
      this.machines.push(...kit.machines);
      this.roulettes.push(...kit.roulettes);
      this.fountains.push(...kit.fountains);
      return { id: room.id, group, lights: kit.lights };
    });
    if (!this.roomGroups.includes(built)) this.roomGroups.push(built);
    this.roomsMs[room.id] = (this.roomsMs[room.id] ?? 0) + (clock() - t0);
    // Phase 42 : salle construite à la demande après `finalize()` → finalisation tardive.
    if (fresh && this.onRoomBuilt) this.onRoomBuilt(room.id);
  }

  finalize(): HallBuild {
    if (this.finalized) return this.finalized;
    const t0 = clock();
    if (!this.shellGroup) this.buildShell();

    // ---------------------------------------------------------------- JEUX DE TABLE (Phase 4a)
    const tableGames = new TableGames3D(this.roulettes);
    this.root.add(tableGames.group);
    tableGames.findTableRoot = (tableId: string) => {
      let found: THREE.Object3D | null = null;
      this.root.traverse((obj) => {
        if (!found && obj.userData && obj.userData.tableId === tableId) found = obj;
      });
      return found;
    };

    // ---------------------------------------------------------------- PNJ
    const npcKit = new SceneKit({ ...this.shared, root: this.root });
    const npcs = new NpcSystem(npcKit, createNpcDefs());
    // Les PNJ fixes de chaque salle sont dans un conteneur NpcStatic_<salle> :
    // une seule fusion par matériau pour toute la salle (budget de draw calls).
    const npcStaticGroups = this.root.children.filter((child) => child.name.startsWith('NpcStatic_'));
    for (const npcGroup of npcStaticGroups) {
      mergeStaticMeshes(npcGroup, this.geos);
      // Phase 35 — les PNJ des Enchères (8 personnages) ne projettent pas
      // d'ombre : le budget de triangles de la salle reste sous 150 000.
      if (npcGroup.name === 'NpcStatic_encheres') {
        npcGroup.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) m.castShadow = false;
        });
      }
    }

    // ---------------------------------------------------------------- DIAGNOSTIC (maillages par zone)
    const countMeshes = (obj: THREE.Object3D): number => {
      let count = 0;
      obj.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) count += 1;
      });
      return count;
    };
    const meshCounts: Record<string, number> = { shell: countMeshes(this.shellGroup!) };
    for (const r of this.roomGroups) meshCounts[r.id] = countMeshes(r.group);
    const collectVisualStats = (obj: THREE.Object3D): VisualStats => {
      let meshes = 0;
      let triangles = 0;
      let lights = 0;
      const mats = new Set<THREE.Material>();
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if ((o as THREE.Light).isLight) lights += 1;
        if (!m.isMesh) return;
        meshes += 1;
        const geo = m.geometry as THREE.BufferGeometry | undefined;
        if (geo) {
          const count = geo.index ? geo.index.count : (geo.getAttribute('position')?.count ?? 0);
          triangles += Math.floor(count / 3);
        }
        const mat = m.material;
        if (Array.isArray(mat)) for (const x of mat) mats.add(x);
        else if (mat) mats.add(mat);
      });
      return { meshes, triangles, lights, materials: mats.size };
    };
    const visualStats: Record<string, VisualStats> = { shell: collectVisualStats(this.shellGroup!) };
    for (const r of this.roomGroups) visualStats[r.id] = collectVisualStats(r.group);

    const shadowLight = (this.root.getObjectByName('HallShadowSpot') as THREE.SpotLight | null) ?? null;

    // ---------------------------------------------------------------- REFLETS : throttling
    // Le miroir du sol n'est rérendu qu'une frame sur N (`reflectionInterval`) et
    // pas du tout quand la caméra ne bouge pas : l'image précédente reste affichée.
    for (const ref of this.reflectorsByZone) {
      const reflector = ref.object as unknown as {
        onBeforeRender: (r: THREE.WebGLRenderer, s: THREE.Scene, c: THREE.Camera, g: THREE.BufferGeometry, m: THREE.Material, gr: THREE.Group) => void;
      };
      const original = reflector.onBeforeRender.bind(ref.object);
      const lastPos = new THREE.Vector3(Infinity, Infinity, Infinity);
      const lastQuat = new THREE.Quaternion();
      let frame = 0;
      reflector.onBeforeRender = (r, s, c, g, m, gr) => {
        frame += 1;
        const interval = Math.max(1, Math.round(this.runtime.reflectionInterval));
        const cam = c as THREE.PerspectiveCamera;
        const moved = lastPos.distanceToSquared(cam.position) > 1e-7 || Math.abs(lastQuat.dot(cam.quaternion)) < 0.999999;
        if (!moved && frame % interval !== 0) return;
        lastPos.copy(cam.position);
        lastQuat.copy(cam.quaternion);
        original(r, s, c, g, m, gr);
      };
    }

    // ---------------------------------------------------------------- VISIBILITÉ
    const roomGroups = this.roomGroups;
    const corridorLights = this.corridorLights;
    const reflectorsByZone = this.reflectorsByZone;
    const visibleRooms = new Set<string>();
    let lastX = 0;
    let lastZ = 0;
    // Cache de visibilité (Phase 7) : on ne recalcule les groupes et lumières que
    // quand la salle change (ou, dans le couloir, tous les 25 cm).
    let visZone: string | null = null;
    let visX = Infinity;
    let visZ = Infinity;

    /**
     * N'affiche que la salle du joueur (ou, dans le couloir, les salles dont la
     * porte est proche) et n'allume que ses lumières : budget constant, shaders
     * uniformes. Les groupes ne sont jamais reconstruits, seulement masqués/affichés.
     */
    const updateVisibility = (x: number, z: number, force = false) => {
      const zone = getZoneAt(x, z);
      if (!force && zone === visZone && (zone !== 'corridor' || (Math.abs(x - visX) < 0.25 && Math.abs(z - visZ) < 0.25))) {
        lastX = x;
        lastZ = z;
        return;
      }
      lastX = x;
      lastZ = z;
      visZone = zone;
      visX = x;
      visZ = z;
      visibleRooms.clear();
      for (const r of roomGroups) {
        let visible: boolean;
        if (zone === 'corridor') {
          const doorX = ROOM_LIST.find((room) => room.id === r.id)?.door.x ?? 0;
          visible = Math.abs(doorX - x) <= CORRIDOR_VIEW_RANGE;
        } else {
          visible = r.id === zone;
        }
        r.group.visible = visible;
        if (visible) visibleRooms.add(r.id);
        for (const light of r.lights) light.visible = zone === r.id;
      }
      for (const light of corridorLights) light.visible = zone === 'corridor';
      if (zone === 'corridor') {
        for (const room of ROOM_LIST) {
          if (warmed.has(room.id) || Math.abs(room.door.x - x) > CORRIDOR_VIEW_RANGE) continue;
          warmed.add(room.id);
          warmRooms(room.id, false);
        }
      }
      for (const ref of reflectorsByZone) {
        ref.object.visible = this.runtime.floorReflection && zone !== null && ref.zones.includes(zone);
      }
      npcs.setZone(zone);
      // Phase 29 — en qualité faible dans une salle, la coque du couloir n'est pas rendue.
      if (lowQuality && this.shellGroup) this.shellGroup.visible = zone === 'corridor';
    };

    /** Phase 25 : préchauffe les matrices et lumières de la salle et de ses voisines. */
    const warmRooms = (roomId: RoomId, includeNeighbors: boolean): void => {
      const target = ROOM_LIST.find((r) => r.id === roomId);
      if (!target) return;
      const ids = new Set<string>([roomId]);
      if (includeNeighbors) {
        const near = ROOM_LIST.filter((r) => r.id !== roomId && r.door.side === target.door.side)
          .sort((a, b) => Math.abs(a.door.x - target.door.x) - Math.abs(b.door.x - target.door.x))
          .slice(0, 1);
        for (const r of near) ids.add(r.id);
      }
      for (const r of roomGroups) {
        if (!ids.has(r.id)) continue;
        r.group.updateMatrixWorld(true);
        for (const light of r.lights) light.updateMatrixWorld(true);
      }
    };
    const prepareRoom = (roomId: RoomId): number => {
      const t0 = clock();
      warmRooms(roomId, true);
      return clock() - t0;
    };
    // Phase 26 — décoration achetée appliquée salle par salle (2 maillages max,
    // aucune lumière ni collision supplémentaire : budgets intacts).
    const decorations = new Map<string, THREE.Group>();
    const setRoomDecoration = (roomId: RoomId, itemId: string | null): void => {
      const previous = decorations.get(roomId);
      if (previous) {
        previous.parent?.remove(previous);
        decorations.delete(roomId);
      }
      if (!itemId) return;
      const item = decorItem(itemId);
      const target = roomGroups.find((r) => r.id === roomId);
      const room = ROOM_LIST.find((r) => r.id === roomId);
      if (!item || !target || !room) return;
      const group = new THREE.Group();
      group.name = `Decor_${roomId}_${itemId}`;
      const b = room.bounds;
      const cx = (b.minX + b.maxX) / 2;
      const cz = (b.minZ + b.maxZ) / 2;
      const H = BUILDING.roomHeight;
      const makeMat = (color: THREE.ColorRepresentation, emissive: THREE.ColorRepresentation = 0, intensity = 0, roughness = 0.75, metalness = 0.1) => {
        const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity: intensity });
        this.extras.push(m);
        return m;
      };
      const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0) => {
        this.geos.push(geo);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        mesh.rotation.set(rx, ry, 0);
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        group.add(mesh);
      };
      if (item.category === 'tapis') {
        const main = makeMat(item.color, 0, 0, 0.96);
        const accent = makeMat(item.accent, item.accent, 0.35, 0.5, 0.5);
        addMesh(new THREE.BoxGeometry(5.6, 0.02, 8.2), main, cx, 0.055, cz);
        addMesh(new THREE.BoxGeometry(4.6, 0.022, 1.9), accent, cx, 0.062, cz);
      } else if (item.category === 'luminaire') {
        const ring = makeMat(item.accent, item.accent, 0.7, 0.3, 0.85);
        const bulb = makeMat(item.color, item.color, 1.3, 0.35, 0);
        addMesh(new THREE.TorusGeometry(1.25, 0.055, 8, 28), ring, cx, H - 1.85, cz, Math.PI / 2, 0);
        addMesh(new THREE.SphereGeometry(0.26, 12, 10), bulb, cx, H - 2.05, cz);
      } else if (item.category === 'tableau') {
        const frame = makeMat(item.accent, item.accent, 0.25, 0.35, 0.7);
        const canvas = makeMat(item.color, item.color, 0.4, 0.7, 0);
        addMesh(new THREE.BoxGeometry(2.6, 1.7, 0.1), frame, cx, 3.25, b.minZ + 0.32);
        addMesh(new THREE.BoxGeometry(2.2, 1.3, 0.04), canvas, cx, 3.25, b.minZ + 0.39);
      } else {
        const pot = makeMat(item.accent, 0, 0, 0.55, 0.45);
        const leaf = makeMat(item.color, item.color, 0.15, 0.9, 0);
        const px = b.minX + 1.3;
        const pz = b.maxZ - 2.1;
        addMesh(new THREE.CylinderGeometry(0.26, 0.2, 0.5, 12), pot, px, 0.25, pz);
        addMesh(new THREE.ConeGeometry(0.62, 1.75, 10), leaf, px, 1.35, pz);
      }
      target.group.add(group);
      decorations.set(roomId, group);
    };
    // Phase 25 : dans le couloir, la salle la plus proche se prépare à l'avance.
    const warmed = new Set<string>();

    let hiddenNpcRoom: string | null = null;
    const setQuality = (next: QualityRuntime) => {
      this.runtime.floorReflection = next.floorReflection;
      this.runtime.reflectionInterval = next.reflectionInterval;
      // Phase 29 — mode faible : masque les PNJ et les guirlandes pour rester sous 60 draw calls.
      const low = !next.floorReflection && next.reflectionInterval >= 8;
      lowQuality = low;
      // Phase 32 : en qualité faible, masque les détails marqués (cadres, palmiers, statues,
      // lustres secondaires) pour rester sous 60 draw calls dans le hall.
      for (const r of roomGroups) {
        r.group.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mat = mesh.material as THREE.Material | undefined;
          if (mat && !Array.isArray(mat) && mat.userData && mat.userData.p32LowHide) mesh.visible = !low;
        });
      }
      for (const d of this.dustMotes) d.points.visible = !low;
      for (const g of npcStaticGroups) g.visible = !low && g.name !== `NpcStatic_${hiddenNpcRoom}`;
      if (low) npcs.setCrowd(0);
      if (low) garland.visible = false;
      if (this.shellGroup) this.shellGroup.visible = !low || getZoneAt(lastX, lastZ) === 'corridor';
      updateVisibility(lastX, lastZ, true);
    };

    let nightFactor = 0;
    let lowQuality = false;
    const roomLightBase: Array<{ light: THREE.PointLight | THREE.SpotLight; base: number }> = [];
    for (const r of roomGroups) for (const light of r.lights) roomLightBase.push({ light, base: light.intensity });
    const setDayNight = (darkness: number): void => {
      const d = Math.max(0, Math.min(1, Number.isFinite(darkness) ? darkness : 0));
      if (Math.abs(d - nightFactor) < 0.005) return;
      nightFactor = d;
      const gain = 1 + d * 0.35;
      for (const entry of roomLightBase) entry.light.intensity = entry.base * gain;
    };
    // Phase 29 — LE GRAND SOIR : guirlandes lumineuses visibles seulement pendant l'événement.
    const garland = new THREE.Group();
    garland.name = 'GrandSoirGarland';
    garland.visible = false;
    const gColors = [0xff7ab8, 0xffd166, 0x6ee7d8, 0xc4b5fd];
    const bulbGeo = new THREE.SphereGeometry(0.12, 8, 6);
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: gColors[i % gColors.length]! });
      const bulb = new THREE.Mesh(bulbGeo, mat);
      bulb.position.set(-36 + i * 4.6, i % 2 === 0 ? 4.0 : 3.6, 0);
      if (i % 3 === 0) bulb.position.set(-12 + (i % 9) * 3, 5.6, 12 + (i % 4) * 1.8);
      garland.add(bulb);
    }
    this.root.add(garland);
    const setGrandSoir = (active: boolean): void => { garland.visible = active; };
    const setCrowd = (factor: number): void => npcs.setCrowd(factor);
    const nodDealers = (kind: 'win' | 'lose' | 'push'): void => npcs.nodDealers(kind);
    // Phase 36 : en vue de table, les PNJ de la salle sont masqués pour dégager le siège du joueur.
    const setRoomNpcsHidden = (room: string, hidden: boolean): void => {
      hiddenNpcRoom = hidden ? room : hiddenNpcRoom === room ? null : hiddenNpcRoom;
      for (const g of npcStaticGroups) {
        if (g.name === `NpcStatic_${room}`) g.visible = hidden ? false : !lowQuality;
      }
    };

    const update = (dt: number, elapsed: number, playerX?: number, playerZ?: number) => {
      if (playerX !== undefined && playerZ !== undefined) updateVisibility(playerX, playerZ);
      for (const m of this.machines) m.update(dt, elapsed);
      // Roues de roulette : le rotor tourne, la bille orbite en sens inverse.
      // La roulette de la table active est pilotée par TableGames3D (jeu en cours).
      for (let i = 0; i < this.roulettes.length; i++) {
        const r = this.roulettes[i]!;
        if (tableGames.handlesRoulette(r.tableId)) continue;
        r.rotor.rotation.y += dt * r.speed * (i % 2 === 0 ? 1 : -1);
        const a = elapsed * (1.7 + i * 0.2);
        const orbit = (r.radius ?? 0.56) * 0.9;
        r.ball.position.set(Math.cos(a) * orbit, 0.24, Math.sin(a) * orbit);
      }
      tableGames.update(dt);
      // Animations propres aux salles (Phase 13 : roue astrale, rouleaux en cascade, dés du Kraken).
      for (const anim of this.roomAnimations) {
        if (visibleRooms.has(anim.roomId)) anim.fn(dt, elapsed);
      }
      // Fontaine : le jet pulse et l'eau ondule (seulement si l'espace social est visible).
      for (let i = 0; i < this.fountains.length; i++) {
        const f = this.fountains[i]!;
        const pulse = 0.92 + Math.sin(elapsed * 2.2 + i) * 0.08;
        f.jet.scale.y = pulse;
        f.water.position.y = 0.58 + Math.sin(elapsed * 1.6 + i) * 0.012;
      }
      // Lumières du couloir : légère respiration.
      if (corridorLights[0]?.visible) {
        corridorLights.forEach((l, i) => {
          l.intensity = 5.4 * (1 + nightFactor * 0.35) + Math.sin(elapsed * 1.1 + i * 1.5) * 0.45;
        });
      }
      // Phase 38 — poussière/étincelles : seul le temps du shader avance, pour les salles visibles.
      for (const d of this.dustMotes) {
        if (d.points.visible && visibleRooms.has(d.roomId)) d.material.uniforms.uTime!.value = elapsed;
      }
      npcs.update(dt, elapsed);
    };

    const dispose = () => {
      tableGames.dispose();
      for (const m of this.machines) m.dispose();
      for (const e of this.extras) e.dispose();
      for (const g of this.geos) g.dispose();
      this.root.clear();
    };

    // Phase 39 — boutique : décors du hall et des salles, avatar équipé et pièces de luxe.
    const setBoutiqueDecor = (state: BoutiqueHallState | null): void => {
      interface Want { roomId: string; kind: 'decor' | 'luxe' | 'avatar'; itemId: string; sig: string }
      const desired = new Map<string, Want>();
      if (state) {
        for (const [key, itemId] of Object.entries(state.decor)) {
          const roomId = key.split(':')[0] ?? 'hall';
          desired.set(key, { roomId, kind: 'decor', itemId, sig: `${roomId}|decor|${itemId}` });
        }
        for (const itemId of state.luxe) {
          const roomId = shop39Item(itemId)?.luxe?.room ?? 'hall';
          desired.set(`luxe:${itemId}`, { roomId, kind: 'luxe', itemId, sig: `${roomId}|luxe|${itemId}` });
        }
        const a = state.avatar;
        const avatarSig = [a.tenue, a.chapeau ?? '', a.lunettes ?? '', a.montre ?? '', a.bijou ?? ''].join('|');
        desired.set('avatar', { roomId: 'hall', kind: 'avatar', itemId: a.tenue, sig: `avatar|${avatarSig}` });
      }
      for (const [key, entry] of [...this.boutiqueEntries]) {
        if (!desired.has(key) || desired.get(key)!.sig !== entry.sig) {
          entry.group.parent?.remove(entry.group);
          this.boutiqueEntries.delete(key);
        }
      }
      for (const [key, want] of desired) {
        if (this.boutiqueEntries.has(key)) continue;
        const target = roomGroups.find((r) => r.id === want.roomId);
        if (!target) continue;
        const built = want.kind === 'avatar' ? buildBoutiqueAvatar(state!.avatar) : buildBoutiqueHallItem(want.itemId);
        if (!built) continue;
        built.group.name = `Boutique_${key}`;
        for (const m of built.materials) this.extras.push(m);
        for (const g of built.geos) this.extras.push(g);
        if (built.merge) mergeStaticMeshes(built.group, this.geos);
        target.group.add(built.group);
        this.boutiqueEntries.set(key, { sig: want.sig, group: built.group });
      }
    };
    const refreshTableLook = (): void => {
      tableGames.refreshBoutiqueLook();
      refreshBoutiqueFelt();
    };

    // Première application : la salle d'apparition (hall) est filtrée dès la construction.
    updateVisibility(0, 12, true);

    const roomBuildCounts: Record<string, number> = {};
    for (const room of ROOM_LIST) roomBuildCounts[room.id] = this.roomCache.buildCount(room.id);

    // Phase 42 — finalisation d'une salle construite tardivement (GLB chargés à l'ouverture) :
    // lumières (jour/nuit), détails masqués en qualité faible, poussière, statistiques et visibilité.
    this.onRoomBuilt = (roomId: RoomId) => {
      const r = roomGroups.find((x) => x.id === roomId);
      if (!r) return;
      for (const light of r.lights) {
        roomLightBase.push({ light, base: light.intensity });
        if (nightFactor > 0.005) light.intensity = light.intensity * (1 + nightFactor * 0.35);
      }
      r.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mat = mesh.material as THREE.Material | undefined;
        if (mat && !Array.isArray(mat) && mat.userData && mat.userData.p32LowHide) mesh.visible = !lowQuality;
      });
      for (const d of this.dustMotes) if (d.roomId === roomId) d.points.visible = !lowQuality;
      meshCounts[roomId] = countMeshes(r.group);
      visualStats[roomId] = collectVisualStats(r.group);
      roomBuildCounts[roomId] = this.roomCache.buildCount(roomId);
      if (lowQuality) npcs.setCrowd(0);
      updateVisibility(lastX, lastZ, true);
    };

    this.finalizeMs = clock() - t0;
    const timings: BuildTimings = {
      shellMs: this.shellMs,
      roomsMs: { ...this.roomsMs },
      finalizeMs: this.finalizeMs,
      totalMs: clock() - this.startTime,
    };

    this.finalized = {
      root: this.root,
      obstacles: this.obstacles,
      interactables: this.interactables,
      machines: this.machines,
      tableGames,
      roulettes: this.roulettes,
      shadowLight,
      meshCounts,
      visualStats,
      timings,
      roomBuildCounts,
      prepareRoom,
      buildRoom: (roomId: RoomId) => this.buildRoom(roomId),
      hasRoom: (roomId: RoomId) => this.roomCache.has(roomId),
      setRoomDecoration,
      setBoutiqueDecor,
      refreshTableLook,
      setQuality,
      setDayNight,
      setGrandSoir,
      setCrowd,
      nodDealers,
      setRoomNpcsHidden,
      update,
      dispose,
    };
    return this.finalized;
  }

  private finalized: HallBuild | null = null;
}

/** Crée un assembleur : construire la coque, les salles puis finaliser. */
export function createHallAssembler(
  mats: MaterialLibrary,
  renderer: THREE.WebGLRenderer,
  preset: QualityPreset,
  runtime: QualityRuntime,
): HallAssembler {
  return new HallAssemblerImpl(mats, renderer, preset, runtime);
}

/**
 * Construit toute la scène en une fois (tests, outils). En jeu, `Game.create`
 * utilise l'assembleur pour étaler la construction sur plusieurs images.
 */
export function buildHall(
  mats: MaterialLibrary,
  renderer: THREE.WebGLRenderer,
  preset: QualityPreset,
  runtime: QualityRuntime,
): HallBuild {
  const assembler = createHallAssembler(mats, renderer, preset, runtime);
  assembler.buildShell();
  for (const room of ROOM_LIST) assembler.buildRoom(room.id);
  return assembler.finalize();
}
