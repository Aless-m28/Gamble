/**
 * Phase 14 — Stores des deux nouveaux jeux du Salon Astral :
 *  - Cascade Astrale 243 (machine astral_cascade_slot) ;
 *  - Tour de bonus Astral (roue astral_bonus_wheel).
 * Les gains sont crédités dans le portefeuille unifié (useWallet) et chaque jeu
 * garde son propre journal persisté (localStorage) et son historique de gains.
 * Tout fonctionne en solo local, en monnaie virtuelle uniquement (mode démo géré).
 */
import { create } from 'zustand';
import { audio } from '../../audio';
import { browserStorage } from '../../economy/walletPersistence';
import { useWallet } from '../../economy/walletStore';
import { useMeta } from '../meta/metaStore';
import { usePolish } from '../../polish/polishStore';
import { useSessionStore } from '../../economy/session';
import { useProfile } from '../../progression/profileStore';
import { useCareerStore } from '../phase20/careerStore';
import { describeAstralCascade, playAstralCascade } from './astralCascade';
import { describeAstralBonus, spinAstralBonus, type AstralBonusLevelId } from './astralBonus';
import type { CascadeGrid, Rng } from './games';

const storage = browserStorage();
export const ASTRAL_CASCADE_STORAGE_KEY = 'royale-casino:v2:astral-cascade';
export const ASTRAL_BONUS_STORAGE_KEY = 'royale-casino:v2:astral-bonus';
/** Probabilité d'obtenir une carte d'album en gagnant à Cascade Astrale. */
export const ASTRAL_CARD_CHANCE = 0.2;

// ------------------------------------------------------------------ CASCADE ASTRALE 243
export interface AstralCascadeLogEntry {
  id: string;
  bet: number;
  win: number;
  cascades: number;
  maxMultiplier: number;
  detail: string;
  at: number;
  demo: boolean;
  jackpot: boolean;
  cardId?: string;
}
export interface AstralCascadePersisted { log: AstralCascadeLogEntry[]; plays: number; bestCascade: number; jackpots: number }

export function defaultAstralCascade(): AstralCascadePersisted {
  return { log: [], plays: 0, bestCascade: 0, jackpots: 0 };
}
export function sanitizeAstralCascade(raw: unknown): AstralCascadePersisted {
  const base = defaultAstralCascade();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  return {
    log: Array.isArray(d.log)
      ? (d.log as Record<string, unknown>[]).filter((e) => e && typeof e === 'object').map((e) => ({
          id: String(e.id ?? '').slice(0, 40),
          bet: int(e.bet),
          win: int(e.win),
          cascades: int(e.cascades),
          maxMultiplier: int(e.maxMultiplier),
          detail: String(e.detail ?? '').slice(0, 140),
          at: int(e.at),
          demo: e.demo === true,
          jackpot: e.jackpot === true,
          cardId: typeof e.cardId === 'string' ? e.cardId.slice(0, 40) : undefined,
        })).slice(-30)
      : [],
    plays: int(d.plays),
    bestCascade: Math.min(8, int(d.bestCascade)),
    jackpots: int(d.jackpots),
  };
}
const loadCascade = (): AstralCascadePersisted => {
  try {
    const raw = storage?.getItem(ASTRAL_CASCADE_STORAGE_KEY);
    return raw ? sanitizeAstralCascade(JSON.parse(raw)) : defaultAstralCascade();
  } catch { return defaultAstralCascade(); }
};
const saveCascade = (p: AstralCascadePersisted): void => {
  try { storage?.setItem(ASTRAL_CASCADE_STORAGE_KEY, JSON.stringify(p)); } catch { /* stockage indisponible */ }
};

export interface AstralCascadeOutcome {
  ok: boolean;
  error?: string;
  bet: number;
  win: number;
  cascades: number;
  maxMultiplier: number;
  detail: string;
  demo: boolean;
  jackpot: boolean;
  cardId?: string;
  /** Grille finale affichable (vide si le tour a échoué). */
  grid: CascadeGrid;
  /** Résumé des cascades : numéro, multiplicateur et gain. */
  steps: Array<{ cascade: number; multiplier: number; win: number }>;
}
export interface AstralCascadeState extends AstralCascadePersisted {
  play: (bet: number, rng?: Rng) => AstralCascadeOutcome;
  reset: () => void;
}
let cascadeSeq = 0;

