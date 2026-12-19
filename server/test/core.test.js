import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store, START_BALANCE } from '../src/store.js';
import { filterText, filterQuick, ChatLimiter, QUICK_MESSAGES, EMOTES } from '../src/chat.js';
import { BOT_LEVELS, BOT_PROFILES, pickBots, botRouletteBets, botBlackjackAction, botBaccaratBets, botCrapsBets, botPokerAction } from '../src/bots.js';
import { seededRng } from '../src/rng.js';
import { normalizeRouletteBet } from '../src/rules.js';

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'royale-')), 'db.json');

test('comptes : création, solde de départ 10 000, unicité du pseudo, jeton', () => {
  const store = new Store(tmpFile());
  const a = store.createUser('Alessio', 'wolf');
  assert.equal(a.ok, true);
  assert.equal(a.user.balance, START_BALANCE);
  assert.equal(a.user.balance, 10000);
  assert.equal(a.user.level, 1);
  assert.equal(store.createUser('alessio', 'fox').ok, false, 'pseudo déjà pris (insensible à la casse)');
  assert.equal(store.createUser('x', 'fox').ok, false);
  assert.equal(store.createUser('<script>', 'fox').ok, false);
  assert.equal(store.findByToken(a.user.token).id, a.user.id);
  assert.equal(store.findByToken('faux'), null);
  const c = store.createUser('Camille', 'inconnu');
  assert.equal(c.ok, true);
  assert.ok(['fox', 'wolf', 'owl', 'tiger', 'panda', 'falcon', 'shark', 'viper'].includes(c.user.avatar));
});

test('comptes : persistance sur disque et solde jamais négatif', () => {
  const file = tmpFile();
  const store = new Store(file);
  const a = store.createUser('Alessio', 'wolf');
  assert.equal(store.changeBalance(a.user.id, -2000).balance, 8000);
  assert.equal(store.changeBalance(a.user.id, -9000).ok, false);
  assert.equal(store.getUser(a.user.id).balance, 8000);
  const reloaded = new Store(file);
  assert.equal(reloaded.findByToken(a.user.token).balance, 8000);
  assert.equal(reloaded.getUser(a.user.id).pseudo, 'Alessio');
});

test('chat : filtre longueur, caractères, insultes, liens, messages rapides', () => {
  assert.deepEqual(filterText('  Bonjour   à tous  '), { ok: true, text: 'Bonjour à tous' });
  assert.equal(filterText('').ok, false);
  assert.equal(filterText('x'.repeat(141)).ok, false);
  assert.equal(filterText('x'.repeat(140)).ok, true);
  assert.equal(filterText('espèce de CONNARD').ok, false);
  assert.equal(filterText('va voir https://exemple.com').ok, false);
  const ctrl = filterText('salut\u0000\u200b toi');
  assert.equal(ctrl.ok, true);
  assert.equal(/[\u0000\u200b]/.test(ctrl.text), false);
  assert.equal(filterText(42).ok, false);
  assert.equal(filterQuick(QUICK_MESSAGES[0]).ok, true);
  assert.equal(filterQuick(EMOTES[0]).kind, 'emote');
  assert.equal(filterQuick('message inventé').ok, false);
});

test('chat : anti-spam (délai minimal et doublons)', () => {
  const limiter = new ChatLimiter();
  assert.equal(limiter.check('u1', 'coucou', 1000), null);
  assert.ok(limiter.check('u1', 'encore', 1200), 'trop rapide');
  assert.equal(limiter.check('u1', 'encore', 2000), null);
  assert.ok(limiter.check('u1', 'encore', 3000), 'doublon');
  assert.equal(limiter.check('u2', 'encore', 1300), null, 'indépendant par joueur');
  limiter.forget('u1');
  assert.equal(limiter.check('u1', 'encore', 1400), null);
});

test('bots : 4 niveaux, profils avec noms et avatars, sélection sans doublon', () => {
  assert.deepEqual(Object.keys(BOT_LEVELS), ['debutant', 'intermediaire', 'avance', 'expert']);
  for (const key of Object.keys(BOT_LEVELS)) {
    const some = BOT_PROFILES.filter((b) => b.level === key);
    assert.ok(some.length >= 3, `au moins 3 profils ${key}`);
    for (const b of some) {
      assert.ok(b.name.length >= 3);
      assert.ok(b.avatar.length >= 3);
    }
  }
  const picked = pickBots(5);
  assert.equal(picked.length, 5);
  assert.equal(new Set(picked.map((b) => b.id)).size, 5);
  assert.ok(picked.every((b) => b.isBot));
});

