import { create } from 'zustand';
import { bankBalance, bankCredit, bankStake } from '../../economy/bank';
import { createRng, randomSeed, type Rng } from '../../slots/rng';
import { evaluateFive, type Card } from '../poker';
import {
  foldCaribbeanStud,
  raiseCaribbeanStud,
  shouldRaiseCaribbeanStud,
  startCaribbeanStudRound,
  type CaribbeanStudOrder,
  type CaribbeanStudSettlement,
  type CaribbeanStudState,
} from '../caribbeanStud';
import {
  goToWarCasinoWar,
  startCasinoWarRound,
  warDebugRig,
  surrenderCasinoWar,
  type CasinoWarOrder,
  type CasinoWarSettlement,
  type CasinoWarState,
} from '../casinoWar';
import { recordCercleHand } from './cercleCareer';
import { hapticFeedback } from '../../haptics';
import { noteSettledRound } from '../mobileTracking';
import { readCercleSession, writeCercleSession, type PersistedCercleSession } from '../sessionPersist';

/**
 * Étape 2 — Le Cercle : état des deux tables jouables en 3D (Caribbean Stud
 * Poker et Casino War). La logique de jeu reste entièrement dans les moteurs
 * purs de l'étape 1 ; ce store ne fait que l'enchaînement des étapes et les
 * mouvements de Royal Chips via la banque existante (bankStake / bankCredit).
 * Aucune règle, aucun montant ni aucun solde des jeux existants n'est modifié.
 */

export type CercleGame = 'caribbeanstud' | 'casinowar';
export type CercleStage = 'betting' | 'decision' | 'tie' | 'result';

/** Jetons proposés au Cercle (mêmes valeurs que les autres tables). */
export const CERCLE_CHIPS: readonly number[] = [5, 10, 25, 50, 100];
/** Limites des deux tables du Cercle (5–500 RC par mise). */
export const CERCLE_LIMITS = {
  caribbeanstud: { min: 5, max: 500 },
  casinowar: { min: 5, max: 500, tieMax: 500 },
} as const;

let rng: Rng = createRng(randomSeed());

/** Remplace le générateur aléatoire (tests déterministes). */
export function setCercleRng(next: Rng): void {
  rng = next;
}

