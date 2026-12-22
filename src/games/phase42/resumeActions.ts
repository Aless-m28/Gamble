import { getTable } from '../../data/tables';
import { getRoom } from '../../data/rooms';
import { useGameStore } from '../../game/store';
import { getCurrentGame } from '../../game/engineBridge';
import { useTableStore } from '../tableStore';
import { useHoldemStore } from '../phase19/holdemStore';
import { useLiveTournamentStore, peekLiveTournamentResume } from '../phase41/tournamentLiveStore';
import { useCareerStore } from '../phase20/careerStore';
import { useProfile } from '../../progression/profileStore';
import {
  clearTableResume,
  describeTableResume,
  loadTableResume,
  tableResumePatch,
} from './resumeTable';
import {
  clearHoldemResume,
  describeHoldemResume,
  loadHoldemResume,
} from './resumeHoldem';
import {
  abandonCascade,
  peekCascadeResume,
  resumeCascade,
  settlePendingSlotSpin,
} from './cascadeResume';

/**
 * Phase 42 — registre des parties reprises au rechargement.
 * Chaque domaine persiste son propre snapshot de façon synchrone ; ce module
 * ne fait que lire les offres, restaurer l'état exact et déléguer l'abandon
 * aux règles de sortie existantes (aucun crédit/débit n'est inventé ici).
 */
export type ResumeKind = 'table' | 'holdem' | 'tournament' | 'cascade';

export interface ResumeOfferView {
  kind: ResumeKind;
  icon: string;
  title: string;
  detail: string;
  /** Ce que devient l'argent si on reprend / si on abandonne. */
  resumeHint: string;
  abandonHint: string;
}

export interface ResumeResult {
  ok: boolean;
  text?: string;
}

function formatRc(n: number): string {
  return Math.round(n).toLocaleString('fr-FR');
}

/** Règle d'abord les tours de machine à sous restés en attente (sans perte ni duplication). */
function settleSlotIfNeeded(): void {
  try {
    const settled = settlePendingSlotSpin();
    if (settled && settled.win > 0) {
      useProfile.getState().pushToast({
        kind: 'info',
        icon: '🎰',
        text: `Tour de ${settled.machineName} réglé après rechargement : +${formatRc(settled.win)} RC crédités.`,
      });
    }
  } catch {
    /* stockage indisponible : rien à régler */
  }
}

export function collectResumeOffers(): ResumeOfferView[] {
  settleSlotIfNeeded();
  const offers: ResumeOfferView[] = [];
  const table = loadTableResume();
  if (table) {
    const d = describeTableResume(table);
    offers.push({
      kind: 'table',
      icon: '🃏',
      title: d.title,
      detail: d.detail,
      resumeHint: 'Reprend la main exactement où elle s’est arrêtée (mise et cartes conservées).',
      abandonHint: 'Règle la main selon les règles de la table (la mise engagée peut être perdue).',
    });
  }
  const holdem = loadHoldemResume();
  if (holdem) {
    const d = describeHoldemResume(holdem);
    offers.push({
      kind: 'holdem',
      icon: '♠️',
      title: d.title,
      detail: d.detail,
      resumeHint: 'Restaure la main et vos jetons de session.',
      abandonHint: 'Quitte la session et encaisse les jetons restants selon la règle Hold’em.',
    });
  }
  const tournament = peekLiveTournamentResume();
  if (tournament) {
    const t = tournament.tournament;
    const human = t.entrants.find((p) => p.isHuman);
    const chips = human?.stack ?? 0;
    const seat = Math.max(1, (t.tables[0]?.indexOf(human?.id ?? '') ?? -1) + 1);
    offers.push({
      kind: 'tournament',
      icon: '🏆',
      title: 'Tournoi Royal en direct · en cours',
      detail: `Main #${t.handsPlayed} — siège ${seat}, ${formatRc(chips)} jetons${tournament.prizeMultiplier > 1 ? ` · prix ×${tournament.prizeMultiplier}` : ''}`,
      resumeHint: 'Reprend le tournoi avec votre siège, vos jetons et votre main.',
      abandonHint: 'Déclare forfait : le buy-in de 300 RC reste engagé, aucun prix n’est versé.',
    });
  }
  const cascade = peekCascadeResume();
  if (cascade) {
    offers.push({
      kind: 'cascade',
      icon: '💧',
      title: cascade.title,
      detail: cascade.detail,
      resumeHint: 'Reprend les tours gratuits restants ; le gain est crédité une seule fois à la fin.',
      abandonHint: cascade.pendingWin > 0
        ? `Encaisse immédiatement ${formatRc(cascade.pendingWin)} RC déjà gagnés et annule les tours gratuits restants.`
        : 'Encaisse le tour déjà joué et annule les tours gratuits restants.',
    });
  }
  return offers;
}

