import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  friendCodeFor, isFriendCode, ensureSocial, sendFriendRequest, receiveFriendRequest, respondFriendRequest, removeFriend,
  inviteFriend, respondInvite, moderateChat, makeReaction, addSpectator, removeSpectator, aggregateBoard, boardRangeStart,
  makeReplay, replayCode, isReplayCode, saveReplay, loadReplayByCode, meta3DLook, EMOTE_WHEEL, QUICK_REACTIONS, CHAT_MAX,
} from '../src/social.js';

const NOW = new Date(2026, 11, 19, 12, 0, 0).getTime();
const mkUser = (pseudo = 'LeaRoyale') => ({ id: `u_${pseudo}`, pseudo, balance: 1000, lastSeen: NOW });

test('amis : code, demandes, acceptation, suppression', () => {
  const code = friendCodeFor('LeaRoyale');
  assert.equal(code.length, 6);
  assert.equal(isFriendCode(code), true);
  assert.equal(isFriendCode('abc'), false);
  assert.equal(friendCodeFor('Zoé Rouleaux') === friendCodeFor('LeaRoyale'), false);
  const u = mkUser();
  assert.equal(sendFriendRequest(u, { code }, NOW).ok, false, 'soi-même');
  assert.equal(sendFriendRequest(u, {}, NOW).ok, false);
  const r1 = sendFriendRequest(u, { name: 'Zoé Rouleaux' }, NOW);
  assert.equal(r1.ok, true);
  assert.equal(r1.request.direction, 'sent');
  assert.equal(sendFriendRequest(u, { name: 'Zoé Rouleaux' }, NOW).ok, false, 'doublon');
  const rec = receiveFriendRequest(u, { name: 'Marco Slots', code: friendCodeFor('Marco Slots') }, NOW);
  assert.equal(rec.ok, true);
  assert.equal(receiveFriendRequest(u, { name: 'Marco Slots', code: friendCodeFor('Marco Slots') }, NOW).ok, false);
  const acc = respondFriendRequest(u, rec.request.id, true, NOW);
  assert.equal(acc.ok, true);
  assert.equal(acc.friend.status, 'offline');
  assert.equal(ensureSocial(u).friends.length, 1);
  assert.equal(sendFriendRequest(u, { name: 'Marco Slots' }, NOW).ok, false, 'déjà ami');
  const refused = respondFriendRequest(u, r1.request.id, false, NOW);
  assert.equal(refused.ok, true);
  assert.equal(refused.accepted, false);
  assert.equal(respondFriendRequest(u, 'inconnu', true, NOW).ok, false);
  assert.equal(removeFriend(u, acc.friend.id).ok, true);
  assert.equal(removeFriend(u, acc.friend.id).ok, false);
});

test('invitations : table privée par code, acceptation unique', () => {
  const u = mkUser();
  const inv = inviteFriend(u, { toName: 'Zoé Rouleaux', toCode: friendCodeFor('Zoé Rouleaux'), game: 'poker', code: 'ABC234' }, NOW);
  assert.equal(inv.ok, true);
  assert.equal(inv.invite.tableCode, 'ABC234');
  assert.equal(inv.invite.status, 'pending');
  const auto = inviteFriend(u, { toName: 'Marco Slots', game: 'blackjack' }, NOW);
  assert.equal(auto.ok, true);
  assert.match(auto.invite.tableCode, /^[A-Z0-9]{6}$/);
  assert.equal(inviteFriend(u, { toName: 'Marco Slots' }, NOW).ok, true);
  assert.equal(inviteFriend(u, { toCode: friendCodeFor('LeaRoyale') }, NOW).ok, false, 'soi-même');
  assert.equal(inviteFriend(u, {}, NOW).ok, false);
  const acc = respondInvite(u, inv.invite.id, true);
  assert.equal(acc.ok, true);
  assert.equal(acc.invite.status, 'accepted');
  assert.equal(respondInvite(u, inv.invite.id, false).ok, false, 'déjà traitée');
  assert.equal(respondInvite(u, 'inconnu', true).ok, false);
  assert.equal(ensureSocial(u).invites.length, 3);
});

test('chat : filtre, anti-spam, doublons, émotes', () => {
  const u = mkUser();
  assert.equal(moderateChat(u, '   ', NOW).ok, false);
  assert.equal(moderateChat(u, 'a'.repeat(CHAT_MAX + 1), NOW).ok, false);
  assert.equal(moderateChat(u, 'http://exemple.com', NOW).ok, false);
  const m1 = moderateChat(u, '  Bonne   chance ! ', NOW);
  assert.equal(m1.ok, true);
  assert.equal(m1.text, 'Bonne chance !');
  assert.equal(moderateChat(u, 'Salut', NOW + 100).ok, false, 'trop vite');
  assert.equal(moderateChat(u, 'Bonne chance !', NOW + 1000).ok, false, 'doublon');
  assert.equal(moderateChat(u, 'Salut', NOW + 1000).ok, true);
  assert.equal(EMOTE_WHEEL.length >= 12, true);
  assert.equal(QUICK_REACTIONS.includes('🔥'), true);
  const rx = makeReaction('🔥', 'LeaRoyale', NOW);
  assert.equal(rx.emoji, '🔥');
  assert.equal(makeReaction('nope', 'LeaRoyale', NOW).emoji, '👍');
});

