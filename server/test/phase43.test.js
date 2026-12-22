import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as ioClient } from 'socket.io-client';
import { Store, START_BALANCE } from '../src/store.js';
import { Manager, generateRoomCode, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '../src/manager.js';
import { createCasinoServer } from '../src/index.js';
import { claimOffline, ensureProg, linkSolo } from '../src/progression.js';

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'royale-p43-')), 'db.json');
const emitAck = (socket, event, payload) => new Promise((resolve) => socket.emit(event, payload, resolve));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function waitFor(socket, event, pred = () => true, timeout = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, handler); reject(new Error(`Délai dépassé: ${event}`)); }, timeout);
    const handler = (data) => {
      if (!pred(data)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(data);
    };
    socket.on(event, handler);
  });
}

test('codes de salle : 6 caractères non ambigus et uniques', () => {
  assert.equal(ROOM_CODE_LENGTH, 6);
  assert.equal(/[IO01]/.test(ROOM_CODE_ALPHABET), false, 'aucun caractère ambigu dans l’alphabet');
  const pattern = new RegExp(`^[${ROOM_CODE_ALPHABET}]{6}$`);
  for (let i = 0; i < 200; i += 1) assert.match(generateRoomCode(), pattern);

  const store = new Store(tmpFile());
  const a = store.createUser('Alessio', 'wolf').user;
  const b = store.createUser('Camille', 'owl').user;
  const sequence = ['AAAAAA', 'AAAAAA', 'BBBBBB'];
  let index = 0;
  const manager = new Manager({ store, codeGen: () => sequence[Math.min(index++, sequence.length - 1)] });
  const who = (u) => ({ id: u.id, pseudo: u.pseudo, avatar: u.avatar, level: u.level });
  const first = manager.createTable({ game: 'blackjack', isPrivate: true, owner: who(a), bots: 0 });
  const second = manager.createTable({ game: 'blackjack', isPrivate: true, owner: who(b), bots: 0 });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(first.code, 'AAAAAA');
  assert.equal(second.code, 'BBBBBB', 'un code déjà utilisé est régénéré');
  assert.notEqual(first.code, second.code);
});

test('comptes : mot de passe haché (scrypt + sel), connexions multi-appareils, persistance', () => {
  const file = tmpFile();
  const store = new Store(file);
  assert.equal(store.createUser('Alessio', 'wolf', Date.now(), '123').ok, false, 'mot de passe trop court');
  const created = store.createUser('Alessio', 'wolf', Date.now(), 'secret123');
  assert.equal(created.ok, true);
  const user = created.user;
  const firstToken = user.token;
  assert.ok(user.passHash && user.passSalt, 'empreinte et sel présents');
  assert.notEqual(user.passHash, 'secret123');
  assert.equal(JSON.stringify(user).includes('secret123'), false, 'aucun mot de passe en clair');
  assert.equal(store.authenticate('alessio', 'mauvais').ok, false);
  assert.equal(store.authenticate('Alessio', 'secret123').ok, true);
  const login = store.authenticate('Alessio', 'secret123');
  assert.equal(login.ok, true);
  assert.notEqual(login.token, firstToken, 'un nouveau jeton par appareil');
  assert.equal(store.findByToken(firstToken).id, user.id, 'l’ancien jeton reste valide');
  assert.equal(store.findByToken(login.token).id, user.id, 'le nouveau jeton est valide');
  // Un compte historique sans mot de passe ne peut pas se connecter par mot de passe.
  store.createUser('Ancien', 'fox');
  assert.equal(store.authenticate('Ancien', 'secret123').ok, false);

  const reloaded = new Store(file);
  assert.equal(reloaded.authenticate('Alessio', 'secret123').ok, true, 'mot de passe persistant sur disque');
  assert.equal(reloaded.getUser(user.id).passHash, user.passHash);
});