export function resumeOffer(kind: ResumeKind): ResumeResult {
  const game = useGameStore.getState();
  if (kind === 'table') {
    const snap = loadTableResume();
    if (!snap) return { ok: false };
    const def = getTable(snap.tableId);
    if (!def) return { ok: false };
    const g = getCurrentGame();
    // La salle peut se charger en différé (GLB à la demande) : `keepTable` empêche
    // sa téléportation finale de quitter la table qu'on vient de restaurer.
    if (g) g.teleportToRoom(def.room, { keepTable: true });
    game.enterGame();
    useGameStore.getState().closePanel();
    // Le store reconstruit la table exacte : le moteur 3D se cale sur tableId/kind
    // via son abonnement, puis les effets de TableGame reprennent la manche.
    useTableStore.setState(tableResumePatch(snap));
    useCareerStore.getState().recordResumedSession();
    return { ok: true };
  }
  if (kind === 'holdem') {
    const snap = loadHoldemResume();
    if (!snap) return { ok: false };
    game.enterGame();
    useGameStore.getState().closePanel();
    useHoldemStore.setState({
      active: true,
      finished: null,
      handNumber: snap.handNumber,
      button: snap.button,
      stacks: [...snap.stacks],
      out: [...snap.out],
      hand: snap.hand,
      banner: snap.banner,
      notice: snap.notice,
      potOdds: 0,
      equity: 0,
      cashout: 0,
      exhibition: snap.exhibition,
    });
    useHoldemStore.getState().refreshOdds();
    useGameStore.getState().openPhase19();
    useCareerStore.getState().recordResumedSession();
    return { ok: true };
  }
  if (kind === 'tournament') {
    const ok = useLiveTournamentStore.getState().restorePendingResume();
    if (!ok) return { ok: false };
    game.enterGame();
    useGameStore.getState().closePanel();
    useGameStore.getState().openP41('tournament');
    useCareerStore.getState().recordResumedSession();
    return { ok: true };
  }
  if (kind === 'cascade') {
    const offer = peekCascadeResume();
    if (!offer) return { ok: false };
    const g = getCurrentGame();
    if (g) g.teleportToRoom('slots');
    game.enterGame();
    useGameStore.getState().closePanel();
    if (!resumeCascade()) return { ok: false };
    useGameStore.getState().openCascades();
    useCareerStore.getState().recordResumedSession();
    return { ok: true };
  }
  return { ok: false };
}

export function abandonOffer(kind: ResumeKind): ResumeResult {
  if (kind === 'table') {
    const snap = loadTableResume();
    if (!snap) return { ok: false };
    // On applique le snapshot puis on passe par la sortie de table existante :
    // elle règle la manche (gain, remboursement ou mise perdue) une seule fois.
    useTableStore.setState(tableResumePatch(snap));
    useTableStore.getState().leaveTable();
    clearTableResume();
    return { ok: true, text: 'Table quittée : la manche engagée a été réglée selon les règles.' };
  }
  if (kind === 'holdem') {
    const snap = loadHoldemResume();
    if (!snap) return { ok: false };
    useHoldemStore.setState({
      active: true,
      finished: null,
      handNumber: snap.handNumber,
      button: snap.button,
      stacks: [...snap.stacks],
      out: [...snap.out],
      hand: snap.hand,
      banner: snap.banner,
      notice: snap.notice,
      potOdds: 0,
      equity: 0,
      cashout: 0,
      exhibition: snap.exhibition,
    });
    const cashout = useHoldemStore.getState().leave();
    clearHoldemResume();
    return {
      ok: true,
      text: cashout > 0
        ? `Session Hold’em quittée : ${formatRc(cashout)} RC encaissés sur votre solde.`
        : 'Session Hold’em quittée.',
    };
  }
  if (kind === 'tournament') {
    const ok = useLiveTournamentStore.getState().abandonPendingResume();
    if (ok) {
      useProfile.getState().pushToast({
        kind: 'info',
        icon: '🏆',
        text: 'Tournoi Royal en direct abandonné : forfait enregistré, buy-in engagé non remboursé.',
      });
    }
    return { ok };
  }
  if (kind === 'cascade') {
    const { credited } = abandonCascade();
    return {
      ok: true,
      text: credited > 0
        ? `Cascades : ${formatRc(credited)} RC déjà gagnés encaissés, tours gratuits restants annulés.`
        : 'Cascades : tours gratuits restants annulés.',
    };
  }
  return { ok: false };
}

/** Pour les tests : décrit une table à partir de son snapshot sans store. */
export function roomNameForTable(tableId: string): string | null {
  const def = getTable(tableId);
  return def ? getRoom(def.room).name : null;
}
