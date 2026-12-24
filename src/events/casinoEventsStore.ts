import { create } from 'zustand';
import { bank } from '../economy/bank';
import { useWallet } from '../economy/walletStore';
import {
  browserStorage,
  type SpinHistoryEntry,
  type StorageLike,
  type TableHistoryEntry,
} from '../economy/walletPersistence';
import { useProfile } from '../progression/profileStore';
import { L } from '../polish/polish';
import { usePolish } from '../polish/polishStore';
import { isNightOwlTime, recordSoireesEvent } from './soireesCareer';
import {
  activeFlashOccurrence,
  claimFlashReward,
  loadFlashState,
  recordFlashOutcome,
  saveFlashState,
  startFlashChallenge,
  type FlashChallengeState,
} from './casinoEvents';

/**
 * Exécution des Soirées du Cercle (étape 2) : branche le moteur pur
 * `casinoEvents.ts` sur les vraies actions du joueur (tours de machine, mains
 * du Cercle, mains de blackjack) et crédite la récompense du Défi éclair une
 * seule fois. L'état est sauvegardé sous la clé `royale-casino:v2:casino-events`.
 *
 * Règle d'argent : seule la récompense du Défi éclair est créditée ici (RC + XP
 * de carrière), et une seule fois par occurrence. Aucune règle de jeu n'est touchée.
 */

export type CasinoEventAction =
  | { metric: 'slotSpins'; sourceId?: string }
  | { metric: 'tableHands'; tableId: string; sourceId?: string }
  | { metric: 'tableWinStreak'; tableId: string; won: boolean; sourceId?: string };

export interface FlashClaimNotice {
  key: string;
  title: string;
  rc: number;
  xp: number;
  at: number;
}

interface CasinoEventsRuntimeState {
  /** État sauvegardé du Défi éclair (début, progression, terminé, récompense reçue). */
  flash: FlashChallengeState;
  /** Dernière récompense reçue (marqueur et message). */
  lastClaim: FlashClaimNotice | null;
  /** Reprend le défi en cours et crédite une récompense en attente (appelé chaque seconde). */
  sync: (now?: number) => void;
  /** Compte une action réelle du joueur pour le défi éclair en cours. */
  recordAction: (action: CasinoEventAction, now?: number) => void;
  /** Remise à zéro pour les tests, avec un stockage mémoire facultatif. */
  resetForTests: (storage?: StorageLike | null) => void;
}

let storage: StorageLike | null = browserStorage();

function persist(state: FlashChallengeState): void {
  saveFlashState(state, storage);
}

