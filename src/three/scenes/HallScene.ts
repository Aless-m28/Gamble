import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityPreset, QualityRuntime } from '../../config/settings';
import { BUILDING, ROOM_LIST, UPPER_Y, UPPER_CORRIDOR_RECTS, MEZZANINE, getZoneAt, type RoomId } from '../../data/rooms';
import { isUpperRoom, placementFor, roomFloorY, roomLevel, transformDoor, transformObstacles } from '../../data/roomPlacement';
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
import { tagLowDetail } from './rooms/p32Decor';
import { mergeStaticMeshes } from './staticMerge';
import { createDustMotes } from './rooms/roomAtmosphere';
import { RoomBuildCache } from './roomCache';
import type { BuildTimings, HallBuild, Interactable, VisualStats } from './rooms/types';
import type { ElevatorApi } from './rooms/upperShell';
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
const CORRIDOR_VIEW_RANGE = 9;
const clock = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
export interface HallAssembler {
buildShell(): void;
buildRoom(roomId: RoomId): void;
finalize(): HallBuild;
timings(): BuildTimings;
}
function mergeNamedMeshes(root: THREE.Group, names: string[], geos: THREE.BufferGeometry[]): void {
const targets: THREE.Mesh[] = [];
root.updateMatrixWorld(true);
root.traverse((o) => {
const m = o as THREE.Mesh;
if (m.isMesh && names.includes(m.name)) targets.push(m);
});
if (targets.length < 2) return;
const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
for (const m of targets) {
const mat = m.material;
const geo = m.geometry as THREE.BufferGeometry;
const matrix = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
const push = (g: THREE.BufferGeometry, material: THREE.Material) => {
const ng = g.index ? g.toNonIndexed() : g.clone();
for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') ng.deleteAttribute(k);
if (!ng.attributes.normal) ng.computeVertexNormals();
if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.getAttribute('position').count * 2), 2));
ng.morphAttributes = {}; ng.clearGroups(); ng.applyMatrix4(matrix);
let l = buckets.get(material); if (!l) { l = []; buckets.set(material, l); } l.push(ng);
};
if (Array.isArray(mat)) {
const idx = geo.index;
if (!idx) continue;
for (let gi = 0; gi < geo.groups.length; gi++) {
const gr = geo.groups[gi]!; const material = mat[gr.materialIndex ?? gi]; if (!material) continue;
const sub = new THREE.BufferGeometry();
for (const k of ['position', 'normal', 'uv'] as const) { const a = geo.getAttribute(k); if (!a) continue; const out = new Float32Array(gr.count * a.itemSize); for (let j = 0; j < gr.count; j++) { const vi = idx.getX(gr.start + j); const src = a.array as ArrayLike<number>;
for (let c = 0; c < a.itemSize; c++) out[j * a.itemSize + c] = src[vi * a.itemSize + c]!; } sub.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize)); }
push(sub, material);
}
} else if (mat) push(geo, mat as THREE.Material);
}
for (const [material, list] of buckets) {
if (list.length === 0) continue;
const merged = list.length === 1 ? list[0]! : mergeGeometries(list, false);
if (!merged) continue;
if (list.length > 1) for (const g of list) g.dispose();
const mesh = new THREE.Mesh(merged, material);
mesh.name = names[0]!; mesh.userData.dynamic = true; mesh.receiveShadow = true;
let decor = root.getObjectByName(`StaticTableDecor_${names[0]}`) as THREE.Group | undefined;
if (!decor) { decor = new THREE.Group(); decor.name = `StaticTableDecor_${names[0]}`; root.add(decor); }
decor.add(mesh); geos.push(merged);
}
for (const m of targets) m.parent?.remove(m);
}
class HallAssemblerImpl implements HallAssembler {
private readonly root = new THREE.Group();
private readonly obstacles: AABB[] = [];
private readonly interactables: Interactable[] = [];
private readonly machines: SlotMachine[] = [];
private readonly geos: THREE.BufferGeometry[] = [];
private readonly extras: Array<{ dispose(): void }> = [];
private readonly dustMotes: Array<{ roomId: RoomId; points: THREE.Points; material: THREE.ShaderMaterial }> = [];
private readonly roomGroups: RoomGroup[] = [];
private readonly roulettes: Array<{ rotor: THREE.Object3D; ball: THREE.Object3D; speed: number; tableId?: string; group?: THREE.Group; wheel?: THREE.Group; radius?: number }> = [];
private readonly fountains: Array<{ water: THREE.Object3D; jet: THREE.Object3D }> = [];
private readonly roomAnimations: Array<{ roomId: string; fn: (dt: number, elapsed: number) => void }> = [];
private readonly boutiqueEntries = new Map<string, { sig: string; group: THREE.Group }>();
private readonly roomCache = new RoomBuildCache<RoomGroup>();
private shellGroup: THREE.Group | null = null;
private upperGroup: THREE.Group | null = null;
private mezzanineGroup: THREE.Group | null = null;
private elevator: ElevatorApi | null = null;
private exteriorGroup: THREE.Group | null = null;
private roomShells: Array<{ id: string; group: THREE.Group }> = [];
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
this.mats = mats; this.renderer = renderer; this.preset = preset; this.runtime = runtime; this.root.name = 'CasinoScene';
}
private get shared() { return { mats: this.mats, preset: this.preset, obstacles: this.obstacles, interactables: this.interactables, geos: this.geos, extras: this.extras }; }
timings(): BuildTimings { return { shellMs: this.shellMs, roomsMs: { ...this.roomsMs }, finalizeMs: this.finalizeMs, totalMs: clock() - this.startTime }; }
buildShell(): void {
if (this.shellGroup) return;
const t0 = clock(); const shellGroup = new THREE.Group(); shellGroup.name = 'Shell'; this.root.add(shellGroup);
const shellKit = new SceneKit({ ...this.shared, root: shellGroup, lightBudget: 6 });
buildShell(shellKit, this.renderer);
this.corridorLights = shellKit.corridorLights; this.reflectorsByZone = shellKit.reflectorsByZone;
this.roomShells = shellKit.roomShells;
this.elevator = shellKit.elevator;
// Étape 3 : les groupes dynamiques de l'étage restent séparés pour la visibilité par niveau.
for (const name of ['Mezzanine', 'UpperComplex']) {
  const g = shellGroup.getObjectByName(name) as THREE.Group | undefined;
  if (!g) continue;
  shellGroup.remove(g);
  this.root.add(g);
  mergeStaticMeshes(g, this.geos);
  if (name === 'Mezzanine') this.mezzanineGroup = g; else this.upperGroup = g;
}
const exterior = shellGroup.getObjectByName('CasinoExterior') as THREE.Group | undefined;
if (exterior) { this.root.add(exterior); mergeStaticMeshes(exterior, this.geos); this.exteriorGroup = exterior; }
mergeStaticMeshes(shellGroup, this.geos); this.shellGroup = shellGroup; this.shellMs = clock() - t0;
}
buildRoom(roomId: RoomId): void {
const room = ROOM_LIST.find((r) => r.id === roomId); if (!room) return;
const t0 = clock();
const built = this.roomCache.getOrBuild(room.id, () => {
const group = new THREE.Group(); group.name = `Room_${room.id}`; this.root.add(group);
const kit = new SceneKit({ ...this.shared, root: group, lightBudget: room.id === 'slots' || room.id === 'cabaret' || room.id === 'hall' ? 3 : 2 });
const obstacleStart = this.obstacles.length;
buildRoom(kit, room);
// Étape 2 : la salle est construite dans son repère local, puis placée dans le
// bâtiment (rotation autour de son centre + translation). Ses collisions suivent.
const placement = placementFor(room.id);
{
  const own = this.obstacles.slice(obstacleStart);
  if (placement.rotation !== 0 || placement.x !== 0 || placement.z !== 0) {
    const moved = transformObstacles(own, room.bounds, placement);
    for (let i = 0; i < moved.length; i++) this.obstacles[obstacleStart + i] = moved[i]!;
    const cx = (room.bounds.minX + room.bounds.maxX) / 2;
    const cz = (room.bounds.minZ + room.bounds.maxZ) / 2;
    const rad = (placement.rotation * Math.PI) / 180;
    const c = Math.round(Math.cos(rad) * 1e12) / 1e12;
    const s = Math.round(Math.sin(rad) * 1e12) / 1e12;
    group.rotation.y = rad;
    group.position.set(cx + placement.x - (cx * c + cz * s), 0, cz + placement.z - (-cx * s + cz * c));
  }
}
// Niveau de la salle : ses obstacles ne bloquent que sur son étage.
for (let i = obstacleStart; i < this.obstacles.length; i++) this.obstacles[i]!.level = roomLevel(room.id);
group.position.y = roomFloorY(room.id);
if (room.id === 'craps' || room.id === 'roulette' || room.id === 'hall' || room.id === 'blackjack') {
const doomed: THREE.Object3D[] = []; let lustres = 0; let colonnes = 0; let statues = 0; let pendants = 0;
group.traverse((o) => {
const n = o.name;
if (room.id === 'craps') {
if (n === 'p33_colonne' || n === 'p33_palmier' || n === 'planter' || n === 'planter_b') doomed.push(o);
else if (n === 'p33_lustre') { if (lustres >= 1) doomed.push(o); else lustres += 1; }
} else if (room.id === 'roulette') {
if (n === 'p33_colonne') { if (colonnes >= 2) doomed.push(o); else colonnes += 1; }
} else if (room.id === 'hall') {
if (n === 'statue' || n === 'statue_b') { if (statues >= 1) doomed.push(o); else statues += 1; }
} else if (room.id === 'blackjack') {
if (n === 'planter' || n === 'planter_b') doomed.push(o);
else if ((n === 'pendant_lamp' || n === 'pendant_lamp_b') && pendants === 0) { doomed.push(o); pendants += 1; }
}
});
for (const o of doomed) o.parent?.remove(o);
}
if (room.id === 'craps') {
const b = room.bounds;
for (const [px, pz] of [[b.minX + 1.15, b.minZ + 2.0], [b.maxX - 1.15, b.minZ + 2.0], [b.minX + 1.15, b.maxZ - 2.6], [b.maxX - 1.15, b.maxZ - 2.6]]) {
const g = kit.group(px, 0, pz);
kit.box(0.92, 0.2, 0.92, kit.mats.blackMarble, 0, 0.1, 0, { parent: g });
kit.cylinder(0.34, 0.38, 3.6, kit.mats.blackMarble, 0, 2.0, 0, { seg: 10, parent: g });
kit.cylinder(0.46, 0.34, 0.3, kit.mats.gold, 0, 3.9, 0, { seg: 10, parent: g });
}
const leaf = kit.mat({ color: 0x1f7a4a, roughness: 0.75, metalness: 0 });
for (const [px, pz] of [[b.minX + 0.85, b.maxZ - 1.2], [b.maxX - 0.85, b.maxZ - 1.2]]) {
const g = kit.group(px, 0, pz);
kit.cylinder(0.26, 0.32, 0.5, kit.mats.whiteMarble, 0, 0.25, 0, { seg: 10, parent: g });
kit.cylinder(0.09, 0.13, 1.9, kit.mats.wood, 0, 1.4, 0, { seg: 8, parent: g });
kit.sphere(0.5, leaf, 0, 2.6, 0, { seg: 8, parent: g });
}
}
{
const lightsOut: THREE.Object3D[] = []; const spots: THREE.Vector3[] = [];
group.traverse((o) => { if (o.name === 'P32Chandelier') { spots.push(o.getWorldPosition(new THREE.Vector3())); lightsOut.push(o); } });
for (const o of lightsOut) o.parent?.remove(o);
for (const p of spots) {
const g = kit.group(p.x, p.y, p.z);
kit.cylinder(0.03, 0.03, 1.8, kit.mats.gold, 0, 1.0, 0, { seg: 6, parent: g, cast: false });
for (let t = 0; t < 2; t++) {
const r = 1.05 - t * 0.34;
kit.torus(r, 0.045, kit.mats.gold, 0, -t * 0.5, 0, { seg: 14, rotX: Math.PI / 2, parent: g, cast: false });
for (let i = 0; i < 6; i++) {
const a = (i / 6) * Math.PI * 2;
kit.sphere(0.075, kit.mats.warmGlow, Math.cos(a) * r, -t * 0.5 + 0.22, Math.sin(a) * r, { seg: 6, parent: g, cast: false });
}
}
}
}
if (room.id === 'roulette' || room.id === 'blackjack' || room.id === 'craps' || room.id === 'slots') {
const lowNames = /^(P32Chandelier|pendant_lamp|pendant_lamp_b|planter|planter_b|armchair|armchair_b|statue|statue_b|column|column_b|p33_)/;
const roots: THREE.Object3D[] = [];
group.traverse((o) => { if (lowNames.test(o.name)) roots.push(o); });
for (const o of roots) tagLowDetail(kit, o);
}
const dust = createDustMotes(room);
group.add(dust.points); this.geos.push(dust.geometry);
this.extras.push({ dispose: () => dust.material.dispose() });
this.dustMotes.push({ roomId: room.id, points: dust.points, material: dust.material });
for (const fn of kit.animations) this.roomAnimations.push({ roomId: room.id, fn });
if (room.id === 'roulette') {
let shared: THREE.Material | null = null;
const rep: THREE.Mesh[] = [];
group.traverse((o) => {
const m = o as THREE.Mesh;
if (!m.isMesh || Array.isArray(m.material)) return;
const mat = m.material as THREE.MeshPhysicalMaterial;
if (mat.isMeshPhysicalMaterial && mat.clearcoat === 0.3 && mat.map && !m.userData.dynamic) rep.push(m);
});
for (const m of rep) {
const mat = m.material as THREE.Material;
if (!shared) shared = mat;
else if (mat !== shared) m.material = shared;
}
}
// La coque de la salle (sol, plafond, caissons) est rattachée à son groupe :
// elle suit sa visibilité et fusionne avec les matériaux de la salle.
const shellPart = this.roomShells.find((s) => s.id === room.id);
if (shellPart && shellPart.group.parent !== group) group.add(shellPart.group);
mergeStaticMeshes(group, this.geos);
// Étape 7 : PNJ statiques de table fusionnés par table (masqués quand on s'assoit).
const staticNpcGroups: THREE.Group[] = [];
group.traverse((o) => { if (o.name === 'StaticTableNpcs') staticNpcGroups.push(o as THREE.Group); });
for (const npcGroup of staticNpcGroups) mergeStaticMeshes(npcGroup, this.geos);
// Étape 4 — budget de l'angle le plus chargé du hall : les décors fondus de la salle
// ne repassent plus dans la passe d'ombre (la coque, la mezzanine et les autres salles
// conservent leurs ombres douces ; le hall garde les ombres de la coque et de l'étage).
if (room.id === 'hall') group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = false; });
for (const machine of kit.machines) mergeStaticMeshes(machine.group, this.geos);
if (room.id === 'blackjack') mergeNamedMeshes(group, ['static-card'], this.geos);
if (room.id === 'craps') mergeNamedMeshes(group, ['static-die'], this.geos);
this.machines.push(...kit.machines); this.roulettes.push(...kit.roulettes); this.fountains.push(...kit.fountains);
return { id: room.id, group, lights: kit.lights };
});
if (!this.roomGroups.includes(built)) this.roomGroups.push(built);
this.roomsMs[room.id] = (this.roomsMs[room.id] ?? 0) + (clock() - t0);
}
finalize(): HallBuild {
if (this.finalized) return this.finalized;
const t0 = clock(); if (!this.shellGroup) this.buildShell();
const tableGames = new TableGames3D(this.roulettes); this.root.add(tableGames.group);
// Lumière ambiante globale (hors coque) : les salles restent éclairées même sans ombres.
const ambient = new THREE.HemisphereLight(0xfff1e0, 0x2e252b, 0.62);
ambient.name = 'CasinoAmbient';
this.root.add(ambient);
const baseEnter = tableGames.enter.bind(tableGames);
const baseLeave = tableGames.leave.bind(tableGames);
let hiddenTableDecor: THREE.Object3D[] = [];
tableGames.enter = (tableId, kind, x, z, rotY) => {
baseEnter(tableId, kind, x, z, rotY);
const tableRoot = tableGames.findTableRoot(tableId);
if (tableRoot) {
tableRoot.traverse((o) => { if (o.name === 'StaticTableNpcs' && o.visible) { o.visible = false; hiddenTableDecor.push(o); } });
}
const roomRoot = tableRoot?.parent;
if (roomRoot) {
roomRoot.traverse((o) => { if (o.name.startsWith('StaticTableDecor_') && o.visible) { o.visible = false; hiddenTableDecor.push(o); } });
}
};
tableGames.leave = () => {
baseLeave();
for (const o of hiddenTableDecor) o.visible = true;
hiddenTableDecor = [];
};
tableGames.findTableRoot = (tableId: string) => { let found: THREE.Object3D | null = null; this.root.traverse((obj) => { if (!found && obj.userData && obj.userData.tableId === tableId) found = obj; }); return found; };
const npcKit = new SceneKit({ ...this.shared, root: this.root });
const npcs = new NpcSystem(npcKit, createNpcDefs());
const npcStaticGroups = this.root.children.filter((child) => child.name.startsWith('NpcStatic_'));
for (const npcGroup of npcStaticGroups) {
mergeStaticMeshes(npcGroup, this.geos);
// Étape 6 : aucun PNJ fixe ne projette ni ne reçoit d'ombre — sa salle l'éclaire directement.
npcGroup.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } });
}
// Qualité faible : version figée et fusionnée des PNJ fixes (1 à 2 appels par salle)
// pour qu'ils restent visibles et colorés sans dépasser le budget de 60 appels.
const npcLowGroups: THREE.Group[] = [];
for (const npcGroup of npcStaticGroups) {
const lowGroup = npcGroup.clone(true) as THREE.Group;
lowGroup.name = npcGroup.name.replace('NpcStatic_', 'NpcStaticLow_');
lowGroup.traverse((o) => { if (o.userData) { delete o.userData.dynamic; delete o.userData.keepSeparate; } });
lowGroup.visible = false;
this.root.add(lowGroup);
mergeStaticMeshes(lowGroup, this.geos);
lowGroup.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } });
npcLowGroups.push(lowGroup);
}
const countMeshes = (obj: THREE.Object3D): number => { let count = 0; obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) count += 1; }); return count; };
const meshCounts: Record<string, number> = { shell: countMeshes(this.shellGroup!) };
for (const r of this.roomGroups) meshCounts[r.id] = countMeshes(r.group);
const collectVisualStats = (obj: THREE.Object3D): VisualStats => {
let meshes = 0; let triangles = 0; let lights = 0; const mats = new Set<THREE.Material>();
obj.traverse((o) => {
const m = o as THREE.Mesh; if ((o as THREE.Light).isLight) lights += 1; if (!m.isMesh) return; meshes += 1;
const geo = m.geometry as THREE.BufferGeometry | undefined;
if (geo) { const count = geo.index ? geo.index.count : (geo.getAttribute('position')?.count ?? 0); triangles += Math.floor(count / 3); }
const mat = m.material; if (Array.isArray(mat)) for (const x of mat) mats.add(x); else if (mat) mats.add(mat);
});
return { meshes, triangles, lights, materials: mats.size };
};
const visualStats: Record<string, VisualStats> = { shell: collectVisualStats(this.shellGroup!) };
for (const r of this.roomGroups) visualStats[r.id] = collectVisualStats(r.group);
const shadowLight = (this.root.getObjectByName('HallShadowSpot') as THREE.SpotLight | null) ?? null;
for (const ref of this.reflectorsByZone) {
const reflector = ref.object as unknown as { onBeforeRender: (r: THREE.WebGLRenderer, s: THREE.Scene, c: THREE.Camera, g: THREE.BufferGeometry, m: THREE.Material, gr: THREE.Group) => void };
const original = reflector.onBeforeRender.bind(ref.object);
const lastPos = new THREE.Vector3(Infinity, Infinity, Infinity); const lastQuat = new THREE.Quaternion(); let frame = 0;
reflector.onBeforeRender = (r, s, c, g, m, gr) => {
frame += 1; const interval = Math.max(1, Math.round(this.runtime.reflectionInterval)); const cam = c as THREE.PerspectiveCamera;
const moved = lastPos.distanceToSquared(cam.position) > 1e-7 || Math.abs(lastQuat.dot(cam.quaternion)) < 0.999999;
if (!moved && frame % interval !== 0) return;
lastPos.copy(cam.position); lastQuat.copy(cam.quaternion); original(r, s, c, g, m, gr);
};
}
const roomGroups = this.roomGroups; const corridorLights = this.corridorLights; const reflectorsByZone = this.reflectorsByZone; const visibleRooms = new Set<string>();
let lastX = 0; let lastZ = 0; let lastY = 0; let visZone: string | null = null; let visX = Infinity; let visZ = Infinity; let visUpper = false;
const inUpperCorridor = (x: number, z: number): boolean => {
  for (const r of UPPER_CORRIDOR_RECTS) if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return true;
  return false;
};
const updateVisibility = (x: number, z: number, y = 0, force = false) => {
const upper = y > UPPER_Y * 0.5;
const zone = getZoneAt(x, z, upper ? 1 : 0);
const outside = !upper && zone === 'corridor' && z > 22;
const onMezz = upper && x >= MEZZANINE.minX && x <= MEZZANINE.maxX && z >= MEZZANINE.minZ && z <= MEZZANINE.maxZ;
const inUpCorr = upper && !onMezz && inUpperCorridor(x, z);
if (!force && zone === visZone && upper === visUpper && (zone !== 'corridor' || (Math.abs(x - visX) < 0.25 && Math.abs(z - visZ) < 0.25))) { lastX = x; lastZ = z; lastY = y; return; }
lastX = x; lastZ = z; lastY = y;
if ((visZone !== zone || upper !== visUpper) && this.preset.shadows) this.renderer.shadowMap.needsUpdate = true;
visZone = zone; visX = x; visZ = z; visUpper = upper; visibleRooms.clear();
for (const r of roomGroups) {
  const roomUpper = isUpperRoom(r.id as RoomId);
  let visible: boolean;
  if (upper) {
    if (roomUpper) {
      if (zone === r.id) visible = true;
      else if (zone === 'corridor') { const rm = ROOM_LIST.find((room) => room.id === r.id); const dp = rm ? transformDoor(rm, placementFor(rm.id)) : null; visible = dp ? Math.hypot(dp.x - x, dp.z - z) <= CORRIDOR_VIEW_RANGE : false; }
      else visible = false;
    } else {
      visible = r.id === 'hall' && onMezz;
    }
  } else {
    if (roomUpper) visible = false;
    else if (zone === 'corridor') { const rm = ROOM_LIST.find((room) => room.id === r.id); const dp = rm ? transformDoor(rm, placementFor(rm.id)) : null; visible = dp ? Math.hypot(dp.x - x, dp.z - z) <= CORRIDOR_VIEW_RANGE : false; }
    else visible = r.id === zone;
  }
  r.group.visible = visible; if (visible) visibleRooms.add(r.id);
  for (const shell of this.roomShells) if (shell.id === r.id) shell.group.visible = visible;
  for (const light of r.lights) light.visible = zone === r.id || (onMezz && r.id === 'hall');
}
for (const light of corridorLights) light.visible = !upper && zone === 'corridor' && !outside;
if (this.exteriorGroup) { this.exteriorGroup.visible = outside; if (outside) for (const r of roomGroups) { const keep = r.id === 'hall'; r.group.visible = keep; for (const shell of this.roomShells) if (shell.id === r.id) shell.group.visible = keep; if (keep) visibleRooms.add(r.id); } }
if (zone === 'corridor' && !upper) { for (const room of ROOM_LIST) { const dp = transformDoor(room, placementFor(room.id)); if (warmed.has(room.id) || Math.hypot(dp.x - x, dp.z - z) > CORRIDOR_VIEW_RANGE) continue; warmed.add(room.id); warmRooms(room.id, false); } }
for (const ref of reflectorsByZone) { ref.object.visible = this.runtime.floorReflection && !upper && zone !== null && !outside && ref.zones.includes(zone); }
npcs.setZone(zone);
syncNpcVisibility(zone);
// Étape 4 — LOD du hall : la vitrine d'avatar de la boutique (9 appels) n'est
// affichée qu'à proximité ; de loin, seuls les décors principaux restent rendus.
const avatar = this.root.getObjectByName('Boutique_avatar');
if (avatar) avatar.visible = zone === 'hall' && !upper && Math.hypot(x - 14.4, z - 12.8) < 9;
// Étape 3 : visibilité par niveau. En haut, la coque du rez est masquée ; la mezzanine
// et le complexe de l'étage prennent le relais. Au rez, la mezzanine reste visible dans le hall.
if (this.shellGroup) this.shellGroup.visible = !upper && !outside && zone !== null && (!lowQuality || zone === 'corridor');
if (this.mezzanineGroup) this.mezzanineGroup.visible = upper ? (onMezz || inUpCorr) : zone === 'hall';
if (this.upperGroup) this.upperGroup.visible = upper && (onMezz || inUpCorr || zone !== null);
};
function syncNpcVisibility(zone: string | null): void {
for (const g of npcStaticGroups) { const room = g.name.slice('NpcStatic_'.length); g.visible = !lowQuality && room === zone && room !== hiddenNpcRoom; }
for (const g of npcLowGroups) { const room = g.name.slice('NpcStaticLow_'.length); g.visible = lowQuality && room === zone && room !== hiddenNpcRoom; }
}
const warmRooms = (roomId: RoomId, includeNeighbors: boolean): void => {
const target = ROOM_LIST.find((r) => r.id === roomId); if (!target) return;
const ids = new Set<string>([roomId]);
if (includeNeighbors) { const td = transformDoor(target, placementFor(target.id)); const near = ROOM_LIST.filter((r) => r.id !== roomId).map((r) => ({ r, dp: transformDoor(r, placementFor(r.id)) })).sort((a, b) => Math.hypot(a.dp.x - td.x, a.dp.z - td.z) - Math.hypot(b.dp.x - td.x, b.dp.z - td.z)).slice(0, 1); for (const n of near) ids.add(n.r.id); }
for (const r of roomGroups) { if (!ids.has(r.id)) continue; r.group.updateMatrixWorld(true); for (const light of r.lights) light.updateMatrixWorld(true); }
};
const prepareRoom = (roomId: RoomId): number => { const t0 = clock(); warmRooms(roomId, true); return clock() - t0; };
const decorations = new Map<string, THREE.Group>();
const setRoomDecoration = (roomId: RoomId, itemId: string | null): void => {
const previous = decorations.get(roomId); if (previous) { previous.parent?.remove(previous); decorations.delete(roomId); }
if (!itemId) return;
const item = decorItem(itemId); const target = roomGroups.find((r) => r.id === roomId); const room = ROOM_LIST.find((r) => r.id === roomId);
if (!item || !target || !room) return;
const group = new THREE.Group(); group.name = `Decor_${roomId}_${itemId}`;
const b = room.bounds; const cx = (b.minX + b.maxX) / 2; const cz = (b.minZ + b.maxZ) / 2; const H = BUILDING.roomHeight;
const makeMat = (color: THREE.ColorRepresentation, emissive: THREE.ColorRepresentation = 0, intensity = 0, roughness = 0.75, metalness = 0.1) => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity: intensity }); this.extras.push(m); return m; };
const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0) => { this.geos.push(geo); const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, 0); mesh.castShadow = false; mesh.receiveShadow = true; group.add(mesh); };
if (item.category === 'tapis') { const main = makeMat(item.color, 0, 0, 0.96); const accent = makeMat(item.accent, item.accent, 0.35, 0.5, 0.5); addMesh(new THREE.BoxGeometry(5.6, 0.02, 8.2), main, cx, 0.055, cz); addMesh(new THREE.BoxGeometry(4.6, 0.022, 1.9), accent, cx, 0.062, cz); }
else if (item.category === 'luminaire') { const ring = makeMat(item.accent, item.accent, 0.7, 0.3, 0.85); const bulb = makeMat(item.color, item.color, 1.3, 0.35, 0); addMesh(new THREE.TorusGeometry(1.25, 0.055, 8, 28), ring, cx, H - 1.85, cz, Math.PI / 2, 0); addMesh(new THREE.SphereGeometry(0.26, 12, 10), bulb, cx, H - 2.05, cz); }
else if (item.category === 'tableau') { const frame = makeMat(item.accent, item.accent, 0.25, 0.35, 0.7); const canvas = makeMat(item.color, item.color, 0.4, 0.7, 0); addMesh(new THREE.BoxGeometry(2.6, 1.7, 0.1), frame, cx, 3.25, b.minZ + 0.32); addMesh(new THREE.BoxGeometry(2.2, 1.3, 0.04), canvas, cx, 3.25, b.minZ + 0.39); }
else { const pot = makeMat(item.accent, 0, 0, 0.55, 0.45); const leaf = makeMat(item.color, item.color, 0.15, 0.9, 0); const px = b.minX + 1.3; const pz = b.maxZ - 2.1; addMesh(new THREE.CylinderGeometry(0.26, 0.2, 0.5, 12), pot, px, 0.25, pz); addMesh(new THREE.ConeGeometry(0.62, 1.75, 10), leaf, px, 1.35, pz); }
target.group.add(group); decorations.set(roomId, group);
};
const warmed = new Set<string>(); let hiddenNpcRoom: string | null = null;
const setQuality = (next: QualityRuntime) => {
this.runtime.floorReflection = next.floorReflection; this.runtime.reflectionInterval = next.reflectionInterval;
const low = !next.floorReflection && next.reflectionInterval >= 8; lowQuality = low;
// Verre : la transmission déclenche une passe de rendu complète de la scène.
// En qualité faible, on la remplace par une transparence simple (même aspect, sans surcoût).
const glass = this.mats.glass;
const glassTransmission = low ? 0 : 0.94;
if (glass.transmission !== glassTransmission) {
  glass.transmission = glassTransmission;
  glass.needsUpdate = true;
}
for (const r of roomGroups) { r.group.traverse((o) => { const mesh = o as THREE.Mesh; if (!mesh.isMesh) return; const mat = mesh.material as THREE.Material | undefined; if (mat && !Array.isArray(mat) && mat.userData && mat.userData.p32LowHide) mesh.visible = !low; }); }
// Étape 8 — qualité faible : les petites cartes posées sur les tables de poker du fond
// (10 appels de rendu) sont masquées pour garder la vue au siège sous 60 draw calls.
if (low) { const pokerRoom = roomGroups.find((r) => r.id === 'poker'); if (pokerRoom) pokerRoom.group.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh && mesh.name === 'static-card') mesh.visible = false; if (o.name === 'StaticTableNpcs') o.visible = false; }); }
// Qualité faible : chaque machine garde un panneau fusionné visible (1 appel) ; aucune n'est masquée.
for (const machine of this.machines) machine.setLowQuality(low);
for (const d of this.dustMotes) d.points.visible = !low;
if (low) npcs.setCrowd(0); if (low) garland.visible = false;
const outNow = lastY <= UPPER_Y * 0.5 && getZoneAt(lastX, lastZ, 0) === 'corridor' && lastZ > 22; if (this.shellGroup) this.shellGroup.visible = !outNow && lastY <= UPPER_Y * 0.5 && (!low || getZoneAt(lastX, lastZ, 0) === 'corridor'); if (this.exteriorGroup) this.exteriorGroup.visible = outNow;
updateVisibility(lastX, lastZ, lastY, true);
};
let nightFactor = 0; let lowQuality = false;
const roomLightBase = roomGroups.flatMap((r) => r.lights.map((light) => ({ light, base: light.intensity })));
const setDayNight = (darkness: number): void => { const d = Math.max(0, Math.min(1, Number.isFinite(darkness) ? darkness : 0)); if (Math.abs(d - nightFactor) < 0.005) return; nightFactor = d; const gain = 1 + d * 0.35; for (const entry of roomLightBase) entry.light.intensity = entry.base * gain; };
const garland = new THREE.Group(); garland.name = 'GrandSoirGarland'; garland.visible = false;
const gColors = [0xff7ab8, 0xffd166, 0x6ee7d8, 0xc4b5fd]; const bulbGeo = new THREE.SphereGeometry(0.12, 8, 6);
for (let i = 0; i < 26; i++) { const mat = new THREE.MeshBasicMaterial({ color: gColors[i % gColors.length]! }); const bulb = new THREE.Mesh(bulbGeo, mat); bulb.position.set(-36 + i * 4.6, i % 2 === 0 ? 4.0 : 3.6, 0); if (i % 3 === 0) bulb.position.set(-12 + (i % 9) * 3, 5.6, 12 + (i % 4) * 1.8); garland.add(bulb); }
this.root.add(garland);
const setGrandSoir = (active: boolean): void => { garland.visible = active; };
const setCrowd = (factor: number): void => npcs.setCrowd(factor);
const nodDealers = (kind: 'win' | 'lose' | 'push'): void => npcs.nodDealers(kind);
const setRoomNpcsHidden = (room: string, hidden: boolean): void => { hiddenNpcRoom = hidden ? room : hiddenNpcRoom === room ? null : hiddenNpcRoom; syncNpcVisibility(visZone); };
const update = (dt: number, elapsed: number, playerX?: number, playerZ?: number, playerY = 0) => {
if (playerX !== undefined && playerZ !== undefined) updateVisibility(playerX, playerZ, playerY);
if (this.elevator) this.elevator.update(dt);
for (const m of this.machines) m.update(dt, elapsed);
for (let i = 0; i < this.roulettes.length; i++) { const r = this.roulettes[i]!; if (tableGames.handlesRoulette(r.tableId)) continue; r.rotor.rotation.y += dt * r.speed * (i % 2 === 0 ? 1 : -1); const a = elapsed * (1.7 + i * 0.2); const orbit = (r.radius ?? 0.56) * 0.9; r.ball.position.set(Math.cos(a) * orbit, 0.24, Math.sin(a) * orbit); }
tableGames.update(dt);
for (const anim of this.roomAnimations) { if (visibleRooms.has(anim.roomId)) anim.fn(dt, elapsed); }
for (let i = 0; i < this.fountains.length; i++) { const f = this.fountains[i]!; const pulse = 0.92 + Math.sin(elapsed * 2.2 + i) * 0.08; f.jet.scale.y = pulse; f.water.position.y = 0.58 + Math.sin(elapsed * 1.6 + i) * 0.012; }
if (corridorLights[0]?.visible) { corridorLights.forEach((l, i) => { l.intensity = 5.4 * (1 + nightFactor * 0.35) + Math.sin(elapsed * 1.1 + i * 1.5) * 0.45; }); }
for (const d of this.dustMotes) { if (d.points.visible && visibleRooms.has(d.roomId)) d.material.uniforms.uTime!.value = elapsed; }
npcs.update(dt, elapsed, playerX, playerZ);
};
const dispose = () => { tableGames.dispose(); for (const m of this.machines) m.dispose(); for (const e of this.extras) e.dispose(); for (const g of this.geos) g.dispose(); this.root.clear(); };
const setBoutiqueDecor = (state: BoutiqueHallState | null): void => {
interface Want { roomId: string; kind: 'decor' | 'luxe' | 'avatar'; itemId: string; sig: string }
const desired = new Map<string, Want>();
if (state) {
for (const [key, itemId] of Object.entries(state.decor)) { const roomId = key.split(':')[0] ?? 'hall'; desired.set(key, { roomId, kind: 'decor', itemId, sig: `${roomId}|decor|${itemId}` }); }
for (const itemId of state.luxe) { const roomId = shop39Item(itemId)?.luxe?.room ?? 'hall'; desired.set(`luxe:${itemId}`, { roomId, kind: 'luxe', itemId, sig: `${roomId}|luxe|${itemId}` }); }
const a = state.avatar; const avatarSig = [a.tenue, a.chapeau ?? '', a.lunettes ?? '', a.montre ?? '', a.bijou ?? ''].join('|'); desired.set('avatar', { roomId: 'hall', kind: 'avatar', itemId: a.tenue, sig: `avatar|${avatarSig}` });
}
for (const [key, entry] of [...this.boutiqueEntries]) { if (!desired.has(key) || desired.get(key)!.sig !== entry.sig) { entry.group.parent?.remove(entry.group); this.boutiqueEntries.delete(key); } }
for (const [key, want] of desired) {
if (this.boutiqueEntries.has(key)) continue;
const target = roomGroups.find((r) => r.id === want.roomId); if (!target) continue;
const built = want.kind === 'avatar' ? buildBoutiqueAvatar(state!.avatar) : buildBoutiqueHallItem(want.itemId); if (!built) continue;
built.group.name = `Boutique_${key}`; for (const m of built.materials) this.extras.push(m); for (const g of built.geos) this.extras.push(g);
if (built.merge) mergeStaticMeshes(built.group, this.geos);
target.group.add(built.group); this.boutiqueEntries.set(key, { sig: want.sig, group: built.group });
}
};
const refreshTableLook = (): void => { tableGames.refreshBoutiqueLook(); refreshBoutiqueFelt(); };
updateVisibility(0, 12, 0, true);
const roomBuildCounts: Record<string, number> = {}; for (const room of ROOM_LIST) roomBuildCounts[room.id] = this.roomCache.buildCount(room.id);
this.finalizeMs = clock() - t0;
const timings: BuildTimings = { shellMs: this.shellMs, roomsMs: { ...this.roomsMs }, finalizeMs: this.finalizeMs, totalMs: clock() - this.startTime };
this.finalized = { root: this.root, obstacles: this.obstacles, interactables: this.interactables, machines: this.machines, tableGames, roulettes: this.roulettes, shadowLight, meshCounts, visualStats, timings, roomBuildCounts, prepareRoom, setRoomDecoration, setBoutiqueDecor, refreshTableLook, setQuality, setDayNight, setGrandSoir, setCrowd, nodDealers, setRoomNpcsHidden, elevator: this.elevator, update, dispose };
return this.finalized;
}
private finalized: HallBuild | null = null;
}
export function createHallAssembler(mats: MaterialLibrary, renderer: THREE.WebGLRenderer, preset: QualityPreset, runtime: QualityRuntime): HallAssembler { return new HallAssemblerImpl(mats, renderer, preset, runtime); }
export function buildHall(mats: MaterialLibrary, renderer: THREE.WebGLRenderer, preset: QualityPreset, runtime: QualityRuntime): HallBuild { const assembler = createHallAssembler(mats, renderer, preset, runtime); assembler.buildShell(); for (const room of ROOM_LIST) assembler.buildRoom(room.id); return assembler.finalize(); }
