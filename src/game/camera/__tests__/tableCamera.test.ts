import { describe, expect, it } from 'vitest';
import {
  TABLE_CAMERA_DURATION,
  TableCameraRig,
  SEAT_CAMERA_KINDS,
  TOP_CAMERA_KINDS,
  TableCameraDirector,
  computeTablePose,
  easeTableCamera,
  isTopCameraKind,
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

describe('Phase 37 — caméra vue de dessus (défaut des tables jouables)', () => {
  it('place l’œil à la verticale du tapis (4,20 m) et regarde droit vers le bas, croupier en haut', () => {
    for (const kind of ['blackjack', 'poker', 'baccarat', 'roulette', 'craps'] as const) {
      expect(TOP_CAMERA_KINDS).toContain(kind);
      expect(isTopCameraKind(kind)).toBe(true);
      const pose = computeTablePose({ kind, x: 3, z: -12, rotationY: 0, view: 'top' });
      // Étape 9 : le poker remonte l'œil à 4,45 m (sous les suspensions), élargit le champ
      // (86°) et ramène le regard vers le joueur (-0,10 m) pour dégager les cartes du HUD.
      const poker = kind === 'poker';
      expect(pose.eye.x).toBeCloseTo(3, 5);
      expect(pose.eye.z).toBeCloseTo(poker ? -12.1 : -12, 5);
      expect(pose.eye.y).toBeCloseTo(poker ? 4.45 : 4.2, 5);
      expect(pose.look.x).toBeCloseTo(3, 5);
      expect(pose.look.z).toBeCloseTo(poker ? -12.1 : -12, 5);
      expect(pose.look.y).toBeCloseTo(0.93, 5);
      expect(pose.fov).toBe(poker ? 86 : 60);
      expect(pose.up.x).toBeCloseTo(0, 6);
      expect(pose.up.y).toBeCloseTo(0, 6);
      expect(pose.up.z).toBeCloseTo(-1, 6);
      // Poker : 3,52 m au-dessus du feutre ; autres tables : 3,27 m.
      expect(pose.eye.distanceTo(pose.look)).toBeCloseTo(poker ? 3.52 : 3.27, 5);
    }
    // Sans vue de dessus (p12, machine, kiosk, ancre) : on retombe sur le cadrage siège.
    expect(isTopCameraKind('p12')).toBe(false);
    expect(isTopCameraKind('machine')).toBe(false);
    const p12 = computeTablePose({ kind: 'p12', x: 0, z: 0, view: 'top' });
    expect(p12.eye.y).toBeLessThan(2);
    expect(p12.up.y).toBe(1);
  });

  it('tourne la vue de dessus avec la table et garde le tapis droit (aucun lacet)', () => {
    const ry = Math.PI / 2;
    const pose = computeTablePose({ kind: 'poker', x: 10, z: 5, rotationY: ry, view: 'top' });
    expect(pose.eye.x).toBeCloseTo(9.9, 5);
    expect(pose.eye.z).toBeCloseTo(5, 5);
    expect(pose.eye.y).toBeCloseTo(4.45, 5);
    // -Z local tourné de 90° : le haut de l'image regarde vers -X monde.
    expect(pose.up.x).toBeCloseTo(-1, 6);
    expect(pose.up.z).toBeCloseTo(0, 6);
    const own = computeTablePose({ kind: 'blackjack', x: 10, z: 5, rotationY: 0, view: 'top' });
    expect(own.up.z).toBeCloseTo(-1, 6);
  });

  it('cadre tout le tapis, les sièges et les cartes, tapis droit et cartes lisibles', () => {
    const aspect = 16 / 10;
    for (const kind of ['blackjack', 'poker', 'baccarat', 'roulette', 'craps'] as const) {
      // Les quatre coins du feutre (rayon ~1,5 m) restent dans l'écran.
      for (const [x, z] of [[-1.35, -1.35], [1.35, -1.35], [-1.35, 1.35], [1.35, 1.35]] as const) {
        const p = tableScreenPoint(kind, { x, y: 0.93, z }, aspect, 'none', 'top');
        expect(p.x).toBeGreaterThan(0.05);
        expect(p.x).toBeLessThan(0.95);
        expect(p.y).toBeGreaterThan(0.05);
        expect(p.y).toBeLessThan(0.95);
      }
      // Tapis droit : même z → même y à l'écran ; même x → même x à l'écran.
      const a = tableScreenPoint(kind, { x: -1.1, z: 0.3 }, aspect, 'none', 'top');
      const b = tableScreenPoint(kind, { x: 1.1, z: 0.3 }, aspect, 'none', 'top');
      expect(a.y).toBeCloseTo(b.y, 6);
      expect(a.x).toBeLessThan(0.5);
      expect(b.x).toBeGreaterThan(0.5);
      const c = tableScreenPoint(kind, { x: 0.4, z: -0.9 }, aspect, 'none', 'top');
      const d = tableScreenPoint(kind, { x: 0.4, z: 0.9 }, aspect, 'none', 'top');
      expect(c.x).toBeCloseTo(d.x, 6);
      expect(c.y).toBeLessThan(d.y);
    }
    // Blackjack : cartes du croupier en haut, cartes du joueur en bas, au centre.
    const dealer = tableScreenPoint('blackjack', { x: 0, z: -0.44 }, aspect, 'none', 'top');
    const player = tableScreenPoint('blackjack', { x: 0, z: 0.56 }, aspect, 'none', 'top');
    expect(dealer.y).toBeLessThan(0.5);
    expect(player.y).toBeGreaterThan(0.5);
    expect(Math.abs(player.x - 0.5)).toBeLessThan(0.01);
    // Une carte de 0,42 m fait ~11 % de la hauteur d'écran (≈ 70 px sur 640 px).
    const playerTop = tableScreenPoint('blackjack', { x: 0, z: 0.56 + 0.42 }, aspect, 'none', 'top');
    const cardPx = Math.abs(player.y - playerTop.y) * 640;
    expect(cardPx).toBeGreaterThan(60);
    expect(cardPx).toBeLessThan(90);
    // Poker : les cinq sièges (z de -0,78 à 0,86) sont tous visibles.
    for (const [x, z] of [[0, 0.86], [-0.88, 0.2], [-0.46, -0.78], [0.46, -0.78], [0.88, 0.2]] as const) {
      const p = tableScreenPoint('poker', { x, z }, aspect, 'none', 'top');
      expect(p.y).toBeGreaterThan(0.08);
      expect(p.y).toBeLessThan(0.92);
      expect(p.x).toBeGreaterThan(0.05);
      expect(p.x).toBeLessThan(0.95);
    }
  });

  it('garde les humeurs de la phase 36 en vue de dessus et revient toujours à la vue de dessus', () => {
    const spec = { kind: 'poker' as const, x: 0, z: 0, rotationY: 0, view: 'top' as const };
    const base = computeTablePose(spec);
    const director = new TableCameraDirector();
    director.setSpec(spec);
    for (const mood of ['dealer', 'center', 'wheel', 'dice', 'winner'] as const) {
      director.setMood(mood);
      for (let i = 0; i < 90; i++) director.update(1 / 60, base);
      const p = director.update(1 / 60, base);
      // Gros plan doux : la caméra reste à la verticale du regard, au-dessus du tapis.
      expect(p.eye.y).toBeGreaterThan(3.3);
      expect(p.eye.y).toBeLessThan(4.46);
      expect(p.eye.y - p.look.y).toBeGreaterThan(1.5);
      expect(p.eye.x - p.look.x).toBeCloseTo(0, 5);
      expect(p.eye.z - p.look.z).toBeCloseTo(0, 5);
      expect(p.up.z).toBeCloseTo(-1, 6);
      const hh = (p.eye.y - 0.93) * Math.tan((p.fov * Math.PI) / 360);
      expect(hh).toBeGreaterThan(1.4);
    }
    // En vue de dessus, le plan de repos « center » de la vue siège rend la main : la caméra reste à la verticale exacte.
    director.setMood('center');
    for (let i = 0; i < 600; i++) director.update(1 / 60, base);
    const rest = director.update(1 / 60, base);
    expect(rest.eye.y).toBeCloseTo(base.eye.y, 3);
    expect(rest.eye.x - rest.look.x).toBeCloseTo(0, 5);
    expect(rest.look.z).toBeCloseTo(base.look.z, 3);
    // Retour à la vue de dessus : zoom 1, regard recentré (travelling ≤ 0,02 m).
    director.setMood('none');
    for (let i = 0; i < 600; i++) director.update(1 / 60, base);
    const back = director.update(1 / 60, base);
    expect(back.look.x).toBeCloseTo(base.look.x, 1);
    expect(back.look.z).toBeCloseTo(base.look.z, 3);
    expect(back.eye.y).toBeCloseTo(base.eye.y, 3);
    expect(back.eye.distanceTo(back.look)).toBeCloseTo(base.eye.distanceTo(base.look), 3);
  });

  it('le rig bascule entre la vue de dessus et la vue au siège sans quitter la table', () => {
    const rig = new TableCameraRig();
    rig.focus({ kind: 'blackjack', x: 0, z: 0, rotationY: 0, view: 'top' });
    expect(rig.view).toBe('top');
    const top = rig.update(0.6)!;
    expect(top.pose.eye.y).toBeCloseTo(4.2, 5);
    expect(top.pose.up.z).toBeCloseTo(-1, 6);
    rig.setView('seat');
    expect(rig.view).toBe('seat');
    const seat = rig.update(0)!;
    expect(seat.pose.eye.y).toBeLessThan(2);
    expect(seat.pose.up.y).toBe(1);
    rig.setView('top');
    expect(rig.view).toBe('top');
    expect(rig.update(0)!.pose.eye.y).toBeCloseTo(4.2, 5);
    rig.release();
    expect(rig.update(0.6)).toBeNull();
  });
});
