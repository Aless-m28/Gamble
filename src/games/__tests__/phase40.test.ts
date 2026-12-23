import { describe, expect, it } from 'vitest';
// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync, existsSync } from 'node:fs';
import {
  TOP_CAMERA_KINDS,
  computeTablePose,
  isTopCameraKind,
  tableCameraKindFor,
  tableScreenPoint,
} from '../../game/camera/tableCamera';
import { QUICK_HELP, quickHelpFor, reminderShortcuts, shortcutKeysLabel, type QuickHelpId } from '../../ui/table/tableHelp';
import {
  UPDATE_BUST_PARAM,
  VERSION_PATH,
  fetchRemoteBuild,
  isNewerBuild,
  runningBuildId,
  stripUpdateBust,
  withUpdateBust,
} from '../../pwa/version';

const src = (path: string) => readFileSync(path, 'utf8');
const IDS: QuickHelpId[] = ['roulette', 'blackjack', 'baccarat', 'poker', 'craps', 'quiz', 'switch', 'auction', 'cascades', 'baccarat-royal', 'machine', 'threecard', 'letitride', 'caribbeanstud', 'casinowar'];

describe('Phase 40 — tables spéciales jouables en vue 3D', () => {
  it('la caméra de table reconnaît le Studio, les Enchères, le Baccarat Royal et les Cascades', () => {
    for (const kind of ['quiz', 'switch', 'auction', 'cascades', 'baccarat-royal'] as const) {
      expect(tableCameraKindFor(kind)).toBe(kind);
    }
    expect(tableCameraKindFor('fountain')).toBeNull();
    // Tables spéciales à tapis : vue de dessus par défaut, siège en option.
    for (const kind of ['switch', 'baccarat-royal', 'quiz', 'auction'] as const) {
      expect(TOP_CAMERA_KINDS).toContain(kind);
      expect(isTopCameraKind(kind)).toBe(true);
      const top = computeTablePose({ kind, x: 2, z: -8, rotationY: 0, view: 'top' });
      const seat = computeTablePose({ kind, x: 2, z: -8, rotationY: 0, view: 'seat' });
      expect(top.eye.y).toBeGreaterThan(seat.eye.y);
      expect(top.eye.y).toBeGreaterThan(3.5);
      expect(top.up.y).toBeCloseTo(0, 6);
      expect(seat.up.y).toBe(1);
    }
    // Switch et Baccarat Royal : même cadrage vertical que le blackjack / baccara (4,20 m).
    for (const kind of ['switch', 'baccarat-royal'] as const) {
      const pose = computeTablePose({ kind, x: 0, z: 0, view: 'top' });
      expect(pose.eye.y).toBeCloseTo(4.2, 5);
      expect(pose.look.y).toBeCloseTo(0.93, 5);
      expect(pose.fov).toBe(60);
    }
    // La machine Cascades garde un cadrage frontal au-dessus de la borne.
    expect(isTopCameraKind('cascades')).toBe(false);
    const cab = computeTablePose({ kind: 'cascades', x: 0, z: 0, rotationY: -Math.PI / 2, view: 'top' });
    expect(cab.eye.y).toBeLessThan(2.2);
    expect(cab.eye.y).toBeGreaterThan(cab.look.y + 0.4);
    expect(cab.up.y).toBe(1);
  });

  it('les points du tapis des tables spéciales se projettent dans l’écran (zones cliquables stables)', () => {
    for (const kind of ['switch', 'baccarat-royal', 'quiz', 'auction', 'cascades'] as const) {
      for (const [x, z] of [[0, 0], [-0.6, 0.4], [0.6, -0.4], [0, 0.9]] as const) {
        const p = tableScreenPoint(kind, { x, z }, 16 / 9, 'none', 'top');
        expect(p.x).toBeGreaterThanOrEqual(0.02);
        expect(p.x).toBeLessThanOrEqual(0.98);
        expect(p.y).toBeGreaterThanOrEqual(0.02);
        expect(p.y).toBeLessThanOrEqual(0.98);
      }
    }
    // Switch : croupier en haut, mains du joueur en bas (vue de dessus).
    const dealer = tableScreenPoint('switch', { x: 0, z: -0.95 }, 16 / 9, 'none', 'top');
    const hand = tableScreenPoint('switch', { x: 0, z: 0.42 }, 16 / 9, 'none', 'top');
    expect(dealer.y).toBeLessThan(hand.y);
  });

  it('chaque overlay spécial bascule entre vue 3D (défaut) et fenêtre 2D, avec HUD transparent', () => {
    const overlays: Array<[string, string, string, boolean]> = [
      ['src/ui/studio/StudioQuizOverlay.tsx', 'quiz', 'studio-quiz-overlay', false],
      ['src/ui/studio/SwitchOverlay.tsx', 'switch', 'switch-overlay', true],
      ['src/ui/auction/AuctionOverlay.tsx', 'auction', 'auction-overlay', true],
      ['src/ui/cascade/CascadeSlotOverlay.tsx', 'cascades', 'cascade-overlay', true],
      ['src/ui/studio/BaccaratRoyalOverlay.tsx', 'baccarat-royal', 'royal-overlay', true],
    ];
    for (const [file, kind, testId, projected] of overlays) {
      const text = src(file);
      expect(text, `${file} : HUD 3D`).toContain('SpecialHud');
      expect(text, `${file} : bascule 2D`).toContain('useSpecialView');
      if (projected) expect(text, `${file} : caméra`).toMatch(new RegExp(`useTablePoint\\('${kind}'\\)`));
      expect(text, `${file} : camKind`).toMatch(new RegExp(`camKind="${kind}"`));
      expect(text, `${file} : testid`).toContain(`testId="${testId}"`);
      expect(text, `${file} : vue 2D conservée`).toMatch(new RegExp(`data-testid="${testId}"`));
    }
    const hud = src('src/ui/table/SpecialHud.tsx');
    for (const needle of ['Vue 2D', 'QuickHelpButton', 'p40-hall-btn', 'backToHall', 'ShortcutBar', 'toggleCameraView']) {
      expect(hud, needle).toContain(needle);
    }
    const slot = src('src/ui/slot/SlotGame.tsx');
    for (const needle of ['useSpecialView', 'slot--${viewMode}', 'slot-view-btn', 'slot-hall-btn', 'TableQuickHelp', 'ShortcutBar', 'backToHall']) {
      expect(slot, needle).toContain(needle);
    }
  });

  it('les raccourcis chiffres et P restent actifs dans les fenêtres 2D des tables spéciales', () => {
    for (const file of ['src/ui/studio/StudioQuizOverlay.tsx', 'src/ui/auction/AuctionOverlay.tsx', 'src/ui/cascade/CascadeSlotOverlay.tsx', 'src/ui/studio/BaccaratRoyalOverlay.tsx']) {
      const text = src(file);
      expect(text, `${file} : réponses chiffres en 2D`).not.toContain("if (viewMode === '3d' && r && cur");
      expect(text, `${file} : P en 2D`).not.toContain("viewMode === '3d' && (k === 'p')");
      expect(text, `${file} : mises Cascades en 2D`).not.toContain("viewMode === '3d' && !busyRef.current");
      expect(text, `${file} : jetons Royal en 2D`).not.toMatch(/viewMode === '3d'\) \{\n\s*const n = Number\(k\);/);
    }
  });

  it('le clic sur ses propres cartes au poker déclenche l’action principale (parler/suivre), comme au blackjack', () => {
    const view = src('src/ui/table/Table3DView.tsx');
    expect(view).toContain('poker-cards-self');
    expect(view).toContain('Touchez vos cartes = Parler / Suivre');
    expect(view).toContain("pokerAction(pkLegal.canCheck ? { type: 'check' } : { type: 'call' })");
    expect(view).toContain('pkPeek');
    // Au blackjack, toucher ses cartes = Tirer (comportement existant conservé).
    expect(view).toContain('Touchez vos cartes = Tirer');
    expect(view).toContain('bjHit()');
  });

  it('les tables spéciales reçoivent leur caméra 3D par la définition de table (Studio, Enchères, etc.)', () => {
    const game = src('src/game/Game.ts');
    expect(game).toContain("(target.id.startsWith('table-') ? target.id.slice('table-'.length) : undefined)");
    expect(game).toContain('const def = tableId ? getTable(tableId) : undefined;');
    expect(game).toContain('returnToHall(): void');
    expect(game).toContain("this.teleportToRoom('hall')");
    const back = src('src/ui/table/backToHall.ts');
    for (const needle of ['closeQuiz', 'closeSwitch', 'closeAuction', 'closeCascades', 'closeBaccaratRoyal', 'leaveTable', 'leaveMachine', 'returnToHall']) {
      expect(back, needle).toContain(needle);
    }
  });
});

