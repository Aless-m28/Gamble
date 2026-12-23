import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  SEGMENTED_HIP_Y,
  SEGMENTED_PALETTES,
  buildSegmentedCharacter,
  resetStandingPose,
  segmentedSegmentCount,
  type SegmentedCharacter,
} from '../SegmentedCharacter';

function meshesOf(c: SegmentedCharacter): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  c.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
}

function trianglesOf(mesh: THREE.Mesh): number {
  const geo = mesh.geometry;
  return Math.floor((geo.index ? geo.index.count : (geo.getAttribute('position')?.count ?? 0)) / 3);
}

describe('Phase 37 — personnages en corps segmentés', () => {
  it('croupier détaillé : 12 segments distincts et hiérarchie articulée complète', () => {
    const rig = buildSegmentedCharacter('dealer', { palette: 0 });
    expect(rig.role).toBe('dealer');
    expect(rig.low).toBe(false);
    expect(rig.segments).toBe(12);
    expect(rig.segments).toBe(segmentedSegmentCount('dealer', false));
    expect(meshesOf(rig)).toHaveLength(12);
    const p = rig.parts;
    // Tête, torse, bras, avant-bras, mains, jambes : chaque partie est un pivot séparé.
    expect(p.head.parent).toBe(p.torso);
    expect(p.armL.parent).toBe(p.torso);
    expect(p.armR.parent).toBe(p.torso);
    expect(p.foreL).not.toBeNull();
    expect(p.foreR).not.toBeNull();
    expect(p.foreR!.parent).toBe(p.armR);
    expect(p.foreL!.parent).toBe(p.armL);
    expect(p.handR!.parent).toBe(p.foreR);
    expect(p.handL!.parent).toBe(p.foreL);
    expect(p.legL!.parent).toBe(rig.group);
    expect(p.legR!.parent).toBe(rig.group);
    expect(p.shinL!.parent).toBe(p.legL);
    expect(p.shinR!.parent).toBe(p.legR);
    expect(p.torso.position.y).toBeCloseTo(SEGMENTED_HIP_Y, 5);
    // Étape 6 : les hanches debout sont à hauteur de hanche, les pieds touchent le sol.
    expect(p.legL!.position.y).toBeCloseTo(SEGMENTED_HIP_Y, 5);
    expect(p.legR!.position.y).toBeCloseTo(SEGMENTED_HIP_Y, 5);
    const box = new THREE.Box3().setFromObject(rig.group);
    expect(box.min.y).toBeGreaterThan(-0.08);
    expect(box.min.y).toBeLessThan(0.06);
  });

  it('les segments sont fusionnés par partie : un matériau à couleurs par sommet, géométries riches', () => {
    const rig = buildSegmentedCharacter('dealer', { palette: 0 });
    const meshes = meshesOf(rig);
    let tris = 0;
    for (const m of meshes) {
      const geo = m.geometry;
      const col = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      expect(col, 'couleurs par sommet').toBeDefined();
      expect(col!.count).toBe(pos.count);
      const mat = m.material as THREE.MeshStandardMaterial;
      expect(mat.vertexColors).toBe(true);
      tris += trianglesOf(m);
    }
    // Version détaillée : visage, doigts, chaussures, revers… bien plus dense que l'ancien croupier (≈ 2 000 triangles).
    expect(tris).toBeGreaterThan(9000);
    // Les matériaux sont partagés entre segments (pas un matériau par maillage).
    const mats = new Set(meshes.map((m) => m.material));
    expect(mats.size).toBe(1);
  });

  it('qualité faible : version simplifiée à 6 segments (debout comme assis), sans coudes ni genoux', () => {
    const low = buildSegmentedCharacter('dealer', { palette: 0, low: true });
    expect(low.low).toBe(true);
    expect(low.segments).toBe(6);
    expect(meshesOf(low)).toHaveLength(6);
    expect(low.parts.foreL).toBeNull();
    expect(low.parts.foreR).toBeNull();
    expect(low.parts.handL).toBeNull();
    expect(low.parts.shinL).toBeNull();
    expect(low.parts.legL).not.toBeNull();

    // Étape 6 : le bot assis en qualité faible a aussi ses deux jambes complètes.
    const sitLow = buildSegmentedCharacter('bot-sit', { palette: 2, low: true });
    expect(sitLow.segments).toBe(6);
    expect(meshesOf(sitLow)).toHaveLength(6);
    expect(sitLow.parts.legL).not.toBeNull();
    expect(sitLow.parts.legR).not.toBeNull();
    expect(sitLow.parts.shinL).toBeNull();
    const sitLowBox = new THREE.Box3().setFromObject(sitLow.group);
    expect(sitLowBox.min.y).toBeGreaterThan(-0.06);
    expect(sitLowBox.min.y).toBeLessThan(0.05);

    const full = buildSegmentedCharacter('dealer', { palette: 0 });
    const lowTris = meshesOf(low).reduce((n, m) => n + trianglesOf(m), 0);
    const fullTris = meshesOf(full).reduce((n, m) => n + trianglesOf(m), 0);
    expect(lowTris).toBeLessThan(fullTris * 0.6);
  });

  it('bot assis : corps complet avec jambes, cuisses sur l’assise, pieds au sol, bras posés vers la table', () => {
    const rig = buildSegmentedCharacter('bot-sit', { palette: 3, variant: 2 });
    expect(rig.segments).toBe(10);
    expect(rig.segments).toBe(segmentedSegmentCount('bot-sit', false));
    expect(meshesOf(rig)).toHaveLength(10);
    expect(rig.parts.torso.position.y).toBeCloseTo(0.56, 5);
    expect(rig.parts.legL).not.toBeNull();
    expect(rig.parts.legR).not.toBeNull();
    expect(rig.parts.legL!.parent).toBe(rig.group);
    expect(rig.parts.legR!.parent).toBe(rig.group);
    expect(rig.parts.legL!.position.y).toBeCloseTo(0.56, 5);
    // Les pieds reposent au sol (pas de flottement, pas de jambe sous le plancher).
    const box = new THREE.Box3().setFromObject(rig.group);
    expect(box.min.y).toBeGreaterThan(-0.06);
    expect(box.min.y).toBeLessThan(0.05);
    expect(box.max.y).toBeGreaterThan(1.25);
    expect(rig.parts.head.parent).toBe(rig.parts.torso);
    expect(rig.parts.handL!.parent).toBe(rig.parts.foreL);
    // Bras posés par défaut vers le tapis.
    expect(rig.parts.armL.rotation.x).toBeLessThan(-0.8);
    expect(rig.parts.armR.rotation.x).toBeLessThan(-0.8);
    expect(rig.parts.foreL!.rotation.x).toBeCloseTo(-1.05, 3);
    // Les pivots tournent indépendamment (tête vers le joueur, avant-bras qui pousse).
    rig.parts.head.rotation.y = 0.4;
    rig.parts.foreR!.rotation.x = -0.8;
    expect(rig.parts.head.rotation.y).toBeCloseTo(0.4, 5);
    expect(rig.parts.foreR!.rotation.x).toBeCloseTo(-0.8, 5);
  });

  it('silhouettes variées : taille et corpulence changent l’échelle sans décoller les pieds', () => {
    const a = buildSegmentedCharacter('bot-sit', { palette: 1, variant: 1, girth: 0.94, height: 0.97 });
    const b = buildSegmentedCharacter('bot-sit', { palette: 4, variant: 3, girth: 1.06, height: 1.03 });
    expect(a.group.scale.x).toBeCloseTo(0.94, 4);
    expect(b.group.scale.x).toBeCloseTo(1.06, 4);
    expect(b.group.scale.y).toBeGreaterThan(a.group.scale.y);
    for (const rig of [a, b]) {
      const box = new THREE.Box3().setFromObject(rig.group);
      expect(box.min.y).toBeGreaterThan(-0.07);
      expect(box.min.y).toBeLessThan(0.06);
    }
  });

  it('visages et tenues variés : palettes et variantes donnent des couleurs et coiffures différentes', () => {
    const colorsOf = (palette: number, variant: number) => {
      const rig = buildSegmentedCharacter('walker', { palette, variant });
      const [torso, head] = meshesOf(rig);
      return {
        head: Array.from((head!.geometry.getAttribute('color') as THREE.BufferAttribute).array),
        torso: Array.from((torso!.geometry.getAttribute('color') as THREE.BufferAttribute).array),
      };
    };
    const a = colorsOf(0, 0);
    const b = colorsOf(1, 1);
    expect(a.head).not.toEqual(b.head);
    expect(a.torso).not.toEqual(b.torso);
    expect(SEGMENTED_PALETTES.length).toBeGreaterThanOrEqual(8);
    // Étape 6 : une robe longue n'est pas utilisée assise (elle traverserait l'assise).
    const sitDress = buildSegmentedCharacter('bot-sit', { palette: 0, variant: 0, look: 'dress' });
    const sitShirt = buildSegmentedCharacter('bot-sit', { palette: 0, variant: 0, look: 'shirt' });
    expect((sitDress.parts.torso.children[0] as THREE.Mesh).geometry).toBe((sitShirt.parts.torso.children[0] as THREE.Mesh).geometry);
    // 4 coiffures : les variantes 1 à 3 ajoutent mèche, chignon/frange ou carré long (plus de triangles que la coupe courte).
    const headTris = [0, 1, 2, 3].map((v) => {
      const rig = buildSegmentedCharacter('walker', { palette: 0, variant: v });
      return trianglesOf(meshesOf(rig)[1]!);
    });
    expect(headTris[1]).toBeGreaterThan(headTris[0]!);
    expect(headTris[2]).toBeGreaterThan(headTris[0]!);
    expect(headTris[3]).toBeGreaterThan(headTris[0]!);
  });

  it('met en cache et partage les géométries entre personnages identiques', () => {
    const a = buildSegmentedCharacter('dealer', { palette: 5 });
    const b = buildSegmentedCharacter('dealer', { palette: 5 });
    expect(a.group).not.toBe(b.group);
    expect(meshesOf(a)[0]!.geometry).toBe(meshesOf(b)[0]!.geometry);
    expect(meshesOf(a)[5]!.geometry).toBe(meshesOf(b)[5]!.geometry);
  });

  it('resetStandingPose remet les pivots debout à zéro', () => {
    const rig = buildSegmentedCharacter('dealer', { palette: 0 });
    rig.parts.armR.rotation.set(-1, 0.2, 0.3);
    rig.parts.foreR!.rotation.x = -0.9;
    rig.parts.handR!.rotation.x = -0.5;
    rig.parts.head.rotation.set(0.3, 0.4, 0.1);
    rig.parts.shinL!.rotation.x = 0.5;
    resetStandingPose(rig.parts);
    expect(rig.parts.armR.rotation.x).toBe(0);
    expect(rig.parts.foreR!.rotation.x).toBe(0);
    expect(rig.parts.handR!.rotation.x).toBe(0);
    expect(rig.parts.head.rotation.y).toBe(0);
    expect(rig.parts.shinL!.rotation.x).toBe(0);
  });
});
