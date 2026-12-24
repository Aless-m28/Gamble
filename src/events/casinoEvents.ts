/**
 * Les Soirées du Cercle — moteur d'événements en direct (étape 1 : logique pure).
 *
 * Cycle fixe et calé sur l'horloge locale, en boucle toutes les 2 heures
 * (départ à chaque heure paire : 00:00, 02:00, … 22:00) :
 *   - 00 → 10 min : Happy Hour (au bar)
 *   - 10 → 40 min : pause (30 min)
 *   - 40 → 50 min : Heure du Jackpot
 *   - 50 → 80 min : pause (30 min)
 *   - 80 → 90 min : Défi éclair
 *   - 90 → 120 min : pause (30 min)
 * Les trois événements ne se chevauchent jamais. Une occurrence en cours garde
 * sa clé (`key`) jusqu'à sa fin : quitter puis revenir ne l'interrompt pas.
 *
 * RÈGLE DURE SUR L'ARGENT :
 * Aucun événement ne change le retour (RTP) des jeux de hasard, ni les tables
 * de paiement, ni les cotes, ni les mises. Les bonus d'un événement portent
 * uniquement sur l'XP de carrière et sur des cartes ou objets cosmétiques.
 * Le Happy Hour divise uniquement le prix des boissons par deux. L'Heure du
 * Jackpot verse un bonus en RC sur un jackpot progressif déjà remporté, sans
 * modifier les rouleaux, les probabilités ni le montant normal du jackpot.
 * Le Défi éclair verse sa récompense une seule fois.
 *
 * Module pur : aucun appel à l'horloge système. La date courante (`now`, en
 * millisecondes depuis l'époque) est toujours passée en paramètre ; `Date` ne
 * sert qu'à lire les composantes locales de cette date. Même entrée = même sortie.
 */

export type CasinoEventId = 'happy-hour' | 'jackpot-hour' | 'flash-challenge';

export interface CasinoEventDef {
  id: CasinoEventId;
  name: string;
  icon: string;
  /** Durée de l'événement en minutes. */
  durationMin: number;
  /** Résumé court affiché (français). */
  summary: string;
  /** Lot 25 — nom et résumé en anglais, affichés quand la langue vaut « en ». */
  nameEn: string;
  summaryEn: string;
}

/** Durée d'un événement, en minutes. */
export const EVENT_DURATION_MIN = 10;
/** Pause entre deux événements, en minutes. */
export const BREAK_DURATION_MIN = 30;
/** Durée d'un cycle complet : 3 × (10 min d'événement + 30 min de pause). */
export const CYCLE_DURATION_MIN = 120;

/** Happy Hour : multiplicateur du prix des boissons (moitié prix). */
export const HAPPY_HOUR_DRINK_MULTIPLIER = 0.5;
/** Happy Hour : multiplicateur du bonus d'XP de carrière d'une boisson (doublé). */
export const HAPPY_HOUR_XP_MULTIPLIER = 2;
/** Heure du Jackpot : multiplicateur d'XP de carrière des parties de machines. */
export const JACKPOT_SLOT_XP_MULTIPLIER = 1.5;
/** Heure du Jackpot : bonus en pourcentage versé en plus sur un jackpot progressif remporté. */
export const JACKPOT_HOUR_BONUS_PERCENT = 25;

export const CASINO_EVENTS: readonly CasinoEventDef[] = [
  {
    id: 'happy-hour',
    name: 'Happy Hour',
    nameEn: 'Happy Hour',
    icon: '🍸',
    durationMin: EVENT_DURATION_MIN,
    summary: 'Au bar : boissons à moitié prix et bonus d’XP de carrière doublé.',
    summaryEn: 'At the bar: half-price drinks and double career XP bonus.',
  },
  {
    id: 'jackpot-hour',
    name: 'Heure du Jackpot',
    nameEn: 'Jackpot Hour',
    icon: '🎰',
    durationMin: EVENT_DURATION_MIN,
    summary: 'Le jackpot progressif verse un bonus et les machines rapportent plus d’XP de carrière.',
    summaryEn: 'The progressive jackpot pays a bonus and slots give more career XP.',
  },
  {
    id: 'flash-challenge',
    name: 'Défi éclair',
    nameEn: 'Flash Challenge',
    icon: '⚡',
    durationMin: EVENT_DURATION_MIN,
    summary: 'Un objectif court à remplir en 10 minutes : RC et XP versés une seule fois.',
    summaryEn: 'A short goal to finish in 10 minutes: RC and XP paid once only.',
  },
];

