import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

// --- Stockage local simulé (les stores lisent localStorage au chargement) -----------
const mem = new Map<string, string>();
const fakeStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => { mem.set(k, String(v)); },
  removeItem: (k: string) => { mem.delete(k); },
  clear: () => { mem.clear(); },
  key: (i: number) => Array.from(mem.keys())[i] ?? null,
  get length() { return mem.size; },
};
(globalThis as unknown as { localStorage: unknown }).localStorage = fakeStorage;

let tableMod: typeof import('../../tableStore');
let holdemMod: typeof import('../../phase19/holdemStore');
let holdemDefs: typeof import('../../phase19/holdem');
let liveMod: typeof import('../../phase41/tournamentLiveStore');
let tournamentDefs: typeof import('../../phase41/tournamentLive');
let resumeTableMod: typeof import('../resumeTable');
let resumeHoldemMod: typeof import('../resumeHoldem');
let actions: typeof import('../resumeActions');
let walletMod: typeof import('../../../economy/walletStore');
let profileMod: typeof import('../../../progression/profileStore');
let careerMod: typeof import('../../phase20/careerStore');
let careerDefs: typeof import('../../phase20/career');
let catalogMod: typeof import('../../../progression/catalog');
let rouletteMod: typeof import('../../roulette');
let pokerMod: typeof import('../../poker');

const KEY_TABLE = 'royale-casino:v2:resume42-table';
const KEY_HOLDEM = 'royale-casino:v2:resume42-holdem';

beforeAll(async () => {
  tableMod = await import('../../tableStore');
  holdemMod = await import('../../phase19/holdemStore');
  holdemDefs = await import('../../phase19/holdem');
  liveMod = await import('../../phase41/tournamentLiveStore');
  tournamentDefs = await import('../../phase41/tournamentLive');
  resumeTableMod = await import('../resumeTable');
  resumeHoldemMod = await import('../resumeHoldem');
  actions = await import('../resumeActions');
  walletMod = await import('../../../economy/walletStore');
  profileMod = await import('../../../progression/profileStore');
  careerMod = await import('../../phase20/careerStore');
  careerDefs = await import('../../phase20/career');
  catalogMod = await import('../../../progression/catalog');
  rouletteMod = await import('../../roulette');
  pokerMod = await import('../../poker');
});

const table = () => tableMod.useTableStore.getState();
const holdem = () => holdemMod.useHoldemStore.getState();
const live = () => liveMod.useLiveTournamentStore.getState();
const balance = () => walletMod.useWallet.getState().balance;

/** Remet les magasins dans l'état d'un rechargement de page en conservant les snapshots. */
function simulateRefresh(): void {
  const saved = new Map(mem);
  // Réinitialise les magasins SANS régler les manches (un vrai rechargement ne crédite rien).
  tableMod.useTableStore.setState({
    tableId: null,
    kind: null,
    tableName: '',
    roomName: '',
    banner: null,
    overlay: null,
    notice: null,
    pokerHand: null,
    pokerBuyInPaid: false,
    pokerSngDone: false,
    pokerSngResult: null,
    bjRound: null,
    roulettePhase: 'betting',
    rouletteResult: null,
    baPhase: 'betting',
    baRound: null,
    baPayouts: null,
    crapsPhase: 'betting',
    crapsRoll: null,
  });
  holdemMod.useHoldemStore.setState({
    active: false,
    finished: null,
    hand: null,
    handNumber: 0,
    button: 0,
    stacks: [holdemDefs.HOLDEM_STACK, holdemDefs.HOLDEM_STACK, holdemDefs.HOLDEM_STACK, holdemDefs.HOLDEM_STACK, holdemDefs.HOLDEM_STACK, holdemDefs.HOLDEM_STACK],
    out: [false, false, false, false, false, false],
    banner: null,
    notice: null,
    potOdds: 0,
    equity: 0,
    cashout: 0,
    exhibition: false,
  });
  liveMod.useLiveTournamentStore.getState().resetForTests();
  mem.clear();
  for (const [k, v] of saved) mem.set(k, v);
}

