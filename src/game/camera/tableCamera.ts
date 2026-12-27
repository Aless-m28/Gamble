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
  | 'quiz'
  | 'switch'
  | 'auction'
  | 'cascades'
  | 'baccarat-royal'
  | 'threecard'
  | 'letitride'
  | 'caribbeanstud'
  | 'casinowar'
  | 'anchor';

/**
 * Phase 37 — deux cadrages pour les tables jouables : `top` (défaut, vue de
 * dessus à la verticale du tapis) et `seat` (vue depuis le siège du joueur,
 * Phase 36, conservée en option).
 */
export type TableCameraView = 'top' | 'seat';

export interface TableCameraSpec {
  kind: TableCameraKind;
  /** Position au sol de la table (ou position monde de l'ancre pour `anchor`). */
  x: number;
  z: number;
  /** Orientation de la table (radians). Le joueur se place côté +Z local. */
  rotationY?: number;
  /** Hauteur monde de l'ancre (uniquement pour `kind: 'anchor'`). */
  y?: number;
  /** Étape 3 : hauteur du sol de la salle (0 = rez-de-chaussée, 4 = étage). */
  floorY?: number;
  /** Cadrage demandé (défaut : `seat` ; les tables jouables passent `top` par défaut). */
  view?: TableCameraView;
  /** Rapport largeur/hauteur de l'écran : en vue de dessus étroite, la caméra recule pour cadrer tout le tapis. */
  aspect?: number;
  /** Lot 52 — hauteur de l'écran en pixels CSS : sur téléphone, cadre le tapis au-dessus du dock. */
  height?: number;
}

export interface TableCameraPose {
  eye: THREE.Vector3;
  look: THREE.Vector3;
  /** Vecteur « haut » de la caméra (0,0,-1 local en vue de dessus : croupier en haut de l'écran). */
  up: THREE.Vector3;
  fov: number;
}

interface CameraProfile {
  eyeY: number;
  dist: number;
  lookY: number;
  /** Décalage du regard vers le croupier (côté -Z local) pour le cadrer dans le champ. */
  lookZ?: number;
  fov: number;
  offsetX?: number;
}

/**
 * Phase 36 — vue depuis le siège du joueur : l'œil descend à hauteur d'assise
 * (1,6–1,8 m) et recule pour cadrer le tapis au premier plan, le croupier au
 * fond et les sièges voisins sur les côtés. Les machines et bornes gardent
 * un cadrage frontal légèrement au-dessus.
 */
const PROFILES: Record<Exclude<TableCameraKind, 'anchor'>, CameraProfile> = {
  blackjack: { eyeY: 1.72, dist: 2.55, lookY: 0.88, lookZ: -0.48, fov: 58 },
  poker: { eyeY: 1.76, dist: 2.75, lookY: 0.88, lookZ: -0.48, fov: 58 },
  baccarat: { eyeY: 1.72, dist: 2.55, lookY: 0.88, lookZ: -0.48, fov: 58 },
  roulette: { eyeY: 1.72, dist: 2.8, lookY: 0.88, lookZ: -0.4, fov: 58, offsetX: 0.2 },
  craps: { eyeY: 1.76, dist: 3.1, lookY: 0.9, lookZ: -0.42, fov: 58, offsetX: 0.25 },
  p12: { eyeY: 1.72, dist: 2.8, lookY: 0.95, lookZ: -0.38, fov: 58 },
  machine: { eyeY: 1.6, dist: 2.35, lookY: 1.3, fov: 60 },
  kiosk: { eyeY: 1.7, dist: 2.6, lookY: 1.05, fov: 58 },
  // Phase 40 — tables et scènes spéciales jouables en vue 3D.
  switch: { eyeY: 1.72, dist: 2.55, lookY: 0.88, lookZ: -0.48, fov: 58 },
  'baccarat-royal': { eyeY: 1.72, dist: 2.55, lookY: 0.88, lookZ: -0.48, fov: 58 },
  // Phase 48 — Le Stud : Three Card Poker (table ronde) et Let It Ride (table ovale).
  threecard: { eyeY: 1.72, dist: 2.55, lookY: 0.88, lookZ: -0.48, fov: 58 },
  letitride: { eyeY: 1.76, dist: 2.75, lookY: 0.88, lookZ: -0.48, fov: 58 },
  caribbeanstud: { eyeY: 1.74, dist: 2.7, lookY: 0.88, lookZ: -0.48, fov: 58 },
  casinowar: { eyeY: 1.72, dist: 2.55, lookY: 0.88, lookZ: -0.48, fov: 58 },
  quiz: { eyeY: 2.3, dist: 4.8, lookY: 1.25, lookZ: -1.4, fov: 56 },
  auction: { eyeY: 2.1, dist: 5.8, lookY: 1.3, lookZ: -3.4, fov: 56 },
  cascades: { eyeY: 1.78, dist: 3.1, lookY: 1.18, fov: 56 },
};

