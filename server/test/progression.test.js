import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ACHIEVEMENTS, DAILY_MISSIONS, ensureProg, recordGame, claimDaily, claimMission, claimSafety, buyItem, equipItem,
  claimOffline, mirrorCosmetics, publicProg, leaderboard, levelFromXp, xpForLevel, xpForGame, dayKey, weekKey,
  isNextDay, dailyRewardForStreak, missionProgress, OFFLINE_SYNC_CAP, shopItem, SHOP_ITEMS, missionDef,
} from '../src/progression.js';
import { Store } from '../src/store.js';

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'royale-prog-')), 'db.json');
const mkUser = (balance = 10000, now = Date.now()) => ({ id: 'u_test', pseudo: 'Test', avatar: 'fox', balance, lastSeen: now });
const T0 = new Date(2026, 11, 16, 12, 0, 0).getTime(); // mercredi 16 déc. 2026, midi local (même semaine ISO)
const day = (n) => new Date(2026, 11, 16 + n, 12, 0, 0).getTime();

test('courbe de niveaux et XP par partie', () => {
  assert.equal(xpForLevel(1), 0);
  assert.equal(xpForLevel(2), 100);
  assert.equal(xpForLevel(5), 1000);
  assert.equal(xpForLevel(10), 4500);
  assert.equal(levelFromXp(0), 1);
  assert.equal(levelFromXp(99), 1);
  assert.equal(levelFromXp(100), 2);
  assert.equal(levelFromXp(4500), 10);
  assert.equal(levelFromXp(999999), 100);
  assert.ok(xpForGame(10, -10) >= 8 && xpForGame(10, -10) <= 15);
  assert.ok(xpForGame(100, 500) > xpForGame(10, -10));
  assert.ok(xpForGame(10000, 100000) <= 88, 'XP plafonnée pour éviter le farm');
});

test('dates et récompense quotidienne', () => {
  assert.equal(dayKey(T0), '2026-12-16');
  assert.equal(weekKey(T0), '2026-12-14');
  assert.equal(isNextDay('2026-12-19', '2026-12-20'), true);
  assert.equal(isNextDay('2026-12-19', '2026-12-21'), false);
  assert.equal(isNextDay('2026-12-31', '2027-01-01'), true);
  assert.equal(dailyRewardForStreak(1).rc, 100);
  assert.equal(dailyRewardForStreak(7).rc, 1000);
  assert.equal(dailyRewardForStreak(8).day, 1, 'cycle de 7 jours');
});

test('recordGame : statistiques, série, XP, succès et récompense', () => {
  const user = mkUser(10000);
  const res = recordGame(user, { game: 'roulette', label: 'Roulette', bet: 100, win: 300, online: true }, T0);
  assert.equal(res.xpGained > 0, true);
  assert.equal(user.prog.stats.played, 1);
  assert.equal(user.prog.stats.wins, 1);
  assert.equal(user.prog.stats.streak, 1);
  assert.equal(user.prog.stats.games.roulette.wins, 1);
  assert.equal(user.prog.stats.games.roulette.bestWin, 300);
  assert.ok(res.unlocked.some((a) => a.id === 'ach-first-game'));
  assert.ok(res.unlocked.some((a) => a.id === 'ach-first-win'));
  assert.ok(res.reward >= 100, 'récompense RC des succès');
  assert.equal(user.prog.history[0].game, 'roulette');
  // Perte : série remise à zéro, gains comptés dans les stats
  recordGame(user, { game: 'roulette', bet: 200, win: 0 }, T0 + 1000);
  assert.equal(user.prog.stats.losses, 1);
  assert.equal(user.prog.stats.streak, 0);
  assert.equal(user.prog.stats.won, 300);
  // Gros gain -> succès 1000
  const big = recordGame(user, { game: 'slots', label: 'classic-slots', bet: 50, win: 1500, jackpot: true }, T0 + 2000);
  assert.ok(big.unlocked.some((a) => a.id === 'ach-win-1000'));
  assert.ok(big.unlocked.some((a) => a.id === 'ach-jackpot'));
  assert.equal(user.prog.stats.jackpots, 1);
  // 5 victoires de suite
  for (let i = 0; i < 5; i += 1) recordGame(user, { game: 'roulette', bet: 10, win: 20 }, T0 + 3000 + i);
  assert.ok(user.prog.achievements['ach-streak-5']);
  assert.equal(user.prog.stats.bestStreak, 6);
  // Succès variés : poker, baccara, craps, blackjack, SNG
  recordGame(user, { game: 'poker', bet: 20, win: 80, sngWin: true }, T0 + 4000);
  assert.ok(user.prog.achievements['ach-poker-win']);
  assert.ok(user.prog.achievements['ach-sng-win']);
  assert.equal(user.prog.stats.sngWins, 1);
  for (const g of ['baccarat', 'craps', 'blackjack']) recordGame(user, { game: g, bet: 10, win: 20 }, T0 + 5000);
  assert.ok(user.prog.achievements['ach-baccarat-win']);
  assert.ok(user.prog.achievements['ach-craps-win']);
  assert.ok(user.prog.achievements['ach-blackjack-win']);
  assert.ok(user.prog.achievements['ach-explorer']);
  // Fortune : le solde sert au succès
  user.balance = 26000;
  recordGame(user, { game: 'roulette', bet: 10, win: 0 }, T0 + 6000);
  assert.ok(user.prog.achievements['ach-wealth-25000']);
  assert.ok(ACHIEVEMENTS.length >= 20);
});