// ------------------------------------------------------------------ DÉFIS ÉCLAIR

export type FlashMetric = 'slotSpins' | 'tableHands' | 'tableWinStreak';

export interface FlashChallengeDef {
  id: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  metric: FlashMetric;
  target: number;
  /** Table visée par le défi (absent pour les machines à sous). */
  tableId?: string;
  reward: { rc: number; xp: number };
}

/**
 * Défis éclair proposés, à tour de rôle selon le cycle de la journée.
 * Récompenses : RC virtuels + XP de carrière, versés une seule fois par défi.
 */
export const FLASH_CHALLENGES: readonly FlashChallengeDef[] = [
  {
    id: 'flash-slots-10',
    title: 'Dix tours, ça tourne',
    titleEn: 'Ten spins, go!',
    description: 'Jouez 10 tours à une machine à sous de la salle des machines.',
    descriptionEn: 'Play 10 spins on a slot machine in the slots room.',
    metric: 'slotSpins',
    target: 10,
    reward: { rc: 120, xp: 80 },
  },
  {
    id: 'flash-war-streak',
    title: 'Trois batailles d’affilée',
    titleEn: 'Three wins in a row',
    description: 'Gagnez 3 mains d’affilée au Casino War (Le Cercle).',
    descriptionEn: 'Win 3 hands in a row at Casino War (Le Cercle).',
    metric: 'tableWinStreak',
    target: 3,
    tableId: 'cercle-casinowar-1',
    reward: { rc: 150, xp: 100 },
  },
  {
    id: 'flash-caribbean-5',
    title: 'Cinq mains au Cercle',
    titleEn: 'Five hands at Le Cercle',
    description: 'Jouez 5 mains de Caribbean Stud (Le Cercle).',
    descriptionEn: 'Play 5 Caribbean Stud hands (Le Cercle).',
    metric: 'tableHands',
    target: 5,
    tableId: 'cercle-caribbeanstud-1',
    reward: { rc: 130, xp: 90 },
  },
  {
    id: 'flash-blackjack-5',
    title: 'La main du croupier',
    titleEn: 'The dealer’s hand',
    description: 'Jouez 5 mains de blackjack à la table 1.',
    descriptionEn: 'Play 5 blackjack hands at table 1.',
    metric: 'tableHands',
    target: 5,
    tableId: 'bj-1',
    reward: { rc: 120, xp: 80 },
  },
];

// ------------------------------------------------------------------ PLANNING

interface EventSlot {
  id: CasinoEventId;
  /** Début dans le cycle, en minutes (0 à 119). */
  startMin: number;
  /** Fin dans le cycle, en minutes (exclue). */
  endMin: number;
}

/** Créneaux d'un cycle de 2 heures. Chaque événement est suivi d'une pause de 30 min. */
export const EVENT_SLOTS: readonly EventSlot[] = [
  { id: 'happy-hour', startMin: 0, endMin: 10 },
  { id: 'jackpot-hour', startMin: 40, endMin: 50 },
  { id: 'flash-challenge', startMin: 80, endMin: 90 },
];

export interface CasinoEventOccurrence {
  event: CasinoEventDef;
  /** Début de l'occurrence (timestamp local, ms). */
  startAt: number;
  /** Fin de l'occurrence (timestamp local, ms, exclue). */
  endsAt: number;
  /** Identifiant unique de l'occurrence (sert de clé au Défi éclair). */
  key: string;
  /** Défi tiré pour cette occurrence (uniquement pour le Défi éclair). */
  challenge?: FlashChallengeDef;
}

