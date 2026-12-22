/**
 * Tables de jeu autoritaires. Le client n'envoie que des intentions ; la table
 * valide (phase, tour, montant, solde, délai), tire l'aléatoire, applique les
 * règles et diffuse l'état. Les timers sont pilotés par tick(now) (testable sans horloge).
 */
import {
  normalizeRouletteBet, drawRouletteNumber, evaluateRoulette, isRed,
  playBaccarat, baccaratPayouts, makeShoe,
  bjHandValue, isBlackjack, bjSettle,
  rollDice, resolveCraps,
} from './rules.js';
import * as holdem from './holdem.js';
import { botRouletteBets, botBlackjackAction, botBaccaratBets, botCrapsBets, botPokerAction, pickBots, BOT_LEVELS } from './bots.js';
import { randomInt, shuffle } from './rng.js';

export const TABLE_GAMES = ['roulette', 'blackjack', 'baccarat', 'craps', 'poker'];
export const MAX_SEATS = { roulette: 6, blackjack: 5, baccarat: 6, craps: 6, poker: 6 };
export const DEFAULT_TIMINGS = {
  betMs: 15000,
  resultMs: 5000,
  blackjackActionMs: 20000,
  dealerMs: 900,
  pokerActionMs: 25000,
  pokerNextHandMs: 4500,
  sngStartMs: 15000,
  botDelayMs: 1100,
  reconnectGraceMs: 45000,
  emptyMs: 30000,
  tableTtlMs: 600000,
};
const BOT_BANK_START = 100000;

export class Table {
  constructor(opts) {
    this.id = opts.id;
    this.game = opts.game;
    this.name = opts.name ?? `Table de ${opts.game}`;
    this.isPrivate = !!opts.isPrivate;
    this.code = opts.code ?? null;
    /** Salle par code : la partie attend que l'hôte clique sur « Lancer la partie ». */
    this.waitForHost = !!opts.waitForHost && (this.game === 'poker' || this.game === 'blackjack');
    this.hostId = opts.hostId ?? null;
    this.mode = opts.mode === 'sng' ? 'sng' : 'cash';
    this.minBet = opts.minBet ?? 10;
    this.maxBet = opts.maxBet ?? 500;
    this.smallBlind = opts.smallBlind ?? Math.max(5, Math.floor(this.minBet / 2));
    this.bigBlind = opts.bigBlind ?? this.minBet;
    this.buyIn = opts.buyIn ?? Math.max(this.bigBlind * 20, 500);
    this.maxSeats = MAX_SEATS[this.game] ?? 6;
    this.timings = { ...DEFAULT_TIMINGS, ...(opts.timings ?? {}) };
    this.rng = opts.rng ?? ((n) => randomInt(n));
    this.bank = opts.bank; // { get(id), add(id, delta) } : humains (Store) et bots
    this.now = opts.now ?? Date.now();
    this.createdAt = this.now;
    this.seats = new Array(this.maxSeats).fill(null);
    this.emptySince = this.now;
    this.finishedAt = null;
    this.botsActed = new Set();
    this.events = [];
    this.botActAt = 0;
    this.lastTickNow = this.now;
    this.round = null;
    this._initGame();
    if (this.waitForHost) {
      this.phase = 'lobby';
      this.deadline = null;
    }
  }

  // ============================================================ COMMUN
  get humans() {
    return this.seats.filter((s) => s && !s.isBot);
  }
  get playerCount() {
    return this.seats.filter(Boolean).length;
  }
  seatOf(playerId) {
    return this.seats.findIndex((s) => s && s.id === playerId);
  }
  seatIndexById(playerId) {
    return this.seats.findIndex((s) => s && s.id === playerId);
  }
  summary() {
    return {
      id: this.id,
      game: this.game,
      name: this.name,
      isPrivate: this.isPrivate,
      mode: this.game === 'poker' ? this.mode : null,
      minBet: this.minBet,
      maxBet: this.maxBet,
      bigBlind: this.game === 'poker' ? this.bigBlind : null,
      buyIn: this.game === 'poker' ? this.buyIn : null,
      players: this.playerCount,
      humans: this.humans.length,
      maxSeats: this.maxSeats,
      phase: this.phase,
    };
  }

  /** Ajoute un joueur (humain ou bot). Renvoie { ok, seat } ou { ok:false, error }. */
  join(user) {
    const existing = this.seatOf(user.id);
    if (existing >= 0) {
      this.seats[existing].connected = true;
      this.seats[existing].disconnectedAt = null;
      this.emptySince = null;
      if (!this.hostId && !this.seats[existing].isBot && this.phase === 'lobby') this.hostId = user.id;
      return { ok: true, seat: existing };
    }
    const free = this.seats.findIndex((s) => s === null);
    if (free < 0) return { ok: false, error: 'Table complète.' };
    if (this.finishedAt) return { ok: false, error: 'Tournoi terminé.' };
    if (this.isPrivate && !user.isBot && user.code !== this.code) return { ok: false, error: "Code d'invitation incorrect." };
    const seat = {
      index: free, id: user.id, name: user.name ?? user.pseudo ?? 'Joueur', avatar: user.avatar ?? 'fox',
      level: user.level ?? (user.isBot ? 'intermediaire' : null), isBot: !!user.isBot, connected: true, disconnectedAt: null,
      stack: 0, buyInPaid: 0,
    };
    if (this.game === 'poker') {
      if (seat.isBot) {
        seat.stack = this.mode === 'sng' ? this.buyIn : Math.min(this.buyIn, this.bank.get(seat.id));
        if (this.mode === 'sng') this.prizePool = (this.prizePool ?? 0) + seat.stack;
      } else {
        const want = this.mode === 'sng' ? this.buyIn : Math.min(this.buyIn, Math.max(0, this.bank.get(seat.id)));
        if (want < (this.mode === 'sng' ? this.buyIn : this.bigBlind * 10)) {
          return { ok: false, error: this.mode === 'sng' ? `Il faut ${this.buyIn} RC pour ce Sit & Go.` : `Solde insuffisant (minimum ${this.bigBlind * 10} RC).` };
        }
        this.bank.add(seat.id, -want);
        seat.stack = want;
        seat.buyInPaid = want;
        if (this.mode === 'sng') this.prizePool = (this.prizePool ?? 0) + want;
      }
    }
    if (!this.hostId && !seat.isBot) this.hostId = seat.id;
    this.seats[free] = seat;
    this.emptySince = null;
    this.onJoin(seat);
    return { ok: true, seat: free };
  }

