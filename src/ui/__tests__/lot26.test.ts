import { describe, expect, it } from 'vitest';
import { cappedPixelRatio, detectDefaultQualityFor } from '../../config/settings';

declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
const root = process.cwd();
const css = (name: string) => fs.readFileSync(path.join(root, 'src/styles', name), 'utf8');
const src = (name: string) => fs.readFileSync(path.join(root, name), 'utf8');

describe('Lot 26 — mise en couche canvas / interface', () => {
  it('le canvas 3D est sous toute l’interface dans un contexte isolé', () => {
    const base = css('base.css');
    expect(base).toMatch(/\.app\s*\{[^}]*isolation:\s*isolate/s);
    expect(base).toMatch(/\.viewport\s*\{[^}]*z-index:\s*-1/s);
  });

  it('lot26.css est importé en dernier et verrouille la mise en couche', () => {
    const main = src('src/main.tsx');
    const i25 = main.indexOf("./styles/lot25.css");
    const i26 = main.indexOf("./styles/lot26.css");
    expect(i25).toBeGreaterThan(-1);
    expect(i26).toBeGreaterThan(i25);
    const lot26 = css('lot26.css');
    expect(lot26).toMatch(/\.app\s*>\s*\.viewport\s*\{[^}]*z-index:\s*-1/s);
    expect(lot26).toMatch(/\.app\s*\{[^}]*isolation:\s*isolate/s);
  });

  it('aucune règle ne remet le canvas au-dessus de l’interface', () => {
    const files = ['base.css', 'lot26.css', 'tables.css', 'phase40.css', 'poker3d.css'];
    for (const f of files) {
      const text = css(f);
      for (const m of text.matchAll(/\.viewport[^{]*\{([^}]*)\}/g)) {
        const z = /z-index:\s*(-?\d+)/.exec(m[1]!);
        if (z) expect(Number(z[1])).toBeLessThanOrEqual(0);
      }
    }
  });
});

describe('Lot 26 — paliers responsive et tactile', () => {
  const lot26 = css('lot26.css');

  it('couvre téléphone portrait et paysage', () => {
    expect(lot26).toContain('max-width: 700px');
    expect(lot26).toContain('max-height: 500px');
    expect(lot26).toContain('orientation: landscape');
  });

  it('bascule FR/EN et actions tactiles à 44 px', () => {
    expect(lot26).toMatch(/\.lang-toggle__btn\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/s);
    expect(lot26).toMatch(/\.lang-toggle__btn\s*\{[^}]*min-height:\s*44px/s);
    expect(lot26).toMatch(/\.p46-lobby button[^{]*\{[^}]*min-height:\s*44px/s);
  });

  it('accueil et salon : chevauchements corrigés', () => {
    expect(lot26).toMatch(/\.p46-menu \.menu__led\s*\{\s*display:\s*none;\s*\}/);
    expect(lot26).toMatch(/\.p46-lobby \.p46-choice\s*\{[^}]*grid-template-columns:\s*repeat\(3/s);
    expect(lot26).toMatch(/\.p46-lobby \.online-close\s*\{[^}]*top:\s*calc\(6[0-9]px/s);
    expect(lot26).toMatch(/\.p46-menu \.menu__top\s*\{[^}]*padding-right:\s*102px !important/s);
    expect(lot26).toMatch(/scrollbar-width:\s*none/);
  });

  it('en-tête de table et salle entre amis : boutons 44 px, pas de zoom iOS', () => {
    expect(lot26).toMatch(/\.table \.table__top \.slot__actions \.slot-icon-btn[\s\S]*?min-height:\s*44px/);
    expect(lot26).toMatch(/\.online-table \.btn[\s\S]*?min-height:\s*44px/);
    expect(lot26).toMatch(/input,\s*\n\s*select,\s*\n\s*textarea\s*\{[^}]*font-size:\s*16px/s);
  });

  it('tables 2D lisibles sur téléphone (fond opaque, compagnons masqués)', () => {
    expect(lot26).toMatch(/\.table:not\(\.table--3d\)\s*\{[^}]*background:/s);
    expect(lot26).toMatch(/\.table:not\(\.table--3d\) > \.companions\s*\{\s*display:\s*none/s);
  });
});

describe('Lot 26 — qualité automatique et résolution plafonnée', () => {
  it('petit écran tactile → faible par défaut', () => {
    expect(detectDefaultQualityFor({ coarse: true, cores: 8, memoryGb: 8, width: 390, height: 844 })).toBe('low');
    expect(detectDefaultQualityFor({ coarse: true, cores: 8, memoryGb: 8, width: 360, height: 800 })).toBe('low');
    expect(detectDefaultQualityFor({ coarse: true, cores: 8, memoryGb: 8, width: 844, height: 390 })).toBe('low');
  });

  it('appareil tactile puissant sur grand écran → moyen, appareil faible → faible', () => {
    expect(detectDefaultQualityFor({ coarse: true, cores: 8, memoryGb: 8, width: 1024, height: 768 })).toBe('medium');
    expect(detectDefaultQualityFor({ coarse: true, cores: 4, memoryGb: 8, width: 1024, height: 768 })).toBe('low');
    expect(detectDefaultQualityFor({ coarse: true, cores: 8, memoryGb: 4, width: 1024, height: 768 })).toBe('low');
  });

  it('bureau inchangé', () => {
    expect(detectDefaultQualityFor({ coarse: false, cores: 8, memoryGb: 8, width: 1920, height: 1080 })).toBe('high');
    expect(detectDefaultQualityFor({ coarse: false, cores: 4, memoryGb: 8, width: 1440, height: 900 })).toBe('medium');
    expect(detectDefaultQualityFor({ coarse: false, cores: 8, memoryGb: 8, width: 620, height: 800 })).toBe('low');
    expect(detectDefaultQualityFor({ coarse: false, cores: 16, memoryGb: 16, width: 1920, height: 1080, saveData: true })).toBe('low');
  });

  it('résolution plafonnée sur téléphone et jamais au-dessus du palier', () => {
    expect(cappedPixelRatio(3, false, 390, 844)).toBe(0.85);
    expect(cappedPixelRatio(3, false, 844, 390)).toBe(0.85);
    expect(cappedPixelRatio(2, true, 1920, 1080)).toBe(0.85);
    expect(cappedPixelRatio(3, false, 1920, 1080)).toBe(1.5);
    expect(cappedPixelRatio(0.75, false, 1920, 1080)).toBeCloseTo(0.75, 5);
  });
});
