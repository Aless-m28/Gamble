import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ASTRAL_BONUS_LEVELS, ASTRAL_CASCADE_BETS, ASTRAL_WHEEL_SECTORS, astralCascadeMultiplier,
  claimP12Season, playAstralCascadeServer, playP12Round, spinAstralBonusServer,
} from '../src/p12.js';
import {
  ACHIEVEMENTS, DAILY_MISSIONS, SHOP_ITEMS, STARTER_ITEMS, buyItem, ensureProg, equipItem,
  claimMission, missionDef, missionProgress, recordGame, shopItem, mirrorCosmetics,
} from '../src/progression.js';
import { ALBUM_CARDS, ALBUM_EPIC_IDS, ALBUM_RARE_IDS, ALBUM_TOTAL, addAlbumCard, cardRarity } from '../src/meta.js';

const fixed = (v) => () => v;
const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
const mkUser = (balance = 1000) => ({ id: 'u14', pseudo: 'Astral', balance });

test('Phase 14 serveur — Cascade Astrale 243 : multiplicateurs croissants et jackpot cosmique', () => {
  assert.deepEqual(ASTRAL_CASCADE_BETS, [10, 25, 50, 100, 250]);
  assert.equal(astralCascadeMultiplier(1), 1);
  assert.equal(astralCascadeMultiplier(4), 4);
  assert.equal(astralCascadeMultiplier(8), 8);
  assert.equal(astralCascadeMultiplier(50), 8, 'plafonné à ×8');
  // Une seule cascade : 3 planètes (col 0-2), puis remplissage avec 3 symboles différents (rng 0.1 / 0.3 / 0.99).
  const single = [
    ['planete', 'x', 'x'], ['planete', 'x', 'x'], ['planete', 'x', 'x'], ['comete', 'x', 'x'], ['cristal', 'x', 'x'],
  ];
  const r = playAstralCascadeServer(25, seq([0.1, 0.3, 0.99]), single);
  assert.equal(r.cascades, 1);
  assert.equal(r.maxMultiplier, 1);
  assert.equal(r.totalWin, 5, '3 planètes payent 5 RC au multiplicateur ×1');
  assert.equal(r.net, 5 - 25);
  assert.equal(r.jackpot, false);
  // Grille pleine d'ankh : 8 cascades successives (rng=0 retire et remplit avec ankh) → multiplicateurs ×1 à ×8.
  const full = Array.from({ length: 5 }, () => ['ankh', 'ankh', 'ankh']);
  const chain = playAstralCascadeServer(25, fixed(0), full);
  assert.equal(chain.cascades, 8);
  assert.equal(chain.maxMultiplier, 8);
  const firstWin = 243 * 300; // 15 ankh : 5 colonnes × 3 symboles = 3^5 = 243 façons × 300
  assert.equal(chain.totalWin, firstWin * 36, 'somme des gains ×1 + ×2 + … + ×8');
  assert.equal(chain.jackpot, true, '4 cascades ou plus = jackpot cosmique');
  // Partie aléatoire : bornes respectées.
  for (let i = 0; i < 20; i += 1) {
    const t = playAstralCascadeServer(50, seq([i / 20, (i * 3) / 20, (i * 7) / 20, 0.1, 0.4, 0.7]));
    assert.ok(t.cascades >= 0 && t.cascades <= 8);
    assert.equal(t.net, t.totalWin - 50);
  }
});