/** Fait miser le joueur (les bots agissent d'abord, puis relance minimale). */
function commitPokerChips(): void {
  let guard = 0;
  while (guard < 40) {
    const hand = table().pokerHand;
    if (!hand || hand.phase !== 'betting') break;
    if (hand.toAct > 0) tableMod.useTableStore.getState().pokerBotAct();
    else {
      const legal = pokerMod.legalActions(hand, 0);
      tableMod.useTableStore.getState().pokerAction(legal.canRaise ? { type: 'raise', to: legal.minRaiseTo } : { type: 'call' });
      break;
    }
    guard += 1;
  }
  const h = table().pokerHand;
  if (h && h.phase === 'betting') {
    // Les bots peuvent encore parler après la relance : on laisse la main ouverte.
  }
}

/** Joue la main de poker en cours jusqu'au bout (bots + joueur suivent/parolent). */
function finishPokerHand(): void {
  let guard = 0;
  while (guard < 400) {
    const hand = table().pokerHand;
    if (!hand || hand.phase !== 'betting') break;
    if (hand.toAct > 0) tableMod.useTableStore.getState().pokerBotAct();
    else {
      const legal = pokerMod.legalActions(hand, 0);
      tableMod.useTableStore.getState().pokerAction(legal.canCheck ? { type: 'check' } : { type: 'call' });
    }
    guard += 1;
  }
}

beforeEach(() => {
  mem.clear();
  for (const k of [KEY_TABLE, KEY_HOLDEM, 'royale-casino:v2:resume42-cascade', liveMod.TOURNAMENT41_STORAGE_KEY]) mem.delete(k);
  // Neutralise les récompenses automatiques (succès/carrière) pour lire le solde exact.
  const all = Object.fromEntries(catalogMod.ACHIEVEMENTS.map((a) => [a.id, 999]));
  const p = profileMod.useProfile.getState();
  profileMod.useProfile.setState({
    profile: { ...p.profile, achievements: all },
    demoProfile: { ...p.demoProfile, achievements: all },
    toasts: [],
  });
  careerMod.useCareerStore.setState({
    completed: careerDefs.CAREER_CHAPTERS.map((c) => c.id),
    activeIndex: -1,
    replayId: null,
    replayBaseline: null,
    replayDone: false,
  });
  walletMod.useWallet.getState().resetWallet();
  table();
  if (table().tableId) tableMod.useTableStore.getState().leaveTable();
  liveMod.useLiveTournamentStore.getState().resetForTests();
  holdemMod.useHoldemStore.setState({
    active: false,
    finished: null,
    hand: null,
    handNumber: 0,
    button: 0,
    stacks: Array.from({ length: 6 }, () => holdemDefs.HOLDEM_STACK),
    out: [false, false, false, false, false, false],
    banner: null,
    notice: null,
    potOdds: 0,
    equity: 0,
    cashout: 0,
    exhibition: false,
  });
  mem.clear();
});

