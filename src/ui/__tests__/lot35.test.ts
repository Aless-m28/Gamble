import { describe, expect, it } from 'vitest';

declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('Lot 35 — rotation portrait vers paysage sur machine à sous', () => {
  it('le pupitre ne peut plus être écrasé en paysage téléphone', () => {
    const css = read('src/styles/lot33.css');
    expect(css).toMatch(
      /orientation:\s*landscape\)\s*and\s*\(max-height:\s*520px\)[\s\S]*\.slot \.slot__dock\s*\{[^}]*flex:\s*0 0 auto[^}]*max-height:\s*none[^}]*overflow:\s*visible/s,
    );
  });

  it('les commandes du pupitre tiennent sur une seule rangée en paysage', () => {
    const css = read('src/styles/lot33.css');
    expect(css).toMatch(/\.slot \.slot__dock \.slot-controls\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) auto minmax\(0,\s*1fr\)/s);
    expect(css).toMatch(/\.slot \.slot__dock \.slot-controls > \*\s*\{[^}]*grid-area:\s*auto/s);
    expect(css).toMatch(/\.slot \.slot__dock \.slot-repeat-btn\s*\{[^}]*min-height:\s*44px/s);
  });

  it('la grille repasse en surimpression et respecte les zones sûres', () => {
    const css = read('src/styles/lot33.css');
    expect(css).toMatch(/\.slot \.slot__grid-wrap,\s*\.slot\.slot--2d \.slot__grid-wrap\s*\{[^}]*position:\s*absolute[^}]*var\(--safe-left\)[^}]*var\(--safe-right\)/s);
  });
});
