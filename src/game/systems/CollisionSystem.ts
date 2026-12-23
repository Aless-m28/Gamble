/** Collisions simples : un cercle (le joueur) contre des rectangles alignés sur les axes (murs, mobilier). */

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Niveau de collision : 0 = rez-de-chaussée, 1 = étage, absent = les deux. */
  level?: 0 | 1;
  /** Un obstacle désactivé (porte d'ascenseur ouverte) ne bloque plus. */
  enabled?: boolean;
}

export interface Vec2 {
  x: number;
  z: number;
}

export class CollisionSystem {
  private readonly boxes: AABB[] = [];
  private activeLevel: 0 | 1 | undefined = undefined;

  constructor(boxes: AABB[] = []) {
    for (const b of boxes) this.add(b);
  }

  add(box: AABB): void {
    // Normalise les bornes : un rectangle fourni à l'envers (minZ > maxZ) reste bloquant.
    this.boxes.push({
      ...box,
      minX: Math.min(box.minX, box.maxX),
      maxX: Math.max(box.minX, box.maxX),
      minZ: Math.min(box.minZ, box.maxZ),
      maxZ: Math.max(box.minZ, box.maxZ),
    });
  }

  /** Filtre les collisions sur un niveau (undefined = tous, compatibilité). */
  setLevel(level: 0 | 1 | undefined): void {
    this.activeLevel = level;
  }

  /** Pousse un cercle hors de tous les rectangles et renvoie la position corrigée. */
  resolveCircle(position: Vec2, radius: number): Vec2 {
    let { x, z } = position;
    for (const b of this.boxes) {
      if (b.enabled === false) continue;
      if (this.activeLevel !== undefined && b.level !== undefined && b.level !== this.activeLevel) continue;
      const closestX = Math.max(b.minX, Math.min(x, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq >= radius * radius) continue;

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        x += (dx / dist) * push;
        z += (dz / dist) * push;
      } else {
        // Centre du cercle à l'intérieur du rectangle : sortie par le bord le plus proche.
        const left = x - b.minX;
        const right = b.maxX - x;
        const top = z - b.minZ;
        const bottom = b.maxZ - z;
        const min = Math.min(left, right, top, bottom);
        if (min === left) x = b.minX - radius;
        else if (min === right) x = b.maxX + radius;
        else if (min === top) z = b.minZ - radius;
        else z = b.maxZ + radius;
      }
    }
    return { x, z };
  }

  /**
   * Déplace le cercle avec glissement le long des obstacles :
   * on résout d'abord en X puis en Z pour conserver la composante libre du mouvement.
   */
  move(position: Vec2, delta: Vec2, radius: number): Vec2 {
    let p = this.resolveCircle({ x: position.x + delta.x, z: position.z }, radius);
    p = this.resolveCircle({ x: p.x, z: p.z + delta.z }, radius);
    return p;
  }

  count(): number {
    return this.boxes.length;
  }
}
