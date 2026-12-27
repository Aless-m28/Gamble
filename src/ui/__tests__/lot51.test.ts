import { describe, expect, it } from 'vitest';

declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

/** Retourne le contenu d'une règle CSS top-level (hors @media) contenant `selector`. */
function topLevelRule(css: string, selector: string): string | null {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(withoutComments))) {
    // Vérifie que la règle n'est pas à l'intérieur d'un bloc @media (accolades non fermées avant).
    const before = withoutComments.slice(0, match.index);
    const opens = (before.match(/\{/g) ?? []).length;
    const closes = (before.match(/\}/g) ?? []).length;
    if (opens === closes) return match[1] ?? '';
  }
  return null;
}

describe('Lot 51 — fenêtre 2D de table opaque en paysage', () => {
  it('donne un fond opaque à .table:not(.table--3d) hors media query', () => {
    const css = read('src/styles/lot26.css');
    const body = topLevelRule(css, '.table:not(.table--3d)');
    expect(body, 'règle top-level .table:not(.table--3d) absente de lot26.css').not.toBeNull();
    // Les trois arrêts du dégradé sont opaques (alpha 1 ou ≥ .98) : la 3D ne traverse plus le texte.
    expect(body!).toMatch(/rgba\(4,\s*6,\s*12,\s*1\)\s*100%/);
    expect(body!).toMatch(/rgba\(8,\s*12,\s*24,\s*0\.99\)/);
    expect(body!).toMatch(/rgba\(22,\s*38,\s*58,\s*0\.98\)/);
  });

  it('la fenêtre 2D garde la même règle sur petit écran', () => {
    const css = read('src/styles/lot26.css');
    expect(css).toMatch(/@media\s*\(max-width:\s*700px\)[\s\S]*?\.table:not\(\.table--3d\)\s*\{[\s\S]*?radial-gradient/);
  });
});

describe('Lot 51 — Blackjack Switch : doubler débite la mise supplémentaire', () => {
  it('débite le supplément de mise avant de régler et refuse si le solde est insuffisant', () => {
    const src = read('src/ui/studio/SwitchOverlay.tsx');
    expect(src).toContain('const extraStake = next.totalStaked - round.totalStaked;');
    expect(src).toContain('if (bankBalance() < extraStake || !bankStake(extraStake))');
    expect(src).toContain('Solde insuffisant pour doubler cette main');
    // Le doublement par les 3 boutons et le raccourci clavier passe par apply().
    expect((src.match(/switchDouble\(r, createRng\(randomSeed\(\)\)\)/g) ?? []).length).toBe(3);
    expect(src).not.toMatch(/settleIfNeeded\(fn\(round\)/);
  });
});
