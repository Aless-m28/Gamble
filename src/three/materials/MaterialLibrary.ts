import * as THREE from 'three';
import {
  createCarpetTexture,
  createCheckerMarbleTexture,
  createMarbleTexture,
  createRoughnessNoise,
  createWoodTexture,
} from './proceduralTextures';

/**
 * Bibliothèque de matériaux PBR partagés par les scènes et les modèles.
 * Les matériaux sont mis en cache pour limiter les programmes de shaders.
 */
export class MaterialLibrary {
  readonly floor: THREE.MeshPhysicalMaterial;
  readonly blackMarble: THREE.MeshPhysicalMaterial;
  readonly whiteMarble: THREE.MeshPhysicalMaterial;
  readonly gold: THREE.MeshStandardMaterial;
  readonly goldBright: THREE.MeshStandardMaterial;
  readonly darkMetal: THREE.MeshStandardMaterial;
  readonly chrome: THREE.MeshStandardMaterial;
  readonly lacquer: THREE.MeshPhysicalMaterial;
  readonly wood: THREE.MeshStandardMaterial;
  readonly velvet: THREE.MeshStandardMaterial;
  readonly carpet: THREE.MeshStandardMaterial;
  readonly glass: THREE.MeshPhysicalMaterial;
  readonly crystal: THREE.MeshPhysicalMaterial;
  readonly warmGlow: THREE.MeshStandardMaterial;
  readonly coolGlow: THREE.MeshStandardMaterial;
  readonly foliage: THREE.MeshStandardMaterial;
  readonly leather: THREE.MeshStandardMaterial;
  readonly emeraldFelt: THREE.MeshStandardMaterial;

  private readonly disposables: Array<{ dispose(): void }> = [];

  /** Matériaux simples (sans texture ni objet) mis en commun entre toutes les salles. */
  private readonly simpleCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly simpleMatSet = new WeakSet<THREE.Material>();