  /** Remplit avec des bots (profils fournis par bots.pickBots). */
  fillBots(bots) {
    for (const b of bots) {
      if (this.playerCount >= this.maxSeats) break;
      if (this.seatOf(b.id) >= 0) continue;
      this.join({ ...b, isBot: true });
    }
  }

  leave(playerId, now = this.now) {
    const idx = this.seatOf(playerId);
    if (idx < 0) return { ok: true };
    const seat = this.seats[idx];
    if (this.game === 'poker' && seat.stack > 0) {
      const inLobby = this.phase === 'lobby' || (this.phase === 'waiting' && !this.hand);
      if (!seat.isBot && (this.mode !== 'sng' || inLobby)) {
        // Cash game ou salle d'attente : le tapis est remboursé.
        this.bank.add(playerId, seat.stack);
        if (this.mode === 'sng') this.prizePool = Math.max(0, (this.prizePool ?? 0) - seat.stack);
      }
      // Sit & Go lancé : le tapis quitté reste au pot.
      seat.stack = 0;
    }
    if (this.game === 'blackjack' && this.hands?.[playerId]) this.forfeitHand(playerId, seat);
    this.seats[idx] = null;
    if (this.hostId === playerId) {
      const nextHost = this.seats.find((s) => s && !s.isBot && s.connected) ?? this.seats.find((s) => s && !s.isBot) ?? null;
      this.hostId = nextHost?.id ?? null;
    }
    this.onLeave(idx, playerId, now);
    if (this.humans.length === 0) this.emptySince = now;
    return { ok: true };
  }

  /**
   * Lancement par l'hôte d'une salle par code : complète les sièges libres avec des bots,
   * puis démarre la partie (main de poker ou fenêtre de mise du blackjack).
   */
  startByHost(playerId, now = this.now) {
    if (!this.waitForHost || this.phase !== 'lobby') return { ok: false, error: 'La partie a déjà commencé.' };
    if (playerId !== this.hostId) return { ok: false, error: "Seul l'hôte peut lancer la partie." };
    if (!['poker', 'blackjack'].includes(this.game)) return { ok: false, error: 'Lancement indisponible pour ce jeu.' };
    if (this.humans.length === 0) return { ok: false, error: 'Aucun joueur dans la salle.' };
    this.now = now;
    const free = Math.max(0, this.maxSeats - this.playerCount);
    const bots = free > 0 ? pickBots(free) : [];
    // Les bots s'assoient pendant la phase lobby (aucun démarrage automatique).
    if (bots.length > 0) this.fillBots(bots);
    this.phase = 'waiting';
    this.deadline = null;
    if (this.game === 'poker') {
      if (this.mode === 'sng') {
        this.phase = 'countdown';
        this.deadline = now + this.timings.sngStartMs;
      } else {
        this.startPokerHand(now);
      }
    } else {
      this.startBlackjackBetting(now);
    }
    return { ok: true, bots: bots.length, phase: this.phase };
  }

  markDisconnected(playerId, now) {
    const seat = this.seats[this.seatOf(playerId)];
    if (!seat || seat.isBot) return;
    seat.connected = false;
    seat.disconnectedAt = now;
    // Salle d'attente : l'hôte qui ferme son onglet transmet immédiatement l'hôte à un autre joueur
    // présent (sinon au prochain joueur à rejoindre) pour ne pas bloquer la salle pendant le délai de grâce.
    if (this.phase === 'lobby' && this.hostId === playerId) {
      const others = this.seats.filter((s) => s && !s.isBot && s.id !== playerId);
      const next = others.find((s) => s.connected) ?? others[0] ?? null;
      this.hostId = next?.id ?? null;
    }
  }

  markReconnected(playerId) {
    const seat = this.seats[this.seatOf(playerId)];
    if (!seat || seat.isBot) return false;
    seat.connected = true;
    seat.disconnectedAt = null;
    if (!this.hostId && this.phase === 'lobby') this.hostId = playerId;
    return true;
  }

  /** Retire les joueurs déconnectés depuis plus que le délai de grâce. */
  expireDisconnected(now) {
    for (const seat of [...this.seats]) {
      if (seat && !seat.isBot && !seat.connected && now - seat.disconnectedAt > this.timings.reconnectGraceMs) {
        this.leave(seat.id, now);
      }
    }
  }

  // ============================================================ ROULETTE
  _initGame() {
    this.roundId = 0;
    this.history = [];
    this.phase = 'waiting';
    this.deadline = null;
    const bankSafe = this.bank ?? { get: () => 0, add: () => {} };
    this.bank = bankSafe;
    if (this.game === 'roulette') {
      this.round = { bets: {}, result: null };
    } else if (this.game === 'baccarat') {
      this.shoe = makeShoe(8, this.rng);
      this.round = { bets: {}, result: null };
    } else if (this.game === 'craps') {
      this.round = { bets: {}, result: null, crapsPhase: 'comeout', point: null };
      this.lastRoll = null;
    } else if (this.game === 'blackjack') {
      this.shoe = makeShoe(6, this.rng);
      this.hands = {};
      this.dealer = [];
      this.actor = null;
      this.round = { result: null };
    } else if (this.game === 'poker') {
      this.prizePool = 0;
      this.button = -1;
      this.hand = null;
      this.lastResult = null;
      this.botActAt = 0;
      this.handNo = 0;
    }
  }

