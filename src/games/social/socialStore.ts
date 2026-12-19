import { create } from 'zustand';
import { audio } from '../../audio';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { useProfile } from '../../progression/profileStore';
import {
  acceptFriendRequest, addSpectator, canJoinFriendRoom, createInvite, defaultChatGuard, friendCodeFor, makeReaction,
  makeReplay, moderateMessage, parseSlashCommand, refuseFriendRequest, removeFriend, removeSpectator, respondInvite,
  sanitizeFriends, sendFriendRequest, tableInviteCode, updateFriendPresence,
  type ChatGuardState, type FloatingReaction, type Friend, type FriendRequest, type FriendsState, type ReplayGame, type ReplayRecord,
  type Spectator, type TableInvite,
} from './social';
import { aggregateBoard, type BoardEntry, type BoardRange, type BoardRow } from './social';
import { buildReplaySteps, isReplayableGame } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import type { HistoryEntry } from '../../progression/engine';

export const SOCIAL_STORAGE_KEY = 'royale-casino:v2:social';

export interface SocialPersisted {
  friends: FriendsState;
  invites: TableInvite[];
  chat: Array<{ id: string; from: string; text: string; at: number; emote?: string }>;
  replays: ReplayRecord[];
  spectators: Spectator[];
  tableCode: string | null;
}

export function defaultSocial(name = 'Joueur'): SocialPersisted {
  return {
    friends: { friends: [], requests: [], myCode: friendCodeFor(name) },
    invites: [], chat: [], replays: [], spectators: [], tableCode: null,
  };
}

export function sanitizeSocial(raw: unknown, name = 'Joueur'): SocialPersisted {
  const base = defaultSocial(name);
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const invites: TableInvite[] = Array.isArray(d.invites) ? (d.invites as Record<string, unknown>[]).filter((i) => i && typeof i === 'object' && typeof i.id === 'string' && typeof i.tableCode === 'string')
    .map((i) => ({ id: String(i.id).slice(0, 60), fromName: String(i.fromName ?? 'Ami').slice(0, 16), fromCode: String(i.fromCode ?? '').slice(0, 6), toName: String(i.toName ?? name).slice(0, 16), toCode: String(i.toCode ?? '').slice(0, 6), game: i.game === 'blackjack' || i.game === 'roulette' ? i.game : 'poker', tableCode: String(i.tableCode).slice(0, 12), at: int(i.at), status: i.status === 'accepted' || i.status === 'refused' ? i.status : 'pending' })) : [];
  const chat = Array.isArray(d.chat) ? (d.chat as Record<string, unknown>[]).filter((c) => c && typeof c === 'object' && typeof c.text === 'string')
    .map((c) => ({ id: String(c.id ?? '').slice(0, 40), from: String(c.from ?? 'Joueur').slice(0, 16), text: String(c.text).slice(0, 160), at: int(c.at), emote: typeof c.emote === 'string' ? c.emote.slice(0, 8) : undefined })).slice(-80) : [];
  const replays = Array.isArray(d.replays) ? (d.replays as Record<string, unknown>[]).filter((r) => r && typeof r === 'object' && typeof r.id === 'string' && Array.isArray(r.steps))
    .map((r) => ({ id: String(r.id).slice(0, 80), game: (['roulette', 'blackjack', 'poker', 'craps'].includes(String(r.game)) ? r.game : 'roulette') as ReplayGame, at: int(r.at), player: String(r.player ?? name).slice(0, 16), bet: int(r.bet), win: int(r.win), steps: (r.steps as Record<string, unknown>[]).slice(0, 40).map((s, index) => ({ index, label: String(s.label ?? '').slice(0, 40), detail: String(s.detail ?? '').slice(0, 160), pot: typeof s.pot === 'number' ? s.pot : undefined, win: typeof s.win === 'number' ? s.win : undefined })) })).slice(-30) : [];
  const spectators = Array.isArray(d.spectators) ? (d.spectators as Record<string, unknown>[]).filter((s) => s && typeof s === 'object' && typeof s.name === 'string')
    .map((s) => ({ id: String(s.id ?? '').slice(0, 40), name: String(s.name).slice(0, 16), since: int(s.since) })).slice(0, 12) : [];
  const tableCode = typeof d.tableCode === 'string' && /^[A-Z0-9]{4,12}$/.test(d.tableCode) ? d.tableCode : null;
  return { friends: sanitizeFriends(d.friends, name), invites, chat, replays, spectators, tableCode };
}

