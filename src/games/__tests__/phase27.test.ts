import { describe, expect, it, beforeEach } from 'vitest';
// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import {
  GAME_HELP_IDS,
  ROOM_HELP_IDS,
  buildHelpSteps,
  roomHelpId,
  tableHelpId,
  type HelpContext,
  type HelpId,
} from '../../ui/help/helpContent';
import { useHelpStore } from '../../ui/help/helpStore';
import { ROOM_LIST } from '../../data/rooms';

const src = (path: string) => readFileSync(path, 'utf8');
const base: HelpContext = { lang: 'fr' };

function steps(id: HelpId, ctx: Partial<HelpContext> = {}) {
  return buildHelpSteps(id, { ...base, ...ctx });
}

describe('Phase 27 — aide « Comment jouer » en direct', () => {
  beforeEach(() => useHelpStore.getState().resetForTests());

  it('couvre les 13 jeux demandés et les 15 salles', () => {
    for (const id of ['blackjack', 'roulette', 'baccara', 'craps', 'poker', 'machines', 'roue', 'keno', 'sicbo', 'videopoker', 'bingo', 'tournoi', 'cabaret']) {
      expect(GAME_HELP_IDS).toContain(id);
    }
    expect(ROOM_HELP_IDS).toHaveLength(15);
    for (const room of ROOM_LIST) {
      expect(ROOM_HELP_IDS).toContain(roomHelpId(room.id));
    }
    expect(tableHelpId('baccarat')).toBe('baccara');
    expect(tableHelpId('blackjack')).toBe('blackjack');
    expect(tableHelpId('roulette')).toBe('roulette');
    expect(tableHelpId('craps')).toBe('craps');
    expect(tableHelpId('poker')).toBe('poker');
  });

  it('chaque jeu et chaque salle ont des étapes courtes, ciblées et bilingues', () => {
    const all = [...GAME_HELP_IDS, ...ROOM_HELP_IDS];
    for (const id of all) {
      for (const lang of ['fr', 'en'] as const) {
        const list = buildHelpSteps(id, { lang });
        expect(list.length, `${id} (${lang})`).toBeGreaterThanOrEqual(2);
        for (const s of list) {
          expect(s.id).toBeTruthy();
          expect(s.target, `${id}/${s.id} cible`).toBeTruthy();
          expect(s.title.length, `${id}/${s.id} titre`).toBeGreaterThan(2);
          expect(s.body.length, `${id}/${s.id} phrase`).toBeGreaterThan(10);
          expect(s.body.length, `${id}/${s.id} pas un mur de texte`).toBeLessThan(220);
          const sentences = s.body.match(/[.!?](\s|$)/g) ?? [];
          expect(sentences.length, `${id}/${s.id} une à deux phrases courtes`).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  it('l’aide de roulette s’adapte à l’état réel de la table', () => {
    const noBet = steps('roulette', { roulettePhase: 'betting', rouletteBet: 0 });
    expect(noBet.some((s) => /Posez une mise/i.test(s.title))).toBe(true);
    expect(noBet.some((s) => /s’active dès qu’une mise/i.test(s.body))).toBe(true);

    const withBet = steps('roulette', { roulettePhase: 'betting', rouletteBet: 50 });
    expect(withBet.some((s) => /Vos mises sont posées/i.test(s.title))).toBe(true);
    expect(withBet.some((s) => /Lancer la bille/i.test(s.title))).toBe(true);

    const spinning = steps('roulette', { roulettePhase: 'spinning' });
    expect(spinning.map((s) => s.title)).toContain('La bille tourne');

    const result = steps('roulette', { roulettePhase: 'result' });
    expect(result.map((s) => s.title)).toContain('Numéro gagnant');
  });

  it('l’aide de blackjack, keno, sic bo, machines, bingo et tournoi suit la phase', () => {
    expect(steps('blackjack', { bjPhase: 'idle' }).map((s) => s.title)).toContain('Choisissez un jeton');
    expect(steps('blackjack', { bjPhase: 'player' }).map((s) => s.title)).toContain('Tirer ou rester');
    expect(steps('blackjack', { bjPhase: 'dealer' }).map((s) => s.title)).toContain('Le croupier joue');
    expect(steps('blackjack', { bjPhase: 'settled' }).map((s) => s.title)).toContain('Résultat de la main');

    expect(steps('keno', { kenoPicks: 0 }).some((s) => /Cochez vos numéros/.test(s.title))).toBe(true);
    expect(steps('keno', { kenoPicks: 4 }).some((s) => /4 numéros cochés/.test(s.title))).toBe(true);
    expect(steps('keno', { kenoDrawing: true }).some((s) => /verrouillée/.test(s.body))).toBe(true);

    expect(steps('sicbo', { sicboRolling: true }).some((s) => /attendez le résultat/i.test(s.body))).toBe(true);
    expect(steps('machines', { slotPhase: 'spinning' }).some((s) => /Rouleaux en rotation/.test(s.title))).toBe(true);
    expect(steps('bingo', { lotteryPicks: 3 }).some((s) => /3 \/ 5 numéros choisis/.test(s.title))).toBe(true);
    expect(steps('tournoi', { grandActive: true, grandPhase: 'bet' }).map((s) => s.id)).toContain('gt-play');
    expect(steps('tournoi', { grandActive: false }).map((s) => s.id)).toContain('gt-enter');

    const cabaret = steps('room-cabaret', { roomName: 'Cabaret d’Or' });
    expect(cabaret[0]!.body).toContain('Cabaret d’Or');
    expect(cabaret[1]!.body).toMatch(/Keno et Sic Bo/);
  });

  it('traduit les étapes en anglais', () => {
    expect(buildHelpSteps('roulette', { lang: 'en', roulettePhase: 'spinning' })[0]!.title).toBe('The ball is spinning');
    expect(buildHelpSteps('blackjack', { lang: 'en', bjPhase: 'player' })[0]!.title).toBe('Your hand');
    expect(buildHelpSteps('machines', { lang: 'en' }).some((s) => /Spin/.test(s.title))).toBe(true);
  });

  it('le magasin d’aide ouvre, avance, recule et ferme sans toucher au jeu', () => {
    const store = useHelpStore.getState();
    store.open('roulette', { roulettePhase: 'betting' });
    expect(useHelpStore.getState().helpId).toBe('roulette');
    expect(useHelpStore.getState().step).toBe(0);
    expect(useHelpStore.getState().ctx.roulettePhase).toBe('betting');
    store.next(3);
    expect(useHelpStore.getState().step).toBe(1);
    store.next(3);
    store.next(3);
    expect(useHelpStore.getState().step).toBe(2);
    store.prev();
    expect(useHelpStore.getState().step).toBe(1);
    store.go(99);
    expect(useHelpStore.getState().step).toBe(99);
    store.close();
    expect(useHelpStore.getState().helpId).toBeNull();
    expect(useHelpStore.getState().step).toBe(0);
  });
});

describe('Phase 27 — aide accessible et présente partout', () => {
  it('bouton d’aide dans chaque écran de jeu et dans le HUD des salles', () => {
    const files = [
      'src/ui/table/TableGame.tsx',
      'src/ui/slot/SlotGame.tsx',
      'src/ui/fortunewheel/FortuneWheelOverlay.tsx',
      'src/ui/arcade/ArcadeOverlay.tsx',
      'src/ui/phase19/HoldemTable.tsx',
      'src/ui/phase19/MultiVideoPokerGame.tsx',
      'src/ui/phase19/TournamentsPanel.tsx',
      'src/ui/phase26/GrandTournoiPanel.tsx',
      'src/ui/Hud.tsx',
    ];
    for (const f of files) {
      const text = src(f);
      expect(text, f).toContain('HelpButton');
      expect(text, `${f} : identifiant d'aide`).toMatch(/HelpButton id=|id=\{roomHelpId|id=\{tableHelpId|id=\{arcadeHelpId/);
    }
    const hud = src('src/ui/Hud.tsx');
    expect(hud).toContain("data-help=\"hud-room\"");
    expect(hud).toContain("data-help=\"hud-wallet\"");
    expect(hud).toContain('dataHelp="hud-help"');
  });

  it('fermeture croix + Échap, flèches, lecteur d’écran et focus', () => {
    const overlay = src('src/ui/help/HelpOverlay.tsx');
    expect(overlay).toContain('data-help-overlay');
    expect(overlay).toContain('role="dialog"');
    expect(overlay).toContain('aria-modal="false"');
    expect(overlay).toContain('aria-labelledby="help-tip-title"');
    expect(overlay).toContain('aria-describedby="help-tip-body"');
    expect(overlay).toContain("e.key === 'Escape'");
    expect(overlay).toContain("e.key === 'ArrowRight'");
    expect(overlay).toContain("e.key === 'ArrowLeft'");
    expect(overlay).toContain('closeRef.current?.focus()');
    expect(overlay).toContain('returnFocus.current?.focus?.()');
    const btn = src('src/ui/help/HelpButton.tsx');
    expect(btn).toContain('aria-label=');
    expect(btn).toContain('aria-haspopup="dialog"');
    expect(btn).toContain('aria-expanded=');
    const css = src('src/styles/phase27.css');
    expect(css).toContain('.help-halo');
    expect(css).toContain('.help-tip__arrow');
    expect(css).toContain('position: fixed');
    expect(css).toContain(':focus-visible');
  });

  it('budget DOM : bulle d’aide compacte, un seul sprite SVG inline', () => {
    const overlay = src('src/ui/help/HelpOverlay.tsx');
    const jsxTags = (overlay.match(/<[a-zA-Z][a-zA-Z0-9]*[\s>]/g) ?? []).length;
    expect(jsxTags).toBeLessThanOrEqual(34);
    const btn = src('src/ui/help/HelpButton.tsx');
    expect((btn.match(/<[a-zA-Z][a-zA-Z0-9]*[\s>]/g) ?? []).length).toBeLessThanOrEqual(4);
    const icon = src('src/ui/icons/UiIcon.tsx');
    expect(icon).toContain('<symbol');
    expect(icon).toContain('<use href=');
    expect(icon).not.toContain('<img');
    const app = src('src/ui/App.tsx');
    expect(app).toContain('<SvgSprite />');
    expect(app).toContain('<HelpOverlay />');
  });
});

describe('Phase 27 — passe d’interfaces et optimisation', () => {
  it('aucune fonctionnalité retirée : les raccourcis et écrans clés restent présents', () => {
    const table = src('src/ui/table/TableGame.tsx');
    for (const label of ["'Règles'", "'Historique'", "'Quitter'", 'RouletteGame', 'BlackjackGame', 'BaccaratGame', 'PokerGame', 'CrapsGame']) {
      expect(table, label).toContain(label);
    }
    const slot = src('src/ui/slot/SlotGame.tsx');
    for (const label of ['PaytableModal', 'HistoryModal', 'SlotControls', 'downloadObjectAsGLB']) expect(slot, label).toContain(label);
    const menu = src('src/ui/MainMenu.tsx');
    for (const label of ['showBonus', 'showMeta', 'showSocial', 'showPhase19', 'showGrand', 'showDecor', 'showP12', 'showChallenges', 'showAudio']) {
      expect(menu, label).toContain(label);
    }
    const arcade = src('src/ui/arcade/ArcadeOverlay.tsx');
    for (const label of ['WheelGame', 'HighCardGame', 'SicBoGame', 'KenoGame', 'LotteryGame', 'PrecisionGame', 'ChallengesPanel']) {
      expect(arcade, label).toContain(label);
    }
  });

  it('mouvement court, contraste AA et onglet caché sans animation', () => {
    const css = src('src/styles/phase27.css');
    expect(css).toContain('--p27-dur: 160ms');
    expect(css).toContain('--p27-text: #f6f1e7');
    expect(css).toContain('--p27-muted: #d2cabd');
    expect(css).toContain('prefers-reduced-motion');
    expect(css).toContain("html[data-tab-hidden='true']");
    expect(css).toContain('animation-play-state: paused');
    expect(src('src/game/Game.ts')).toContain('document.hidden) return');
    expect(src('src/ui/App.tsx')).toContain('visibilitychange');
  });

  it('polices préchargées, icônes vectorielles, hubs chargés à la demande et en-tête de table mémoïsé', () => {
    const html = src('index.html');
    expect(html).toContain('rel="preload"');
    expect(html).toContain('as="style"');
    expect(html).toContain('display=swap');
    const app = src('src/ui/App.tsx');
    expect(app).toContain("lazy(() => import('./p12/P12Hub'))");
    expect(app).toContain('Suspense');
    const menu = src('src/ui/MainMenu.tsx');
    expect(menu).toContain("lazy(() => import('./bonus/BonusHub'))");
    expect(menu).toContain("lazy(() => import('./phase19/Phase19Hub'))");
    const table = src('src/ui/table/TableGame.tsx');
    expect(table).toContain('const TableHeader = memo(');
    expect(src('src/ui/widgets/Stepper.tsx')).toContain('memo(function Stepper');
    expect(src('src/ui/widgets/PaylineDiagram.tsx')).toContain('memo(function PaylineDiagram');
    expect(src('src/ui/arcade/ArcadeGames.tsx')).toContain('memo(function ChipRow');
  });
});
