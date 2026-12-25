import { describe, expect, it } from 'vitest';

declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
const root = process.cwd();
const css = (name: string) => fs.readFileSync(path.join(root, 'src/styles', name), 'utf8');
const src = (name: string) => fs.readFileSync(path.join(root, name), 'utf8');

describe('Lot 28 — tables entre amis jouables au doigt sur téléphone', () => {
  const lot28 = css('lot28.css');

  it('lot28.css est importé après lot27.css', () => {
    const main = src('src/main.tsx');
    const i27 = main.indexOf('./styles/lot27.css');
    const i28 = main.indexOf('./styles/lot28.css');
    expect(i27).toBeGreaterThan(-1);
    expect(i28).toBeGreaterThan(i27);
  });

  it('l’en-tête de table ne tasse plus les actions sur une seule ligne', () => {
    expect(lot28).toMatch(
      /\.online-table--poker \.online-table__head \.online-actions,\s*\.online-table--blackjack \.online-table__head \.online-actions\s*\{[^}]*flex-wrap:\s*wrap/s,
    );
    expect(lot28).toMatch(
      /\.online-table--poker \.online-table__head \.online-actions \.btn,\s*\.online-table--blackjack \.online-table__head \.online-actions \.btn\s*\{[^}]*flex:\s*1 1 calc\(50% - 3px\)/s,
    );
    expect(lot28).toMatch(
      /\.online-table--poker \.online-table__head \.online-actions \.btn,\s*\.online-table--blackjack \.online-table__head \.online-actions \.btn\s*\{[^}]*white-space:\s*normal/s,
    );
    expect(lot28).toMatch(
      /\.online-table--blackjack \.online-table__head \.online-actions \.btn\s*\{[^}]*overflow-wrap:\s*anywhere/s,
    );
  });

  it('le chat et les émotes redeviennent visibles sur téléphone (poker et blackjack)', () => {
    expect(lot28).toMatch(
      /\.online-table--poker \.online-table__side,\s*\.online-table--blackjack \.online-table__side\s*\{[^}]*display:\s*block/s,
    );
    expect(lot28).toMatch(
      /\.online-table--poker \.online-table__body,\s*\.online-table--blackjack \.online-table__body\s*\{[^}]*flex-direction:\s*column/s,
    );
    // La règle qui masquait le panneau dans poker3d.css reste neutralisée par une règle plus basse (lot28 après lot27).
    expect(lot28).not.toMatch(/\.online-table--poker \.online-table__side[^{]*\{[^}]*display:\s*none/s);
  });

  it('en portrait, la table défile au lieu d’écraser la scène 3D sous le chat', () => {
    expect(lot28).toMatch(/@media \(max-width:\s*900px\) and \(min-height:\s*521px\)/);
    expect(lot28).toMatch(
      /\.online-table--poker,\s*\n\s*\.online-table--blackjack\s*\{[^}]*overflow-y:\s*auto/s,
    );
    expect(lot28).toMatch(
      /\.online-table--poker \.online-table__card,\s*\n\s*\.online-table--blackjack \.online-table__card\s*\{[^}]*height:\s*auto[^}]*max-height:\s*none[^}]*overflow:\s*visible/s,
    );
    expect(lot28).toMatch(
      /\.online-table--poker \.online-table__game,\s*\n\s*\.online-table--blackjack \.online-table__game\s*\{[^}]*flex:\s*none/s,
    );
    expect(lot28).toMatch(
      /\.online-table--poker \.p3d__stage\s*\{[^}]*height:\s*min\(44vh, 275px\) !important/s,
    );
    expect(lot28).toMatch(
      /\.online-table--poker \.online-table__side,\s*\n\s*\.online-table--blackjack \.online-table__side\s*\{[^}]*display:\s*block[^}]*overflow:\s*visible/s,
    );
  });

  it('le champ de chat est tactile (46 px, 16 px) et la zone de messages reste compacte', () => {
    expect(lot28).toMatch(
      /\.online-table--poker \.online-table__side \.online-chat__row \.online-input[^{]*\{[^}]*min-height:\s*46px !important/s,
    );
    expect(lot28).toMatch(
      /\.online-table--poker \.online-table__side \.online-chat__row \.online-input[^{]*\{[^}]*font-size:\s*16px !important/s,
    );
    expect(lot28).toMatch(
      /\.online-table--poker \.online-table__side \.online-chat__list[^{]*\{[^}]*height:\s*132px/s,
    );
    expect(lot28).toMatch(
      /\.online-table--poker \.online-table__side \.online-chat__row \.btn[^{]*\{[^}]*min-height:\s*46px/s,
    );
  });
});
