/**
 * Point d'entrée du serveur Royale Casino : HTTP (santé) + Socket.IO.
 * Le serveur est autoritaire : il valide les intentions, tire l'aléatoire,
 * tient les soldes et diffuse les états. Le frontend n'est qu'un afficheur.
 */
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { Store } from './store.js';
import { Manager, ROOMS } from './manager.js';
import { ChatLimiter, filterText, filterQuick, QUICK_MESSAGES, EMOTES } from './chat.js';
import { TABLE_GAMES } from './table.js';
import { BOT_PROFILES } from './bots.js';
import { TOURNAMENT_ENTRY_FEE, dayKey, playBingo, playTournament, spinDailyWheel } from './bonus.js';
import {
  claimPass, buyPremiumPass, buyMetaItem, equipMetaItem, setShowcaseBio, claimQuestStep, claimJackpotBonus,
  claimAlbumCompletion, craftCommonCard, noteBonusActivity, ensureMeta, seasonAt, passXpFor, passTierFor,
} from './meta.js';
import {
  ensureSocial, sendFriendRequest, receiveFriendRequest, respondFriendRequest, removeFriend, inviteFriend, respondInvite,
  moderateChat, makeReaction, addSpectator, removeSpectator, aggregateBoard, saveReplay, loadReplayByCode, meta3DLook,
} from './social.js';
import { friendCodeFor } from './social.js';
import {
  ensureProg, publicProg, recordGame, claimDaily, claimMission, claimSafety, buyItem, equipItem,
  claimOffline, linkSolo, mirrorCosmetics, leaderboard, missionDef,
} from './progression.js';
import { PASSWORD_MIN, PASSWORD_MAX, PASSWORD_ERROR } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ORIGINS = [
  'https://aless-m28.github.io',
  'http://localhost:5173', 'http://localhost:3000', 'http://localhost:4173',
  'http://127.0.0.1:5173', 'http://127.0.0.1:3000', 'http://127.0.0.1:4173',
];

