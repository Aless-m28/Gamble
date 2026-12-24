import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { stripPokerCenterMedallion } from '../pokerMedallion';
// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';

describe('Étape 10 — médaillon central du poker retiré des tables', () => {
  it('retire medaillon, medaillon_or et medaillon_losange sans toucher au reste', () => {
    const root = new THREE.Group();
    for (const name of ['feutre', 'medaillon', 'medaillon_or', 'medaillon_losange', 'medaillon_losange.001', 'liseré_or', 'bordure']) {
      const o = new THREE.Object3D();
      o.name = name;
      root.add(o);
    }
    expect(stripPokerCenterMedallion(root)).toBe(4);
    expect(root.children.map((c) => c.name)).toEqual(['feutre', 'liseré_or', 'bordure']);
  });

  it('les générateurs Blender ne créent plus de médaillon pour le poker', () => {
    const tables = readFileSync('tools/blender/tables.py', 'utf8');
    const p20 = readFileSync('tools/blender/p20.py', 'utf8');
    expect(tables).toContain('if kind != "poker":');
    expect(p20).toContain('if kind != "poker":');
  });
});
