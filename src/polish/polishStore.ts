import { create } from 'zustand';
import { browserStorage, type StorageLike } from '../economy/walletPersistence';
import { useDemoLedger } from '../economy/demoLedger';
import {
  boardEntriesForDemo, defaultDemo, defaultTutorial, DEMO_STORAGE_KEY, demoCredit, demoDebit, detectLanguage, normalizeFontSize,
  normalizeLang, normalizePerfMode, POLISH_STORAGE_KEY, sanitizeDemo, sanitizeTutorial, tutorialNext, tutorialPrev, tutorialRestart,
  type DemoState, type FontSize, type Lang, type MotionPref, type PerfMode, type TutorialState,
} from './polish';

export interface PolishPersisted {
  lang: Lang;
  langChosen: boolean;
  fontSize: FontSize;
  motion: MotionPref;
  perfMode: PerfMode;
  tutorial: TutorialState;
  demo: DemoState;
}

export function defaultPolish(navLang?: string): PolishPersisted {
  // Lot 24 — le français est la langue par défaut, quelle que soit la langue du navigateur.
  // La bascule FR/EN reste explicite (bouton) et mémorisée sur l'appareil.
  void navLang;
  void detectLanguage;
  return {
    lang: 'fr', langChosen: false, fontSize: 'normal', motion: 'auto', perfMode: 'auto',
    tutorial: defaultTutorial(), demo: defaultDemo(),
  };
}
export function sanitizePolish(raw: unknown, navLang?: string): PolishPersisted {
  const base = defaultPolish(navLang);
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const lang = normalizeLang(d.lang);
  const langChosen = d.langChosen === true && lang !== null;
  return {
    // Un choix explicite de l'utilisateur est respecté ; sinon, français par défaut
    // (même si l'ancien réglage automatique avait enregistré l'anglais du navigateur).
    lang: langChosen ? (lang as Lang) : base.lang,
    langChosen,
    fontSize: normalizeFontSize(d.fontSize),
    motion: d.motion === 'reduce' ? 'reduce' : 'auto',
    perfMode: normalizePerfMode(d.perfMode),
    tutorial: sanitizeTutorial(d.tutorial),
    demo: sanitizeDemo(d.demo),
  };
}
export function loadPolish(storage: StorageLike | null, navLang?: string): PolishPersisted {
  try {
    const raw = storage?.getItem(POLISH_STORAGE_KEY);
    return raw ? sanitizePolish(JSON.parse(raw), navLang) : defaultPolish(navLang);
  } catch { return defaultPolish(navLang); }
}
export function savePolish(storage: StorageLike | null, p: PolishPersisted): void {
  try { storage?.setItem(POLISH_STORAGE_KEY, JSON.stringify(p)); } catch { /* stockage indisponible */ }
  try { storage?.setItem(DEMO_STORAGE_KEY, JSON.stringify(p.demo)); } catch { /* stockage indisponible */ }
}

/** Applique les préférences au document (langue, taille de police, mouvement, palier de perf). */
export function applyPolishDocument(p: Pick<PolishPersisted, 'lang' | 'fontSize' | 'motion' | 'perfMode'>): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = p.lang;
  root.dataset.font = p.fontSize;
  root.dataset.motion = p.motion;
  root.dataset.perf = p.perfMode;
}

export interface PolishState extends PolishPersisted {
  setLang: (lang: Lang) => void;
  setFontSize: (size: FontSize) => void;
  setMotion: (motion: MotionPref) => void;
  setPerfMode: (mode: PerfMode) => void;
  tutorialNext: () => void;
  tutorialPrev: () => void;
  tutorialSkip: () => void;
  tutorialRestart: () => void;
  enterDemo: () => void;
  leaveDemo: () => void;
  demoDebit: (amount: number) => boolean;
  demoCredit: (amount: number) => void;
  demoReset: () => void;
  boardEntries: <T extends { name: string }>(entries: readonly T[], playerName: string) => T[];
}

const storage = browserStorage();
const navLang = typeof navigator !== 'undefined' ? navigator.language : 'fr';
const initial = loadPolish(storage, navLang);
if (typeof window !== 'undefined') {
  applyPolishDocument(initial);
  try { document.documentElement.dataset.reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? '1' : '0'; } catch { /* ignore */ }
}

export const usePolish = create<PolishState>((set, get) => {
  const persist = (patch: Partial<PolishPersisted>) => {
    set(patch as Partial<PolishState>);
    const s = get();
    const out: PolishPersisted = { lang: s.lang, langChosen: s.langChosen, fontSize: s.fontSize, motion: s.motion, perfMode: s.perfMode, tutorial: s.tutorial, demo: s.demo };
    savePolish(storage, out);
    applyPolishDocument(out);
  };
  return {
    ...initial,
    setLang: (lang) => persist({ lang, langChosen: true }),
    setFontSize: (fontSize) => persist({ fontSize }),
    setMotion: (motion) => persist({ motion }),
    setPerfMode: (perfMode) => persist({ perfMode }),
    tutorialNext: () => persist({ tutorial: tutorialNext(get().tutorial) }),
    tutorialPrev: () => persist({ tutorial: tutorialPrev(get().tutorial) }),
    tutorialSkip: () => persist({ tutorial: { ...get().tutorial, done: true } }),
    tutorialRestart: () => persist({ tutorial: tutorialRestart(get().tutorial) }),
    enterDemo: () => persist({ demo: { ...get().demo, active: true } }),
    leaveDemo: () => persist({ demo: { ...get().demo, active: false } }),
    demoDebit: (amount) => {
      const res = demoDebit(get().demo, amount);
      if (res.ok) persist({ demo: res.state });
      return res.ok;
    },
    demoCredit: (amount) => persist({ demo: demoCredit(get().demo, Math.max(0, Math.round(amount))) }),
    demoReset: () => {
      useDemoLedger.getState().reset();
      persist({ demo: { ...defaultDemo(), active: get().demo.active } });
    },
    boardEntries: (entries, playerName) => boardEntriesForDemo(entries, playerName, get().demo.active),
  };
});