function roundLimit(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function applyCaribbeanOrders(orders: readonly CaribbeanStudOrder[]): boolean {
  for (const order of orders) {
    if (order.kind === 'debit' && !bankStake(order.amount)) return false;
  }
  for (const order of orders) {
    if (order.kind === 'credit') bankCredit(order.amount, order.label, 'bonus');
  }
  return true;
}

function applyWarOrders(orders: readonly CasinoWarOrder[]): boolean {
  for (const order of orders) {
    if (order.kind === 'debit' && !bankStake(order.amount)) return false;
  }
  for (const order of orders) {
    if (order.kind === 'credit') bankCredit(order.amount, order.label, 'bonus');
  }
  return true;
}

function cardLabel(card: Card): string {
  return `${card.rank}${card.suit}`;
}

export interface CercleState {
  game: CercleGame | null;
  tableId: string | null;
  chip: number;
  /** Caribbean Stud : Ante. Casino War : mise principale. */
  ante: number;
  /** Casino War : pari d'égalité optionnel 10:1. */
  tieBet: number;
  stage: CercleStage;
  playerCards: Card[];
  dealerCards: Card[];
  /** Nombre de cartes du croupier retournées. */
  dealerRevealed: number;
  csState: CaribbeanStudState | null;
  cwState: CasinoWarState | null;
  settled: CaribbeanStudSettlement | CasinoWarSettlement | null;
  /** Incrémenté à chaque nouvelle distribution (déclenche ramassage et mélange). */
  roundKey: number;
  notice: string;
  /** Lot 36 : dernières mises de la manche précédente (pour « Répéter »). */
  lastAnte: number;
  lastTieBet: number;

  enter: (game: CercleGame, tableId: string) => void;
  leave: () => void;
  setChip: (value: number) => void;
  addBet: (spot: 'ante' | 'tieBet') => void;
  clearBets: () => void;
  repeatLastBets: () => void;
  deal: () => void;
  raise: () => void;
  fold: () => void;
  surrender: () => void;
  goToWar: () => void;
  nextHand: () => void;
}

function freshRound() {
  return {
    playerCards: [] as Card[],
    dealerCards: [] as Card[],
    dealerRevealed: 0,
    csState: null as CaribbeanStudState | null,
    cwState: null as CasinoWarState | null,
    settled: null as CercleState['settled'],
    notice: '',
  };
}

function csNotice(s: CaribbeanStudSettlement, playerCards: readonly Card[], dealerCards: readonly Card[]): string {
  const pv = evaluateFive(playerCards);
  const dv = evaluateFive(dealerCards);
  if (s.action === 'fold') {
    return `Abandon : Ante perdu (-${s.ante} RC). Croupier ${s.qualified ? 'qualifié' : 'non qualifié'} avec ${dv.name}.`;
  }
  if (!s.qualified) {
    return `Croupier non qualifié (${dv.name}) : Ante payé 1:1 et relance rendue. +${s.net} RC nets.`;
  }
  if (s.result === 'win') {
    return `Croupier qualifié (${dv.name}) — vous gagnez avec ${pv.name} : +${s.net} RC nets (relance ×${s.raiseMultiplier}).`;
  }
  if (s.result === 'push') {
    return `Égalité (${pv.name}) : Ante et relance rendus.`;
  }
  return `Croupier qualifié (${dv.name}) — ${pv.name} perd : ${s.net} RC nets.`;
}

function warNotice(s: CasinoWarSettlement, playerCards: readonly Card[], dealerCards: readonly Card[]): string {
  const p0 = playerCards[0];
  const d0 = dealerCards[0];
  const tie = s.tieBetReturned > 0 ? ` Pari d’égalité gagnant : +${s.tieBetNet} RC.` : s.tieBet > 0 ? ` Pari d’égalité perdu (-${s.tieBet} RC).` : '';
  if (s.path === 'surrender') {
    return `Égalité ${p0 ? cardLabel(p0) : ''} : abandon, ${s.mainReturned} RC rendus sur ${s.ante} RC misés.${tie}`;
  }
  if (s.path === 'war') {
    const p1 = playerCards[1];
    const d1 = dealerCards[1];
    const detail = `${p1 ? cardLabel(p1) : ''} contre ${d1 ? cardLabel(d1) : ''}`;
    return s.warResult === 'win'
      ? `Bataille gagnée (${detail}) : +${s.mainNet} RC nets sur la mise principale.${tie}`
      : `Bataille perdue (${detail}) : ${s.mainNet} RC nets sur la mise principale.${tie}`;
  }
  if (s.result === 'win') {
    return `${p0 ? cardLabel(p0) : ''} bat ${d0 ? cardLabel(d0) : ''} : +${s.mainNet} RC nets.${tie}`;
  }
  return `${p0 ? cardLabel(p0) : ''} perd contre ${d0 ? cardLabel(d0) : ''} : ${s.mainNet} RC nets.${tie}`;
}

export const useCercleTableStore = create<CercleState>((set, get) => ({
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

  enter: (game, tableId) =>
    set((s) => {
      // Lot 39 — reprise locale de la table du Cercle (mise et main en cours),
      // sans aucun débit ni crédit : on restaure l'instantané tel quel.
      const saved = readCercleSession();
      const hydrate = saved && saved.game === game && saved.tableId === tableId ? saved : null;
      if (hydrate) {
        return {
          game,
          tableId,
          chip: hydrate.chip > 0 ? hydrate.chip : s.chip,
          ante: hydrate.ante,
          tieBet: hydrate.tieBet,
          stage: hydrate.stage,
          playerCards: hydrate.playerCards,
          dealerCards: hydrate.dealerCards,
          dealerRevealed: hydrate.dealerRevealed,
          csState: hydrate.csState,
          cwState: hydrate.cwState,
          settled: hydrate.settled,
          roundKey: hydrate.roundKey,
          notice: hydrate.notice,
          lastAnte: hydrate.lastAnte,
          lastTieBet: hydrate.lastTieBet,
        };
      }
      const same = s.game === game && s.tableId === tableId;
      return {
        game,
        tableId,
        stage: 'betting',
        // Mise de départ proposée : un jeton de 25 RC.
        ante: s.game === game && s.ante > 0 ? s.ante : CERCLE_LIMITS[game].min * 5,
        tieBet: 0,
        lastAnte: same ? s.lastAnte : 0,
        lastTieBet: same ? s.lastTieBet : 0,
        ...freshRound(),
      };
    }),

  leave: () =>
    set({
      game: null,
      tableId: null,
      stage: 'betting',
      ante: 0,
      tieBet: 0,
      lastAnte: 0,
      lastTieBet: 0,
      ...freshRound(),
    }),

  setChip: (value) => set({ chip: value }),

  addBet: (spot) => {
    const s = get();
    if (!s.game || s.stage !== 'betting') return;
    if (spot === 'tieBet') {
      if (s.game !== 'casinowar') return;
      set({ tieBet: roundLimit(s.tieBet + s.chip, 0, CERCLE_LIMITS.casinowar.tieMax), notice: '' });
      hapticFeedback('bet');
      return;
    }
    set({ ante: roundLimit(s.ante + s.chip, 0, CERCLE_LIMITS[s.game].max), notice: '' });
    hapticFeedback('bet');
  },

  clearBets: () => {
    const s = get();
    if (!s.game || s.stage !== 'betting') return;
    set({ ante: 0, tieBet: 0, notice: '' });
  },

  // Lot 36 : replique la mise totale de la manche précédente sans aucun débit.
  repeatLastBets: () => {
    const s = get();
    if (!s.game || s.stage !== 'betting') return;
    const lastAnte = Math.max(0, Math.round(s.lastAnte));
    const lastTieBet = s.game === 'casinowar' ? Math.max(0, Math.round(s.lastTieBet)) : 0;
    if (lastAnte <= 0 && lastTieBet <= 0) {
      set({ notice: 'Aucune mise précédente à répéter.' });
      return;
    }
    if (lastAnte + lastTieBet > bankBalance()) {
      set({ notice: 'Solde insuffisant pour répéter la mise précédente.' });
      return;
    }
    set({ ante: lastAnte, tieBet: lastTieBet, notice: '' });
    hapticFeedback('bet');
  },

  deal: () => {
    const s = get();
    if (!s.game || s.stage !== 'betting') return;
    const min = CERCLE_LIMITS[s.game].min;
    if (s.ante < min) {
      set({ notice: `Placez au moins ${min} RC pour distribuer.` });
      return;
    }
    const balance = bankBalance();
    if (s.game === 'caribbeanstud') {
      const started = startCaribbeanStudRound(rng, { ante: s.ante, balance });
      if (!started.ok) {
        set({ notice: started.error === 'solde-insuffisant' ? 'Solde insuffisant pour cette mise.' : 'Mise invalide.' });
        return;
      }
      if (!applyCaribbeanOrders(started.orders)) {
        set({ notice: 'Solde insuffisant pour cette mise.' });
        return;
      }
      const st = started.state;
      set((cur) => ({
        playerCards: st.playerCards,
        dealerCards: st.dealerCards,
        dealerRevealed: 1,
        csState: st,
        cwState: null,
        settled: null,
        stage: 'decision',
        roundKey: cur.roundKey + 1,
        lastAnte: s.ante,
        lastTieBet: 0,
        notice: '',
      }));
      hapticFeedback('deal');
      return;
    }
    const rig = warDebugRig(typeof window === 'undefined' ? '' : window.location.search);
    const started = startCasinoWarRound(rng, {
      ante: s.ante,
      tieBet: s.tieBet,
      balance,
      ...(rig ? { rig } : {}),
    });
    if (!started.ok) {
      set({ notice: started.error === 'solde-insuffisant' ? 'Solde insuffisant pour ces mises.' : 'Mise invalide.' });
      return;
    }
    if (!applyWarOrders(started.orders)) {
      set({ notice: 'Solde insuffisant pour ces mises.' });
      return;
    }
    const st = started.state;
    const settlement = st.settlement;
    set((cur) => ({
      playerCards: st.playerCards,
      dealerCards: st.dealerCards,
      dealerRevealed: st.dealerCards.length,
      cwState: st,
      csState: null,
      settled: settlement,
      stage: st.stage === 'tie' ? 'tie' : 'result',
      roundKey: cur.roundKey + 1,
      lastAnte: s.ante,
      lastTieBet: s.tieBet,
      notice:
        st.stage === 'tie'
          ? `Égalité (${st.playerCards[0] ? cardLabel(st.playerCards[0]) : ''}) : choisissez Abandon (moitié rendue) ou Bataille.${
              settlement && settlement.tieBetReturned > 0 ? ` Pari d’égalité gagnant : +${settlement.tieBetNet} RC.` : ''
            }`
          : settlement
            ? warNotice(settlement, st.playerCards, st.dealerCards)
            : '',
    }));
    if (st.stage !== 'tie' && settlement) {
      hapticFeedback('deal');
      noteSettledRound(settlement.result === 'win');
      recordCercleHand({ game: 'casinowar', warWin: settlement.result === 'win' });
    } else {
      hapticFeedback('deal');
    }
  },

  raise: () => {
    const s = get();
    if (s.game !== 'caribbeanstud' || s.stage !== 'decision' || !s.csState) return;
    const res = raiseCaribbeanStud(s.csState);
    if (!res.ok) {
      set({ notice: res.error === 'solde-insuffisant' ? 'Solde insuffisant pour la relance 2×.' : 'Action impossible.' });
      return;
    }
    // Débit de la relance d'abord, puis crédit du règlement (moteur de l'étape 1).
    const debit = res.orders.find((o) => o.kind === 'debit');
    if (debit && !bankStake(debit.amount)) {
      set({ notice: 'Solde insuffisant pour la relance 2×.' });
      return;
    }
    for (const order of res.orders) {
      if (order.kind === 'credit') bankCredit(order.amount, order.label, 'bonus');
    }
    const st = res.state;
    const settled = st.settlement as CaribbeanStudSettlement;
    set({
      csState: st,
      settled,
      dealerRevealed: 5,
      stage: 'result',
      notice: csNotice(settled, st.playerCards, st.dealerCards),
    });
    noteSettledRound(settled.result === 'win');
    recordCercleHand({
      game: 'caribbeanstud',
      royalFlush: evaluateFive(st.playerCards).category === 9,
      qualifiedWin: settled.action === 'raise' && settled.qualified && settled.result === 'win',
    });
  },

  fold: () => {
    const s = get();
    if (s.game !== 'caribbeanstud' || s.stage !== 'decision' || !s.csState) return;
    const res = foldCaribbeanStud(s.csState);
    if (!res.ok) return;
    const st = res.state;
    const settled = st.settlement as CaribbeanStudSettlement;
    set({
      csState: st,
      settled,
      dealerRevealed: 5,
      stage: 'result',
      notice: csNotice(settled, st.playerCards, st.dealerCards),
    });
    noteSettledRound(false);
    recordCercleHand({ game: 'caribbeanstud', royalFlush: evaluateFive(st.playerCards).category === 9 });
  },

  surrender: () => {
    const s = get();
    if (s.game !== 'casinowar' || s.stage !== 'tie' || !s.cwState) return;
    const res = surrenderCasinoWar(s.cwState);
    if (!res.ok) return;
    applyWarOrders(res.orders);
    const st = res.state;
    const settled = st.settlement as CasinoWarSettlement;
    set({
      cwState: st,
      settled,
      dealerRevealed: st.dealerCards.length,
      stage: 'result',
      notice: warNotice(settled, st.playerCards, st.dealerCards),
    });
    noteSettledRound(false);
    recordCercleHand({ game: 'casinowar', warWin: false });
  },

  goToWar: () => {
    const s = get();
    if (s.game !== 'casinowar' || s.stage !== 'tie' || !s.cwState) return;
    const res = goToWarCasinoWar(s.cwState);
    if (!res.ok) {
      set({ notice: res.error === 'solde-insuffisant' ? 'Solde insuffisant pour la bataille (mise égale à l’Ante).' : 'Action impossible.' });
      return;
    }
    const debit = res.orders.find((o) => o.kind === 'debit');
    if (debit && !bankStake(debit.amount)) {
      set({ notice: 'Solde insuffisant pour la bataille (mise égale à l’Ante).' });
      return;
    }
    for (const order of res.orders) {
      if (order.kind === 'credit') bankCredit(order.amount, order.label, 'bonus');
    }
    const st = res.state;
    const settled = st.settlement as CasinoWarSettlement;
    set({
      cwState: st,
      settled,
      playerCards: st.playerCards,
      dealerCards: st.dealerCards,
      dealerRevealed: st.dealerCards.length,
      stage: 'result',
      notice: warNotice(settled, st.playerCards, st.dealerCards),
    });
    noteSettledRound(settled.result === 'win');
    recordCercleHand({ game: 'casinowar', warWin: settled.result === 'win' });
  },

  nextHand: () => {
    const s = get();
    if (!s.game || s.stage !== 'result') return;
    set({ stage: 'betting', ...freshRound() });
  },
}));

// Lot 39 — sauvegarde locale automatique du Cercle (Caribbean Stud et Casino War).
function currentCercleSnapshot(state: CercleState): PersistedCercleSession | null {
  if (!state.game || !state.tableId) return null;
  return {
    v: 1,
    kind: 'cercle',
    game: state.game,
    tableId: state.tableId,
    chip: state.chip,
    ante: state.ante,
    tieBet: state.tieBet,
    stage: state.stage,
    playerCards: state.playerCards,
    dealerCards: state.dealerCards,
    dealerRevealed: state.dealerRevealed,
    csState: state.csState,
    cwState: state.cwState,
    settled: state.settled,
    roundKey: state.roundKey,
    notice: state.notice,
    lastAnte: state.lastAnte,
    lastTieBet: state.lastTieBet,
  };
}
useCercleTableStore.subscribe((state, prev) => {
  // Quitter en cours de main garde la sauvegarde ; aucun règlement n'est déclenché ici.
  if (state.game === null && prev.game !== null) return;
  const snap = currentCercleSnapshot(state);
  if (snap === null && state.game === prev.game) return;
  writeCercleSession(snap);
});

/** Conseil de stratégie simple (moteurs de l'étape 1), sans jamais forcer le joueur. */
export function cercleAdvice(s: Pick<CercleState, 'game' | 'stage' | 'playerCards' | 'dealerCards'>): string {
  if (s.game === 'caribbeanstud' && s.stage === 'decision' && s.playerCards.length === 5 && s.dealerCards.length === 5) {
    return shouldRaiseCaribbeanStud(evaluateFive(s.playerCards), s.dealerCards[0] as Card) ? 'raise' : 'fold';
  }
  if (s.game === 'casinowar' && s.stage === 'tie') return 'war';
  return '';
}

/** Instantané envoyé au rendu 3D (cartes, jetons, croupier) pour la table active. */
export interface CercleRenderState {
  game: CercleGame;
  roundKey: number;
  stage: CercleStage;
  playerCards: Card[];
  dealerCards: Card[];
  dealerRevealed: number;
  ante: number;
  tieBet: number;
  warBet: number;
  won: boolean;
  net: number;
}

export function cercleRenderState(s: CercleState): CercleRenderState | null {
  if (!s.game) return null;
  const settled = s.stage === 'result' ? s.settled : null;
  const ended = s.stage === 'result';
  return {
    game: s.game,
    roundKey: s.roundKey,
    stage: s.stage,
    playerCards: s.playerCards,
    dealerCards: s.dealerCards,
    dealerRevealed: s.dealerRevealed,
    ante: ended ? 0 : s.ante,
    tieBet: ended ? 0 : s.tieBet,
    warBet: s.cwState?.warBet ?? 0,
    won: !!settled && settled.net > 0,
    net: settled ? settled.net : 0,
  };
}