test('missions : progression, réclamation unique, périodes', () => {
  const user = mkUser(10000);
  const claim0 = claimMission(user, 'd-play-3', T0);
  assert.equal(claim0.ok, false, 'mission non terminée refusée');
  recordGame(user, { game: 'roulette', bet: 100, win: 250 }, T0);
  recordGame(user, { game: 'poker', bet: 50, win: 0 }, T0 + 10);
  recordGame(user, { game: 'slots', bet: 10, win: 20 }, T0 + 20);
  const prog = ensureProg(user);
  assert.equal(missionProgress(prog, missionDef('d-play-3')), 3);
  assert.equal(missionProgress(prog, missionDef('d-win-1')), 2);
  assert.equal(missionProgress(prog, missionDef('d-new-game')), 3);
  assert.equal(missionProgress(prog, missionDef('d-slots-10')), 1);
  const claimed = claimMission(user, 'd-play-3', T0 + 30);
  assert.equal(claimed.ok, true);
  assert.ok(claimed.rc >= 150);
  assert.equal(user.prog.stats.missionsClaimed, 1);
  const again = claimMission(user, 'd-play-3', T0 + 40);
  assert.equal(again.ok, false, 'pas deux fois la même mission');
  // Lendemain : compteurs et missions remis à zéro
  const next = claimMission(user, 'd-play-3', day(1));
  assert.equal(next.ok, false);
  assert.equal(claimMission(user, 'd-win-1', day(1)).ok, false);
  assert.equal(user.prog.counters.dailyGames.length, 0);
  // Mission hebdo : 3 jours différents
  recordGame(user, { game: 'roulette', bet: 10, win: 0 }, day(1));
  recordGame(user, { game: 'roulette', bet: 10, win: 0 }, day(2));
  recordGame(user, { game: 'roulette', bet: 10, win: 0 }, day(3));
  const w = claimMission(user, 'w-days-3', day(3));
  assert.equal(w.ok, true);
  assert.equal(claimMission(user, 'w-days-3', day(3)).ok, false);
  assert.ok(DAILY_MISSIONS.length >= 4);
});

test('récompense quotidienne : série croissante, une fois par jour, remise à zéro après un jour manqué', () => {
  const user = mkUser(10000);
  const d1 = claimDaily(user, T0);
  assert.equal(d1.ok, true);
  assert.equal(d1.rc, 100);
  assert.equal(d1.streak, 1);
  assert.equal(claimDaily(user, T0 + 1000).ok, false, 'déjà réclamée');
  const d2 = claimDaily(user, day(1));
  assert.equal(d2.ok, true);
  assert.equal(d2.streak, 2);
  assert.equal(d2.rc, 150);
  const d3 = claimDaily(user, day(2));
  assert.equal(d3.rc, 200);
  assert.equal(d3.day, 3);
  // Jour manqué (on saute le 3) : la série repart à 1
  const d5 = claimDaily(user, day(4));
  assert.equal(d5.streak, 1);
  assert.equal(d5.rc, 100);
  // Jour 7 : grosse récompense (série du 4 au 10)
  let last = null;
  for (let i = 5; i <= 10; i += 1) last = claimDaily(user, day(i));
  assert.equal(last.day, 7, '7e jour de la série');
  assert.ok(last.rc >= 1000, 'récompense du 7e jour (1000 RC + bonus de succès éventuel)');
  // Le 11e jour consécutif : le cycle reprend au jour 1
  const d11 = claimDaily(user, day(11));
  assert.equal(d11.day, 1);
  assert.equal(d11.streak, 8);
  assert.ok(d11.rc >= 100);
});

