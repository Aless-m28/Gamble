/**
 * Gestionnaire du casino en ligne : présence par salle, tables, matchmaking,
 * machines à sous partagées, nettoyage. Indépendant de Socket.IO pour être testé
 * directement (les tests d'intégration passent par le vrai serveur).
 */
import crypto from 'node:crypto';
import { Table, TABLE_GAMES, DEFAULT_TIMINGS } from './table.js';
import { BOT_PROFILES, pickBots, BOT_LEVEL_KEYS } from './bots.js';
import { resolveSlotSpin, SLOT_MACHINES, SLOT_MIN_BET, SLOT_MAX_BET } from './slots.js';
import { QUICK_MESSAGES, EMOTES } from './chat.js';
import { START_BALANCE } from './store.js';

export const ROOMS = ['hall', 'slots', 'blackjack', 'poker', 'roulette', 'craps', 'tournaments', 'vip', 'bar', 'social', 'corridor'];
export const GAME_ROOM = { roulette: 'roulette', blackjack: 'blackjack', poker: 'poker', baccarat: 'vip', craps: 'craps' };
const BOT_BANK_START = 200000;
/** Alphabet des codes de salle : 6 caractères, sans I, O, 0 ni 1 (aucune ambiguïté). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

/** Code de salle court (6 caractères) tiré cryptographiquement. */
export function generateRoomCode() {
  let out = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) out += ROOM_CODE_ALPHABET[crypto.randomInt(ROOM_CODE_ALPHABET.length)];
  return out;
}

export class Manager {
  constructor({ store, timings = {}, now = () => Date.now(), rng, codeGen } = {}) {
    this.store = store;
    this.timings = { ...DEFAULT_TIMINGS, ...timings };
    this.clock = now;
    this.rng = rng ?? ((n) => crypto.randomInt(n));
    this.codeGen = codeGen ?? generateRoomCode;
    this.tables = new Map();
    this.presence = new Map(); // socketId -> { who, room, x, z, yaw, lastMoveAt }
    this.sessions = new Map(); // playerId -> socketId
    this.botBank = new Map();
    this.jackpots = new Map(SLOT_MACHINES.map((id) => [id, 2500 + (id.length * 137) % 900]));
    this.onTableState = () => {};
    this.onNotice = () => {};
    /** Rappel des parties terminées (progression / XP / succès côté serveur). */
    this.onResult = null;
    this.roundAcc = new Map(); // tableId -> { key, game, label, players: Map(playerId -> { last, debit, credit }) }
    this.dirtyTables = new Set();
    this.bank = {
      get: (id) => {
        if (String(id).startsWith('bot-')) {
          if (!this.botBank.has(id)) this.botBank.set(id, BOT_BANK_START);
          return this.botBank.get(id);
        }
        return this.store.getUser(id)?.balance ?? 0;
      },
      add: (id, delta) => {
        if (String(id).startsWith('bot-')) {
          const next = (this.botBank.get(id) ?? BOT_BANK_START) + delta;
          this.botBank.set(id, next);
          return next;
        }
        const res = this.store.changeBalance(id, delta);
        return res.ok ? res.balance : this.bank.get(id);
      },
    };
  }

  // ============================================================ SESSIONS / PRÉSENCE
  onlineCount() {
    return this.sessions.size;
  }

  attachSocket(playerId, socketId) {
    const prev = this.sessions.get(playerId);
    this.sessions.set(playerId, socketId);
    return prev;
  }

  detachSocket(playerId, socketId) {
    if (this.sessions.get(playerId) === socketId) this.sessions.delete(playerId);
  }

  joinRoom(socketId, who, room) {
    if (!ROOMS.includes(room)) return { ok: false, error: 'Salle inconnue.' };
    const entry = this.presence.get(socketId) ?? { x: 0, z: 0, yaw: 0, lastMoveAt: 0 };
    const prevRoom = entry.room;
    entry.who = who;
    entry.room = room;
    this.presence.set(socketId, entry);
    return { ok: true, prevRoom };
  }

  leavePresence(socketId) {
    const entry = this.presence.get(socketId);
    this.presence.delete(socketId);
    return entry?.room ?? null;
  }

