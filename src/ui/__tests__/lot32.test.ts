import { describe, expect, it } from 'vitest';
declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
import { measureCasinoWarRtp } from '../../games/casinoWar';
import { createRng } from '../../slots/rng';
import { createWakeLockController } from '../mobile/wakeLock';
import { haptic, installMobileHarden, HAPTIC_ACTION_SELECTOR } from '../mobile/mobileHarden';
import { installBackNavigation, isBackGuarded, performBack } from '../mobile/backNavigation';
import { useGameStore } from '../../game/store';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
const css = read('src/styles/lot32.css');
const main = read('src/main.tsx');
const app = read('src/ui/App.tsx');
const game = read('src/game/Game.ts');
const wakeLockSrc = read('src/ui/mobile/wakeLock.ts');
const backSrc = read('src/ui/mobile/backNavigation.ts');

describe('Lot 32 — Casino War : tirage semé de 500 mains et égalités naturelles', () => {
  it('compte les égalités sur 500 mains reproductibles sans forçage ?war=', () => {
    const a = measureCasinoWarRtp(createRng(20261225), 500, { ante: 100, tieBet: 0, decision: () => 'war' });
    const b = measureCasinoWarRtp(createRng(20261225), 500, { ante: 100, tieBet: 0, decision: () => 'war' });
    expect(a.hands).toBe(500);
    expect(a).toEqual(b);
    expect(a.firstTies).toBeGreaterThan(0);
    // Chaque égalité naturelle mène à une décision : bataille ici.
    expect(a.wars).toBe(a.firstTies);
    expect(a.warWins + a.warLosses).toBe(a.wars);
    expect(a.surrenders).toBe(0);
    expect(a.warWins).toBeGreaterThan(0);
    expect(a.warLosses).toBeGreaterThan(0);
    // Cohérence comptable : net = rendu - misé.
    expect(a.mainNet).toBe(a.mainReturned - a.mainWagered);
  });

  it('Abandon sur égalité naturelle : moitié rendue, soit -50 RC pour une mise de 100', () => {
    const r = measureCasinoWarRtp(createRng(20261225), 500, { ante: 100, tieBet: 0, decision: () => 'surrender' });
    expect(r.firstTies).toBeGreaterThan(0);
    expect(r.surrenders).toBe(r.firstTies);
    expect(r.wars).toBe(0);
    const base = measureCasinoWarRtp(createRng(20261225), 500, { ante: 100, tieBet: 0, decision: () => 'war' });
    // Chaque égalité abandonnée coûte 50 RC de moins que si elle avait été jouée en bataille gagnée/perdue :
    // l'écart total est exactement 50 × (warWins - warLosses) au profit de l'Abandon.
    expect(r.mainNet).toBe(base.mainNet + 150 * base.warLosses - 150 * base.warWins);
  });

  it('aucune égalité forcée hors ?war= dans le store Cercle', () => {
    const store = read('src/games/cercle/cercleTableStore.ts');
    expect(store).toContain('warDebugRig');
    expect(store).toMatch(/warDebugRig\(typeof window === 'undefined' \? '' : window\.location\.search\)/);
  });
});

