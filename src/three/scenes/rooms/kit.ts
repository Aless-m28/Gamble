import * as THREE from 'three';
import type { QualityPreset } from '../../../config/settings';
import type { AABB } from '../../../game/systems/CollisionSystem';
import type { MaterialLibrary } from '../../materials/MaterialLibrary';
import { createSignTexture } from '../../materials/proceduralTextures';
import { createBoardTexture } from '../../materials/roomTextures';
import type { SlotMachine } from '../../models/SlotMachine';
import type { Interactable } from './types';

export interface KitOptions {
  root: THREE.Group;
  mats: MaterialLibrary;
  preset: QualityPreset;
  obstacles: AABB[];
  interactables: Interactable[];
  geos: THREE.BufferGeometry[];
  extras: Array<{ dispose(): void }>;
  /** Nombre maximal de PointLights de cette zone (uniformise les shaders : budget constant). */
  lightBudget?: number;
}

/**
 * Boîte à outils de construction des salles : crée les maillages, matériaux,
 * textures, lumières, collisions et points d'interaction en les enregistrant
 * pour que la scène puisse tout libérer d'un coup.
 */
export class SceneKit {
  readonly root: THREE.Group;
  readonly mats: MaterialLibrary;
  readonly preset: QualityPreset;
  readonly obstacles: AABB[];
  readonly interactables: Interactable[];
  readonly geos: THREE.BufferGeometry[];
  readonly extras: Array<{ dispose(): void }>;
  /** Roues de roulette à animer (remplies par les constructeurs de tables). */
  readonly roulettes: Array<{ rotor: THREE.Object3D; ball: THREE.Object3D; speed: number }> = [];
  /** Fontaines dont l'eau et le jet s'animent. */
  readonly fountains: Array<{ water: THREE.Object3D; jet: THREE.Object3D }> = [];
  /** Machines à sous construites (remplies par la salle des machines). */
  readonly machines: SlotMachine[] = [];
  /** Animations 3D propres aux salles (Phase 13 : roue, dés, rouleaux). */
  readonly animations: Array<(dt: number, elapsed: number) => void> = [];
  /** Lumières du couloir (remplies par la structure, animées par la scène). */
  corridorLights: THREE.PointLight[] = [];
  /** Reflets au sol : affichés uniquement dans leur zone (économie de rendu). */
  reflectorsByZone: Array<{ zones: string[]; object: THREE.Object3D }> = [];
  /** Coque propre à chaque salle (sol, plafond, caissons) : visible seulement dans sa zone. */
  roomShells: Array<{ id: string; group: THREE.Group }> = [];
  /** Lumières de la zone (points et projecteurs coniques, activées uniquement quand la zone est visible). */
  readonly lights: Array<THREE.PointLight | THREE.SpotLight> = [];
  readonly lightBudget: number;

  /** Étape 3 : contrôleur d'ascenseur et de l'étage (rempli par la coque). */
  elevator: import('./upperShell').ElevatorApi | null = null;

  constructor(options: KitOptions) {
    this.root = options.root;
    this.mats = options.mats;
    this.preset = options.preset;
    this.obstacles = options.obstacles;
    this.interactables = options.interactables;
    this.geos = options.geos;
    this.extras = options.extras;
    this.lightBudget = options.lightBudget ?? 2;
  }

  geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  track<T extends { dispose(): void }>(item: T): T {
    this.extras.push(item);
    return item;
  }

  /** Matériau standard enregistré pour libération (ou partagé s'il est simple). */
  mat(params: THREE.MeshStandardMaterialParameters, physical = false): THREE.MeshStandardMaterial {
    const m = this.mats.acquire(params, physical);
    if (!this.mats.isShared(m)) this.extras.push(m);
    return m;
  }

  /** Matériau émissif teinté (néons, LED, lampes). */
  glow(color: string | number, intensity = 1.6): THREE.MeshStandardMaterial {
    return this.mat({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4, metalness: 0 });
  }

  /** Ajoute un objet au groupe racine (et le renvoie). */
  add<T extends THREE.Object3D>(obj: T): T {
    this.root.add(obj);
    return obj;
  }

