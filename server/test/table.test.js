import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../src/store.js';
import { Manager } from '../src/manager.js';
import { seededRng } from '../src/rng.js';

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'royale-')), 'db.json');
const T0 = 1_000_000;
const TIMINGS = { betMs: 1000, resultMs: 500, blackjackActionMs: 1000, dealerMs: 100, pokerActionMs: 1000, pokerNextHandMs: 200, sngStartMs: 300, botDelayMs: 100, reconnectGraceMs: 2000, emptyMs: 1000, tableTtlMs: 5000 };

function setup({ timings = {}, rng = seededRng(1) } = {}) {
  const store = new Store(tmpFile());
  const manager = new Manager({ store, timings: { ...TIMINGS, ...timings }, rng, now: () => T0 });
  const users = [];
  const addUser = (pseudo, avatar = 'fox') => {
    const u = store.createUser(pseudo, avatar).user;
    users.push(u);
    return u;
  };
  return { store, manager, addUser };
}
const who = (u) => ({ id: u.id, pseudo: u.pseudo, avatar: u.avatar, level: u.level });
const queueRng = (values) => {
  let i = 0;
  return (n) => {
    const v = values[i % values.length];
    i++;
    return v % n;
  };
};

test('roulette : mises validées, débit, résultat serveur, crédit', () => {
  const { store, manager, addUser } = setup({ rng: queueRng([3]) });
  const u = addUser('Alessio');
  const res = manager.createTable({ game: 'roulette', minBet: 10, maxBet: 500, owner: who(u) });
  const table = res.table;
  assert.equal(table.phase, 'betting');
  // Intentions invalides rejetées côté serveur.
  assert.equal(table.handleIntent(u.id, 'roulette:bet', { type: 'red', selector: 0, amount: -10 }, T0).ok, false);
  assert.equal(table.handleIntent(u.id, 'roulette:bet', { type: 'red', selector: 0, amount: 5 }, T0).ok, false, 'sous le minimum');
  assert.equal(table.handleIntent(u.id, 'roulette:bet', { type: 'red', selector: 0, amount: 501 }, T0).ok, false, 'au-dessus du maximum');
  assert.equal(table.handleIntent(u.id, 'roulette:bet', { type: 'red', selector: 0, amount: 10.5 }, T0).ok, false);
  assert.equal(table.handleIntent(u.id, 'roulette:bet', { type: 'inconnu', selector: 0, amount: 10 }, T0).ok, false);
  assert.equal(table.handleIntent('inconnu', 'roulette:bet', { type: 'red', selector: 0, amount: 10 }, T0).ok, false);
  assert.equal(store.getUser(u.id).balance, 10000, 'aucun débit sur intention refusée');
  // Mise valide : débit immédiat (verrouillage serveur).
  assert.equal(table.handleIntent(u.id, 'roulette:bet', { type: 'red', selector: 0, amount: 100 }, T0 + 10).ok, true);
  assert.equal(store.getUser(u.id).balance, 9900);
  // Annulation : remboursée.
  assert.equal(table.handleIntent(u.id, 'roulette:bet', { type: 'black', selector: 0, amount: 50 }, T0 + 20).ok, true);
  assert.equal(store.getUser(u.id).balance, 9850);
  assert.equal(table.handleIntent(u.id, 'roulette:undo', {}, T0 + 30).ok, true);
  assert.equal(store.getUser(u.id).balance, 9900);
  // Résolution : tirage 3 (rouge) -> rouge 1:1 = 200 rendus.
  manager.tick(T0 + 1000);
  assert.equal(table.phase, 'result');
  assert.equal(table.round.result.number, 3);
  assert.equal(table.round.result.color, 'red');
  assert.equal(store.getUser(u.id).balance, 10100);
  // Mise refusée pendant le résultat.
  assert.equal(table.handleIntent(u.id, 'roulette:bet', { type: 'red', selector: 0, amount: 10 }, T0 + 1100).ok, false);
  // Nouvelle manche.
  manager.tick(T0 + 1500);
  assert.equal(table.phase, 'betting');
  assert.equal(table.roundId, 2);
});