describe('Phase 40 — aide rapide, raccourcis et retour au hall', () => {
  it('chaque table a des règles courtes et des raccourcis cohérents (FR/EN)', () => {
    expect(Object.keys(QUICK_HELP).sort()).toEqual([...IDS].sort());
    for (const id of IDS) {
      const help = quickHelpFor(id);
      expect(help.rulesFr.length, `${id} règles FR`).toBeGreaterThanOrEqual(3);
      expect(help.rulesEn.length, `${id} règles EN`).toBe(help.rulesFr.length);
      expect(help.shortcuts.length, `${id} raccourcis`).toBeGreaterThanOrEqual(2);
      for (const line of [...help.rulesFr, ...help.rulesEn]) expect(line.length, `${id}/${line}`).toBeGreaterThan(15);
      for (const sc of help.shortcuts) {
        expect(sc.keys.length, `${id} touches`).toBeGreaterThanOrEqual(1);
        expect(sc.fr.length).toBeGreaterThanOrEqual(3);
        expect(sc.en.length).toBeGreaterThanOrEqual(3);
      }
      expect(reminderShortcuts(id).length).toBeGreaterThanOrEqual(2);
      expect(reminderShortcuts(id).length).toBeLessThanOrEqual(4);
    }
    // Action principale : Espace partout où il y a une action de jeu.
    for (const id of ['roulette', 'blackjack', 'baccarat', 'poker', 'craps', 'quiz', 'switch', 'auction', 'cascades', 'baccarat-royal', 'machine', 'threecard', 'letitride'] as QuickHelpId[]) {
      expect(quickHelpFor(id).shortcuts.some((s) => s.keys[0] === 'Espace'), id).toBe(true);
    }
    expect(shortcutKeysLabel({ keys: ['1', '…', '6'], fr: '', en: '' })).toBe('1–6');
    expect(shortcutKeysLabel({ keys: ['Espace'], fr: '', en: '' })).toBe('Espace');
  });

  it('l’aide rapide explique les règles, liste les raccourcis et propose le retour au hall', () => {
    const qhelp = src('src/ui/table/TableQuickHelp.tsx');
    for (const needle of ['data-testid="quick-help"', 'Règles de la table', 'Raccourcis clavier', 'quick-help-hall', 'Retour au hall', 'Escape', 'addEventListener(\'keydown\', onKey, true)', 'Table2DQuickActions', 'view-3d-btn', 'quick-help-2d', 'hall-2d-btn']) {
      expect(qhelp, needle).toContain(needle);
    }
    // La 2D reste une option : chaque fenêtre 2D spéciale garde le retour 3D, l'aide rapide, le hall et son bouton Quitter d'origine.
    const twoD: Array<[string, string, string]> = [
      ['src/ui/studio/StudioQuizOverlay.tsx', 'quiz', 'quiz-close'],
      ['src/ui/studio/SwitchOverlay.tsx', 'switch', 'switch-close'],
      ['src/ui/studio/BaccaratRoyalOverlay.tsx', 'baccarat-royal', 'royal-close'],
      ['src/ui/auction/AuctionOverlay.tsx', 'auction', 'auction-close'],
      ['src/ui/cascade/CascadeSlotOverlay.tsx', 'cascades', 'cascade-close'],
    ];
    for (const [file, qid, closeId] of twoD) {
      const text = src(file);
      expect(text, `${file} : barre 2D`).toContain(`<Table2DQuickActions id="${qid}" onToggleView={toggleView}`);
      expect(text, `${file} : quitter 2D`).toContain(`closeTestId="${closeId}"`);
    }
    // En vue 3D spéciale, le HUD de la salle et les bannières s'effacent derrière le HUD transparent.
    const app = src('src/ui/App.tsx');
    expect(app).toContain('const specialOpen = quizOpen || switchOpen || auctionOpen || cascadesOpen || baccaratRoyalOpen || studOpen || p41Open;');
    expect(app).toContain('{!specialOpen && <Hud />}');
    const css = src('src/styles/phase40.css');
    for (const needle of ['.slot--3d .slot__actions .help-btn', 'body:has(.slot--3d) .fast-travel-fab', '.t40-2d-actions', 'body:has(.t40-hud) .p28-daynight-badge', '.table__top .slot__actions .help-btn', '.table__top .slot__actions .table__travel-label', '.slot--3d .slot__jackpot {\n  display: none;', '.t3d__cards-label .t3d__hole.is-red', '.p34-playing-card.p34-playing-card.is-red', 'body:has(.table) .p29-soir', '.slot--2d .slot__top']) {
      expect(css, needle).toContain(needle);
    }
    const table = src('src/ui/table/TableGame.tsx');
    for (const needle of ['TableQuickHelp', 'QuickHelpButton', 'table-hall-btn', 'onHall={backToHall}', 'ShortcutBar id={kind}']) {
      expect(table, needle).toContain(needle);
    }
    expect(src('src/ui/table/Table3DView.tsx')).toContain('<ShortcutBar id={kind} />');
  });
});

