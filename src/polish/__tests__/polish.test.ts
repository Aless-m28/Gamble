import { describe, expect, it } from 'vitest';
import {
  boardEntriesForDemo, buildReplaySteps, cacheWeightLabel, defaultDemo, defaultTutorial, demoCredit, demoDebit, detectLanguage,
  DICT, fontZoomCss, formatBytesMo, GAME_HELP, gameHelp, isReplayableGame, L, normalizeFontSize, normalizeLang, normalizePerfMode,
  perfBudget, prefersReducedMotion, readableOn, resolvePerfTier, sanitizeDemo, sanitizeTutorial, t, TUTORIAL_STEPS,
  tutorialNext, tutorialPrev, tutorialProgress, tutorialRestart, replayIdForEntry,
} from '../polish';
import { applyPolishDocument, defaultPolish, loadPolish, sanitizePolish, savePolish, usePolish } from '../polishStore';

describe('multilingue FR / EN', () => {
  it('détecte la langue du navigateur et normalise', () => {
    expect(detectLanguage('en-US')).toBe('en');
    expect(detectLanguage('EN')).toBe('en');
    expect(detectLanguage('fr-FR')).toBe('fr');
    expect(detectLanguage('de-DE')).toBe('fr');
    expect(detectLanguage(null)).toBe('fr');
    expect(normalizeLang('en')).toBe('en');
    expect(normalizeLang('xx')).toBeNull();
  });
  it('dictionnaire complet : mêmes clés en FR et EN, aucune chaîne vide', () => {
    const fr = Object.keys(DICT.fr).sort();
    const en = Object.keys(DICT.en).sort();
    expect(en).toEqual(fr);
    for (const k of fr) {
      expect(DICT.fr[k]!.trim().length).toBeGreaterThan(0);
      expect(DICT.en[k]!.trim().length).toBeGreaterThan(0);
    }
    expect(DICT.en['menu.play']).toBe('Play');
    expect(DICT.fr['menu.play']).toBe('Jouer');
  });
  it('traduit avec variables et repli', () => {
    expect(t('en', 'menu.tier')).toBe('tier');
    expect(t('fr', 'menu.tier')).toBe('palier');
    expect(t('en', 'inconnue.cle')).toBe('inconnue.cle');
    expect(t('fr', 'menu.tier', {})).toBe('palier');
    expect(L('en', 'Bonjour', 'Hello')).toBe('Hello');
    expect(L('fr', 'Bonjour', 'Hello')).toBe('Bonjour');
  });
});

describe('accessibilité', () => {
  it('tailles de police, mouvement réduit, contrastes', () => {
    expect(normalizeFontSize('large')).toBe('large');
    expect(normalizeFontSize('xlarge')).toBe('xlarge');
    expect(normalizeFontSize('mega')).toBe('normal');
    expect(fontZoomCss('normal')).toBe('100%');
    expect(fontZoomCss('large')).toBe('112%');
    expect(fontZoomCss('xlarge')).toBe('125%');
    expect(prefersReducedMotion('auto', false)).toBe(false);
    expect(prefersReducedMotion('auto', true)).toBe(true);
    expect(prefersReducedMotion('reduce', false)).toBe(true);
    expect(readableOn('#ffd77a')).toBe('#07070b');
    expect(readableOn('#07070b')).toBe('#f7f2e4');
    expect(readableOn('n’importe quoi')).toBe('#f7f2e4');
  });
});

describe('mode démo', () => {
  it('solde séparé, débit borné, crédit plafonné, reset', () => {
    const d = defaultDemo();
    expect(d.balance).toBe(5000);
    expect(d.active).toBe(false);
    expect(demoDebit(d, 6000).ok).toBe(false);
    const r = demoDebit(d, 250);
    expect(r.ok).toBe(true);
    expect(r.state.balance).toBe(4750);
    expect(r.state.rounds).toBe(1);
    expect(demoCredit(r.state, 500).balance).toBe(5250);
    expect(demoCredit(r.state, 10_000_000).balance).toBe(1_000_000);
    expect(sanitizeDemo({ balance: -5, active: true })).toEqual({ active: true, balance: 0, rounds: 0 });
    expect(sanitizeDemo('x')).toEqual(defaultDemo());
  });
  it('en démo, les entrées du joueur sont retirées des classements', () => {
    const entries = [{ name: 'Lea', score: 10 }, { name: 'Zoé', score: 20 }];
    expect(boardEntriesForDemo(entries, 'Lea', false)).toHaveLength(2);
    expect(boardEntriesForDemo(entries, 'Lea', true).map((e) => e.name)).toEqual(['Zoé']);
  });
});

