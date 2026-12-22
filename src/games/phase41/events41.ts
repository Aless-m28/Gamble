/**
 * Phase 41 — Événements saisonniers pilotés par les données.
 * Le calendrier est un simple tableau de définitions (`EVENTS_41`) : ajouter un
 * événement = ajouter une entrée (planning déclaratif annuel, hebdomadaire ou
 * plage de dates, bonus, multiplicateurs plafonnés, objectif, récompense
 * exclusive, décor/ambiance). Aucun code n'est à modifier ailleurs.
 * Tout est local / hors-ligne : les dates sont évaluées sur l'horloge réelle.
 */

export type EventGoalMetric = 'hand' | 'tournament' | 'spin' | 'claim';

export type EventSchedule =
  /** Chaque année à partir du (month, day) 00:00 local pendant durationDays jours. */
  | { kind: 'annual'; month: number; day: number; durationDays: number }
  /** Chaque semaine : jour (0 = dimanche … 6 = samedi), heure locale, durée en heures. */
  | { kind: 'weekly'; weekday: number; startHour: number; durationHours: number }
  /** Plage unique de dates ISO locales (« 2026-12-31T00:00 »). */
  | { kind: 'range'; start: string; end: string };

export interface SeasonalEventDef {
  id: string;
  icon: string;
  accent: string;
  /** Thème d'ambiance : décor CSS + brume 3D. */
  theme: 'newyear' | 'highroller' | 'slots';
  priority: number;
  name: { fr: string; en: string };
  tagline: { fr: string; en: string };
  description: { fr: string; en: string };
  schedule: EventSchedule;
  /** Bonus RC réclamable une fois par jour pendant l'événement. */
  bonusRc: number;
  /** Multiplicateur d'XP affiché (plafonné à EVENT_MAX_MULTIPLIER). */
  xpMultiplier: number;
  /** Multiplicateur des prix du Tournoi Royal en direct (plafonné). */
  prizeMultiplier: number;
  goal: { metric: EventGoalMetric; target: number; fr: string; en: string };
  reward: { badge: string; titleFr: string; titleEn: string; titleId: string; rc: number };
  fog: { color: number; densityBoost: number };
}

export const EVENT_MAX_MULTIPLIER = 2;

/** Calendrier des événements (données modifiables / extensibles). */
export const EVENTS_41: readonly SeasonalEventDef[] = [
  {
    id: 'newyear',
    icon: '🎆',
    accent: '#ffd45e',
    theme: 'newyear',
    priority: 3,
    name: { fr: 'Semaine du Nouvel An', en: 'New Year Week' },
    tagline: { fr: 'Le hall scintille jusqu’au bout de la nuit', en: 'The hall sparkles all night long' },
    description: {
      fr: 'Sept jours de fête : bonus quotidien doublé de faste, prix du tournoi en direct majorés et couronne exclusive à décrocher.',
      en: 'Seven days of celebration: a festive daily bonus, boosted live tournament prizes and an exclusive crown to win.',
    },
    schedule: { kind: 'annual', month: 12, day: 28, durationDays: 7 },
    bonusRc: 500,
    xpMultiplier: 1.5,
    prizeMultiplier: 1.5,
    goal: { metric: 'hand', target: 5, fr: 'Jouer 5 mains de tournoi en direct', en: 'Play 5 live tournament hands' },
    reward: { badge: '🎆', titleFr: 'Couronne de Minuit', titleEn: 'Midnight Crown', titleId: 'title-couronne-minuit', rc: 1000 },
    fog: { color: 0x3a2410, densityBoost: 0.0015 },
  },
  {
    id: 'high-roller',
    icon: '🎩',
    accent: '#b98cff',
    theme: 'highroller',
    priority: 2,
    name: { fr: 'Nuit High-Roller', en: 'High-Roller Night' },
    tagline: { fr: 'Tapis feutrés, lumières violettes et gros enjeux', en: 'Plush felt, violet lights and high stakes' },
    description: {
      fr: 'Chaque jeudi de 20 h à 23 h : les prix du Tournoi Royal en direct sont doublés (×2) et un bonus de 300 RC vous attend.',
      en: 'Every Thursday 8–11 pm: live tournament prizes are doubled (×2) and a 300 RC bonus awaits.',
    },
    schedule: { kind: 'weekly', weekday: 4, startHour: 20, durationHours: 3 },
    bonusRc: 300,
    xpMultiplier: 1.25,
    prizeMultiplier: 2,
    goal: { metric: 'tournament', target: 1, fr: 'Terminer un tournoi en direct', en: 'Finish a live tournament' },
    reward: { badge: '🎩', titleFr: 'Étoile du High-Roller', titleEn: 'High-Roller Star', titleId: 'title-highroller-star', rc: 800 },
    fog: { color: 0x241238, densityBoost: 0.002 },
  },
  {
    id: 'slots-weekend',
    icon: '🎰',
    accent: '#ff7a59',
    theme: 'slots',
    priority: 1,
    name: { fr: 'Week-end Machines', en: 'Slots Weekend' },
    tagline: { fr: 'Du vendredi 18 h au lundi 2 h, les rouleaux chauffent', en: 'Friday 6 pm to Monday 2 am: reels run hot' },
    description: {
      fr: 'Tout le week-end : 250 RC de bonus par jour, 10 tours de machine pour l’objectif exclusif et un prix de tournoi majoré (×1,25).',
      en: 'All weekend: 250 RC daily bonus, 10 slot spins for the exclusive goal and a boosted tournament prize (×1.25).',
    },
    schedule: { kind: 'weekly', weekday: 5, startHour: 18, durationHours: 56 },
    bonusRc: 250,
    xpMultiplier: 1.25,
    prizeMultiplier: 1.25,
    goal: { metric: 'spin', target: 10, fr: 'Lancer 10 tours de machine à sous', en: 'Spin the slots 10 times' },
    reward: { badge: '🎰', titleFr: 'As des Rouleaux', titleEn: 'Reels Ace', titleId: 'title-as-rouleaux', rc: 600 },
    fog: { color: 0x3a1a12, densityBoost: 0.001 },
  },
];