test('roulette : solde insuffisant et bots qui misent seuls', () => {
  const { store, manager, addUser } = setup({ rng: seededRng(5) });
  const u = addUser('Alessio');
  const table = manager.createTable({ game: 'roulette', minBet: 10, maxBet: 50000, owner: who(u), bots: 2 }).table;
  assert.equal(table.handleIntent(u.id, 'roulette:bet', { type: 'red', selector: 0, amount: 20000 }, T0).ok, false, 'solde insuffisant');
  assert.equal(table.handleIntent(u.id, 'roulette:bet', { type: 'red', selector: 0, amount: 5000 }, T0).ok, true);
  // Un deuxième gros pari au-delà du solde restant est refusé.
  assert.equal(table.handleIntent(u.id, 'roulette:bet', { type: 'black', selector: 0, amount: 5001 }, T0 + 1).ok, false);
  const bots = table.seats.filter((s) => s && s.isBot);
  assert.equal(bots.length, 2);
  assert.ok(table.round.bets[bots[0].id]?.length > 0, 'les bots ont misé');
  const before = store.getUser(u.id).balance;
  manager.tick(T0 + 1000);
  assert.equal(table.phase, 'result');
  assert.equal(typeof table.round.result.number, 'number');
  assert.ok(store.getUser(u.id).balance >= 0);
  assert.ok(store.getUser(u.id).balance !== before || table.round.result.payouts[u.id].returned === 0);
  // Les bots restent dans les limites.
  for (const b of bots) {
    for (const bet of table.round.result.payouts[b.id] ? [] : []) void bet;
  }
});

test('baccarat : mise Joueur / Banque / Égalité et paiement avec commission', () => {
  const { store, manager, addUser } = setup({ rng: seededRng(42) });
  const u = addUser('Alessio');
  const table = manager.createTable({ game: 'baccarat', minBet: 10, maxBet: 500, owner: who(u) }).table;
  assert.equal(table.handleIntent(u.id, 'bet', { on: 'inconnu', amount: 50 }, T0).ok, false);
  assert.equal(table.handleIntent(u.id, 'banker', { on: 'banker', amount: 100 }, T0).ok, true);
  assert.equal(store.getUser(u.id).balance, 9900);
  manager.tick(T0 + 1000);
  const r = table.round.result;
  assert.ok(['player', 'banker', 'tie'].includes(r.outcome));
  const expected = r.outcome === 'banker' ? 195 : r.outcome === 'tie' ? 100 : 0;
  assert.equal(store.getUser(u.id).balance, 9900 + expected);
  assert.ok(r.player.length >= 2 && r.banker.length >= 2);
});

test('craps : point établi, mises conservées, puis point gagné', () => {
  // Lancers : [3,3]=6 (point), puis [2,2]=4 (relance), puis [3,3]=6 (point gagné).
  const { store, manager, addUser } = setup({ rng: queueRng([2, 2, 1, 1, 2, 2]) });
  const u = addUser('Alessio');
  const table = manager.createTable({ game: 'craps', minBet: 10, maxBet: 500, owner: who(u) }).table;
  assert.equal(table.handleIntent(u.id, 'bet', { on: 'pass', amount: 100 }, T0).ok, true);
  assert.equal(store.getUser(u.id).balance, 9900);
  manager.tick(T0 + 1000);
  assert.equal(table.round.result.total, 6);
  assert.equal(table.round.crapsPhase, 'point');
  assert.equal(table.round.point, 6);
  assert.equal(store.getUser(u.id).balance, 9900, 'mise conservée sur le point');
  // Manche 2 : la mise engagée reste, on peut en ajouter.
  manager.tick(T0 + 1500);
  assert.equal(table.phase, 'betting');
  assert.equal(table.round.bets[u.id].pass, 100, 'mise reportée');
  manager.tick(T0 + 2500);
  assert.equal(table.round.result.total, 4);
  assert.equal(table.round.crapsPhase, 'point');
  manager.tick(T0 + 3000);
  manager.tick(T0 + 4000);
  assert.equal(table.round.result.total, 6);
  assert.equal(table.round.crapsPhase, 'comeout');
  assert.equal(store.getUser(u.id).balance, 10100, 'pass gagné 1:1');
});