describe('Lot 32 — zones sûres, anti-zoom, highlight et sélection', () => {
  it('lot32.css est importé après lot31.css et couvre les zones sûres', () => {
    expect(main.indexOf('./styles/lot32.css')).toBeGreaterThan(main.indexOf('./styles/lot31.css'));
    expect(css).toMatch(/\.p34-overlay\s*\{[\s\S]*?var\(--safe-top\)/);
    expect(css).toMatch(/\.p34-card\s*\{[\s\S]*?var\(--safe-bottom\)/);
    expect(css).toMatch(/\.lang-toggle\s*\{[\s\S]*?var\(--safe-top\)/);
    expect(css).toMatch(/\.p3d__dock[\s\S]*?var\(--safe-bottom\)/);
  });

  it('boutons sans surbrillance bleue, sans sélection, touch-action manipulation', () => {
    expect(css).toMatch(/button,[\s\S]*?-webkit-tap-highlight-color:\s*transparent/);
    expect(css).toMatch(/button,[\s\S]*?user-select:\s*none/);
    expect(css).toMatch(/button,[\s\S]*?touch-action:\s*manipulation/);
    const index = read('index.html');
    expect(index).toContain('viewport-fit=cover');
    expect(index).toMatch(/user-scalable=no|maximum-scale=1/);
  });

  it('mobileHarden est installé au démarrage et bloque gestes + double clic', () => {
    expect(main).toContain('installMobileHarden()');
    expect(main).toContain("from './ui/mobile/mobileHarden'");
    expect(HAPTIC_ACTION_SELECTOR).toContain('cercle2-');
    expect(HAPTIC_ACTION_SELECTOR).toContain('p2p-poker-');
  });
});

describe('Lot 32 — retour haptique court', () => {
  it('appelle navigator.vibrate sans exception, même si absent ou refusé', () => {
    const original = navigator.vibrate;
    const calls: number[] = [];
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (ms: number) => {
        calls.push(ms);
        return true;
      },
    });
    expect(haptic()).toBe(true);
    expect(calls).toEqual([10]);
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: () => {
        throw new Error('refusé');
      },
    });
    expect(haptic(10)).toBe(false);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: original });
  });

  it('déclenche la vibration sur une action de jeu tactile, pas à la souris', () => {
    const calls: number[] = [];
    const original = navigator.vibrate;
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (ms: number) => {
        calls.push(ms);
        return true;
      },
    });
    const listeners = new Map<string, Array<(e: Event) => void>>();
    const doc = {
      addEventListener: (type: string, fn: (e: Event) => void) => {
        listeners.set(type, [...(listeners.get(type) ?? []), fn]);
      },
      removeEventListener: (type: string, fn: (e: Event) => void) => {
        listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn));
      },
    } as unknown as Document;
    const cleanup = installMobileHarden(doc);
    const button = {
      disabled: false,
      closest: (selector: string) => (selector.includes('cercle2-') || selector.includes('button') ? button : null),
    };
    const fire = (type: string, init: Record<string, unknown>) => {
      let prevented = false;
      const event = {
        ...init,
        preventDefault: () => {
          prevented = true;
        },
        get defaultPrevented() {
          return prevented;
        },
      } as unknown as Event;
      for (const fn of listeners.get(type) ?? []) fn(event);
      return event;
    };
    fire('pointerdown', { target: button, isPrimary: true, pointerType: 'touch' });
    expect(calls).toEqual([10]);
    fire('pointerdown', { target: button, isPrimary: true, pointerType: 'mouse' });
    expect(calls).toEqual([10]);
    button.disabled = true;
    fire('pointerdown', { target: button, isPrimary: true, pointerType: 'touch' });
    expect(calls).toEqual([10]);
    // double clic annulé sur un bouton
    const dbl = fire('dblclick', { target: button });
    expect(dbl.defaultPrevented).toBe(true);
    cleanup();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: original });
  });
});