export const useAstralCascade = create<AstralCascadeState>((set, get) => {
  const persist = (patch: Partial<AstralCascadePersisted>) => {
    set(patch as Partial<AstralCascadeState>);
    const s = get();
    saveCascade({ log: s.log, plays: s.plays, bestCascade: s.bestCascade, jackpots: s.jackpots });
  };
  return {
    ...loadCascade(),
    play: (bet, rng = Math.random) => {
      const b = Math.max(1, Math.round(bet));
      const demo = usePolish.getState().demo.active;
      if (demo) {
        if (!usePolish.getState().demoDebit(b)) {
          audio.error();
          return { ok: false, error: 'Solde de démo insuffisant.', bet: b, win: 0, cascades: 0, maxMultiplier: 0, detail: '', demo, jackpot: false, grid: [], steps: [] };
        }
      } else if (!useWallet.getState().spendChips(b, 'Cascade Astrale 243 · mise')) {
        audio.error();
        return { ok: false, error: 'Solde insuffisant.', bet: b, win: 0, cascades: 0, maxMultiplier: 0, detail: '', demo, jackpot: false, grid: [], steps: [] };
      }
      const result = playAstralCascade(b, rng);
      const detail = describeAstralCascade(result);
      if (demo) {
        if (result.totalWin > 0) usePolish.getState().demoCredit(result.totalWin);
      } else if (result.totalWin > 0) {
        useWallet.getState().creditChips(result.totalWin, 'Cascade Astrale 243 · gain', 'bonus');
      }
      let cardId: string | undefined;
      if (result.totalWin > 0 && rng() < ASTRAL_CARD_CHANCE) {
        cardId = useMeta.getState().openCard('game').cardId ?? undefined;
      }
      useProfile.getState().recordGame({
        game: 'astral-cascade',
        label: 'Cascade Astrale 243',
        bet: b,
        win: result.totalWin,
        detail: `${result.cascades} cascade(s) · multi ×${result.maxMultiplier || 1}`,
        jackpot: result.jackpot,
      });
      useCareerStore.getState().recordAstral();
      const entry: AstralCascadeLogEntry = {
        id: `ac-${Date.now().toString(36)}-${++cascadeSeq}`,
        bet: b, win: result.totalWin, cascades: result.cascades, maxMultiplier: result.maxMultiplier,
        detail, at: Date.now(), demo, jackpot: result.jackpot, cardId,
      };
      persist({
        log: [...get().log, entry].slice(-30),
        plays: get().plays + 1,
        bestCascade: Math.max(get().bestCascade, result.cascades),
        jackpots: get().jackpots + (result.jackpot ? 1 : 0),
      });
      useSessionStore.getState().record(b, result.totalWin);
      if (result.totalWin > 0) audio.notify(result.jackpot ? 'reward' : 'info'); else audio.click();
      return {
        ok: true, bet: b, win: result.totalWin, cascades: result.cascades, maxMultiplier: result.maxMultiplier,
        detail, demo, jackpot: result.jackpot, cardId,
        grid: result.steps[0]?.grid ?? result.finalGrid,
        steps: result.steps.map((s) => ({ cascade: s.cascade, multiplier: s.multiplier, win: s.win })),
      };
    },
    reset: () => persist(defaultAstralCascade()),
  };
});

// ------------------------------------------------------------------ TOUR DE BONUS ASTRAL
export interface AstralBonusLogEntry {
  id: string;
  level: AstralBonusLevelId;
  bet: number;
  win: number;
  sectorIndex: number;
  sectorKind: string;
  label: string;
  free: boolean;
  freeSpin: boolean;
  jackpot: boolean;
  detail: string;
  at: number;
  demo: boolean;
  cardId?: string;
}
export interface AstralBonusPersisted {
  log: AstralBonusLogEntry[];
  plays: number;
  bestWin: number;
  jackpots: number;
  /** Vrai si le prochain tour est une relance gratuite. */
  freeSpin: boolean;
}

export function defaultAstralBonus(): AstralBonusPersisted {
  return { log: [], plays: 0, bestWin: 0, jackpots: 0, freeSpin: false };
}
export function sanitizeAstralBonus(raw: unknown): AstralBonusPersisted {
  const base = defaultAstralBonus();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const levels = ['bronze', 'argent', 'or'];
  return {
    log: Array.isArray(d.log)
      ? (d.log as Record<string, unknown>[]).filter((e) => e && typeof e === 'object').map((e) => ({
          id: String(e.id ?? '').slice(0, 40),
          level: (levels.includes(String(e.level)) ? e.level : 'bronze') as AstralBonusLevelId,
          bet: int(e.bet),
          win: int(e.win),
          sectorIndex: Math.min(11, int(e.sectorIndex)),
          sectorKind: String(e.sectorKind ?? 'lost').slice(0, 12),
          label: String(e.label ?? '').slice(0, 40),
          free: e.free === true,
          freeSpin: e.freeSpin === true,
          jackpot: e.jackpot === true,
          detail: String(e.detail ?? '').slice(0, 140),
          at: int(e.at),
          demo: e.demo === true,
          cardId: typeof e.cardId === 'string' ? e.cardId.slice(0, 40) : undefined,
        })).slice(-30)
      : [],
    plays: int(d.plays),
    bestWin: int(d.bestWin),
    jackpots: int(d.jackpots),
    freeSpin: d.freeSpin === true,
  };
}
const loadBonus = (): AstralBonusPersisted => {
  try {
    const raw = storage?.getItem(ASTRAL_BONUS_STORAGE_KEY);
    return raw ? sanitizeAstralBonus(JSON.parse(raw)) : defaultAstralBonus();
  } catch { return defaultAstralBonus(); }
};
const saveBonus = (p: AstralBonusPersisted): void => {
  try { storage?.setItem(ASTRAL_BONUS_STORAGE_KEY, JSON.stringify(p)); } catch { /* stockage indisponible */ }
};

