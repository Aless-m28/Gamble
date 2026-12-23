/**
 * Étape 3 — Le Turf : branchement des paris du moteur sur le cycle de la salle.
 *
 * Le cycle de la salle (`TurfRoomCycle`) porte un `TurfMarket` (cotes, tickets,
 * miroir de solde). Ces fonctions pures appellent les fonctions de règlement du
 * moteur (`placeTurfBet`, `cancelTurfBet`, `settleTurfRace`) et appliquent les
 * ordres émis à un portefeuille injecté (`TurfWallet`, branché sur la banque
 * existante : bankStake / bankRefund / bankCredit). Aucune règle ni cote n'est
 * recalculée ici : tout vient de `turf.ts`.
 */
import {
  cancelTurfBet,
  placeTurfBet,
  settleTurfRace,
  type TurfBetError,
  type TurfBetRequest,
  type TurfTicket,
  type TurfTicketSettlement,
} from './turf';
import type { TurfRoomCycle } from './turfRoom';

/** Portefeuille minimal : solde lu, débit, remboursement, crédit d'un gain. */
export interface TurfWallet {
  balance(): number;
  stake(amount: number): boolean;
  refund(amount: number): void;
  credit(amount: number, label: string): void;
}

export type TurfBetOutcome = { ok: true; ticket: TurfTicket } | { ok: false; error: TurfBetError };
export type TurfCancelOutcome = { ok: true } | { ok: false; error: TurfBetError };

/**
 * Valide un pari sur la course en cours : miroir de solde synchronisé, cote
 * figée par le moteur, débit de la mise à la validation. Refusé hors des paris
 * (`course-fermee`) ou si le solde ne couvre pas la mise.
 */
export function turfBetOnCycle(cycle: TurfRoomCycle, request: TurfBetRequest, wallet: TurfWallet): TurfBetOutcome {
  if (cycle.phase !== 'betting' || cycle.market.phase !== 'betting') return { ok: false, error: 'course-fermee' };
  if (wallet.balance() < request.stake) return { ok: false, error: 'solde-insuffisant' };
  cycle.market = { ...cycle.market, balance: wallet.balance() };
  const res = placeTurfBet(cycle.market, request);
  if (!res.ok) return res;
  if (!wallet.stake(res.ticket.stake)) return { ok: false, error: 'solde-insuffisant' };
  cycle.market = { ...res.market, balance: wallet.balance() };
  return { ok: true, ticket: res.ticket };
}

/** Annule un ticket avant le départ et rembourse la mise. Refusé pendant la course. */
export function turfCancelOnCycle(cycle: TurfRoomCycle, ticketId: number, wallet: TurfWallet): TurfCancelOutcome {
  if (cycle.phase !== 'betting' || cycle.market.phase !== 'betting') return { ok: false, error: 'course-fermee' };
  const res = cancelTurfBet(cycle.market, ticketId);
  if (!res.ok) return res;
  wallet.refund(res.ticket.stake);
  cycle.market = { ...res.market, balance: wallet.balance() };
  return { ok: true };
}

/** Bilan d'un règlement d'arrivée (tickets réglés, courses, totaux). */
export interface TurfCycleSettlement {
  raceId: string;
  settlements: TurfTicketSettlement[];
  totalStaked: number;
  totalReturned: number;
}

/**
 * Paie les tickets à l'arrivée (phase `result`), une seule fois : crédite chaque
 * gain via le portefeuille et passe le marché en `settled`. Renvoie null s'il n'y
 * a rien à régler (avant l'arrivée ou déjà réglé).
 */
export function turfSettleCycle(cycle: TurfRoomCycle, wallet: TurfWallet): TurfCycleSettlement | null {
  if (cycle.phase !== 'result' || cycle.market.phase !== 'running') return null;
  const res = settleTurfRace(cycle.market);
  if (!res.ok) return null;
  for (const order of res.orders) wallet.credit(order.amount, order.label);
  const totalStaked = res.settlements.reduce((sum, s) => sum + s.ticket.stake, 0);
  cycle.market = { ...res.market, balance: wallet.balance() };
  return { raceId: cycle.market.race.id, settlements: res.settlements, totalStaked, totalReturned: res.totalReturned };
}
