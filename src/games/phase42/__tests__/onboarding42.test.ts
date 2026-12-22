import { describe, expect, it } from 'vitest';
import {
  LEGACY_PROFILE_KEY,
  ONBOARDING42_STORAGE_KEY,
  ONBOARDING42_TUTORIAL_STEPS,
  STARTER_ROOMS,
  completeWelcome,
  defaultOnboarding42,
  isValidOnboardingName,
  loadOnboarding42,
  nextTutorialStep,
  restartTutorial,
  sanitizeOnboarding42,
  sanitizeOnboardingName,
  saveOnboarding42,
  shouldShowTutorial,
  shouldShowWelcome,
  skipOnboarding,
  skipTutorial,
  tutorialStepAt,
  type Onboarding42State,
  type StorageLike,
} from '../onboarding42';

function memStorage(initial: Record<string, string> = {}): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe('phase42 — onboarding, assainissement', () => {
  it('assainit le nom (caractères de contrôle, longueur, repli)', () => {
    expect(sanitizeOnboardingName('  Alice  ')).toBe('Alice');
    expect(sanitizeOnboardingName('A\u0000l\u0007ice')).toBe('Alice');
    expect(sanitizeOnboardingName('x')).toBe('Joueur');
    expect(sanitizeOnboardingName('')).toBe('Joueur');
    expect(sanitizeOnboardingName('nom beaucoup trop long pour un joueur')).toBe('nom beaucoup tro');
    expect(sanitizeOnboardingName('Élodie 75')).toBe('Élodie 75');
    expect(sanitizeOnboardingName(42)).toBe('Joueur');
    expect(sanitizeOnboardingName('a'.repeat(40))).toBe('a'.repeat(16));
  });

  it('valide les noms comme le profil (2 à 16 caractères)', () => {
    expect(isValidOnboardingName('Joueur')).toBe(true);
    expect(isValidOnboardingName('Jean-Luc .75')).toBe(true);
    expect(isValidOnboardingName('A')).toBe(false);
    expect(isValidOnboardingName('Léa Élise')).toBe(true);
    expect(isValidOnboardingName('x'.repeat(17))).toBe(false);
    expect(isValidOnboardingName('bad<script>')).toBe(false);
  });

  it('assainit un état complet (salle inconnue, étape hors bornes, drapeaux)', () => {
    const s = sanitizeOnboarding42({
      version: 99,
      done: 'oui',
      name: 'Léa',
      starterRoom: 'inconnue',
      tutorialDone: 1,
      skipped: true,
      tutorialStep: 999,
    });
    expect(s).toEqual({
      version: 1,
      done: false,
      name: 'Léa',
      starterRoom: 'hall',
      tutorialDone: false,
      skipped: true,
      tutorialStep: ONBOARDING42_TUTORIAL_STEPS.length - 1,
    });
    expect(sanitizeOnboarding42(null)).toEqual(defaultOnboarding42());
    for (const room of STARTER_ROOMS) {
      expect(sanitizeOnboarding42({ starterRoom: room }).starterRoom).toBe(room);
    }
  });
});

