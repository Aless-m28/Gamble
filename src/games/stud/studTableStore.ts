import { create } from 'zustand';
import { bankBalance, bankCredit, bankRefund, bankStake } from '../../economy/bank';
import { createRng, randomSeed, type Rng } from '../../slots/rng';
import { evaluateFive, type Card } from '../poker';
import { recordStudHand } from './studCareer';
import { hapticFeedback } from '../../haptics';
import { noteSettledRound } from '../mobileTracking';
import { readStudSession, writeStudSession, type PersistedStudSession } from '../sessionPersist';
import {
  dealThreeCard,
  evaluateThreeCards,
  settleThreeCard,
  shouldPlayThreeCard,
  type ThreeCardSettlement,
} from '../threeCardPoker';
import {
  dealLetItRide,
  settleLetItRide,
  shouldKeepSecondBet,
  shouldKeepThirdBet,
  type LetItRideSettlement,
} from '../letItRide';

/**
 * Phase 48 — Le Stud : état des deux tables jouables en 3D.
 * La logique de jeu reste dans les moteurs purs de l'étape 1 (threeCardPoker.ts,
 * letItRide.ts) ; ce store ne fait que l'enchaînement des étapes et les
 * mouvements de Royal Chips via la banque existante (bankStake / bankRefund / bankCredit).
 * Aucune règle, aucun montant ni aucun solde des jeux existants n'est modifié.
 */

export type StudGame = 'threecard' | 'letitride';
export type StudStage = 'betting' | 'decision' | 'decision2' | 'result';

/** Jetons proposés au Stud (mêmes valeurs que les autres tables). */
export const STUD_CHIPS: readonly number[] = [5, 10, 25, 50, 100];
/** Limites des deux tables du Stud : Three Card Poker 5–500 RC, Let It Ride 5–500 RC par mise. */
export const STUD_LIMITS = {
  threecard: { min: 5, max: 500, pairPlusMax: 500 },
  letitride: { min: 5, max: 500 },
} as const;

let rng: Rng = createRng(randomSeed());

/** Remplace le générateur aléatoire (tests déterministes). */
export function setStudRng(next: Rng): void {
  rng = next;
}

