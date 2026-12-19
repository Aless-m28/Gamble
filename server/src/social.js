/**
 * Phase bonus 10 — Social côté serveur (autoritaire) : amis par code, demandes,
 * invitations à une table privée, chat de salon modéré/anti-spam, spectateurs,
 * classements par salle et par jeu, replays partageables, objets méta 3D.
 * Miroir de src/games/social/social.ts.
 */
export const CHAT_MAX = 160;
export const CHAT_RATE_MS = 900;
export const CHAT_DUP_MS = 8000;
export const EMOTE_WHEEL = ['😀', '😂', '😮', '😎', '🤑', '😭', '👏', '🔥', '🍀', '🎲', '♠️', '♥️', '👑', '💎', '🤝', '🎉'];
export const QUICK_REACTIONS = ['👍', '🔥', '😂', '😮', '👏', '💯'];
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function friendCodeFor(name) {
  let h = 2166136261;
  const clean = String(name ?? 'joueur').trim().toLowerCase() || 'joueur';
  for (let i = 0; i < clean.length; i++) { h ^= clean.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let out = '';
  for (let i = 0; i < 6; i++) { out += CODE_ALPHABET[h % CODE_ALPHABET.length]; h = Math.floor(h / CODE_ALPHABET.length) + 977 * (i + 1); }
  return out;
}
export function isFriendCode(code) { return /^[A-HJ-NP-Z2-9]{6}$/.test(String(code ?? '').trim().toUpperCase()); }

export function emptySocial() {
  return { friends: [], requests: [], invites: [], replays: [], spectators: {}, chatGuard: { lastAt: 0, lastText: '' }, rooms: {} };
}
export function ensureSocial(user) {
  if (!user.social || typeof user.social !== 'object') user.social = emptySocial();
  const s = user.social;
  for (const k of Object.keys(emptySocial())) if (s[k] === undefined) s[k] = emptySocial()[k];
  return s;
}

/** Envoie une demande d'ami (par code ou pseudo). Refuse soi-même, doublons, déjà amis. */
export function sendFriendRequest(user, input = {}, now = Date.now()) {
  const s = ensureSocial(user);
  const myName = user.pseudo || 'Joueur';
  const myCode = friendCodeFor(myName);
  const name = String(input.name ?? '').trim().slice(0, 16);
  const rawCode = String(input.code ?? '').trim().toUpperCase();
  if (!name && !isFriendCode(rawCode)) return { ok: false, error: 'Entrez un pseudo ou un code d’ami valide (6 caractères).' };
  const code = isFriendCode(rawCode) ? rawCode : friendCodeFor(name);
  if (code === myCode) return { ok: false, error: 'Vous ne pouvez pas vous ajouter vous-même.' };
  if (s.friends.some((f) => f.code === code)) return { ok: false, error: 'Cette personne est déjà votre amie.' };
  if (s.requests.some((r) => r.code === code && r.direction === 'sent')) return { ok: false, error: 'Demande déjà envoyée.' };
  const req = { id: `sent-${code}`, code, name: name || `Joueur ${code.slice(0, 2)}`, at: now, direction: 'sent' };
  s.requests.push(req);
  return { ok: true, request: req };
}

/** Réception d'une demande (envoyée par un autre joueur côté serveur). */
export function receiveFriendRequest(user, from, now = Date.now()) {
  const s = ensureSocial(user);
  const code = isFriendCode(from.code) ? from.code.toUpperCase() : friendCodeFor(from.name || 'Ami');
  if (code === friendCodeFor(user.pseudo || 'Joueur')) return { ok: false, error: 'Vous ne pouvez pas vous ajouter vous-même.' };
  if (s.friends.some((f) => f.code === code)) return { ok: false, error: 'Déjà ami.' };
  if (s.requests.some((r) => r.code === code && r.direction === 'received')) return { ok: false, error: 'Demande déjà reçue.' };
  const req = { id: `rec-${code}`, code, name: String(from.name ?? 'Ami').slice(0, 16), at: now, direction: 'received' };
  s.requests.push(req);
  return { ok: true, request: req };
}

export function respondFriendRequest(user, requestId, accept, now = Date.now()) {
  const s = ensureSocial(user);
  const req = s.requests.find((r) => r.id === requestId);
  if (!req) return { ok: false, error: 'Demande introuvable.' };
  s.requests = s.requests.filter((r) => r.id !== requestId);
  if (!accept) return { ok: true, accepted: false };
  if (!s.friends.some((f) => f.code === req.code)) {
    s.friends.push({ id: `f-${req.code}`, name: req.name, code: req.code, status: 'offline', since: now });
  }
  return { ok: true, accepted: true, friend: s.friends.find((f) => f.code === req.code) };
}

export function removeFriend(user, friendId) {
  const s = ensureSocial(user);
  if (!s.friends.some((f) => f.id === friendId)) return { ok: false, error: 'Ami introuvable.' };
  s.friends = s.friends.filter((f) => f.id !== friendId);
  return { ok: true };
}

/** Invitation à une table privée : code de table partagé. */
export function inviteFriend(user, input = {}, now = Date.now()) {
  const s = ensureSocial(user);
  const myName = user.pseudo || 'Joueur';
  const myCode = friendCodeFor(myName);
  const toCode = isFriendCode(input.toCode) ? String(input.toCode).toUpperCase() : '';
  const toName = String(input.toName ?? '').trim().slice(0, 16);
  if (!toCode && !toName) return { ok: false, error: 'Destinataire requis.' };
  if (toCode === myCode) return { ok: false, error: 'Vous ne pouvez pas vous inviter vous-même.' };
  const game = ['poker', 'blackjack', 'roulette'].includes(input.game) ? input.game : 'poker';
  const tableCode = /^[A-Z0-9]{4,12}$/.test(String(input.code ?? '')) ? String(input.code) : `${friendCodeFor(myName).slice(0, 3)}${now.toString(36).toUpperCase().slice(-3).padStart(3, '0')}`.slice(0, 6);
  const inv = { id: `inv-${now.toString(36)}-${friendCodeFor(toName || toCode)}`, fromName: myName.slice(0, 16), fromCode: myCode, toName: toName || `Joueur ${toCode.slice(0, 2)}`, toCode: toCode || friendCodeFor(toName), game, tableCode, at: now, status: 'pending' };
  s.invites = [inv, ...s.invites].slice(0, 40);
  return { ok: true, invite: inv };
}

export function respondInvite(user, inviteId, accept) {
  const s = ensureSocial(user);
  const inv = s.invites.find((i) => i.id === inviteId);
  if (!inv) return { ok: false, error: 'Invitation introuvable.' };
  if (inv.status !== 'pending') return { ok: false, error: 'Invitation déjà traitée.' };
  inv.status = accept ? 'accepted' : 'refused';
  return { ok: true, invite: inv };
}

/** Chat de salon : filtre, anti-spam (délai + doublon), liens interdits. */
export function moderateChat(user, raw, now = Date.now()) {
  const s = ensureSocial(user);
  const text = String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, error: 'Message vide.' };
  if (text.length > CHAT_MAX) return { ok: false, error: `Message trop long (${CHAT_MAX} caractères maximum).` };
  if (/(https?:\/\/|www\.|\.com|\.fr|\.net|\.io)/i.test(text)) return { ok: false, error: 'Les liens ne sont pas autorisés.' };
  if (now - (s.chatGuard.lastAt || 0) < CHAT_RATE_MS) return { ok: false, error: 'Trop vite ! Laissez un instant entre deux messages.' };
  if ((s.chatGuard.lastText || '').toLowerCase() === text.toLowerCase() && now - (s.chatGuard.lastAt || 0) < CHAT_DUP_MS) return { ok: false, error: 'Message identique répété.' };
  s.chatGuard = { lastAt: now, lastText: text };
  return { ok: true, text };
}

