import { create } from 'zustand';
import { bankCredit } from '../../economy/bank';
import { useSessionStore } from '../../economy/session';
import type { StorageLike } from '../../economy/walletPersistence';
import { dayKey } from '../../progression/catalog';
import { useProfile } from '../../progression/profileStore';
import { useCareerStore } from '../phase20/careerStore';
import {
  EVENTS_41,
  activeOccurrences,
  primaryActive,
  type EventGoalMetric,
  type SeasonalEventDef,
} from './events41';

/**
 * Phase 41 — État persistant des événements saisonniers.
 * - Bonus RC réclamable une fois par jour et par événement actif.
 * - Progression d'objectif par occurrence (clé eventId:début) → récompense exclusive
 *   (badge + titre + RC) réclamable une seule fois par occurrence.
 * - Les multiplicateurs sont bornés (voir events41.ts) et ne s'appliquent que
 *   pendant la fenêtre active de l'événement.
 */
export const EVENTS41_STORAGE_KEY = 'royale-casino:v2:events41';

export interface EventBadge {
  id: string;
  eventId: string;
  badge: string;
  titleFr: string;
  titleEn: string;
  /** Identifiant du titre équipable débloqué (Phase 41). */
  titleId?: string;
  at: number;
}

export interface Events41Persisted {
  version: 1;
  progress: Record<string, number>;
  bonusDays: Record<string, string>;
  bonusClaims: number;
  bonusRcTotal: number;
  exclusives: Record<string, true>;
  badges: EventBadge[];
}

export interface Events41State extends Events41Persisted {
  notice: string | null;
  claimBonus: (now?: number, defs?: readonly SeasonalEventDef[]) => { ok: boolean; rc?: number; error?: string; eventId?: string };
  claimExclusive: (now?: number, defs?: readonly SeasonalEventDef[]) => { ok: boolean; rc?: number; title?: string; error?: string; eventId?: string };
  recordActivity: (metric: EventGoalMetric, amount?: number, now?: number, defs?: readonly SeasonalEventDef[]) => void;
  resetForTests: () => void;
}