export interface CasinoSchedule {
  now: number;
  /** Événement en cours, ou null pendant la pause. */
  active: CasinoEventOccurrence | null;
  /** Prochain événement qui commence (strictement après `now`). */
  next: CasinoEventOccurrence;
  /** Temps avant le début du prochain événement (ms). */
  msUntilNext: number;
  /** Temps avant la fin de l'événement en cours (ms, 0 pendant la pause). */
  msUntilEnd: number;
  /** Fin de la pause en cours (null si un événement est en cours). */
  breakEndsAt: number | null;
  /** Vrai pendant une pause entre deux événements. */
  isBreak: boolean;
}

export function casinoEventDef(id: CasinoEventId): CasinoEventDef {
  return CASINO_EVENTS.find((e) => e.id === id) ?? CASINO_EVENTS[0]!;
}

function two(n: number): string {
  return String(n).padStart(2, '0');
}

/** Horodatage local compact `AAAA-MM-JJTHH:MM`, sans fuseau (heure locale). */
export function localStamp(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** Début du cycle de 2 heures qui contient `now` (heure paire locale). */
function cycleStartFor(now: number): number {
  const d = new Date(now);
  const evenHour = d.getHours() - (d.getHours() % 2);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), evenHour, 0, 0, 0).getTime();
}

/** Début du cycle suivant. */
function nextCycleStart(cycleStart: number): number {
  const d = new Date(cycleStart);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 2, 0, 0, 0).getTime();
}

/** Position dans le cycle, en minutes (0 à 119), lue sur l'horloge locale. */
function cycleOffsetMin(now: number, cycleStart: number): number {
  const d = new Date(now);
  const startHour = new Date(cycleStart).getHours();
  return (
    (d.getHours() - startHour) * 60 +
    d.getMinutes() +
    d.getSeconds() / 60 +
    d.getMilliseconds() / 60_000
  );
}

/** Défi éclair du cycle : rotation déterministe selon l'heure de début (0, 2, … 22 h). */
export function flashChallengeForCycle(cycleStart: number): FlashChallengeDef {
  const hour = new Date(cycleStart).getHours();
  const index = (Math.floor(hour / 2) % FLASH_CHALLENGES.length + FLASH_CHALLENGES.length) % FLASH_CHALLENGES.length;
  return FLASH_CHALLENGES[index] ?? FLASH_CHALLENGES[0]!;
}

function makeOccurrence(cycleStart: number, slot: EventSlot): CasinoEventOccurrence {
  const c = new Date(cycleStart);
  const y = c.getFullYear();
  const m = c.getMonth();
  const day = c.getDate();
  const hour = c.getHours();
  const startAt = new Date(y, m, day, hour, slot.startMin, 0, 0).getTime();
  const endsAt = new Date(y, m, day, hour, slot.startMin + EVENT_DURATION_MIN, 0, 0).getTime();
  const event = casinoEventDef(slot.id);
  const challenge = slot.id === 'flash-challenge' ? flashChallengeForCycle(cycleStart) : undefined;
  const stamp = localStamp(startAt);
  const key = challenge ? `${slot.id}:${challenge.id}:${stamp}` : `${slot.id}:${stamp}`;
  return challenge ? { event, startAt, endsAt, key, challenge } : { event, startAt, endsAt, key };
}

/**
 * Planning des Soirées du Cercle à l'instant `now` : événement actif (ou null
 * pendant la pause), événement suivant, et temps restants.
 */
