import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SEASON_1, META_SHOP, PASS_ONLY_ITEMS, PASS_TIERS, PASS_XP_PER_TIER, PASS_PREMIUM_PRICE, JACKPOT_HOURS_BONUS,
  ALBUM_CARDS, ALBUM_COMMON, ALBUM_RARE, cardRarity, QUEST_STEPS, ensureMeta, seasonAt, effectivePrice, passXpFor, passTierFor, passReward,
  claimPass, buyPremiumPass, buyMetaItem, equipMetaItem, setShowcaseBio, rollAlbumCard, addAlbumCard, claimQuestStep,
  claimJackpotBonus, claimAlbumCompletion, craftCommonCard, noteBonusActivity, accountLevelServer, jackpotHoursActive,
} from '../src/meta.js';
import { ensureProg } from '../src/progression.js';

const T0 = new Date(2026, 11, 16, 19, 0, 0).getTime(); // mercredi 16 déc. 2026, 19h locale (heures du jackpot)
const SAT = new Date(2026, 11, 19, 19, 0, 0).getTime();
const OUT_JACKPOT = new Date(2026, 11, 16, 12, 0, 0).getTime();
const mkUser = (balance = 10000, xp = 0) => {
  const u = { id: 'u_meta', pseudo: 'Test', avatar: 'fox', balance, lastSeen: T0 };
  ensureProg(u, T0);
  u.prog.xp = xp;
  return u;
};

test('saison 1 : dates, thème et remise de saison', () => {
  assert.equal(SEASON_1.id, 's1');
  assert.equal(SEASON_1.name, 'Néon Royal');
  assert.equal(seasonAt(SAT)?.id, 's1');
  assert.equal(seasonAt(Date.UTC(2027, 5, 1)), null);
  // Remise −20 % sur les objets saisonniers pendant la saison, prix plein sinon.
  assert.equal(effectivePrice('coin-neon', SAT), Math.round(300 * 0.8));
  assert.equal(effectivePrice('coin-neon', Date.UTC(2027, 5, 1)), 300);
  assert.equal(effectivePrice('coin-rose', SAT), 350);
  assert.ok(Object.keys(META_SHOP).length >= 20);
});

test('battle pass : XP plafonnée, 30 paliers, récompenses gratuites et premium', () => {
  assert.equal(PASS_TIERS, 30);
  const u = mkUser(5000, 450);
  assert.equal(passXpFor(u), 450);
  assert.equal(passTierFor(u), 3);
  assert.equal(claimPass(u, 4, 'free').ok, false, 'palier non atteint');
  assert.equal(claimPass(u, 1, 'premium').ok, false, 'premium non acheté');
  const r1 = claimPass(u, 1, 'free');
  assert.equal(r1.ok, true);
  assert.ok(r1.reward.kind === 'rc' && r1.reward.amount > 0);
  assert.equal(u.balance, 5000 + r1.reward.amount);
  assert.equal(claimPass(u, 1, 'free').ok, false, 'pas de double réclamation');
  assert.equal(claimPass(u, 0, 'free').ok, false);
  assert.equal(claimPass(u, 31, 'free').ok, false);
  // Pass premium : Royal Chips virtuels uniquement.
  const poor = mkUser(PASS_PREMIUM_PRICE - 1, 300);
  assert.equal(buyPremiumPass(poor).ok, false);
  const rich = mkUser(5000, 900);
  const buy = buyPremiumPass(rich);
  assert.equal(buy.ok, true);
  assert.equal(buy.price, PASS_PREMIUM_PRICE);
  assert.equal(rich.balance, 5000 - PASS_PREMIUM_PRICE);
  assert.equal(buyPremiumPass(rich).ok, false, 'déjà actif');
  const prem = claimPass(rich, 4, 'premium');
  assert.equal(prem.ok, true);
  assert.equal(prem.reward.value, 'banner-galaxy');
  assert.ok(rich.meta.owned.includes('banner-galaxy'));
  // Récompense carte : ajoutée à l'album, doublon converti.
  rm(rich);
  const cardClaim = claimPass(rich, 5, 'free');
  assert.equal(cardClaim.ok, true);
  assert.equal(cardClaim.reward.kind, 'card');
  assert.ok(cardClaim.card && cardClaim.card.cardId);
  assert.equal(PASS_XP_PER_TIER * 30, 4500);
  assert.ok(passReward(10, 'free').value === 'title-season1');
  assert.ok(passReward(30, 'premium').value === 'title-legend-pass');
});
function rm(u) { u.meta.claimedFree = u.meta.claimedFree.filter((t) => t !== 5); }

test('boutique étendue : achat, possession, passOnly, équipement de vitrine', () => {
  const u = mkUser(5000, 0);
  assert.equal(buyMetaItem(u, 'coin-prism', SAT).ok, false, 'objet pass non achetable');
  assert.ok(PASS_ONLY_ITEMS.includes('coin-prism'));
  assert.equal(buyMetaItem(u, 'coin-gold', SAT).ok, false);
  assert.equal(buyMetaItem(u, 'inconnu', SAT).ok, false);
  const buy = buyMetaItem(u, 'coin-neon', SAT);
  assert.equal(buy.ok, true);
  assert.equal(buy.price, 240);
  assert.equal(u.balance, 5000 - 240);
  assert.equal(buyMetaItem(u, 'coin-neon', SAT).ok, false, 'déjà possédé');
  assert.equal(equipMetaItem(u, 'coin-neon').ok, true);
  assert.equal(u.meta.showcase.coin, 'coin-neon');
  assert.equal(equipMetaItem(u, 'coin-ocean').ok, false, 'pas possédé');
  const poor = mkUser(10, 0);
  assert.equal(buyMetaItem(poor, 'coin-neon', SAT).ok, false);
});