describe('Phase 42 — reprise : main de poker (cash) en cours', () => {
  it('refresh en pleine main : la main est restaurée à l’identique, l’argent n’est ni dupliqué ni perdu', () => {
    const start = balance();
    expect(tableMod.useTableStore.getState().enterTable('pk-1')).toBe(true);
    expect(tableMod.useTableStore.getState().startPokerHand()).toBe(true);
    commitPokerChips();
    const before = table();
    const handBefore = before.pokerHand!;
    expect(handBefore.phase).toBe('betting');
    expect(handBefore.players[0]?.totalBet ?? 0).toBeGreaterThan(0);
    const afterBlind = balance();
    expect(afterBlind).toBeLessThan(start);
    const saved = resumeTableMod.loadTableResume();
    expect(saved?.pokerHand?.handNumber).toBe(handBefore.handNumber);

    simulateRefresh();
    // Refus de reprise si aucun snapshot n'existe après un règlement complet.
    expect(table().tableId).toBeNull();
    const offers = actions.collectResumeOffers();
    expect(offers.some((o) => o.kind === 'table')).toBe(true);
    // Reprendre ne touche pas au solde.
    const res = actions.resumeOffer('table');
    expect(res.ok).toBe(true);
    expect(balance()).toBe(afterBlind);
    const restored = table();
    expect(restored.tableId).toBe('pk-1');
    expect(restored.pokerHand?.handNumber).toBe(handBefore.handNumber);
    expect(restored.pokerHand?.toAct).toBe(handBefore.toAct);
    expect(restored.pokerHand?.players[0]?.stack).toBe(handBefore.players[0]?.stack);
    expect(restored.pokerHand?.players[0]?.totalBet).toBe(handBefore.players[0]?.totalBet);

    // Rejouer la main : gain crédité une seule fois, solde final cohérent.
    finishPokerHand();
    const done = table().pokerHand!;
    expect(done.phase).toBe('complete');
    const staked = done.players[0]?.totalBet ?? 0;
    const won = done.outcome?.winnings[0] ?? 0;
    expect(balance()).toBe(start - staked + won);
    // Le snapshot est effacé dès que la main est réglée.
    expect(resumeTableMod.loadTableResume()).toBeNull();
    expect(mem.has(KEY_TABLE)).toBe(false);
    tableMod.useTableStore.getState().leaveTable();
    expect(balance()).toBe(start - staked + won);
    expect(actions.collectResumeOffers().some((o) => o.kind === 'table')).toBe(false);
  });

  it('abandonner la mise en pleine main : la mise engagée reste perdue, aucun crédit en double', () => {
    const start = balance();
    tableMod.useTableStore.getState().enterTable('pk-1');
    tableMod.useTableStore.getState().startPokerHand();
    commitPokerChips();
    const afterBlind = balance();
    expect(afterBlind).toBeLessThan(start);
    simulateRefresh();
    const res = actions.abandonOffer('table');
    expect(res.ok).toBe(true);
    expect(balance()).toBe(afterBlind);
    expect(resumeTableMod.loadTableResume()).toBeNull();
    expect(table().tableId).toBeNull();
    // Un second abandon ne trouve plus rien : aucun crédit supplémentaire.
    expect(actions.abandonOffer('table').ok).toBe(false);
    expect(balance()).toBe(afterBlind);
    expect(start).toBeGreaterThan(afterBlind);
  });
});

describe('Phase 42 — reprise : Sit & Go entre deux mains', () => {
  it('refresh entre deux mains : l’inscription reste engagée et reprisable, abandon = buy-in perdu', () => {
    const start = balance();
    tableMod.useTableStore.getState().enterTable('pk-1');
    tableMod.useTableStore.getState().setPokerMode('sng');
    expect(tableMod.useTableStore.getState().startPokerHand()).toBe(true);
    finishPokerHand();
    const st = table();
    expect(st.pokerBuyInPaid).toBe(true);
    expect(st.pokerSngDone).toBe(false);
    expect(balance()).toBe(start - tableMod.POKER_SNG_BUY_IN);
    const handNumber = st.pokerHand?.handNumber;

    simulateRefresh();
    // Ne pas quitter la table : seul le snapshot permet de retrouver le Sit & Go.
    const offers = actions.collectResumeOffers();
    expect(offers.some((o) => o.kind === 'table')).toBe(true);
    expect(actions.resumeOffer('table').ok).toBe(true);
    expect(table().pokerBuyInPaid).toBe(true);
    expect(table().pokerHand?.handNumber).toBe(handNumber);
    expect(balance()).toBe(start - tableMod.POKER_SNG_BUY_IN);

    // Abandon entre deux mains : buy-in non remboursé, pas de crédit indu.
    expect(actions.abandonOffer('table').ok).toBe(true);
    expect(balance()).toBe(start - tableMod.POKER_SNG_BUY_IN);
    expect(resumeTableMod.loadTableResume()).toBeNull();
    expect(actions.abandonOffer('table').ok).toBe(false);
  });
});