function emptyPersisted(): Events41Persisted {
  return {
    version: 1,
    progress: {},
    bonusDays: {},
    bonusClaims: 0,
    bonusRcTotal: 0,
    exclusives: {},
    badges: [],
  };
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadEvents41(storage: StorageLike | null = defaultStorage()): Events41Persisted {
  const base = emptyPersisted();
  try {
    const raw = storage?.getItem(EVENTS41_STORAGE_KEY);
    if (!raw) return base;
    const d = JSON.parse(raw) as Record<string, unknown>;
    if (!d || typeof d !== 'object') return base;
    const progress: Record<string, number> = {};
    if (d.progress && typeof d.progress === 'object') {
      for (const [k, v] of Object.entries(d.progress as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) progress[k] = Math.round(v);
      }
    }
    const bonusDays: Record<string, string> = {};
    if (d.bonusDays && typeof d.bonusDays === 'object') {
      for (const [k, v] of Object.entries(d.bonusDays as Record<string, unknown>)) {
        if (typeof v === 'string') bonusDays[k] = v;
      }
    }
    const exclusives: Record<string, true> = {};
    if (d.exclusives && typeof d.exclusives === 'object') {
      for (const [k, v] of Object.entries(d.exclusives as Record<string, unknown>)) {
        if (v) exclusives[k] = true;
      }
    }
    const badges: EventBadge[] = Array.isArray(d.badges)
      ? (d.badges as unknown[])
          .filter((b): b is Record<string, unknown> => !!b && typeof b === 'object')
          .map((b) => ({
            id: typeof b.id === 'string' ? b.id : '',
            eventId: typeof b.eventId === 'string' ? b.eventId : '',
            badge: typeof b.badge === 'string' ? b.badge : '🏅',
            titleFr: typeof b.titleFr === 'string' ? b.titleFr : '',
            titleEn: typeof b.titleEn === 'string' ? b.titleEn : '',
            titleId: typeof b.titleId === 'string' ? b.titleId : undefined,
            at: typeof b.at === 'number' && Number.isFinite(b.at) ? b.at : 0,
          }))
          .filter((b) => b.id !== '')
          .slice(-30)
      : [];
    return {
      version: 1,
      progress,
      bonusDays,
      bonusClaims: typeof d.bonusClaims === 'number' && Number.isFinite(d.bonusClaims) ? Math.max(0, Math.round(d.bonusClaims)) : 0,
      bonusRcTotal: typeof d.bonusRcTotal === 'number' && Number.isFinite(d.bonusRcTotal) ? Math.max(0, Math.round(d.bonusRcTotal)) : 0,
      exclusives,
      badges,
    };
  } catch {
    return base;
  }
}

function persist(s: Events41Persisted): void {
  try {
    defaultStorage()?.setItem(EVENTS41_STORAGE_KEY, JSON.stringify({
      version: 1,
      progress: s.progress,
      bonusDays: s.bonusDays,
      bonusClaims: s.bonusClaims,
      bonusRcTotal: s.bonusRcTotal,
      exclusives: s.exclusives,
      badges: s.badges,
    }));
  } catch {
    /* stockage indisponible */
  }
}

const initial = loadEvents41();

export const useEvents41Store = create<Events41State>((set, get) => ({
  ...initial,
  notice: null,

  claimBonus: (now = Date.now(), defs = EVENTS_41) => {
    const occ = primaryActive(now, defs);
    if (!occ) {
      set({ notice: 'no-event' });
      return { ok: false, error: 'no-event' };
    }
    const today = dayKey(now);
    const s = get();
    if (s.bonusDays[occ.def.id] === today) {
      set({ notice: 'already-claimed' });
      return { ok: false, error: 'already-claimed', eventId: occ.def.id };
    }
    const rc = Math.max(0, Math.round(occ.def.bonusRc));
    const before = s.progress[occ.key] ?? 0;
    const target = occ.def.goal.target;
    const progress = { ...s.progress };
    if (occ.def.goal.metric === 'claim') progress[occ.key] = Math.min(target * 5, before + 1);
    const bonusDays = { ...s.bonusDays, [occ.def.id]: today };
    const nextState: Events41Persisted = {
      version: 1,
      progress,
      bonusDays,
      bonusClaims: s.bonusClaims + 1,
      bonusRcTotal: s.bonusRcTotal + rc,
      exclusives: s.exclusives,
      badges: s.badges,
    };
    set({ progress, bonusDays, bonusClaims: nextState.bonusClaims, bonusRcTotal: nextState.bonusRcTotal, notice: null });
    persist(nextState);
    if (rc > 0) {
      bankCredit(rc, `Bonus événement — ${occ.def.name.fr}`, 'bonus');
      useSessionStore.getState().record(0, rc);
    }
    useCareerStore.getState().recordEventBonus(rc);
    useProfile.getState().recordMissionMetrics({ eventBonusesClaimed: 1 }, now);
    if (occ.def.goal.metric === 'claim' && before < target && progress[occ.key]! >= target) {
      useProfile.getState().pushToast({
        kind: 'info',
        icon: occ.def.icon,
        text: `Objectif atteint (${occ.def.name.fr}) : récompense exclusive à réclamer dans Événements.`,
      });
    }
    useProfile.getState().pushToast({ kind: 'reward', icon: occ.def.icon, text: `Bonus ${occ.def.name.fr} : +${rc} RC` });
    return { ok: true, rc, eventId: occ.def.id };
  },

  claimExclusive: (now = Date.now(), defs = EVENTS_41) => {
    const occ = primaryActive(now, defs);
    if (!occ) {
      set({ notice: 'no-event' });
      return { ok: false, error: 'no-event' };
    }
    const s = get();
    if (s.exclusives[occ.key]) {
      set({ notice: 'already-claimed' });
      return { ok: false, error: 'already-claimed', eventId: occ.def.id };
    }
    const progress = s.progress[occ.key] ?? 0;
    if (progress < occ.def.goal.target) {
      set({ notice: 'not-complete' });
      return { ok: false, error: 'not-complete', eventId: occ.def.id };
    }
    const rc = Math.max(0, Math.round(occ.def.reward.rc));
    const exclusives = { ...s.exclusives, [occ.key]: true as const };
    const badge: EventBadge = {
      id: occ.key,
      eventId: occ.def.id,
      badge: occ.def.reward.badge,
      titleFr: occ.def.reward.titleFr,
      titleEn: occ.def.reward.titleEn,
      titleId: occ.def.reward.titleId,
      at: now,
    };
    const badges = [...s.badges.filter((b) => b.id !== badge.id), badge].slice(-30);
    set({ exclusives, badges, notice: null });
    persist({ version: 1, progress: s.progress, bonusDays: s.bonusDays, bonusClaims: s.bonusClaims, bonusRcTotal: s.bonusRcTotal, exclusives, badges });
    if (rc > 0) {
      bankCredit(rc, `Récompense exclusive — ${occ.def.reward.titleFr}`, 'bonus');
      useSessionStore.getState().record(0, rc);
    }
    // Le titre exclusif devient un vrai objet de profil, équipable dans Profil → Boutique → Titres.
    useProfile.getState().grantItem(occ.def.reward.titleId);
    useCareerStore.getState().recordEventExclusive();
    useProfile.getState().recordMissionMetrics({ eventExclusivesClaimed: 1 }, now);
    useProfile.getState().pushToast({
      kind: 'reward',
      icon: occ.def.reward.badge,
      text: `Récompense exclusive « ${occ.def.reward.titleFr} » débloquée : titre équipable + ${rc} RC`,
    });
    return { ok: true, rc, title: occ.def.reward.titleFr, eventId: occ.def.id };
  },

  recordActivity: (metric, amount = 1, now = Date.now(), defs = EVENTS_41) => {
    const inc = Math.max(0, Math.round(amount));
    if (inc <= 0) return;
    const active = activeOccurrences(now, defs);
    if (active.length === 0) return;
    const s = get();
    const progress = { ...s.progress };
    let changed = false;
    for (const occ of active) {
      if (occ.def.goal.metric !== metric) continue;
      const before = progress[occ.key] ?? 0;
      const target = occ.def.goal.target;
      const after = Math.min(target * 5, before + inc);
      progress[occ.key] = after;
      changed = true;
      if (before < target && after >= target) {
        useProfile.getState().pushToast({
          kind: 'info',
          icon: occ.def.icon,
          text: `Objectif atteint (${occ.def.name.fr}) : récompense exclusive à réclamer dans Événements.`,
        });
      }
    }
    if (!changed) return;
    set({ progress });
    persist({ version: 1, progress, bonusDays: s.bonusDays, bonusClaims: s.bonusClaims, bonusRcTotal: s.bonusRcTotal, exclusives: s.exclusives, badges: s.badges });
  },

  resetForTests: () => {
    set({ ...emptyPersisted(), notice: null });
  },
}));