  /**
   * Renvoie un matériau standard/physical mis en cache quand ses paramètres sont
   * des valeurs simples (couleur, rugbilité, métal…). Les matériaux partagés
   * réduisent les programmes de shaders et permettent la fusion des maillages.
   */
  acquire(params: THREE.MeshStandardMaterialParameters, physical = false): THREE.MeshStandardMaterial {
    const norm: Array<[string, string | number | boolean]> = [];
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined) continue;
      if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') {
        norm.push([key, value]);
      } else {
        return physical
          ? new THREE.MeshPhysicalMaterial(params as THREE.MeshPhysicalMaterialParameters)
          : new THREE.MeshStandardMaterial(params);
      }
    }
    norm.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const cacheKey = `${physical ? 'P' : 'S'}:${JSON.stringify(norm)}`;
    const existing = this.simpleCache.get(cacheKey);
    if (existing) return existing;
    const mat = physical
      ? new THREE.MeshPhysicalMaterial(params as THREE.MeshPhysicalMaterialParameters)
      : new THREE.MeshStandardMaterial(params);
    this.simpleCache.set(cacheKey, mat);
    this.simpleMatSet.add(mat);
    return mat;
  }

  /** Vrai si le matériau est partagé par la bibliothèque (ne pas le libérer avec une salle). */
  isShared(mat: THREE.Material): boolean {
    return this.simpleMatSet.has(mat);
  }

  constructor() {
    const marbleBlack = createMarbleTexture({
      base: '#0b0b10',
      cloud: 'rgba(90,90,110,0.55)',
      vein: 'rgba(200,196,186,0.5)',
      veinLight: 'rgba(235,228,212,0.55)',
      veins: 7,
      seed: 11,
    });
    marbleBlack.repeat.set(2, 2);

    const marbleWhite = createMarbleTexture({
      base: '#ece7dc',
      cloud: 'rgba(255,252,244,0.7)',
      vein: 'rgba(95,92,100,0.6)',
      veinLight: 'rgba(180,170,160,0.5)',
      veins: 6,
      seed: 23,
    });
    marbleWhite.repeat.set(2, 2);

    const roughness = createRoughnessNoise(3, 0.12, 0.2);
    const floorMap = createCheckerMarbleTexture(512);
    const roughnessFloor = roughness.clone();
    roughnessFloor.repeat.set(1, 1);
    roughnessFloor.needsUpdate = true;

    const carpetMap = createCarpetTexture();
    carpetMap.repeat.set(3, 3);

    const woodMap = createWoodTexture();
    woodMap.repeat.set(1, 1);

    this.floor = new THREE.MeshPhysicalMaterial({
      map: floorMap,
      roughnessMap: roughnessFloor,
      roughness: 0.9,
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.25,
      transparent: true,
      opacity: 0.95,
    });

    this.blackMarble = new THREE.MeshPhysicalMaterial({
      map: marbleBlack,
      color: 0x9a9aa6,
      roughnessMap: roughness,
      roughness: 0.85,
      metalness: 0.05,
      clearcoat: 0.45,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.55,
    });

    this.whiteMarble = new THREE.MeshPhysicalMaterial({
      map: marbleWhite,
      color: 0xe6e2da,
      roughnessMap: roughness,
      roughness: 0.8,
      metalness: 0.02,
      clearcoat: 0.55,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.7,
    });

    this.gold = new THREE.MeshStandardMaterial({
      color: 0xd4a53a,
      metalness: 1,
      roughness: 0.24,
      envMapIntensity: 1.5,
    });

    this.goldBright = new THREE.MeshStandardMaterial({
      color: 0xf2c85c,
      metalness: 1,
      roughness: 0.16,
      envMapIntensity: 1.4,
      emissive: 0x3a2708,
      emissiveIntensity: 0.1,
    });

    this.darkMetal = new THREE.MeshStandardMaterial({
      color: 0x1b1b20,
      metalness: 0.85,
      roughness: 0.38,
      envMapIntensity: 1.1,
    });

    this.chrome = new THREE.MeshStandardMaterial({
      color: 0xd9dbe0,
      metalness: 1,
      roughness: 0.12,
      envMapIntensity: 1.6,
    });

    this.lacquer = new THREE.MeshPhysicalMaterial({
      color: 0x0d0b0f,
      metalness: 0.25,
      roughness: 0.14,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.3,
    });

    this.wood = new THREE.MeshStandardMaterial({
      map: woodMap,
      metalness: 0.05,
      roughness: 0.55,
      envMapIntensity: 0.8,
    });

    this.velvet = new THREE.MeshPhysicalMaterial({
      color: 0x7d0f24,
      roughness: 0.92,
      metalness: 0,
      sheen: 1,
      sheenColor: new THREE.Color(0xff5a72),
      sheenRoughness: 0.5,
      envMapIntensity: 0.6,
    });

    this.carpet = new THREE.MeshStandardMaterial({
      map: carpetMap,
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0.35,
    });

    this.glass = new THREE.MeshPhysicalMaterial({
      color: 0xdfeaf5,
      metalness: 0,
      roughness: 0.03,
      transmission: 0.92,
      thickness: 0.05,
      ior: 1.5,
      transparent: true,
      opacity: 0.35,
      envMapIntensity: 1.5,
      depthWrite: false,
    });

    this.crystal = new THREE.MeshPhysicalMaterial({
      color: 0xfff6e0,
      metalness: 0.1,
      roughness: 0.02,
      transparent: true,
      opacity: 0.72,
      envMapIntensity: 1.3,
      emissive: 0xffd9a0,
      emissiveIntensity: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
    });

    this.warmGlow = new THREE.MeshStandardMaterial({
      color: 0xffe9c4,
      emissive: 0xffc98a,
      emissiveIntensity: 0.72,
      roughness: 0.4,
      metalness: 0,
    });

    this.coolGlow = new THREE.MeshStandardMaterial({
      color: 0xe8f1ff,
      emissive: 0x9fc4ff,
      emissiveIntensity: 1.8,
      roughness: 0.4,
      metalness: 0,
    });

    this.foliage = new THREE.MeshStandardMaterial({
      color: 0x1f5132,
      roughness: 0.7,
      metalness: 0,
      envMapIntensity: 0.5,
    });

    this.leather = new THREE.MeshPhysicalMaterial({
      color: 0x17141a,
      roughness: 0.5,
      metalness: 0.05,
      clearcoat: 0.45,
      clearcoatRoughness: 0.35,
      sheen: 0.5,
      sheenColor: new THREE.Color(0x5b4a55),
      envMapIntensity: 0.9,
    });

    this.emeraldFelt = new THREE.MeshStandardMaterial({
      color: 0x0d5c3c,
      roughness: 0.95,
      metalness: 0,
    });

    this.disposables.push(
      marbleBlack,
      marbleWhite,
      roughness,
      floorMap,
      roughnessFloor,
      carpetMap,
      woodMap,
      this.floor,
      this.blackMarble,
      this.whiteMarble,
      this.gold,
      this.goldBright,
      this.darkMetal,
      this.chrome,
      this.lacquer,
      this.wood,
      this.velvet,
      this.carpet,
      this.glass,
      this.crystal,
      this.warmGlow,
      this.coolGlow,
      this.foliage,
      this.leather,
      this.emeraldFelt,
    );
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
    for (const mat of this.simpleCache.values()) mat.dispose();
    this.simpleCache.clear();
  }
}
