import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWallet } from '../../economy/walletStore';
import { useTableStore } from '../../games/tableStore';
import { useSlotStore } from '../../slots/slotStore';
import { useGameStore } from '../../game/store';
import { useCercleTableStore } from '../../games/cercle/cercleTableStore';
import { useStudTableStore } from '../../games/stud/studTableStore';
import { getSlotConfig } from '../../data/machines';
import { resumeSavedSession } from '../../games/resumeSession';
import {
  CERCLE_SESSION_KEY,
  SLOT_SESSION_KEY,
  STUD_SESSION_KEY,
  TABLE_SESSION_KEY,
  clearPersistedSessions,
  readCercleSession,
  readPersistedSession,
  readSlotSession,
  readStudSession,
  readTableSession,
} from '../../games/sessionPersist';
import { usePolish } from '../../polish/polishStore';
import { useProfile } from '../../progression/profileStore';
import { ACHIEVEMENTS } from '../../progression/catalog';
import { HostEngine, TIME_BANK_MS } from '../../net/p2p/hostEngine';
import { createRng } from '../../slots/rng';
import type { P2PIdentity } from '../../net/p2p/types';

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

const vibrate = vi.fn((_pattern: number | number[]) => true);
Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true });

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

function resetCercleStore(): void {
  useCercleTableStore.setState({
    game: null,
    tableId: null,
    chip: 25,
    ante: 0,
    tieBet: 0,
    stage: 'betting',
    playerCards: [],
    dealerCards: [],
    dealerRevealed: 0,
    csState: null,
    cwState: null,
    settled: null,
    roundKey: 0,
    notice: '',
    lastAnte: 0,
    lastTieBet: 0,
  });
}