export function makeReaction(emoji, from, now = Date.now()) {
  const safe = QUICK_REACTIONS.includes(emoji) || EMOTE_WHEEL.includes(emoji) ? emoji : '👍';
  return { id: `rx-${now.toString(36)}-${Math.floor(Math.random() * 999)}`, emoji: safe, from: String(from ?? 'Joueur').slice(0, 16), at: now };
}

// ------------------------------------------------------------------ SPECTATEURS
export function addSpectator(user, tableId, name, now = Date.now()) {
  const s = ensureSocial(user);
  const key = String(tableId ?? '').slice(0, 40);
  if (!key) return { ok: false, error: 'Table invalide.' };
  const clean = String(name ?? '').trim().slice(0, 16);
  if (clean.length < 2) return { ok: false, error: 'Pseudo de spectateur invalide.' };
  const list = s.spectators[key] ?? [];
  if (list.length >= 12) return { ok: false, error: 'La table est pleine de spectateurs.' };
  if (list.some((x) => x.name.toLowerCase() === clean.toLowerCase())) return { ok: false, error: 'Ce spectateur regarde déjà la table.' };
  const sp = { id: `sp-${now.toString(36)}-${friendCodeFor(clean)}`, name: clean, since: now };
  s.spectators[key] = [...list, sp];
  return { ok: true, spectator: sp, spectators: s.spectators[key], hidden: false };
}
export function removeSpectator(user, tableId, id) {
  const s = ensureSocial(user);
  const key = String(tableId ?? '').slice(0, 40);
  const list = s.spectators[key] ?? [];
  if (id && !list.some((x) => x.id === id)) return { ok: false, error: 'Spectateur introuvable.' };
  s.spectators[key] = id ? list.filter((x) => x.id !== id) : [];
  return { ok: true, spectators: s.spectators[key] };
}

