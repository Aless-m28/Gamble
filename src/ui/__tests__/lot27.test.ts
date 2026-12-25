import { describe, expect, it } from 'vitest';

declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
const root = process.cwd();
const css = (name: string) => fs.readFileSync(path.join(root, 'src/styles', name), 'utf8');
const src = (name: string) => fs.readFileSync(path.join(root, name), 'utf8');

describe('Lot 27 — HUD en salle sur téléphone', () => {
  const lot27 = css('lot27.css');

  it('lot27.css est importé après lot26.css', () => {
    const main = src('src/main.tsx');
    const i26 = main.indexOf('./styles/lot26.css');
    const i27 = main.indexOf('./styles/lot27.css');
    expect(i26).toBeGreaterThan(-1);
    expect(i27).toBeGreaterThan(i26);
  });

  it('la pièce ne passe plus sous la bascule FR/EN', () => {
    expect(lot27).toMatch(/\.hud__topleft\s*\{[^}]*max-width:\s*calc\(100% - 100px\)/s);
    expect(lot27).toMatch(/\.hud__topleft\s*\{[^}]*flex-wrap:\s*wrap/s);
    expect(lot27).toMatch(/\.hud__topleft \.brand--small\s*\{\s*display:\s*none;/);
    expect(lot27).toMatch(/\.hud__room\s*\{[^}]*margin-top:\s*0/s);
  });

  it('Voyage rapide, bandeau des Soirées et Grand Soir ne se chevauchent plus', () => {
    expect(lot27).toMatch(/\.hud__fast-travel\s*\{[^}]*top:\s*calc\(9\.3rem/s);
    expect(lot27).toMatch(/\.casino-events-banner\s*\{[^}]*top:\s*calc\(12\.6rem/s);
    expect(lot27).toMatch(/body \.p29-soir\s*\{[^}]*top:\s*calc\(19rem/s);
  });
});

describe('Lot 27 — Stud et Cercle en 2D sur téléphone', () => {
  const lot27 = css('lot27.css');

  it('la carte commence sous la bascule FR/EN et défile', () => {
    expect(lot27).toMatch(/\.p34-overlay\.p35-overlay\s*\{[^}]*padding:\s*calc\(60px \+ var\(--safe-top\)\)/s);
    expect(lot27).toMatch(/\.p35-overlay \.p35-card\s*\{[^}]*overflow-y:\s*auto/s);
    expect(lot27).toMatch(/\.p35-overlay \.p35-card\s*\{[^}]*max-height:\s*100%/s);
  });

  it('les règles longues sont masquées et l’action principale reste collée en bas', () => {
    expect(lot27).toMatch(/\.p35-card \.p34-sub\s*\{\s*display:\s*none;/);
    expect(lot27).toMatch(/\.p35-card > \.p19-actions:last-of-type\s*\{[^}]*position:\s*sticky/s);
    expect(lot27).toMatch(/\.p35-card \.p19-actions \.p34-btn\s*\{[^}]*min-height:\s*46px/s);
  });

  it('les boutons des tables font au moins 44 px', () => {
    expect(lot27).toMatch(/\.p35-card \.t40-2d-actions \.p34-btn\s*\{[^}]*min-height:\s*44px/s);
  });

  it('le résultat du Stud et du Cercle n’est plus affiché deux fois', () => {
    for (const f of ['src/ui/stud/StudTableOverlay.tsx', 'src/ui/cercle/CercleTableOverlay.tsx']) {
      const text = src(f);
      expect(text).toContain("notice && stage !== 'result'");
      expect(text).toContain('data-testid="stud-result"'.replace('stud', f.includes('cercle') ? 'cercle' : 'stud'));
    }
  });
});

describe('Lot 27 — panneaux et sièges sur téléphone', () => {
  const lot27 = css('lot27.css');

  it('profil et progression : en-tête sous la bascule FR/EN, nom qui ne déborde plus', () => {
    expect(lot27).toMatch(/\.prog-card\s*\{[^}]*padding-top:\s*calc\(60px \+ var\(--safe-top\)\) !important/s);
    expect(lot27).toMatch(/\.prog-head__title\s*\{[^}]*overflow-wrap:\s*anywhere/s);
    expect(lot27).toMatch(/\.prog-close\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/s);
  });

  it('Réglages & aide : le bouton Fermer collant ne cache plus le contenu', () => {
    expect(lot27).toMatch(/\.modal--polish \.polish-panel\s*\{[^}]*padding-bottom:\s*84px/s);
  });

  it('bar et Lagon : panneau complet, défilable, boissons sur 2 colonnes', () => {
    expect(lot27).toMatch(/\.seat-overlay\s*\{[^}]*max-height:\s*calc\(100dvh - 1\.2rem\)[^}]*overflow-y:\s*auto/s);
    expect(lot27).toMatch(/\.seat-drinks\s*\{[^}]*grid-template-columns:\s*repeat\(2/s);
    expect(lot27).toMatch(/\.seat-drink\s*\{[^}]*min-height:\s*48px/s);
    expect(lot27).toMatch(/\.seat-btn\s*\{[^}]*min-height:\s*46px/s);
  });
});