export interface AstralBonusOutcome {
  ok: boolean;
  error?: string;
  level: AstralBonusLevelId;
  bet: number;
  win: number;
  net: number;
  sectorIndex: number;
  sectorKind: string;
  label: string;
  free: boolean;
  freeSpin: boolean;
  jackpot: boolean;
  detail: string;
  demo: boolean;
  cardId?: string;
}
export interface AstralBonusState extends AstralBonusPersisted {
  play: (level: string, rng?: Rng) => AstralBonusOutcome;
  reset: () => void;
}
let bonusSeq = 0;

export const useAstralBonus = create<AstralBonusState>((set, get) => {
  const persist = (patch: Partial<AstralBonusPersisted>) => {
    set(patch as Partial<AstralBonusState>);
    const s = get();
    saveBonus({ log: s.log, plays: s.plays, bestWin: s.bestWin, jackpots: s.jackpots, freeSpin: s.freeSpin });
  };
  return {
    ...loadBonus(),
    play: (level, rng = Math.random) => {
      const free = get().freeSpin;
      const previewBet = level === 'argent' ? 50 : level === 'or' ? 100 : 25;
      const demo = usePolish.getState().demo.active;
      if (!free) {
        if (demo) {
          if (!usePolish.getState().demoDebit(previewBet)) {
            audio.error();
            return { ok: false, error: 'Solde de démo insuffisant.', level: 'bronze', bet: previewBet, win: 0, net: 0, sectorIndex: 0, sectorKind: 'lost', label: '', free, freeSpin: false, jackpot: false, detail: '', demo };
          }
        } else if (!useWallet.getState().spendChips(previewBet, 'Tour de bonus Astral · mise')) {
          audio.error();
          return { ok: false, error: 'Solde insuffisant.', level: 'bronze', bet: previewBet, win: 0, net: 0, sectorIndex: 0, sectorKind: 'lost', label: '', free, freeSpin: false, jackpot: false, detail: '', demo };
        }
      }
      const spin = spinAstralBonus(level, rng, free);
      const detail = describeAstralBonus(spin);
      if (demo) {
        if (spin.payout > 0) usePolish.getState().demoCredit(spin.payout);
      } else if (spin.payout > 0) {
        useWallet.getState().creditChips(spin.payout, 'Tour de bonus Astral · gain', 'bonus');
      }
      let cardId: string | undefined;
      if (spin.jackpot) cardId = useMeta.getState().openCard('game').cardId ?? undefined;
      useProfile.getState().recordGame({
        game: 'astral-bonus',
        label: 'Tour de bonus Astral',
        bet: free ? 0 : spin.bet,
        win: spin.payout,
        detail: spin.sector.kind,
        jackpot: spin.jackpot,
      });
      useCareerStore.getState().recordAstral();
      const entry: AstralBonusLogEntry = {
        id: `ab-${Date.now().toString(36)}-${++bonusSeq}`,
        level: spin.level, bet: spin.bet, win: spin.payout, sectorIndex: spin.sectorIndex, sectorKind: spin.sector.kind,
        label: spin.sector.label.fr, free: spin.free, freeSpin: spin.freeSpin, jackpot: spin.jackpot,
        detail, at: Date.now(), demo, cardId,
      };
      persist({
        log: [...get().log, entry].slice(-30),
        plays: get().plays + 1,
        bestWin: Math.max(get().bestWin, spin.payout),
        jackpots: get().jackpots + (spin.jackpot ? 1 : 0),
        freeSpin: spin.freeSpin,
      });
      useSessionStore.getState().record(free ? 0 : spin.bet, spin.payout);
      if (spin.payout > 0) audio.notify(spin.jackpot ? 'reward' : 'info'); else audio.click();
      return {
        ok: true, level: spin.level, bet: spin.bet, win: spin.payout, net: spin.net,
        sectorIndex: spin.sectorIndex, sectorKind: spin.sector.kind, label: spin.sector.label.fr,
        free: spin.free, freeSpin: spin.freeSpin, jackpot: spin.jackpot, detail, demo, cardId,
      };
    },
    reset: () => persist(defaultAstralBonus()),
  };
});