test('événements : bonus des heures du jackpot (18h–22h, 1 fois/jour) et quête vérifiée', () => {
  const u = mkUser(1000, 0);
  assert.equal(jackpotHoursActive(T0), true);
  assert.equal(jackpotHoursActive(OUT_JACKPOT), false);
  assert.equal(claimJackpotBonus(u, OUT_JACKPOT).ok, false);
  const first = claimJackpotBonus(u, T0);
  assert.equal(first.ok, true);
  assert.equal(first.amount, JACKPOT_HOURS_BONUS);
  assert.equal(u.balance, 1000 + JACKPOT_HOURS_BONUS);
  assert.equal(claimJackpotBonus(u, T0 + 1000).ok, false, 'déjà réclamé aujourd’hui');
  assert.equal(claimJackpotBonus(u, T0 + 24 * 3600_000).ok, true, 'nouveau jour');
  // Quête : refusée si l'objectif n'est pas atteint (stats serveur), acceptée ensuite.
  const q = mkUser(1000, 0);
  ensureProg(q, T0);
  assert.equal(claimQuestStep(q, 'q1').ok, false);
  assert.equal(claimQuestStep(q, 'inconnu').ok, false);
  q.prog.stats.played = 3;
  q.prog.stats.wins = 2;
  const step = claimQuestStep(q, 'q1');
  assert.equal(step.ok, true);
  assert.ok(step.rc > 0);
  assert.equal(claimQuestStep(q, 'q1').ok, false, 'pas de double réclamation');
  // Activités bonus : compteur serveur + carte pour les coffres.
  const before = q.meta.fragments;
  noteBonusActivity(q, 'chest');
  noteBonusActivity(q, 'bingo');
  assert.equal(q.meta.chests, 1);
  assert.equal(q.meta.bonusPlays, 2);
  assert.equal(Object.keys(q.meta.cards).length >= 1, true);
  assert.ok(q.meta.fragments >= before);
  assert.equal(claimQuestStep(q, 'q5').ok, true);
  assert.equal(QUEST_STEPS.length, 5);
});

test('album : 26 cartes, tirage serveur, doublons en fragments, complétion et échange', () => {
  assert.equal(ALBUM_CARDS.length, 26);
  assert.ok(ALBUM_RARE.includes('card-kraken-coin'), 'carte rare pirate (Phase 14)');
  assert.equal(cardRarity('card-nebula-comet'), 'epic', 'carte épique astrale (Phase 14)');
  const u = mkUser(0, 0);
  assert.equal(addAlbumCard(u, 'inconnue').ok, false);
  const a = addAlbumCard(u, 'card-dice');
  assert.equal(a.isNew, true);
  assert.equal(a.fragments, 0);
  const b = addAlbumCard(u, 'card-dice');
  assert.equal(b.isNew, false);
  assert.equal(b.fragments, 5);
  assert.equal(u.meta.fragments, 5);
  // Tirage déterministe.
  const r2 = { ...u, meta: ensureMeta({ ...u, meta: undefined }) };
  const c = rollAlbumCard(r2, () => 0, 'rare');
  assert.ok(['rare', 'epic', 'legendary'].includes(c.cardId.startsWith('card-') && ALBUM_COMMON.includes(c.cardId) ? 'common' : 'rare'));
  // Complétion commune : refusée incomplète, acceptée complète, une seule fois.
  assert.equal(claimAlbumCompletion(u, 'album-common').ok, false);
  assert.equal(claimAlbumCompletion(u, 'inconnu').ok, false);
  for (const id of ALBUM_COMMON) if (!u.meta.cards[id]) u.meta.cards[id] = 1;
  const bal = u.balance;
  const cc = claimAlbumCompletion(u, 'album-common');
  assert.equal(cc.ok, true);
  assert.equal(cc.rc, 250);
  assert.equal(u.balance, bal + 250);
  assert.equal(claimAlbumCompletion(u, 'album-common').ok, false);
  // Échange de fragments : carte commune manquante uniquement.
  const v = mkUser(0, 0);
  ensureMeta(v);
  v.meta.fragments = 40;
  assert.equal(craftCommonCard(v, 'card-joker').ok, false);
  assert.equal(craftCommonCard(v, 'card-fox').ok, true);
  assert.equal(v.meta.fragments, 0);
  assert.equal(craftCommonCard(v, 'card-fox').ok, false);
  // Carte légendaire complétion : titre exclusif.
  const l = mkUser(0, 0);
  ensureMeta(l);
  for (const id of ['card-joker', 'card-royal-flush']) l.meta.cards[id] = 1;
  const lc = claimAlbumCompletion(l, 'album-legendary');
  assert.equal(lc.ok, true);
  assert.ok(l.meta.owned.includes('title-collector'));
});

test('vitrine, bio et niveau de compte serveur', () => {
  const u = mkUser(1000, 100);
  assert.equal(setShowcaseBio(u, '  Roi du néon  ').showcase.bio, 'Roi du néon');
  assert.equal(setShowcaseBio(u, 'x'.repeat(200)).showcase.bio.length, 80);
  assert.ok(accountLevelServer(u) >= 2);
  assert.equal(ensureMeta(u).seasonId, 's1');
  assert.equal(ensureMeta(u), ensureMeta(u), 'mémoïsé');
});