export function casinoEventAt(now: number): CasinoSchedule {
  const cycleStart = cycleStartFor(now);
  const cycleEnd = nextCycleStart(cycleStart);
  const offset = cycleOffsetMin(now, cycleStart);

  const currentSlot = EVENT_SLOTS.find((s) => offset >= s.startMin && offset < s.endMin) ?? null;
  const active = currentSlot ? makeOccurrence(cycleStart, currentSlot) : null;

  const upcomingSlot = EVENT_SLOTS.find((s) => s.startMin > offset) ?? null;
  const next = upcomingSlot
    ? makeOccurrence(cycleStart, upcomingSlot)
    : makeOccurrence(cycleEnd, EVENT_SLOTS[0]!);

  return {
    now,
    active,
    next,
    msUntilNext: Math.max(0, next.startAt - now),
    msUntilEnd: active ? Math.max(0, active.endsAt - now) : 0,
    breakEndsAt: active ? null : next.startAt,
    isBreak: active === null,
  };
}

/** Occurrence du Défi éclair en cours, ou null. */
export function activeFlashOccurrence(now: number): CasinoEventOccurrence | null {
  const active = casinoEventAt(now).active;
  return active?.event.id === 'flash-challenge' && active.challenge ? active : null;
}

// ------------------------------------------------------------------ EFFETS (XP ET BOISSONS)

export function isHappyHour(now: number): boolean {
  return casinoEventAt(now).active?.event.id === 'happy-hour';
}

export function isJackpotHour(now: number): boolean {
  return casinoEventAt(now).active?.event.id === 'jackpot-hour';
}

/**
 * Prix d'une boisson au bar à l'instant `now`. Pendant le Happy Hour, le prix
 * est divisé par deux (arrondi au RC le plus proche, minimum 1 RC). Aucun autre
 * changement : ni les effets, ni les règles, ni le solde.
 */
export function drinkPriceAt(basePrice: number, now: number): number {
  if (!Number.isFinite(basePrice) || basePrice <= 0) return 0;
  if (!isHappyHour(now)) return Math.round(basePrice);
  return Math.max(1, Math.round(basePrice * HAPPY_HOUR_DRINK_MULTIPLIER));
}

export type CareerXpSource = 'slots' | 'bar' | 'other';

/**
 * Multiplicateur d'XP de carrière selon la source et l'événement en cours :
 * - Happy Hour : le bonus d'XP de carrière d'une boisson du bar est doublé (×2).
 * - Heure du Jackpot : une partie de machine à sous rapporte plus d'XP (×1,5).
 * - Sinon : ×1. Les tables de paiement et le RTP ne changent jamais.
 */
export function careerXpMultiplierAt(source: CareerXpSource, now: number): number {
  const active = casinoEventAt(now).active?.event.id ?? null;
  if (source === 'bar' && active === 'happy-hour') return HAPPY_HOUR_XP_MULTIPLIER;
  if (source === 'slots' && active === 'jackpot-hour') return JACKPOT_SLOT_XP_MULTIPLIER;
  return 1;
}

/** Applique le multiplicateur d'XP de carrière de l'événement en cours. */
export function applyCareerXpBonus(baseXp: number, source: CareerXpSource, now: number): number {
  if (!Number.isFinite(baseXp) || baseXp <= 0) return 0;
  return Math.round(baseXp * careerXpMultiplierAt(source, now));
}

/**
 * Bonus en RC versé sur un jackpot progressif remporté pendant l'Heure du
 * Jackpot (25 % du montant gagné). Hors de cette heure : 0. Le jackpot normal
 * et les probabilités des machines ne changent pas.
 */
export function jackpotHourBonus(jackpotWon: number, now: number): number {
  if (!Number.isFinite(jackpotWon) || jackpotWon <= 0) return 0;
  if (!isJackpotHour(now)) return 0;
  return Math.round((jackpotWon * JACKPOT_HOUR_BONUS_PERCENT) / 100);
}

// ------------------------------------------------------------------ ÉTAT DU DÉFI ÉCLAIR

/** Clé de sauvegarde, sur la même convention que le reste du jeu (`royale-casino:v2:*`). */
export const CASINO_EVENTS_STORAGE_KEY = 'royale-casino:v2:casino-events';