test('Phase 14 serveur — Tour de bonus Astral : 12 secteurs, 3 mises, relance gratuite, jackpot', () => {
  assert.equal(ASTRAL_WHEEL_SECTORS.length, 12);
  assert.deepEqual(ASTRAL_BONUS_LEVELS.map((l) => l.bet), [25, 50, 100]);
  const kinds = new Set(ASTRAL_WHEEL_SECTORS.map((s) => s.kind));
  for (const k of ['gain', 'mult2', 'mult3', 'jackpot', 'lost', 'respin']) assert.ok(kinds.has(k), k);
  // Index 0 → gain ×1,5 sur 50 RC = 75 RC.
  const gain = spinAstralBonusServer('argent', fixed(0));
  assert.equal(gain.sector.kind, 'gain');
  assert.equal(gain.payout, 75);
  assert.equal(gain.net, 25);
  // Index 5 → multi ×3.
  const m3 = spinAstralBonusServer('bronze', fixed(5 / 12));
  assert.equal(m3.sector.kind, 'mult3');
  assert.equal(m3.payout, 75);
  // Index 7 → jackpot (1000 RC au niveau argent).
  const jp = spinAstralBonusServer('argent', fixed(7 / 12));
  assert.equal(jp.sector.kind, 'jackpot');
  assert.equal(jp.payout, 1000);
  assert.equal(jp.jackpot, true);
  // Index 4 → relance gratuite.
  const rs = spinAstralBonusServer('bronze', fixed(4 / 12));
  assert.equal(rs.sector.kind, 'respin');
  assert.equal(rs.freeSpin, true);
  assert.equal(rs.payout, 0);
  // Relance gratuite : aucune mise débitée.
  const freeSpin = spinAstralBonusServer('bronze', fixed(4 / 12), true);
  assert.equal(freeSpin.free, true);
  assert.equal(freeSpin.net, 0);
  // Index 2 → tour perdu.
  const lost = spinAstralBonusServer('or', fixed(2 / 12));
  assert.equal(lost.sector.kind, 'lost');
  assert.equal(lost.payout, 0);
  assert.equal(lost.net, -100);
});

test('Phase 14 serveur — playP12Round autoritaire pour Cascade Astrale et Tour de bonus', () => {
  const u = mkUser(1000);
  const single = [
    ['planete', 'x', 'x'], ['planete', 'x', 'x'], ['planete', 'x', 'x'], ['comete', 'x', 'x'], ['cristal', 'x', 'x'],
  ];
  const c = playP12Round(u, { game: 'astral-cascade', bet: 25, rng: seq([0.1, 0.3, 0.99]), grid: single });
  assert.equal(c.ok, true);
  assert.equal(c.win, 5);
  assert.equal(u.balance, 1000 - 25 + 5);
  assert.equal(c.detail, '1 cascade(s) ×1');
  const before = u.balance;
  const b = playP12Round(u, { game: 'astral-bonus', level: 'argent', rng: fixed(7 / 12) });
  assert.equal(b.ok, true);
  assert.equal(b.bet, 50);
  assert.equal(b.win, 1000, 'jackpot argent');
  assert.equal(u.balance, before - 50 + 1000);
  // Relance gratuite : pas de débit.
  const bal2 = u.balance;
  const f = playP12Round(u, { game: 'astral-bonus', level: 'or', free: true, rng: fixed(0) });
  assert.equal(f.bet, 0);
  assert.equal(u.balance, bal2 + f.win);
  assert.equal(playP12Round(u, { game: 'astral-bonus', level: 'inconnu', rng: fixed(0) }).bet, 25, 'niveau inconnu → bronze');
  // Saison 2 : la réclamation d'un palier cosmétique renvoie le cosmétique.
  u.balance = 1000; u.p12 = { seasonXp: 600, claimed: [], plays: 0, log: [] };
  const claim = claimP12Season(u, 2);
  assert.equal(claim.ok, true);
  assert.equal(claim.cosmetic, 'table-nebula');
});

