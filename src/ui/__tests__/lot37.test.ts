import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWallet } from '../../economy/walletStore';
import { useTableStore } from '../../games/tableStore';
import { useSlotStore } from '../../slots/slotStore';
import { useGameStore } from '../../game/store';
import { getSlotConfig } from '../../data/machines';
import { rouletteBetNumbers, totalRouletteBet } from '../../games/roulette';
import { detectFullscreenMode } from '../FullscreenButton';
import { resumeSavedSession } from '../../games/resumeSession';
import { TABLE_SESSION_KEY, SLOT_SESSION_KEY, clearPersistedSessions, readTableSession, readSlotSession } from '../../games/sessionPersist';
import type { Card, Rank } from '../../games/blackjack';
import { ACHIEVEMENTS } from '../../progression/catalog';
import { useProfile } from '../../progression/profileStore';
import { CAREER_CHAPTERS } from '../../games/phase20/career';
import { useCareerStore } from '../../games/phase20/careerStore';
import { usePolish } from '../../polish/polishStore';

declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

const FIXED_NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
beforeAll(() => {
  vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOON);
});
afterAll(() => {
  vi.restoreAllMocks();
});

function c(rank: Rank, suit: Card['suit'] = '♠'): Card {
  return { rank, suit };
}
function scripted(drawOrder: Card[]): Card[] {
  return [...drawOrder].reverse();
}

const mem = new Map<string, string>();
const mockStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => void mem.clear(),
  key: (i: number) => Array.from(mem.keys())[i] ?? null,
  get length() {
    return mem.size;
  },
};
Object.defineProperty(globalThis, 'localStorage', { value: mockStorage, configurable: true });

function resetTableStore(): void {
  useTableStore.setState({
    tableId: null,
    kind: null,
    tableName: '',
    roomName: '',
    chip: 25,
    notice: null,
    overlay: null,
    roulettePhase: 'betting',
    rouletteBets: [],
    rouletteLastBets: [],
    rouletteResult: null,
    rouletteHistory: [],
    rouletteMode: 'straight',
    roulettePendingStake: 0,
    rouletteSpinToken: 0,
    bjBet: 50,
    bjLastBet: 0,
    bjRound: null,
    bjShoe: [],
    bjBusy: false,
    banner: null,
    roundToken: 0,
  });
}

function resetSlotStore(): void {
  useSlotStore.setState({
    machineId: null,
    phase: 'idle',
    spinToken: 0,
    outcome: null,
    stoppedReels: 0,
    overlay: null,
    notice: null,
    jackpotBonus: 0,
    lastSpinBet: null,
  });
}

beforeEach(() => {
  const allAch = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 999]));
  const p = useProfile.getState();
  useProfile.setState({
    profile: { ...p.profile, achievements: allAch },
    demoProfile: { ...p.demoProfile, achievements: allAch },
    toasts: [],
  });
  useCareerStore.setState({
    completed: CAREER_CHAPTERS.map((chapter) => chapter.id),
    activeIndex: -1,
    replayId: null,
    replayBaseline: null,
    replayDone: false,
  });
  usePolish.getState().leaveDemo();
  resetTableStore();
  resetSlotStore();
  useGameStore.setState({ screen: 'menu', panel: null, paused: false });
  useWallet.getState().resetWallet();
  clearPersistedSessions();
});