/** Stockage minimal (localStorage ou double mémoire pour les tests). */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface FlashChallengeState {
  /** Clé de l'occurrence suivie (ou de la dernière suivie). */
  key: string | null;
  challengeId: string | null;
  /** Début du défi (timestamp passé en paramètre). */
  startedAt: number | null;
  /** Progression vers l'objectif (0 à target). */
  progress: number;
  /** Série courante pour les défis de type `tableWinStreak`. */
  streak: number;
  /** Objectif atteint. */
  completed: boolean;
  completedAt: number | null;
  /** Récompense reçue. */
  rewarded: boolean;
  rewardedAt: number | null;
  /** Clés des défis déjà payés : un même défi ne paie qu'une fois. */
  paidKeys: string[];
  /** Identifiants des mains ou tours déjà comptés : une même action ne compte qu'une fois. */
  countedIds: string[];
}

const PAID_KEYS_LIMIT = 64;
const COUNTED_IDS_LIMIT = 32;

export function emptyFlashState(): FlashChallengeState {
  return {
    key: null,
    challengeId: null,
    startedAt: null,
    progress: 0,
    streak: 0,
    completed: false,
    completedAt: null,
    rewarded: false,
    rewardedAt: null,
    paidKeys: [],
    countedIds: [],
  };
}

function readInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