describe('Phase 42 — reprise : Hold’em 6-max', () => {
  it('refresh en pleine main : jetons et main restaurés, sortie encaisse les jetons restants une seule fois', () => {
    const start = balance();
    expect(holdemMod.useHoldemStore.getState().start()).toBe(true);
    const before = holdem();
    expect(before.active).toBe(true);
    expect(balance()).toBe(start - holdemDefs.HOLDEM_BUY_IN);
    const saved = resumeHoldemMod.loadHoldemResume();
    expect(saved).not.toBeNull();
    expect(saved?.handNumber).toBe(before.handNumber);

    simulateRefresh();
    expect(holdem().active).toBe(false);
    expect(actions.collectResumeOffers().some((o) => o.kind === 'holdem')).toBe(true);
    expect(actions.resumeOffer('holdem').ok).toBe(true);
    const restored = holdem();
    expect(restored.active).toBe(true);
    expect(restored.handNumber).toBe(before.handNumber);
    expect(restored.stacks).toEqual(before.stacks);
    expect(restored.hand?.phase).toBe(before.hand?.phase);
    expect(balance()).toBe(start - holdemDefs.HOLDEM_BUY_IN);

    const res = actions.abandonOffer('holdem');
    expect(res.ok).toBe(true);
    const cashout = holdem().cashout;
    expect(cashout).toBeGreaterThan(0);
    expect(balance()).toBe(start - holdemDefs.HOLDEM_BUY_IN + cashout);
    expect(resumeHoldemMod.loadHoldemResume()).toBeNull();
    expect(mem.has(KEY_HOLDEM)).toBe(false);
    // Second abandon sans effet.
    expect(actions.abandonOffer('holdem').ok).toBe(false);
    expect(balance()).toBe(start - holdemDefs.HOLDEM_BUY_IN + cashout);
  });
});

describe('Phase 42 — reprise : tournoi Royal en direct', () => {
  it('refresh pendant un tournoi : siège, jetons et main restaurés ; forfait = buy-in engagé, aucun prix', () => {
    const start = balance();
    const now = Date.now();
    const reg = liveMod.useLiveTournamentStore.getState().register(now);
    expect(reg.ok).toBe(true);
    expect(liveMod.useLiveTournamentStore.getState().startNow(now)).toBe(true);
    const before = live();
    const humanBefore = before.tournament!.entrants.find((p) => p.isHuman)!;
    const chipsBefore = humanBefore.stack;
    const handBefore = before.hand!;
    expect(balance()).toBe(start - tournamentDefs.LIVE_ENTRY_FEE);
    const snap = liveMod.peekLiveTournamentResume();
    expect(snap?.tournament.entrants.find((p) => p.isHuman)?.stack).toBe(chipsBefore);

    simulateRefresh();
    const offers = actions.collectResumeOffers();
    const tOffer = offers.find((o) => o.kind === 'tournament');
    expect(tOffer).toBeDefined();
    expect(tOffer?.detail).toContain('jetons');
    expect(actions.resumeOffer('tournament').ok).toBe(true);
    const restored = live();
    expect(restored.phase).toBe('playing');
    expect(restored.tournament?.entrants.find((p) => p.isHuman)?.stack).toBe(chipsBefore);
    expect(restored.tournament?.tables[0]).toEqual(before.tournament!.tables[0]);
    expect(restored.hand?.handNumber).toBe(handBefore.handNumber);
    expect(restored.hand?.toAct).toBe(handBefore.toAct);
    expect(balance()).toBe(start - tournamentDefs.LIVE_ENTRY_FEE);

    // Abandon = forfait : le buy-in reste engagé, aucun prix versé, snapshot effacé.
    expect(actions.abandonOffer('tournament').ok).toBe(true);
    expect(live().phase).toBe('idle');
    expect(balance()).toBe(start - tournamentDefs.LIVE_ENTRY_FEE);
    expect(liveMod.peekLiveTournamentResume()).toBeNull();
    const raw = mem.get(liveMod.TOURNAMENT41_STORAGE_KEY);
    expect(raw ? (JSON.parse(raw) as { playing?: unknown }).playing ?? null : null).toBeNull();
    expect(actions.abandonOffer('tournament').ok).toBe(false);
    expect(balance()).toBe(start - tournamentDefs.LIVE_ENTRY_FEE);
  });
});

