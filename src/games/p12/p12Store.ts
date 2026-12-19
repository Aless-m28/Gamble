import { create } from 'zustand';
import { audio } from '../../audio';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { useWallet } from '../../economy/walletStore';
import { useProfile } from '../../progression/profileStore';
import { useSessionStore } from '../../economy/session';
import { useCareerStore } from '../phase20/careerStore';
import { shopItem } from '../../progression/catalog';
import { usePolish } from '../../polish/polishStore';
import {
  playBaccaratBanque, playCascade, playDoubleExposure, playKrakenDice, playRouletteFr, playWar, makeDeck, seasonProgress, seasonTier, claimableSeasonRewards,
  SEASON2_REWARDS, type P12GameId, type Rng,
} from './games';

export const P12_STORAGE_KEY = 'royale-casino:v2:p12';
export interface P12LogEntry { id: string; game: P12GameId; bet: number; win: number; detail: string; at: number; demo: boolean }
export interface P12Persisted { seasonClaimed: number[]; cosmetics: string[]; log: P12LogEntry[]; plays: number }
export function defaultP12(): P12Persisted { return { seasonClaimed: [], cosmetics: [], log: [], plays: 0 }; }
export function sanitizeP12(raw: unknown): P12Persisted {
  const base = defaultP12();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const ints = (v: unknown): number[] => Array.isArray(v) ? v.filter((x) => typeof x === 'number' && Number.isFinite(x)).map((x) => Math.floor(x as number)).slice(0, 20) : [];
  return {
    seasonClaimed: ints(d.seasonClaimed),
    cosmetics: Array.isArray(d.cosmetics) ? d.cosmetics.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 40)).slice(0, 20) : [],
    log: Array.isArray(d.log) ? (d.log as Record<string, unknown>[]).filter((e) => e && typeof e === 'object' && typeof e.game === 'string').map((e) => ({ id: String(e.id ?? '').slice(0, 40), game: e.game as P12GameId, bet: Number(e.bet) || 0, win: Number(e.win) || 0, detail: String(e.detail ?? '').slice(0, 120), at: Number(e.at) || 0, demo: e.demo === true })).slice(-30) : [],
    plays: typeof d.plays === 'number' && Number.isFinite(d.plays) ? Math.max(0, Math.floor(d.plays)) : 0,
  };
}
export function loadP12(storage: StorageLike | null): P12Persisted { try { const raw = storage?.getItem(P12_STORAGE_KEY); return raw ? sanitizeP12(JSON.parse(raw)) : defaultP12(); } catch { return defaultP12(); } }
export function saveP12(storage: StorageLike | null, p: P12Persisted): void { try { storage?.setItem(P12_STORAGE_KEY, JSON.stringify(p)); } catch { /* stockage indisponible */ } }

export interface P12Outcome { game: P12GameId; bet: number; win: number; detail: string; demo: boolean; ok: boolean; error?: string }
export interface P12State extends P12Persisted {
  play: (game: P12GameId, bet: number, option: string, rng?: Rng) => P12Outcome;
  claimSeason: (tier: number) => { ok: boolean; cosmetic?: string; chips?: number };
  reset: () => void;
}
const storage = browserStorage();
const initial = loadP12(storage);
let seq = 0;

/** Exécute un tour : débite le solde de démo si le mode démo est actif, sinon le portefeuille, puis crédite et enregistre XP/missions/succès. */
function runRound(game: P12GameId, bet: number, option: string, rng: Rng): { win: number; detail: string } {
  switch (game) {
    case 'roulette-fr': { const r = playRouletteFr({ bet, wager: (option || 'rouge') as never, rng }); return { win: r.win, detail: `Roulette française · ${r.spin} ${r.color} · ${r.outcome}${r.keptInPrison ? ' (en prison)' : ''}` }; }
    case 'double-exposure': { const r = playDoubleExposure(bet, makeDeck(), rng); return { win: r.win, detail: `Double Exposure · joueur ${r.playerTotal} vs croupier ${r.dealerTotal} · ${r.outcome}` }; }
    case 'baccarat-banque': { const r = playBaccaratBanque(bet, (option || 'joueur') as never, rng); return { win: r.win, detail: `Baccarat Banque · ${r.playerTotal} vs ${r.banquierTotal} · ${r.outcome}` }; }
    case 'war': { const r = playWar(bet, rng); return { win: r.win, detail: `Guerre · ${r.player.rank} contre ${r.dealer.rank}${r.war ? ' (bataille)' : ''} · ${r.outcome}` }; }
    case 'kraken-dice': { const r = playKrakenDice(bet, (option || 'kraken') as never, rng); return { win: r.win, detail: `Dé du Kraken · ${r.d1}+${r.d2}+${r.d3}=${r.sum} · ${r.kind} ×${r.multiplier}` }; }
    default: { const r = playCascade(bet, rng); return { win: r.totalWin, detail: `Cascade 243 · ${r.spins} cascade(s) · ${r.totalWin} RC` }; }
  }
}