function resetStudStore(): void {
  useStudTableStore.setState({
    game: null,
    tableId: null,
    chip: 25,
    ante: 0,
    pairPlus: 0,
    stage: 'betting',
    playerCards: [],
    dealerCards: [],
    dealerRevealed: 0,
    settled: null,
    keepSecond: null,
    keepThird: null,
    roundKey: 0,
    notice: '',
    lastAnte: 0,
    lastPairPlus: 0,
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
  usePolish.getState().leaveDemo();
  clearPersistedSessions();
  mem.clear();
  resetTableStore();
  resetSlotStore();
  resetCercleStore();
  resetStudStore();
  useGameStore.setState({ screen: 'menu', panel: null, paused: false, stud: null, cercle: null });
  useWallet.getState().resetWallet();
  vibrate.mockClear();
});

describe('Lot 39 — reprise étendue à toutes les sauvegardes', () => {
  it('royal-five : quitter garde mise + dernier tour, reprise sans crédit/débit', async () => {
    const config = getSlotConfig('royal-five');
    expect(config).not.toBeNull();
    const betA = config!.betSteps[0] ?? 1;
    useSlotStore.getState().enterMachine('royal-five');
    useSlotStore.getState().setBetPerLine(betA);
    useSlotStore.getState().setActiveLines(2);
    expect(useSlotStore.getState().spin()).toBe(true);
    for (let reel = 0; reel < (config!.reels ?? 3); reel += 1) useSlotStore.getState().notifyReelStopped(reel);
    const settled = useWallet.getState().balance;
    const saved = localStorage.getItem(SLOT_SESSION_KEY);
    expect(saved).not.toBeNull();
    expect(readSlotSession()?.kind).toBe('royal-five');
    expect(readSlotSession()?.lastSpinBet).toEqual({ betPerLine: betA, activeLines: 2 });

    // Quitter la machine en cours : la sauvegarde reste, aucun règlement supplémentaire.
    useSlotStore.getState().leaveMachine();
    expect(useSlotStore.getState().machineId).toBeNull();
    expect(readSlotSession()?.machineId).toBe('royal-five');
    expect(useWallet.getState().balance).toBe(settled);

    resetSlotStore();
    useGameStore.setState({ screen: 'menu' });
    expect(await resumeSavedSession()).toBe('slot');
    expect(useSlotStore.getState().machineId).toBe('royal-five');
    expect(useSlotStore.getState().lastSpinBet).toEqual({ betPerLine: betA, activeLines: 2 });
    expect(useWallet.getState().balance).toBe(settled);
    expect(readTableSession()).toBeNull();
    expect(readCercleSession()).toBeNull();
    expect(readStudSession()).toBeNull();
  });

  it('classic-slots : quitter en cours garde la sauvegarde sans débit ni crédit', () => {
    const config = getSlotConfig('classic-slots')!;
    const betA = config.betSteps[0] ?? 1;
    useSlotStore.getState().enterMachine('classic-slots');
    useSlotStore.getState().setBetPerLine(betA);
    useSlotStore.getState().setActiveLines(2);
    expect(useSlotStore.getState().spin()).toBe(true);
    for (let reel = 0; reel < (config.reels ?? 3); reel += 1) useSlotStore.getState().notifyReelStopped(reel);
    const during = useWallet.getState().balance;
    useSlotStore.getState().leaveMachine();
    expect(useSlotStore.getState().machineId).toBeNull();
    expect(readSlotSession()?.machineId).toBe('classic-slots');
    expect(useWallet.getState().balance).toBe(during);
  });

  it('Cercle Caribbean Stud : main en cours sauvegardée, quitter puis reprendre sans RC', async () => {
    useCercleTableStore.getState().enter('caribbeanstud', 'cercle-caribbeanstud-1');
    useCercleTableStore.getState().setChip(25);
    useCercleTableStore.getState().addBet('ante');
    expect(useCercleTableStore.getState().ante).toBe(50);
    useCercleTableStore.getState().deal();
    expect(useCercleTableStore.getState().stage).toBe('decision');
    const cards = [...useCercleTableStore.getState().playerCards];
    const spinnedState = useWallet.getState().balance;
    expect(spinnedState).toBe(9_950);
    const snap = readCercleSession();
    expect(snap?.game).toBe('caribbeanstud');
    expect(snap?.stage).toBe('decision');
    expect(snap?.ante).toBe(50);

    useCercleTableStore.getState().leave();
    expect(useCercleTableStore.getState().game).toBeNull();
    expect(readCercleSession()).not.toBeNull();
    expect(useWallet.getState().balance).toBe(spinnedState);

    resetCercleStore();
    useGameStore.setState({ screen: 'menu', cercle: null });
    expect(await resumeSavedSession()).toBe('cercle');
    expect(useGameStore.getState().cercle).toEqual({ game: 'caribbeanstud', tableId: 'cercle-caribbeanstud-1' });
    expect(useCercleTableStore.getState().game).toBe('caribbeanstud');
    expect(useCercleTableStore.getState().stage).toBe('decision');
    expect(useCercleTableStore.getState().ante).toBe(50);
    expect(useCercleTableStore.getState().playerCards).toEqual(cards);
    expect(useWallet.getState().balance).toBe(spinnedState);
    expect(readSlotSession()).toBeNull();
    expect(readTableSession()).toBeNull();
  });

  it('Cercle Casino War : étape (égalité ou résultat) et mises restaurées sans RC', async () => {
    useCercleTableStore.getState().enter('casinowar', 'cercle-casinowar-1');
    useCercleTableStore.getState().setChip(25);
    useCercleTableStore.getState().addBet('ante');
    useCercleTableStore.getState().addBet('tieBet');
    useCercleTableStore.getState().deal();
    const stage = useCercleTableStore.getState().stage;
    const ante = useCercleTableStore.getState().ante;
    const tieBet = useCercleTableStore.getState().tieBet;
    const playerCards = [...useCercleTableStore.getState().playerCards];
    const balance = useWallet.getState().balance;
    expect(readCercleSession()?.game).toBe('casinowar');

    useCercleTableStore.getState().leave();
    expect(useWallet.getState().balance).toBe(balance);
    resetCercleStore();
    useGameStore.setState({ screen: 'menu', cercle: null });
    expect(await resumeSavedSession()).toBe('cercle');
    expect(useCercleTableStore.getState().game).toBe('casinowar');
    expect(useCercleTableStore.getState().stage).toBe(stage);
    expect(useCercleTableStore.getState().ante).toBe(ante);
    expect(useCercleTableStore.getState().tieBet).toBe(tieBet);
    expect(useCercleTableStore.getState().playerCards).toEqual(playerCards);
    expect(useWallet.getState().balance).toBe(balance);
  });

  it('Three Card Poker : main distribuée sauvegardée, quitter puis reprendre sans RC', async () => {
    useStudTableStore.getState().enter('threecard', 'stud-threecard-1');
    useStudTableStore.getState().setChip(25);
    useStudTableStore.getState().addBet('ante');
    useStudTableStore.getState().addBet('pairPlus');
    useStudTableStore.getState().deal();
    expect(useStudTableStore.getState().stage).toBe('decision');
    expect(useStudTableStore.getState().ante).toBe(50);
    expect(useStudTableStore.getState().pairPlus).toBe(25);
    const playerCards = [...useStudTableStore.getState().playerCards];
    const dealerCards = [...useStudTableStore.getState().dealerCards];
    const balance = useWallet.getState().balance;
    expect(balance).toBe(9_925);
    expect(readStudSession()?.game).toBe('threecard');
    expect(readStudSession()?.stage).toBe('decision');

    useStudTableStore.getState().leave();
    expect(useStudTableStore.getState().game).toBeNull();
    expect(readStudSession()).not.toBeNull();
    expect(useWallet.getState().balance).toBe(balance);

    resetStudStore();
    useGameStore.setState({ screen: 'menu', stud: null });
    expect(await resumeSavedSession()).toBe('stud');
    expect(useGameStore.getState().stud).toEqual({ game: 'threecard', tableId: 'stud-threecard-1' });
    expect(useStudTableStore.getState().game).toBe('threecard');
    expect(useStudTableStore.getState().stage).toBe('decision');
    expect(useStudTableStore.getState().ante).toBe(50);
    expect(useStudTableStore.getState().pairPlus).toBe(25);
    expect(useStudTableStore.getState().playerCards).toEqual(playerCards);
    expect(useStudTableStore.getState().dealerCards).toEqual(dealerCards);
    expect(useWallet.getState().balance).toBe(balance);
    expect(readCercleSession()).toBeNull();
    expect(readSlotSession()).toBeNull();
  });

  it('une seule sauvegarde active à la fois et « Jouer » efface tout', () => {
    useTableStore.getState().enterTable('rl-1');
    expect(readTableSession()).not.toBeNull();
    useSlotStore.getState().enterMachine('royal-five');
    expect(readTableSession()).toBeNull();
    expect(readSlotSession()?.machineId).toBe('royal-five');
    useCercleTableStore.getState().enter('casinowar', 'cercle-casinowar-1');
    expect(readSlotSession()).toBeNull();
    expect(readCercleSession()?.game).toBe('casinowar');
    useStudTableStore.getState().enter('threecard', 'stud-threecard-1');
    expect(readCercleSession()).toBeNull();
    expect(readStudSession()?.game).toBe('threecard');
    expect(readPersistedSession()).toEqual({ studGame: 'threecard', tableId: 'stud-threecard-1' });

    clearPersistedSessions();
    expect(localStorage.getItem(TABLE_SESSION_KEY)).toBeNull();
    expect(localStorage.getItem(SLOT_SESSION_KEY)).toBeNull();
    expect(localStorage.getItem(CERCLE_SESSION_KEY)).toBeNull();
    expect(localStorage.getItem(STUD_SESSION_KEY)).toBeNull();
    expect(readPersistedSession()).toBeNull();
    const menu = read('src/ui/MainMenu.tsx');
    expect(menu).toMatch(/const play = \(\) => \{[\s\S]*clearPersistedSessions\(\)[\s\S]*enterGame\(\)/);
  });
});

describe('Lot 39 — pause auto en arrière-plan et minuteur multi', () => {
  it('l’app ouvre la pause sur visibilitychange / pagehide (téléphone) et suspend les minuteurs de table', () => {
    const app = read('src/ui/App.tsx');
    expect(app).toContain("document.addEventListener('visibilitychange', onVisibility)");
    expect(app).toContain("window.addEventListener('pagehide', pauseNow)");
    expect(app).toContain('isMobileExperience()');
    expect(app).toContain('s.setPaused(true)');
    expect(app).toContain('exitPointerLock');
    const tableGame = read('src/ui/table/TableGame.tsx');
    expect(tableGame).toContain('const paused = useGameStore((s) => s.paused)');
    expect(tableGame).toMatch(/if \(paused \|\| kind !== 'roulette'/);
    expect(tableGame).toMatch(/if \(paused \|\| kind !== 'blackjack'/);
    expect(tableGame).toMatch(/if \(paused \|\| kind !== 'baccarat'/);
    expect(tableGame).toMatch(/if \(paused \|\| kind !== 'craps'/);
    const store = read('src/game/store.ts');
    expect(store).toContain("panel: paused ? (s.panel === 'credits' || s.panel === 'map' ? s.panel : 'pause') : null");
  });

  it('la banque de temps du multi ne compte pas pendant la pause arrière-plan', () => {
    const HOST: P2PIdentity = { id: 'host-tab-l39', name: 'Hôte', avatar: 'fox' };
    const GUEST: P2PIdentity = { id: 'guest-tab-l39', name: 'Invité', avatar: 'owl' };
    const now = { value: 20_000 };
    const engine = new HostEngine({ roomCode: 'LOT39T', game: 'poker', host: HOST, rng: createRng(5), clock: () => now.value, startingStack: 2000 });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: false });
    expect(engine.stateFor(HOST.id).poker?.actor).toBe(0);
    expect(engine.handleIntent(HOST.id, 'table:timebank').ok).toBe(true);
    const before = engine.stateFor(HOST.id);
    const deadline = before.deadline!;

    // L'app passe 90 s en arrière-plan : au retour, l'horloge du moteur est décalée
    // du temps masqué avant le tick (onlineStore ne tick pas pendant que caché).
    engine.pauseTimers(90_000);
    now.value += 90_000;
    expect(engine.stateFor(HOST.id).deadline).toBe(deadline + 90_000);
    engine.tick(now.value);
    expect(engine.stateFor(HOST.id).poker?.actor).toBe(0);
    expect(engine.stateFor(HOST.id).phase).toBe('hand');
    now.value += 1_000;
    engine.tick(now.value);
    expect(engine.stateFor(HOST.id).poker?.actor).toBe(0);
    expect(engine.stateFor(HOST.id).phase).toBe('hand');

    // Sans pause, le délai étendu (TIME_BANK_MS) finit par expirer normalement.
    now.value = deadline + 90_000 + TIME_BANK_MS + 500;
    engine.tick(now.value);
    expect(engine.stateFor(HOST.id).poker?.actor).not.toBe(0);

    const online = read('src/net/onlineStore.ts');
    expect(online).toContain("document.visibilityState === 'hidden'");
    expect(online).toContain('hostEngine.pauseTimers(hiddenMs)');
    expect(read('src/net/p2p/pausableClock.ts')).toContain('export function pausableNow');
  });
});