function readTime(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function readString(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 ? v : null;
}

/** Valide et normalise une sauvegarde brute de l'état du Défi éclair. */
export function sanitizeFlashState(raw: unknown): FlashChallengeState {
  if (!raw || typeof raw !== 'object') return emptyFlashState();
  const d = raw as Record<string, unknown>;
  const key = readString(d.key);
  if (!key) return emptyFlashState();
  const paidKeys = Array.isArray(d.paidKeys)
    ? d.paidKeys.filter((k): k is string => typeof k === 'string' && k.length > 0).slice(-PAID_KEYS_LIMIT)
    : [];
  const countedIds = Array.isArray(d.countedIds)
    ? d.countedIds.filter((k): k is string => typeof k === 'string' && k.length > 0).slice(-COUNTED_IDS_LIMIT)
    : [];
  const rewarded = d.rewarded === true || paidKeys.includes(key);
  const completed = d.completed === true || rewarded;
  return {
    key,
    challengeId: readString(d.challengeId),
    startedAt: readTime(d.startedAt),
    progress: readInt(d.progress),
    streak: readInt(d.streak),
    completed,
    completedAt: readTime(d.completedAt),
    rewarded,
    rewardedAt: readTime(d.rewardedAt),
    paidKeys,
    countedIds,
  };
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Charge l'état du Défi éclair depuis la sauvegarde (état vide si absente ou invalide). */
export function loadFlashState(storage: StorageLike | null = defaultStorage()): FlashChallengeState {
  try {
    const raw = storage?.getItem(CASINO_EVENTS_STORAGE_KEY);
    if (!raw) return emptyFlashState();
    return sanitizeFlashState(JSON.parse(raw) as unknown);
  } catch {
    return emptyFlashState();
  }
}

/** Écrit l'état du Défi éclair dans la sauvegarde. */
export function saveFlashState(
  state: FlashChallengeState,
  storage: StorageLike | null = defaultStorage(),
): void {
  try {
    storage?.setItem(CASINO_EVENTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* stockage indisponible */
  }
}

/**
 * Ouvre le défi de l'occurrence donnée (ou le reprend si c'est déjà la même
 * clé : quitter et revenir ne remet pas la progression à zéro). Un défi déjà
 * payé reste marqué terminé et payé.
 */
export function startFlashChallenge(
  state: FlashChallengeState,
  occurrence: CasinoEventOccurrence,
  now: number,
): FlashChallengeState {
  const challenge = occurrence.challenge;
  if (occurrence.event.id !== 'flash-challenge' || !challenge) return state;
  if (state.key === occurrence.key) return state;
  const alreadyPaid = state.paidKeys.includes(occurrence.key);
  return {
    ...state,
    key: occurrence.key,
    challengeId: challenge.id,
    startedAt: now,
    progress: 0,
    streak: 0,
    completed: alreadyPaid,
    completedAt: alreadyPaid ? now : null,
    rewarded: alreadyPaid,
    rewardedAt: alreadyPaid ? now : null,
    countedIds: [],
  };
}

export type FlashOutcome =
  | { kind: 'count'; amount?: number }
  | { kind: 'win' }
  | { kind: 'loss' };

/**
 * Applique un résultat de jeu au défi de l'occurrence donnée :
 * - `count` : +1 (ou `amount`) pour les objectifs de volume ;
 * - `win` / `loss` : série gagnante (une perte remet la série à zéro).
 * Ne fait rien si l'occurrence ne correspond pas au défi suivi, s'il est terminé,
 * ou si `sourceId` désigne une action déjà comptée (une main rejouée ne compte pas deux fois).
 */
export function recordFlashOutcome(
  state: FlashChallengeState,
  occurrence: CasinoEventOccurrence,
  outcome: FlashOutcome,
  now: number,
  sourceId?: string,
): FlashChallengeState {
  const challenge = occurrence.challenge;
  if (occurrence.event.id !== 'flash-challenge' || !challenge) return state;
  if (state.key !== occurrence.key || state.completed) return state;
  if (sourceId && state.countedIds.includes(sourceId)) return state;

  let progress = state.progress;
  let streak = state.streak;

  if (challenge.metric === 'tableWinStreak') {
    if (outcome.kind === 'win') {
      streak += 1;
      progress = Math.max(progress, streak);
    } else if (outcome.kind === 'loss') {
      streak = 0;
    } else {
      return state;
    }
  } else {
    if (outcome.kind !== 'count') return state;
    const amount = outcome.amount ?? 1;
    if (!Number.isFinite(amount) || amount <= 0) return state;
    progress += Math.floor(amount);
  }

  progress = Math.min(challenge.target, Math.max(0, progress));
  const completed = progress >= challenge.target;
  const countedIds = sourceId
    ? [...state.countedIds, sourceId].slice(-COUNTED_IDS_LIMIT)
    : state.countedIds;
  return {
    ...state,
    progress,
    streak,
    completed,
    completedAt: completed ? (state.completedAt ?? now) : null,
    countedIds,
  };
}

export type FlashClaimReason = 'not-active' | 'not-completed' | 'already-rewarded';

export interface FlashClaimResult {
  ok: boolean;
  rc: number;
  xp: number;
  reason?: FlashClaimReason;
  state: FlashChallengeState;
}

/**
 * Réclame la récompense du défi de l'occurrence donnée. Ne paie que si :
 * le défi suivi est bien cette occurrence, l'objectif est terminé, et la clé
 * n'a jamais été payée. Un même défi ne paie donc qu'une fois, même après un
 * rechargement de page. Aucun solde n'est touché ici : le montant est renvoyé
 * à l'appelant, qui créditera RC et XP à une étape ultérieure.
 */
export function claimFlashReward(
  state: FlashChallengeState,
  occurrence: CasinoEventOccurrence,
  now: number,
): FlashClaimResult {
  const challenge = occurrence.challenge;
  if (occurrence.event.id !== 'flash-challenge' || !challenge) {
    return { ok: false, rc: 0, xp: 0, reason: 'not-active', state };
  }
  if (state.key !== occurrence.key) {
    return { ok: false, rc: 0, xp: 0, reason: 'not-active', state };
  }
  if (state.paidKeys.includes(occurrence.key) || state.rewarded) {
    return { ok: false, rc: 0, xp: 0, reason: 'already-rewarded', state };
  }
  if (!state.completed) {
    return { ok: false, rc: 0, xp: 0, reason: 'not-completed', state };
  }
  const paidKeys = [...state.paidKeys, occurrence.key].slice(-PAID_KEYS_LIMIT);
  return {
    ok: true,
    rc: challenge.reward.rc,
    xp: challenge.reward.xp,
    state: { ...state, rewarded: true, rewardedAt: now, paidKeys },
  };
}