  onJoin(seat) {
    const now = this.now;
    if (this.phase === 'lobby') return;
    if (this.game === 'poker') {
      if (this.phase === 'waiting' || this.phase === 'handover') {
        const active = this.seats.filter((s) => s && s.stack > 0).length;
        if (this.mode === 'sng') {
          if (active >= 2 && this.phase === 'waiting') {
            this.phase = 'countdown';
            this.deadline = now + this.timings.sngStartMs;
          }
          if (this.playerCount >= this.maxSeats && this.phase === 'countdown') this.deadline = Math.min(this.deadline, now + 1500);
        } else if (active >= 2 && (this.phase === 'waiting' || this.phase === 'handover')) {
          this.startPokerHand(now);
        }
      }
      return;
    }
    if (!this.phase || this.phase === 'waiting') this.startRound(now);
    else if (this.phase === 'betting' && seat.isBot) this.aiBet(now);
  }

  onLeave(_idx, _playerId, _now) {
    if (this.humanCount === 0 && this.playerCount === 0) {
      this.phase = 'waiting';
      this.deadline = null;
    }
  }

  get humanCount() {
    return this.humans.length;
  }

  // ============================================================ TOUR PAR TOUR (roulette, baccarat, craps)
  startRound(now) {
    this.phase = 'betting';
    this.deadline = now + this.timings.betMs;
    this.roundId++;
    // Craps : les mises encore engagées (point établi) restent sur le tapis.
    const carried = {};
    const prevCrapsPhase = this.round?.crapsPhase ?? 'comeout';
    const prevPoint = this.round?.point ?? null;
    if (this.game === 'craps' && this.round?.bets) {
      for (const [id, b] of Object.entries(this.round.bets)) {
        if (b && ((b.pass ?? 0) > 0 || (b.dontPass ?? 0) > 0)) carried[id] = { pass: b.pass ?? 0, dontPass: b.dontPass ?? 0 };
      }
    }
    this.round = { bets: carried, result: null };
    if (this.game === 'craps') {
      this.round.crapsPhase = prevCrapsPhase;
      this.round.point = prevPoint;
    }
    this.botsActed.clear();
    this.aiBet(now);
  }

  /** Les bots placent leurs mises de tour. */
  aiBet(_now) {
    for (const seat of this.seats) {
      if (!seat || !seat.isBot) continue;
      if (this.round.bets[seat.id] && (this.game !== 'roulette' || this.round.bets[seat.id].length > 0)) continue;
      if (this.game === 'roulette') {
        const balance = Math.min(this.bank.get(seat.id), this.maxBet * 4);
        for (const b of botRouletteBets(seat.level, this.rng, balance, this.minBet, this.maxBet)) this.addBotBet(seat, b);
      } else if (this.game === 'baccarat') {
        const balance = Math.min(this.bank.get(seat.id), this.maxBet);
        const bets = botBaccaratBets(seat.level, this.rng, balance, this.minBet, this.maxBet);
        for (const on of ['player', 'banker', 'tie']) if (bets[on] > 0) this.acceptBaccaratBet(seat, on, bets[on]);
      } else if (this.game === 'craps') {
        const balance = Math.min(this.bank.get(seat.id), this.maxBet);
        const bets = botCrapsBets(seat.level, this.rng, balance, this.minBet, this.maxBet);
        if (bets.pass > 0) this.acceptCrapsBet(seat, 'pass', bets.pass);
        if (bets.dontPass > 0) this.acceptCrapsBet(seat, 'dontPass', bets.dontPass);
      }
    }
  }

  addBotBet(seat, raw) {
    const norm = normalizeRouletteBet(raw);
    if (!norm.ok) return;
    const amount = Math.max(this.minBet, Math.min(this.maxBet, norm.bet.amount));
    if (this.bank.get(seat.id) < amount) return;
    this.bank.add(seat.id, -amount);
    const list = this.round.bets[seat.id] ?? (this.round.bets[seat.id] = []);
    list.push({ ...norm.bet, amount });
  }

  acceptBaccaratBet(seat, on, amount) {
    const bets = this.round.bets[seat.id] ?? (this.round.bets[seat.id] = { player: 0, banker: 0, tie: 0 });
    bets[on] += amount;
    this.bank.add(seat.id, -amount);
  }

  acceptCrapsBet(seat, on, amount) {
    const bets = this.round.bets[seat.id] ?? (this.round.bets[seat.id] = { pass: 0, dontPass: 0 });
    bets[on] += amount;
    this.bank.add(seat.id, -amount);
  }