test('liaison du solde solo : une seule fois, plafonnée, puis le serveur fait foi', () => {
  const store = new Store(tmpFile());
  const user = store.createUser('Alessio', 'wolf', Date.now(), 'secret123').user;
  assert.equal(ensureProg(user).soloLinked, false);
  assert.equal(linkSolo(user, { balance: -5 }).ok, false);
  assert.equal(linkSolo(user, { balance: 1e12 }).ok, false);
  assert.equal(linkSolo(user, { balance: 1000001 }).ok, false, 'plafond de liaison réaliste (1 000 000 RC)');
  assert.equal(ensureProg(user).soloLinked, false, 'un solde refusé ne verrouille pas la liaison');
  const linked = linkSolo(user, { balance: 54321.4 });
  assert.equal(linked.ok, true);
  assert.equal(linked.balance, 54321.4);
  assert.equal(store.publicProfile(user).soloLinked, true);
  assert.equal(linkSolo(user, { balance: 999999 }).ok, false, 'liaison unique');
  assert.equal(claimOffline(user, { syncId: 'sync-apres-liaison', delta: 500 }).ok, false, 'plus de crédit hors ligne après liaison');
  assert.equal(user.balance, 54321.4);

  // Option « garder le solde du compte » : le solde serveur reste inchangé et verrouillé.
  const other = store.createUser('Camille', 'owl', Date.now(), 'secret456').user;
  const keep = linkSolo(other, { balance: null });
  assert.equal(keep.ok, true);
  assert.equal(keep.balance, START_BALANCE);
  assert.equal(linkSolo(other, { balance: 50000 }).ok, false);
});

test('salle par code : attente de l’hôte, bots de complément au lancement, transfert d’hôte', () => {
  const timings = { betMs: 900, blackjackActionMs: 500, dealerMs: 80, resultMs: 200, pokerActionMs: 800, botDelayMs: 50, pokerNextHandMs: 200, sngStartMs: 300, reconnectGraceMs: 2000, emptyMs: 5000 };
  const store = new Store(tmpFile());
  const manager = new Manager({ store, timings, rng: () => 0 });
  let tickNow = 1_000_000;
  manager.clock = () => tickNow;
  const who = (u) => ({ id: u.id, pseudo: u.pseudo, avatar: u.avatar, level: u.level });
  const a = store.createUser('Alessio', 'wolf').user;
  const b = store.createUser('Camille', 'owl').user;
  const c = store.createUser('Chloe', 'fox').user;

  assert.equal(manager.createTable({ game: 'roulette', waitForHost: true, owner: who(a) }).ok, false, 'salle par code réservée au poker/blackjack');

  // Poker cash : reste en lobby tant que l'hôte n'a pas lancé.
  const room = manager.createTable({ game: 'poker', mode: 'cash', waitForHost: true, owner: who(a), bots: 3 });
  assert.equal(room.ok, true);
  assert.match(room.code, new RegExp(`^[${ROOM_CODE_ALPHABET}]{6}$`));
  assert.equal(room.table.phase, 'lobby');
  assert.equal(room.table.hostId, a.id);
  assert.equal(room.table.playerCount, 1, 'pas de bots avant le lancement');
  assert.equal(manager.joinTable(who(b), { code: room.code.toLowerCase() }).ok, true);
  assert.equal(manager.joinTable(who(c), { code: room.code }).ok, true);
  assert.equal(room.table.phase, 'lobby', 'toujours en attente de l’hôte');
  for (let i = 0; i < 5; i += 1) { tickNow += 300; manager.tick(tickNow); }
  assert.equal(room.table.phase, 'lobby', 'le serveur ne démarre pas sans l’hôte');
  const stateB = room.table.publicState(b.id);
  assert.equal(stateB.code, room.code, 'le code est visible par les joueurs de la salle');
  assert.equal(stateB.hostId, a.id);
  assert.equal(room.table.publicState(c.id).code, room.code);
  assert.equal(room.table.publicState(null).code, null, 'code masqué aux non-membres');
  assert.equal(room.table.startByHost(b.id, tickNow).ok, false, 'seul l’hôte lance');
  assert.equal(room.table.startByHost(a.id, tickNow).ok, true);
  assert.equal(room.table.phase, 'hand', 'la main de poker démarre');
  assert.equal(room.table.playerCount, 6, 'les 3 places libres sont complétées par des bots');
  assert.equal(room.table.humans.length, 3);
  const handSeats = room.table.publicState(a.id).poker.seats.length;
  assert.equal(handSeats, 6);

  // Blackjack : l'hôte lance, les places libres sont complétées par des bots, puis on mise.
  tickNow += 1000;
  const bj = manager.createTable({ game: 'blackjack', waitForHost: true, minBet: 10, maxBet: 500, owner: who(a) });
  assert.equal(bj.ok, true);
  assert.equal(bj.table.phase, 'lobby');
  assert.equal(manager.joinTable(who(b), { code: bj.code }).ok, true);
  // Transfert d'hôte si l'hôte quitte la salle d'attente.
  manager.leaveTable(a.id, bj.table.id);
  assert.equal(bj.table.hostId, b.id, 'l’hôte est transféré au joueur restant');
  assert.equal(bj.table.phase, 'lobby');
  assert.equal(bj.table.startByHost(b.id, tickNow).ok, true);
  assert.equal(bj.table.phase, 'betting');
  assert.equal(bj.table.playerCount, 5, '1 humain restant + 4 bots');
  const bjState = bj.table.publicState(b.id);
  assert.equal(bjState.game, 'blackjack');
  assert.equal(bjState.seats.filter((s) => s?.isBot).length, 4);
  assert.equal(bj.table.handleIntent(b.id, 'bj:bet', { amount: 25 }, tickNow).ok, true);
  tickNow += 1000;
  manager.tick(tickNow);
  assert.ok(['player', 'dealer', 'result'].includes(bj.table.phase), 'la manche de blackjack suit son cours');
  assert.ok(bj.table.dealer.length >= 1, 'le croupier est servi');

  // Hôte qui ferme son onglet en salle d'attente : transfert immédiat, sans attendre le délai de grâce.
  const dc = manager.createTable({ game: 'poker', mode: 'cash', waitForHost: true, owner: who(a) });
  assert.equal(dc.ok, true);
  assert.equal(dc.table.phase, 'lobby');
  assert.equal(manager.joinTable(who(b), { code: dc.code }).ok, true);
  dc.table.markDisconnected(a.id, tickNow);
  assert.equal(dc.table.hostId, b.id, 'l’hôte est transféré dès la déconnexion en salle d’attente');
  tickNow += 500;
  assert.equal(dc.table.startByHost(b.id, tickNow).ok, true, 'le nouvel hôte peut lancer sans attendre 45 s');
  assert.equal(dc.table.phase, 'hand');
  assert.equal(dc.table.playerCount, 6, 'places libres complétées par des bots');
});