test('filet de sécurité : uniquement sous 100 RC, une fois par jour', () => {
  const rich = mkUser(500);
  assert.equal(claimSafety(rich, T0).ok, false);
  const poor = mkUser(40);
  const res = claimSafety(poor, T0);
  assert.equal(res.ok, true);
  assert.equal(res.rc, 200);
  assert.equal(claimSafety(poor, T0 + 1000).ok, false);
  assert.equal(claimSafety(poor, day(1)).ok, true);
});

test('boutique : achat validé, pas de doublon, équipement possédé uniquement, aucun avantage de jeu', () => {
  const user = mkUser(600);
  const poor = buyItem(user, 'avatar-dragon', T0);
  assert.equal(poor.ok, false, 'solde insuffisant');
  assert.equal(user.balance, 600);
  const ok = buyItem(user, 'color-ruby', T0);
  assert.equal(ok.ok, true);
  assert.equal(ok.price, shopItem('color-ruby').price);
  assert.equal(user.balance, 600 - shopItem('color-ruby').price);
  assert.ok(ensureProg(user).inventory.includes('color-ruby'));
  assert.equal(buyItem(user, 'color-ruby', T0).ok, false, 'déjà possédé');
  // Équiper un objet non possédé : refusé
  assert.equal(equipItem(user, 'frame-royal', T0).ok, false);
  assert.equal(equipItem(user, 'color-ruby', T0).ok, true);
  assert.equal(ensureProg(user).equipped.color, '#ef5a6f');
  // Les objets gratuits de départ sont équipables
  assert.equal(equipItem(user, 'frame-gold', T0).ok, false);
  assert.equal(equipItem(user, 'frame-classic', T0).ok, true);
  // Titre débloqué par niveau (niveau 5) utilisable sans achat
  assert.equal(equipItem(user, 'title-croupier', T0).ok, false);
  assert.equal(equipItem(user, 'title-new', T0).ok, true);
  // Achat puis équipement d'un avatar
  const u2 = mkUser(5000);
  assert.equal(buyItem(u2, 'avatar-dragon', T0).ok, true);
  assert.equal(equipItem(u2, 'avatar-dragon', T0).ok, true);
  assert.equal(u2.avatar, 'dragon');
  // Tous les objets sont cosmétiques et de prix positifs (sauf gratuits de départ)
  for (const item of SHOP_ITEMS) {
    assert.ok(['avatar', 'color', 'frame', 'title', 'emote', 'victory', 'table'].includes(item.category));
    assert.ok(Number.isInteger(item.price) && item.price >= 0);
  }
});

test('synchronisation hors ligne : idempotente et plafonnée', () => {
  const user = mkUser(10000);
  const first = claimOffline(user, { syncId: 'sync-abcdefgh-1', delta: 750 }, T0);
  assert.equal(first.ok, true);
  assert.equal(first.credited, 750);
  assert.equal(user.balance, 10750);
  const dup = claimOffline(user, { syncId: 'sync-abcdefgh-1', delta: 750 }, T0 + 10);
  assert.equal(dup.ok, true);
  assert.equal(dup.duplicate, true);
  assert.equal(dup.credited, 0);
  assert.equal(user.balance, 10750, 'pas de double crédit');
  const huge = claimOffline(user, { syncId: 'sync-abcdefgh-2', delta: 999999 }, T0 + 20);
  assert.equal(huge.credited, OFFLINE_SYNC_CAP - 750, 'plafond cumulé appliqué');
  const capped = claimOffline(user, { syncId: 'sync-abcdefgh-4', delta: 500 }, T0 + 25);
  assert.equal(capped.ok, true);
  assert.equal(capped.credited, 0, 'plafond cumulé atteint');
  assert.equal(user.balance, 10000 + OFFLINE_SYNC_CAP);
  assert.equal(claimOffline(user, { syncId: 'court', delta: 10 }, T0).ok, false);
  assert.equal(claimOffline(user, { syncId: 'sync-abcdefgh-3', delta: -5 }, T0).ok, false);
  assert.equal(claimOffline(user, null, T0).ok, false);
});