  /** Intention de mise (roulette / baccarat / craps). */
  handleBetIntent(playerId, action, payload) {
    const seat = this.seats[this.seatOf(playerId)];
    if (!seat) return { ok: false, error: "Vous n'êtes pas assis à cette table." };
    if (this.phase !== 'betting') return { ok: false, error: 'Les mises sont fermées.' };
    if (this.game === 'roulette' && action === 'roulette:undo') {
      const list = this.round.bets[playerId];
      if (!list || list.length === 0) return { ok: false, error: 'Aucune mise à annuler.' };
      const last = list.pop();
      this.bank.add(playerId, last.amount);
      return { ok: true };
    }
    const balance = this.bank.get(playerId);
    const amount = payload?.amount;
    if (!Number.isInteger(amount) || amount <= 0) return { ok: false, error: 'Montant invalide.' };
    if (amount < this.minBet) return { ok: false, error: `Mise minimale : ${this.minBet} RC.` };
    if (amount > this.maxBet) return { ok: false, error: `Mise maximale : ${this.maxBet} RC.` };
    if (amount > balance) return { ok: false, error: 'Solde insuffisant.' };
    if (this.game === 'roulette') {
      if (action === 'roulette:bet') {
        const norm = normalizeRouletteBet(payload);
        if (!norm.ok) return norm;
        const list = this.round.bets[playerId] ?? (this.round.bets[playerId] = []);
        const atRisk = list.reduce((s, b) => s + b.amount, 0);
        if (atRisk + amount > balance) return { ok: false, error: 'Solde insuffisant pour cette mise.' };
        this.bank.add(playerId, -amount);
        list.push({ ...norm.bet, amount });
        return { ok: true };
      }
      return { ok: false, error: 'Action inconnue.' };
    }
    if (this.game === 'baccarat') {
      const on = payload?.on;
      if (!['player', 'banker', 'tie'].includes(on)) return { ok: false, error: 'Mise invalide.' };
      const bets = this.round.bets[playerId] ?? (this.round.bets[playerId] = { player: 0, banker: 0, tie: 0 });
      if (bets[on] > this.maxBet) return { ok: false, error: `Mise maximale : ${this.maxBet} RC par zone.` };
      this.acceptBaccaratBet(seat, on, amount);
      return { ok: true };
    }
    if (this.game === 'craps') {
      const on = payload?.on;
      if (!['pass', 'dontPass'].includes(on)) return { ok: false, error: 'Mise invalide.' };
      const bets = this.round.bets[playerId] ?? (this.round.bets[playerId] = { pass: 0, dontPass: 0 });
      if (bets[on] + amount > this.maxBet) return { ok: false, error: `Mise maximale : ${this.maxBet} RC par zone.` };
      this.acceptCrapsBet(seat, on, amount);
      return { ok: true };
    }
    return { ok: false, error: 'Action inconnue.' };
  }

  publicRound() {
    if (this.game === 'roulette') {
      return {
        roundId: this.roundId, bets: this.round.bets, result: this.round.result, history: this.history.slice(-12),
      };
    }
    if (this.game === 'baccarat') return { roundId: this.roundId, bets: this.round.bets, result: this.round.result, shoeLeft: this.shoe.length, history: this.history.slice(-12) };
    if (this.game === 'craps') return { roundId: this.roundId, bets: this.round.bets, result: this.round.result, crapsPhase: this.round.crapsPhase, point: this.round.point, lastRoll: this.lastRoll, history: this.history.slice(-10) };
    return null;
  }

  resolveRound(now) {
    if (this.game === 'roulette') {
      const number = drawRouletteNumber(this.rng);
      const color = number === 0 ? 'green' : isRed(number) ? 'red' : 'black';
      const payouts = {};
      let totalStaked = 0;
      let totalReturned = 0;
      for (const [playerId, bets] of Object.entries(this.round.bets)) {
        const ev = evaluateRoulette(bets, number);
        payouts[playerId] = { staked: ev.totalBet, returned: ev.totalReturned, net: ev.net, lines: ev.lines };
        totalStaked += ev.totalBet;
        totalReturned += ev.totalReturned;
        if (ev.totalReturned > 0) this.bank.add(playerId, ev.totalReturned);
      }
      this.round.result = { number, color, payouts, totalStaked, totalReturned };
      this.history.push(number);
      this.pushResultEvent('roulette', { number, color, payouts, totalStaked, totalReturned });
    } else if (this.game === 'baccarat') {
      if (this.shoe.length < 20) this.shoe = makeShoe(8, this.rng);
      const dealt = playBaccarat(this.shoe);
      this.shoe = dealt.shoe;
      const outcome = dealt.round.outcome;
      const payouts = {};
      let totalStaked = 0;
      let totalReturned = 0;
      for (const [playerId, bets] of Object.entries(this.round.bets)) {
        const po = baccaratPayouts(bets, outcome);
        payouts[playerId] = { staked: po.totalBet, returned: po.totalReturned, net: po.net, lines: po.lines };
        totalStaked += po.totalBet;
        totalReturned += po.totalReturned;
        if (po.totalReturned > 0) this.bank.add(playerId, po.totalReturned);
      }
      this.round.result = { ...dealt.round, payouts, totalStaked, totalReturned };
      this.history.push(outcome);
      this.pushResultEvent('baccarat', { round: dealt.round, payouts, totalStaked, totalReturned });
    } else if (this.game === 'craps') {
      const dice = rollDice(this.rng);
      const total = dice[0] + dice[1];
      const res = resolveCraps({ phase: this.round.crapsPhase, point: this.round.point }, total);
      const payouts = {};
      let totalStaked = 0;
      let totalReturned = 0;
      for (const [playerId, bets] of Object.entries(this.round.bets)) {
        const passStake = bets.pass ?? 0;
        const dontStake = bets.dontPass ?? 0;
        let returned = 0;
        const passResolved = res.returns.pass === 1 || (res.returns.pass === 0 && res.returns.dontPass !== 1 && res.events.some((e) => e === 'pass-lose'));
        const lines = [];
        let nextPass = passStake;
        let nextDont = dontStake;
        if (res.returns.pass === 1) {
          returned += passStake * 2;
          totalStaked += passStake;
          lines.push({ bet: 'pass', amount: passStake, won: passStake > 0, returned: passStake * 2 });
          nextPass = 0;
          if (dontStake > 0) { totalStaked += dontStake; lines.push({ bet: 'dontPass', amount: dontStake, won: false, returned: 0 }); nextDont = 0; }
        } else if (res.returns.dontPass === 1 || res.events.includes('dont-push')) {
          totalStaked += dontStake;
          const back = res.returns.dontPass === 1 ? dontStake * 2 : dontStake;
          returned += back;
          lines.push({ bet: 'dontPass', amount: dontStake, won: res.returns.dontPass === 1 && dontStake > 0, returned: back });
          nextDont = 0;
          if (passStake > 0) { totalStaked += passStake; lines.push({ bet: 'pass', amount: passStake, won: false, returned: 0 }); nextPass = 0; }
        } else if (!passResolved) {
          // Point établi ou relance : les mises restent engagées.
          lines.push({ bet: 'pass', amount: passStake, won: false, returned: 0, pending: true });
          lines.push({ bet: 'dontPass', amount: dontStake, won: false, returned: 0, pending: true });
        }
        payouts[playerId] = { staked: (lines.filter((l) => !l.pending).reduce((s, l) => s + l.amount, 0)), returned, net: returned - lines.filter((l) => !l.pending).reduce((s, l) => s + l.amount, 0), lines, pending: { pass: nextPass, dontPass: nextDont } };
        totalReturned += returned;
        if (returned > 0) this.bank.add(playerId, returned);
        this.round.bets[playerId] = nextPass > 0 || nextDont > 0 ? { pass: nextPass, dontPass: nextDont } : { pass: 0, dontPass: 0 };
      }
      // Les mises encore engagées restent sur le tapis (elles ne sont pas débitées à nouveau).
      if (res.phase === 'comeout') {
        for (const [playerId, b] of Object.entries(this.round.bets)) if (b.pass === 0 && b.dontPass === 0) delete this.round.bets[playerId];
      }
      this.round.crapsPhase = res.phase;
      this.round.point = res.point;
      this.lastRoll = { dice, total };
      this.round.result = { dice, total, events: res.events, payouts, totalStaked, totalReturned, crapsPhase: res.phase, point: res.point };
      this.history.push(total);
      this.pushResultEvent('craps', this.round.result);
    }
    this.phase = 'result';
    this.deadline = now + this.timings.resultMs;
    this.events.push({ type: 'round:result', game: this.game, result: this.round.result });
  }

