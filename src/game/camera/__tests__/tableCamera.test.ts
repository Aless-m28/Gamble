import { describe, expect, it } from 'vitest';
import {
  TABLE_CAMERA_DURATION,
  TableCameraRig,
  computeTablePose,
  easeTableCamera,
  tableCameraKindFor,
  type TableCameraKind,
} from '../tableCamera';

describe('caméra de table — poses', () => {
  const kinds: Array<Exclude<TableCameraKind, 'anchor'>> = [
    'blackjack',
    'poker',
    'baccarat',
    'roulette',
    'craps',
    'p12',
    'machine',
    'kiosk',
  ];

  it('monte au-dessus de la table et regarde vers le bas (plongée douce)', () => {
    for (const kind of kinds) {
      const pose = computeTablePose({ kind, x: 3, z: -12, rotationY: 0 });
      // La caméra est nettement au-dessus du regard de marche (1,62 m) et au-dessus de la table.
      expect(pose.eye.y).toBeGreaterThan(1.9);
      expect(pose.eye.y).toBeGreaterThan(pose.look.y + 0.5);
      // Plongée douce : pente verticale modérée (entre ~15° et ~40°).
      const run = pose.eye.z - pose.look.z;
      const pitch = Math.atan2(pose.eye.y - pose.look.y, Math.max(0.001, run));
      expect(pitch).toBeGreaterThan(0.2);
      expect(pitch).toBeLessThan(0.75);
      expect(pose.fov).toBeGreaterThan(55);
    }
  });

  it('centre la table dans le regard, côté joueur (+Z local)', () => {
    for (const kind of kinds) {
      const pose = computeTablePose({ kind, x: 3, z: -12, rotationY: 0 });
      // Table centrée : le regard tombe sur l'axe de la table (seul un léger décalage X est permis).
      expect(Math.abs(pose.look.x - 3)).toBeLessThanOrEqual(0.3);
      expect(Math.abs(pose.look.z - -12)).toBeLessThanOrEqual(0.05);
      // Œil reculé du côté du joueur.
      expect(pose.eye.z).toBeGreaterThan(-12 + 1.5);
      expect(Math.abs(pose.eye.x - pose.look.x)).toBeLessThan(0.001);
    }
  });

  it('respecte la rotation de la table (œil côté +Z local)', () => {
    const ry = Math.PI / 2;
    const pose = computeTablePose({ kind: 'blackjack', x: 10, z: 5, rotationY: ry });
    // +Z local tourné de 90° donne +X monde.
    expect(pose.eye.x).toBeGreaterThan(10 + 2);
    expect(pose.eye.z).toBeCloseTo(5, 5);
    expect(pose.look.x).toBeCloseTo(10, 5);
    expect(pose.look.z).toBeCloseTo(5, 5);
    expect(pose.eye.y).toBeGreaterThan(pose.look.y);
  });

  it('cadre les machines astrales et bornes depuis leur ancre', () => {
    const pose = computeTablePose({ kind: 'anchor', x: 44, y: 1.55, z: -14 });
    expect(pose.eye.y).toBeGreaterThan(pose.look.y + 0.5);
    expect(pose.eye.z).toBeGreaterThan(-14);
    expect(Math.abs(pose.look.x - 44)).toBeLessThan(0.001);
    expect(pose.look.z).toBeLessThan(-14);
    expect(pose.fov).toBe(60);
  });

  it('associe chaque type de table à une vue dédiée', () => {
    expect(tableCameraKindFor('blackjack')).toBe('blackjack');
    expect(tableCameraKindFor('poker')).toBe('poker');
    expect(tableCameraKindFor('baccarat')).toBe('baccarat');
    expect(tableCameraKindFor('roulette')).toBe('roulette');
    expect(tableCameraKindFor('craps')).toBe('craps');
    expect(tableCameraKindFor('p12')).toBe('p12');
    // Les objets non jouables (accueil, fontaine…) passent par la vue d'ancre.
    expect(tableCameraKindFor('reception')).toBeNull();
    expect(tableCameraKindFor('fountain')).toBeNull();
  });
});

describe('caméra de table — rig et animation', () => {
  it('monte en 0,6 s avec easing puis revient à la fermeture', () => {
    expect(TABLE_CAMERA_DURATION).toBe(0.6);
    const rig = new TableCameraRig();
    expect(rig.idle).toBe(true);
    expect(rig.update(1 / 60)).toBeNull();

    rig.focus({ kind: 'poker', x: -8.4, z: -11.5, rotationY: 0 });
    expect(rig.focused).toBe(true);

    // Départ progressif : après 0,15 s (25 %), le mélange easé est encore faible.
    const early = rig.update(0.15);
    expect(early).not.toBeNull();
    expect(early!.blend).toBeCloseTo(easeTableCamera(0.25), 5);
    expect(early!.blend).toBeLessThan(0.25);

    // Mi-parcours : 0,3 s → moitié du mélange.
    const mid = rig.update(0.15);
    expect(mid!.blend).toBeCloseTo(0.5, 5);

    // Fin : 0,6 s → pose de table complète.
    const end = rig.update(0.3);
    expect(end!.blend).toBeCloseTo(1, 5);
    expect(end!.pose.eye.y).toBeGreaterThan(2);
    expect(rig.idle).toBe(false);

    // La fermeture (Échap / Fermer) déclenche le retour, sans à-coup.
    rig.release();
    expect(rig.focused).toBe(false);
    expect(rig.idle).toBe(false);
    const back1 = rig.update(0.3);
    expect(back1!.blend).toBeCloseTo(0.5, 5);
    const back2 = rig.update(0.3);
    expect(back2).toBeNull();
    expect(rig.idle).toBe(true);
    expect(rig.blend).toBe(0);
  });

  it('reste sur la vue normale après un reset immédiat (téléportation)', () => {
    const rig = new TableCameraRig();
    rig.focus({ kind: 'roulette', x: 0.6, z: -12, rotationY: 0 });
    rig.update(0.6);
    expect(rig.blend).toBe(1);
    rig.reset();
    expect(rig.idle).toBe(true);
    expect(rig.update(0.1)).toBeNull();
  });

  it('change de table sans redescente quand on passe d’une table à une autre', () => {
    const rig = new TableCameraRig();
    rig.focus({ kind: 'blackjack', x: -17.2, z: -11.5, rotationY: 0 });
    rig.update(0.6);
    const first = rig.update(0)!;
    expect(first.pose.look.x).toBeCloseTo(-17.2, 5);
    rig.focus({ kind: 'poker', x: -8.4, z: -11.5, rotationY: 0 });
    const second = rig.update(0)!;
    expect(second.blend).toBe(1);
    expect(second.pose.look.x).toBeCloseTo(-8.4, 5);
  });

  it('easeTableCamera est bornée et symétrique', () => {
    expect(easeTableCamera(0)).toBe(0);
    expect(easeTableCamera(0.5)).toBe(0.5);
    expect(easeTableCamera(1)).toBe(1);
    expect(easeTableCamera(-1)).toBe(0);
    expect(easeTableCamera(2)).toBe(1);
    expect(easeTableCamera(0.25)).toBeCloseTo(1 - easeTableCamera(0.75), 6);
  });
});
