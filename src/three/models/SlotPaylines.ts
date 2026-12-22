import * as THREE from 'three';
import type { SlotMachineConfig } from '../../slots/types';

interface LineVisual {
  id: number;
  material: THREE.MeshStandardMaterial;
  meshes: THREE.Mesh[];
}

export interface PaylineLayout {
  /** Centres horizontaux des rouleaux (3 ou 5). */
  reelCenters: readonly number[];
  rowPitch: number;
  z: number;
  /** Demi-largeur couverte par les barres (un peu au-delà des centres de rouleaux). */
  halfWidth: number;
}

/** Points (x, y locaux au groupe) d'une ligne de paiement : un point par rouleau. */
export function paylinePoints(line: { rows: readonly number[] }, layout: PaylineLayout): Array<{ x: number; y: number }> {
  return line.rows.map((row, reel) => ({
    x: layout.reelCenters[reel] ?? 0,
    y: (1 - row) * layout.rowPitch,
  }));
}

/**
 * Barres lumineuses des lignes de paiement, placées devant la vitre des rouleaux.
 * - Les lignes actives brillent faiblement.
 * - Les lignes gagnantes clignotent en or pendant l'animation de victoire.
 */
export class SlotPaylineOverlay {
  readonly group = new THREE.Group();
  private readonly lines: LineVisual[] = [];
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly winColor = new THREE.Color(0xffe08a);
  private flashTimer = 0;
  private activeCount: number;

  constructor(config: SlotMachineConfig, layout: PaylineLayout) {
    this.group.name = 'SlotPaylines';
    const barGeo = new THREE.BoxGeometry(1, 1, 1);
    const jointGeo = new THREE.SphereGeometry(1, 10, 8);
    this.disposables.push(barGeo, jointGeo);
    this.activeCount = Math.max(1, Math.min(config.paylines.length, 1));
    const thickness = 0.017;

    for (const line of config.paylines) {
      const material = new THREE.MeshStandardMaterial({
        color: config.theme.accentEmissive,
        emissive: config.theme.glow,
        emissiveIntensity: 0.4,
        roughness: 0.3,
        metalness: 0.2,
      });
      this.disposables.push(material);
      const meshes: THREE.Mesh[] = [];
      const pts = paylinePoints(line, layout);
      const points = pts.map((pt, reel) => {
        // Les extrémités débordent légèrement du premier/dernier rouleau comme sur le pupitre.
        const x = reel === 0 ? -layout.halfWidth : reel === pts.length - 1 ? layout.halfWidth : pt.x;
        return new THREE.Vector2(x, pt.y);
      });
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i] as THREE.Vector2;
        const b = points[i + 1] as THREE.Vector2;
        const len = a.distanceTo(b);
        const seg = new THREE.Mesh(barGeo, material);
        seg.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, layout.z);
        seg.scale.set(len + thickness, thickness, 0.005);
        seg.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
        seg.renderOrder = 3;
        this.group.add(seg);
        meshes.push(seg);
      }
      for (const p of points) {
        const joint = new THREE.Mesh(jointGeo, material);
        joint.position.set(p.x, p.y, layout.z);
        joint.scale.setScalar(thickness * 1.15);
        joint.renderOrder = 3;
        this.group.add(joint);
        meshes.push(joint);
      }
      for (const mesh of meshes) mesh.visible = false;
      this.lines.push({ id: line.id, material, meshes });
    }
  }

  /** Affiche les `count` premières lignes (les lignes actives du joueur). */
  setActive(count: number): void {
    this.activeCount = Math.max(0, Math.min(this.lines.length, count));
    if (this.flashTimer > 0) return;
    this.applyActive();
  }

  /** Applique la visibilité et la couleur dorée des lignes actives (hors clignotement). */
  private applyActive(): void {
    for (let i = 0; i < this.lines.length; i++) {
      const line = this.lines[i] as LineVisual;
      const active = i < this.activeCount;
      for (const mesh of line.meshes) mesh.visible = active;
      if (active) {
        // Lignes actives : trait doré lumineux, bien visible sur la vitre.
        line.material.color.set(this.winColor);
        line.material.emissive.set(this.winColor);
        line.material.emissiveIntensity = 0.85;
      }
    }
  }

  /** Fait clignoter les lignes gagnantes en or (la ligne centrale aussi en cas de jackpot). */
  flash(winningLineIds: number[], jackpot: boolean, duration = 2.4): void {
    const wonIds = new Set(winningLineIds);
    if (jackpot) wonIds.add(1);
    if (wonIds.size === 0) return;
    this.flashTimer = duration;
    for (const line of this.lines) {
      const won = wonIds.has(line.id);
      for (const mesh of line.meshes) mesh.visible = won;
      if (won) {
        line.material.color.set(this.winColor);
        line.material.emissive.set(this.winColor);
        line.material.emissiveIntensity = 2.6;
      }
    }
  }

  update(dt: number): void {
    if (this.flashTimer <= 0) return;
    this.flashTimer -= dt;
    if (this.flashTimer <= 0) {
      // Fin du gain : on restaure les lignes actives du joueur (et non un écran vide).
      this.flashTimer = 0;
      this.applyActive();
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.flashTimer * 14);
    const fade = Math.min(1, this.flashTimer / 0.3);
    for (const line of this.lines) {
      if (!line.meshes[0]?.visible) continue;
      line.material.emissiveIntensity = (1.2 + pulse * 2.4) * fade;
    }
  }

  get isFlashing(): boolean {
    return this.flashTimer > 0;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.group.clear();
  }
}
