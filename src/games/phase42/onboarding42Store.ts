import { create } from 'zustand';
import { browserStorage } from '../../economy/walletPersistence';
import {
  completeWelcome,
  loadOnboarding42,
  nextTutorialStep,
  restartTutorial,
  saveOnboarding42,
  shouldShowTutorial,
  shouldShowWelcome,
  skipOnboarding,
  skipTutorial,
  type Onboarding42State,
} from './onboarding42';

export type { Onboarding42State, StarterRoom } from './onboarding42';

export interface Onboarding42Store extends Onboarding42State {
  completeWelcome: (input: { name?: string; room?: string }) => void;
  skipOnboarding: () => void;
  nextTutorial: () => void;
  skipTutorial: () => void;
  restartTutorial: () => void;
}

function storage() {
  try {
    return browserStorage();
  } catch {
    return null;
  }
}

const initial = loadOnboarding42(storage());

export const useOnboarding42Store = create<Onboarding42Store>((set, get) => {
  const persist = (next: Onboarding42State) => {
    set(next);
    saveOnboarding42(storage(), next);
  };
  const snapshot = (): Onboarding42State => {
    const s = get();
    return {
      version: 1,
      done: s.done,
      name: s.name,
      starterRoom: s.starterRoom,
      tutorialDone: s.tutorialDone,
      skipped: s.skipped,
      tutorialStep: s.tutorialStep,
    };
  };
  return {
    ...initial,
    completeWelcome: (input) => persist(completeWelcome(snapshot(), input)),
    skipOnboarding: () => persist(skipOnboarding(snapshot())),
    nextTutorial: () => persist(nextTutorialStep(snapshot())),
    skipTutorial: () => persist(skipTutorial(snapshot())),
    restartTutorial: () => persist(restartTutorial(snapshot())),
  };
});

/** Helpers pratiques pour l'interface. */
export function onboardingWelcomeVisible(s: Onboarding42State = useOnboarding42Store.getState()): boolean {
  return shouldShowWelcome(s);
}

export function onboardingTutorialVisible(s: Onboarding42State = useOnboarding42Store.getState()): boolean {
  return shouldShowTutorial(s);
}