describe('Phase 42 — reprise : roulette et entre deux parties', () => {
  it('refresh pendant un tour de roulette : reprise puis abandon règle le tour une seule fois', () => {
    const start = balance();
    tableMod.useTableStore.getState().enterTable('rl-1');
    tableMod.useTableStore.getState().setChip(10);
    tableMod.useTableStore.getState().placeRouletteBet('red', rouletteMod.rouletteBetNumbers('red'));
    expect(tableMod.useTableStore.getState().spinRoulette(19)).toBe(true);
    const afterStake = balance();
    const snapshot = resumeTableMod.loadTableResume();
    expect(snapshot?.roulettePhase).toBe('spinning');
    expect(snapshot?.rouletteResult?.totalReturned).toBe(20);

    simulateRefresh();
    expect(actions.resumeOffer('table').ok).toBe(true);
    expect(table().roulettePhase).toBe('spinning');
    expect(table().rouletteResult?.result).toBe(19);
    expect(balance()).toBe(afterStake);
    expect(actions.abandonOffer('table').ok).toBe(true);
    expect(table().tableId).toBeNull();
    expect(balance()).toBe(afterStake + 20);
    expect(resumeTableMod.loadTableResume()).toBeNull();
    expect(actions.abandonOffer('table').ok).toBe(false);
    expect(balance()).toBe(afterStake + 20);
    expect(start).toBe(10_000);
  });

  it('refresh entre deux parties : aucune offre, aucun snapshot résiduel', () => {
    tableMod.useTableStore.getState().enterTable('rl-1');
    tableMod.useTableStore.getState().leaveTable();
    expect(actions.collectResumeOffers()).toEqual([]);
    expect(mem.size).toBe(0);
    const fresh = balance();
    expect(fresh).toBe(10_000);
  });

  it('snapshots corrompus ou incohérents : ignorés sans erreur ni crédit', () => {
    mem.set(KEY_TABLE, '{oops');
    mem.set(KEY_HOLDEM, JSON.stringify({ version: 1, handNumber: 1, stacks: 'x' }));
    mem.set(liveMod.TOURNAMENT41_STORAGE_KEY, '{bad');
    mem.set('royale-casino:v2:resume42-cascade', 'null');
    const start = balance();
    expect(resumeTableMod.loadTableResume()).toBeNull();
    expect(resumeHoldemMod.loadHoldemResume()).toBeNull();
    expect(liveMod.peekLiveTournamentResume()).toBeNull();
    expect(actions.collectResumeOffers()).toEqual([]);
    expect(actions.resumeOffer('table').ok).toBe(false);
    expect(actions.resumeOffer('holdem').ok).toBe(false);
    expect(actions.resumeOffer('tournament').ok).toBe(false);
    expect(actions.resumeOffer('cascade').ok).toBe(false);
    expect(balance()).toBe(start);
    // Snapshot de table valide JSON mais table inconnue → rejeté.
    mem.set(KEY_TABLE, JSON.stringify({ version: 1, tableId: 'inconnue', kind: 'poker' }));
    expect(resumeTableMod.loadTableResume()).toBeNull();
  });
});