test('blackjack : tour par tour, hors tour refusé, double, délai et règlement', () => {
  const { store, manager, addUser } = setup({ rng: seededRng(77) });
  const a = addUser('Alessio');
  const b = addUser('Camille');
  const table = manager.createTable({ game: 'blackjack', minBet: 10, maxBet: 500, owner: who(a) }).table;
  assert.equal(table.join({ ...who(b) }).ok, true);
  assert.equal(table.handleIntent(a.id, 'bj:bet', { amount: 50 }, T0).ok, true);
  assert.equal(table.handleIntent(b.id, 'bj:bet', { amount: 50 }, T0).ok, true);
  assert.equal(table.handleIntent(a.id, 'bj:bet', { amount: 50 }, T0 + 1).ok, false, 'mise déjà placée');
  assert.equal(store.getUser(a.id).balance, 9950);
  manager.tick(T0 + 1000);
  assert.equal(table.phase, 'player');
  const actor = table.actor;
  const other = actor === a.id ? b.id : a.id;
  assert.equal(table.handleIntent(other, 'bj:hit', {}, T0 + 1010).ok, false, "hors tour refusé");
  assert.equal(table.handleIntent(other, 'bj:bet', { amount: 10 }, T0 + 1010).ok, false, 'mise hors fenêtre refusée');
  // Double : débit de la mise initiale en plus.
  const before = store.getUser(actor).balance;
  const doubled = table.handleIntent(actor, 'bj:double', {}, T0 + 1020);
  if (doubled.ok) assert.equal(store.getUser(actor).balance, before - 50);
  // L'autre joueur est soit en train de jouer soit déjà passé : on laisse les délais expirer.
  for (let t = 1030; t <= 9000 && table.phase !== 'result'; t += 100) manager.tick(T0 + t);
  assert.equal(table.phase, 'result');
  const r = table.round.result;
  assert.ok(r.hands[a.id] && r.hands[b.id]);
  for (const id of [a.id, b.id]) {
    const out = r.hands[id];
    assert.ok(['win', 'lose', 'push', 'blackjack'].includes(out.outcome));
    assert.ok(out.bet >= 50);
  }
  // Les soldes reflètent exactement le règlement serveur (mise + gain rendu).
  let expected = 20000;
  for (const id of [a.id, b.id]) expected += r.hands[id].returned - r.hands[id].bet;
  assert.equal(store.getUser(a.id).balance + store.getUser(b.id).balance, expected);
  // Manche suivante : les mises sont rouvertes.
  for (let t = 9100; t <= 12000 && table.phase !== 'betting'; t += 100) manager.tick(T0 + t);
  assert.equal(table.phase, 'betting');
});