test('miroir cosmétique : identifiants validés, profil public enrichi', () => {
  const user = mkUser(10000);
  const bad = mirrorCosmetics(user, { equipped: { color: 'color-violet', frame: 'frame-royal', avatar: 'licorne' }, inventory: ['objet-bidon'], achievements: ['ach-jackpot', 'inconnu'], xp: 250 }, T0);
  assert.equal(bad.ok, true);
  const p = ensureProg(user);
  assert.equal(p.mirror.inventory.includes('objet-bidon'), false);
  assert.deepEqual(p.mirror.achievements, ['ach-jackpot']);
  assert.equal(p.mirror.xp, 250);
  assert.equal(p.equipped.color, '#e7b64a', 'couleur non possédée refusée');
  assert.equal(p.equipped.frame, 'classic');
  assert.equal(user.avatar, 'fox', 'avatar non possédé refusé');
  // Avec l'inventaire possédé et un changement explicite, l'équipement est accepté
  mirrorCosmetics(user, { inventory: ['frame-royal', 'avatar-dragon', 'color-violet'], equipped: { frame: 'frame-royal', avatar: 'dragon', color: 'color-violet', title: 'title-jackpot' }, equipChange: true, achievements: ['ach-jackpot'], xp: 500 }, T0 + 10);
  const pub = publicProg(user);
  assert.equal(pub.title, 'Élu du Jackpot');
  assert.equal(pub.level, levelFromXp(500 + p.xp));
  assert.ok(pub.badges >= 1);
  // Un client neuf qui renvoie ses valeurs par défaut n'écrase ni l'équipement, ni l'XP, ni l'inventaire.
  mirrorCosmetics(user, { equipped: { frame: 'classic', avatar: 'fox', color: '#e7b64a', title: 'title-new' }, inventory: [], achievements: [], xp: 0 }, T0 + 20);
  const pub2 = publicProg(user);
  assert.equal(pub2.title, 'Élu du Jackpot', 'équipement conservé');
  assert.equal(pub2.frame, 'royal');
  assert.equal(p.mirror.xp, 500, 'XP miroir jamais régressive');
  assert.equal(p.mirror.inventory.includes('frame-royal'), true, 'inventaire jamais effacé');
  assert.equal(p.mirror.achievements.includes('ach-jackpot'), true);
  assert.equal(pub2.mirrorSynced, true);
});

test('classements serveur : fortune, gains, victoires, par jeu', () => {
  const users = {};
  const a = { id: 'a', pseudo: 'Alice', avatar: 'fox', balance: 15000, prog: undefined };
  const b = { id: 'b', pseudo: 'Bob', avatar: 'wolf', balance: 8000, prog: undefined };
  users.a = a; users.b = b;
  recordGame(a, { game: 'roulette', bet: 100, win: 600 }, T0);
  recordGame(b, { game: 'roulette', bet: 100, win: 100 }, T0);
  recordGame(b, { game: 'poker', bet: 100, win: 500 }, T0);
  const fortune = leaderboard(users, { kind: 'fortune' });
  assert.equal(fortune[0].name, 'Alice');
  assert.equal(fortune[0].value, 15000);
  const gains = leaderboard(users, { kind: 'gains' });
  assert.equal(gains[0].name, 'Alice');
  assert.equal(gains[0].value, 600);
  const wins = leaderboard(users, { kind: 'wins' });
  assert.equal(wins.length, 2);
  const poker = leaderboard(users, { kind: 'wins', game: 'poker' });
  assert.equal(poker[0].name, 'Bob');
  assert.equal(poker[0].value, 1);
  assert.equal(poker[1].value, 0);
});

test('store : le compte possède un profil de progression persisté, pseudo/avatar validés', () => {
  const file = tmpFile();
  const store = new Store(file);
  const created = store.createUser('Alessio', 'wolf', T0);
  assert.equal(created.ok, true);
  const u = created.user;
  assert.equal(u.balance, 10000);
  assert.ok(u.prog && u.prog.inventory.length > 0);
  assert.equal(store.publicProfile(u).title, 'Nouveau venu');
  assert.equal(store.publicProfile(u).level, 1);
  // Mise à jour pseudo
  assert.equal(store.updateProfile(u.id, { pseudo: 'Alessio2' }).ok, true);
  assert.equal(store.getUser(u.id).pseudo, 'Alessio2');
  assert.equal(store.updateProfile(u.id, { pseudo: 'x' }).ok, false);
  // Avatar non possédé refusé, avatar gratuit accepté
  assert.equal(store.updateProfile(u.id, { avatar: 'dragon' }).ok, false);
  assert.equal(store.updateProfile(u.id, { avatar: 'owl' }).ok, true);
  assert.equal(store.getUser(u.id).avatar, 'owl');
  // Persistance disque
  const reloaded = new Store(file);
  assert.equal(reloaded.getUser(u.id).pseudo, 'Alessio2');
  assert.equal(reloaded.getUser(u.id).avatar, 'owl');
  assert.equal(store.createUser('Alessio2', 'fox').ok, false, 'pseudo unique');
  assert.equal(store.createUser('Bob', 'fox').ok, true);
});
