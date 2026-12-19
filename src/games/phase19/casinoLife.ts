import { randomInt, type Rng } from '../../slots/rng';

/**
 * Phase 19 — Vie du casino : événements qui suivent l'heure réelle et
 * jackpot progressif du hall. Les événements modifient les limites de table
 * et les multiplicateurs de récompenses (fidélité / XP / jackpot), jamais
 * les probabilités des jeux.
 */
export type CasinoEventId = 'high-roller' | 'jackpot-hour' | 'calm-night' | 'none';

export interface CasinoEventDef {
  id: CasinoEventId;
  fr: string;
  en: string;
  descFr: string;
  descEn: string;
  icon: string;
  startHour: number;
  endHour: number;
  /** Multiplicateur des limites minimum et maximum des tables. */
  limitMultiplier: number;
  /** Multiplicateur des récompenses de fidélité / XP. */
  rewardMultiplier: number;
  /** Multiplicateur de croissance du jackpot progressif. */
  jackpotMultiplier: number;
  accent: string;
}

export const CASINO_EVENTS: readonly CasinoEventDef[] = [
  {
    id: 'high-roller',
    fr: 'Soirée High Roller',
    en: 'High Roller Evening',
    descFr: '20h–23h : limites de table ×5 et récompenses de fidélité ×2.',
    descEn: '8pm–11pm: table limits ×5 and loyalty rewards ×2.',
    icon: '💎',
    startHour: 20,
    endHour: 23,
    limitMultiplier: 5,
    rewardMultiplier: 2,
    jackpotMultiplier: 1,
    accent: '#a78bfa',
  },
  {
    id: 'jackpot-hour',
    fr: 'Heure du jackpot',
    en: 'Jackpot Hour',
    descFr: '18h–20h : le jackpot progressif du hall monte deux fois plus vite, fidélité ×1,5.',
    descEn: '6pm–8pm: the hall progressive jackpot grows twice as fast, loyalty ×1.5.',
    icon: '🎰',
    startHour: 18,
    endHour: 20,
    limitMultiplier: 1,
    rewardMultiplier: 1.5,
    jackpotMultiplier: 2,
    accent: '#ffb347',
  },
  {
    id: 'calm-night',
    fr: 'Nuit calme',
    en: 'Calm Night',
    descFr: '0h–6h : limites de table ÷2 et récompenses de fidélité ×2.',
    descEn: 'midnight–6am: table limits ÷2 and loyalty rewards ×2.',
    icon: '🌙',
    startHour: 0,
    endHour: 6,
    limitMultiplier: 0.5,
    rewardMultiplier: 2,
    jackpotMultiplier: 1,
    accent: '#7fd0ff',
  },
];

export const NO_EVENT: CasinoEventDef = {
  id: 'none',
  fr: 'Journée normale',
  en: 'Regular day',
  descFr: 'Limites et récompenses standard.',
  descEn: 'Standard limits and rewards.',
  icon: '☀️',
  startHour: 0,
  endHour: 0,
  limitMultiplier: 1,
  rewardMultiplier: 1,
  jackpotMultiplier: 1,
  accent: '#c9a36b',
};

export function casinoEventDef(id: CasinoEventId): CasinoEventDef {
  return CASINO_EVENTS.find((e) => e.id === id) ?? NO_EVENT;
}

function atHour(now: number, hour: number): number {
  const d = new Date(now);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
}

/** Événement actif à l'heure réelle locale. */
export function activeCasinoEvent(now: number): CasinoEventDef {
  const d = new Date(now);
  const minutes = d.getHours() * 60 + d.getMinutes();
  for (const e of CASINO_EVENTS) {
    const start = e.startHour * 60;
    const end = e.endHour * 60;
    if (minutes >= start && minutes < end) return e;
  }
  return NO_EVENT;
}

export interface CasinoEventWindow {
  event: CasinoEventDef;
  active: boolean;
  startsAt: number;
  endsAt: number;
  msLeft: number;
}