export const useCasinoEventsStore = create<CasinoEventsRuntimeState>((set, get) => {
  /** Attribue la récompense si le défi suivi est terminé et pas encore payé. */
  const settleReward = (state: FlashChallengeState, now: number): FlashChallengeState => {
    const occ = activeFlashOccurrence(now);
    if (!occ || !occ.challenge || state.key !== occ.key) return state;
    if (!state.completed || state.rewarded) return state;
    const claim = claimFlashReward(state, occ, now);
    if (!claim.ok) return state;
    const title = occ.challenge.title;
    // Lot 25 — libellés (journal, toast) dans la langue choisie sur l'appareil.
    const lang = usePolish.getState().lang;
    const labelFr = `Défi éclair — ${title}`;
    const labelEn = `Flash Challenge — ${occ.challenge.titleEn}`;
    bank().creditChips(claim.rc, L(lang, labelFr, labelEn), 'bonus');
    useProfile.getState().grantCareerXp(claim.xp);
    useProfile.getState().pushToast({
      kind: 'reward',
      icon: '⚡',
      text: L(
        lang,
        `Défi éclair réussi : ${title} — +${claim.rc} RC, +${claim.xp} XP`,
        `Flash Challenge complete: ${occ.challenge.titleEn} — +${claim.rc} RC, +${claim.xp} XP`,
      ),
    });
    set({ lastClaim: { key: occ.key, title, rc: claim.rc, xp: claim.xp, at: now } });
    // Étape 3 — succès « Défi relevé » : un Défi éclair réellement réussi et payé.
    recordSoireesEvent('flashDone');
    return claim.state;
  };

  return {
    flash: loadFlashState(storage),
    lastClaim: null,

    sync: (now = Date.now()) => {
      const occ = activeFlashOccurrence(now);
      if (!occ) return;
      const before = get().flash;
      let next = startFlashChallenge(before, occ, now);
      next = settleReward(next, now);
      if (next !== before) {
        persist(next);
        set({ flash: next });
      }
    },

    recordAction: (action, now = Date.now()) => {
      const occ = activeFlashOccurrence(now);
      if (!occ || !occ.challenge) return;
      const challenge = occ.challenge;
      const before = get().flash;
      let next = startFlashChallenge(before, occ, now);

      // Le défi ne compte que l'action correspondante et, s'il vise une table, cette table.
      if (challenge.metric === action.metric) {
        const tableOk =
          action.metric === 'slotSpins' || !challenge.tableId || challenge.tableId === action.tableId;
        if (tableOk) {
          const outcome =
            action.metric === 'tableWinStreak'
              ? action.won
                ? ({ kind: 'win' } as const)
                : ({ kind: 'loss' } as const)
              : ({ kind: 'count' } as const);
          next = recordFlashOutcome(next, occ, outcome, now, action.sourceId);
        }
      }

      next = settleReward(next, now);
      if (next !== before) {
        persist(next);
        set({ flash: next });
      }
    },

    resetForTests: (nextStorage) => {
      storage = nextStorage === undefined ? browserStorage() : nextStorage;
      const fresh = loadFlashState(storage);
      set({ flash: fresh, lastClaim: null });
    },
  };
});

/**
 * Branchement sur l'historique réel du portefeuille : chaque tour de machine
 * (entrée de `history`) et chaque main de blackjack (entrée de `tableHistory`)
 * compte une seule fois, avec l'identifiant unique de l'entrée comme source.
 * Les entrées déjà présentes au chargement ne sont jamais recomptées, et une
 * main abandonnée en quittant la table n'est pas comptée.
 */
const seenSpins = new Set(useWallet.getState().history.map((h) => h.id));
const seenTables = new Set(useWallet.getState().tableHistory.map((h) => h.id));

function trackWalletEntries(state: {
  history: ReadonlyArray<SpinHistoryEntry>;
  tableHistory: ReadonlyArray<TableHistoryEntry>;
}): void {
  const events = useCasinoEventsStore.getState();
  for (const entry of state.history) {
    if (seenSpins.has(entry.id)) continue;
    seenSpins.add(entry.id);
    events.recordAction({ metric: 'slotSpins', sourceId: `spin:${entry.id}` }, entry.at);
  }
  for (const entry of state.tableHistory) {
    if (seenTables.has(entry.id)) continue;
    seenTables.add(entry.id);
    if (entry.game !== 'blackjack' || !entry.tableId) continue;
    if (entry.detail.startsWith('Main abandonnée')) continue;
    events.recordAction({ metric: 'tableHands', tableId: entry.tableId, sourceId: `blackjack:${entry.id}` }, entry.at);
  }
}

useWallet.subscribe((state, prev) => {
  if (state.history !== prev.history || state.tableHistory !== prev.tableHistory) {
    trackWalletEntries(state);
  }
});

/**
 * Étape 3 — succès « Oiseau de nuit » : chaque nouvelle partie enregistrée dans
 * l'historique du profil (réel ou démo) entre 2 h et 4 h du matin compte.
 */
const seenProfileHistory = new Set([
  ...useProfile.getState().profile.history.map((h) => h.id),
  ...useProfile.getState().demoProfile.history.map((h) => h.id),
]);

useProfile.subscribe((state, prev) => {
  if (state.profile === prev.profile && state.demoProfile === prev.demoProfile) return;
  for (const history of [state.profile.history, state.demoProfile.history]) {
    for (const entry of history) {
      if (seenProfileHistory.has(entry.id)) continue;
      seenProfileHistory.add(entry.id);
      if (isNightOwlTime(entry.at)) recordSoireesEvent('nightOwlPlays');
    }
  }
});