  pushResultEvent(_game, _result) {
    // L'événement est ajouté par resolveRound après le calcul ; rien à faire ici.
  }

  // ============================================================ BLACKJACK
  startBlackjackBetting(now) {
    this.phase = 'betting';
    this.deadline = now + this.timings.betMs;
    this.roundId++;
    this.round = { result: null };
    this.hands = {};
    this.dealer = [];
    this.actor = null;
    this.botsActed.clear();
    for (const seat of this.seats) {
      if (!seat || !seat.isBot) continue;
      const balance = Math.min(this.bank.get(seat.id), this.maxBet);
      const stake = Math.max(this.minBet, Math.min(this.maxBet, Math.floor(balance * (0.03 + this.rng(30) / 1000))));
      if (this.bank.get(seat.id) >= stake) {
        this.bank.add(seat.id, -stake);
        this.hands[seat.id] = { bet: stake, cards: [], doubled: false, done: false, outcome: null, returned: 0 };
      }
    }
  }

  drawBj() {
    if (this.shoe.length < 30) this.shoe = shuffle(this.shoe, this.rng);
    return this.shoe.pop();
  }

  dealBlackjack(now) {
    const entries = Object.entries(this.hands);
    if (entries.length === 0) {
      this.deadline = now + 1500;
      return;
    }
    this.dealer = [this.drawBj()];
    for (const [, h] of entries) h.cards = [this.drawBj(), this.drawBj()];
    for (const [id, h] of entries) {
      if (isBlackjack(h.cards)) h.done = true;
      else h.done = false;
      void id;
    }
    this.phase = 'player';
    this.advanceBlackjackActor(now);
  }

  advanceBlackjackActor(now) {
    const order = this.seats.filter(Boolean).map((s) => s.id);
    const nextId = order.find((id) => this.hands[id] && !this.hands[id].done);
    if (!nextId) {
      this.phase = 'dealer';
      this.actor = null;
      this.deadline = now + this.timings.dealerMs;
      return;
    }
    this.actor = nextId;
    this.phase = 'player';
    this.deadline = now + this.timings.blackjackActionMs;
    const seat = this.seats[this.seatOf(nextId)];
    if (seat?.isBot) this.botActAt = now + this.timings.botDelayMs;
    else this.botActAt = 0;
  }

  handleBlackjackIntent(playerId, action, payload) {
    if (this.phase === 'betting') {
      if (action !== 'bj:bet') return { ok: false, error: 'Action indisponible.' };
      const seat = this.seats[this.seatOf(playerId)];
      if (!seat) return { ok: false, error: "Vous n'êtes pas assis à cette table." };
      if (this.hands[playerId]) return { ok: false, error: 'Mise déjà placée pour cette manche.' };
      const amount = payload?.amount;
      if (!Number.isInteger(amount) || amount <= 0) return { ok: false, error: 'Montant invalide.' };
      if (amount < this.minBet) return { ok: false, error: `Mise minimale : ${this.minBet} RC.` };
      if (amount > this.maxBet) return { ok: false, error: `Mise maximale : ${this.maxBet} RC.` };
      if (this.bank.get(playerId) < amount) return { ok: false, error: 'Solde insuffisant.' };
      this.bank.add(playerId, -amount);
      this.hands[playerId] = { bet: amount, cards: [], doubled: false, done: false, outcome: null, returned: 0 };
      return { ok: true };
    }
    if (this.phase !== 'player') return { ok: false, error: "Ce n'est pas le moment d'agir." };
    if (this.actor !== playerId) return { ok: false, error: "Ce n'est pas votre tour." };
    return this.blackjackAct(playerId, action);
  }

