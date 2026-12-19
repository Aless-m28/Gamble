import * as THREE from 'three';

/** Durée (s) de l'animation de la caméra de table (montée et retour). */
export const TABLE_CAMERA_DURATION = 0.6;

/** Types de cibles interactives qui font monter la caméra au-dessus de la table. */
export type TableCameraKind =
  | 'blackjack'
  | 'poker'
  | 'baccarat'
  | 'roulette'
  | 'craps'
  | 'p12'
  | 'machine'
  | 'kiosk'
  | 'anchor';

export interface TableCameraSpec {
  kind: TableCameraKind;
  /** Position au sol de la table (ou position monde de l'ancre pour `anchor`). */
  x: number;
  z: number;
  /** Orientation de la table (radians). Le joueur se place côté +Z local. */
  rotationY?: number;
  /** Hauteur monde de l'ancre (uniquement pour `kind: 'anchor'`). */
  y?: number;
}

export interface TableCameraPose {
  eye: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
}

interface CameraProfile {
  eyeY: number;
  dist: number;
  lookY: number;
  fov: number;
  offsetX?: number;
}

/**
 * Hauteurs et distances de vue au-dessus des tables : la caméra monte
 * (plongée douce) et la table reste centrée dans le regard.
 */
const PROFILES: Record<Exclude<TableCameraKind, 'anchor'>, CameraProfile> = {
  blackjack: { eyeY: 2.1, dist: 2.8, lookY: 0.92, fov: 60 },
  poker: { eyeY: 2.15, dist: 3.0, lookY: 0.92, fov: 60 },
  baccarat: { eyeY: 2.1, dist: 2.8, lookY: 0.92, fov: 60 },
  roulette: { eyeY: 2.25, dist: 3.05, lookY: 0.84, fov: 60, offsetX: 0.15 },
  craps: { eyeY: 2.45, dist: 3.6, lookY: 0.9, fov: 60, offsetX: 0.25 },
  p12: { eyeY: 2.25, dist: 2.9, lookY: 1.0, fov: 60 },
  machine: { eyeY: 1.95, dist: 2.2, lookY: 1.35, fov: 62 },
  kiosk: { eyeY: 2.1, dist: 2.5, lookY: 1.1, fov: 60 },
};

/** Traduit le type d'une table (`data/tables`) en type de caméra, ou null si l'objet n'est pas une table. */
export function tableCameraKindFor(kind: string): TableCameraKind | null {
  switch (kind) {
    case 'blackjack':
    case 'poker':
    case 'baccarat':
    case 'roulette':
    case 'craps':
    case 'p12':
      return kind;
    default:
      return null;
  }
}

/** Courbe d'animation douce (départ et arrivée sans à-coup). */
export function easeTableCamera(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/** Calcule la pose de caméra au-dessus d'une table, d'une machine ou d'un objet. */
export function computeTablePose(spec: TableCameraSpec): TableCameraPose {
  if (spec.kind === 'anchor') {
    // Ancre posée devant l'objet (machine astrale, borne) : on monte au-dessus
    // et on recule côté joueur (+Z) pour cadrer l'objet au centre.
    const y = spec.y ?? 1.2;
    return {
      eye: new THREE.Vector3(spec.x, y + 0.8, spec.z + 2.0),
      look: new THREE.Vector3(spec.x, y - 0.3, spec.z - 0.25),
      fov: 60,
    };
  }
  const p = PROFILES[spec.kind];
  const ry = spec.rotationY ?? 0;
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  const lx = p.offsetX ?? 0;
  const toWorld = (x: number, y: number, z: number) =>
    new THREE.Vector3(spec.x + x * cos + z * sin, y, spec.z - x * sin + z * cos);
  return {
    eye: toWorld(lx, p.eyeY, p.dist),
    look: toWorld(lx, p.lookY, 0),
    fov: p.fov,
  };
}

/**
 * Rig de caméra de table : gère la montée (0,6 s, easing) quand une interface
 * de table s'ouvre et le retour à la vue normale quand elle se ferme.
 * Logique pure : aucune dépendance au joueur ni au renderer.
 */
export class TableCameraRig {
  private pose: TableCameraPose | null = null;
  /** Avancement brut 0..1 vers la pose de table (mis à l'échelle par l'easing). */
  private progress = 0;
  private hasTarget = false;
  private readonly duration: number;

  constructor(duration = TABLE_CAMERA_DURATION) {
    this.duration = duration;
  }

  /** Active la vue de table (ou change de cible sans repartir de zéro). */
  focus(spec: TableCameraSpec): void {
    this.pose = computeTablePose(spec);
    this.hasTarget = true;
  }

  /** Demande le retour à la vue normale (le rig termine l'animation). */
  release(): void {
    this.hasTarget = false;
  }

  /** Retour immédiat à la vue normale (téléportation, reset). */
  reset(): void {
    this.hasTarget = false;
    this.progress = 0;
    this.pose = null;
  }

  /** Vrai si une vue de table est demandée (même pendant le retour). */
  get focused(): boolean {
    return this.hasTarget;
  }

  /** Vrai quand la caméra est revenue exactement sur la vue normale. */
  get idle(): boolean {
    return !this.hasTarget && this.progress === 0;
  }

  /** Avancement easé 0..1 (0 = vue normale, 1 = vue de table). */
  get blend(): number {
    return easeTableCamera(this.progress);
  }

  /**
   * Avance l'animation de `dt` secondes. Renvoie la pose de table et le mélange
   * easé, ou null si la caméra doit rester sur la vue normale.
   */
  update(dt: number): { pose: TableCameraPose; blend: number } | null {
    const goal = this.hasTarget ? 1 : 0;
    const step = dt / Math.max(0.0001, this.duration);
    if (this.progress < goal) this.progress = Math.min(goal, this.progress + step);
    else if (this.progress > goal) this.progress = Math.max(goal, this.progress - step);
    if (!this.hasTarget && this.progress <= 0) {
      this.progress = 0;
      this.pose = null;
      return null;
    }
    if (!this.pose) return null;
    return { pose: this.pose, blend: easeTableCamera(this.progress) };
  }
}