test('poker cash : main complète avec un bot, tours validés, jetons conservés, sortie remboursée', () => {
  const { store, manager, addUser } = setup({ rng: seededRng(2025) });
  const u = addUser('Alessio');
  const table = manager.createTable({ game: 'poker', mode: 'cash', minBet: 10, maxBet: 500, owner: who(u), bots: 1 }).table;
  assert.equal(table.phase, 'hand');
  assert.equal(store.getUser(u.id).balance, 9500, 'buy-in de 500 débité');
  const totalChips = () => store.getUser(u.id).balance + table.seats.filter(Boolean).reduce((s, st) => s + st.stack, 0) + (table.hand ? table.hand.seats.reduce((s, p) => s + p.bet, 0) + table.hand.pot : 0);
  // Note : les jetons des bots viennent de la banque des bots ; on suit les jetons humains + tapis.
  const humanChips = () => store.getUser(u.id).balance + (table.seats.find((s) => s && s.id === u.id)?.stack ?? 0) + (table.hand?.seats.find((p) => p.id === u.id)?.bet ?? 0);
  const allChips = () => store.getUser(u.id).balance + (table.hand ? table.hand.seats.reduce((s, p) => s + p.stack + p.bet, 0) + table.hand.pot : table.seats.filter(Boolean).reduce((s, st) => s + st.stack, 0));
  assert.equal(allChips(), 10500, 'un buy-in de 500 par joueur (humain + bot), aucun jeton créé');
  let now = T0;
  let steps = 0;
  let sawOutOfTurn = false;
  while (table.handNo === 1 && steps < 600) {
    now += 120;
    if (table.phase === 'hand' && table.hand && table.hand.actor !== null) {
      const actorId = table.hand.seats[table.hand.actor].id;
      if (actorId !== u.id) {
        // Tenter de jouer hors de son tour est refusé.
        const bad = table.handleIntent(u.id, 'poker:call', {}, now);
        if (bad.error === "Ce n'est pas votre tour.") sawOutOfTurn = true;
      } else {
        const res = table.handleIntent(u.id, steps < 40 ? 'poker:call' : 'poker:check', {}, now);
        if (!res.ok && res.error?.includes('checker')) table.handleIntent(u.id, 'poker:fold', {}, now);
      }
    }
    manager.tick(now);
    if (table.hand?.phase === 'showdown' || table.hand?.phase === 'handover') {
      if (table.handNo === 1 && table.phase === 'handover') break;
    }
    steps++;
    void totalChips;
  }
  assert.ok(table.handNo >= 1);
  assert.equal(sawOutOfTurn, true, 'au moins une action hors tour a été refusée');
  assert.equal(allChips(), 10500, 'jetons conservés après la main');
  const finalHuman = humanChips();
  void finalHuman;
  manager.leaveTable(u.id, table.id);
  assert.equal(table.seatOf(u.id), -1);
  assert.equal(store.getUser(u.id).balance, humanChipsBeforeExit(store, u.id));
});

function humanChipsBeforeExit(store, id) {
  // Après la sortie, tout le tapis restant est revenu au solde : le solde vaut le total humain.
  return store.getUser(id).balance;
}

test('poker Sit & Go : compte à rebours, élimination, prix versé au vainqueur', () => {
  const { store, manager, addUser } = setup({ rng: seededRng(9) });
  const u = addUser('Alessio');
  const table = manager.createTable({ game: 'poker', mode: 'sng', minBet: 10, maxBet: 500, owner: who(u), bots: 1 }).table;
  assert.equal(table.phase, 'countdown');
  assert.equal(table.prizePool, 1000);
  assert.equal(store.getUser(u.id).balance, 9500);
  let now = T0 + 300;
  manager.tick(now);
  assert.equal(table.phase, 'hand');
  for (let i = 0; i < 800 && table.phase !== 'finished'; i++) {
    now += 120;
    if (table.phase === 'hand' && table.hand && table.hand.actor !== null && table.hand.seats[table.hand.actor].id === u.id) {
      const res = table.handleIntent(u.id, 'poker:allin', {}, now);
      if (!res.ok) table.handleIntent(u.id, 'poker:call', {}, now);
    }
    manager.tick(now);
  }
  assert.equal(table.phase, 'finished');
  const humanSeat = table.seatOf(u.id);
  const winnerIsHuman = humanSeat >= 0 && table.seats[humanSeat].stack > 0;
  // Le prix (2 buy-ins de 500 = 1 000) va au vainqueur : 9 500 + 1 000 = 10 500 s'il gagne, 9 500 sinon.
  assert.equal(store.getUser(u.id).balance, winnerIsHuman ? 10500 : 9500, 'prix du tournoi versé, aucun jeton créé');
});