  group(x = 0, y = 0, z = 0, rotY = 0): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    this.root.add(g);
    return g;
  }

  box(
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts: { cast?: boolean; receive?: boolean; parent?: THREE.Object3D } = {},
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.cast ?? true;
    mesh.receiveShadow = opts.receive ?? true;
    (opts.parent ?? this.root).add(mesh);
    return mesh;
  }

  cylinder(
    rTop: number,
    rBottom: number,
    h: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts: { seg?: number; open?: boolean; cast?: boolean; parent?: THREE.Object3D } = {},
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(
      this.geo(new THREE.CylinderGeometry(rTop, rBottom, h, opts.seg ?? 18, 1, opts.open ?? false)),
      mat,
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.cast ?? true;
    mesh.receiveShadow = true;
    (opts.parent ?? this.root).add(mesh);
    return mesh;
  }

  sphere(
    radius: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts: { seg?: number; parent?: THREE.Object3D; cast?: boolean } = {},
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geo(new THREE.SphereGeometry(radius, opts.seg ?? 16, Math.max(8, Math.floor((opts.seg ?? 16) * 0.75)))), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.cast ?? true;
    mesh.receiveShadow = true;
    (opts.parent ?? this.root).add(mesh);
    return mesh;
  }

  torus(
    radius: number,
    tube: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts: { parent?: THREE.Object3D; rotX?: number; rotZ?: number; seg?: number; cast?: boolean } = {},
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geo(new THREE.TorusGeometry(radius, tube, 10, opts.seg ?? 28)), mat);
    mesh.position.set(x, y, z);
    if (opts.rotX !== undefined) mesh.rotation.x = opts.rotX;
    if (opts.rotZ !== undefined) mesh.rotation.z = opts.rotZ;
    mesh.castShadow = opts.cast ?? true;
    mesh.receiveShadow = true;
    (opts.parent ?? this.root).add(mesh);
    return mesh;
  }

  plane(
    w: number,
    h: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rotX = 0,
    rotY = 0,
    opts: { parent?: THREE.Object3D; cast?: boolean } = {},
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(w, h)), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rotX, rotY, 0);
    mesh.castShadow = opts.cast ?? false;
    mesh.receiveShadow = opts.cast ?? false;
    (opts.parent ?? this.root).add(mesh);
    return mesh;
  }

  /** Enseigne lumineuse encadrée d'or (texte + sous-titre). */
  sign(
    lines: string[],
    sub: string | undefined,
    w: number,
    h: number,
    pos: [number, number, number],
    rotY: number,
    opts: { emissive?: number; color?: string; subColor?: string; background?: string; frame?: boolean } = {},
  ): THREE.MeshStandardMaterial {
    const tex = this.track(
      createSignTexture({
        lines,
        sub,
        width: 768,
        height: 288,
        background: opts.background ?? '#08060a',
        color: opts.color ?? '#ffd77a',
        subColor: opts.subColor ?? '#f2e2b8',
        border: opts.frame !== false,
      }),
    );
    const mat = this.track(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xffffff,
        emissiveIntensity: opts.emissive ?? 0.9,
        roughness: 0.45,
        metalness: 0.12,
      }),
    );
    this.plane(w, h, mat, pos[0], pos[1], pos[2], 0, rotY);
    if (opts.frame !== false) {
      const fw = 0.09;
      const frame = this.group(pos[0], pos[1], pos[2], rotY);
      frame.translateZ(-0.04);
      this.box(w + fw * 2, fw, 0.09, this.mats.gold, 0, h / 2 + fw / 2, 0, { parent: frame, cast: false });
      this.box(w + fw * 2, fw, 0.09, this.mats.gold, 0, -h / 2 - fw / 2, 0, { parent: frame, cast: false });
      this.box(fw, h, 0.09, this.mats.gold, -w / 2 - fw / 2, 0, 0, { parent: frame, cast: false });
      this.box(fw, h, 0.09, this.mats.gold, w / 2 + fw / 2, 0, 0, { parent: frame, cast: false });
    }
    return mat;
  }

  /** Écran LED (tableau, classement, info) : renvoie le matériau pour l'animation. */
  board(
    title: string,
    lines: string[],
    w: number,
    h: number,
    pos: [number, number, number],
    rotY: number,
    opts: { accent?: string; background?: string; emissive?: number; frame?: boolean; width?: number; height?: number } = {},
  ): THREE.MeshStandardMaterial {
    const tex = this.track(
      createBoardTexture({
        title,
        lines,
        accent: opts.accent ?? '#ffd45e',
        background: opts.background ?? '#070a14',
        width: opts.width ?? 512,
        height: opts.height ?? 256,
      }),
    );
    const mat = this.track(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xffffff,
        emissiveIntensity: opts.emissive ?? 0.78,
        roughness: 0.5,
        metalness: 0.08,
      }),
    );
    this.plane(w, h, mat, pos[0], pos[1], pos[2], 0, rotY);
    if (opts.frame !== false) {
      const frame = this.group(pos[0], pos[1], pos[2], rotY);
      frame.translateZ(-0.05);
      const fw = 0.08;
      this.box(w + fw * 2, fw, 0.1, this.mats.darkMetal, 0, h / 2 + fw / 2, 0, { parent: frame, cast: false });
      this.box(w + fw * 2, fw, 0.1, this.mats.darkMetal, 0, -h / 2 - fw / 2, 0, { parent: frame, cast: false });
      this.box(fw, h, 0.1, this.mats.darkMetal, -w / 2 - fw / 2, 0, 0, { parent: frame, cast: false });
      this.box(fw, h, 0.1, this.mats.darkMetal, w / 2 + fw / 2, 0, 0, { parent: frame, cast: false });
    }
    return mat;
  }

  /**
   * Lumière ponctuelle de la zone, dans la limite du budget (2 par salle).
   * Le budget constant garde le même nombre de lumières partout : un seul
   * programme de shader est compilé et les lumières inutiles ne coûtent rien.
   */
  pointLight(
    color: number,
    intensity: number,
    distance: number,
    x: number,
    y: number,
    z: number,
    opts: { onlyHigh?: boolean; decay?: number } = {},
  ): THREE.PointLight | null {
    if (opts.onlyHigh) return null;
    if (this.lights.length >= this.lightBudget) return null;
    const light = new THREE.PointLight(color, intensity, distance, opts.decay ?? 1.8);
    light.position.set(x, y, z);
    this.root.add(light);
    this.lights.push(light);
    return light;
  }

  /**
   * Projecteur conique doux (Phase 22) : lumière clé dirigée vers le sol, avec
   * pénombre large pour des transitions douces et de vrais contrastes.
   * Compte dans le même budget de 2 lumières par salle.
   */
  spotLight(
    color: number,
    intensity: number,
    distance: number,
    x: number,
    y: number,
    z: number,
    targetX: number,
    targetZ: number,
    opts: { angle?: number; penumbra?: number; decay?: number } = {},
  ): THREE.SpotLight | null {
    if (this.lights.length >= this.lightBudget) return null;
    const light = new THREE.SpotLight(
      color,
      intensity,
      distance,
      opts.angle ?? 0.62,
      opts.penumbra ?? 0.86,
      opts.decay ?? 1.7,
    );
    light.position.set(x, y, z);
    light.target.position.set(targetX, 0, targetZ);
    // Phase 47 (lot 11) : la lumière clé de chaque salle projette des ombres douces.
    // La shadow map reste statique (autoUpdate false) et n'est recalculée qu'à l'entrée
    // dans la salle ou au changement de qualité ; en qualité faible/moyenne, le
    // renderer désactive complètement les ombres.
    light.name = `RoomKeySpot_${this.root.name || 'room'}`;
    light.castShadow = true;
    light.shadow.mapSize.set(this.preset.shadowMapSize, this.preset.shadowMapSize);
    light.shadow.camera.near = 0.5;
    light.shadow.camera.far = Math.max(8, distance);
    light.shadow.bias = -0.0009;
    light.shadow.normalBias = 0.03;
    light.shadow.radius = 3.5;
    this.root.add(light);
    this.root.add(light.target);
    this.lights.push(light);
    return light;
  }

  obstacle(minX: number, maxX: number, minZ: number, maxZ: number): void {
    this.obstacles.push({ minX, maxX, minZ, maxZ });
  }

  /** Obstacle rectangulaire centré autour de (x, z), orienté sur les axes. */
  obstacleAt(x: number, z: number, halfX: number, halfZ: number): void {
    this.obstacles.push({ minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ });
  }

  /** Ajoute un point d'interaction (ancre monde) et l'enregistre. */
  interactable(point: { id: string; label: string; machineId?: string; p12Game?: Interactable['p12Game']; astralGame?: Interactable['astralGame']; fortuneWheel?: boolean; p29Game?: Interactable['p29Game']; p29TableId?: string; studGame?: Interactable['studGame']; studTableId?: string; cercleGame?: Interactable['cercleGame']; cercleTableId?: string; bank?: boolean; seatBar?: number; poolEntry?: boolean; seatSunbed?: number; p39Action?: Interactable['p39Action']; p41Action?: Interactable['p41Action']; turfAction?: Interactable['turfAction']; game?: Interactable['game']; gameId?: string; table?: Interactable['table']; elevatorAction?: Interactable['elevatorAction'] }, x: number, y: number, z: number): void {
    const anchor = new THREE.Object3D();
    anchor.position.set(x, y, z);
    this.root.add(anchor);
    this.interactables.push({ ...point, anchor, anchorOffset: new THREE.Vector3() });
  }
}
