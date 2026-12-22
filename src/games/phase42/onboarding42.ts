/**
 * Phase 42 — premier lancement et tutoriel court (logique pure, testable).
 * L'accueil n'apparaît qu'une fois, pour un nouveau joueur (aucune sauvegarde
 * d'onboarding ni de profil). Un joueur existant passe directement en jeu.
 */

export const ONBOARDING42_STORAGE_KEY = 'royale-casino:v2:onboarding42';
/** Clé du profil réel : sert uniquement à détecter un joueur déjà installé. */
export const LEGACY_PROFILE_KEY = 'royale-casino:v2:profile';

export const STARTER_ROOMS = ['hall', 'slots', 'poker', 'blackjack', 'roulette'] as const;
export type StarterRoom = (typeof STARTER_ROOMS)[number];

export interface Onboarding42State {
  version: 1;
  /** Accueil (nom + salle de départ) déjà validé ou sauté. */
  done: boolean;
  name: string;
  starterRoom: StarterRoom;
  /** Les 5 étapes du tutoriel court sont terminées ou passées. */
  tutorialDone: boolean;
  skipped: boolean;
  tutorialStep: number;
}

export interface StarterRoomDef {
  id: StarterRoom;
  icon: string;
  fr: string;
  en: string;
  hintFr: string;
  hintEn: string;
}

export const STARTER_ROOM_DEFS: readonly StarterRoomDef[] = [
  { id: 'hall', icon: '🏛️', fr: 'Hall principal', en: 'Main hall', hintFr: 'Le cœur du casino et son accueil', hintEn: 'The casino heart and its reception' },
  { id: 'slots', icon: '🎰', fr: 'Machines à sous', en: 'Slot machines', hintFr: 'Dizaines de machines et jackpots', hintEn: 'Dozens of machines and jackpots' },
  { id: 'poker', icon: '♠️', fr: 'Salle de poker', en: 'Poker room', hintFr: 'Texas Hold’em contre l’IA', hintEn: 'Texas Hold’em against AI' },
  { id: 'blackjack', icon: '🃏', fr: 'Blackjack', en: 'Blackjack', hintFr: 'Approchez-vous de 21', hintEn: 'Get close to 21' },
  { id: 'roulette', icon: '🎡', fr: 'Roulette', en: 'Roulette', hintFr: 'Rouge, noir ou numéro plein', hintEn: 'Red, black or straight number' },
];

export interface OnboardingTutorialStep {
  id: string;
  icon: string;
  title: { fr: string; en: string };
  body: { fr: string; en: string };
}

/** Les 5 gestes essentiels, en une phrase chacun. */
export const ONBOARDING42_TUTORIAL_STEPS: readonly OnboardingTutorialStep[] = [
  {
    id: 'move',
    icon: '🕹️',
    title: { fr: 'Marcher dans le casino', en: 'Walk around the casino' },
    body: {
      fr: 'PC : ZQSD ou WASD pour avancer, souris pour regarder. Mobile : joystick à gauche, glisser à droite pour tourner la vue.',
      en: 'PC: WASD or arrow keys to move, mouse to look around. Mobile: left joystick, drag on the right to turn the view.',
    },
  },
  {
    id: 'travel',
    icon: '🧭',
    title: { fr: 'Ouvrir le voyage rapide', en: 'Open fast travel' },
    body: {
      fr: 'Touche T (ou le bouton 🧭 / Plan du casino) pour sauter directement dans n’importe quelle salle.',
      en: 'Press T (or the 🧭 button / Casino map) to jump straight into any room.',
    },
  },
  {
    id: 'sit',
    icon: '🪑',
    title: { fr: 'S’asseoir à une table', en: 'Sit at a table' },
    body: {
      fr: 'Approchez-vous d’une table ou d’une machine : le prompt s’affiche. Appuyez sur E (PC) ou touchez « Interagir » (mobile).',
      en: 'Walk up to a table or machine: the prompt appears. Press E (PC) or tap “Interact” (mobile).',
    },
  },
  {
    id: 'bet',
    icon: '🎯',
    title: { fr: 'Miser des Royal Chips', en: 'Bet Royal Chips' },
    body: {
      fr: 'Choisissez un jeton, posez votre mise puis validez (Pariez / Tourner). Tout est en RC virtuels : aucune valeur réelle.',
      en: 'Pick a chip, place your bet then confirm (Bet / Spin). Everything uses virtual RC: no real value.',
    },
  },
  {
    id: 'cashout',
    icon: '💰',
    title: { fr: 'Quitter en encaissant', en: 'Leave and cash out' },
    body: {
      fr: 'Bouton Quitter ou Hall : les gains sont crédités sur votre solde et vous revenez au hall. Bonne chance au Royale !',
      en: 'Use Leave or Hall: winnings are credited to your balance and you return to the hall. Good luck at the Royale!',
    },
  },
];

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const NAME_RE = /^[\p{L}\p{N} _.-]{2,16}$/u;