  /** Déplacement d'un joueur, limité côté serveur (10 messages/s maximum). */
  move(socketId, data, now = this.clock()) {
    const entry = this.presence.get(socketId);
    if (!entry || !data || typeof data !== 'object') return false;
    if (now - entry.lastMoveAt < 80) return false;
    const { x, z, yaw } = data;
    if (![x, z, yaw].every((v) => typeof v === 'number' && Number.isFinite(v))) return false;
    if (Math.abs(x) > 45 || z < -30 || z > 26) return false;
    entry.x = x;
    entry.z = z;
    entry.yaw = yaw;
    entry.lastMoveAt = now;
    return true;
  }

  roomPlayers(room, excludeSocketId = null) {
    const out = [];
    for (const [socketId, e] of this.presence) {
      if (e.room !== room || socketId === excludeSocketId || !e.who) continue;
      out.push({ socketId, id: e.who.id, name: e.who.pseudo, avatar: e.who.avatar, level: e.who.level, title: e.who.title, frame: e.who.frame, color: e.who.color, badges: e.who.badges, x: e.x, z: e.z, yaw: e.yaw, bot: false });
    }
    // Les bots attablés dans la salle sont aussi visibles.
    for (const t of this.tables.values()) {
      if (GAME_ROOM[t.game] !== room) continue;
      t.seats.forEach((s, i) => {
        if (s && s.isBot) out.push({ socketId: `bot-${t.id}-${i}`, id: `bot:${t.id}:${s.id}`, name: s.name, avatar: s.avatar, level: s.level, x: 0, z: 0, yaw: 0, bot: true, seated: true });
      });
    }
    return out;
  }

  onlineList() {
    const out = [];
    for (const [playerId, socketId] of this.sessions) {
      const u = this.store.getUser(playerId);
      const p = this.presence.get(socketId);
      if (!u) continue;
      const pub = this.store.publicProfile(u);
      out.push({ id: u.id, pseudo: u.pseudo, avatar: u.avatar, level: pub.level, balance: u.balance, room: p?.room ?? 'hall', title: pub.title, frame: pub.frame, color: pub.color, badges: pub.badges });
    }
    return out;
  }

  // ============================================================ TABLES
  listTables(viewerId = null) {
    const out = [];
    for (const t of this.tables.values()) {
      if (t.isPrivate && !t.seats.some((s) => s && s.id === viewerId)) continue;
      out.push(t.summary());
    }
    return out;
  }

  getTable(id) {
    return this.tables.get(id) ?? null;
  }

  /** Code 6 caractères non ambigu, unique parmi les tables ouvertes. */
  makeUniqueCode() {
    const inUse = (c) => [...this.tables.values()].some((t) => t.code === c);
    for (let i = 0; i < 50; i += 1) {
      const raw = String(this.codeGen() ?? '').trim().toUpperCase();
      if (raw.length === ROOM_CODE_LENGTH && !inUse(raw)) return raw;
    }
    let code = generateRoomCode();
    while (inUse(code)) code = generateRoomCode();
    return code;
  }

