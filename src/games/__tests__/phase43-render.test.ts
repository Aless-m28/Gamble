import { describe, expect, it } from 'vitest';
// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';

const src = (path: string) => readFileSync(path, 'utf8');

describe('Phase 43 — la salle ne peut plus devenir noire à l’entrée', () => {
  it('le voile de salle est transparent au repos et ne dépend plus de son animation', () => {
    const css = src('src/styles/phase22.css');
    const block = /\.room-veil\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(block).toContain('opacity: 0;');
    expect(block).toContain('animation: p22-veil 0.55s ease-out;');
    expect(block).not.toContain('both');
    expect(block).not.toContain('forwards');
    expect(css).toContain('@keyframes p22-veil');
    // Filet de sécurité : voile masqué si l'onglet est caché, en mouvement réduit ou en mode faible.
    expect(css).toMatch(/html\[data-tab-hidden='true'\] \.room-veil[\s\S]*display: none !important;/);
    expect(css).toMatch(/html\[data-motion='reduce'\] \.room-veil/);
    expect(css).toMatch(/html\[data-perf='low'\] \.room-veil/);
    // Réglage système « animations réduites » : le voile reste absent.
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.room-veil \{\s*display: none !important;/);
  });

  it('le fondu de passage de salle est transparent au repos et sans forwards', () => {
    const css = src('src/styles/phase25.css');
    const block = /\.room-fade\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(block).toContain('opacity: 0;');
    expect(block).toContain('animation: room-fade-out 380ms ease-out;');
    expect(block).not.toContain('forwards');
    expect(css).toContain('@keyframes room-fade-out');
    expect(css).toMatch(/html\[data-tab-hidden='true'\] \.room-fade[\s\S]*display: none !important;/);
    expect(css).toMatch(/html\[data-motion='reduce'\] \.room-fade/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.room-fade \{ display: none !important;/);
  });

  it('l’état « onglet caché » est réévalué au retour de focus et de page', () => {
    const app = src('src/ui/App.tsx');
    expect(app).toContain("document.documentElement.dataset.tabHidden = document.hidden ? 'true' : 'false'");
    expect(app).toContain("window.addEventListener('focus', sync)");
    expect(app).toContain("window.addEventListener('pageshow', sync)");
    expect(app).toContain("window.removeEventListener('focus', sync)");
    expect(app).toContain("window.removeEventListener('pageshow', sync)");
  });

  it('le moteur 3D bascule automatiquement en qualité faible si le contexte WebGL est perdu', () => {
    const game = src('src/game/Game.ts') + src('src/game/GameBase.ts');
    expect(game).toContain("canvas.addEventListener('webglcontextlost', this.handleContextLost)");
    expect(game).toContain("canvas.addEventListener('webglcontextrestored', this.handleContextRestored)");
    expect(game).toContain('event.preventDefault()');
    expect(game).toContain('protected enableCompatMode(): void');
    expect(game).toContain("if (g.quality !== 'low') g.setAutoQuality('low')");
    expect(game).toContain('this.renderer.getContext().isContextLost()');
    expect(game).toContain('protected handleContextRestored');
    expect(game).toContain('this.contextLost = false');
    expect(game).toContain("this.renderer.domElement.removeEventListener('webglcontextlost'");
    // Une erreur de rendu persistante affiche un message lisible au lieu d'un écran noir.
    expect(game).toContain('3D render failed in compatibility mode');
    expect(game).toContain('L’affichage 3D a échoué');
  });
});
