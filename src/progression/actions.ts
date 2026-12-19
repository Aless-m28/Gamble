/**
 * Actions de progression : bascule automatique entre le serveur (en ligne, autoritaire)
 * et le moteur local (hors ligne / solo). Le portefeuille reste unifié dans les deux cas.
 */
import { useWallet } from '../economy/walletStore';
import { useOnlineStore } from '../net/onlineStore';
import { useProfile } from './profileStore';

export function onlineNow(): boolean {
  return useOnlineStore.getState().status === 'online';
}

type Ack = { ok: boolean; error?: string; rc?: number; balance?: number; price?: number; streak?: number; day?: number; credited?: number; duplicate?: boolean; itemId?: string; equipped?: Record<string, string> };

function syncBalance(balance: number | undefined): void {
  if (typeof balance === 'number' && Number.isFinite(balance)) useWallet.getState().applyServerBalance(balance);
}

function toastError(error: string | undefined): { ok: false; error: string } {
  return { ok: false, error: error ?? 'Action impossible.' };
}

export async function claimDailyAction(): Promise<{ ok: boolean; error?: string; rc?: number }> {
  if (!onlineNow()) return useProfile.getState().claimDaily();
  const res = await useOnlineStore.getState().emitAck<Ack>('prog:daily');
  if (!res.ok) return toastError(res.error);
  syncBalance(res.balance);
  useProfile.getState().applyRemoteDaily(res.streak ?? 1, res.rc ?? 0, res.day ?? 1);
  return { ok: true, rc: res.rc };
}

export async function claimMissionAction(id: string): Promise<{ ok: boolean; error?: string; rc?: number }> {
  if (!onlineNow()) return useProfile.getState().claimMission(id);
  const res = await useOnlineStore.getState().emitAck<Ack>('prog:mission', { id });
  if (!res.ok) return toastError(res.error);
  syncBalance(res.balance);
  useProfile.getState().applyRemoteMission(id, res.rc ?? 0);
  return { ok: true, rc: res.rc };
}

export async function claimSafetyAction(): Promise<{ ok: boolean; error?: string; rc?: number }> {
  if (!onlineNow()) return useProfile.getState().claimSafety();
  const res = await useOnlineStore.getState().emitAck<Ack>('prog:safety');
  if (!res.ok) return toastError(res.error);
  syncBalance(res.balance);
  useProfile.getState().applyRemoteSafety(res.rc ?? 0);
  return { ok: true, rc: res.rc };
}

export async function buyItemAction(itemId: string): Promise<{ ok: boolean; error?: string; price?: number }> {
  if (!onlineNow()) return useProfile.getState().buyLocal(itemId);
  const res = await useOnlineStore.getState().emitAck<Ack>('shop:buy', { itemId });
  if (!res.ok) return toastError(res.error);
  syncBalance(res.balance);
  useProfile.getState().applyRemoteBuy(itemId, res.price ?? 0);
  return { ok: true, price: res.price };
}

export async function equipItemAction(itemId: string): Promise<{ ok: boolean; error?: string }> {
  if (!onlineNow()) return useProfile.getState().equipLocal(itemId);
  const res = await useOnlineStore.getState().emitAck<Ack>('shop:equip', { itemId });
  if (!res.ok) return toastError(res.error);
  useProfile.getState().applyRemoteEquip(itemId);
  return { ok: true };
}

export async function updatePseudoAction(pseudo: string): Promise<{ ok: boolean; error?: string }> {
  const local = useProfile.getState().setProfileName(pseudo);
  if (!local.ok) return local;
  if (onlineNow()) {
    const res = await useOnlineStore.getState().emitAck<Ack>('profile:update', { pseudo: pseudo.trim().slice(0, 16) });
    if (!res.ok) return toastError(res.error);
  }
  return { ok: true };
}

export async function selectAvatarAction(avatar: string): Promise<{ ok: boolean; error?: string }> {
  if (onlineNow()) {
    const itemId = `avatar-${avatar}`;
    const owns = useProfile.getState().profile.inventory.includes(itemId);
    // Les avatars de départ sont gratuits ; on tente l'équipement local puis miroir serveur.
    if (owns || ['fox', 'wolf', 'owl', 'tiger', 'panda', 'falcon', 'shark', 'viper'].includes(avatar)) {
      useProfile.getState().setEquippedAvatar(avatar);
      const res = await useOnlineStore.getState().emitAck<Ack>('profile:update', { avatar });
      if (!res.ok) return toastError(res.error);
      return { ok: true };
    }
    const res = await useOnlineStore.getState().emitAck<Ack>('shop:equip', { itemId });
    if (!res.ok) return toastError(res.error);
    useProfile.getState().applyRemoteEquip(itemId);
    return { ok: true };
  }
  const itemId = `avatar-${avatar}`;
  if (['fox', 'wolf', 'owl', 'tiger', 'panda', 'falcon', 'shark', 'viper'].includes(avatar)) {
    useProfile.getState().setEquippedAvatar(avatar);
    return { ok: true };
  }
  return useProfile.getState().equipLocal(itemId);
}

export type LeaderRow = { id: string; name: string; avatar: string; title?: string; level: number; value: number; me?: boolean };

export async function fetchLeaderboard(kind: string, game: string | null): Promise<{ rows: LeaderRow[]; source: 'online' | 'local'; error?: string }> {
  if (onlineNow()) {
    const res = await useOnlineStore.getState().leaderboard(kind, game);
    if (res.ok && res.rows.length > 0) {
      const myId = useOnlineStore.getState().profile?.id;
      return { rows: res.rows.map((r) => ({ ...r, me: r.id === myId })), source: 'online' };
    }
    if (res.ok && res.error === undefined && res.rows.length === 0) return { rows: [], source: 'online' };
  }
  return { rows: localLeaderboardRows(kind, game), source: 'local' };
}

export function localLeaderboardRows(kind: string, game: string | null): LeaderRow[] {
  const prof = useProfile.getState().profile;
  const srv = useProfile.getState().server;
  const wallet = useWallet.getState();
  // Import tardif pour éviter un cycle d'imports au chargement.
  return localLeaderboard(kind as 'fortune' | 'gains' | 'wins', game, {
    name: prof.name,
    avatar: prof.equipped.avatar,
    level: totalLevel(prof, srv),
    title: titleLabel(prof.equipped.title),
    balance: wallet.balance,
    gains: prof.stats.won,
    wins: prof.stats.wins,
    perGameWins: Object.fromEntries(Object.entries(prof.stats.games).map(([k, g]) => [k, g.wins])),
  });
}

import { localLeaderboard, titleLabel } from './catalog';
import { totalLevel } from './profileStore';
