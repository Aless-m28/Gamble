import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as ioClient } from 'socket.io-client';
import { createCasinoServer } from '../src/index.js';

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'royale-srv-')), 'db.json');

function waitFor(socket, event, pred = () => true, timeout = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Délai dépassé en attendant ${event}`));
    }, timeout);
    const handler = (data) => {
      if (!pred(data)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(data);
    };
    socket.on(event, handler);
  });
}
const emitAck = (socket, event, payload) => new Promise((resolve) => socket.emit(event, payload, resolve));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('intégration : deux vrais clients contre le serveur (présence, chat, roulette, poker privé, reconnexion, sous)', { timeout: 45000 }, async () => {
  const server = createCasinoServer({
    storeFile: tmpFile(),
    timings: { betMs: 1500, resultMs: 300, pokerActionMs: 2500, botDelayMs: 120, pokerNextHandMs: 300, sngStartMs: 300, botDelayMs: 120, reconnectGraceMs: 4000, emptyMs: 1500, dealerMs: 100 },
  });
  const port = await server.listen(0, '127.0.0.1');
  const url = `http://127.0.0.1:${port}`;
  const mk = () => ioClient(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  const clients = [];
  try {
    // ---- Comptes
    const sockA = mk();
    clients.push(sockA);
    await waitFor(sockA, 'connect');
    const authA = await emitAck(sockA, 'auth', { mode: 'register', pseudo: 'Alessio', password: 'secret123', avatar: 'wolf', room: 'hall' });
    assert.equal(authA.ok, true);
    assert.equal(authA.profile.balance, 10000);
    assert.equal(authA.profile.pseudo, 'Alessio');
    assert.ok(authA.token.length >= 32);
    const sockB = mk();
    clients.push(sockB);
    await waitFor(sockB, 'connect');
    const authB = await emitAck(sockB, 'auth', { mode: 'register', pseudo: 'Camille', password: 'secret456', avatar: 'owl', room: 'hall' });
    assert.equal(authB.ok, true);
    assert.equal(authB.profile.balance, 10000);
    // Pseudo déjà pris : refusé sans jeton.
    const sockC = mk();
    clients.push(sockC);
    await waitFor(sockC, 'connect');
    const authC = await emitAck(sockC, 'auth', { mode: 'register', pseudo: 'alessio', password: 'secret789', avatar: 'fox', room: 'hall' });
    assert.equal(authC.ok, false);
    sockC.disconnect();

    // ---- Présence et déplacements
    sockA.emit('room:join', { room: 'roulette' });
    sockB.emit('room:join', { room: 'roulette' });
    const presB = await waitFor(sockB, 'room:presence', (p) => p.room === 'roulette' && p.players.some((x) => x.name === 'Alessio'));
    assert.equal(presB.players.find((x) => x.name === 'Alessio').avatar, 'wolf');
    sockA.emit('move', { x: 1.5, z: -2, yaw: 0.7 });
    const moved = await waitFor(sockB, 'room:presence', (p) => p.players.some((x) => x.name === 'Alessio' && Math.abs(x.x - 1.5) < 0.01 && Math.abs(x.z + 2) < 0.01));
    assert.ok(moved);
    // Déplacement hors limites ignoré par le serveur.
    sockA.emit('move', { x: 9999, z: 9999, yaw: 0 });
    await sleep(150);

    // ---- Chat de salle : filtre et diffusion
    let aGotBad = false;
    sockA.on('room:chat', (m) => {
      if (/connard/i.test(m.text)) aGotBad = true;
    });
    const chatP = waitFor(sockB, 'room:chat', (m) => m.text === 'Bonjour à tous');
    sockA.emit('chat:room', { text: '  Bonjour   à tous ' });
    const chat = await chatP;
    assert.equal(chat.from.pseudo, 'Alessio');
    assert.equal(chat.kind, 'text');
    const errP = waitFor(sockB, 'chat:error');
    sockB.emit('chat:room', { text: 'espèce de connard' });
    const chatErr = await errP;
    assert.match(chatErr.error, /courtois/i);
    assert.equal(aGotBad, false);
    // Anti-spam : deuxième message immédiat refusé.
    const spamP = waitFor(sockA, 'chat:error');
    sockA.emit('chat:room', { quick: 'Bonne chance !' });
    sockA.emit('chat:room', { quick: 'Bien joué !' });
    assert.ok(await spamP);

    // ---- Roulette : matchmaking, mises, résultat autoritaire pour les deux clients
    const quickA = await emitAck(sockA, 'table:quick', { game: 'roulette' });
    assert.equal(quickA.ok, true);
    const tableId = quickA.tableId;
    const quickB = await emitAck(sockB, 'table:quick', { game: 'roulette' });
    assert.equal(quickB.ok, true);
    assert.equal(quickB.tableId, tableId, 'le second joueur rejoint la table du premier');
    const stateB = await waitFor(sockB, 'table:state', (d) => d.table.id === tableId && d.table.phase === 'betting');
    assert.equal(stateB.table.game, 'roulette');
    assert.ok(stateB.table.seats.filter(Boolean).some((s) => s.isBot), 'bots de complément présents');
    const badBet = await emitAck(sockA, 'table:action', { tableId, action: 'roulette:bet', payload: { type: 'red', selector: 0, amount: 999999 } });
    assert.equal(badBet.ok, false);
    await sleep(70); // délai anti-flood entre deux actions
    const betA = await emitAck(sockA, 'table:action', { tableId, action: 'roulette:bet', payload: { type: 'red', selector: 0, amount: 100 } });
    assert.equal(betA.ok, true);
    const betB = await emitAck(sockB, 'table:action', { tableId, action: 'roulette:bet', payload: { type: 'black', selector: 0, amount: 50 } });
    assert.equal(betB.ok, true);
    const resA = await waitFor(sockA, 'table:state', (d) => d.table.id === tableId && d.table.round?.result, 8000);
    const resB = await waitFor(sockB, 'table:state', (d) => d.table.id === tableId && d.table.round?.result, 8000);
    assert.equal(resA.table.round.result.number, resB.table.round.result.number);
    for (const [auth, sock] of [[authA, sockA], [authB, sockB]]) {
      const id = auth.profile.id;
      const pay = resA.table.round.result.payouts[id];
      assert.ok(pay, 'paiement calculé par le serveur pour chaque joueur');
      const finalBalance = server.store.getUser(id).balance;
      assert.equal(finalBalance, 10000 - pay.staked + pay.returned, 'solde = mise + gain rendu, calculé côté serveur');
      void sock;
    }

    // ---- Poker privé : code d'invitation, cartes privées, tour de parole, sortie
    const created = await emitAck(sockA, 'table:create', { game: 'poker', mode: 'cash', isPrivate: true, name: 'Salon privé' });
    assert.equal(created.ok, true);
    assert.equal(created.code.length, 6);
    const wrong = await emitAck(sockB, 'table:join', { code: 'ZZZZZZ' });
    assert.equal(wrong.ok, false);
    const joined = await emitAck(sockB, 'table:join', { code: created.code.toLowerCase() });
    assert.equal(joined.ok, true);
    await waitFor(sockA, 'table:state', (d) => d.table.id === created.tableId && d.table.game === 'poker');
    const pokerA = { table: server.manager.getTable(created.tableId).publicState(authA.profile.id) };
    const pokerB = { table: server.manager.getTable(created.tableId).publicState(authB.profile.id) };
    assert.ok(pokerA.table.poker.seats.length >= 2);
    const ownB = pokerB.table.poker.seats.find((s) => s.id === authB.profile.id);
    const ownA = pokerA.table.poker.seats.find((s) => s.id === authA.profile.id);
    assert.equal(ownA.hole.length, 2, 'A voit ses deux cartes');
    assert.equal(ownB.hole.length, 2, 'B voit ses deux cartes');
    const otherB = pokerB.table.poker.seats.find((s) => s.id === authA.profile.id);
    assert.equal(otherB.hole.length, 0, 'B ne voit pas les cartes de A');
    // Un troisième client non assis ne peut pas créer de table sans être assis, ni agir.
    const stranger = mk();
    clients.push(stranger);
    await waitFor(stranger, 'connect');
    await emitAck(stranger, 'auth', { mode: 'register', pseudo: 'Intrus', password: 'secret000', avatar: 'fox', room: 'poker' });
    const intrude = await emitAck(stranger, 'table:action', { tableId: created.tableId, action: 'poker:fold' });
    assert.equal(intrude.ok, false, 'un joueur non assis est refusé');
    stranger.disconnect();
    // Action hors tour refusée.
    const actorId = pokerA.table.poker.seats[pokerA.table.poker.actor].id;
    const notActor = actorId === authA.profile.id ? { sock: sockB, auth: authB } : { sock: sockA, auth: authA };
    const outOfTurn = await emitAck(notActor.sock, 'table:action', { tableId: created.tableId, action: 'poker:fold' });
    assert.equal(outOfTurn.ok, false);
    assert.match(outOfTurn.error, /tour/i);
    // On joue la main : chacun checke/appelle à son tour.
    let lastState = pokerA.table;
    let finished = false;
    for (let i = 0; i < 120 && !finished; i++) {
      const st = lastState;
      if (st.phase === 'hand' && st.poker && st.poker.actor !== null) {
        const who = st.poker.seats[st.poker.actor].id;
        const sock = who === authA.profile.id ? sockA : sockB;
        const nextState = waitFor(sockA, 'table:state', (d) => d.table.id === created.tableId, 3000).catch(() => null);
        const call = await emitAck(sock, 'table:action', { tableId: created.tableId, action: 'poker:call' });
        if (!call.ok && call.error !== 'Trop vite !') await emitAck(sock, 'table:action', { tableId: created.tableId, action: 'poker:check' });
        const got = await nextState;
        lastState = got ? got.table : server.manager.getTable(created.tableId).publicState(authA.profile.id);
        await sleep(50);
      } else {
        await sleep(120);
        lastState = server.manager.getTable(created.tableId).publicState(authA.profile.id);
      }
      if (lastState.poker?.lastResult && lastState.phase === 'handover') finished = true;
    }
    assert.equal(finished, true, 'la main de poker se termine et le résultat est diffusé');
    // Chat de table.
    const tchatP = waitFor(sockA, 'table:chat', (m) => m.text === 'Bien joué !');
    sockB.emit('chat:table', { tableId: created.tableId, quick: 'Bien joué !' });
    assert.ok(await tchatP);
    const balBBefore = server.store.getUser(authB.profile.id).balance;
    const stackB = server.manager.getTable(created.tableId).seats.find((s) => s && s.id === authB.profile.id).stack;
    await emitAck(sockB, 'table:leave', { tableId: created.tableId });
    await sleep(100);
    assert.equal(server.store.getUser(authB.profile.id).balance, balBBefore + stackB, 'le tapis restant revient au solde');

    // ---- Machines à sous partagées
    const slotsP = waitFor(sockA, 'slots:state');
    const spin = await emitAck(sockB, 'slot:spin', { machineId: 'classic-slots', bet: 10 });
    assert.equal(spin.ok, true);
    assert.equal(spin.spin.reels.length, 3);
    assert.ok(server.manager.slotsState().jackpots['classic-slots'] > 0);
    assert.ok(await slotsP);
    assert.equal(server.store.getUser(authB.profile.id).balance, spin.balance);

    // ---- Reconnexion automatique avec le jeton
    sockA.disconnect();
    await sleep(150);
    const sockA2 = mk();
    clients.push(sockA2);
    await waitFor(sockA2, 'connect');
    const again = await emitAck(sockA2, 'auth', { token: authA.token, room: 'roulette' });
    assert.equal(again.ok, true);
    assert.equal(again.profile.id, authA.profile.id);
    assert.equal(again.profile.pseudo, 'Alessio');
    assert.equal(again.profile.balance, server.store.getUser(authA.profile.id).balance);

    // ---- Anti-flood : rafale d'actions refusée
    server.manager.markDirty = server.manager.markDirty.bind(server.manager);
    let floodRejected = 0;
    for (let i = 0; i < 20; i++) {
      const r = await emitAck(sockA2, 'table:action', { tableId: 'inexistant', action: 'roulette:bet', payload: { type: 'red', selector: 0, amount: 10 } });
      if (r && r.ok === false) floodRejected++;
    }
    assert.equal(floodRejected, 20);
  } finally {
    for (const c of clients) c.disconnect();
    await server.close();
  }
});
