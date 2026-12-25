import { describe, expect, it } from 'vitest';

declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
const root = process.cwd();
const css = (name: string) => fs.readFileSync(path.join(root, 'src/styles', name), 'utf8');
const src = (name: string) => fs.readFileSync(path.join(root, name), 'utf8');

describe('Lot 29 — téléphone : paysage, chat en paysage, panneaux, trajet, invité en cours de main', () => {
  const lot29 = css('lot29.css');

  it('lot29.css est importé après lot28.css', () => {
    const main = src('src/main.tsx');
    const i28 = main.indexOf('./styles/lot28.css');
    const i29 = main.indexOf('./styles/lot29.css');
    expect(i28).toBeGreaterThan(-1);
    expect(i29).toBeGreaterThan(i28);
  });

  it('paysage 844x390 : chat et émotes en tiroir avec cibles ≥ 44 px', () => {
    expect(lot29).toMatch(/\.online-table--poker \.online-table__side\.p2p-mobile-open,[\s\S]*?position:\s*fixed/);
    expect(lot29).toMatch(/\.p2p-mobile-chat-open,\s*\n\s*\.p2p-mobile-chat-close\s*\{\s*display:\s*none;/);
    expect(lot29).toMatch(/\.online-table--poker \.online-table__side\.p2p-mobile-open \.online-chat__row \.online-input,[\s\S]*?min-height:\s*46px/);
    expect(lot29).toMatch(/\.online-table--poker \.online-table__head \.online-actions \.btn,[\s\S]*?min-height:\s*44px/);
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('p2p-mobile-chat-open');
    expect(table).toContain('p2p-mobile-chat-close');
    expect(table).toMatch(/online-table__side\$\{mobileChatOpen \? ' p2p-mobile-open' : ''\}/);
  });

  it('panneaux : Banque et Son défilent en interne avec actions visibles, Carrière sans pied collant', () => {
    expect(lot29).toMatch(/\.bank-modal \.bank-card\s*\{[^}]*max-height:\s*calc\(100dvh - 12px[^}]*overflow-y:\s*auto/s);
    expect(lot29).toMatch(/\.bank-modal \.bank-actions\s*\{[^}]*position:\s*sticky/s);
    expect(lot29).toMatch(/\.modal > \.slot-modal\s*\{[^}]*overflow-y:\s*auto/s);
    expect(lot29).toMatch(/\.p20-modal \.p20-body\s*\{[^}]*overflow-y:\s*auto/s);
    expect(lot29).toMatch(/\.p20-modal \.p20-actions\s*\{[^}]*position:\s*static/s);
  });

  it('trajet tactile : bouton « Aller à la table » dans le Stud et le Cercle (0 pas de joystick)', () => {
    const rooms = src('src/data/rooms.ts');
    expect(rooms).toMatch(/id: 'stud'[\s\S]*?spawn: \{ x: 126, z: 5\.5, yaw: Math\.PI \}/);
    expect(rooms).toMatch(/id: 'cercle'[\s\S]*?spawn: \{ x: 138, z: -5\.5, yaw: 0 \}/);
    const game = src('src/game/Game.ts');
    expect(game).toMatch(/teleportToTable\(tableId: string\): void \{[\s\S]*?def\.position\[1\] \+ approach \* 2\.4[\s\S]*?this\.player\.setPose/s);
    const hud = src('src/ui/Hud.tsx');
    expect(hud).toContain('hud__table-travel');
    expect(hud).toContain('hud-table-travel-');
    expect(hud).toContain('teleportToTable(id)');
    expect(lot29).toMatch(/\.hud__table-travel-btn\s*\{[^}]*min-height:\s*44px/s);
  });

  it('invité en cours de main : siège attribué, message clair et décompte host → UI', () => {
    const types = src('src/net/p2p/types.ts');
    expect(types).toContain('nextHandInMs?: number | null;');
    const host = src('src/net/p2p/hostEngine.ts');
    expect(host).toMatch(/private nextHandCountdown\(\): number/);
    expect(host).toContain("nextHandInMs: this.game === 'poker' ? this.nextHandCountdown() : undefined");
    expect(host).toMatch(/startNextPokerHand\(now: number\): void \{\s*\/\/ Lot 21[\s\S]*?this\.applyPendingSeatChanges\(\);/);
    const table = src('src/ui/online/Poker3DTable.tsx');
    expect(table).toContain('data-testid="p2p-next-hand-banner"');
    expect(table).toContain('data-testid="p2p-next-hand-countdown"');
    expect(table).toContain('à la main suivante');
  });

  it('accueil et panneaux paysage : pas de scroll de page, contenu défilant dans le panneau', () => {
    expect(lot29).toMatch(/\.p46-menu\s*\{[^}]*overflow-y:\s*hidden[^}]*height:\s*100dvh/s);
    expect(lot29).toMatch(/\.p46-menu \.p46-panel\s*\{[^}]*overflow-y:\s*auto/s);
    expect(lot29).toMatch(/\.slot-modal\s*\{[^}]*max-height:\s*calc\(100dvh - 8px/s);
  });
});
