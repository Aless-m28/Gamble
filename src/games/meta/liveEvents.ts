/**
 * Événements live (Phase bonus 9) : au moins deux événements actifs selon
 * l'heure et le jour, avec bandeau, compte à rebours et récompenses réelles
 * (Royal Chips virtuels, XP de pass, cartes). Les réclamations sont validées
 * par le serveur quand il est disponible (événements Socket.IO autoritaires).
 */
export type EventId = 'weekend-xp' | 'jackpot-hours' | 'event-quest';

export interface LiveEventDef {
  id: EventId;
  name: string;
  icon: string;
  description: string;
  /** Multiplicateur d’XP de pass quand l’événement est actif. */
  xpMultiplier: number;
  accent: string;
}

export const LIVE_EVENTS: readonly LiveEventDef[] = [
  {
    id: 'weekend-xp',
    name: 'Week-end double XP',
    icon: '⚡',
    description: 'Du samedi 00:00 au lundi 00:00 : toute l’XP gagnée en jeu compte double pour le battle pass.',
    xpMultiplier: 2,
    accent: '#7fd0ff',
  },
  {
    id: 'jackpot-hours',
    name: 'Heures du jackpot',
    icon: '🔥',
    description: 'Chaque jour de 18:00 à 22:00 : +50 % d’XP de pass et un bonus de 80 RC à réclamer une fois.',
    xpMultiplier: 1.5,
    accent: '#ffb347',
  },
  {
    id: 'event-quest',
    name: 'Quête du directeur',
    icon: '🗺️',
    description: 'Cinq étapes à remplir pendant la saison : parties, victoires, tours de slots, activité bonus, coffre.',
    xpMultiplier: 1,
    accent: '#ff6f9c',
  },
];

