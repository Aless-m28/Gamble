import { describe, expect, it } from 'vitest';
declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
import { isDevMode } from '../../config/devMode';
import { defaultTabPlayerName, sanitizePlayerName } from '../../net/p2p/protocol';
import { CAREER_SEASONS, seasonForChapter, seasonNumberForChapter } from '../../games/phase20/careerSeasons';
import { CAREER_CHAPTERS } from '../../games/phase20/career';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
const css = read('src/styles/lot31.css');
const main = read('src/main.tsx');
const mainMenu = read('src/ui/MainMenu.tsx');
const pauseMenu = read('src/ui/PauseMenu.tsx');
const p41Hub = read('src/ui/phase41/Phase41Hub.tsx');
const careerPanel = read('src/ui/phase20/CareerPanel.tsx');
const socialHub = read('src/ui/social/SocialHub.tsx');

describe('Lot 31 — drapeau ?dev=1 : entrées et titres de développement masqués', () => {
  it('lit uniquement dev=1 ou dev=true', () => {
    expect(isDevMode('')).toBe(false);
    expect(isDevMode('?war=tie')).toBe(false);
    expect(isDevMode('?dev=0')).toBe(false);
    expect(isDevMode('?dev=1')).toBe(true);
    expect(isDevMode('?dev=true')).toBe(true);
    expect(isDevMode('?x=1&dev=1')).toBe(true);
  });

  it('le menu du hall masque « Suivi P41 » hors mode dev', () => {
    expect(mainMenu).toContain('isDevMode');
    expect(mainMenu).toMatch(/\{dev && \(\s*<button[\s\S]*?menu-p41-tracking/);
  });

  it('la pause masque le suivi P41 et le diagnostic perf hors mode dev', () => {
    expect(pauseMenu).toContain('isDevMode');
    expect(pauseMenu).toMatch(/\{dev && \(\s*<button[\s\S]*?pause-p41-tracking/);
    expect(pauseMenu).toMatch(/\{dev && \(\s*<button[\s\S]*?Diagnostic perf/);
    expect(pauseMenu).not.toContain("'Nouveautés Phase 41'");
  });

  it('le hub P41 retire l’onglet Suivi, le titre Phase 41 et TrackingView hors mode dev', () => {
    expect(p41Hub).toContain("TABS.filter((t) => t.id !== 'tracking')");
    expect(p41Hub).toContain("tab === 'tracking' && !dev ? 'tournament' : tab");
    expect(p41Hub).toContain("activeTab === 'tracking' && dev");
    expect(p41Hub).toContain("dev ? L(lang, 'Royale Casino · Phase 41");
  });

  it('les boutons de simulation et d’exemple du Social sont réservés au mode dev', () => {
    expect(socialHub).toMatch(/\{dev && \(\s*<button[\s\S]*?Simuler une demande/);
    expect(socialHub).toMatch(/\{dev && \(\s*<div className="social-row">[\s\S]*?Enregistrer un coup \(exemple\)/);
  });
});

describe('Lot 31 — pseudo par défaut distinct par onglet', () => {
  it('génère un pseudo lisible, déterministe et distinct selon l’identifiant d’onglet', () => {
    const a = defaultTabPlayerName('tab-a');
    const b = defaultTabPlayerName('tab-b');
    expect(a).toMatch(/^Joueur \d{1,3}$/);
    expect(b).toMatch(/^Joueur \d{1,3}$/);
    expect(a).not.toBe(b);
    expect(defaultTabPlayerName('tab-a')).toBe(a);
    expect(sanitizePlayerName(a)).toBe(a);
    expect(a.length).toBeLessThanOrEqual(16);
  });
});

describe('Lot 31 — Carrière repliable et pied d’actions', () => {
  it('regroupe les 80 chapitres en 8 saisons de 10', () => {
    expect(CAREER_CHAPTERS.length).toBe(80);
    expect(CAREER_SEASONS.length).toBe(8);
    expect(CAREER_SEASONS.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const season of CAREER_SEASONS) expect(season.chapters.length).toBe(10);
    expect(seasonNumberForChapter(1)).toBe(1);
    expect(seasonNumberForChapter(11)).toBe(2);
    expect(seasonNumberForChapter(80)).toBe(8);
    expect(seasonForChapter(75).number).toBe(8);
    expect(seasonForChapter(1).titleFr).toBe('Devenir un habitué');
  });

  it('le panneau n’ouvre que la saison en cours et replie les autres', () => {
    expect(careerPanel).toContain('new Set([activeSeason.id])');
    expect(careerPanel).toContain('aria-expanded={isOpen}');
    expect(careerPanel).toContain("data-open={isOpen ? 'true' : 'false'}");
    expect(careerPanel).toContain('career-season-');
    expect(careerPanel).toContain('p20-chapter-row');
  });

  it('le pied d’actions est hors du corps défilant', () => {
    const bodyEnd = careerPanel.indexOf('</div>\n\n        <div className="p20-actions">');
    expect(bodyEnd).toBeGreaterThan(0);
    expect(careerPanel.indexOf('className="p20-actions"')).toBeGreaterThan(careerPanel.indexOf('className="p19-body p20-body"'));
  });

  it('lot31.css est importé après lot30.css et fixe les règles Carrière', () => {
    expect(main.indexOf('./styles/lot31.css')).toBeGreaterThan(main.indexOf('./styles/lot30.css'));
    expect(css).toMatch(/\.p20-season__head\s*\{[\s\S]*?min-height:\s*48px/);
    expect(css).toMatch(/\.p20-modal \.p20-actions\s*\{[\s\S]*?flex:\s*0 0 auto/);
    expect(css).toMatch(/\.p20-modal \.p20-actions \.btn\s*\{[\s\S]*?min-height:\s*44px/);
    expect(css).toMatch(/\.p20-modal \.p20-body\s*\{[\s\S]*?overflow-y:\s*auto\s*!important/);
  });
});
