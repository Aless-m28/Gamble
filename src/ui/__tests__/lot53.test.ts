import { describe, expect, it } from 'vitest';
declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8') as string;
const css = read('src/styles/lot32.css');

describe('Lot 53 — correctifs visuels grand écran', () => {
  it('la barre de session reste une pastille basse et n’est plus étirée en pleine hauteur', () => {
    const block = css.match(/\.session-bar\s*\{[^}]*\}/)?.[0] ?? '';
    expect(block).toContain('bottom: calc(0.65rem + var(--safe-bottom))');
    expect(block).not.toMatch(/top:\s*calc/);
    expect(block).toMatch(/top:\s*auto/);
  });

  it('la barre du bas est ancrée à droite, bornée à la largeur visible et tronquée proprement', () => {
    const block = css.match(/\.app--playing\s+\.online-bar\s*\{[^}]*\}/)?.[0] ?? '';
    expect(block).toContain('right: calc(16px + var(--safe-right))');
    expect(block).toContain('max-width: calc(100vw - 24px - var(--safe-left) - var(--safe-right))');
    expect(block).toContain('overflow: hidden');
    expect(css).toContain('.app--playing .online-bar__label');
  });

  it('la caméra de table est libérée dès qu’aucune table, machine ou panneau de jeu n’est ouvert', () => {
    const game = read('src/game/Game.ts');
    expect(game).toContain('this.tableCamera.focused && this.activeTableId === null && this.slotMachineId === null');
    expect(game).toContain('if (!uiOpen) this.tableCamera.release();');
    const base = read('src/game/GameBase.ts');
    expect(base).toContain('state.p41 !== prev.p41');
  });
});