describe('Lot 32 — Screen Wake Lock pendant une main', () => {
  it('demande le verrou, le relâche à la fin et ignore les refus', async () => {
    let requested = 0;
    let released = 0;
    let rejectNext = false;
    const nav = {
      wakeLock: {
        request: async (type: 'screen') => {
          requested++;
          expect(type).toBe('screen');
          if (rejectNext) throw new Error('permission refusée');
          return {
            released: false,
            release: async () => {
              released++;
            },
            addEventListener: () => {},
          };
        },
      },
    };
    const docListeners: Record<string, Array<() => void>> = {};
    const doc = {
      visibilityState: 'visible',
      addEventListener: (type: string, fn: () => void) => {
        docListeners[type] = [...(docListeners[type] ?? []), fn];
      },
      removeEventListener: (type: string, fn: () => void) => {
        docListeners[type] = (docListeners[type] ?? []).filter((f) => f !== fn);
      },
    };
    const c = createWakeLockController(nav, doc as never);
    c.setActive(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(requested).toBe(1);
    expect(c.isHeld()).toBe(true);
    c.setActive(false);
    expect(released).toBe(1);
    expect(c.isHeld()).toBe(false);

    // Refus : aucune exception, pas de verrou mais le contrôleur reste utilisable.
    rejectNext = true;
    c.setActive(true);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(requested).toBe(2);
    expect(c.isHeld()).toBe(false);

    // API absente : aucun appel, aucune erreur.
    const c2 = createWakeLockController({}, doc as never);
    c2.setActive(true);
    expect(c2.isHeld()).toBe(false);
    c.dispose();
    c2.dispose();
  });

  it('App branche le Wake Lock sur screen === playing et le nettoie', () => {
    expect(app).toContain('createWakeLockController');
    expect(app).toMatch(/setActive\(screen === 'playing'\)/);
    expect(app).toContain('controller.dispose()');
    expect(wakeLockSrc).toContain("api.request('screen')");
    expect(wakeLockSrc).toContain('catch {');
  });
});

describe('Lot 32 — bouton retour Android et Échap', () => {
  it('Game.handleBackButton existe et renvoie au hall au lieu de mettre en pause', () => {
    expect(game).toContain('handleBackButton(): void');
    expect(game).toContain("if (store.room && store.room !== 'hall')");
    expect(game).toContain('this.returnToHall();');
    expect(backSrc).toContain('installBackNavigation');
  });

  it('sans moteur 3D : ferme le panneau ouvert puis ramène au hall, jamais au menu', () => {
    useGameStore.setState({ screen: 'menu', panel: null, p41: null, cercle: null, bank: false, room: null });
    expect(isBackGuarded()).toBe(false);
    useGameStore.setState({ screen: 'playing', room: 'cercle', panel: 'pause' });
    expect(isBackGuarded()).toBe(true);
    expect(performBack()).toBe(true);
    expect(useGameStore.getState().panel).toBeNull();
    expect(useGameStore.getState().room).toBe('cercle');
    expect(useGameStore.getState().screen).toBe('playing');
    expect(performBack()).toBe(true);
    expect(useGameStore.getState().room).toBe('hall');
    expect(useGameStore.getState().screen).toBe('playing');
    useGameStore.setState({ screen: 'menu', panel: null, room: null });
  });

  it('popstate : consomme la sentinelle, ferme le panneau, puis revient au hall sans quitter la partie', () => {
    useGameStore.setState({ screen: 'menu', panel: null, p41: null, room: null });
    let pushed = 0;
    const listeners = new Map<string, Array<(e: Event) => void>>();
    const history = {
      state: null as Record<string, unknown> | null,
      pushState(data: Record<string, unknown> | null, _unused: string, _url?: string) {
        pushed++;
        history.state = data;
      },
      replaceState(data: Record<string, unknown> | null) {
        history.state = data;
      },
    };
    const fakeWin = {
      history,
      location: { href: 'https://example.test/Gamble/' },
      addEventListener: (type: string, fn: (e: Event) => void) => {
        listeners.set(type, [...(listeners.get(type) ?? []), fn]);
      },
      removeEventListener: (type: string, fn: (e: Event) => void) => {
        listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn));
      },
    };
    const cleanup = installBackNavigation(fakeWin as unknown as Window);
    expect(pushed).toBe(0);

    useGameStore.setState({ screen: 'playing', room: 'cercle', panel: null });
    expect(pushed).toBe(1);
    expect((history.state as Record<string, unknown> | null)?.__royaleBack).toBe(true);
    // Simule un retour Android : popstate + état toujours en jeu, panneau ouvert.
    useGameStore.setState({ panel: 'pause' });
    history.state = null;
    for (const fn of listeners.get('popstate') ?? []) fn(new Event('popstate'));
    expect(useGameStore.getState().panel).toBeNull();
    expect(useGameStore.getState().screen).toBe('playing');
    expect(pushed).toBe(2);
    expect((history.state as Record<string, unknown> | null)?.__royaleBack).toBe(true);

    history.state = null;
    for (const fn of listeners.get('popstate') ?? []) fn(new Event('popstate'));
    expect(useGameStore.getState().room).toBe('hall');
    expect(useGameStore.getState().screen).toBe('playing');
    expect(pushed).toBe(3);

    cleanup();
    useGameStore.setState({ screen: 'menu', room: null, panel: null });
  });
});