export function loadSocial(storage: StorageLike | null, name = 'Joueur'): SocialPersisted {
  try {
    const raw = storage?.getItem(SOCIAL_STORAGE_KEY);
    return raw ? sanitizeSocial(JSON.parse(raw), name) : defaultSocial(name);
  } catch {
    return defaultSocial(name);
  }
}
export function saveSocial(storage: StorageLike | null, s: SocialPersisted): void {
  try { storage?.setItem(SOCIAL_STORAGE_KEY, JSON.stringify(s)); } catch { /* stockage indisponible */ }
}

export interface SocialState extends SocialPersisted {
  myName: string;
  chatGuard: ChatGuardState;
  reactions: FloatingReaction[];
  lastNotice: string | null;
  addFriend: (input: { name?: string; code?: string }) => { ok: boolean; error?: string };
  acceptRequest: (id: string) => { ok: boolean; error?: string };
  refuseRequest: (id: string) => { ok: boolean; error?: string };
  removeFriend: (id: string) => { ok: boolean; error?: string };
  joinFriendRoom: (id: string) => { ok: boolean; error?: string; room?: string };
  inviteFriend: (id: string, game?: TableInvite['game']) => { ok: boolean; error?: string; invite?: TableInvite };
  answerInvite: (id: string, accept: boolean) => { ok: boolean; error?: string; invite?: TableInvite };
  sendMessage: (text: string) => { ok: boolean; error?: string; action?: 'friends' | 'invite' | 'table' | 'text'; target?: string };
  react: (emoji: string) => void;
  addSpectatorLocal: (name: string) => { ok: boolean; error?: string };
  leaveSpectator: (id?: string) => void;
  recordReplay: (game: ReplayGame, bet: number, win: number, steps: Array<{ label: string; detail: string; pot?: number; win?: number }>) => ReplayRecord;
  deleteReplay: (id: string) => void;
  boardRows: (room: string, game: string, range: BoardRange) => BoardRow[];
  syncPresence: () => void;
  clearNotice: () => void;
  simulateIncoming: () => void;
}

const storage = browserStorage();
const initialName = useProfile.getState().profile.name;
const initial = loadSocial(storage, initialName);

/** Entrées de classement : historique du profil (parties locales et serveur) + quelques joueurs de démonstration. */
function localBoardEntries(): BoardEntry[] {
  const prof = useProfile.getState();
  const out: BoardEntry[] = [];
  for (const h of prof.profile.history) {
    const game = h.game === 'videopoker' || h.game === 'bingo' || h.game === 'tournament' || h.game === 'chest' ? 'bonus' : h.game;
    const room = game === 'slots' ? 'slots' : game === 'bonus' ? 'bonus' : game;
    out.push({ at: h.at, room, game, name: prof.profile.name, bet: h.bet, win: h.win });
  }
  const now = Date.now();
  const demo: Array<[string, string, string, number, number, number]> = [
    ['Zoé Rouleaux', 'slots', 'slots', 900, 100, 650],
    ['Léa la Rapide', 'roulette', 'roulette', 400, 50, 320],
    ['Marco Slots', 'slots', 'slots', 1500, 200, 400],
    ['Gaspard Chance', 'blackjack', 'blackjack', 700, 100, 350],
    ['Nina Jackpot', 'slots', 'slots', 1100, 80, 900],
    ['Ana Poker', 'poker', 'poker', 600, 100, 420],
  ];
  demo.forEach(([name, room, game, at, bet, win], i) => out.push({ at: now - at, room, game, name, bet, win: win + ((i * 37) % 60) }));
  // Mode démo : les coups du joueur ne comptent pas dans les classements.
  return usePolish.getState().boardEntries(out, prof.profile.name);
}