test('spectateurs : ajout, doublon, retrait, cartes non cachées', () => {
  const u = mkUser();
  const a = addSpectator(u, 'table-1', 'Zoé', NOW);
  assert.equal(a.ok, true);
  assert.equal(a.hidden, false);
  assert.equal(a.spectators.length, 1);
  assert.equal(addSpectator(u, 'table-1', 'Zoé', NOW).ok, false);
  assert.equal(addSpectator(u, '', 'Zoé', NOW).ok, false);
  const add = addSpectator(u, 'table-1', 'Marco', NOW);
  assert.equal(add.ok, true);
  assert.equal(add.spectators.length, 2);
  const rm = removeSpectator(u, 'table-1', add.spectator.id);
  assert.equal(rm.ok, true);
  assert.equal(rm.spectators.length, 1);
  assert.equal(removeSpectator(u, 'table-1', 'inconnu').ok, false);
  assert.equal(removeSpectator(u, 'table-1').spectators.length, 0);
});

test('classements de salle : salle, jeu, jour/semaine/saison', () => {
  const entries = [
    { at: NOW, room: 'slots', game: 'slots', name: 'Lea', bet: 100, win: 350 },
    { at: NOW - 3600_000, room: 'slots', game: 'slots', name: 'Zoé', bet: 100, win: 600 },
    { at: NOW - 3600_000, room: 'roulette', game: 'roulette', name: 'Lea', bet: 50, win: 150 },
    { at: NOW - 9 * 86400_000, room: 'slots', game: 'slots', name: 'Marco', bet: 100, win: 4000 },
    { at: Date.UTC(2026, 5, 1), room: 'slots', game: 'slots', name: 'Ancien', bet: 10, win: 999 },
  ];
  assert.ok(boardRangeStart('week', NOW) <= NOW);
  const day = aggregateBoard(entries, { room: 'slots', game: 'slots', range: 'day', now: NOW });
  assert.deepEqual(day.map((r) => r.name), ['Zoé', 'Lea']);
  assert.equal(day[0].score, 500);
  assert.equal(day[1].rank, 2);
  const season = aggregateBoard(entries, { room: 'slots', game: 'slots', range: 'season', now: NOW });
  assert.ok(season.some((r) => r.name === 'Marco'));
  assert.ok(!season.some((r) => r.name === 'Ancien'));
  const roulette = aggregateBoard(entries, { room: 'toutes', game: 'roulette', range: 'day', now: NOW });
  assert.equal(roulette.length, 1);
  assert.equal(aggregateBoard(entries, { room: 'slots', game: 'slots', range: 'day', now: NOW, limit: 1 }).length, 1);
});

test('replay : enregistrement, code partageable, lecture', () => {
  const u = mkUser();
  const saved = saveReplay(u, { game: 'blackjack', bet: 50, win: 100, steps: [{ label: 'Mise', detail: '50 RC' }, { label: 'Résultat', detail: '18 contre 24', win: 100 }] }, NOW);
  assert.equal(saved.ok, true);
  assert.equal(saved.replay.player, 'LeaRoyale');
  const code = saved.code;
  assert.equal(isReplayCode(code), true);
  assert.equal(isReplayCode(code.slice(0, -1) + '0'), false);
  assert.equal(isReplayCode('mauvais'), false);
  const loaded = loadReplayByCode(u, code);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.replay.steps.length, 2);
  assert.equal(loadReplayByCode(u, 'ROULETTE:ABC:10:20:1:X:ZZ').ok, false);
  const rp = makeReplay({ game: 'craps', player: 'Zoé', bet: 10, win: 20, steps: Array.from({ length: 50 }, (_, i) => ({ label: `S${i}`, detail: 'd' })) }, NOW);
  assert.equal(rp.steps.length, 40);
  assert.equal(replayCode(rp), replayCode(rp));
});

test('objets méta 3D : tapis, émote, effet', () => {
  const look = meta3DLook({ table: 'table-galaxy', effect: 'victory-tempest', emote: '🔥', name: 'LeaRoyale' });
  assert.deepEqual(look, { felt: '#1e1a52', effect: 'tempest', emote: '🔥', name: 'LeaRoyale' });
  assert.equal(meta3DLook({ table: 'table-ocean' }).felt, '#0d3a66');
  assert.equal(meta3DLook({ table: 'inconnu' }).felt, '#0f5a38');
  assert.equal(meta3DLook({ effect: 'royal' }).effect, 'royal');
  assert.equal(meta3DLook({ effect: 'gold' }).effect, 'gold');
  assert.equal(meta3DLook({ emote: 'x' }).emote, '😀');
});