describe('perf mobile', () => {
  it('paliers Auto / Min / Basse', () => {
    expect(normalizePerfMode('low')).toBe('low');
    expect(normalizePerfMode('xx')).toBe('auto');
    expect(resolvePerfTier('low', { mobile: false, cores: 16, memoryGb: 16 })).toBe('low');
    expect(resolvePerfTier('min', { mobile: true, cores: 8 })).toBe('low');
    expect(resolvePerfTier('min', { mobile: false, cores: 8 })).toBe('medium');
    expect(resolvePerfTier('auto', { mobile: true, cores: 4, memoryGb: 3 })).toBe('low');
    expect(resolvePerfTier('auto', { mobile: true, cores: 8, memoryGb: 8 })).toBe('medium');
    expect(resolvePerfTier('auto', { mobile: false, cores: 8 })).toBe('high');
    expect(resolvePerfTier('auto', { mobile: false, saveData: true })).toBe('low');
  });
  it('budgets, poids de cache formaté', () => {
    expect(perfBudget('low')).toMatchObject({ dpr: 1, shadows: false, hubAnim: false, lazyGlb: true });
    expect(perfBudget('medium').dpr).toBe(1.25);
    expect(perfBudget('high').dpr).toBe(2);
    expect(perfBudget('high').lazyGlb).toBe(true);
    expect(cacheWeightLabel(0)).toBe('0 ko');
    expect(cacheWeightLabel(2048)).toBe('2 ko');
    expect(cacheWeightLabel(5.5 * 1024 * 1024)).toBe('5.50 Mo');
    expect(formatBytesMo(1024 * 1024)).toBe('1.00 Mo');
  });
});

describe('tutoriel et aide par jeu', () => {
  it('parcours guidé en 6 étapes, relançable', () => {
    expect(TUTORIAL_STEPS.map((s) => s.id)).toEqual(['move', 'machine', 'round', 'bonus', 'shop', 'demo']);
    let s = defaultTutorial();
    expect(s.done).toBe(false);
    expect(tutorialProgress(s)).toBe(0);
    s = tutorialNext(s);
    expect(s.step).toBe(1);
    expect(s.done).toBe(false);
    s = tutorialPrev(s);
    expect(s.step).toBe(0);
    for (let i = 0; i < 10; i++) s = tutorialNext(s);
    expect(s.step).toBe(TUTORIAL_STEPS.length - 1);
    expect(s.done).toBe(true);
    expect(tutorialProgress(s)).toBe(1);
    const r = tutorialRestart(s);
    expect(r).toEqual({ done: false, step: 0, restarts: 1 });
    expect(sanitizeTutorial({ step: 99, done: true }).step).toBe(TUTORIAL_STEPS.length - 1);
    expect(sanitizeTutorial(null)).toEqual(defaultTutorial());
    for (const step of TUTORIAL_STEPS) {
      expect(step.title.fr.length).toBeGreaterThan(0);
      expect(step.title.en.length).toBeGreaterThan(0);
      expect(step.body.en.length).toBeGreaterThan(0);
    }
  });
  it('aide par jeu : roulette, blackjack, poker, craps, bingo, poker vidéo, slots, etc.', () => {
    const ids = GAME_HELP.map((g) => g.id);
    for (const id of ['roulette', 'blackjack', 'poker', 'craps', 'bingo', 'videopoker', 'slots', 'keno']) expect(ids).toContain(id);
    expect(ids.length).toBeGreaterThanOrEqual(9);
    expect(gameHelp('craps')?.steps.length).toBeGreaterThanOrEqual(2);
    expect(gameHelp('inconnu')).toBeUndefined();
    for (const g of GAME_HELP) {
      expect(g.goal.fr.length).toBeGreaterThan(0);
      expect(g.goal.en.length).toBeGreaterThan(0);
      expect(g.tips.en.length).toBeGreaterThan(0);
      expect(g.steps.every((s) => s.fr.length > 0 && s.en.length > 0)).toBe(true);
    }
  });
});