/**
 * Phase 37 — vue de dessus : caméra à la verticale du tapis (4,20 m, soit
 * 3,27 m au-dessus du feutre), objectif 60° : le tapis occupe ~3,78 m de haut
 * (tout le feutre, les sièges, les cartes et les jetons) et reste droit
 * (croupier en haut, joueur en bas, aucun lacet).
 */
const TOP_PROFILES: Partial<Record<Exclude<TableCameraKind, 'anchor'>, { eyeY: number; lookY: number; fov: number; lookZ?: number }>> = {
  blackjack: { eyeY: 4.2, lookY: 0.93, fov: 60 },
  // Étape 9 — cadrage élargi (86°) et œil remonté à 4,45 m (sous les suspensions de la salle,
  // ~4,5 m), regard ramené vers le joueur : les cartes du joueur et tout le tableau restent
  // au-dessus du panneau du bas du HUD, les 4 adversaires et le croupier restent cadrés.
  poker: { eyeY: 4.45, lookY: 0.93, fov: 86, lookZ: -0.1 },
  baccarat: { eyeY: 4.2, lookY: 0.93, fov: 60 },
  roulette: { eyeY: 4.2, lookY: 0.93, fov: 60 },
  craps: { eyeY: 4.2, lookY: 0.93, fov: 60 },
  // Phase 40 — vue de dessus des tables spéciales (Switch, Baccarat Royal) et
  // plongée haute sur la scène du Studio et l'estrade des Enchères.
  switch: { eyeY: 4.2, lookY: 0.93, fov: 60 },
  'baccarat-royal': { eyeY: 4.2, lookY: 0.93, fov: 60 },
  threecard: { eyeY: 4.2, lookY: 0.93, fov: 60 },
  letitride: { eyeY: 4.2, lookY: 0.93, fov: 60 },
  caribbeanstud: { eyeY: 4.2, lookY: 0.93, fov: 60 },
  casinowar: { eyeY: 4.2, lookY: 0.93, fov: 60 },
  quiz: { eyeY: 9.4, lookY: 1.2, fov: 58, lookZ: -2.0 },
  auction: { eyeY: 10.0, lookY: 1.2, fov: 58, lookZ: -2.4 },
};

/** Demi-largeur minimale (m) à cadrer en vue de dessus du poker (cartes des sièges latéraux). */
export const POKER_TOP_MIN_HALF_WIDTH = 2.25;

/** Lot 40 — demi-largeur minimale (m) pour cadrer toute la table de roulette en portrait. */
export const ROULETTE_TOP_MIN_HALF_WIDTH = 2.1;

/** Tables jouables qui disposent de la vue de dessus. */
export const TOP_CAMERA_KINDS: ReadonlyArray<Exclude<TableCameraKind, 'anchor'>> = [
  'blackjack',
  'poker',
  'baccarat',
  'roulette',
  'craps',
  'switch',
  'baccarat-royal',
  'threecard',
  'letitride',
  'caribbeanstud',
  'casinowar',
  'quiz',
  'auction',
];

/** Vrai si la table accepte la vue de dessus (poker, blackjack, baccara, roulette, craps). */
export function isTopCameraKind(kind: TableCameraKind): boolean {
  return (TOP_CAMERA_KINDS as ReadonlyArray<string>).includes(kind);
}

/** Types de tables jouées « assis » (vue siège avec croupier au fond). */
export const SEAT_CAMERA_KINDS: ReadonlyArray<Exclude<TableCameraKind, 'anchor'>> = [
  'blackjack',
  'poker',
  'baccarat',
  'roulette',
  'craps',
  'p12',
  'switch',
  'baccarat-royal',
  'threecard',
  'letitride',
  'caribbeanstud',
  'casinowar',
];