  blackjackAct(playerId, action) {
    const hand = this.hands[playerId];
    if (!hand || hand.done) return { ok: false, error: 'Main terminée.' };
    if (!['bj:hit', 'bj:stand', 'bj:double'].includes(action)) return { ok: false, error: 'Action inconnue.' };
    if (action === 'bj:hit') {
      hand.cards.push(this.drawBj());
      if (bjHandValue(hand.cards).total >= 21) hand.done = true;
    } else if (action === 'bj:stand') {
      hand.done = true;
    } else {
      if (hand.cards.length !== 2 || hand.doubled) return { ok: false, error: 'Double impossible sur cette main.' };
      if (this.bank.get(playerId) < hand.bet) return { ok: false, error: 'Solde insuffisant pour doubler.' };
      this.bank.add(playerId, -hand.bet);
      hand.bet *= 2;
      hand.doubled = true;
      hand.cards.push(this.drawBj());
      hand.done = true;
    }
    this.now = this.now; // horloge fixée par tick
    this.advanceBlackjackActor(this.lastTickNow ?? this.now);
    return { ok: true };
  }

  settleBlackjack() {
    // Le croupier complète sa main (tire jusqu'à 17 ; sans carte cachée, une seule carte au départ).
    while (bjHandValue(this.dealer).total < 17 || this.dealer.length < 2) this.dealer.push(this.drawBj());
    const result = {};
    for (const [id, hand] of Object.entries(this.hands)) {
      const settled = bjSettle({ player: hand.cards, dealer: this.dealer, bet: hand.bet, doubled: hand.doubled });
      hand.outcome = settled.outcome;
      hand.returned = settled.returned;
      hand.done = true;
      if (settled.returned > 0) this.bank.add(id, settled.returned);
      result[id] = { outcome: settled.outcome, bet: hand.bet, returned: settled.returned, net: settled.returned - hand.bet };
    }
    this.round = { result: { dealer: this.dealer, dealerTotal: bjHandValue(this.dealer).total, hands: result } };
    this.events.push({ type: 'round:result', game: 'blackjack', result: this.round.result });
  }

  forfeitHand(playerId, seat) {
    const hand = this.hands[playerId];
    if (!hand || hand.outcome) return;
    hand.cards.push(this.drawBj());
    if (bjHandValue(hand.cards).total > 21) hand.done = true;
    else if (seat?.isBot) hand.done = true;
  }

  // ============================================================ POKER
  activePokerSeats() {
    return this.seats.filter((s) => s && s.stack > 0);
  }

  startPokerHand(now) {
    if (this.game !== 'poker') return;
    // En cash game, les bots sans tapis rachètent automatiquement.
    if (this.mode === 'cash') {
      for (const s of this.seats) {
        if (s && s.isBot && s.stack < this.bigBlind * 5) {
          const add = Math.min(this.buyIn, this.bank.get(s.id));
          if (add > 0) {
            this.bank.add(s.id, -add);
            s.stack += add;
            s.buyInPaid += add;
          }
        }
      }
    }
    const active = this.activePokerSeats();
    if (active.length < 2) {
      this.phase = 'waiting';
      this.deadline = null;
      return;
    }
    const idxs = this.seats.map((s, i) => (s && s.stack > 0 ? i : -1)).filter((i) => i >= 0);
    const cur = idxs.indexOf(this.button);
    this.button = idxs[(cur + 1) % idxs.length];
    this.handNo++;
    this.hand = holdem.createHand({
      players: active.map((s) => ({ id: s.id, name: s.name, isBot: s.isBot, level: s.level, stack: s.stack })),
      sb: this.smallBlind, bb: this.bigBlind, button: active.findIndex((s) => s.index === this.button), rng: this.rng,
    });
    this.phase = 'hand';
    this.lastResult = null;
    this.onPokerActor(now);
  }

  onPokerActor(now) {
    if (!this.hand || this.hand.phase === 'showdown' || this.hand.phase === 'handover') return;
    const actor = this.hand.actor;
    if (actor === null) return;
    const seat = this.seatOf(this.hand.seats[actor].id);
    const s = seat >= 0 ? this.seats[seat] : null;
    this.deadline = now + this.timings.pokerActionMs;
    if (!s || s.isBot || !s.connected) this.botActAt = now + this.timings.botDelayMs;
    else this.botActAt = 0;
  }

  applyPokerResult(now) {
    const h = this.hand;
    for (const hs of h.seats) {
      const si = this.seatOf(hs.id);
      if (si >= 0 && this.seats[si].id === hs.id) {
        // Le tapis de la main est recopié sur le siège (les bots peuvent partager le même id de profil).
        this.seats[si].stack = hs.stack;
      } else {
        // Plusieurs sièges ne partagent jamais un id : rien à faire.
      }
    }
    this.lastResult = { winners: h.result.winners, pot: h.result.pot, payouts: h.result.payouts, type: h.result.type, revealed: h.result.revealed, board: h.community };
    this.events.push({ type: 'hand:result', result: this.lastResult });
    if (this.mode === 'sng') {
      for (const s of [...this.seats]) {
        if (s && s.stack <= 0) {
          this.seats[s.index] = null;
          if (!s.isBot) this.events.push({ type: 'notice', playerId: s.id, text: 'Éliminé du Sit & Go.' });
        }
      }
      const left = this.activePokerSeats();
      if (left.length <= 1) {
        const winner = left[0];
        if (winner && !winner.isBot) {
          this.bank.add(winner.id, this.prizePool);
          this.events.push({ type: 'notice', playerId: winner.id, text: `Victoire du Sit & Go : +${this.prizePool} RC.` });
        }
        if (winner) winner.stack += 0; // tapis restant non remboursé : le prix est le pot
        this.prizePool = 0;
        this.phase = 'finished';
        this.finishedAt = now;
        this.deadline = null;
        return;
      }
    }
    this.phase = 'handover';
    this.deadline = now + this.timings.pokerNextHandMs;
  }