test('Phase 14 serveur — progression : succès, mission quotidienne et cosmétiques Saison 2', () => {
  const achIds = ACHIEVEMENTS.map((a) => a.id);
  for (const id of ['ach-astral-cascade-win', 'ach-astral-cascade-5', 'ach-astral-wheel-3', 'ach-astral-regular']) {
    assert.ok(achIds.includes(id), id);
  }
  assert.ok(DAILY_MISSIONS.some((m) => m.id === 'd-astral-3' && m.metric === 'astralPlays'));
  const u = mkUser(5000);
  recordGame(u, { game: 'astral-cascade', bet: 25, win: 500 });
  assert.ok(u.prog.achievements['ach-astral-cascade-win'], 'succès gain Cascade Astrale');
  for (let i = 0; i < 3; i += 1) recordGame(u, { game: 'astral-bonus', bet: 25, win: 0 });
  assert.ok(u.prog.achievements['ach-astral-wheel-3'], 'succès 3 tours de roue');
  const prog = ensureProg(u);
  assert.equal(missionProgress(prog, missionDef('d-astral-3')), 4, '4 tours astraux dans la journée');
  // Les tours d'un autre jeu ne comptent pas dans la mission astrale.
  const v = mkUser(5000);
  recordGame(v, { game: 'roulette', bet: 10, win: 20 });
  assert.equal(missionProgress(ensureProg(v), missionDef('d-astral-3')), 0);
  // Mission réclamable une fois terminée.
  const claim = claimMission(u, 'd-astral-3');
  assert.equal(claim.ok, true);
  // 10 tours combinés → succès habitué du Salon Astral.
  const w = mkUser(5000);
  for (let i = 0; i < 5; i += 1) recordGame(w, { game: 'astral-cascade', bet: 10, win: 0 });
  for (let i = 0; i < 5; i += 1) recordGame(w, { game: 'astral-bonus', bet: 10, win: 30 });
  assert.ok(w.prog.achievements['ach-astral-regular']);
  assert.ok(w.prog.achievements['ach-astral-cascade-5']);
});

test('Phase 14 serveur — cosmétiques Saison 2 : inventaire, équipement 3D, non achetables', () => {
  for (const id of ['table-nebula', 'emote-comet', 'effect-kraken']) {
    assert.equal(STARTER_ITEMS.includes(id), false, `${id} n'est pas offert au départ`);
    assert.ok(shopItem(id), `${id} reconnu`);
    assert.equal(shopItem(id).seasonOnly, true);
  }
  const u = mkUser(5000);
  assert.equal(buyItem(u, 'table-nebula').ok, false, 'non achetable');
  assert.equal(buyItem(u, 'emote-comet').ok, false);
  assert.equal(buyItem(u, 'effect-kraken').ok, false);
  assert.equal(u.balance, 5000, 'aucun débit');
  assert.equal(equipItem(u, 'table-nebula').ok, false, 'pas équipable sans possession');
  const prog = ensureProg(u);
  prog.inventory.push('table-nebula', 'emote-comet', 'effect-kraken');
  assert.equal(equipItem(u, 'table-nebula').ok, true);
  assert.equal(equipItem(u, 'emote-comet').ok, true);
  assert.equal(equipItem(u, 'effect-kraken').ok, true);
  assert.equal(prog.equipped.table, 'nebula');
  assert.equal(prog.equipped.emote, 'comet');
  assert.equal(prog.equipped.victory, 'kraken');
  // Miroir cosmétique : le tapis Nébuleuse et l'effet Tempête du Kraken sont acceptés avec l'inventaire.
  const v = mkUser(0);
  mirrorCosmetics(v, { inventory: ['table-nebula', 'emote-comet', 'effect-kraken'], equipped: { table: 'nebula', emote: 'comet', victory: 'kraken' } });
  assert.equal(ensureProg(v).equipped.table, 'nebula');
  assert.equal(ensureProg(v).equipped.victory, 'kraken');
  // Tous les objets de boutique restent cosmétiques et virtuels.
  assert.ok(SHOP_ITEMS.every((i) => i.price >= 0));
});

test('Phase 14 serveur — album : 2 nouvelles cartes liées aux jeux astraux et pirates', () => {
  assert.equal(ALBUM_TOTAL, 26);
  assert.equal(ALBUM_RARE_IDS.includes('card-kraken-coin'), true);
  assert.equal(ALBUM_EPIC_IDS.includes('card-nebula-comet'), true);
  assert.equal(ALBUM_CARDS.length, 26);
  assert.equal(cardRarity('card-kraken-coin'), 'rare');
  assert.equal(cardRarity('card-nebula-comet'), 'epic');
  const u = mkUser(0);
  const a = addAlbumCard(u, 'card-kraken-coin');
  assert.equal(a.isNew, true);
  const b = addAlbumCard(u, 'card-kraken-coin');
  assert.equal(b.isNew, false);
  assert.equal(b.fragments, 10, 'doublon rare → 10 fragments');
});
