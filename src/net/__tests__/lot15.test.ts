// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeTablePose } from '../../game/camera/tableCamera';
import { onlineCameraPose } from '../../three/online/pokerTableLayout';
import { packSeatLabels } from '../../ui/online/seatLabelLayout';

function src(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

describe('Lot 15 — lisibilité des sièges, vues et mise en page', () => {
  it('la vue au siège en ligne reprend exactement le cadrage de la table solo', () => {
    for (const game of ['poker', 'blackjack'] as const) {
      for (const aspect of [0.62, 1.0, 1.8, 3.2]) {
        const online = onlineCameraPose('seat', aspect, game);
        const solo = computeTablePose({ kind: game, x: 0, z: 0, rotationY: 0, view: 'seat', aspect });
        expect(online.position.x).toBeCloseTo(solo.eye.x, 6);
        expect(online.position.y).toBeCloseTo(solo.eye.y, 6);
        expect(online.position.z).toBeCloseTo(solo.eye.z, 6);
        expect(online.look.x).toBeCloseTo(solo.look.x, 6);
        expect(online.look.y).toBeCloseTo(solo.look.y, 6);
        expect(online.look.z).toBeCloseTo(solo.look.z, 6);
        expect(online.fov).toBe(solo.fov);
        expect(online.up.y).toBe(1);
      }
    }
    const pokerTop = onlineCameraPose('top', 1.8, 'poker');
    expect(pokerTop.position.y).toBeGreaterThan(onlineCameraPose('seat', 1.8, 'poker').position.y + 2);
    expect(pokerTop.up.z).toBe(-1);
  });

  it('les étiquettes de siège ne se chevauchent jamais, même avec des noms longs', () => {
    const cases = [
      { w: 667, h: 369, top: 48, names: ['Joueur hôte vous', 'Marco « Lux »', 'Comtesse Vera', 'Dorian Bluff', 'Inspecteur Royal', 'Mme Chance'] },
      { w: 378, h: 596, top: 40, names: ['Joueur hôte vous', 'Marco « Lux »', 'Comtesse Vera', 'Dorian Bluff', 'Inspecteur Royal', 'Mme Chance'] },
      { w: 560, h: 200, top: 38, names: ['Joueur hôte vous', 'Marco « Lux »', 'Comtesse Vera', 'Dorian Bluff', 'Inspecteur Royal', 'Mme Chance'] },
    ];
    for (const c of cases) {
      const anchors = [0, 4, 3, 5, 1, 2].map((slot, i) => ({ slot, x: c.w * 0.2 * (i % 3 + 1), y: slot === 0 ? c.h - 30 : 60 + (i % 2) * 30 }));
      const inputs = anchors.map((a) => ({
        ...a,
        w: Math.min(190, Math.max(76, c.names[a.slot]!.length * 7)),
        h: c.w < 520 ? 28 : 30,
      }));
      const placed = packSeatLabels(inputs, { width: c.w, height: c.h, top: c.top });
      expect(placed.map((p) => p.slot).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
      for (const p of placed) {
        const input = inputs.find((x) => x.slot === p.slot)!;
        expect(p.x - input.w / 2).toBeGreaterThanOrEqual(0);
        expect(p.x + input.w / 2).toBeLessThanOrEqual(c.w + 0.01);
        expect(p.y - input.h / 2).toBeGreaterThanOrEqual(c.top - 0.01);
        expect(p.y + input.h / 2).toBeLessThanOrEqual(c.h + 0.01);
      }
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i]!;
          const b = placed[j]!;
          const ai = inputs.find((x) => x.slot === a.slot)!;
          const bi = inputs.find((x) => x.slot === b.slot)!;
          const hit = Math.abs(a.x - b.x) < (ai.w + bi.w) / 2 && Math.abs(a.y - b.y) < (ai.h + bi.h) / 2;
          expect(hit, `slots ${a.slot} et ${b.slot} à ${c.w}×${c.h}`).toBe(false);
        }
      }
    }
  });

  it('les sources gardent les étiquettes hors du HUD, le titre mobile et le panneau plein écran', () => {
    const poker = src('src/ui/online/Poker3DTable.tsx');
    const bj = src('src/ui/online/Blackjack3DTable.tsx');
    for (const ui of [poker, bj]) {
      expect(ui).toContain('useSeatLabelPositions');
      expect(ui).toContain('data-seat-label={slot}');
      expect(ui).toContain('hudRef');
      expect(ui).not.toContain("pokerHudAnchors(cameraView, aspect, 'online')");
    }
    const layout = src('src/ui/online/seatLabelLayout.ts');
    expect(layout).toContain('bounds.top');
    expect(layout).toContain('overlaps(box, p, 0)');
    const css = src('src/styles/poker3d.css');
    expect(css).toContain('height: 100dvh');
    expect(css).toContain('.online-table--poker .p3d__logo');
    expect(css).toContain('font-size: 0.62rem');
    expect(css).toContain('height: calc(100vh - 16px)');
    expect(css).toContain('align-items: stretch');
    // Le titre est réaffiché sur mobile par la règle du lot 15.
    const logoRules = [...css.matchAll(/\.p3d__logo\s*\{([^}]*)\}/g)].map((m) => m[1] ?? '');
    expect(logoRules.some((r) => r.includes('display: inline-block') && r.includes('font-size: 0.62rem'))).toBe(true);
  });
});