// ------------------------------------------------------------------ CLASSEMENTS
export function boardRangeStart(range, now = Date.now()) {
  if (range === 'season') return Date.UTC(2026, 10, 1);
  const d = new Date(now);
  if (range === 'day') return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const day = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day).getTime();
}
export function aggregateBoard(entries, opts = {}) {
  const now = opts.now ?? Date.now();
  const range = ['day', 'week', 'season'].includes(opts.range) ? opts.range : 'week';
  const from = boardRangeStart(range, now);
  const to = range === 'season' ? Date.UTC(2027, 2, 1) : now + 1;
  const map = new Map();
  for (const e of entries ?? []) {
    if (!e || e.at < from || e.at >= to) continue;
    if (opts.room && opts.room !== 'toutes' && e.room !== opts.room) continue;
    if (opts.game && opts.game !== 'tous' && e.game !== opts.game) continue;
    const cur = map.get(e.name) ?? { score: 0, games: 0, win: 0 };
    cur.score += Math.max(0, (e.win || 0) - (e.bet || 0));
    cur.games += 1;
    if (e.win > e.bet) cur.win += 1;
    map.set(e.name, cur);
  }
  return Array.from(map.entries()).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.score - a.score || b.win - a.win || a.name.localeCompare(b.name)).slice(0, opts.limit ?? 20).map((r, i) => ({ rank: i + 1, ...r }));
}