  createTable({ game, name, isPrivate = false, waitForHost = false, minBet = 10, maxBet = 500, mode = 'cash', owner = null, bots = 0, botLevel = null } = {}) {
    if (!TABLE_GAMES.includes(game)) return { ok: false, error: 'Jeu inconnu.' };
    if (waitForHost && !['poker', 'blackjack'].includes(game)) return { ok: false, error: 'Salle par code disponible pour le poker et le blackjack.' };
    if (waitForHost && !owner) return { ok: false, error: 'Hôte requis pour créer une salle.' };
    if (!Number.isInteger(minBet) || minBet < 1 || minBet > 100000) return { ok: false, error: 'Mise minimale invalide.' };
    if (!Number.isInteger(maxBet) || maxBet < minBet || maxBet > 100000) return { ok: false, error: 'Mise maximale invalide.' };
    const cleanName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 40) : `Table de ${game}`;
    const id = `t_${crypto.randomBytes(4).toString('hex')}`;
    const now = this.clock();
    const byCode = !!isPrivate || !!waitForHost;
    const code = byCode ? this.makeUniqueCode() : null;
    const table = new Table({
      id, game, name: cleanName, isPrivate: byCode, code, waitForHost: !!waitForHost, hostId: owner?.id ?? null,
      minBet, maxBet, mode, buyIn: Math.max(minBet * 20, 500),
      timings: this.timings, rng: this.rng, bank: this.bank, now,
    });
    this.tables.set(id, table);
    if (owner) {
      const res = table.join({ id: owner.id, pseudo: owner.pseudo, avatar: owner.avatar, level: owner.level, code: table.code });
      if (!res.ok) {
        this.tables.delete(id);
        return res;
      }
    }
    if (bots > 0 && !waitForHost) {
      const level = BOT_LEVEL_KEYS.includes(botLevel) ? botLevel : null;
      table.fillBots(pickBots(bots, level));
    }
    if (!waitForHost && table.phase === 'waiting' && table.game !== 'poker') table.tick(now);
    this.markDirty(id);
    return { ok: true, table, code: table.code };
  }

  joinTable(player, { tableId = null, code = null } = {}) {
    let table = tableId ? this.tables.get(tableId) : null;
    if (!table && code) {
      const wanted = String(code).trim().toUpperCase();
      table = [...this.tables.values()].find((t) => t.code === wanted) ?? null;
    }
    if (!table) return { ok: false, error: 'Table introuvable ou fermée.' };
    if (table.isPrivate && !table.seats.some((s) => s && s.id === player.id) && table.code !== String(code ?? '').trim().toUpperCase()) {
      return { ok: false, error: "Code d'invitation incorrect." };
    }
    const res = table.join({ id: player.id, pseudo: player.pseudo, avatar: player.avatar, level: player.level, code: table.code });
    if (!res.ok) return res;
    table.tick(this.clock());
    this.markDirty(table.id);
    return { ok: true, table, seat: res.seat };
  }

  leaveTable(playerId, tableId = null) {
    if (tableId) {
      const t = this.tables.get(tableId);
      if (t) {
        t.leave(playerId, this.clock());
        this.markDirty(t.id);
      }
      return { ok: true };
    }
    for (const t of this.tables.values()) {
      if (t.seatOf(playerId) >= 0) {
        t.leave(playerId, this.clock());
        this.markDirty(t.id);
      }
    }
    return { ok: true };
  }

  /** Matchmaking simple : table publique avec de vrais joueurs d'abord, sinon nouvelle table avec bots. */
  quickMatch(player, { game, mode = 'cash' } = {}) {
    if (!TABLE_GAMES.includes(game)) return { ok: false, error: 'Jeu inconnu.' };
    const wantedMode = game === 'poker' ? (mode === 'sng' ? 'sng' : 'cash') : null;
    const current = this.tableOf(player.id);
    if (current) return { ok: true, table: current, alreadySeated: true };
    let best = null;
    for (const t of this.tables.values()) {
      if (t.game !== game || t.isPrivate || t.finishedAt || t.phase === 'lobby') continue;
      if (wantedMode && t.mode !== wantedMode) continue;
      if (t.playerCount >= t.maxSeats) continue;
      if (!t.seats.some((s) => s && !s.isBot)) continue; // attend au moins un humain pour rejoindre
      if (!best || t.playerCount > best.playerCount) best = t;
    }
    if (best) {
      const res = this.joinTable(player, { tableId: best.id });
      if (res.ok) return res;
    }
    const bots = game === 'poker' ? (wantedMode === 'sng' ? 2 : 2) : 2;
    return this.createTable({ game, name: `Table publique de ${game}`, isPrivate: false, minBet: game === 'poker' ? 10 : 10, maxBet: 500, mode: wantedMode ?? 'cash', owner: player, bots });
  }

  tableOf(playerId) {
    for (const t of this.tables.values()) if (t.seatOf(playerId) >= 0) return t;
    return null;
  }

  markDirty(id) {
    this.dirtyTables.add(id);
  }

  /** Boucle serveur (appelée toutes les 250 ms) : fait avancer les tables et nettoie. */
  tick(now = this.clock()) {
    const broadcast = new Set();
    for (const [id, t] of this.tables) {
      const before = `${t.phase}:${t.roundId}:${t.handNo}:${t.actor}:${t.hand?.phase}`;
      const events = t.tick(now);
      for (const ev of events) {
        if (ev.type === 'notice' && ev.playerId) this.onNotice(ev.playerId, ev.text);
        broadcast.add(id);
      }
      // Les bots en poker jouent pendant le tick : on rediffuse aussi quand l'état change.
      const after = `${t.phase}:${t.roundId}:${t.handNo}:${t.actor}:${t.hand?.phase}`;
      if (before !== after || this.dirtyTables.has(id)) broadcast.add(id);
      if (t.humans.length === 0) {
        const since = t.emptySince ?? now;
        const finishedOld = t.finishedAt && now - t.finishedAt > this.timings.tableTtlMs;
        if (now - since > this.timings.emptyMs || finishedOld) {
          for (const s of t.seats) if (s && s.isBot) this.botBank.delete(s.id);
          this.tables.delete(id);
          broadcast.delete(id);
          this.dirtyTables.delete(id);
        }
      }
    }
    this.dirtyTables.clear();
    for (const id of broadcast) {
      const t = this.tables.get(id);
      if (t) this.onTableState(t);
    }
    this.collectTableResults();
    return broadcast;
  }

  /**
   * Suit les variations de solde des joueurs réels assis à une table, par manche / main.
   * À chaque changement de manche, la partie est enregistrée (mise = débits, gain = crédits).
   * Les achats de tapis et remboursements de siège ne comptent pas comme des pertes.
   */
  collectTableResults() {
    for (const [tid, t] of this.tables) {
      const players = t.seats.filter((s) => s && !s.isBot).map((s) => s.id);
      if (players.length === 0) continue;
      const key = t.game === 'poker' ? `hand-${t.handNo ?? 0}` : `round-${t.roundId ?? 0}`;
      let acc = this.roundAcc.get(tid);
      if (!acc || acc.key !== key) {
        if (acc) this.flushRound(tid);
        acc = { key, game: t.game, mode: t.mode, label: t.name, finished: () => !!t.finishedAt, players: new Map() };
        this.roundAcc.set(tid, acc);
      }
      for (const pid of players) {
        const bal = this.bank.get(pid);
        let p = acc.players.get(pid);
        if (!p) {
          p = { last: bal, debit: 0, credit: 0 };
          acc.players.set(pid, p);
          continue;
        }
        const delta = bal - p.last;
        if (delta > 0) p.credit += delta;
        else if (delta < 0) p.debit += -delta;
        p.last = bal;
      }
    }
    for (const tid of [...this.roundAcc.keys()]) {
      if (!this.tables.has(tid)) this.flushRound(tid);
    }
  }

  flushRound(tid) {
    const acc = this.roundAcc.get(tid);
    if (!acc) return;
    this.roundAcc.delete(tid);
    if (typeof this.onResult !== 'function') return;
    for (const [pid, p] of acc.players) {
      if (p.debit === 0 && p.credit === 0) continue;
      const sngWin = acc.game === 'poker' && acc.mode === 'sng' && acc.finished() && p.credit > p.debit;
      this.onResult(pid, { game: acc.game, label: acc.label, bet: p.debit, win: p.credit, detail: '', online: true, sngWin });
    }
  }

  // ============================================================ MACHINES À SOUS
  slotsState() {
    return {
      jackpots: Object.fromEntries(this.jackpots),
      machines: SLOT_MACHINES,
      minBet: SLOT_MIN_BET,
      maxBet: SLOT_MAX_BET,
    };
  }

  /** Tour de machine à sous autoritaire : débit, tirage serveur, gain, cagnotte partagée. */
  spin(playerId, { machineId, bet } = {}) {
    if (!SLOT_MACHINES.includes(machineId)) return { ok: false, error: 'Machine inconnue.' };
    if (!Number.isInteger(bet) || bet < SLOT_MIN_BET || bet > SLOT_MAX_BET || bet % 10 !== 0) {
      return { ok: false, error: `Mise invalide : multiple de 10 entre ${SLOT_MIN_BET} et ${SLOT_MAX_BET} RC.` };
    }
    if (this.bank.get(playerId) < bet) return { ok: false, error: 'Solde insuffisant.' };
    const pool = this.jackpots.get(machineId);
    const res = resolveSlotSpin(bet, pool, this.rng);
    this.bank.add(playerId, -bet);
    if (res.win > 0) this.bank.add(playerId, res.win);
    this.jackpots.set(machineId, res.poolAfter);
    const user = this.store.getUser(playerId);
    if (typeof this.onResult === 'function') {
      try {
        this.onResult(playerId, { game: 'slots', label: machineId, bet, win: res.win, jackpot: res.jackpot, detail: '', online: true });
      } catch (err) {
        console.error('onResult', err);
      }
    }
    return { ok: true, spin: { machineId, reels: res.reels, bet, win: res.win, jackpot: res.jackpot, multiplier: res.multiplier }, player: { id: playerId, pseudo: user?.pseudo ?? 'Joueur', avatar: user?.avatar ?? 'fox' }, balance: this.bank.get(playerId), pool: res.poolAfter };
  }
}

export { START_BALANCE, QUICK_MESSAGES, EMOTES, BOT_PROFILES };