  handlePokerIntent(playerId, action, payload, now = this.now) {
    if (this.phase === 'countdown') return { ok: false, error: 'Le tournoi va bientôt commencer.' };
    if (this.phase !== 'hand' || !this.hand) return { ok: false, error: 'Aucune main en cours.' };
    if (action === 'poker:rebuy') {
      if (this.mode !== 'cash') return { ok: false, error: 'Rachat impossible en tournoi.' };
      const seat = this.seats[this.seatOf(playerId)];
      if (!seat) return { ok: false, error: "Vous n'êtes pas assis." };
      if (seat.stack > 0) return { ok: false, error: 'Vous avez encore des jetons.' };
      const want = Math.min(this.buyIn, this.bank.get(playerId));
      if (want < this.bigBlind * 10) return { ok: false, error: 'Solde insuffisant pour racheter.' };
      this.bank.add(playerId, -want);
      seat.stack += want;
      seat.buyInPaid += want;
      return { ok: true };
    }
    if (!['poker:fold', 'poker:check', 'poker:call', 'poker:raise', 'poker:allin'].includes(action)) return { ok: false, error: 'Action inconnue.' };
    const actor = this.hand.actor;
    if (actor === null) return { ok: false, error: 'Aucune action attendue.' };
    if (this.hand.seats[actor].id !== playerId) return { ok: false, error: "Ce n'est pas votre tour." };
    const seatIdx = this.seatOf(playerId);
    const holdemSeat = this.hand.seats[actor];
    if (seatIdx < 0 || !this.hand.seats[actor]) return { ok: false, error: 'Siège introuvable.' };
    const res = holdem.act(this.hand, actor, { type: action.slice(6), amount: payload?.amount });
    if (!res.ok) return res;
    void holdemSeat;
    if (this.hand.phase === 'showdown' || this.hand.phase === 'handover') this.applyPokerResult(now);
    else this.onPokerActor(now);
    return { ok: true };
  }

  botPokerTurn(now) {
    const actor = this.hand.actor;
    const seatIdx = this.seatOf(this.hand.seats[actor].id);
    const seat = this.seats[seatIdx];
    if (seat?.isBot || !seat || !seat.connected) {
      const legal = holdem.legalActions(this.hand, actor);
      if (!legal) return;
      let choice;
      if (!seat || !seat.connected) {
        // Joueur déconnecté : action automatique prudente (checker si possible, sinon se coucher).
        choice = legal.canCheck ? { type: 'check' } : { type: 'fold' };
      } else {
        choice = botPokerAction(seat.level, {
          hole: this.hand.seats[actor].hole, community: this.hand.community, legal, pot: this.hand.pot + this.hand.seats.reduce((s, p) => s + p.bet, 0), rng: this.rng,
        });
        if (choice.type === 'raise') {
          if (!legal.canRaise) choice = { type: legal.call > 0 ? 'call' : 'check' };
          else choice.amount = Math.max(legal.minRaise, Math.min(legal.maxRaise, choice.amount));
        }
      }
      const res = holdem.act(this.hand, actor, choice);
      if (!res.ok) {
        // Repli sûr : ne jamais bloquer la table.
        holdem.act(this.hand, actor, legal.canCheck ? { type: 'check' } : { type: 'fold' });
      }
      if (this.hand.phase === 'showdown' || this.hand.phase === 'handover') this.applyPokerResult(now);
      else this.onPokerActor(now);
    }
  }

  // ============================================================ INTENTIONS
  handleIntent(playerId, action, payload = {}, now = this.now) {
    this.now = now;
    this.lastTickNow = now;
    if (typeof action !== 'string') return { ok: false, error: 'Action invalide.' };
    if (this.game === 'poker') return this.handlePokerIntent(playerId, action, payload, now);
    if (this.game === 'blackjack') return this.handleBlackjackIntent(playerId, action, payload);
    if (this.game === 'roulette' || this.game === 'baccarat' || this.game === 'craps') return this.handleBetIntent(playerId, action, payload);
    return { ok: false, error: 'Jeu inconnu.' };
  }