/** Salles dont la brume 3D prend la teinte de l'événement actif. */
export const EVENT_AMBIANCE_ROOMS: readonly string[] = [
  'hall', 'corridor', 'tournaments', 'slots', 'vip', 'bar', 'blackjack', 'roulette', 'poker',
];

export interface EventOccurrence {
  def: SeasonalEventDef;
  start: number;
  end: number;
  active: boolean;
  /** Clé unique de l'occurrence (identifiant + début) pour la progression / les réclamations. */
  key: string;
}

export interface CalendarEntry {
  def: SeasonalEventDef;
  /** Occurrence en cours, ou prochaine occurrence si l'événement n'est pas actif. */
  current: EventOccurrence;
  /** Occurrence suivante après celle affichée (utile pour l'écran « prochain »). */
  next: EventOccurrence | null;
  active: boolean;
}

function makeOccurrence(def: SeasonalEventDef, start: number, end: number, now: number): EventOccurrence {
  return { def, start, end, active: now >= start && now < end, key: `${def.id}:${start}` };
}

function annualWindow(schedule: Extract<EventSchedule, { kind: 'annual' }>, year: number): { start: number; end: number } {
  const start = new Date(year, schedule.month - 1, schedule.day, 0, 0, 0, 0).getTime();
  const end = new Date(year, schedule.month - 1, schedule.day + schedule.durationDays, 0, 0, 0, 0).getTime();
  return { start, end };
}

function weeklyCandidates(schedule: Extract<EventSchedule, { kind: 'weekly' }>, now: number): Array<{ start: number; end: number }> {
  const d = new Date(now);
  const diff = (schedule.weekday - d.getDay() + 7) % 7;
  const dur = schedule.durationHours * 3_600_000;
  const out: Array<{ start: number; end: number }> = [];
  for (const shift of [diff - 7, diff]) {
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() + shift, schedule.startHour, 0, 0, 0).getTime();
    out.push({ start, end: start + dur });
  }
  const futureStart = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff, schedule.startHour, 0, 0, 0).getTime();
  out.push({ start: futureStart, end: futureStart + dur });
  if (out[2]!.start <= now) {
    const nd = new Date(out[2]!.start);
    const nextStart = new Date(nd.getFullYear(), nd.getMonth(), nd.getDate() + 7, schedule.startHour, 0, 0, 0).getTime();
    out.push({ start: nextStart, end: nextStart + dur });
  } else {
    out.push({ ...out[2]! });
  }
  return out;
}

function rangeWindow(schedule: Extract<EventSchedule, { kind: 'range' }>): { start: number; end: number } | null {
  const start = new Date(schedule.start).getTime();
  const end = new Date(schedule.end).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return { start, end };
}