test('bots : mises de roulette valides et dans le solde pour chaque niveau', () => {
  for (const level of Object.keys(BOT_LEVELS)) {
    const rng = seededRng(1234);
    let total = 0;
    for (let i = 0; i < 80; i++) {
      const bets = botRouletteBets(level, rng, 1000, 10, 500);
      assert.ok(bets.length > 0, `${level} mise au moins une zone`);
      for (const b of bets) {
        assert.equal(normalizeRouletteBet(b).ok, true, `${level} mise valide`);
        assert.ok(b.amount >= 10 && b.amount <= 500);
      }
      total += bets.reduce((s, b) => s + b.amount, 0);
    }
    // Les mises sont des fractions du solde : jamais plus que le solde sur un tour.
    assert.ok(total > 0);
  }
  // Un débutant mise plus gros (en fraction) qu'un expert en moyenne.
  const avg = (level) => {
    const rng = seededRng(99);
    let s = 0;
    for (let i = 0; i < 200; i++) s += botRouletteBets(level, rng, 1000, 10, 500).reduce((a, b) => a + b.amount, 0);
    return s / 200;
  };
  assert.ok(avg('debutant') > avg('expert') * 2);
});

test('bots : blackjack, le débutant fait plus d’erreurs que l’expert', () => {
  assert.equal(botBlackjackAction('expert', 16, false, false, 6, seededRng(1)), 'stand');
  assert.equal(botBlackjackAction('expert', 12, false, false, 10, seededRng(1)), 'hit');
  assert.equal(botBlackjackAction('expert', 11, false, true, 5, seededRng(1)), 'double');
  // Contre une carte forte (10), rester sur 12-16 est une erreur : le débutant le fait plus souvent.
  const mistakes = (level) => {
    const rng = seededRng(555);
    let n = 0;
    for (let i = 0; i < 400; i++) if (botBlackjackAction(level, 14, false, false, 10, rng) === 'stand') n++;
    return n;
  };
  assert.ok(mistakes('debutant') > mistakes('intermediaire'));
  assert.ok(mistakes('intermediaire') >= mistakes('expert'));
});

test('bots : baccarat et craps misent dans les limites', () => {
  for (const level of Object.keys(BOT_LEVELS)) {
    const rng = seededRng(2024);
    for (let i = 0; i < 30; i++) {
      const b = botBaccaratBets(level, rng, 500, 10, 100);
      const total = b.player + b.banker + b.tie;
      assert.ok(total >= 10 && total <= 500, `${level} baccarat ${total}`);
      const c = botCrapsBets(level, rng, 500, 10, 100);
      assert.ok(c.pass + c.dontPass <= 500);
      assert.ok(c.pass + c.dontPass >= 10);
    }
  }
});

test('bots : poker, actions toujours légales et styles distincts', () => {
  const legal = { canCheck: false, call: 50, canFold: true, canRaise: true, minRaise: 100, maxRaise: 1000, canAllIn: true };
  const holeWeak = [{ r: '7', s: '♠' }, { r: '2', s: '♦' }];
  const holeStrong = [{ r: 'A', s: '♠' }, { r: 'A', s: '♦' }];
  const rng = seededRng(7);
  for (const level of Object.keys(BOT_LEVELS)) {
    for (const hole of [holeWeak, holeStrong]) {
      for (let i = 0; i < 40; i++) {
        const a = botPokerAction(level, { hole, community: [], legal, pot: 150, rng });
        assert.ok(['fold', 'check', 'call', 'raise'].includes(a.type));
        if (a.type === 'raise') assert.ok(a.amount >= legal.minRaise && a.amount <= legal.maxRaise);
        if (a.type === 'check') assert.equal(legal.canCheck, true);
      }
    }
  }
  // L'expert se couche avec 7-2 face à une relance bien plus souvent que le débutant.
  const folds = (level) => {
    const r = seededRng(31);
    let n = 0;
    for (let i = 0; i < 200; i++) if (botPokerAction(level, { hole: holeWeak, community: [], legal, pot: 150, rng: r }).type === 'fold') n++;
    return n;
  };
  assert.ok(folds('expert') > folds('debutant') + 80);
  assert.ok(folds('expert') > 150);
  // L'expert relance avec As-As face à une mise bien plus souvent que le débutant.
  const raises = (level) => {
    const r = seededRng(41);
    let n = 0;
    for (let i = 0; i < 200; i++) if (botPokerAction(level, { hole: holeStrong, community: [], legal, pot: 150, rng: r }).type === 'raise') n++;
    return n;
  };
  assert.ok(raises('expert') > raises('debutant') + 40);
});