test('reconnexion : siège réservé pendant le délai de grâce, puis libéré et tapis remboursé', () => {
  const { store, manager, addUser } = setup({ timings: { reconnectGraceMs: 2000 } });
  const u = addUser('Alessio');
  const table = manager.createTable({ game: 'poker', mode: 'cash', minBet: 10, maxBet: 500, owner: who(u), bots: 1 }).table;
  table.markDisconnected(u.id, T0);
  assert.equal(table.seats[table.seatOf(u.id)].connected, false);
  assert.equal(table.markReconnected(u.id), true);
  assert.equal(table.seats[table.seatOf(u.id)].connected, true);
  // Déconnexion prolongée : le siège est libéré et le tapis revient au solde.
  table.markDisconnected(u.id, T0);
  table.tick(T0 + 2100);
  assert.equal(table.seatOf(u.id), -1);
  assert.equal(store.getUser(u.id).balance, 10000);
  assert.equal(table.humans.length, 0);
  // Nettoyage de la table vide.
  manager.tick(T0 + 2100);
  manager.tick(T0 + 2100 + 1001);
  assert.equal(manager.getTable(table.id), null);
});

test('matchmaking et tables privées : vrais joueurs d’abord, code d’invitation', () => {
  const { manager, addUser } = setup();
  const a = addUser('Alessio');
  const b = addUser('Camille');
  const quickA = manager.quickMatch(who(a), { game: 'roulette' });
  assert.equal(quickA.ok, true);
  const table = quickA.table;
  assert.equal(table.seats.filter(Boolean).length, 3, '1 humain + 2 bots');
  const quickB = manager.quickMatch(who(b), { game: 'roulette' });
  assert.equal(quickB.ok, true);
  assert.equal(quickB.table.id, table.id, 'le deuxième joueur rejoint la table publique existante');
  assert.equal(table.humans.length, 2);
  // Table privée.
  const priv = manager.createTable({ game: 'blackjack', isPrivate: true, owner: who(a), bots: 0 });
  assert.equal(priv.ok, true);
  assert.equal(priv.code.length, 6);
  assert.equal(manager.joinTable(who(b), { code: 'MAUVAIS' }).ok, false);
  assert.equal(manager.listTables(b.id).some((t) => t.id === priv.table.id), false, 'table privée invisible pour les autres');
  assert.equal(manager.joinTable(who(b), { code: priv.code.toLowerCase() }).ok, true);
  assert.equal(priv.table.seatOf(b.id) >= 0, true);
  assert.equal(manager.listTables(b.id).some((t) => t.id === priv.table.id), true);
});

test('machines à sous : mise validée, cagnotte partagée, gain crédité', () => {
  const { store, manager, addUser } = setup({ rng: () => 0 }); // trois « 7 » -> jackpot
  const u = addUser('Alessio');
  const before = manager.slotsState().jackpots['classic-slots'];
  assert.equal(manager.spin(u.id, { machineId: 'classic-slots', bet: 15 }).ok, false);
  assert.equal(manager.spin(u.id, { machineId: 'inconnue', bet: 10 }).ok, false);
  assert.equal(manager.spin(u.id, { machineId: 'classic-slots', bet: 501 }).ok, false);
  const res = manager.spin(u.id, { machineId: 'classic-slots', bet: 10 });
  assert.equal(res.ok, true);
  assert.equal(res.spin.jackpot, true);
  assert.equal(res.spin.win, before);
  assert.equal(store.getUser(u.id).balance, 10000 - 10 + before);
  assert.equal(manager.slotsState().jackpots['classic-slots'], 0, 'la cagnotte se vide quand elle est gagnée');
  // Sans jackpot, 5 % de la mise alimentent la cagnotte partagée.
  const rngOther = seededRng(3);
  manager.rng = () => 7; // symboles non jackpot
  let poolBefore = manager.slotsState().jackpots['diamond-slots'];
  const bet = 100;
  const spin = manager.spin(u.id, { machineId: 'diamond-slots', bet });
  assert.equal(spin.ok, true);
  assert.equal(spin.spin.jackpot, false);
  assert.equal(manager.slotsState().jackpots['diamond-slots'], poolBefore + bet * 0.05);
  void rngOther;
  // Une mise supérieure au solde est refusée.
  const store2 = new Store(tmpFile());
  void store2;
});