// ------------------------------------------------------------------ REPLAY
const REPLAY_GAMES = ['roulette', 'blackjack', 'poker', 'craps'];
export function makeReplay(input = {}, now = Date.now()) {
  const game = REPLAY_GAMES.includes(input.game) ? input.game : 'roulette';
  const at = Number(input.at) || now;
  const steps = Array.isArray(input.steps) ? input.steps.slice(0, 40).map((s, index) => ({ index, label: String(s.label ?? '').slice(0, 40), detail: String(s.detail ?? '').slice(0, 160), pot: typeof s.pot === 'number' ? s.pot : undefined, win: typeof s.win === 'number' ? s.win : undefined })) : [];
  return { id: `rp-${game}-${at.toString(36)}-${friendCodeFor(`${input.player || 'Joueur'}-${at}-${steps.length}`)}`, game, at, player: String(input.player || 'Joueur').slice(0, 16), bet: Math.max(0, Math.round(Number(input.bet) || 0)), win: Math.max(0, Math.round(Number(input.win) || 0)), steps };
}
export function replayCode(rp) {
  const payload = `${rp.game}:${rp.at.toString(36)}:${rp.bet}:${rp.win}:${rp.steps.length}:${rp.player}`.toLowerCase();
  let h = 5381;
  for (let i = 0; i < payload.length; i++) h = ((h * 33) ^ payload.charCodeAt(i)) >>> 0;
  return `${payload}:${h.toString(36)}`.toUpperCase();
}
export function isReplayCode(code) {
  const parts = String(code ?? '').trim().toUpperCase().split(':');
  if (parts.length !== 7) return false;
  const [game, , bet, win, steps, , check] = parts;
  if (!['ROULETTE', 'BLACKJACK', 'POKER', 'CRAPS'].includes(game)) return false;
  if (![bet, win, steps].every((x) => /^\d+$/.test(x))) return false;
  let h = 5381;
  const payload = parts.slice(0, 6).join(':').toLowerCase();
  for (let i = 0; i < payload.length; i++) h = ((h * 33) ^ payload.charCodeAt(i)) >>> 0;
  return h.toString(36).toUpperCase() === check;
}
/** Capture automatique d'un coup réel : construit les étapes puis enregistre le replay. */
export function replayFromRound(user, round, now = Date.now()) {
  const game = ['roulette', 'blackjack', 'poker', 'craps'].includes(round?.game) ? round.game : null;
  if (!game) return { ok: false, error: 'Jeu non replayable.' };
  const bet = Math.max(0, Math.round(Number(round.bet) || 0));
  const win = Math.max(0, Math.round(Number(round.win) || 0));
  const setLabel = { roulette: 'La roue tourne et la bille s’arrête', blackjack: 'Distribution des cartes et décision du joueur', poker: 'Mise, flop, turn et rivière', craps: 'Lancer des dés' }[game];
  const detail = typeof round.detail === 'string' && round.detail ? round.detail.slice(0, 120) : win > 0 ? `Gain : ${win} RC` : 'Aucun gain sur ce coup';
  const steps = [
    { label: `Mise placée : ${bet} RC`, detail: `${game} · mise ${bet} RC` },
    { label: setLabel, detail: typeof round.label === 'string' ? round.label.slice(0, 80) : game },
    { label: 'Résultat du coup', detail, win },
    { label: 'Crédit des gains', detail: win > 0 ? `+${win} RC` : '0 RC', win },
  ];
  const saved = saveReplay(user, { game, bet, win, steps, at: Number(round.at) || now }, now);
  return saved;
}

export function saveReplay(user, input, now = Date.now()) {
  const s = ensureSocial(user);
  const rp = makeReplay({ ...input, player: user.pseudo || input?.player || 'Joueur' }, now);
  s.replays = [...s.replays.filter((r) => r.id !== rp.id), rp].slice(-30);
  return { ok: true, replay: rp, code: replayCode(rp) };
}
export function loadReplayByCode(user, code) {
  const s = ensureSocial(user);
  const clean = String(code ?? '').trim().toUpperCase();
  if (!isReplayCode(clean)) return { ok: false, error: 'Code de replay invalide.' };
  const rp = s.replays.find((r) => replayCode(r) === clean);
  if (!rp) return { ok: false, error: 'Replay introuvable sur ce serveur.' };
  return { ok: true, replay: rp, code: clean };
}

// ------------------------------------------------------------------ MÉTA 3D
export const TABLE_FELT_3D = {
  'table-classic': '#0f5a38', 'table-bordeaux': '#4a1224', 'table-night': '#10224a', 'table-gold': '#2a2214',
  'table-ocean': '#0d3a66', 'table-sunset': '#7a2c4a', 'table-galaxy': '#1e1a52', 'table-emerald': '#0f6a4a',
};
export function meta3DLook(input = {}) {
  const table = String(input.table ?? 'table-classic');
  const effect = ['victory-tempest', 'tempest'].includes(input.effect) ? 'tempest' : ['victory-royal', 'royal'].includes(input.effect) ? 'royal' : ['victory-gold', 'gold'].includes(input.effect) ? 'gold' : 'none';
  const emote = ['😀', '😂', '😮', '😎', '🤑', '👏', '🔥', '🍀'].includes(input.emote) ? input.emote : '😀';
  return { felt: TABLE_FELT_3D[table] ?? TABLE_FELT_3D[`table-${table}`] ?? TABLE_FELT_3D['table-classic'], effect, emote, name: String(input.name ?? 'Joueur').slice(0, 16) };
}