function roundLimit(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export interface StudState {
  game: StudGame | null;
  tableId: string | null;
  chip: number;
  /** Three Card Poker : mise Ante. Let It Ride : mise de base (les trois mises sont égales). */
  ante: number;
  /** Three Card Poker : mise Pair Plus optionnelle. */
  pairPlus: number;
  stage: StudStage;
  playerCards: Card[];
  dealerCards: Card[];
  /** Nombre de cartes du croupier retournées (0 à 3). */
  dealerRevealed: number;
  settled: ThreeCardSettlement | LetItRideSettlement | null;
  keepSecond: boolean | null;
  keepThird: boolean | null;
  /** Incrémenté à chaque nouvelle distribution (déclenche le ramassage et le mélange). */
  roundKey: number;
  notice: string;
  /** Lot 36 : dernières mises de la manche précédente (pour « Répéter »). */
  lastAnte: number;
  lastPairPlus: number;

  enter: (game: StudGame, tableId: string) => void;
  leave: () => void;
  setChip: (value: number) => void;
  addBet: (spot: 'ante' | 'pairPlus') => void;
  clearBets: () => void;
  repeatLastBets: () => void;
  deal: () => void;
  playThreeCard: () => void;
  foldThreeCard: () => void;
  keepSecondBet: (keep: boolean) => void;
  keepThirdBet: (keep: boolean) => void;
  nextHand: () => void;
}

function freshRound() {
  return {
    playerCards: [] as Card[],
    dealerCards: [] as Card[],
    dealerRevealed: 0,
    settled: null as StudState['settled'],
    keepSecond: null as boolean | null,
    keepThird: null as boolean | null,
    notice: '',
  };
}

function resultNotice(game: StudGame, settled: StudState['settled'], ante: number): string {
  if (!settled) return '';
  if (game === 'threecard') {
    const s = settled as ThreeCardSettlement;
    if (s.result === 'fold') {
      return `Vous vous couchez : -${Math.max(0, -s.net)} RC (Pair Plus réglé sur vos cartes).`;
    }
    if (s.net > 0) return `Gagné : +${s.net} RC nets (retour ${s.returned} RC).`;
    if (s.net === 0) return `Égalité : ${s.returned} RC rendus.`;
    return `Perdu : -${Math.max(0, -s.net)} RC.`;
  }
  const s = settled as LetItRideSettlement;
  if (s.multiplier > 0) return `Main payée ×${s.multiplier} : +${s.net} RC nets (retour ${s.returned} RC).`;
  return `Main perdante : -${Math.max(0, -s.net)} RC (mise 1 ${ante} RC).`;
}

export const useStudTableStore = create<StudState>((set, get) => ({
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

  enter: (game, tableId) =>
    set((s) => {
      // Lot 39 — reprise locale du Stud (Three Card Poker, Let It Ride) : mise,
      // cartes et étape en cours restaurées sans aucun débit ni crédit.
      const saved = readStudSession();
      const hydrate = saved && saved.game === game && saved.tableId === tableId ? saved : null;
      if (hydrate) {
        return {
          game,
          tableId,
          chip: hydrate.chip > 0 ? hydrate.chip : s.chip,
          ante: hydrate.ante,
          pairPlus: hydrate.pairPlus,
          stage: hydrate.stage,
          playerCards: hydrate.playerCards,
          dealerCards: hydrate.dealerCards,
          dealerRevealed: hydrate.dealerRevealed,
          settled: hydrate.settled,
          keepSecond: hydrate.keepSecond,
          keepThird: hydrate.keepThird,
          roundKey: hydrate.roundKey,
          notice: hydrate.notice,
          lastAnte: hydrate.lastAnte,
          lastPairPlus: hydrate.lastPairPlus,
        };
      }
      const same = s.game === game && s.tableId === tableId;
      return {
        game,
        tableId,
        stage: 'betting',
        // Mise de départ proposée : un jeton de 25 RC sur l'Ante / la mise de base.
        ante: s.game === game && s.ante > 0 ? s.ante : STUD_LIMITS[game].min * 5,
        pairPlus: 0,
        lastAnte: same ? s.lastAnte : 0,
        lastPairPlus: same ? s.lastPairPlus : 0,
        ...freshRound(),
        notice: '',
      };
    }),

  leave: () =>
    set({
      game: null,
      tableId: null,
      stage: 'betting',
      ante: 0,
      pairPlus: 0,
      lastAnte: 0,
      lastPairPlus: 0,
      ...freshRound(),
    }),

  setChip: (value) => set({ chip: value }),

  addBet: (spot) => {
    const s = get();
    if (!s.game || s.stage !== 'betting') return;
    if (s.game === 'threecard') {
      if (spot === 'pairPlus') {
        set({ pairPlus: roundLimit(s.pairPlus + s.chip, 0, STUD_LIMITS.threecard.pairPlusMax), notice: '' });
      } else {
        set({ ante: roundLimit(s.ante + s.chip, 0, STUD_LIMITS.threecard.max), notice: '' });
      }
      hapticFeedback('bet');
      return;
    }
    // Let It Ride : les trois mises sont égales, un clic ajoute le jeton à la mise de base.
    set({ ante: roundLimit(s.ante + s.chip, 0, STUD_LIMITS.letitride.max), notice: '' });
    hapticFeedback('bet');
  },

  clearBets: () => {
    const s = get();
    if (!s.game || s.stage !== 'betting') return;
    set({ ante: 0, pairPlus: 0, notice: '' });
  },

  // Lot 36 : replique la mise totale de la manche précédente sans aucun débit.
  repeatLastBets: () => {
    const s = get();
    if (!s.game || s.stage !== 'betting') return;
    const lastAnte = Math.max(0, Math.round(s.lastAnte));
    const lastPairPlus = s.game === 'threecard' ? Math.max(0, Math.round(s.lastPairPlus)) : 0;
    const total = s.game === 'threecard' ? lastAnte + lastPairPlus : lastAnte * 3;
    if (total <= 0) {
      set({ notice: 'Aucune mise précédente à répéter.' });
      return;
    }
    if (total > bankBalance()) {
      set({ notice: 'Solde insuffisant pour répéter la mise précédente.' });
      return;
    }
    set({ ante: lastAnte, pairPlus: lastPairPlus, notice: '' });
    hapticFeedback('bet');
  },

  deal: () => {
    const s = get();
    if (!s.game || s.stage !== 'betting') return;
    const min = STUD_LIMITS[s.game].min;
    if (s.ante < min) {
      set({ notice: `Placez au moins ${min} RC pour distribuer.` });
      return;
    }
    const total = s.game === 'threecard' ? s.ante + s.pairPlus : s.ante * 3;
    if (!bankStake(total)) {
      set({ notice: 'Solde insuffisant pour ces mises.' });
      return;
    }
    if (s.game === 'threecard') {
      const { playerCards, dealerCards } = dealThreeCard(rng);
      set((st) => ({
        playerCards,
        dealerCards,
        dealerRevealed: 0,
        stage: 'decision',
        settled: null,
        keepSecond: null,
        keepThird: null,
        roundKey: st.roundKey + 1,
        lastAnte: s.ante,
        lastPairPlus: s.pairPlus,
        notice: '',
      }));
      hapticFeedback('deal');
      return;
    }
    const { playerCards, dealerCards } = dealLetItRide(rng);
    set((st) => ({
      playerCards,
      dealerCards,
      dealerRevealed: 0,
      stage: 'decision',
      settled: null,
      keepSecond: null,
      keepThird: null,
      roundKey: st.roundKey + 1,
      lastAnte: s.ante,
      lastPairPlus: 0,
      notice: '',
    }));
    hapticFeedback('deal');
  },

  playThreeCard: () => {
    const s = get();
    if (s.game !== 'threecard' || s.stage !== 'decision') return;
    if (!bankStake(s.ante)) {
      set({ notice: 'Solde insuffisant pour la mise Play.' });
      return;
    }
    const settled = settleThreeCard('play', s.playerCards, s.dealerCards, { ante: s.ante, pairPlus: s.pairPlus });
    bankCredit(settled.returned, 'Three Card Poker · règlement', 'bonus');
    set({
      settled,
      stage: 'result',
      dealerRevealed: 3,
      notice: resultNotice('threecard', settled, s.ante),
    });
    // Phase 48 — succès « paire de 10 ou moins gagnante » : main gagnée avec une paire de 2 à 10.
    const playerValue = evaluateThreeCards(s.playerCards);
    const lowPairWin = settled.result === 'win' && playerValue.category === 1 && (playerValue.tiebreak[0] ?? 99) <= 10;
    noteSettledRound(settled.net > 0);
    recordStudHand({ game: 'threecard', won: settled.result === 'win', staked: settled.wagered, net: settled.net, lowPairWin });
  },

  foldThreeCard: () => {
    const s = get();
    if (s.game !== 'threecard' || s.stage !== 'decision') return;
    const settled = settleThreeCard('fold', s.playerCards, s.dealerCards, { ante: s.ante, pairPlus: s.pairPlus });
    bankCredit(settled.returned, 'Three Card Poker · règlement', 'bonus');
    set({
      settled,
      stage: 'result',
      dealerRevealed: 3,
      notice: resultNotice('threecard', settled, s.ante),
    });
    noteSettledRound(settled.net > 0);
    recordStudHand({ game: 'threecard', won: false, staked: settled.wagered, net: settled.net });
  },

  keepSecondBet: (keep) => {
    const s = get();
    if (s.game !== 'letitride' || s.stage !== 'decision') return;
    if (!keep) bankRefund(s.ante);
    set({
      keepSecond: keep,
      dealerRevealed: 1,
      stage: 'decision2',
      notice: keep
        ? `Mise 2 conservée (${s.ante} RC) — première carte du croupier retournée.`
        : `Mise 2 retirée (${s.ante} RC rendus) — première carte du croupier retournée.`,
    });
  },

  keepThirdBet: (keep) => {
    const s = get();
    if (s.game !== 'letitride' || s.stage !== 'decision2') return;
    if (!keep) bankRefund(s.ante);
    const settled = settleLetItRide(s.playerCards, s.dealerCards, [s.ante, s.ante, s.ante], {
      second: s.keepSecond ?? false,
      third: keep,
    });
    bankCredit(settled.returned, 'Let It Ride · règlement', 'bonus');
    set({
      keepThird: keep,
      dealerRevealed: 2,
      settled,
      stage: 'result',
      notice: resultNotice('letitride', settled, s.ante),
    });
    // Phase 48 — succès « quinte flush royale » au Let It Ride (catégorie 9 de l'évaluateur 5 cartes).
    const royalFlush = settled.multiplier > 0 && evaluateFive([...s.playerCards, ...s.dealerCards]).category === 9;
    noteSettledRound(settled.net > 0);
    recordStudHand({ game: 'letitride', won: settled.net > 0, staked: settled.wagered, net: settled.net, royalFlush });
  },

  nextHand: () => {
    const s = get();
    if (!s.game || s.stage !== 'result') return;
    set({ stage: 'betting', ...freshRound() });
  },
}));

// Lot 39 — sauvegarde locale automatique du Stud (Three Card Poker et Let It Ride).
function currentStudSnapshot(state: StudState): PersistedStudSession | null {
  if (!state.game || !state.tableId) return null;
  return {
    v: 1,
    kind: 'stud',
    game: state.game,
    tableId: state.tableId,
    chip: state.chip,
    ante: state.ante,
    pairPlus: state.pairPlus,
    stage: state.stage,
    playerCards: state.playerCards,
    dealerCards: state.dealerCards,
    dealerRevealed: state.dealerRevealed,
    settled: state.settled,
    keepSecond: state.keepSecond,
    keepThird: state.keepThird,
    roundKey: state.roundKey,
    notice: state.notice,
    lastAnte: state.lastAnte,
    lastPairPlus: state.lastPairPlus,
  };
}
useStudTableStore.subscribe((state, prev) => {
  // Quitter en cours de main garde la sauvegarde ; aucun règlement n'est déclenché ici.
  if (state.game === null && prev.game !== null) return;
  const snap = currentStudSnapshot(state);
  if (snap === null && state.game === prev.game) return;
  writeStudSession(snap);
});

/** Conseil de stratégie optime (moteurs de l'étape 1) pour guider le dock, sans jamais forcer le joueur. */
export function studAdvice(s: Pick<StudState, 'game' | 'stage' | 'playerCards' | 'dealerCards'>): string {
  if (s.game === 'threecard' && s.stage === 'decision' && s.playerCards.length === 3) {
    return shouldPlayThreeCard(evaluateThreeCards(s.playerCards)) ? 'play' : 'fold';
  }
  if (s.game === 'letitride' && s.stage === 'decision' && s.playerCards.length === 3) {
    return shouldKeepSecondBet(s.playerCards) ? 'keep2' : 'withdraw2';
  }
  if (s.game === 'letitride' && s.stage === 'decision2' && s.playerCards.length === 3 && s.dealerCards.length >= 1) {
    return shouldKeepThirdBet([...s.playerCards, s.dealerCards[0]!]) ? 'keep3' : 'withdraw3';
  }
  return '';
}

/** Instantané envoyé au rendu 3D (cartes, jetons, croupier) pour la table active. */
export interface StudRenderState {
  game: StudGame;
  roundKey: number;
  stage: StudStage;
  playerCards: Card[];
  dealerCards: Card[];
  dealerRevealed: number;
  ante: number;
  pairPlus: number;
  keepSecond: boolean | null;
  keepThird: boolean | null;
  won: boolean;
  net: number;
}

export function studRenderState(s: StudState): StudRenderState | null {
  if (!s.game) return null;
  const settled = s.stage === 'result' ? s.settled : null;
  return {
    game: s.game,
    roundKey: s.roundKey,
    stage: s.stage,
    playerCards: s.playerCards,
    dealerCards: s.dealerCards,
    dealerRevealed: s.dealerRevealed,
    ante: s.stage === 'result' ? 0 : s.ante,
    pairPlus: s.stage === 'result' ? 0 : s.pairPlus,
    keepSecond: s.keepSecond,
    keepThird: s.keepThird,
    won: !!settled && settled.net > 0,
    net: settled ? settled.net : 0,
  };
}