/** Assainit un nom : retire les caractères de contrôle et hors pseudo, 2 à 16 caractères. */
export function sanitizeOnboardingName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Joueur';
  const clean = raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 16);
  return NAME_RE.test(clean) ? clean : 'Joueur';
}

export function isValidOnboardingName(raw: string): boolean {
  return NAME_RE.test(raw.trim().slice(0, 16)) && raw.trim().length >= 2 && raw.trim().length <= 16;
}

export function normalizeStarterRoom(raw: unknown): StarterRoom {
  return typeof raw === 'string' && (STARTER_ROOMS as readonly string[]).includes(raw) ? (raw as StarterRoom) : 'hall';
}

export function defaultOnboarding42(): Onboarding42State {
  return {
    version: 1,
    done: false,
    name: 'Joueur',
    starterRoom: 'hall',
    tutorialDone: false,
    skipped: false,
    tutorialStep: 0,
  };
}

export function sanitizeOnboarding42(raw: unknown): Onboarding42State {
  const base = defaultOnboarding42();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const maxStep = ONBOARDING42_TUTORIAL_STEPS.length - 1;
  const step = typeof d.tutorialStep === 'number' && Number.isFinite(d.tutorialStep)
    ? Math.max(0, Math.min(maxStep, Math.floor(d.tutorialStep)))
    : 0;
  return {
    version: 1,
    done: d.done === true,
    name: sanitizeOnboardingName(d.name),
    starterRoom: normalizeStarterRoom(d.starterRoom),
    tutorialDone: d.tutorialDone === true,
    skipped: d.skipped === true,
    tutorialStep: step,
  };
}

/**
 * Charge l'état d'onboarding. Première visite (aucune clé onboarding ET aucun
 * profil) → accueil à afficher. Joueur existant (profil présent) → tout est
 * considéré comme fait pour ne pas ralentir sa reprise.
 */
export function loadOnboarding42(storage: StorageLike | null, rawOverride?: string | null): Onboarding42State {
  try {
    const raw = rawOverride !== undefined ? rawOverride : storage?.getItem(ONBOARDING42_STORAGE_KEY) ?? null;
    if (raw) return sanitizeOnboarding42(JSON.parse(raw));
    const hasLegacyProfile = (() => {
      try {
        return !!storage?.getItem(LEGACY_PROFILE_KEY);
      } catch {
        return false;
      }
    })();
    if (hasLegacyProfile) return { ...defaultOnboarding42(), done: true, tutorialDone: true, skipped: true, tutorialStep: ONBOARDING42_TUTORIAL_STEPS.length - 1 };
    return defaultOnboarding42();
  } catch {
    // Stockage illisible : on revient à un état sûr, jamais bloquant.
    return defaultOnboarding42();
  }
}

export function saveOnboarding42(storage: StorageLike | null, state: Onboarding42State): void {
  try {
    storage?.setItem(ONBOARDING42_STORAGE_KEY, JSON.stringify(sanitizeOnboarding42(state)));
  } catch {
    /* stockage indisponible ou plein : l'état reste en mémoire */
  }
}

export function shouldShowWelcome(s: Onboarding42State): boolean {
  return !s.done;
}

export function shouldShowTutorial(s: Onboarding42State): boolean {
  return s.done && !s.tutorialDone;
}

/** Valide l'accueil : nom assaini, salle de départ, tutoriel prêt à démarrer. */
export function completeWelcome(s: Onboarding42State, input: { name?: string; room?: string }): Onboarding42State {
  return {
    ...s,
    done: true,
    name: sanitizeOnboardingName(input.name),
    starterRoom: normalizeStarterRoom(input.room),
    tutorialDone: false,
    skipped: false,
    tutorialStep: 0,
  };
}

/** « Passer et jouer tout de suite » : accueil et tutoriel sautés, salle hall. */
export function skipOnboarding(s: Onboarding42State): Onboarding42State {
  return {
    ...s,
    done: true,
    starterRoom: 'hall',
    tutorialDone: true,
    skipped: true,
    tutorialStep: ONBOARDING42_TUTORIAL_STEPS.length - 1,
  };
}

export function nextTutorialStep(s: Onboarding42State): Onboarding42State {
  if (s.tutorialDone) return s;
  const last = ONBOARDING42_TUTORIAL_STEPS.length - 1;
  if (s.tutorialStep >= last) return { ...s, tutorialStep: last, tutorialDone: true };
  return { ...s, tutorialStep: s.tutorialStep + 1 };
}

export function skipTutorial(s: Onboarding42State): Onboarding42State {
  return { ...s, tutorialDone: true, skipped: true, tutorialStep: ONBOARDING42_TUTORIAL_STEPS.length - 1 };
}

export function restartTutorial(s: Onboarding42State): Onboarding42State {
  return { ...s, tutorialDone: false, skipped: false, tutorialStep: 0 };
}

export function tutorialStepAt(step: number): OnboardingTutorialStep {
  const last = ONBOARDING42_TUTORIAL_STEPS.length - 1;
  const idx = Math.max(0, Math.min(last, Math.floor(Number.isFinite(step) ? step : 0)));
  return ONBOARDING42_TUTORIAL_STEPS[idx]!;
}