test('intégration : comptes mot de passe, liaison solde solo, reconnexion multi-appareils', { timeout: 30000 }, async () => {
  const file = tmpFile();
  const server = createCasinoServer({ storeFile: file, timings: { reconnectGraceMs: 2000, emptyMs: 1000, betMs: 600, resultMs: 120, dealerMs: 60, blackjackActionMs: 250, botDelayMs: 40 } });
  const port = await server.listen(0, '127.0.0.1');
  const url = `http://127.0.0.1:${port}`;
  const mk = () => ioClient(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  const clients = [];
  try {
    const s1 = mk(); clients.push(s1);
    await waitFor(s1, 'connect');
    const reg = await emitAck(s1, 'auth', { mode: 'register', pseudo: 'Alessio', password: 'secret123', avatar: 'wolf', room: 'hall' });
    assert.equal(reg.ok, true);
    assert.equal(reg.profile.balance, 10000);
    assert.equal(reg.profile.soloLinked, false, 'premier login : solde solo pas encore relié');
    const id = reg.profile.id;

    // Mauvais mot de passe refusé, bon mot de passe accepté depuis un autre appareil.
    const s2 = mk(); clients.push(s2);
    await waitFor(s2, 'connect');
    const bad = await emitAck(s2, 'auth', { mode: 'login', pseudo: 'Alessio', password: 'mauvais', room: 'hall' });
    assert.equal(bad.ok, false);
    const replacedP = waitFor(s1, 'session:replaced', () => true, 3000);
    const discP = waitFor(s1, 'disconnect', () => true, 3000);
    const login = await emitAck(s2, 'auth', { mode: 'login', pseudo: 'alessio', password: 'secret123', room: 'hall' });
    assert.equal(login.ok, true);
    await Promise.all([replacedP, discP]);
    assert.equal(login.profile.id, id);
    assert.notEqual(login.token, reg.token, 'nouveau jeton pour le second appareil');
    await sleep(80);

    // Liaison unique du solde solo au premier login.
    const linked = await emitAck(s2, 'wallet:link-solo', { balance: 54321 });
    assert.equal(linked.ok, true);
    assert.equal(linked.balance, 54321);
    await sleep(80);
    const linkedAgain = await emitAck(s2, 'wallet:link-solo', { balance: 999999 });
    assert.equal(linkedAgain.ok, false, 'impossible de relier deux fois');
    assert.equal(server.store.getUser(id).balance, 54321);
    await sleep(80);

    // Profil/avatar persistés côté serveur.
    const upd = await emitAck(s2, 'profile:update', { avatar: 'owl' });
    assert.equal(upd.ok, true);
    assert.equal(upd.profile.avatar, 'owl');
    await sleep(80);

    // Profil complet (miroir solo + équipement) enregistré côté serveur.
    const mirror1 = await emitAck(s2, 'prog:mirror', {
      inventory: ['frame-gold', 'color-ruby', 'title-roulette'],
      equipped: { title: 'title-roulette', frame: 'gold', color: '#ef5a6f', avatar: 'owl', emote: '', victory: '', table: 'classic' },
      achievements: ['ach-first-game'], xp: 250, equipChange: true,
    });
    assert.equal(mirror1.ok, true);
    await sleep(120);
    const progBefore = await emitAck(s2, 'prog:get', {});
    assert.equal(progBefore.profile.titleId, 'title-roulette');
    assert.equal(progBefore.profile.frame, 'gold');
    assert.equal(progBefore.profile.color, '#ef5a6f');
    assert.equal(progBefore.profile.mirrorSynced, true);
    assert.equal(progBefore.profile.mirror.xp, 250);
    assert.ok(progBefore.profile.inventory.includes('frame-gold'));
    assert.ok(progBefore.profile.achievements.includes('ach-first-game'));

    // Reconnexion avec l'ancien jeton (autre onglet/appareil) : même compte, même solde, même avatar.
    s1.disconnect();
    await sleep(100);
    const s3 = mk(); clients.push(s3);
    await waitFor(s3, 'connect');
    const again = await emitAck(s3, 'auth', { token: reg.token, room: 'hall' });
    assert.equal(again.ok, true);
    assert.equal(again.profile.id, id);
    assert.equal(again.profile.balance, 54321);
    assert.equal(again.profile.avatar, 'owl');
    assert.equal(again.profile.soloLinked, true);
    await sleep(80);
    // Un client neuf qui renvoie ses valeurs par défaut (inventaire vide, équipement de départ, xp 0)
    // n'écrase ni l'équipement, ni l'inventaire, ni l'XP, ni les succès déjà enregistrés sur le compte.
    const defaults = await emitAck(s3, 'prog:mirror', {
      inventory: [],
      equipped: { title: 'title-new', frame: 'classic', color: '#e7b64a', avatar: 'owl', emote: '', victory: '', table: 'classic' },
      achievements: [], xp: 0,
    });
    assert.equal(defaults.ok, true);
    await sleep(120);
    const progAfter = await emitAck(s3, 'prog:get', {});
    assert.equal(progAfter.profile.titleId, 'title-roulette', 'titre conservé malgré un client neuf');
    assert.equal(progAfter.profile.frame, 'gold', 'cadre conservé');
    assert.equal(progAfter.profile.color, '#ef5a6f', 'couleur conservée');
    assert.equal(progAfter.profile.mirror.xp, 250, 'XP miroir conservée');
    assert.ok(progAfter.profile.inventory.includes('frame-gold'), 'inventaire conservé');
    assert.ok(progAfter.profile.inventory.includes('title-roulette'), 'titre possédé conservé');
    assert.ok(progAfter.profile.achievements.includes('ach-first-game'), 'succès conservé');
    // Un changement explicite d'équipement par le joueur reste accepté.
    const equip2 = await emitAck(s3, 'prog:mirror', {
      equipped: { title: 'title-new', frame: 'classic', color: '#e7b64a', avatar: 'owl', emote: '', victory: '', table: 'classic' }, equipChange: true,
    });
    assert.equal(equip2.ok, true);
    await sleep(100);
    const progEquip = await emitAck(s3, 'prog:get', {});
    assert.equal(progEquip.profile.titleId, 'title-new');
    assert.equal(progEquip.profile.frame, 'classic');
    assert.equal(progEquip.profile.mirror.xp, 250, 'changer d’équipement ne touche pas l’XP');
    const claimAfterLink = await emitAck(s3, 'wallet:claim-offline', { syncId: 'offline-sync-0001', delta: 500 });
    assert.equal(claimAfterLink.ok, false, 'après liaison, le serveur refuse tout crédit hors ligne');

    // Un nouveau serveur sur le même fichier retrouve le compte (persistance disque).
    const s4 = mk(); clients.push(s4);
    await waitFor(s4, 'connect');
    s3.disconnect();
    await sleep(80);
    const login2 = await emitAck(s4, 'auth', { mode: 'login', pseudo: 'Alessio', password: 'secret123', room: 'hall' });
    assert.equal(login2.ok, true);
    assert.equal(login2.profile.balance, 54321);
    assert.equal(login2.profile.avatar, 'owl');
  } finally {
    for (const c of clients) c.disconnect();
    await server.close();
  }
});

test('intégration : salle poker par code, hôte, synchronisation et résultat diffusé', { timeout: 30000 }, async () => {
  const server = createCasinoServer({
    storeFile: tmpFile(),
    timings: { betMs: 800, resultMs: 150, pokerActionMs: 350, pokerNextHandMs: 300, sngStartMs: 300, botDelayMs: 60, blackjackActionMs: 300, dealerMs: 80, reconnectGraceMs: 2000, emptyMs: 1500 },
  });
  const port = await server.listen(0, '127.0.0.1');
  const url = `http://127.0.0.1:${port}`;
  const mk = () => ioClient(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  const clients = [];
  try {
    const sockA = mk(); clients.push(sockA);
    const sockB = mk(); clients.push(sockB);
    await waitFor(sockA, 'connect');
    await waitFor(sockB, 'connect');
    const authA = await emitAck(sockA, 'auth', { mode: 'register', pseudo: 'Alessio', password: 'secret123', avatar: 'wolf', room: 'poker' });
    const authB = await emitAck(sockB, 'auth', { mode: 'register', pseudo: 'Camille', password: 'secret456', avatar: 'owl', room: 'poker' });
    assert.equal(authA.ok, true);
    assert.equal(authB.ok, true);

    const created = await emitAck(sockA, 'table:create', { game: 'poker', mode: 'cash', name: 'Salle entre amis', waitForHost: true, minBet: 10, maxBet: 500 });
    assert.equal(created.ok, true);
    assert.match(created.code, new RegExp(`^[${ROOM_CODE_ALPHABET}]{6}$`));
    assert.equal(created.phase, 'lobby');
    const tableId = created.tableId;

    const lobbyAP = waitFor(sockA, 'table:state', (d) => d.table.id === tableId && d.table.phase === 'lobby' && d.table.seats.filter(Boolean).length === 2);
    const lobbyBP = waitFor(sockB, 'table:state', (d) => d.table.id === tableId && d.table.phase === 'lobby' && d.table.seats.filter(Boolean).length === 2);
    const joined = await emitAck(sockB, 'table:join', { code: created.code.toLowerCase() });
    assert.equal(joined.ok, true);
    assert.equal(joined.tableId, tableId);
    const lobbyA = await lobbyAP;
    assert.equal(lobbyA.table.hostId, authA.profile.id);
    assert.equal(lobbyA.table.code, created.code);
    const lobbyB = await lobbyBP;
    assert.equal(lobbyB.table.code, created.code);

    const notHost = await emitAck(sockB, 'table:start', { tableId });
    assert.equal(notHost.ok, false, 'seul l’hôte peut lancer');
    const handAP = waitFor(sockA, 'table:state', (d) => d.table.id === tableId && d.table.phase === 'hand' && d.table.poker?.seats?.length === 6);
    const handBP = waitFor(sockB, 'table:state', (d) => d.table.id === tableId && d.table.phase === 'hand' && d.table.poker?.seats?.length === 6);
    const started = await emitAck(sockA, 'table:start', { tableId });
    assert.equal(started.ok, true);
    assert.equal(started.bots, 4, '4 places libres complétées par des bots');

    const [handA, handB] = await Promise.all([handAP, handBP]);
    assert.equal(handA.table.poker.handNo, 1);
    assert.equal(handB.table.poker.handNo, 1);
    // Les cartes privées restent privées : chaque joueur voit ses 2 cartes, pas celles de l'autre.
    const seatAinA = handA.table.poker.seats.find((s) => s.id === authA.profile.id);
    const seatBinB = handB.table.poker.seats.find((s) => s.id === authB.profile.id);
    const seatBinA = handA.table.poker.seats.find((s) => s.id === authB.profile.id);
    assert.equal(seatAinA.hole.length, 2);
    assert.equal(seatBinB.hole.length, 2);
    assert.equal(seatBinA.hole.length, 0);

    // Les deux humains se couchent ; les bots terminent la main et le résultat est diffusé aux deux.
    const finishedP = Promise.all([
      waitFor(sockA, 'table:state', (d) => d.table.id === tableId && (d.table.phase === 'handover' || d.table.phase === 'waiting') && !!d.table.poker?.lastResult, 9000),
      waitFor(sockB, 'table:state', (d) => d.table.id === tableId && (d.table.phase === 'handover' || d.table.phase === 'waiting') && !!d.table.poker?.lastResult, 9000),
    ]);
    for (let i = 0; i < 140; i += 1) {
      const live = server.manager.getTable(tableId).publicState(authA.profile.id);
      if (live.phase !== 'hand' || !live.poker || live.poker.actor === null || live.poker.actor === undefined) {
        if (live.phase === 'handover' || live.phase === 'waiting') break;
        await sleep(40);
        continue;
      }
      const actorId = live.poker.seats[live.poker.actor]?.id;
      const sock = actorId === authA.profile.id ? sockA : actorId === authB.profile.id ? sockB : null;
      if (sock) await emitAck(sock, 'table:action', { tableId, action: 'poker:fold' });
      await sleep(55);
    }
    const [doneA, doneB] = await finishedP;
    assert.deepEqual(doneA.table.poker.lastResult.winners, doneB.table.poker.lastResult.winners, 'même résultat chez les deux joueurs');
    assert.equal(doneA.table.poker.lastResult.pot, doneB.table.poker.lastResult.pot);
    assert.ok(doneA.table.poker.lastResult.winners.length >= 1);
    // Les soldes et tapis sont tenus par le serveur.
    const table = server.manager.getTable(tableId);
    for (const id of [authA.profile.id, authB.profile.id]) {
      const seat = table.seats.find((s) => s && s.id === id);
      assert.equal(server.store.getUser(id).balance + seat.stack >= 0, true);
    }
  } finally {
    for (const c of clients) c.disconnect();
    await server.close();
  }
});

test('intégration : salle blackjack par code, mises et manche synchronisées', { timeout: 30000 }, async () => {
  const server = createCasinoServer({
    storeFile: tmpFile(),
    timings: { betMs: 900, resultMs: 150, blackjackActionMs: 300, dealerMs: 80, botDelayMs: 50, reconnectGraceMs: 2000, emptyMs: 1500 },
  });
  const port = await server.listen(0, '127.0.0.1');
  const url = `http://127.0.0.1:${port}`;
  const mk = () => ioClient(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  const clients = [];
  try {
    const sockA = mk(); clients.push(sockA);
    const sockB = mk(); clients.push(sockB);
    await waitFor(sockA, 'connect');
    await waitFor(sockB, 'connect');
    const authA = await emitAck(sockA, 'auth', { mode: 'register', pseudo: 'Alessio', password: 'secret123', avatar: 'wolf', room: 'blackjack' });
    const authB = await emitAck(sockB, 'auth', { mode: 'register', pseudo: 'Camille', password: 'secret456', avatar: 'owl', room: 'blackjack' });
    assert.equal(authA.ok, true);
    assert.equal(authB.ok, true);

    const created = await emitAck(sockA, 'table:create', { game: 'blackjack', name: 'BJ entre amis', waitForHost: true, minBet: 10, maxBet: 500 });
    assert.equal(created.ok, true);
    const tableId = created.tableId;
    const lobbyP = waitFor(sockA, 'table:state', (d) => d.table.id === tableId && d.table.phase === 'lobby' && d.table.seats.filter(Boolean).length === 2);
    const joined = await emitAck(sockB, 'table:join', { code: created.code });
    assert.equal(joined.ok, true);
    await lobbyP;
    const betStateP = waitFor(sockB, 'table:state', (d) => d.table.id === tableId && d.table.phase === 'betting');
    const started = await emitAck(sockA, 'table:start', { tableId });
    assert.equal(started.ok, true);
    assert.equal(started.bots, 3, '3 places libres complétées par des bots');
    const betState = await betStateP;
    assert.equal(betState.table.seats.filter(Boolean).length, 5);

    const betA = await emitAck(sockA, 'table:action', { tableId, action: 'bj:bet', payload: { amount: 20 } });
    const betB = await emitAck(sockB, 'table:action', { tableId, action: 'bj:bet', payload: { amount: 20 } });
    assert.equal(betA.ok, true);
    assert.equal(betB.ok, true);
    assert.equal(server.store.getUser(authA.profile.id).balance, 9980, 'mise débitée par le serveur');
    assert.equal(server.store.getUser(authB.profile.id).balance, 9980, 'mise débitée par le serveur');
    const resAP = waitFor(sockA, 'table:state', (d) => d.table.id === tableId && d.table.phase === 'result', 9000);
    const resBP = waitFor(sockB, 'table:state', (d) => d.table.id === tableId && d.table.phase === 'result', 9000);
    // Les humains jouent stand dès que c'est leur tour (sinon le délai serveur le fait).
    for (let i = 0; i < 80; i += 1) {
      const live = server.manager.getTable(tableId).publicState(authA.profile.id);
      if (live.phase === 'result') break;
      if (live.phase === 'player' && live.blackjack?.actor) {
        const actor = live.blackjack.actor;
        const sock = actor === authA.profile.id ? sockA : actor === authB.profile.id ? sockB : null;
        if (sock) await emitAck(sock, 'table:action', { tableId, action: 'bj:stand' });
      }
      await sleep(50);
    }
    const [resA, resB] = await Promise.all([resAP, resBP]);
    assert.deepEqual(resA.table.blackjack.dealer, resB.table.blackjack.dealer, 'même main de croupier chez les deux joueurs');
    assert.deepEqual(resA.table.blackjack.hands, resB.table.blackjack.hands, 'mêmes mains et résultats chez les deux joueurs');
    assert.equal(resA.table.blackjack.hands[authA.profile.id].bet, 20);
    assert.equal(resB.table.blackjack.hands[authB.profile.id].bet, 20);
    assert.ok(resA.table.blackjack.hands[authA.profile.id].outcome, 'résultat du joueur A diffusé');
    assert.ok(resB.table.blackjack.hands[authB.profile.id].outcome, 'résultat du joueur B diffusé');
    // Résultat enregistré sur les comptes côté serveur (solde = mise + retour).
    await sleep(450); // la manche est enregistrée au démarrage de la manche suivante
    for (const [auth, sock] of [[authA, sockA], [authB, sockB]]) {
      const hand = resA.table.blackjack.hands[auth.profile.id];
      const finalBalance = server.store.getUser(auth.profile.id).balance;
      // Le règlement serveur crédite la mise + le retour ; d'éventuelles récompenses de succès s'y ajoutent.
      assert.ok(finalBalance >= 10000 - hand.bet + hand.returned, 'gain blackjack crédité par le serveur');
      assert.ok(finalBalance <= 10000 - hand.bet + hand.returned + 5000, 'aucun crédit inattendu');
      const profile = await emitAck(sock, 'prog:get', {});
      assert.equal(profile.profile.balance, finalBalance);
      assert.ok(profile.prog.history.some((h) => h.game === 'blackjack'), 'partie enregistrée dans l’historique du compte');
    }
  } finally {
    for (const c of clients) c.disconnect();
    await server.close();
  }
});

test('robustesse serveur : payloads null sans crash, avatar premium refusé, jetons révoqués/expirés, limiteur', { timeout: 30000 }, async () => {
  const server = createCasinoServer({ storeFile: tmpFile(), timings: { reconnectGraceMs: 1000, emptyMs: 500 } });
  const port = await server.listen(0, '127.0.0.1');
  const url = `http://127.0.0.1:${port}`;
  const mk = () => ioClient(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  const clients = [];
  try {
    const s1 = mk(); clients.push(s1);
    await waitFor(s1, 'connect');
    // Payload null avant authentification : aucune exception non capturée, le serveur répond encore.
    s1.emit('room:join', null);
    s1.emit('auth', null, () => {});
    await sleep(60);
    const reg = await emitAck(s1, 'auth', { mode: 'register', pseudo: 'Robuste', password: 'secret123', avatar: 'dragon', room: 'hall' });
    assert.equal(reg.ok, true);
    assert.equal(reg.profile.avatar === 'dragon', false, 'avatar premium refusé à l’inscription');
    assert.ok(['fox', 'wolf', 'owl', 'tiger', 'panda', 'falcon', 'shark', 'viper'].includes(reg.profile.avatar));
    const token = reg.token;
    const id = reg.profile.id;
    // Payloads null / primitifs sur les handlers authentifiés : réponses propres, process vivant.
    s1.emit('chat:table', null);
    s1.emit('chat:room', null);
    s1.emit('room:join', null);
    s1.emit('prog:mirror', null);
    s1.emit('move', null);
    s1.emit('auth:logout', null);
    for (const [event, payload] of [['table:join', null], ['table:create', null], ['table:quick', null], ['table:start', null], ['table:action', null], ['table:leave', null]]) {
      const res = await emitAck(s1, event, payload);
      assert.ok(res && typeof res === 'object', `${event} null : réponse sans crash`);
      if (event !== 'table:leave') assert.equal(res.ok, false, `${event} null refusé proprement`);
    }
    await sleep(80);
    const alive = await emitAck(s1, 'prog:get', {});
    assert.equal(alive.ok, true, 'le serveur est toujours vivant après les payloads invalides');
    assert.equal(alive.profile.id, id);
    // Déconnexion explicite : le jeton de cet appareil est révoqué.
    const out = await emitAck(s1, 'auth:logout', { token });
    assert.equal(out.ok, true);
    const s2 = mk(); clients.push(s2);
    await waitFor(s2, 'connect');
    const withRevoked = await emitAck(s2, 'auth', { token, room: 'hall' });
    assert.equal(withRevoked.ok, false, 'jeton révoqué refusé');
    // Limiteur : après 30 tentatives depuis la même IP, la suivante est bloquée.
    let limited = null;
    for (let i = 0; i < 32; i += 1) {
      const res = await emitAck(s2, 'auth', { mode: 'login', pseudo: 'Robuste', password: 'mauvais', room: 'hall' });
      if (res && /Trop de tentatives/.test(res.error ?? '')) { limited = res; break; }
    }
    assert.ok(limited, 'limiteur de tentatives actif');
  } finally {
    for (const c of clients) c.disconnect();
    await server.close();
  }
  // Jetons : expiration et purge (unité, sans serveur).
  const st = new Store(tmpFile());
  const u = st.createUser('Jeton', 'fox', Date.now(), 'secret123').user;
  const t1 = u.token;
  st.revokeToken(t1);
  assert.equal(st.findByToken(t1), null, 'jeton révoqué');
  const t2 = st.authenticate('Jeton', 'secret123').token;
  st.data.tokenExpiry[t2] = Date.now() - 1;
  assert.equal(st.findByToken(t2), null, 'jeton expiré refusé');
  assert.equal(Object.hasOwn(st.data.tokens, t2), false, 'jeton expiré purgé');
});