describe('capture automatique des replays', () => {
  const base = { label: 'Roulette européenne', bet: 50, win: 100, net: 50, detail: 'Rouge 17', at: Date.UTC(2026, 11, 19) };
  it('reconnaît les jeux replayables', () => {
    for (const g of ['roulette', 'blackjack', 'poker', 'craps']) expect(isReplayableGame(g)).toBe(true);
    expect(isReplayableGame('slots')).toBe(false);
    expect(isReplayableGame('baccarat')).toBe(false);
  });
  it('construit les étapes françaises et anglaises', () => {
    const fr = buildReplaySteps({ ...base, game: 'roulette' }, 'fr');
    expect(fr.length).toBe(4);
    expect(fr[0]!.label).toContain('50 RC');
    expect(fr[2]!.detail).toBe('Rouge 17');
    expect(fr[3]!.detail).toBe('+100 RC');
    const en = buildReplaySteps({ ...base, game: 'blackjack', win: 0, net: -50, detail: '' }, 'en');
    expect(en[0]!.label).toBe('Bet placed: 50 RC');
    expect(en[2]!.detail).toBe('No win on this round');
    expect(en.length).toBe(5);
    expect(buildReplaySteps({ ...base, game: 'craps' }, 'fr').some((s) => s.label.includes('dés'))).toBe(true);
    expect(buildReplaySteps({ ...base, game: 'poker' }, 'en').some((s) => s.label.includes('river'))).toBe(true);
    expect(buildReplaySteps({ ...base, game: 'slots' }, 'fr').length).toBeGreaterThan(0);
    expect(replayIdForEntry({ id: 'abc', at: 1 })).toBe('rp-auto-abc');
  });
});

describe('sauvegarde des réglages', () => {
  it('assainit, persiste et applique au document', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    // Lot 24 — français par défaut, même avec un navigateur en anglais.
    const def = defaultPolish('en-GB');
    expect(def.lang).toBe('fr');
    expect(def.langChosen).toBe(false);
    expect(sanitizePolish({ lang: 'en', langChosen: false }, 'en').lang).toBe('fr');
    expect(sanitizePolish({ lang: 'fr', langChosen: true, fontSize: 'large', motion: 'reduce', perfMode: 'low', tutorial: { done: true, step: 2 }, demo: { active: true, balance: 300, rounds: 4 } }, 'en')).toMatchObject({ lang: 'fr', langChosen: true, fontSize: 'large', motion: 'reduce', perfMode: 'low', tutorial: { done: true, step: 2 }, demo: { active: true, balance: 300, rounds: 4 } });
    expect(sanitizePolish({ langChosen: true, lang: 'zz' }, 'en').lang).toBe('fr');
    expect(loadPolish(null, 'en')).toEqual(defaultPolish('en'));
    savePolish(storage, def);
    expect(mem.size).toBe(2);
    expect(loadPolish(storage, 'fr').lang).toBe('fr');
    // Un choix explicite d'anglais est mémorisé et rechargé.
    savePolish(storage, { ...def, lang: 'en', langChosen: true });
    expect(loadPolish(storage, 'fr').lang).toBe('en');
    expect(loadPolish(storage, 'fr').langChosen).toBe(true);
    const g = globalThis as unknown as { document?: unknown };
    const fakeRoot = { lang: '', dataset: {} as Record<string, string> };
    g.document = { documentElement: fakeRoot };
    applyPolishDocument({ lang: 'en', fontSize: 'xlarge', motion: 'reduce', perfMode: 'low' });
    expect(fakeRoot.lang).toBe('en');
    expect(fakeRoot.dataset.font).toBe('xlarge');
    expect(fakeRoot.dataset.motion).toBe('reduce');
    expect(fakeRoot.dataset.perf).toBe('low');
  });
  it('actions du store : démo, tutoriel, langue', () => {
    const g = globalThis as unknown as { document?: unknown };
    const fakeRoot = { lang: '', dataset: {} as Record<string, string> };
    g.document = { documentElement: fakeRoot };
    usePolish.getState().setLang('en');
    expect(usePolish.getState().lang).toBe('en');
    usePolish.getState().enterDemo();
    expect(usePolish.getState().demo.active).toBe(true);
    expect(usePolish.getState().demoDebit(999999)).toBe(false);
    expect(usePolish.getState().demoDebit(100)).toBe(true);
    usePolish.getState().leaveDemo();
    expect(usePolish.getState().demo.active).toBe(false);
    usePolish.getState().tutorialRestart();
    expect(usePolish.getState().tutorial.step).toBe(0);
    usePolish.getState().tutorialSkip();
    expect(usePolish.getState().tutorial.done).toBe(true);
    usePolish.getState().setLang('fr');
    expect(fakeRoot.lang).toBe('fr');
    g.document = undefined;
  });
});