export function createCasinoServer(options = {}) {
  const allowedOrigins = (options.allowedOrigins ?? (process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_ORIGINS));
  const storeFile = options.storeFile ?? process.env.DATA_FILE ?? path.join(__dirname, '..', 'data', 'db.json');
  const store = new Store(storeFile);
  const manager = new Manager({ store, timings: options.timings, now: options.now, rng: options.rng, codeGen: options.codeGen });
  const limiter = new ChatLimiter();
  const actionLog = new Map(); // socketId -> timestamps
  const authLog = new Map(); // adresse IP -> timestamps des tentatives d'authentification
  const AUTH_WINDOW_MS = 30000;
  const AUTH_MAX_ATTEMPTS = 30;
  const roomSets = new Map(); // room -> Set<socketId>
  const chatHistory = new Map(); // room -> last messages

  const httpServer = http.createServer((req, res) => {
    if (req.url === '/health' || req.url === '/') {
      const body = JSON.stringify({ ok: true, name: 'royale-casino-server', online: manager.onlineCount(), tables: manager.tables.size, uptime: Math.round(process.uptime()) });
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(body);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'not_found' }));
  });

  const io = new Server(httpServer, {
    cors: { origin: (origin, cb) => (!origin || allowedOrigins.includes(origin) ? cb(null, true) : cb(new Error('Origin non autorisée'))), methods: ['GET', 'POST'] },
    serveClient: false,
  });

  const nowMs = () => (options.now ? options.now() : Date.now());

  function lobbyPayload() {
    return { online: manager.onlineCount(), onlineList: manager.onlineList(), tables: manager.listTables(), rooms: ROOMS, quick: QUICK_MESSAGES, emotes: EMOTES, bots: BOT_PROFILES.length };
  }

  function emitLobby() {
    for (const [playerId] of manager.sessions) {
      const sid = manager.sessions.get(playerId);
      const sock = io.sockets.sockets.get(sid);
      if (sock) sock.emit('lobby', lobbyPayload());
    }
  }

  function emitProfile(playerId) {
    const sid = manager.sessions.get(playerId);
    const u = store.getUser(playerId);
    const sock = sid ? io.sockets.sockets.get(sid) : null;
    if (sock && u) sock.emit('profile', store.publicProfile(u));
  }

  /** Envoie la progression complète (XP, succès, équipement, inventaire, historique) au joueur. */
  function emitProg(playerId) {
    const sid = manager.sessions.get(playerId);
    const u = store.getUser(playerId);
    const sock = sid ? io.sockets.sockets.get(sid) : null;
    if (!sock || !u) return;
    const prog = ensureProg(u);
    sock.emit('prog:update', { ...publicProg(u), balance: u.balance, inventory: prog.inventory, equipped: prog.equipped });
  }

  /** Notifie le joueur d'un message de progression (toast). */
  function notice(playerId, text) {
    const sid = manager.sessions.get(playerId);
    const sock = sid ? io.sockets.sockets.get(sid) : null;
    if (sock) sock.emit('notice', { text, tone: 'win' });
  }

  /** Enregistre une partie en ligne (autoritaire) : stats, XP, succès, récompenses. */
  function applyOnlineResult(playerId, input) {
    const user = store.getUser(playerId);
    if (!user) return;
    const res = recordGame(user, input, nowMs());
    let changed = true;
    if (res.reward > 0) {
      const bal = store.changeBalance(playerId, res.reward);
      if (bal.ok) changed = true;
    }
    if (res.unlocked.length > 0) {
      for (const ach of res.unlocked) notice(playerId, `Succès débloqué : ${ach.name} (+${ach.xp} XP${ach.reward ? `, +${ach.reward} RC` : ''})`);
    }
    if (changed) {
      store.save();
      emitProfile(playerId);
      emitProg(playerId);
    }
  }
  manager.onResult = (playerId, input) => {
    try {
      applyOnlineResult(playerId, input);
    } catch (err) {
      console.error('onResult', err);
    }
  };

  manager.onTableState = (table) => {
    for (const [playerId, sid] of manager.sessions) {
      if (table.seatOf(playerId) < 0) continue;
      const sock = io.sockets.sockets.get(sid);
      if (!sock) continue;
      sock.emit('table:state', { table: table.publicState(playerId) });
      const u = store.getUser(playerId);
      if (u) sock.emit('profile', store.publicProfile(u));
    }
  };
  manager.onNotice = (playerId, text) => {
    const sid = manager.sessions.get(playerId);
    const sock = sid ? io.sockets.sockets.get(sid) : null;
    if (sock) sock.emit('notice', { text });
  };

  /** Identité publique d'un joueur (pseudo, avatar, niveau, titre, cadre, couleur, badges). */
  function whoOf(user) {
    const p = store.publicProfile(user);
    return { id: p.id, pseudo: p.pseudo, avatar: p.avatar, level: p.level, title: p.title, frame: p.frame, color: p.color, badges: p.badges };
  }

  function emitToRoom(room, event, payload) {
    const set = roomSets.get(room);
    if (!set) return;
    for (const sid of set) {
      const sock = io.sockets.sockets.get(sid);
      if (sock) sock.emit(event, payload);
    }
  }

  function emitTableChat(table, msg) {
    for (const [playerId, sid] of manager.sessions) {
      if (table.seatOf(playerId) < 0) continue;
      const sock = io.sockets.sockets.get(sid);
      if (sock) sock.emit('table:chat', msg);
    }
  }

  function allowAuth(ip, now) {
    const key = String(ip || 'unknown');
    const list = (authLog.get(key) ?? []).filter((t) => now - t < AUTH_WINDOW_MS);
    if (list.length >= AUTH_MAX_ATTEMPTS) {
      authLog.set(key, list);
      return false;
    }
    list.push(now);
    authLog.set(key, list);
    return true;
  }

  function allowAction(socketId, now) {
    const list = (actionLog.get(socketId) ?? []).filter((t) => now - t < 2000);
    if (list.length >= 15) return false;
    if (list.length > 0 && now - list[list.length - 1] < 40) return false;
    list.push(now);
    actionLog.set(socketId, list);
    return true;
  }

  function removeFromRoom(socketId, room) {
    if (!room) return;
    const set = roomSets.get(room);
    if (set) {
      set.delete(socketId);
      if (set.size === 0) roomSets.delete(room);
    }
  }

  function leaveCurrentPresence(socket) {
    const prev = manager.leavePresence(socket.id);
    removeFromRoom(socket.id, prev);
  }

  io.on('connection', (socket) => {
    let playerId = null;
    let pseudo = null;

    // Filet de sécurité : un payload malformé (null, type primitif…) ne doit jamais faire tomber le serveur.
    const rawOn = socket.on.bind(socket);
    socket.on = (event, handler) => rawOn(event, (...args) => {
      try {
        return handler(...args);
      } catch (err) {
        console.error(`socket ${event}`, err);
        const ack = args.find((a) => typeof a === 'function');
        if (ack) {
          try { ack({ ok: false, error: 'Requête invalide.' }); } catch { /* rien */ }
        }
        return undefined;
      }
    });

    const requireAuth = () => {
      if (!playerId) {
        socket.emit('notice', { text: 'Authentifiez-vous pour jouer en ligne.' });
        return false;
      }
      return true;
    };

    socket.on('auth', (payload, ack) => {
      try {
        payload = payload && typeof payload === 'object' ? payload : {};
        const fail = (error) => {
          if (typeof ack === 'function') ack({ ok: false, error });
          else socket.emit('auth:error', { error });
        };
        // Limiteur par IP : ralentit les attaques par force brute et l'usage abusif de scrypt.
        if (!allowAuth(socket.handshake?.address, nowMs())) {
          fail('Trop de tentatives de connexion. Réessayez dans quelques secondes.');
          return;
        }
        let user = null;
        let authToken = null;
        if (payload.token) {
          user = store.findByToken(payload.token);
          if (!user) {
            fail('Session expirée ou invalide. Reconnectez-vous avec votre mot de passe.');
            return;
          }
          authToken = payload.token;
        } else if (payload.mode === 'register') {
          if (typeof payload.password !== 'string' || payload.password.length < PASSWORD_MIN || payload.password.length > PASSWORD_MAX) {
            fail(PASSWORD_ERROR);
            return;
          }
          const created = store.createUser(payload.pseudo, payload.avatar, nowMs(), payload.password);
          if (!created.ok) {
            fail(created.error);
            return;
          }
          user = created.user;
          authToken = user.token;
        } else if (payload.mode === 'login') {
          const logged = store.authenticate(payload.pseudo, payload.password);
          if (!logged.ok) {
            fail(logged.error);
            return;
          }
          user = logged.user;
          authToken = logged.token;
        } else {
          fail('Choisissez « Créer un compte » ou « Se connecter » avec un mot de passe.');
          return;
        }
        playerId = user.id;
        pseudo = user.pseudo;
        // Une seule session active par compte : l'ancienne est fermée proprement.
        const prevSid = manager.attachSocket(playerId, socket.id);
        if (prevSid && prevSid !== socket.id) {
          const prevSock = io.sockets.sockets.get(prevSid);
          if (prevSock) {
            prevSock.emit('notice', { text: 'Votre compte est connecté dans un autre onglet.' });
            // Informe l'ancien client pour qu'il ne se reconnecte pas en boucle avec le même jeton.
            prevSock.emit('session:replaced');
            prevSock.disconnect(true);
          }
        }
        for (const t of manager.tables.values()) {
          if (t.seatOf(playerId) >= 0) {
            t.markReconnected(playerId);
            manager.markDirty(t.id);
          }
        }
        const room = ROOMS.includes(payload.room) ? payload.room : 'hall';
        leaveCurrentPresenceIfAny(socket);
        const joined = manager.joinRoom(socket.id, whoOf(user), room);
        if (joined.ok) {
          socket.join(`room:${room}`);
          if (!roomSets.has(room)) roomSets.set(room, new Set());
          roomSets.get(room).add(socket.id);
        }
        const table = manager.tableOf(playerId);
        const response = {
          ok: true, token: authToken, profile: store.publicProfile(user), room,
          serverTime: nowMs(), quick: QUICK_MESSAGES, emotes: EMOTES, rooms: ROOMS,
          table: table ? table.publicState(playerId) : null,
        };
        if (typeof ack === 'function') ack(response);
        socket.emit('lobby', lobbyPayload());
        emitLobby();
        const freshUser = store.getUser(playerId);
        if (freshUser) {
          const prog = ensureProg(freshUser);
          socket.emit('prog:update', { ...publicProg(freshUser), balance: freshUser.balance, inventory: prog.inventory, equipped: prog.equipped });
        }
      } catch (err) {
        console.error('auth', err);
        if (typeof ack === 'function') ack({ ok: false, error: 'Erreur serveur.' });
      }
    });

    function leaveCurrentPresenceIfAny(sock) {
      const prev = manager.leavePresence(sock.id);
      removeFromRoom(sock.id, prev);
    }

    socket.on('auth:logout', (payload, ack) => {
      const p = payload && typeof payload === 'object' ? payload : {};
      if (typeof p.token === 'string') store.revokeToken(p.token);
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('room:join', (payload, ack) => {
      const p = payload && typeof payload === 'object' ? payload : {};
      const { room } = p;
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      leaveCurrentPresence(socket);
      const res = manager.joinRoom(socket.id, whoOf(user), room);
      if (!res.ok) {
        socket.emit('notice', { text: res.error });
        if (typeof ack === 'function') ack({ ok: false, error: res.error });
        return;
      }
      socket.join(`room:${room}`);
      if (!roomSets.has(room)) roomSets.set(room, new Set());
      roomSets.get(room).add(socket.id);
      if (typeof ack === 'function') ack({ ok: true, room });
      emitLobby();
    });

    socket.on('move', (data) => {
      if (!playerId) return;
      manager.move(socket.id, data, nowMs());
    });

    function chatMessage(raw, scope) {
      if (!requireAuth()) return;
      const now = nowMs();
      let filtered;
      if (raw && typeof raw.quick === 'string') filtered = filterQuick(raw.quick);
      else if (raw && typeof raw.emote === 'string') filtered = filterQuick(raw.emote);
      else filtered = filterText(raw?.text);
      if (!filtered.ok) {
        socket.emit('chat:error', { error: filtered.error, scope });
        return;
      }
      const spam = limiter.check(playerId, filtered.text, now);
      if (spam) {
        socket.emit('chat:error', { error: spam, scope });
        return;
      }
      const u = store.getUser(playerId);
      const msg = { from: { id: u.id, pseudo: u.pseudo, avatar: u.avatar }, text: filtered.text, kind: filtered.kind ?? 'text', at: now };
      return msg;
    }

    socket.on('chat:room', (raw) => {
      const entry = manager.presence.get(socket.id);
      if (!entry?.room) return;
      const msg = chatMessage(raw, 'room');
      if (!msg) return;
      const room = entry.room;
      const hist = chatHistory.get(room) ?? [];
      hist.push(msg);
      if (hist.length > 30) hist.shift();
      chatHistory.set(room, hist);
      emitToRoom(room, 'room:chat', msg);
    });

    socket.on('chat:history', (payload, ack) => {
      const { room } = payload && typeof payload === 'object' ? payload : {};
      if (!requireAuth()) return;
      if (!ROOMS.includes(room)) { if (typeof ack === 'function') ack({ ok: false }); return; }
      socket.emit('room:chat:history', { room, messages: chatHistory.get(room) ?? [] });
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('chat:table', (payload, ack) => {
      const { tableId, ...raw } = payload && typeof payload === 'object' ? payload : {};
      if (!requireAuth()) return;
      const table = manager.getTable(tableId);
      if (!table || table.seatOf(playerId) < 0) {
        socket.emit('chat:error', { error: "Asseyez-vous à la table pour discuter.", scope: 'table' });
        return;
      }
      const msg = chatMessage(raw, 'table');
      if (!msg) return;
      emitTableChat(table, { tableId, ...msg });
    });

    // ---- Tables
    socket.on('table:create', (payload, ack) => {
      payload = payload && typeof payload === 'object' ? payload : {};
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      if (manager.tableOf(playerId)) manager.leaveTable(playerId);
      const waitForHost = payload.waitForHost === true;
      const res = manager.createTable({
        game: payload.game, name: payload.name, isPrivate: !!payload.isPrivate, waitForHost,
        minBet: payload.minBet ?? 10, maxBet: payload.maxBet ?? 500, mode: payload.mode ?? 'cash',
        owner: whoOf(user),
        bots: waitForHost ? 0 : Math.max(0, Math.min(5, Number.isInteger(payload.bots) ? payload.bots : 0)),
      });
      if (typeof ack === 'function') ack(res.ok ? { ok: true, tableId: res.table.id, code: res.code, phase: res.table.phase } : { ok: false, error: res.error });
      if (res.ok) {
        const sid = manager.sessions.get(playerId);
        const sock = io.sockets.sockets.get(sid);
        if (sock) sock.emit('table:state', { table: res.table.publicState(playerId) });
        emitProfile(playerId);
        emitLobby();
      }
    });

    function afterJoin(res, ack) {
      if (typeof ack === 'function') ack(res.ok ? { ok: true, tableId: res.table.id } : { ok: false, error: res.error });
      if (res.ok) {
        const sid = manager.sessions.get(playerId);
        const sock = io.sockets.sockets.get(sid);
        if (sock) sock.emit('table:state', { table: res.table.publicState(playerId) });
        emitProfile(playerId);
        emitLobby();
      }
    }

    socket.on('table:join', (payload, ack) => {
      payload = payload && typeof payload === 'object' ? payload : {};
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      const seated = manager.tableOf(playerId);
      if (seated) manager.leaveTable(playerId, seated.id);
      const res = manager.joinTable(whoOf(user), payload);
      afterJoin(res, ack);
    });

    socket.on('table:quick', (payload, ack) => {
      payload = payload && typeof payload === 'object' ? payload : {};
      if (!requireAuth()) return;
      if (!TABLE_GAMES.includes(payload.game)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Jeu inconnu.' });
        return;
      }
      const user = store.getUser(playerId);
      const res = manager.quickMatch(whoOf(user), payload);
      afterJoin(res, ack);
    });

    socket.on('table:leave', (payload, ack) => {
      payload = payload && typeof payload === 'object' ? payload : {};
      if (!requireAuth()) return;
      const table = payload.tableId ? manager.getTable(payload.tableId) : manager.tableOf(playerId);
      if (table && table.seatOf(playerId) >= 0) {
        table.leave(playerId, nowMs());
        manager.markDirty(table.id);
      }
      if (typeof ack === 'function') ack({ ok: true });
      emitProfile(playerId);
      emitLobby();
    });

    socket.on('table:start', (payload, ack) => {
      payload = payload && typeof payload === 'object' ? payload : {};
      if (!requireAuth()) return;
      const table = payload.tableId ? manager.getTable(payload.tableId) : manager.tableOf(playerId);
      if (!table) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Table introuvable ou fermée.' });
        return;
      }
      if (table.seatOf(playerId) < 0) {
        if (typeof ack === 'function') ack({ ok: false, error: "Vous n'êtes pas assis à cette table." });
        return;
      }
      const now = nowMs();
      const res = table.startByHost(playerId, now);
      if (typeof ack === 'function') ack(res.ok ? { ok: true, bots: res.bots, phase: res.phase } : { ok: false, error: res.error });
      if (!res.ok) {
        socket.emit('notice', { text: res.error });
        return;
      }
      manager.markDirty(table.id);
      manager.tick(now);
      emitProfile(playerId);
      emitLobby();
    });

    socket.on('table:action', (payload, ack) => {
      payload = payload && typeof payload === 'object' ? payload : {};
      if (!requireAuth()) return;
      const now = nowMs();
      if (!allowAction(socket.id, now)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Trop vite !' });
        return;
      }
      const table = manager.getTable(payload.tableId);
      if (!table) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Table introuvable.' });
        return;
      }
      if (table.seatOf(playerId) < 0) {
        if (typeof ack === 'function') ack({ ok: false, error: "Vous n'êtes pas assis à cette table." });
        return;
      }
      const res = table.handleIntent(playerId, payload.action, payload.payload ?? {}, now);
      if (typeof ack === 'function') ack(res);
      if (!res.ok) socket.emit('notice', { text: res.error });
      emitProfile(playerId);
      manager.markDirty(table.id);
      if (res.ok) manager.onTableState(table);
    });

    socket.on('table:list', (_payload, ack) => {
      if (typeof ack === 'function') ack({ ok: true, tables: manager.listTables(playerId) });
    });

    // ---- Machines à sous
    socket.on('slot:spin', (payload = {}, ack) => {
      if (!requireAuth()) return;
      const now = nowMs();
      if (!allowAction(socket.id, now)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Trop vite !' });
        return;
      }
      const res = manager.spin(playerId, payload);
      if (typeof ack === 'function') ack(res.ok ? { ok: true, ...res } : { ok: false, error: res.error });
      if (!res.ok) return;
      emitProfile(playerId);
      io.emit('slots:state', manager.slotsState());
      if (res.spin.win > 0) {
        io.emit('slots:win', { player: res.player, ...res.spin });
      }
    });

    socket.on('slot:state', (_payload, ack) => {
      const state = manager.slotsState();
      if (typeof ack === 'function') ack({ ok: true, ...state });
      else socket.emit('slots:state', state);
    });

    // ---- Phase bonus 8 : bingo, tournoi de machines, roue quotidienne (autoritaire)
    socket.on('bingo:play', (payload = {}, ack) => {
      const fail = (error) => {
        if (typeof ack === 'function') ack({ ok: false, error });
      };
      if (!requireAuth()) return fail('Authentifiez-vous pour jouer en ligne.');
      const now = nowMs();
      if (!allowAction(socket.id, now)) return fail('Trop vite !');
      const bet = payload?.bet;
      const res = playBingo(bet, manager.rng);
      if (!res.ok) return fail(res.error);
      if (manager.bank.get(playerId) < bet) return fail('Solde insuffisant.');
      manager.bank.add(playerId, res.win - bet);
      const userB = manager.store.getUser(playerId);
      if (userB) noteBonusActivity(userB, 'bingo');
      const balance = manager.bank.get(playerId);
      if (typeof ack === 'function') ack({ ok: true, ticket: res.ticket, drawn: res.drawn, result: res.result, multiplier: res.multiplier, win: res.win, balance });
      emitProfile(playerId);
    });

    socket.on('tournament:enter', (payload = {}, ack) => {
      const fail = (error) => {
        if (typeof ack === 'function') ack({ ok: false, error });
      };
      if (!requireAuth()) return fail('Authentifiez-vous pour jouer en ligne.');
      const now = nowMs();
      if (!allowAction(socket.id, now)) return fail('Trop vite !');
      if (manager.bank.get(playerId) < TOURNAMENT_ENTRY_FEE) return fail('Solde insuffisant pour l’inscription au tournoi.');
      const user = manager.store.getUser(playerId);
      const res = playTournament({ slotId: payload?.slotId, playerName: payload?.playerName || user?.pseudo || 'Joueur', rng: manager.rng });
      if (!res.ok) return fail(res.error);
      manager.bank.add(playerId, res.outcome.reward - TOURNAMENT_ENTRY_FEE);
      const userT = manager.store.getUser(playerId);
      if (userT) noteBonusActivity(userT, 'tournament');
      const balance = manager.bank.get(playerId);
      if (typeof manager.onResult === 'function') {
        try {
          manager.onResult(playerId, { game: 'slots', label: 'tournoi', bet: TOURNAMENT_ENTRY_FEE, win: res.outcome.reward, jackpot: false, detail: `Tournoi — rang ${res.outcome.rank}`, online: true });
        } catch (err) {
          console.error('onResult', err);
        }
      }
      if (typeof ack === 'function') ack({ ok: true, score: res.score, spins: res.spins, outcome: res.outcome, balance });
      emitProfile(playerId);
    });

    const wheelDays = new Map();
    socket.on('bonus:wheel', (_payload = {}, ack) => {
      const fail = (error) => {
        if (typeof ack === 'function') ack({ ok: false, error });
      };
      if (!requireAuth()) return fail('Authentifiez-vous pour jouer en ligne.');
      const now = nowMs();
      if (!allowAction(socket.id, now)) return fail('Trop vite !');
      const today = dayKey(now);
      if (wheelDays.get(playerId) === today) return fail('La roue est déjà tournée aujourd’hui. Revenez demain !');
      const res = spinDailyWheel(manager.rng);
      wheelDays.set(playerId, today);
      if (res.prize.kind === 'rc') manager.bank.add(playerId, res.prize.amount);
      const userW = manager.store.getUser(playerId);
      if (userW) noteBonusActivity(userW, 'wheel');
      const balance = manager.bank.get(playerId);
      if (typeof ack === 'function') ack({ ok: true, index: res.index, prize: res.prize, balance, day: today });
      emitProfile(playerId);
    });

    // ---- Progression, récompenses, boutique, classements (Phase 6)
    const progEvent = (eventName, handler) => (payload = {}, ack) => {
      if (!requireAuth()) return;
      const now = nowMs();
      if (!allowAction(socket.id, now)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Trop vite !' });
        return;
      }
      const user = store.getUser(playerId);
      if (!user) return;
      let res;
      try {
        res = handler(user, payload ?? {}, now);
      } catch (err) {
        console.error('prog', err);
        res = { ok: false, error: 'Erreur serveur.' };
      }
      if (res && res.ok) {
        store.save();
        res.balance = user.balance;
        emitProfile(playerId);
        emitProg(playerId);
        if (eventName === 'shop:buy' || eventName === 'shop:equip' || eventName === 'profile:update') emitLobby();
      }
      if (typeof ack === 'function') ack(res);
      if (res && !res.ok) socket.emit('notice', { text: res.error ?? 'Action refusée.' });
    };

    socket.on('prog:daily', progEvent('prog:daily', (user, _p, now) => {
      const res = claimDaily(user, now);
      if (!res.ok) return res;
      store.changeBalance(user.id, res.rc);
      notice(user.id, `Récompense quotidienne : +${res.rc} RC · série de ${res.streak} jour${res.streak > 1 ? 's' : ''}`);
      return res;
    }));

    socket.on('prog:mission', progEvent('prog:mission', (user, payload, now) => {
      if (typeof payload.id !== 'string' || !missionDef(payload.id)) return { ok: false, error: 'Mission inconnue.' };
      const res = claimMission(user, payload.id, now);
      if (!res.ok) return res;
      store.changeBalance(user.id, res.rc);
      notice(user.id, `Mission réclamée : +${res.rc} RC`);
      return res;
    }));

    socket.on('prog:safety', progEvent('prog:safety', (user, _p, now) => {
      const res = claimSafety(user, now);
      if (!res.ok) return res;
      store.changeBalance(user.id, res.rc);
      notice(user.id, `Filet de sécurité : +${res.rc} RC`);
      return res;
    }));

    socket.on('shop:buy', progEvent('shop:buy', (user, payload, now) => {
      if (typeof payload.itemId !== 'string') return { ok: false, error: 'Objet invalide.' };
      const res = buyItem(user, payload.itemId, now);
      if (!res.ok) return res;
      const eq = equipItem(user, payload.itemId, now);
      notice(user.id, `${res.item?.name ?? 'Objet'} acheté (−${res.price} RC)`);
      return { ok: true, price: res.price, itemId: payload.itemId, equipped: eq.ok ? ensureProg(user).equipped : ensureProg(user).equipped, balance: user.balance };
    }));

    socket.on('shop:equip', progEvent('shop:equip', (user, payload, now) => {
      if (typeof payload.itemId !== 'string') return { ok: false, error: 'Objet invalide.' };
      const res = equipItem(user, payload.itemId, now);
      if (!res.ok) return res;
      emitLobby();
      return { ok: true, itemId: payload.itemId, equipped: ensureProg(user).equipped };
    }));

    socket.on('profile:update', progEvent('profile:update', (user, payload) => {
      const res = store.updateProfile(user.id, { pseudo: payload.pseudo, avatar: payload.avatar });
      if (!res.ok) return res;
      emitLobby();
      return { ok: true, profile: store.publicProfile(res.user) };
    }));

    socket.on('wallet:claim-offline', progEvent('wallet:claim-offline', (user, payload, now) => {
      const res = claimOffline(user, payload, now);
      if (!res.ok) return res;
      if (res.credited > 0) notice(user.id, `Gains hors ligne synchronisés : +${res.credited} RC`);
      return res;
    }));

    socket.on('wallet:link-solo', progEvent('wallet:link-solo', (user, payload, now) => {
      const res = linkSolo(user, payload, now);
      if (!res.ok) return res;
      const linked = payload && payload.balance !== null && payload.balance !== undefined;
      notice(user.id, linked ? `Solde solo relié au compte : ${Math.round(res.balance)} RC` : `Solde du compte conservé : ${Math.round(res.balance)} RC`);
      return res;
    }));

    // ---- Phase bonus 9 : saison, battle pass, événements live, boutique, album, vitrine (autoritaire)
    socket.on('meta:pass-claim', progEvent('meta:pass-claim', (user, payload) => {
      const track = payload?.track === 'premium' ? 'premium' : 'free';
      return claimPass(user, Number(payload?.tier), track, manager.rng);
    }));

    socket.on('meta:premium', progEvent('meta:premium', (user) => buyPremiumPass(user)));

    socket.on('meta:shop-buy', progEvent('meta:shop-buy', (user, payload, now) => buyMetaItem(user, String(payload?.itemId ?? ''), now)));

    socket.on('meta:equip', progEvent('meta:equip', (user, payload) => equipMetaItem(user, String(payload?.itemId ?? ''))));

    socket.on('meta:bio', progEvent('meta:bio', (user, payload) => setShowcaseBio(user, payload?.bio)));

    socket.on('meta:quest-claim', progEvent('meta:quest-claim', (user, payload) => claimQuestStep(user, String(payload?.stepId ?? ''))));

    socket.on('meta:jackpot-bonus', progEvent('meta:jackpot-bonus', (user, _payload, now) => claimJackpotBonus(user, now)));

    socket.on('meta:album-claim', progEvent('meta:album-claim', (user, payload) => claimAlbumCompletion(user, String(payload?.key ?? ''))));

    socket.on('meta:card-craft', progEvent('meta:card-craft', (user, payload) => craftCommonCard(user, String(payload?.cardId ?? ''))));

    socket.on('meta:state', (_payload = {}, ack) => {
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      const meta = ensureMeta(user);
      const state = {
        ok: true, season: seasonAt(nowMs()) ?? seasonAt(SEASON_START), seasonId: 's1', passXp: passXpFor(user), tier: passTierFor(user),
        premium: meta.premium, owned: meta.owned, fragments: meta.fragments, cards: meta.cards, showcase: meta.showcase,
        claimedFree: meta.claimedFree, claimedPremium: meta.claimedPremium, albumClaimed: meta.albumClaimed, questClaimed: meta.quest.claimed ?? [],
      };
      if (typeof ack === 'function') ack(state);
    });

    // ---- Phase bonus 10 : social (amis, invitations, chat, spectateurs, classements, replay, méta 3D)
    const socialEvent = (eventName, handler) => progEvent(eventName, handler);
    socket.on('social:friend-request', socialEvent('social:friend-request', (user, payload, now) => sendFriendRequest(user, payload, now)));
    socket.on('social:friend-respond', socialEvent('social:friend-respond', (user, payload, now) => respondFriendRequest(user, String(payload?.requestId ?? ''), payload?.accept === true, now)));
    socket.on('social:friend-remove', socialEvent('social:friend-remove', (user, payload) => removeFriend(user, String(payload?.friendId ?? ''))));
    socket.on('social:invite', socialEvent('social:invite', (user, payload, now) => inviteFriend(user, payload, now)));
    socket.on('social:invite-respond', socialEvent('social:invite-respond', (user, payload) => respondInvite(user, String(payload?.inviteId ?? ''), payload?.accept === true)));
    socket.on('social:dm', (payload = {}, ack) => {
      // Transfert d'une demande d'ami ou d'une invitation à un joueur connecté (pseudo/code).
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      const target = String(payload?.to ?? '').trim().toLowerCase();
      for (const other of store.users.values()) {
        if (other.id === user.id) continue;
        if ((other.pseudo || '').toLowerCase() === target || friendCodeFor(other.pseudo || '') === target.toUpperCase()) {
          const res = payload?.kind === 'invite' ? inviteFriend(user, { toName: other.pseudo, toCode: friendCodeFor(other.pseudo || ''), game: payload?.game }, nowMs()) : sendFriendRequest(user, { code: friendCodeFor(other.pseudo || '') }, nowMs());
          if (res.ok && payload?.kind !== 'invite') receiveFriendRequest(other, { name: user.pseudo, code: friendCodeFor(user.pseudo || '') }, nowMs());
          if (res.ok) { store.save(); emitProfile(other.id); }
          if (typeof ack === 'function') ack(res);
          return;
        }
      }
      if (typeof ack === 'function') ack({ ok: false, error: 'Joueur introuvable en ligne.' });
    });
    socket.on('social:chat', (payload = {}, ack) => {
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      const res = moderateChat(user, payload?.text, nowMs());
      if (!res.ok) { if (typeof ack === 'function') ack(res); return; }
      store.save();
      const room = String(payload?.room ?? 'hall').slice(0, 30);
      const msg = { from: user.pseudo || 'Joueur', text: res.text, at: nowMs(), room };
      io.to(`room:${room}`).emit('social:chat:message', msg);
      if (typeof ack === 'function') ack({ ok: true, message: msg });
    });
    socket.on('social:reaction', (payload = {}) => {
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      const rx = makeReaction(String(payload?.emoji ?? '👍'), user.pseudo || 'Joueur', nowMs());
      const room = String(payload?.room ?? 'hall').slice(0, 30);
      io.to(`room:${room}`).emit('social:reaction:new', rx);
    });
    socket.on('table:spectate', (payload = {}, ack) => {
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      const tableId = String(payload?.tableId ?? '').slice(0, 40);
      const res = addSpectator(user, tableId, user.pseudo || `Spectateur`, nowMs());
      if (res.ok) {
        store.save();
        io.to(`table:${tableId}`).emit('table:spectators', { tableId, spectators: res.spectators });
        io.to(`table:${tableId}`).emit('table:state', { tableId, spectator: true, hidden: false, ...(manager.tableState ? manager.tableState(tableId) : {}) });
      }
      if (typeof ack === 'function') ack(res);
    });
    socket.on('table:unspectate', (payload = {}, ack) => {
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      const tableId = String(payload?.tableId ?? '').slice(0, 40);
      const res = removeSpectator(user, tableId, payload?.spectatorId ? String(payload.spectatorId) : undefined);
      if (res.ok) { store.save(); io.to(`table:${tableId}`).emit('table:spectators', { tableId, spectators: res.spectators }); }
      if (typeof ack === 'function') ack(res);
    });
    socket.on('social:board', (payload = {}, ack) => {
      if (!requireAuth()) return;
      const entries = [];
      for (const u of store.users.values()) {
        for (const h of (u.prog?.history ?? [])) entries.push({ at: h.at, room: h.game, game: h.game, name: u.pseudo || 'Joueur', bet: h.bet || 0, win: h.win || 0 });
      }
      const rows = aggregateBoard(entries, { room: String(payload?.room ?? 'toutes'), game: String(payload?.game ?? 'tous'), range: String(payload?.range ?? 'week'), now: nowMs() });
      if (typeof ack === 'function') ack({ ok: true, rows });
    });
    socket.on('social:replay-save', (payload = {}, ack) => {
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      const res = saveReplay(user, payload, nowMs());
      if (res.ok) { store.save(); emitProfile(playerId); }
      if (typeof ack === 'function') ack(res);
    });
    socket.on('social:replay-load', (payload = {}, ack) => {
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      const res = loadReplayByCode(user, payload?.code);
      if (typeof ack === 'function') ack(res);
    });
    socket.on('social:state', (_payload = {}, ack) => {
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      const s = ensureSocial(user);
      if (typeof ack === 'function') ack({ ok: true, friends: s.friends, requests: s.requests, invites: s.invites, replays: s.replays.map((r) => ({ id: r.id, game: r.game, at: r.at, bet: r.bet, win: r.win })), look: meta3DLook({ table: 'table-classic' }), code: friendCodeFor(user.pseudo || 'Joueur') });
    });

    socket.on('prog:mirror', (payload = {}, ack) => {
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      const res = mirrorCosmetics(user, payload, nowMs());
      store.save();
      emitProfile(playerId);
      emitProg(playerId);
      emitLobby();
      if (typeof ack === 'function') ack(res);
    });

    socket.on('prog:get', (_payload, ack) => {
      if (!requireAuth()) return;
      const user = store.getUser(playerId);
      if (!user) return;
      const prog = ensureProg(user);
      const pp = publicProg(user);
      const res = {
        ok: true, profile: store.publicProfile(user), prog: { ...pp, inventory: prog.inventory, equipped: prog.equipped },
        counters: prog.counters, daily: { lastDay: prog.daily.lastDay, streak: prog.daily.streak }, safety: prog.safety,
      };
      if (typeof ack === 'function') ack(res);
    });

    socket.on('leaderboard:get', (payload = {}, ack) => {
      const kind = ['fortune', 'gains', 'wins'].includes(payload.kind) ? payload.kind : 'fortune';
      const game = typeof payload.game === 'string' && ['roulette', 'blackjack', 'baccarat', 'craps', 'poker', 'slots'].includes(payload.game) ? payload.game : null;
      const rows = leaderboard(store.data.users, { kind, game }, 50);
      if (typeof ack === 'function') ack({ ok: true, kind, game, rows });
    });

    socket.on('disconnect', () => {
      if (!playerId) return;
      manager.detachSocket(playerId, socket.id);
      leaveCurrentPresence(socket);
      const table = manager.tableOf(playerId);
      if (table) {
        table.markDisconnected(playerId, nowMs());
        manager.markDirty(table.id);
      }
      limiter.forget(playerId);
      actionLog.delete(socket.id);
      emitLobby();
      // Les manches en cours du joueur parti sont enregistrées au prochain tick (table vide).
    });
  });

  manager.onTableState = (table) => {
    for (const [pid, sid] of manager.sessions) {
      const sock = io.sockets.sockets.get(sid);
      if (!sock) continue;
      if (table.seatOf(pid) >= 0) {
        sock.emit('table:state', { table: table.publicState(pid) });
        const u = store.getUser(pid);
        if (u) sock.emit('profile', store.publicProfile(u));
      } else if (table.seatOf(pid) < 0) {
        // Rien à envoyer aux joueurs qui ne sont pas à cette table.
      }
    }
  };

  // ---- Boucles serveur
  const tickTimer = setInterval(() => {
    try {
      manager.tick(nowMs());
    } catch (err) {
      console.error('tick', err);
    }
  }, 250);

  const presenceTimer = setInterval(() => {
    for (const [room, set] of roomSets) {
      for (const sid of set) {
        const sock = io.sockets.sockets.get(sid);
        if (sock) sock.emit('room:presence', { room, players: manager.roomPlayers(room, sid) });
      }
    }
  }, 100);

  const lobbyTimer = setInterval(() => {
    emitLobby();
  }, 3000);

  function listen(port = 0, host = '0.0.0.0') {
    return new Promise((resolve) => {
      httpServer.listen(port, host, () => resolve(httpServer.address().port));
    });
  }

  async function close() {
    clearInterval(tickTimer);
    clearInterval(presenceTimer);
    clearInterval(lobbyTimer);
    await new Promise((resolve) => io.close(() => resolve()));
    if (httpServer.listening) await new Promise((resolve) => httpServer.close(() => resolve()));
  }

  return { httpServer, io, manager, store, listen, close, allowedOrigins };
}

// Démarrage direct (node src/index.js)
const SEASON_START = Date.UTC(2026, 10, 1);
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const port = Number(process.env.PORT ?? 8787);
  const server = createCasinoServer();
  server.listen(port, '0.0.0.0').then((p) => {
    console.log(`Royale Casino server prêt sur le port ${p} (origines : ${server.allowedOrigins.join(', ')})`);
  });
  const stop = () => {
    server.close().then(() => process.exit(0));
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