/** Traduit le type d'une table (`data/tables`) en type de caméra, ou null si l'objet n'est pas une table. */
export function tableCameraKindFor(kind: string): TableCameraKind | null {
  switch (kind) {
    case 'blackjack':
    case 'poker':
    case 'baccarat':
    case 'roulette':
    case 'craps':
    case 'p12':
    case 'quiz':
    case 'switch':
    case 'auction':
    case 'cascades':
    case 'baccarat-royal':
    case 'threecard':
    case 'letitride':
    case 'caribbeanstud':
    case 'casinowar':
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
  const floorY = spec.floorY ?? 0;
  if (spec.kind === 'anchor') {
    // Ancre posée devant l'objet (machine astrale, borne) : on monte au-dessus
    // et on recule côté joueur (+Z) pour cadrer l'objet au centre.
    const y = (spec.y ?? 1.2) + floorY;
    return {
      eye: new THREE.Vector3(spec.x, y + 0.8, spec.z + 2.0),
      look: new THREE.Vector3(spec.x, y - 0.3, spec.z - 0.25),
      up: new THREE.Vector3(0, 1, 0),
      fov: 60,
    };
  }
  const ry = spec.rotationY ?? 0;
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  const toWorld = (x: number, y: number, z: number) =>
    new THREE.Vector3(spec.x + x * cos + z * sin, y + floorY, spec.z - x * sin + z * cos);
  // Phase 37 — vue de dessus : œil à la verticale du centre du tapis, regard
  // vers le bas, « haut » de l'image aligné sur le côté croupier (-Z local).
  const top = spec.view === 'top' ? TOP_PROFILES[spec.kind] : undefined;
  if (top) {
    let tz = top.lookZ ?? 0;
    const eyeY = top.eyeY;
    let fov = top.fov;
    const dist = top.eyeY - top.lookY;
    // Poker sur écran étroit (mobile portrait) : on élargit le champ pour que les cartes
    // des sièges latéraux et du joueur tiennent dans le cadre, sans monter la caméra.
    // La hauteur d'œil reste sous les suspensions de salle (~4,5 m au-dessus du tapis) :
    // au-delà, leur abat-jour masque la moitié basse de la table (cartes latérales et joueur).
    const minHalfWidth =
      spec.kind === 'poker'
        ? POKER_TOP_MIN_HALF_WIDTH
        : spec.kind === 'roulette'
          ? ROULETTE_TOP_MIN_HALF_WIDTH
          : 0;
    if (spec.aspect && spec.aspect > 0) {
      const baseTan = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
      let tanHalf = baseTan;
      if (minHalfWidth > 0) {
        const neededTan = minHalfWidth / (dist * spec.aspect);
        // Plafond à 112° : évite une distorsion extrême sur les écrans très étroits.
        tanHalf = Math.max(tanHalf, Math.min(Math.tan(THREE.MathUtils.degToRad(112) / 2), neededTan));
      }
      // Lot 52 — téléphone (hauteur ≤ 900 px) : l'en-tête et la bannière recouvrent le haut de
      // l'écran, le dock recouvre le bas. On cadre les cartes (croupier −1,10 m → joueur +1,10 m)
      // dans une bande verticale sûre, entièrement au-dessus du dock et sous la bannière.
      const compact = typeof spec.height === 'number' && spec.height > 0 && spec.height <= 900;
      if (compact) {
        const landscape = spec.aspect >= 1;
        const bandTop = landscape ? 0.38 : 0.26;
        const bandBottom = landscape ? 0.7 : 0.64;
        const bandHalf = (bandBottom - bandTop) / 2;
        const neededTan = 1.1 / (bandHalf * dist);
        // Plafond à 104° (112° pour le poker déjà élargi) : cartes nettes et lisibles.
        const cap = minHalfWidth > 0 ? 112 : 104;
        tanHalf = Math.max(tanHalf, Math.min(Math.tan(THREE.MathUtils.degToRad(cap) / 2), neededTan));
        const h = dist * tanHalf;
        const bandMid = (bandTop + bandBottom) / 2;
        tz += (0.5 - bandMid) * 2 * h;
      }
      if (tanHalf !== baseTan) fov = THREE.MathUtils.radToDeg(2 * Math.atan(tanHalf));
    }
    return {
      eye: toWorld(0, eyeY, tz),
      look: toWorld(0, top.lookY, tz),
      up: new THREE.Vector3(-sin, 0, -cos),
      fov,
    };
  }
  const p = PROFILES[spec.kind];
  const lx = p.offsetX ?? 0;
  const lz = p.lookZ ?? 0;
  return {
    eye: toWorld(lx, p.eyeY, p.dist),
    look: toWorld(lx, p.lookY, lz),
    up: new THREE.Vector3(0, 1, 0),
    fov: p.fov,
  };
}

/** Plans de caméra doux qui accompagnent chaque étape d'une main. */
export type TableCameraMood = 'none' | 'dealer' | 'center' | 'wheel' | 'dice' | 'winner';

interface CameraAccent {
  /** Décalage latéral du regard (mètres, repère local de la table). */
  lookX: number;
  /** Décalage du regard vers le croupier (-Z local). */
  lookZ: number;
  /** Facteur de zoom : < 1 rapproche la caméra du regard. */
  zoom: number;
}

const MOOD_ACCENTS: Record<TableCameraMood, CameraAccent> = {
  none: { lookX: 0, lookZ: 0, zoom: 1 },
  dealer: { lookX: 0, lookZ: -0.28, zoom: 0.82 },
  center: { lookX: 0, lookZ: 0.04, zoom: 0.88 },
  wheel: { lookX: 0.22, lookZ: -0.12, zoom: 0.78 },
  dice: { lookX: 0.12, lookZ: -0.04, zoom: 0.82 },
  winner: { lookX: 0, lookZ: 0.3, zoom: 0.86 },
};

/** Durée de transition (s) entre deux plans de caméra. */
export const TABLE_MOOD_BLEND = 1.1;

/** Amplitude du léger travelling latéral (m) et vitesse (rad/s). */
const SWAY_AMPLITUDE = 0.07;
/** Vue de dessus : travelling réduit pour garder les cartes et zones stables. */
const SWAY_AMPLITUDE_TOP = 0.02;
const SWAY_SPEED = 0.32;

/**
 * Chef opérateur de la vue de table (Phase 36) : applique un léger travelling
 * latéral permanent et des gros plans doux (croupier, cartes, roue, dés,
 * pot) sans jamais quitter la table. Logique pure, testable sans WebGL.
 */
export class TableCameraDirector {
  private spec: TableCameraSpec | null = null;
  private mood: TableCameraMood = 'none';
  private accent: CameraAccent = { ...MOOD_ACCENTS.none };
  private clock = 0;

  setSpec(spec: TableCameraSpec): void {
    this.spec = spec;
  }

  get currentMood(): TableCameraMood {
    return this.mood;
  }

  setMood(mood: TableCameraMood): void {
    this.mood = mood;
  }

  /** Avance le travelling et l'interpolation vers le plan courant, puis renvoie la pose. */
  update(dt: number, base: TableCameraPose): TableCameraPose {
    this.clock += dt;
    // Phase 37 : en vue de dessus, le plan « center » (repos de la vue siège)
    // n'applique aucun décalage : la caméra revient exactement à la verticale.
    const activeMood: TableCameraMood = this.spec?.view === 'top' && this.mood === 'center' ? 'none' : this.mood;
    const goal = MOOD_ACCENTS[activeMood];
    const k = Math.min(1, dt / TABLE_MOOD_BLEND || 1);
    // Interpolation exponentielle stable quel que soit le pas de temps.
    this.accent.lookX += (goal.lookX - this.accent.lookX) * k;
    this.accent.lookZ += (goal.lookZ - this.accent.lookZ) * k;
    this.accent.zoom += (goal.zoom - this.accent.zoom) * k;
    const ry = this.spec?.rotationY ?? 0;
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    const sway = Math.sin(this.clock * SWAY_SPEED) * (this.spec?.view === 'top' ? SWAY_AMPLITUDE_TOP : SWAY_AMPLITUDE);
    const lx = this.accent.lookX + sway;
    const lz = this.accent.lookZ;
    const dx = lx * cos + lz * sin;
    const dz = -lx * sin + lz * cos;
    const look = base.look.clone().add(new THREE.Vector3(dx, 0, dz));
    // Zoom autour du nouveau regard : l'œil se rapproche sans traverser la table.
    const eye = look.clone().add(base.eye.clone().sub(base.look).multiplyScalar(this.accent.zoom));
    return { eye, look, up: base.up.clone(), fov: base.fov };
  }
}

/**
 * Point de l'écran (fractions 0..1, origine en haut à gauche) d'un point 3D
 * local de la table, pour le cadrage `view` (défaut : siège) et l'humeur `mood`.
 * Projection déterministe (sans le travelling) : les zones restent calées sur
 * le tapis, y compris en vue de dessus.
 */
export function tableScreenPoint(
  kind: TableCameraKind,
  local: { x: number; y?: number; z: number },
  aspect = 16 / 9,
  mood: TableCameraMood = 'none',
  view: TableCameraView = 'seat',
  height?: number,
): { x: number; y: number } {
  const spec: TableCameraSpec = { kind, x: 0, z: 0, rotationY: 0, view, aspect, ...(height !== undefined ? { height } : {}) };
  const base = computeTablePose(spec);
  const acc = MOOD_ACCENTS[view === 'top' && mood === 'center' ? 'none' : mood];
  const look = base.look.clone().add(new THREE.Vector3(acc.lookX, 0, acc.lookZ));
  const eye = look.clone().add(base.eye.clone().sub(base.look).multiplyScalar(acc.zoom));
  const cam = new THREE.PerspectiveCamera(base.fov, Math.max(0.4, aspect), 0.1, 60);
  cam.up.copy(base.up);
  cam.position.copy(eye);
  cam.lookAt(look);
  cam.updateMatrixWorld(true);
  const v = new THREE.Vector3(local.x, local.y ?? 0.93, local.z).project(cam);
  return {
    x: Math.min(0.98, Math.max(0.02, (v.x + 1) / 2)),
    y: Math.min(0.98, Math.max(0.02, (1 - v.y) / 2)),
  };
}

/**
 * Rig de caméra de table : gère la montée (0,6 s, easing) quand une interface
 * de table s'ouvre et le retour à la vue normale quand elle se ferme.
 * Logique pure : aucune dépendance au joueur ni au renderer.
 */
export class TableCameraRig {
  private spec: TableCameraSpec | null = null;
  private pose: TableCameraPose | null = null;
  /** Avancement brut 0..1 vers la pose de table (mis à l'échelle par l'easing). */
  private progress = 0;
  private hasTarget = false;
  private readonly duration: number;
  private readonly director = new TableCameraDirector();

  constructor(duration = TABLE_CAMERA_DURATION) {
    this.duration = duration;
  }

  /** Active la vue de table (ou change de cible sans repartir de zéro). */
  focus(spec: TableCameraSpec): void {
    const withView: TableCameraSpec = { ...spec, view: spec.view ?? 'seat' };
    this.spec = withView;
    this.pose = computeTablePose(withView);
    this.hasTarget = true;
    this.director.setSpec(withView);
  }

  /** Change le cadrage (vue de dessus / vue au siège) sans quitter la table. */
  setView(view: TableCameraView): void {
    if (!this.spec || this.spec.view === view) return;
    this.spec = { ...this.spec, view };
    this.pose = computeTablePose(this.spec);
    this.director.setSpec(this.spec);
  }

  /** Met à jour le ratio (et la hauteur) de l'écran sans quitter la table. */
  setAspect(aspect: number, height?: number): void {
    if (!this.spec || !Number.isFinite(aspect) || aspect <= 0) return;
    const nextHeight = height !== undefined && height > 0 ? height : this.spec.height;
    if (this.spec.aspect === aspect && this.spec.height === nextHeight) return;
    this.spec = { ...this.spec, aspect, ...(nextHeight !== undefined ? { height: nextHeight } : {}) };
    this.pose = computeTablePose(this.spec);
    this.director.setSpec(this.spec);
  }

  /** Cadrage courant (`seat` par défaut tant qu'aucune table n'est visée). */
  get view(): TableCameraView {
    return this.spec?.view ?? 'seat';
  }

  /** Demande un plan doux (croupier, cartes, roue, dés, pot) sans quitter la table. */
  setMood(mood: TableCameraMood): void {
    this.director.setMood(mood);
  }

  get mood(): TableCameraMood {
    return this.director.currentMood;
  }

  /** Demande le retour à la vue normale (le rig termine l'animation). */
  release(): void {
    this.hasTarget = false;
    this.director.setMood('none');
  }

  /** Retour immédiat à la vue normale (téléportation, reset). */
  reset(): void {
    this.hasTarget = false;
    this.progress = 0;
    this.pose = null;
    this.spec = null;
    this.director.setMood('none');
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
   * Avance l'animation de `dt` secondes. Renvoie la pose de table (avec le
   * travelling et le plan courant) et le mélange easé, ou null si la caméra
   * doit rester sur la vue normale.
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
    return { pose: this.director.update(dt, this.pose), blend: easeTableCamera(this.progress) };
  }
}
