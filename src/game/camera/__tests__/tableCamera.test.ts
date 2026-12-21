import { describe, expect, it } from 'vitest';
import {
  TABLE_CAMERA_DURATION,
  TableCameraRig,
  SEAT_CAMERA_KINDS,
  TableCameraDirector,
  computeTablePose,
  easeTableCamera,
  tableCameraKindFor,
  tableScreenPoint,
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

  it('vue depuis le siège du joueur : œil bas et reculé, regard vers le tapis et le croupier', () => {
    for (const kind of SEAT_CAMERA_KINDS) {
      const pose = computeTablePose({ kind, x: 3, z: -12, rotationY: 0 });
      // Œil à hauteur d'assise (1,6–1,8 m), plus bas qu'avant mais au-dessus du tapis.
      expect(pose.eye.y).toBeGreaterThan(1.5);
      expect(pose.eye.y).toBeLessThan(1.9);
      expect(pose.eye.y).toBeGreaterThan(pose.look.y + 0.4);
      // Plongée douce : pente verticale modérée (environ 10° à 35°).
      const run = pose.eye.z - pose.look.z;
      const pitch = Math.atan2(pose.eye.y - pose.look.y, Math.max(0.001, run));
      expect(pitch).toBeGreaterThan(0.12);
      expect(pitch).toBeLessThan(0.65);
      expect(pose.fov).toBeGreaterThan(52);
      // Le regard est porté vers le croupier (côté -Z local) pour le cadrer au fond.
      expect(pose.look.z).toBeLessThan(-0.2);
      // L'œil est reculé côté joueur, juste derrière le bord du tapis.
      expect(pose.eye.z - -12).toBeGreaterThan(2.4);
    }
  });

  it('centre la table dans le regard, côté joueur (+Z local)', () => {
    for (const kind of kinds) {
      const pose = computeTablePose({ kind, x: 3, z: -12, rotationY: 0 });
      // Table centrée : le regard tombe sur l'axe de la table (seul un léger décalage X est permis).
      expect(Math.abs(pose.look.x - 3)).toBeLessThanOrEqual(0.3);
      // Œil reculé du côté du joueur.
      expect(pose.eye.z).toBeGreaterThan(-12 + 1.5);
      expect(Math.abs(pose.eye.x - pose.look.x)).toBeLessThan(0.06);
      expect(pose.eye.y).toBeGreaterThan(pose.look.y);
    }
    for (const kind of ['machine', 'kiosk'] as const) {
      const pose = computeTablePose({ kind, x: 3, z: -12, rotationY: 0 });
      expect(pose.eye.y).toBeGreaterThan(pose.look.y + 0.25);
      expect(pose.eye.z).toBeGreaterThan(-12);
    }
  });

  it('respecte la rotation de la table (œil côté +Z local)', () => {
    const ry = Math.PI / 2;
    const pose = computeTablePose({ kind: 'blackjack', x: 10, z: 5, rotationY: ry });
    // +Z local tourné de 90° donne +X monde ; le regard porté vers -Z local part vers -X.
    expect(pose.eye.x).toBeGreaterThan(10 + 1.9);
    expect(pose.eye.z).toBeCloseTo(5, 5);
    expect(pose.look.x).toBeCloseTo(10 - 0.48, 5);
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
    expect(end!.pose.eye.y).toBeGreaterThan(1.4);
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
    expect(Math.abs(first.pose.look.x - -17.2)).toBeLessThan(0.1);
    rig.focus({ kind: 'poker', x: -8.4, z: -11.5, rotationY: 0 });
    const second = rig.update(0)!;
    expect(second.blend).toBe(1);
    expect(Math.abs(second.pose.look.x - -8.4)).toBeLessThan(0.1);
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

describe('caméra de table — chef opérateur (plans doux et travelling)', () => {
  it('grossit sur le croupier puis revient au plan large, sans quitter la table', () => {
    const director = new TableCameraDirector();
    const spec = { kind: 'poker' as const, x: 0, z: 0, rotationY: 0 };
    director.setSpec(spec);
    const base = computeTablePose(spec);
    const baseDist = base.eye.distanceTo(base.look);
    director.setMood('none');
    const wide = director.update(5, base);
    director.setMood('dealer');
    for (let i = 0; i < 90; i++) director.update(1 / 60, base);
    const close = director.update(1 / 60, base);
    expect(close.look.z).toBeLessThan(-0.2);
    expect(close.eye.distanceTo(close.look)).toBeLessThan(baseDist * 0.9);
    // L'œil reste du côté joueur et au-dessus de la table.
    expect(close.eye.z).toBeGreaterThan(1.6);
    expect(close.eye.y).toBeGreaterThan(1.3);
    director.setMood('none');
    for (let i = 0; i < 400; i++) director.update(1 / 60, base);
    const back = director.update(1 / 60, base);
    expect(Math.abs(back.eye.distanceTo(back.look) - baseDist)).toBeLessThan(0.03);
    expect(Math.abs(wide.look.x)).toBeLessThan(0.1);
  });

  it('fait un léger travelling latéral permanent autour de la table', () => {
    const director = new TableCameraDirector();
    const spec = { kind: 'roulette' as const, x: 0, z: 0, rotationY: 0 };
    director.setSpec(spec);
    const base = computeTablePose(spec);
    const xs: number[] = [];
    for (let i = 0; i < 400; i++) xs.push(director.update(1 / 30, base).look.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.05);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.2);
  });

  it('projette les ancres 3D en fractions d’écran cohérentes (croupier en haut, joueur en bas)', () => {
    const dealer = tableScreenPoint('poker', { x: 0, y: 0.93, z: -0.42 });
    const player = tableScreenPoint('poker', { x: 0, y: 0.93, z: 0.86 });
    const pot = tableScreenPoint('poker', { x: 0, y: 0.93, z: 0.42 });
    for (const p of [dealer, player, pot]) {
      expect(p.x).toBeGreaterThanOrEqual(0.02);
      expect(p.x).toBeLessThanOrEqual(0.98);
      expect(p.y).toBeGreaterThanOrEqual(0.02);
      expect(p.y).toBeLessThanOrEqual(0.98);
    }
    expect(dealer.y).toBeLessThan(pot.y);
    expect(pot.y).toBeLessThan(player.y);
    expect(Math.abs(dealer.x - 0.5)).toBeLessThan(0.12);
  });
});