let seq = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${++seq}`;

export const useSocial = create<SocialState>((set, get) => {
  const persist = (patch: Partial<SocialPersisted>) => {
    set(patch as Partial<SocialState>);
    const s = get();
    saveSocial(storage, { friends: s.friends, invites: s.invites, chat: s.chat, replays: s.replays, spectators: s.spectators, tableCode: s.tableCode });
  };
  const myName = () => useProfile.getState().profile.name || 'Joueur';

  return {
    ...initial,
    myName: initialName,
    chatGuard: defaultChatGuard(),
    reactions: [],
    lastNotice: null,

    addFriend: ({ name, code }) => {
      const res = sendFriendRequest({ ...get().friends, myCode: friendCodeFor(myName()) }, { name, code, myName: myName() });
      if (!res.ok) { audio.error(); set({ lastNotice: res.error ?? null }); return { ok: false, error: res.error }; }
      persist({ friends: res.state });
      const f = res.state.requests[res.state.requests.length - 1];
      audio.notify('info');
      set({ lastNotice: f ? `Demande envoyée à ${f.fromName}.` : null });
      return { ok: true };
    },
    acceptRequest: (id) => {
      const res = acceptFriendRequest(get().friends, id);
      if (!res.ok) return { ok: false, error: res.error };
      persist({ friends: res.state });
      audio.notify('reward');
      set({ lastNotice: 'Ami ajouté à votre liste.' });
      return { ok: true };
    },
    refuseRequest: (id) => {
      const res = refuseFriendRequest(get().friends, id);
      if (!res.ok) return { ok: false, error: res.error };
      persist({ friends: res.state });
      return { ok: true };
    },
    removeFriend: (id) => {
      const res = removeFriend(get().friends, id);
      if (!res.ok) return { ok: false, error: res.error };
      persist({ friends: res.state });
      set({ lastNotice: 'Ami supprimé.' });
      return { ok: true };
    },
    joinFriendRoom: (id) => {
      const f = get().friends.friends.find((x) => x.id === id);
      if (!f) return { ok: false, error: 'Ami introuvable.' };
      const res = canJoinFriendRoom(f);
      if (!res.ok) { audio.error(); set({ lastNotice: res.error ?? null }); return { ok: false, error: res.error }; }
      set({ lastNotice: `Salle de ${f.name} : ${res.room}. Ouvrez la carte du casino pour l’y rejoindre.` });
      audio.click();
      return { ok: true, room: res.room };
    },
    inviteFriend: (id, game = 'poker') => {
      const f = get().friends.friends.find((x) => x.id === id);
      if (!f) return { ok: false, error: 'Ami introuvable.' };
      const code = tableInviteCode(myName());
      const inv = createInvite({ fromName: myName(), fromCode: friendCodeFor(myName()), friend: f, game, code });
      persist({ invites: [inv, ...get().invites].slice(0, 40), tableCode: code });
      audio.notify('reward');
      set({ lastNotice: `Invitation envoyée à ${f.name} · table privée ${code}.` });
      return { ok: true, invite: inv };
    },
    answerInvite: (id, accept) => {
      const res = respondInvite(get().invites, id, accept);
      if (!res.ok) return { ok: false, error: res.error };
      persist({ invites: res.invites, ...(accept && res.invite ? { tableCode: res.invite.tableCode } : {}) });
      audio.notify(accept ? 'reward' : 'info');
      set({ lastNotice: accept && res.invite ? `Invitation acceptée : rejoignez la table privée ${res.invite.tableCode} (Poker → Table privée → code).` : 'Invitation refusée.' });
      return { ok: true, invite: res.invite };
    },
    sendMessage: (raw) => {
      const action = parseSlashCommand(raw);
      if (action.kind === 'friends') { audio.click(); return { ok: true, action: 'friends' }; }
      if (action.kind === 'invite') {
        const target = action.target;
        if (!target) { set({ lastNotice: 'Usage : /inviter <pseudo|code>.' }); return { ok: false, error: 'Usage : /inviter <pseudo|code>.' }; }
        const f = get().friends.friends.find((x) => x.name.toLowerCase() === target.toLowerCase() || x.code === target.toUpperCase());
        const code = tableInviteCode(myName());
        const inv = f
          ? createInvite({ fromName: myName(), fromCode: friendCodeFor(myName()), friend: f, game: 'poker', code })
          : createInvite({ fromName: myName(), fromCode: friendCodeFor(myName()), friend: { name: target.slice(0, 16), code: friendCodeFor(target) }, game: 'poker', code });
        persist({ invites: [inv, ...get().invites].slice(0, 40), tableCode: code });
        audio.notify('reward');
        return { ok: true, action: 'invite', target };
      }
      if (action.kind === 'table') {
        const code = tableInviteCode(myName());
        persist({ tableCode: code });
        audio.click();
        return { ok: true, action: 'table', target: action.game };
      }
      const res = moderateMessage(raw, get().chatGuard, Date.now());
      if (!res.ok) { audio.error(); set({ lastNotice: res.error ?? null }); return { ok: false, error: res.error }; }
      const entry = { id: uid('msg'), from: myName(), text: res.text!, at: Date.now() };
      set({ chatGuard: res.guard });
      persist({ chat: [...get().chat, entry].slice(-80) });
      set({ lastNotice: null });
      return { ok: true, action: 'text' };
    },
    react: (emoji) => {
      const rx = makeReaction(emoji, myName(), Date.now());
      set((s) => ({ reactions: [...s.reactions.slice(-7), rx] }));
      audio.click();
      window.setTimeout(() => set((s) => ({ reactions: s.reactions.filter((r) => r.id !== rx.id) })), 2600);
    },
    addSpectatorLocal: (name) => {
      const res = addSpectator(get().spectators, name, Date.now());
      if (!res.ok) return { ok: false, error: res.error };
      persist({ spectators: res.spectators });
      return { ok: true };
    },
    leaveSpectator: (id) => {
      if (!id) { persist({ spectators: [] }); return; }
      const res = removeSpectator(get().spectators, id);
      if (res.ok) persist({ spectators: res.spectators });
    },
    recordReplay: (game, bet, win, steps) => {
      const rp = makeReplay({ game, player: myName(), bet, win, steps });
      persist({ replays: [...get().replays.filter((r) => r.id !== rp.id), rp].slice(-30) });
      return rp;
    },
    deleteReplay: (id) => persist({ replays: get().replays.filter((r) => r.id !== id) }),
    boardRows: (room, game, range) => aggregateBoard(localBoardEntries(), { room, game, range, now: Date.now() }),
    syncPresence: () => {
      // Les amis "en ligne" simulés en local restent en salle de temps en temps (démo solo).
      const friends = get().friends.friends.map((f: Friend) => (f.status === 'offline' && (f.code.charCodeAt(0) % 3 === 0) ? updateFriendPresence({ ...get().friends }, f.id, { status: 'online' }).friends.find((x) => x.id === f.id)! : f));
      if (JSON.stringify(friends) !== JSON.stringify(get().friends.friends)) persist({ friends: { ...get().friends, friends } });
    },
    clearNotice: () => set({ lastNotice: null }),
    simulateIncoming: () => {
      // Démo solo : un joueur local envoie une demande d'ami (aucun serveur requis).
      const names = ['Zoé Rouleaux', 'Gaspard Chance', 'Nina Jackpot', 'Léa la Rapide'];
      const current = get().friends.requests.map((r) => r.fromName);
      const pick = names.find((n) => !current.includes(n) && !get().friends.friends.some((f) => f.name === n));
      if (!pick) { set({ lastNotice: 'Aucune nouvelle demande de démonstration.' }); return; }
      const req: FriendRequest = { id: `rec-${friendCodeFor(pick)}`, fromId: friendCodeFor(pick), fromName: pick, fromCode: friendCodeFor(pick), at: Date.now(), direction: 'received' };
      persist({ friends: { ...get().friends, requests: [...get().friends.requests, req] } });
      audio.notify('info');
    },
  };
});

/** Capture automatique d'un coup réel (roulette, blackjack, poker, craps) dans les replays du hub. */
export function captureReplay(entry: HistoryEntry, player: string, lang: 'fr' | 'en' = 'fr'): ReplayRecord | null {
  if (!isReplayableGame(entry.game)) return null;
  const rp = makeReplay({ game: entry.game, player, bet: entry.bet, win: entry.win, at: entry.at, steps: buildReplaySteps(entry, lang) });
  const state = useSocial.getState();
  if (state.replays.some((r) => r.at === rp.at && r.game === rp.game && r.bet === rp.bet && r.win === rp.win)) return null;
  const replays = [...state.replays, rp].slice(-30);
  useSocial.setState({ replays });
  saveSocial(storage, { friends: state.friends, invites: state.invites, chat: state.chat, replays, spectators: state.spectators, tableCode: state.tableCode });
  return rp;
}

/** Branche la capture automatique sur les nouveaux coups enregistrés par le profil (tables réelles). */
export function initReplayAutoCapture(): () => void {
  let lastId: string | null = useProfile.getState().profile.history[0]?.id ?? null;
  return useProfile.subscribe((state, prev) => {
    const top = state.profile.history[0];
    if (!top || top.id === lastId || top.id === prev.profile.history[0]?.id) return;
    lastId = top.id;
    captureReplay(top, state.profile.name || 'Joueur', usePolish.getState().lang);
  });
}

initReplayAutoCapture();

export function socialSummary(): { friends: number; requests: number; invites: number; replays: number; spectators: number; code: string } {
  const s = useSocial.getState();
  return { friends: s.friends.friends.length, requests: s.friends.requests.length, invites: s.invites.length, replays: s.replays.length, spectators: s.spectators.length, code: friendCodeFor(useProfile.getState().profile.name || 'Joueur') };
}