  // ============================================================ BOUCLE
  tick(now) {
    this.events = [];
    this.now = now;
    this.lastTickNow = now;
    this.expireDisconnected(now);
    if (this.humans.length === 0 && this.playerCount === 0) return this.events;

    if (this.game === 'poker') {
      if (this.phase === 'countdown' && now >= this.deadline) {
        this.startPokerHand(now);
      } else if (this.phase === 'hand' && this.hand) {
        const actor = this.hand.actor;
        if (actor !== null) {
          if (this.botActAt > 0 && now >= this.botActAt) this.botPokerTurn(now);
          else if (this.deadline !== null && now >= this.deadline) {
            const legal = holdem.legalActions(this.hand, actor);
            if (legal) {
              holdem.act(this.hand, actor, legal.canCheck ? { type: 'check' } : { type: 'fold' });
              if (this.hand.phase === 'showdown' || this.hand.phase === 'handover') this.applyPokerResult(now);
              else this.onPokerActor(now);
            }
          }
        }
      } else if (this.phase === 'handover' && this.deadline !== null && now >= this.deadline) {
        if (this.activePokerSeats().length >= 2) this.startPokerHand(now);
        else if (this.mode === 'cash') this.phase = 'waiting';
      } else if (this.phase === 'waiting' && this.mode === 'sng') {
        if (this.activePokerSeats().length >= 2) {
          this.phase = 'countdown';
          this.deadline = now + this.timings.sngStartMs;
        }
      }
      return this.events;
    }

    if (this.game === 'blackjack') {
      if (this.phase === 'waiting' || this.phase === 'lobby') return this.events;
      if (this.phase === 'betting' && this.deadline !== null && now >= this.deadline) {
        this.dealBlackjack(now);
      } else if (this.phase === 'player') {
        const actor = this.actor;
        const seat = actor ? this.seats[this.seatOf(actor)] : null;
        if (actor && this.botActAt > 0 && now >= this.botActAt && seat?.isBot) {
          this.autoplayBlackjackBot(seat, now);
        } else if (actor && (!seat || !seat.connected) && now >= this.deadline) {
          this.blackjackAct(actor, 'bj:stand');
        } else if (actor && now >= this.deadline) {
          this.blackjackAct(actor, 'bj:stand');
        }
      } else if (this.phase === 'dealer' && now >= this.deadline) {
        this.settleBlackjack();
        this.phase = 'result';
        this.deadline = now + this.timings.resultMs;
      } else if (this.phase === 'result' && now >= this.deadline) {
        this.startBlackjackBetting(now);
      }
      return this.events;
    }

    // Roulette, baccarat, craps : fenêtre de mise puis résultat.
    if (this.phase === 'waiting') {
      this.startRound(now);
      this.events.push({ type: 'round:start', game: this.game, roundId: this.roundId });
    } else if (this.phase === 'betting' && this.deadline !== null && now >= this.deadline) {
      if (Object.keys(this.round.bets).length === 0 || Object.values(this.round.bets).every((b) => (Array.isArray(b) ? b.length === 0 : Object.values(b).every((v) => !v)))) {
        // Personne n'a misé : on relance une courte fenêtre.
        if (this.game === 'blackjack') this.startBlackjackBetting(now);
        else {
          this.aiBet(now);
          if (Object.keys(this.round.bets).length === 0) this.startRound(now);
          else this.resolveRound(now);
        }
      } else {
        this.resolveRound(now);
      }
    } else if (this.phase === 'result' && this.deadline !== null && now >= this.deadline) {
      if (this.humans.length === 0 && this.playerCount === 0) this.phase = 'waiting';
      else this.startRound(now);
    }
    return this.events;
  }

  autoplayBlackjackBot(seat, now) {
    const hand = this.hands[seat.id];
    if (!hand) {
      this.advanceBlackjackActor(now);
      return;
    }
    const dealerUp = this.dealer[0] ? bjHandValue([this.dealer[0]]).total : 10;
    const v = bjHandValue(hand.cards);
    const canDouble = hand.cards.length === 2 && !hand.doubled && this.bank.get(seat.id) >= hand.bet;
    let action = botBlackjackAction(seat.level, v.total, v.soft, hand.cards.length === 2, dealerUp, this.rng);
    if (action === 'double' && !canDouble) action = v.total >= 17 ? 'stand' : 'hit';
    this.blackjackAct(seat.id, action === 'hit' ? 'bj:hit' : action === 'double' ? 'bj:double' : 'bj:stand');
    void now;
  }

  // ============================================================ ÉTAT PUBLIC
  publicState(viewerId = null) {
    const seats = this.seats.map((s) =>
      s ? { id: s.id, index: s.index, name: s.name, avatar: s.avatar, level: s.level, isBot: s.isBot, connected: s.connected, stack: this.game === 'poker' ? s.stack : undefined } : null,
    );
    const base = {
      id: this.id, game: this.game, name: this.name, isPrivate: this.isPrivate, mode: this.game === 'poker' ? this.mode : null,
      code: this.seatOf(viewerId) >= 0 ? this.code : null, hostId: this.hostId, waitForHost: this.waitForHost,
      minBet: this.minBet, maxBet: this.maxBet, bigBlind: this.game === 'poker' ? this.bigBlind : null, smallBlind: this.game === 'poker' ? this.smallBlind : null,
      buyIn: this.game === 'poker' ? this.buyIn : null, maxSeats: this.maxSeats, seats, phase: this.phase,
      deadline: this.deadline, now: this.now, roundId: this.roundId, history: this.history?.slice(-12) ?? [],
      prizePool: this.game === 'poker' && this.mode === 'sng' ? this.prizePool : null,
    };
    if (this.game === 'poker') {
      base.poker = this.publicPoker(viewerId);
      return base;
    }
    base.round = this.publicRound();
    if (this.game === 'blackjack') {
      base.blackjack = {
        actor: this.actor,
        dealer: this.dealer,
        hands: this.hands,
        phase: this.phase,
      };
    }
    return base;
  }

  publicPoker(viewerId = null) {
    const h = this.hand;
    if (!h) return { handNo: this.handNo, button: this.button, lastResult: this.lastResult };
    const reveal = h.phase === 'showdown';
    return {
      handNo: this.handNo,
      button: h.button,
      phase: h.phase,
      actor: h.actor,
      community: h.community,
      pot: h.pot + h.seats.reduce((s, p) => s + p.bet, 0),
      currentBet: h.currentBet,
      minRaise: h.currentBet + h.minRaise,
      seats: h.seats.map((p, i) => {
        const tableSeat = this.seats.find((s) => s && s.id === p.id);
        return {
          id: p.id, name: p.name, seat: tableSeat?.index ?? i, stack: p.stack, bet: p.bet, folded: p.folded, allIn: p.allIn,
          hole: reveal || p.id === viewerId ? p.hole : [],
          isBot: p.isBot, level: p.level, connected: tableSeat?.connected ?? true,
        };
      }),
      lastResult: this.lastResult,
    };
  }
}