export const useP12 = create<P12State>((set, get) => {
  const persist = (patch: Partial<P12Persisted>) => {
    set(patch as Partial<P12State>);
    const s = get();
    saveP12(storage, { seasonClaimed: s.seasonClaimed, cosmetics: s.cosmetics, log: s.log, plays: s.plays });
  };
  return {
    ...initial,
    play: (game, bet, option, rng = Math.random) => {
      const b = Math.max(1, Math.round(bet));
      const demo = usePolish.getState().demo.active;
      if (demo) { if (!usePolish.getState().demoDebit(b)) { audio.error(); return { game, bet: b, win: 0, detail: '', demo, ok: false, error: 'Solde de démo insuffisant.' }; } }
      else if (!useWallet.getState().spendChips(b, `Mise ${game}`)) { audio.error(); return { game, bet: b, win: 0, detail: '', demo, ok: false, error: 'Solde insuffisant.' }; }
      const { win, detail } = runRound(game, b, option, rng);
      if (demo) { if (win > 0) usePolish.getState().demoCredit(win); }
      else if (win > 0) useWallet.getState().creditChips(win, `Gain ${game}`, 'bonus');
      useProfile.getState().recordGame({ game, label: game, bet: b, win, detail });
      if (game === 'roulette-fr' || game === 'double-exposure' || game === 'cascade-243') useCareerStore.getState().recordAstral();
      const entry: P12LogEntry = { id: `p12-${Date.now().toString(36)}-${++seq}`, game, bet: b, win, detail, at: Date.now(), demo };
      persist({ log: [...get().log, entry].slice(-30), plays: get().plays + 1 });
      useSessionStore.getState().record(b, win);
      if (win > 0) audio.notify('reward'); else audio.click();
      return { game, bet: b, win, detail, demo, ok: true };
    },
    claimSeason: (tier) => {
      const xp = useProfile.getState().profile.xp;
      const reward = SEASON2_REWARDS.find((r) => r.tier === tier);
      if (!reward || xp < reward.xp || get().seasonClaimed.includes(tier)) return { ok: false };
      if (reward.kind === 'chips' && reward.value > 0) useWallet.getState().creditChips(reward.value, `Saison 2 · palier ${tier}`, 'reward');
      persist({ seasonClaimed: [...get().seasonClaimed, tier], cosmetics: reward.cosmetic ? [...get().cosmetics, reward.cosmetic] : get().cosmetics });
      // Phase 14 : les cosmétiques de la Saison 2 (tapis Nébuleuse, émote Comète, effet Tempête du Kraken)
      // rejoignent l'inventaire du profil et sont équipés aussitôt pour apparaître dans les salles 3D.
      if (reward.cosmetic && shopItem(reward.cosmetic)) {
        useProfile.getState().grantItem(reward.cosmetic);
        useProfile.getState().equipLocal(reward.cosmetic);
      }
      audio.notify('reward');
      return { ok: true, cosmetic: reward.cosmetic, chips: reward.kind === 'chips' ? reward.value : undefined };
    },
    reset: () => persist(defaultP12()),
  };
});

export function p12SeasonState() {
  const xp = useProfile.getState().profile.xp;
  const s = useP12.getState();
  return { xp, tier: seasonTier(xp), progress: seasonProgress(xp), claimable: claimableSeasonRewards(xp, s.seasonClaimed), claimed: s.seasonClaimed };
}