describe('Lot 37 — bouton « Plein écran »', () => {
  it('détecte l’API Fullscreen, le repli iOS et le cas non supporté', () => {
    expect(detectFullscreenMode({ docEl: { requestFullscreen: () => {} }, userAgent: 'Desktop' })).toBe('native');
    expect(detectFullscreenMode({ docEl: { webkitRequestFullscreen: () => {} }, userAgent: 'Android' })).toBe('native');
    expect(detectFullscreenMode({ docEl: {}, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' })).toBe('ios');
    expect(detectFullscreenMode({ docEl: {}, userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe('ios');
    expect(detectFullscreenMode({ docEl: {}, userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' })).toBe('none');
  });

  it('bouton 44 px dans la zone sûre, API Fullscreen et sortie par Échap ou second appui', () => {
    const css = read('src/styles/lot37.css');
    expect(css).toMatch(/\.fs-fab,\s*\.fs-btn\s*\{[^}]*width:\s*44px/s);
    expect(css).toMatch(/\.fs-fab,\s*\.fs-btn\s*\{[^}]*height:\s*44px/s);
    expect(css).toMatch(/\.fs-fab\s*\{[^}]*left:\s*calc\(8px \+ var\(--safe-left\)\)/s);
    expect(css).toMatch(/@media \(orientation: landscape\) and \(max-height: 520px\)\s*\{[^}]*\.fs-fab\s*\{[^}]*--safe-left/s);
    const main = read('src/main.tsx');
    expect(main.indexOf('./styles/lot37.css')).toBeGreaterThan(main.indexOf('./styles/lot33.css'));
    const src = read('src/ui/FullscreenButton.tsx');
    expect(src).toContain('data-testid="fullscreen-btn"');
    expect(src).toContain("requestFullscreen");
    expect(src).toContain("webkitRequestFullscreen");
    expect(src).toContain("msRequestFullscreen");
    expect(src).toContain("exitFullscreen");
    expect(src).toContain("fullscreenchange");
    expect(src).toContain("e.key !== 'Escape'");
    expect(src).toContain("window.addEventListener('keydown', onKey, true)");
    expect(src).toMatch(/activeFullscreenElement\(\)[\s\S]*e\.stopImmediatePropagation\(\)[\s\S]*exitFullscreen\(\)/);
    expect(src).toContain("is-pseudo-fullscreen");
    expect(src).toContain("if (mode === 'none') return null");
    expect(src).toContain("aria-pressed={active}");
    const app = read('src/ui/App.tsx');
    expect(app).toContain("import FullscreenButton from './FullscreenButton'");
    expect(app).toMatch(/showFullscreenFab =[\s\S]*inMachine \|\| inTable \|\| studOpen \|\| cercleOpen\)/);
    expect(app).toContain('{showFullscreenFab && <FullscreenButton />}');
    const hud = read('src/ui/Hud.tsx');
    expect(hud).toContain("import FullscreenButton from './FullscreenButton'");
    expect(hud).toContain('<FullscreenButton />');
    const menu = read('src/ui/MainMenu.tsx');
    expect(menu).toContain('<FullscreenButton variant="menu" />');
    // Aucun rechargement de table sur rotation / changement plein écran.
    expect(app).not.toMatch(/orientationchange[\s\S]{0,120}reload/);
    expect(src).not.toContain('location.reload');
  });
});

describe('Lot 37 — « Reprendre ta partie » sur l’accueil', () => {
  it('le bouton n’apparaît qu’avec une sauvegarde et n’appelle aucune opération bancaire', () => {
    const menu = read('src/ui/MainMenu.tsx');
    expect(menu).toContain("readPersistedSession() !== null");
    expect(menu).toContain('data-testid="resume-session"');
    expect(menu).toContain("L(lang, 'Reprendre ta partie', 'Resume your game')");
    expect(menu).toContain('{hasSession && (');
    expect(menu).toContain("window.addEventListener('royale-session-change', sync)");
    const resume = read('src/games/resumeSession.ts');
    expect(resume).not.toContain('bankStake');
    expect(resume).not.toContain('bankCredit');
    expect(resume).not.toContain('settleTableRound');
    expect(resume).not.toContain('applySpinStart');
    expect(resume).not.toContain('setBjBet');
    expect(resume).toMatch(/teleportToRoom\(def\.room\)[\s\S]*writeTableSession\(snapshot\)[\s\S]*enterTable\(tableId\)/);
    expect(read('src/games/sessionPersist.ts')).toContain("'royale-session-change'");
    const pause = read('src/ui/PauseMenu.tsx');
    expect(pause).toMatch(/const tableSnap = readTableSession\(\)[\s\S]*resetPlayer\(true\)[\s\S]*if \(tableSnap\) writeTableSession\(tableSnap\)/);
  });

  it('sans sauvegarde : rien à reprendre, écran et solde inchangés', async () => {
    expect(await resumeSavedSession()).toBeNull();
    expect(useGameStore.getState().screen).toBe('menu');
    expect(useWallet.getState().balance).toBe(10_000);
  });

  it('reprend une main de blackjack sauvegardée sans changer le solde', async () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(100);
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
    const balance = useWallet.getState().balance;
    const saved = localStorage.getItem(TABLE_SESSION_KEY);
    expect(balance).toBe(9_900);
    resetTableStore();
    localStorage.setItem(TABLE_SESSION_KEY, saved!);
    useGameStore.setState({ screen: 'menu' });

    expect(await resumeSavedSession()).toBe('table');
    expect(useGameStore.getState().screen).toBe('playing');
    expect(useTableStore.getState().tableId).toBe('bj-1');
    expect(useTableStore.getState().bjBet).toBe(100);
    expect(useTableStore.getState().bjLastBet).toBe(100);
    expect(useTableStore.getState().bjRound?.phase).toBe('dealer');
    expect(useWallet.getState().balance).toBe(balance);
  });

  it('reprend un tour de roulette en cours et le règle une seule fois', async () => {
    useTableStore.getState().enterTable('rl-1');
    useTableStore.getState().setChip(25);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    expect(useTableStore.getState().spinRoulette(1)).toBe(true);
    const balanceDuring = useWallet.getState().balance;
    expect(balanceDuring).toBe(9_975);
    const saved = localStorage.getItem(TABLE_SESSION_KEY);
    resetTableStore();
    localStorage.setItem(TABLE_SESSION_KEY, saved!);
    useGameStore.setState({ screen: 'menu' });
    const before = useWallet.getState().balance;

    expect(await resumeSavedSession()).toBe('table');
    expect(useTableStore.getState().roulettePhase).toBe('spinning');
    expect(totalRouletteBet(useTableStore.getState().rouletteBets)).toBe(25);
    expect(useTableStore.getState().roulettePendingStake).toBe(25);
    expect(useWallet.getState().balance).toBe(before);
    useTableStore.getState().finishRoulette();
    expect(useTableStore.getState().roulettePhase).toBe('result');
    expect(useWallet.getState().balance).toBe(10_025);
    useTableStore.getState().finishRoulette();
    expect(useWallet.getState().balance).toBe(10_025);
  });

  it('reprend classic-slots avec la mise et le dernier tour, sans crédit ni débit', async () => {
    const config = getSlotConfig('classic-slots');
    expect(config).not.toBeNull();
    const betA = config!.betSteps[0] ?? 1;
    useSlotStore.getState().enterMachine('classic-slots');
    useSlotStore.getState().setBetPerLine(betA);
    useSlotStore.getState().setActiveLines(2);
    expect(useSlotStore.getState().spin()).toBe(true);
    for (let reel = 0; reel < (config!.reels ?? 3); reel += 1) useSlotStore.getState().notifyReelStopped(reel);
    const settled = useWallet.getState().balance;
    const saved = localStorage.getItem(SLOT_SESSION_KEY);
    expect(readSlotSession()?.lastSpinBet).toEqual({ betPerLine: betA, activeLines: 2 });
    resetSlotStore();
    localStorage.setItem(SLOT_SESSION_KEY, saved!);
    useGameStore.setState({ screen: 'menu' });

    expect(await resumeSavedSession()).toBe('slot');
    expect(useSlotStore.getState().machineId).toBe('classic-slots');
    expect(useSlotStore.getState().lastSpinBet).toEqual({ betPerLine: betA, activeLines: 2 });
    expect(useWallet.getState().balance).toBe(settled);
    expect(readTableSession()).toBeNull();
  });
});