describe('phase42 — premier lancement', () => {
  it('clé absente + profil absent : accueil visible, tutoriel masqué', () => {
    const st = loadOnboarding42(memStorage());
    expect(st.done).toBe(false);
    expect(shouldShowWelcome(st)).toBe(true);
    expect(shouldShowTutorial(st)).toBe(false);
  });

  it('stockage indisponible : accueil par défaut, jamais bloquant', () => {
    const st = loadOnboarding42(null);
    expect(st).toEqual(defaultOnboarding42());
    expect(() => saveOnboarding42(null, st)).not.toThrow();
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('refusé');
      },
      setItem: () => {
        throw new Error('refusé');
      },
    };
    expect(loadOnboarding42(broken)).toEqual(defaultOnboarding42());
    expect(() => saveOnboarding42(broken, st)).not.toThrow();
  });

  it('joueur existant (profil présent, pas de clé onboarding) : pas d’accueil ni de tutoriel', () => {
    const st = loadOnboarding42(memStorage({ [LEGACY_PROFILE_KEY]: '{"name":"Ancien"}' }));
    expect(st.done).toBe(true);
    expect(st.tutorialDone).toBe(true);
    expect(shouldShowWelcome(st)).toBe(false);
    expect(shouldShowTutorial(st)).toBe(false);
  });

  it('clé onboarding existante prioritaire sur le profil, JSON invalide → accueil', () => {
    const saved: Onboarding42State = { ...defaultOnboarding42(), done: true, name: 'Nina', starterRoom: 'poker', tutorialDone: false };
    const st = memStorage({ [LEGACY_PROFILE_KEY]: '{}', [ONBOARDING42_STORAGE_KEY]: JSON.stringify(saved) });
    const loaded = loadOnboarding42(st);
    expect(loaded.name).toBe('Nina');
    expect(loaded.starterRoom).toBe('poker');
    expect(shouldShowTutorial(loaded)).toBe(true);
    expect(loadOnboarding42(memStorage({ [ONBOARDING42_STORAGE_KEY]: '{oops' }))).toEqual(defaultOnboarding42());
  });

  it('completeWelcome enregistre nom et salle, puis sauvegarde et recharge', () => {
    const st = memStorage();
    const after = completeWelcome(defaultOnboarding42(), { name: '  Marion  ', room: 'roulette' });
    expect(after).toMatchObject({ done: true, name: 'Marion', starterRoom: 'roulette', tutorialDone: false, skipped: false, tutorialStep: 0 });
    expect(shouldShowWelcome(after)).toBe(false);
    expect(shouldShowTutorial(after)).toBe(true);
    saveOnboarding42(st, after);
    expect(JSON.parse(st.getItem(ONBOARDING42_STORAGE_KEY)!).name).toBe('Marion');
    expect(loadOnboarding42(st)).toEqual(after);
  });

  it('passer l’accueil : tout est marqué fait et sauté, salle hall', () => {
    const after = skipOnboarding(completeWelcome(defaultOnboarding42(), { name: 'Zoé', room: 'blackjack' }));
    expect(after).toMatchObject({ done: true, starterRoom: 'hall', tutorialDone: true, skipped: true });
    expect(shouldShowWelcome(after)).toBe(false);
    expect(shouldShowTutorial(after)).toBe(false);
  });
});

describe('phase42 — tutoriel court', () => {
  it('progresse sur 5 étapes puis se termine, avec persistance', () => {
    const st = memStorage();
    let s = completeWelcome(defaultOnboarding42(), { name: 'Hugo', room: 'slots' });
    expect(ONBOARDING42_TUTORIAL_STEPS).toHaveLength(5);
    expect(tutorialStepAt(0).id).toBe('move');
    expect(tutorialStepAt(4).id).toBe('cashout');
    for (let i = 0; i < 4; i++) {
      s = nextTutorialStep(s);
      expect(s.tutorialDone).toBe(false);
      expect(s.tutorialStep).toBe(i + 1);
    }
    s = nextTutorialStep(s);
    expect(s.tutorialDone).toBe(true);
    expect(nextTutorialStep(s)).toEqual(s);
    saveOnboarding42(st, s);
    expect(loadOnboarding42(st).tutorialDone).toBe(true);
    expect(shouldShowTutorial(loadOnboarding42(st))).toBe(false);
  });

  it('passer le tutoriel puis le relancer', () => {
    let s = completeWelcome(defaultOnboarding42(), { name: 'Inès', room: 'hall' });
    s = nextTutorialStep(s);
    const skipped = skipTutorial(s);
    expect(skipped).toMatchObject({ tutorialDone: true, skipped: true, done: true });
    expect(shouldShowTutorial(skipped)).toBe(false);
    const restarted = restartTutorial(skipped);
    expect(restarted).toMatchObject({ tutorialDone: false, skipped: false, tutorialStep: 0, done: true });
    expect(shouldShowTutorial(restarted)).toBe(true);
  });
});