/** Occurrence en cours de l'événement, sinon sa prochaine occurrence. */
export function occurrenceFor(def: SeasonalEventDef, now: number = Date.now()): EventOccurrence | null {
  const sch = def.schedule;
  if (sch.kind === 'range') {
    const w = rangeWindow(sch);
    if (!w || now >= w.end) return null;
    return makeOccurrence(def, w.start, w.end, now);
  }
  if (sch.kind === 'annual') {
    const year = new Date(now).getFullYear();
    let active: { start: number; end: number } | null = null;
    let next: { start: number; end: number } | null = null;
    for (let y = year - 1; y <= year + 1; y += 1) {
      const w = annualWindow(sch, y);
      if (now >= w.start && now < w.end) {
        active = w;
        break;
      }
      if (w.start > now && (!next || w.start < next.start)) next = w;
    }
    const pick = active ?? next;
    return pick ? makeOccurrence(def, pick.start, pick.end, now) : null;
  }
  const candidates = weeklyCandidates(sch, now);
  const current = candidates.find((w) => now >= w.start && now < w.end);
  if (current) return makeOccurrence(def, current.start, current.end, now);
  const upcoming = candidates.filter((w) => w.start > now).sort((a, b) => a.start - b.start)[0];
  return upcoming ? makeOccurrence(def, upcoming.start, upcoming.end, now) : null;
}

/** Prochaine occurrence dont le début est strictement après `after`. */
export function nextOccurrenceFor(def: SeasonalEventDef, after: number): EventOccurrence | null {
  const sch = def.schedule;
  if (sch.kind === 'range') {
    const w = rangeWindow(sch);
    if (!w || w.start <= after) return null;
    return { def, start: w.start, end: w.end, active: false, key: `${def.id}:${w.start}` };
  }
  if (sch.kind === 'annual') {
    const year = new Date(after).getFullYear();
    let best: { start: number; end: number } | null = null;
    for (let y = year - 1; y <= year + 2; y += 1) {
      const w = annualWindow(sch, y);
      if (w.start > after && (!best || w.start < best.start)) best = w;
    }
    return best ? { def, start: best.start, end: best.end, active: false, key: `${def.id}:${best.start}` } : null;
  }
  const candidates = weeklyCandidates(sch, after);
  const upcoming = candidates.filter((w) => w.start > after).sort((a, b) => a.start - b.start)[0];
  return upcoming
    ? { def, start: upcoming.start, end: upcoming.end, active: false, key: `${def.id}:${upcoming.start}` }
    : null;
}

export function activeOccurrences(now: number = Date.now(), defs: readonly SeasonalEventDef[] = EVENTS_41): EventOccurrence[] {
  const out: EventOccurrence[] = [];
  for (const def of defs) {
    const occ = occurrenceFor(def, now);
    if (occ?.active) out.push(occ);
  }
  return out.sort((a, b) => b.def.priority - a.def.priority);
}

export function primaryActive(now: number = Date.now(), defs: readonly SeasonalEventDef[] = EVENTS_41): EventOccurrence | null {
  return activeOccurrences(now, defs)[0] ?? null;
}

/** Calendrier pour l'écran Événements : actifs d'abord (par priorité), puis à venir (par date). */
export function eventCalendar(now: number = Date.now(), defs: readonly SeasonalEventDef[] = EVENTS_41): CalendarEntry[] {
  const entries: CalendarEntry[] = [];
  for (const def of defs) {
    const occ = occurrenceFor(def, now);
    if (!occ) continue;
    const after = occ.active ? occ.end : occ.end;
    const next = nextOccurrenceFor(def, after + 1);
    entries.push({ def, current: occ, next, active: occ.active });
  }
  entries.sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    if (a.active) return b.def.priority - a.def.priority;
    return a.current.start - b.current.start;
  });
  return entries;
}

/** Prochain événement (toutes définitions confondues), avec ses dates. */
export function nextEventOccurrence(now: number = Date.now(), defs: readonly SeasonalEventDef[] = EVENTS_41): EventOccurrence | null {
  let best: EventOccurrence | null = null;
  for (const def of defs) {
    const occ = occurrenceFor(def, now);
    const cand = occ?.active ? nextOccurrenceFor(def, occ.end + 1) : occ;
    if (cand && cand.start > now && (!best || cand.start < best.start)) best = cand;
  }
  return best;
}

/** Multiplicateur de prix du tournoi en direct (plafonné à EVENT_MAX_MULTIPLIER). */
export function eventPrizeMultiplier(now: number = Date.now(), defs: readonly SeasonalEventDef[] = EVENTS_41): number {
  const active = activeOccurrences(now, defs);
  if (active.length === 0) return 1;
  const mult = Math.max(...active.map((o) => o.def.prizeMultiplier));
  return Math.min(EVENT_MAX_MULTIPLIER, Math.max(1, Number.isFinite(mult) ? mult : 1));
}

export function eventXpMultiplier(now: number = Date.now(), defs: readonly SeasonalEventDef[] = EVENTS_41): number {
  const active = activeOccurrences(now, defs);
  if (active.length === 0) return 1;
  const mult = Math.max(...active.map((o) => o.def.xpMultiplier));
  return Math.min(EVENT_MAX_MULTIPLIER, Math.max(1, Number.isFinite(mult) ? mult : 1));
}

