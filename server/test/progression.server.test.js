import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as ioClient } from 'socket.io-client';
import { createCasinoServer } from '../src/index.js';

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'royale-prog-srv-')), 'db.json');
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

test('intégration progression : récompense quotidienne, mission, boutique, classement, synchro hors ligne, partie enregistrée', { timeout: 30000 }, async () => {
  const server = createCasinoServer({ storeFile: tmpFile(), timings: { betMs: 1200, resultMs: 200, reconnectGraceMs: 2000, emptyMs: 1500 } });
  const port = await server.listen(0, '127.0.0.1');
  const url = `http://127.0.0.1:${port}`;
  const sock = ioClient(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  const sock2 = ioClient(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  try {
    await waitFor(sock, 'connect');
    await waitFor(sock2, 'connect');
    const p0 = waitFor(sock, 'prog:update', (p) => p && p.equipped);
    const auth = await emitAck(sock, 'auth', { mode: 'register', pseudo: 'JoueurProg', password: 'secret123', avatar: 'fox', room: 'hall' });
    assert.equal(auth.ok, true);
    assert.equal(auth.profile.balance, 10000);
    assert.equal(auth.profile.title, 'Nouveau venu');
    assert.equal(auth.profile.level, 1);
    const prog0 = await p0;
    assert.equal(prog0.badges, 0);
    assert.ok(prog0.inventory.includes('frame-classic'));

    const auth2 = await emitAck(sock2, 'auth', { mode: 'register', pseudo: 'Rivale', password: 'secret456', avatar: 'owl', room: 'hall' });
    assert.equal(auth2.ok, true);

    // ---- Profil : pseudo mis à jour et validé
    await sleep(160);
    assert.equal((await emitAck(sock, 'profile:update', { pseudo: 'x' })).ok, false);
    await sleep(160);
    const upd = await emitAck(sock, 'profile:update', { pseudo: 'Championne' });
    assert.equal(upd.ok, true);
    assert.equal(upd.profile.pseudo, 'Championne');
    await sleep(160);
    assert.equal((await emitAck(sock, 'profile:update', { avatar: 'dragon' })).ok, false, 'avatar premium non possédé');

    // ---- Récompense quotidienne : créditée une seule fois
    await sleep(160);
    const d1 = await emitAck(sock, 'prog:daily', {});
    assert.equal(d1.ok, true);
    assert.equal(d1.rc, 100);
    assert.equal(d1.streak, 1);
    await sleep(160);
    const d2 = await emitAck(sock, 'prog:daily', {});
    assert.equal(d2.ok, false, 'pas deux fois la même récompense');
    const prof1 = await emitAck(sock, 'prog:get', {});
    assert.equal(prof1.ok, true);
    assert.equal(prof1.profile.balance, 10100);
    assert.equal(prof1.prog.title, 'Nouveau venu');

    // ---- Missions : refusée avant d'être terminée, puis réclamée
    await sleep(160);
    assert.equal((await emitAck(sock, 'prog:mission', { id: 'd-play-3' })).ok, false);
    await sleep(160);
    assert.equal((await emitAck(sock, 'prog:mission', { id: 'inconnue' })).ok, false);
    // Trois tours de machine à sous -> 3 parties enregistrées côté serveur (XP, stats, mission)
    for (let i = 0; i < 3; i += 1) {
      await sleep(160);
      const spin = await emitAck(sock, 'slot:spin', { machineId: 'classic-slots', bet: 10 });
      assert.equal(spin.ok, true);
    }
    const afterSpin = await emitAck(sock, 'prog:get', {});
    assert.ok(afterSpin.prog.xp > 0, 'XP gagnée en ligne');
    assert.ok(afterSpin.prog.history.some((h) => h.game === 'slots'), 'historique en ligne');
    assert.ok(afterSpin.prog.achievements.includes('ach-first-game'));
    assert.equal(afterSpin.counters.daily.games, 3);
    await sleep(160);
    const claim = await emitAck(sock, 'prog:mission', { id: 'd-play-3' });
    assert.equal(claim.ok, true);
    assert.ok(claim.rc >= 150);
    await sleep(160);
    assert.equal((await emitAck(sock, 'prog:mission', { id: 'd-play-3' })).ok, false, 'mission déjà réclamée');
    const prof2 = await emitAck(sock, 'prog:get', {});
    assert.ok(prof2.profile.balance > 10000, 'solde crédité des récompenses');
    const balBeforeBuy = prof2.profile.balance;

    // ---- Boutique : achat débité, équipement réel, pas de doublon
    await sleep(160);
    assert.equal((await emitAck(sock, 'shop:buy', { itemId: 'avatar-inexistant' })).ok, false);
    await sleep(160);
    const buy = await emitAck(sock, 'shop:buy', { itemId: 'color-ruby' });
    assert.equal(buy.ok, true);
    assert.equal(buy.price, 500);
    assert.equal(buy.balance, balBeforeBuy - 500);
    assert.equal(buy.equipped.color, '#ef5a6f', 'objet équipé automatiquement');
    await sleep(160);
    assert.equal((await emitAck(sock, 'shop:buy', { itemId: 'color-ruby' })).ok, false, 'pas deux fois le même achat');
    await sleep(160);
    assert.equal((await emitAck(sock, 'shop:equip', { itemId: 'frame-royal' })).ok, false, 'non possédé');
    await sleep(160);
    assert.equal((await emitAck(sock, 'shop:equip', { itemId: 'frame-classic' })).ok, true);

    // ---- Synchronisation des gains hors ligne : idempotente
    await sleep(160);
    const sync1 = await emitAck(sock, 'wallet:claim-offline', { syncId: 'offline-sync-0001', delta: 400 });
    assert.equal(sync1.ok, true);
    assert.equal(sync1.credited, 400);
    await sleep(160);
    const sync2 = await emitAck(sock, 'wallet:claim-offline', { syncId: 'offline-sync-0001', delta: 400 });
    assert.equal(sync2.ok, true);
    assert.equal(sync2.duplicate, true);
    assert.equal(sync2.credited, 0);
    await sleep(160);
    const sync3 = await emitAck(sock, 'wallet:claim-offline', { syncId: 'offline-sync-0002', delta: 999999 });
    assert.equal(sync3.credited, 19600, 'plafond cumulé serveur (20 000 au total)');
    await sleep(160);
    const sync4 = await emitAck(sock, 'wallet:claim-offline', { syncId: 'offline-sync-0003', delta: 500 });
    assert.equal(sync4.ok, true);
    assert.equal(sync4.credited, 0, 'plafond cumulé déjà atteint : plus aucun crédit');

    // ---- Miroir cosmétique : visible par les autres (titre, cadre, couleur, badges)
    sock.emit('prog:mirror', { inventory: ['frame-royal', 'title-hall', 'color-violet', 'avatar-dragon'], equipped: { frame: 'frame-royal', color: 'color-violet', avatar: 'dragon', title: 'title-hall' }, achievements: ['ach-jackpot'], xp: 250 });
    await sleep(150);

    // ---- Classements calculés serveur
    const lb = await emitAck(sock, 'leaderboard:get', { kind: 'fortune' });
    assert.equal(lb.ok, true);
    assert.equal(lb.rows.length, 2);
    assert.equal(lb.rows[0].name, 'Championne');
    assert.ok(lb.rows[0].value > 10000);
    const lbSlots = await emitAck(sock, 'leaderboard:get', { kind: 'wins', game: 'slots' });
    assert.equal(lbSlots.game, 'slots');
    assert.ok(lbSlots.rows.some((r) => r.name === 'Championne'));

    // ---- Le second joueur voit le profil enrichi (titre, cadre, badges, fortune au classement)
    const auth2b = await emitAck(sock2, 'prog:get', {});
    assert.equal(auth2b.ok, true);
    const l2 = await emitAck(sock2, 'leaderboard:get', { kind: 'fortune' });
    const row = l2.rows.find((r) => r.name === 'Championne');
    assert.ok(row);
    assert.equal(row.title, 'Légende du Hall');
    assert.ok(row.level >= 1);
    // Lobby : la liste en ligne reflète le profil
    const prof = await emitAck(sock, 'prog:get', {});
    assert.equal(prof.profile.avatar, 'dragon');
    assert.ok(prof.profile.badges >= 2);
  } finally {
    sock.disconnect();
    sock2.disconnect();
    await server.close();
  }
});