export interface EventWindow {
  active: boolean;
  /** Timestamp de fin de la fenêtre active, ou de la prochaine ouverture. */
  nextAt: number;
  msLeft: number;
  startsAt?: number;
  endsAt?: number;
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;

function startOfDay(now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
}

/** Samedi 00:00 → lundi 00:00 (heure locale). */
export function weekendXpWindow(now: number): EventWindow {
  const day = new Date(now).getDay(); // 0 dimanche, 6 samedi
  const midnight = startOfDay(now);
  if (day === 6) return { active: true, startsAt: midnight, endsAt: midnight + 2 * DAY, nextAt: midnight + 2 * DAY, msLeft: midnight + 2 * DAY - now };
  if (day === 0) return { active: true, startsAt: midnight - DAY, endsAt: midnight + DAY, nextAt: midnight + DAY, msLeft: midnight + DAY - now };
  const delta = (6 - day + 7) % 7;
  const start = midnight + delta * DAY;
  return { active: false, startsAt: start, nextAt: start, msLeft: Math.max(0, start - now) };
}

/** Chaque jour 18:00 → 22:00 (heure locale). */
export function jackpotHoursWindow(now: number): EventWindow {
  const midnight = startOfDay(now);
  const start = midnight + 18 * HOUR;
  const end = midnight + 22 * HOUR;
  if (now >= start && now < end) return { active: true, startsAt: start, endsAt: end, nextAt: end, msLeft: end - now };
  const nextStart = now < start ? start : start + DAY;
  return { active: false, startsAt: nextStart, nextAt: nextStart, msLeft: nextStart - now };
}

export function eventWindow(id: EventId, now: number): EventWindow {
  if (id === 'weekend-xp') return weekendXpWindow(now);
  if (id === 'jackpot-hours') return jackpotHoursWindow(now);
  // La quête d’événement reste ouverte toute la saison : fin = 1er mars 2027 UTC.
  const end = Date.UTC(2027, 2, 1, 0, 0, 0);
  return { active: now < end, startsAt: Date.UTC(2026, 10, 1, 0, 0, 0), endsAt: end, nextAt: end, msLeft: Math.max(0, end - now) };
}

export function activeEvents(now: number = Date.now()): Array<{ def: LiveEventDef; window: EventWindow }> {
  return LIVE_EVENTS.map((def) => ({ def, window: eventWindow(def.id, now) })).filter((e) => e.window.active);
}

/** Tous les événements (actifs ou à venir) triés : actifs d’abord, puis ouverture la plus proche. */
export function eventBoard(now: number = Date.now()): Array<{ def: LiveEventDef; window: EventWindow }> {
  return LIVE_EVENTS.map((def) => ({ def, window: eventWindow(def.id, now) })).sort((a, b) => {
    if (a.window.active !== b.window.active) return a.window.active ? -1 : 1;
    return a.window.nextAt - b.window.nextAt;
  });
}

/** Multiplicateur d’XP de pass actif (les bonus se cumulent, plafond ×3). */
export function xpMultiplier(now: number = Date.now()): { multiplier: number; labels: string[] } {
  let multiplier = 1;
  const labels: string[] = [];
  for (const { def } of activeEvents(now)) {
    if (def.xpMultiplier > 1) {
      multiplier *= def.xpMultiplier === 2 ? 2 : 1.5;
      labels.push(def.name);
    }
  }
  return { multiplier: Math.min(3, Math.round(multiplier * 100) / 100), labels };
}

// ------------------------------------------------------------------ QUÊTE D’ÉVÉNEMENT
export type QuestMetric = 'games' | 'wins' | 'slotSpins' | 'bonusPlays' | 'chests';

export interface EventQuestStep {
  id: string;
  label: string;
  metric: QuestMetric;
  target: number;
  reward: { rc?: number; passXp?: number; card?: 'common' | 'rare'; fragments?: number };
}

export const EVENT_QUEST_STEPS: readonly EventQuestStep[] = [
  { id: 'q1', label: 'Jouer 3 parties', metric: 'games', target: 3, reward: { rc: 80, passXp: 40 } },
  { id: 'q2', label: 'Gagner 2 parties', metric: 'wins', target: 2, reward: { rc: 100, passXp: 50 } },
  { id: 'q3', label: 'Lancer 10 tours de machine à sous', metric: 'slotSpins', target: 10, reward: { passXp: 60, card: 'common' } },
  { id: 'q4', label: 'Jouer une activité bonus (poker vidéo, bingo, tournoi…)', metric: 'bonusPlays', target: 1, reward: { rc: 120, fragments: 10 } },
  { id: 'q5', label: 'Ouvrir un coffre virtuel', metric: 'chests', target: 1, reward: { rc: 150, passXp: 80, card: 'rare' } },
];

export const QUEST_TOTAL_STEPS = EVENT_QUEST_STEPS.length;

export interface QuestCounters {
  games: number;
  wins: number;
  slotSpins: number;
  bonusPlays: number;
  chests: number;
  /** Dernière valeur connue des compteurs source (pour ne compter que les deltas). */
  seenGames?: number;
  seenWins?: number;
  seenSlots?: number;
  seenChests?: number;
  seenBonus?: number;
}

export function defaultQuestCounters(): QuestCounters {
  return { games: 0, wins: 0, slotSpins: 0, bonusPlays: 0, chests: 0, seenGames: 0, seenWins: 0, seenSlots: 0, seenChests: 0, seenBonus: 0 };
}

export function questStepDef(id: string): EventQuestStep | undefined {
  return EVENT_QUEST_STEPS.find((s) => s.id === id);
}

export function questStepState(step: EventQuestStep, counters: QuestCounters): { value: number; target: number; done: boolean } {
  const value = Math.min(step.target, Math.max(0, Math.round(counters[step.metric] ?? 0)));
  return { value, target: step.target, done: value >= step.target };
}

export function canClaimQuestStep(stepId: string, counters: QuestCounters, claimed: string[]): { ok: boolean; error?: string } {
  const step = questStepDef(stepId);
  if (!step) return { ok: false, error: 'Étape inconnue.' };
  if (claimed.includes(stepId)) return { ok: false, error: 'Récompense déjà réclamée.' };
  if (!questStepState(step, counters).done) return { ok: false, error: 'Étape pas encore terminée.' };
  return { ok: true };
}

/** Bonus des heures du jackpot : 80 RC virtuels, une fois par jour pendant la fenêtre. */
export const JACKPOT_HOURS_BONUS = 80;

export interface JackpotBonusState {
  lastClaimDay: string | null;
}

export function dayKeyLocal(now: number = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function canClaimJackpotBonus(state: JackpotBonusState, now: number = Date.now()): { ok: boolean; error?: string; amount: number } {
  if (!jackpotHoursWindow(now).active) return { ok: false, error: 'Les heures du jackpot sont terminées (18:00–22:00).', amount: 0 };
  if (state.lastClaimDay === dayKeyLocal(now)) return { ok: false, error: 'Bonus déjà réclamé aujourd’hui.', amount: 0 };
  return { ok: true, amount: JACKPOT_HOURS_BONUS };
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (d > 0) return `${d}j ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
