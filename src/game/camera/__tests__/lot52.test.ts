import { describe, expect, it } from 'vitest';
import { computeTablePose, tableScreenPoint, TOP_CAMERA_KINDS } from '../tableCamera';

/**
 * Lot 52 — sur téléphone, le cadrage 3D doit garder les cartes du croupier
 * (z ≈ −1,05 m) et du joueur (z ≈ +0,95 m) dans la bande visible entre
 * l'en-tête/bannière (haut) et le dock (bas), en portrait comme en paysage.
 */
describe('Lot 52 — cadrage téléphone : cartes au-dessus du dock', () => {
  const kinds = TOP_CAMERA_KINDS.filter((k) => k !== 'quiz' && k !== 'auction');
  const viewports = [
    { name: 'portrait 390×844', w: 390, h: 844, bandTop: 0.26, bandBottom: 0.64, dockTop: 0.645 },
    { name: 'paysage 844×390', w: 844, h: 390, bandTop: 0.38, bandBottom: 0.7, dockTop: 0.708 },
  ] as const;

  for (const vp of viewports) {
    it(`${vp.name} : cartes du joueur et du croupier dans la bande visible, au-dessus du dock`, () => {
      const aspect = vp.w / vp.h;
      for (const kind of kinds) {
        const pose = computeTablePose({ kind, x: 0, z: 0, view: 'top', aspect, height: vp.h });
        expect(pose.fov).toBeGreaterThan(60);
        expect(pose.fov).toBeLessThanOrEqual(112.001);
        // Cartes du joueur (les plus proches du dock).
        const player = tableScreenPoint(kind, { x: 0, z: 0.95 }, aspect, 'none', 'top', vp.h);
        expect(player.y, `${kind} joueur`).toBeGreaterThan(vp.bandTop);
        expect(player.y, `${kind} joueur`).toBeLessThan(vp.dockTop);
        // Cartes du croupier (juste sous la bande de la bannière).
        const dealer = tableScreenPoint(kind, { x: 0, z: -1.05 }, aspect, 'none', 'top', vp.h);
        expect(dealer.y, `${kind} croupier`).toBeGreaterThan(vp.bandTop - 0.02);
        expect(dealer.y, `${kind} croupier`).toBeLessThan(vp.bandBottom);
        // Les jetons de mise au bord du tapis restent visibles aussi (z ± 1,0 m).
        for (const z of [-1.0, 1.0]) {
          const p = tableScreenPoint(kind, { x: 0, z }, aspect, 'none', 'top', vp.h);
          expect(p.y, `${kind} jeton z=${z}`).toBeGreaterThan(vp.bandTop - 0.02);
          expect(p.y, `${kind} jeton z=${z}`).toBeLessThan(vp.dockTop);
        }
      }
    });
  }

  it('bureau : le cadrage existant ne change pas (pas de hauteur téléphone)', () => {
    for (const kind of ['blackjack', 'poker', 'baccarat', 'roulette', 'craps'] as const) {
      const pose = computeTablePose({ kind, x: 0, z: 0, view: 'top', aspect: 16 / 9 });
      expect(pose.fov).toBe(kind === 'poker' ? 86 : 60);
    }
  });
});
