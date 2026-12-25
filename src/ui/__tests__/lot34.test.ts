import { describe, expect, it } from 'vitest';

declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('Lot 34 — couverture des boutons pause et répéter, zones sûres', () => {
  it('la vue 3D expose les quatre boutons Répéter avec montant, état désactivé et 44 px', () => {
    const src = read('src/ui/table/Table3DView.tsx');
    const css = read('src/styles/lot33.css');
    for (const [testId, amount] of [
      ['repeat-roulette-3d', 'ruLastTotal'],
      ['repeat-blackjack-3d', 'bjLastBet'],
      ['repeat-baccarat-3d', 'baLastTotal'],
      ['repeat-craps-3d', 'crLastTotal'],
    ]) {
      expect(src).toContain(`data-testid="${testId}"`);
      expect(src).toMatch(new RegExp(`Répéter · \\$\\{formatChips\\(${amount}\\)\\} RC`));
    }
    // Blackjack : un bouton en settled, un en idle, tous deux avec l'état calculé.
    expect((src.match(/data-testid="repeat-blackjack-3d"/g) ?? []).length).toBe(2);
    expect(src).toContain('Aucune mise précédente à répéter');
    expect(src).toContain('disabled={ruRepeatDisabled}');
    expect(src).toContain('disabled={bjRepeatDisabled}');
    expect(src).toContain('disabled={baRepeatDisabled}');
    expect(src).toContain('disabled={crRepeatDisabled}');
    expect(src).toContain('title={ruRepeatTitle}');
    expect(src).toContain('title={bjRepeatTitle}');
    expect(src).toContain('title={baRepeatTitle}');
    expect(src).toContain('title={crRepeatTitle}');
    expect(src).toContain('className="table-btn lot33-repeat"');
    expect(src).toContain('className="table-btn table-btn--primary lot33-repeat"');
    expect(src).not.toContain('disabled={ruSpinning || ruLast.length === 0 || ruBets.length > 0}');
    expect(src).not.toContain('disabled={baDealing || baLastTotal === 0 || baTotal > 0}');
    expect(css).toMatch(/\.lot33-repeat\s*\{[^}]*min-height:\s*44px/s);
  });

  it('les docks 3D et les barres tiennent compte des zones sûres gauche/droite', () => {
    const css = read('src/styles/lot33.css');
    expect(css).toMatch(/\.t3d__dock\s*\{[^}]*var\(--safe-left\)[^}]*var\(--safe-right\)/s);
    expect(css).toMatch(/\.table-dock,\s*\.slot__dock\s*\{[^}]*var\(--safe-left\)[^}]*var\(--safe-right\)/s);
    expect(css).toMatch(/\.pause-fab\s*\{[^}]*var\(--safe-right\)/s);
    expect(css).toMatch(/landscape\) and \(max-height:\s*520px\)[\s\S]*\.t3d__dock\s*\{[^}]*var\(--safe-left\)[^}]*var\(--safe-right\)/);
  });

  it('le bouton pause reste unique et couvre Stud, Cercle et les machines', () => {
    const app = read('src/ui/App.tsx');
    expect((app.match(/data-testid="pause-fab"/g) ?? []).length).toBe(1);
    expect(app).toMatch(/inMachine\s*\|\|\s*inTable\s*\|\|\s*studOpen\s*\|\|\s*cercleOpen/);
    for (const rel of ['src/ui/stud/StudTableOverlay.tsx', 'src/ui/cercle/CercleTableOverlay.tsx']) {
      expect(read(rel)).not.toContain('pause-fab');
    }
  });
});
