import { create } from 'zustand';
import type { TurfOddsRow, TurfFinishRow, TurfRoomPhase, TurfStanding } from './turfRoom';
import type { TurfBetError, TurfBetRequest, TurfBetType, TurfTicket } from './turf';

/** Caméra du Turf : vue joueur, poursuite de la tête de course, ou vue large des tribunes. */
export type TurfCamMode = 'player' | 'follow' | 'stands';

/** Position monde de la tête de course (pour la caméra qui la suit). */
export interface TurfLeaderPose {
  x: number;
  z: number;
  /** Vecteur avant (normalisé) du cheval de tête dans le plan de la piste. */
  fx: number;
  fz: number;
}

/** Ticket tel qu'affiché dans l'interface (noms des chevaux, gain potentiel). */
export interface TurfTicketView {
  id: number;
  raceNo: number;
  type: TurfBetType;
  runnerIds: number[];
  names: string[];
  stake: number;
  odds: number;
  /** Gain potentiel (mise × cote, arrondi au RC). */
  potential: number;
}

/** Ligne du bilan d'arrivée affiché après paiement. */
export interface TurfSettlementLine {
  id: number;
  type: TurfBetType;
  names: string[];
  stake: number;
  odds: number;
  returned: number;
  won: boolean;
}

/** Bilan d'un règlement d'arrivée (course concernée, totaux, détail par ticket). */
export interface TurfSettlementView {
  raceNo: number;
  totalStaked: number;
  totalReturned: number;
  lines: TurfSettlementLine[];
}

export type TurfBetResult = { ok: true; ticket: TurfTicket } | { ok: false; error: TurfBetError };
export type TurfCancelResult = { ok: true } | { ok: false; error: TurfBetError };

/** Passerelle vers le cycle et la banque de la salle (enregistrée par le décor 3D). */
export interface TurfBetHost {
  place: (request: TurfBetRequest) => TurfBetResult;
  cancel: (ticketId: number) => TurfCancelResult;
}

let betHost: TurfBetHost | null = null;

/** Enregistre la passerelle des paris (appelée quand la salle est construite). */
export function registerTurfBetHost(host: TurfBetHost | null): void {
  betHost = host;
}

export interface TurfLiveSnapshot {
  cycle: number;
  /** Numéro de course affiché (1 pour la première course). */
  raceNo: number;
  seed: number;
  phase: TurfRoomPhase;
  /** Secondes restantes avant le départ (entier, 0 hors des paris). */
  bettingLeft: number;
  raceTime: number;
  progress: number;
  odds: TurfOddsRow[];
  /** Cotes du couplé gagnant (désordre), clé `forecastKey`. */
  forecastOdds: Record<string, number>;
  standings: TurfStanding[];
  results: TurfFinishRow[];
  leader: TurfLeaderPose | null;
  running: boolean;
  /** Tickets en cours sur la course affichée (paris validés, non réglés). */
  tickets: TurfTicketView[];
  /** Bilan du dernier règlement pour la course affichée (phase résultat). */
  settlement: TurfSettlementView | null;
}

export interface TurfRoomStore extends TurfLiveSnapshot {
  cam: TurfCamMode;
  /** Fiche de pari du guichet ouverte. */
  shopOpen: boolean;
  setCam: (cam: TurfCamMode) => void;
  cycleCam: () => void;
  openShop: () => void;
  closeShop: () => void;
  toggleShop: () => void;
  placeBet: (request: TurfBetRequest) => TurfBetResult;
  cancelBet: (ticketId: number) => TurfCancelResult;
  publish: (snapshot: TurfLiveSnapshot) => void;
}

const EMPTY: TurfLiveSnapshot = {
  cycle: 0,
  raceNo: 1,
  seed: 0,
  phase: 'betting',
  bettingLeft: 0,
  raceTime: 0,
  progress: 0,
  odds: [],
  forecastOdds: {},
  standings: [],
  results: [],
  leader: null,
  running: false,
  tickets: [],
  settlement: null,
};

/**
 * État publié par l'animation 3D de la salle Le Turf (environ 4 fois par seconde).
 * Le panneau DOM et la caméra de course le lisent ; hors de la salle, il reste figé.
 */
export const useTurfRoomStore = create<TurfRoomStore>((set, get) => ({
  ...EMPTY,
  cam: 'player',
  shopOpen: false,
  setCam: (cam) => set({ cam }),
  cycleCam: () => {
    const order: TurfCamMode[] = ['player', 'follow', 'stands'];
    const next = order[(order.indexOf(get().cam) + 1) % order.length]!;
    set({ cam: next });
  },
  openShop: () => set({ shopOpen: true }),
  closeShop: () => set({ shopOpen: false }),
  toggleShop: () => set({ shopOpen: !get().shopOpen }),
  placeBet: (request) => {
    if (!betHost) return { ok: false, error: 'course-fermee' };
    return betHost.place(request);
  },
  cancelBet: (ticketId) => {
    if (!betHost) return { ok: false, error: 'course-fermee' };
    return betHost.cancel(ticketId);
  },
  publish: (snapshot) => set(snapshot),
}));

/** Publie un instantané (appelé par l'animation de la salle). */
export function publishTurfLive(snapshot: TurfLiveSnapshot): void {
  useTurfRoomStore.getState().publish(snapshot);
}