describe('Phase 40 — plus jamais de vieille version en cache', () => {
  it('le service worker v15 fait réseau d’abord sans cache HTTP pour le HTML et ignore version.json', () => {
    const sw = src('public/sw.js');
    expect(sw).toContain("royale-casino-v15-0");
    expect(sw).toContain("fetch(new Request(req.url, { cache: 'no-store'");
    expect(sw).toContain("url.pathname.endsWith('/version.json')");
    expect(sw).toContain("req.mode === 'navigate'");
    expect(sw).toContain("SKIP_WAITING");
    expect(sw).toContain("CLEAR_OLD_CACHES");
    expect(sw).toContain('OFFLINE_HTML');
    expect(sw).toContain('hors ligne');
    // Un SW de mise à jour attend l'accord de l'utilisateur (pas de skipWaiting inconditionnel).
    expect(sw).toContain('if (firstInstall) await self.skipWaiting();');
    // Les GLB restent précachés (>= 48) et Draco est présent.
    expect((sw.match(/\.\/models\/[a-z0-9_-]+\.glb/g) ?? []).length).toBeGreaterThanOrEqual(48);
    expect(sw).toContain('./draco/draco_decoder.wasm');
    // Les anciens caches sont purgés à l'activation.
    expect(sw).toContain('keys.filter((k) => !k.startsWith(VERSION))');
  });

  it('l’application compare version.json à son identifiant de build et recharge avec contournement de cache', () => {
    expect(VERSION_PATH).toBe('./version.json');
    expect(UPDATE_BUST_PARAM).toBe('_v');
    expect(isNewerBuild('abc', 'xyz')).toBe(true);
    expect(isNewerBuild('xyz', 'xyz')).toBe(false);
    expect(isNewerBuild(null, 'xyz')).toBe(false);
    expect(isNewerBuild('', 'xyz')).toBe(false);
    expect(runningBuildId()).toBeTruthy();
    const busted = withUpdateBust('https://aless-m28.github.io/Gamble/?x=1', 1234);
    expect(busted).toContain('_v=1234');
    expect(busted).toContain('x=1');
    expect(stripUpdateBust(busted)).toBe('https://aless-m28.github.io/Gamble/?x=1');
    expect(stripUpdateBust('https://aless-m28.github.io/Gamble/')).toBeNull();
    const reg = src('src/pwa/registerSW.ts');
    for (const needle of ['checkForUpdate', 'fetchRemoteBuild', 'isNewerBuild', 'updatefound', 'SKIP_WAITING', 'CLEAR_OLD_CACHES', 'withUpdateBust', 'visibilitychange', 'updateViaCache: \'none\'']) {
      expect(reg, needle).toContain(needle);
    }
    const banner = src('src/ui/UpdateBanner.tsx');
    for (const needle of ['update-banner', 'update-reload', 'applyUpdate', 'Une nouvelle version est disponible', 'Recharger']) {
      expect(banner, needle).toContain(needle);
    }
    expect(src('src/ui/App.tsx')).toContain('<UpdateBanner />');
    const vite = src('vite.config.ts');
    expect(vite).toContain("fileName: 'version.json'");
    expect(vite).toContain('__BUILD_ID__');
  });

  it('fetchRemoteBuild lit le réseau en no-store et renvoie null en cas d’erreur', async () => {
    const calls: Array<{ url: string; cache?: string }> = [];
    const id = await fetchRemoteBuild(async (url, init) => {
      calls.push({ url, cache: init?.cache });
      return { ok: true, json: async () => ({ id: ' build-42 ' }) };
    }, 777);
    expect(id).toBe('build-42');
    expect(calls[0]!.url).toBe('./version.json?t=777');
    expect(calls[0]!.cache).toBe('no-store');
    const bad = await fetchRemoteBuild(async () => ({ ok: false, json: async () => ({ id: 'x' }) }));
    expect(bad).toBeNull();
    const broken = await fetchRemoteBuild(async () => { throw new Error('offline'); });
    expect(broken).toBeNull();
    const empty = await fetchRemoteBuild(async () => ({ ok: true, json: async () => null }));
    expect(empty).toBeNull();
  });

  it('un fichier JS ou CSS manquant affiche un message lisible (pas d’écran noir)', () => {
    const html = src('index.html');
    for (const needle of ['__royaleBootFail', '__royaleBootReady', "tag === 'SCRIPT'", 'feuille de style', 'Recharger la page', 'boot-error', "addEventListener('error'", 'setTimeout', 'boot-noscript', 'JavaScript']) {
      expect(html, needle).toContain(needle);
    }
    const main = src('src/main.tsx');
    expect(main).toContain('BootBoundary');
    expect(main).toContain('__royaleBootFail');
    const boundary = src('src/ui/BootBoundary.tsx');
    expect(boundary).toContain('getDerivedStateFromError');
    expect(boundary).toContain('boot-boundary-error');
    expect(boundary).toContain('Recharger la page');
    expect(src('src/ui/App.tsx')).toContain('__royaleBootReady');
  });

  it('le correctif du voile (phase22.css) est conservé', () => {
    expect(existsSync('src/styles/phase22.css')).toBe(true);
    const css = src('src/styles/phase22.css');
    expect(css).toContain('.room-veil');
    expect(css).toContain('animation: p22-veil');
    expect(css).toContain('@keyframes p22-veil');
    expect(css).toContain('to { opacity: 0; }');
  });
});