/** XP effectivement gagnée avec le multiplicateur d'événement actif (plafonné ×2). */
export function applyEventXpMultiplier(baseXp: number, now: number = Date.now(), defs: readonly SeasonalEventDef[] = EVENTS_41): number {
  const base = Math.max(0, Math.round(Number.isFinite(baseXp) ? baseXp : 0));
  if (base === 0) return 0;
  return Math.round(base * eventXpMultiplier(now, defs));
}

/** Thème d'ambiance actif (pour le décor CSS et la brume 3D), ou null. */
export function eventThemeAt(now: number = Date.now(), defs: readonly SeasonalEventDef[] = EVENTS_41): SeasonalEventDef['theme'] | null {
  return primaryActive(now, defs)?.def.theme ?? null;
}

function mixColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

/** Brume 3D teintée par l'événement actif (décor et ambiance de salle modifiés). */
export function eventFogFor(
  zone: string,
  baseColor: number,
  baseDensity: number,
  now: number = Date.now(),
  defs: readonly SeasonalEventDef[] = EVENTS_41,
): { color: number; density: number } {
  const active = primaryActive(now, defs);
  if (!active || !EVENT_AMBIANCE_ROOMS.includes(zone)) return { color: baseColor, density: baseDensity };
  return {
    color: mixColor(baseColor, active.def.fog.color, 0.4),
    density: baseDensity + active.def.fog.densityBoost,
  };
}

// ------------------------------------------------------------------ AFFICHAGE
function formatDate(ts: number, lang: 'fr' | 'en', withTime: boolean): string {
  const opts: Intl.DateTimeFormatOptions = withTime
    ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'short', year: 'numeric' };
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'fr-FR', opts).format(new Date(ts));
}

/** Horaires hebdomadaires lisibles d'un événement (jours de fin calculés sur la durée réelle). */
export function eventScheduleText(def: SeasonalEventDef, lang: 'fr' | 'en' = 'fr'): string {
  const s = def.schedule;
  if (s.kind === 'annual') {
    const start = new Date(2026, s.month - 1, s.day);
    const end = new Date(2026, s.month - 1, s.day + s.durationDays - 1);
    const fmt = (d: Date, l: 'fr' | 'en') => new Intl.DateTimeFormat(l === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short' }).format(d);
    return lang === 'en'
      ? `Every year, ${fmt(start, 'en')} to ${fmt(end, 'en')} (${s.durationDays} days)`
      : `Chaque année du ${fmt(start, 'fr')} au ${fmt(end, 'fr')} (${s.durationDays} jours)`;
  }
  if (s.kind === 'weekly') {
    const daysFr = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    const daysEn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const endTotal = s.startHour + s.durationHours;
    const endDayOffset = Math.floor(endTotal / 24);
    const endHour = ((endTotal % 24) + 24) % 24;
    const spansDays = s.durationHours >= 24;
    if (lang === 'en') {
      return spansDays
        ? `Every week: ${daysEn[s.weekday]} ${s.startHour}:00 → ${daysEn[(s.weekday + endDayOffset) % 7]} ${endHour}:00`
        : `Every week: ${daysEn[s.weekday]} ${s.startHour}:00 → ${endHour}:00`;
    }
    return spansDays
      ? `Chaque semaine : ${daysFr[s.weekday]} ${s.startHour} h → ${daysFr[(s.weekday + endDayOffset) % 7]} ${endHour} h`
      : `Chaque semaine : ${daysFr[s.weekday]} ${s.startHour} h → ${endHour} h`;
  }
  return lang === 'en' ? 'Special dates' : 'Dates spéciales';
}

/** Dates lisibles d'une occurrence (« 28 déc. 2026 → 4 janv. 2027 »). */
export function formatEventRange(occ: Pick<EventOccurrence, 'start' | 'end'>, lang: 'fr' | 'en' = 'fr'): string {
  try {
    return `${formatDate(occ.start, lang, false)} → ${formatDate(occ.end - 1, lang, false)}`;
  } catch {
    return '';
  }
}

export function formatEventStart(start: number, lang: 'fr' | 'en' = 'fr'): string {
  try {
    return formatDate(start, lang, true);
  } catch {
    return '';
  }
}

/** Compte à rebours d'événement : jours / heures / minutes / secondes. */
export function formatEventCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (days > 0) return `${days}j ${h}h ${`${m}`.padStart(2, '0')}m`;
  if (h > 0) return `${h}h ${`${m}`.padStart(2, '0')}m ${`${s}`.padStart(2, '0')}s`;
  return `${`${m}`.padStart(2, '0')}:${`${s}`.padStart(2, '0')}`;
}
