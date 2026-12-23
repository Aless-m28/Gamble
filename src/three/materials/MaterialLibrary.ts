import * as THREE from 'three';
import {
  createCarpetTexture,
  createCheckerMarbleTexture,
  createMarbleTexture,
  createRoughnessNoise,
  createWoodTexture,
} from './proceduralTextures';
import { createReliefNormalMap } from './phase32Textures';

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
      veins: 9,
      seed: 11,
      size: 768,
    });
    marbleBlack.repeat.set(2, 2);

    const marbleWhite = createMarbleTexture({
      base: '#ece7dc',
      cloud: 'rgba(255,252,244,0.7)',
      vein: 'rgba(95,92,100,0.6)',
      veinLight: 'rgba(180,170,160,0.5)',
      veins: 8,
      seed: 23,
      size: 768,
    });
    marbleWhite.repeat.set(2, 2);

    const roughness = createRoughnessNoise(3, 0.12, 0.2);
    const floorMap = createCheckerMarbleTexture(512);
    const roughnessFloor = roughness.clone();
    roughnessFloor.repeat.set(1, 1);
    roughnessFloor.needsUpdate = true;

    // Phase 32 : cartes de relief tuilables pour que la lumière accroche la matière.
    const marbleNormal = createReliefNormalMap({ seed: 31, strength: 0.35, grain: 0.35 });
    const fabricNormal = createReliefNormalMap({ seed: 47, strength: 1.5, weave: 0.9, grain: 0.45 });
    const leatherNormal = createReliefNormalMap({ seed: 53, strength: 1.1, weave: 0.1, grain: 1.2 });
    const carpetNormal = createReliefNormalMap({ seed: 61, strength: 1.0, weave: 1.0, grain: 0.6 });
    const woodNormal = createReliefNormalMap({ seed: 67, strength: 0.9, weave: 0.2, grain: 0.5 });
    // Étape 4 : grain brossé du laiton et du chrome (reflets étirés, micro-rayures).
    const brushedNormal = createReliefNormalMap({ seed: 73, strength: 0.42, weave: 0.08, grain: 1.5 });
    const woodRoughness = createRoughnessNoise(19, 0.3, 0.24);

    const carpetMap = createCarpetTexture();
    carpetMap.repeat.set(3, 3);
    carpetNormal.repeat.set(3, 3);
    const carpetNormalTex = carpetNormal.clone();
    carpetNormalTex.repeat.set(3, 3);
    carpetNormalTex.needsUpdate = true;

    const woodMap = createWoodTexture();
    woodMap.repeat.set(1, 1);

    this.floor = new THREE.MeshPhysicalMaterial({
      map: floorMap,
      color: 0xb9b0a5,
      normalMap: marbleNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: roughnessFloor,
      roughness: 0.9,
      metalness: 0.1,
      clearcoat: 0.78,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.05,
      transparent: true,
      opacity: 0.98,
    });

    this.blackMarble = new THREE.MeshPhysicalMaterial({
      map: marbleBlack,
      normalMap: marbleNormal,
      normalScale: new THREE.Vector2(0.3, 0.3),
      color: 0xa6a4b4,
      roughnessMap: roughness,
      roughness: 0.5,
      metalness: 0.1,
      clearcoat: 0.85,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.12,
    });

    this.whiteMarble = new THREE.MeshPhysicalMaterial({
      map: marbleWhite,
      normalMap: marbleNormal,
      normalScale: new THREE.Vector2(0.3, 0.3),
      color: 0xc9c0b2,
      roughnessMap: roughness,
      roughness: 0.52,
      metalness: 0.04,
      clearcoat: 0.82,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.05,
    });

    // Étape 4 : laiton brossé (grain fin, reflets d'environnement chauds) et chrome poli.
    this.gold = new THREE.MeshStandardMaterial({
      color: 0xd0a038,
      metalness: 1,
      roughness: 0.19,
      normalMap: brushedNormal,
      normalScale: new THREE.Vector2(0.16, 0.16),
      envMapIntensity: 1.55,
    });

    this.goldBright = new THREE.MeshStandardMaterial({
      color: 0xf4cd68,
      metalness: 1,
      roughness: 0.12,
      normalMap: brushedNormal,
      normalScale: new THREE.Vector2(0.1, 0.1),
      envMapIntensity: 1.5,
      emissive: 0x2a1a04,
      emissiveIntensity: 0.07,
    });

    this.darkMetal = new THREE.MeshStandardMaterial({
      color: 0x1b1b20,
      metalness: 0.88,
      roughness: 0.28,
      normalMap: brushedNormal,
      normalScale: new THREE.Vector2(0.12, 0.12),
      envMapIntensity: 1.4,
    });

    this.chrome = new THREE.MeshStandardMaterial({
      color: 0xdde0e6,
      metalness: 1,
      roughness: 0.06,
      normalMap: brushedNormal,
      normalScale: new THREE.Vector2(0.06, 0.06),
      envMapIntensity: 2.0,
    });

    this.lacquer = new THREE.MeshPhysicalMaterial({
      color: 0x0d0b0f,
      metalness: 0.25,
      roughness: 0.1,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.55,
    });

    // Étape 4 : bois verni — veinage marqué, vernis en clearcoat, reflets chauds.
    this.wood = new THREE.MeshPhysicalMaterial({
      map: woodMap,
      normalMap: woodNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: woodRoughness,
      metalness: 0.04,
      roughness: 0.46,
      clearcoat: 0.5,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.05,
    });

    this.velvet = new THREE.MeshPhysicalMaterial({
      color: 0x8a1128,
      normalMap: fabricNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      // Velours : très mat, large halo de sheen, presque pas de reflet net.
      roughness: 0.95,
      metalness: 0,
      sheen: 1.45,
      sheenColor: new THREE.Color(0xff7d90),
      sheenRoughness: 0.42,
      envMapIntensity: 0.45,
    });

    this.carpet = new THREE.MeshPhysicalMaterial({
      map: carpetMap,
      normalMap: carpetNormalTex,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.94,
      metalness: 0.02,
      sheen: 0.55,
      sheenColor: new THREE.Color(0x8f2438),
      sheenRoughness: 0.8,
      envMapIntensity: 0.35,
    });

    // Verre : translucide, légèrement teinté, reflets d'environnement nets.
    this.glass = new THREE.MeshPhysicalMaterial({
      color: 0xe2edf7,
      metalness: 0,
      roughness: 0.015,
      transmission: 0.96,
      thickness: 0.08,
      ior: 1.5,
      transparent: true,
      opacity: 0.38,
      envMapIntensity: 2.05,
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
      color: 0x1d151c,
      normalMap: leatherNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.4,
      metalness: 0.04,
      clearcoat: 0.6,
      clearcoatRoughness: 0.28,
      sheen: 0.5,
      sheenColor: new THREE.Color(0x6b4a55),
      envMapIntensity: 0.95,
    });

    // Feutre de table : mat, avec une fine couche de reflet (clearcoat) alimentée
    // par l'environnement : reflet du tapis sans passe de rendu supplémentaire.
    this.emeraldFelt = new THREE.MeshPhysicalMaterial({
      color: 0x0d6a45,
      normalMap: fabricNormal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.88,
      metalness: 0,
      clearcoat: 0.34,
      clearcoatRoughness: 0.36,
      sheen: 0.45,
      sheenColor: new THREE.Color(0x3aa676),
      envMapIntensity: 0.65,
    });

    this.disposables.push(
      marbleBlack,
      marbleWhite,
      roughness,
      floorMap,
      roughnessFloor,
      marbleNormal,
      fabricNormal,
      leatherNormal,
      carpetNormal,
      woodNormal,
      brushedNormal,
      woodRoughness,
      carpetNormalTex,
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