/** Fenêtre de l'événement courant (ou du prochain événement si aucun n'est actif). */
export function casinoEventWindow(now: number): CasinoEventWindow {
  const cur = activeCasinoEvent(now);
  if (cur.id !== 'none') {
    const start = atHour(now, cur.startHour);
    const end = atHour(now, cur.endHour);
    const endTs = end > now ? end : end + 24 * 3600_000;
    return { event: cur, active: true, startsAt: start, endsAt: endTs, msLeft: Math.max(0, endTs - now) };
  }
  let best: { event: CasinoEventDef; startsAt: number } | null = null;
  for (const e of CASINO_EVENTS) {
    let start = atHour(now, e.startHour);
    if (start <= now) start += 24 * 3600_000;
    if (!best || start < best.startsAt) best = { event: e, startsAt: start };
  }
  const chosen = best ?? { event: CASINO_EVENTS[0] as CasinoEventDef, startsAt: now };
  const endsAt = atHour(chosen.startsAt, chosen.event.endHour);
  return { event: chosen.event, active: false, startsAt: chosen.startsAt, endsAt, msLeft: Math.max(0, chosen.startsAt - now) };
}

/** Limites de table effectives (minimum et maximum) selon l'événement actif. */
export function eventTableLimits(base: { min: number; max: number }, now: number): { min: number; max: number } {
  const mult = activeCasinoEvent(now).limitMultiplier;
  const min = Math.max(1, Math.round(base.min * mult));
  const max = Math.max(min, Math.round(base.max * mult));
  return { min, max };
}

export function eventRewardMultiplier(now: number): number {
  return activeCasinoEvent(now).rewardMultiplier;
}

export function eventJackpotMultiplier(now: number): number {
  return activeCasinoEvent(now).jackpotMultiplier;
}

/** Machine qui porte le jackpot progressif visible depuis le hall. */
export const HALL_JACKPOT_MACHINE = 'cosmic-jackpot';
export const HALL_JACKPOT_SEED = 25_000;
export const HALL_JACKPOT_PLAYER_RATE = 0.01;
export const HALL_JACKPOT_AI_RATE = 0.01;
export const AI_BET_INTERVAL_MS = 4_000;

/** Part d'une mise joueur versée au jackpot progressif du hall. */
export function hallJackpotContribution(bet: number, now: number): number {
  if (!Number.isFinite(bet) || bet <= 0) return 0;
  return Math.max(1, Math.round(bet * HALL_JACKPOT_PLAYER_RATE * eventJackpotMultiplier(now)));
}

/** Mise IA simulée (5 à 200 RC) et sa contribution au jackpot du hall. */
export function simulateAiBet(rng: Rng): { bet: number; contribution: number } {
  const bet = 5 + randomInt(rng, 196);
  return { bet, contribution: Math.max(1, Math.round(bet * HALL_JACKPOT_AI_RATE)) };
}

/** Fait monter la cagnotte et la remet à sa valeur de départ si le jackpot tombe. */
export function settleHallJackpot(pool: number, contribution: number, hit: boolean): { pool: number; awarded: number } {
  const safe = Number.isFinite(pool) && pool > 0 ? pool : 0;
  const next = safe + Math.max(0, Math.round(contribution));
  if (!hit) return { pool: next, awarded: 0 };
  return { pool: HALL_JACKPOT_SEED, awarded: next };
}

export function formatEventCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const CASINO_LIFE_RULES_FR =
  'Événements selon l’heure réelle locale : Soirée High Roller 20h–23h (limites de table ×5, fidélité ×2), ' +
  'Heure du jackpot 18h–20h (croissance du jackpot progressif ×2, fidélité ×1,5), Nuit calme 0h–6h (limites ÷2, fidélité ×2). ' +
  'Les multiplicateurs ne changent jamais les probabilités ni les RTP des jeux. ' +
  'Le jackpot progressif du hall est porté par la machine Cosmic Jackpot : il démarre à 25 000 RC virtuels, monte avec 1 % des mises du joueur et les mises simulées des joueurs IA, et est versé au joueur qui décroche le jackpot sur cette machine.';

export const CASINO_LIFE_RULES_EN =
  'Events follow the local real time: High Roller Evening 8pm–11pm (table limits ×5, loyalty ×2), ' +
  'Jackpot Hour 6pm–8pm (progressive jackpot growth ×2, loyalty ×1.5), Calm Night midnight–6am (limits ÷2, loyalty ×2). ' +
  'Multipliers never change game odds or RTP. ' +
  'The hall progressive jackpot sits on the Cosmic Jackpot machine: it starts at 25,000 virtual RC, grows with 1% of player bets and simulated AI bets, and is paid to the player who hits the jackpot on that machine.';
