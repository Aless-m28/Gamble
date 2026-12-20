import { describe, expect, it } from 'vitest';
// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import {
  HOLDEM4_BOTS,
  HOLDEM4_SEATS,
  applyBotAction,
  applyHumanAction,
  botDecision,
  chipsToRc,
  defaultHoldem4Session,
  handHistoryRecap,
  holdem4Blinds,
  rcToChips,
  startHoldem4Hand,
  tutorialStepFor,
} from '../phase28/holdem4';
import { legalActions, type PokerHand } from '../poker';

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function playWithChecks(session = defaultHoldem4Session(), rng = seeded(7)) {
  const out = startHoldem4Hand(session, rng);
  expect(out).not.toBeNull();
  let hand = out!.hand;
  const cur = out!.session;
  const seenStreets = new Set<string>();
  for (let guard = 0; guard < 80 && hand.phase === 'betting'; guard++) {
    seenStreets.add(hand.street);
    if (hand.toAct === 0) {
      const legal = legalActions(hand, 0);
      hand = applyHumanAction(hand, legal.canCheck ? { type: 'check' } : { type: 'call' });
    } else {
      hand = applyBotAction(hand, hand.toAct, rng);
    }
  }
  return { hand, session: cur, seenStreets };
}

describe('Phase 28 — Hold’em 4-max', () => {
  it('4 sièges : le joueur et 3 adversaires IA', () => {
    expect(HOLDEM4_SEATS).toBe(4);
    expect(HOLDEM4_BOTS).toHaveLength(3);
    expect(new Set(HOLDEM4_BOTS.map((b) => b.style)).size).toBe(3);
    const hand = startHoldem4Hand(defaultHoldem4Session(), seeded(3))!.hand;
    expect(hand.players).toHaveLength(4);
    expect(hand.players.every((p) => p.cards.length === 2)).toBe(true);
  });

  it('joue une main complète : préflop, flop, turn, river puis abattage', () => {
    const { hand, seenStreets } = playWithChecks();
    expect(hand.phase).toBe('complete');
    expect(seenStreets.has('preflop')).toBe(true);
    expect(hand.community.length).toBeGreaterThanOrEqual(3);
    expect(hand.outcome).toBeTruthy();
    const totalWon = Object.values(hand.outcome?.winnings ?? {}).reduce((a, b) => a + b, 0);
    expect(totalWon).toBeGreaterThan(0);
  });

  it('les blindes montent par palier sans jamais revenir en arrière', () => {
    expect(holdem4Blinds(0)).toEqual({ smallBlind: 10, bigBlind: 20 });
    expect(holdem4Blinds(1).bigBlind).toBe(40);
    expect(holdem4Blinds(2).bigBlind).toBe(80);
  });

  it('tapis court et all-in restent légaux et bornés au tapis', () => {
    const s = defaultHoldem4Session();
    s.stacks = [250, 1000, 60, 1000];
    const out = startHoldem4Hand(s, seeded(11))!;
    let hand: PokerHand = out.hand;
    for (let i = 0; i < 10 && hand.phase === 'betting'; i++) {
      if (hand.toAct !== 0) break;
      const legal = legalActions(hand, 0);
      hand = applyHumanAction(hand, legal.canAllIn ? { type: 'allin' } : legal.canCheck ? { type: 'check' } : { type: 'call' });
    }
    if (hand.phase === 'betting') {
      for (let guard = 0; guard < 100 && hand.phase === 'betting'; guard++) {
        if (hand.toAct === 0) {
          const legal = legalActions(hand, 0);
          hand = applyHumanAction(hand, legal.canCheck ? { type: 'check' } : { type: 'call' });
        } else hand = applyBotAction(hand, hand.toAct, seeded(5 + guard));
      }
    }
    expect(hand.phase).toBe('complete');
    for (const p of hand.players) expect(p.stack).toBeGreaterThanOrEqual(0);
  });

  it('les bots ne voient pas les cartes adverses (décision identique si on change les autres cartes)', () => {
    const base = startHoldem4Hand(defaultHoldem4Session(), seeded(21))!.hand;
    // Force le tour d'un bot.
    let hand: PokerHand = base;
    for (let guard = 0; guard < 20 && hand.phase === 'betting' && hand.toAct === 0; guard++) {
      const legal = legalActions(hand, 0);
      hand = applyHumanAction(hand, legal.canCheck ? { type: 'check' } : { type: 'call' });
    }
    if (hand.phase !== 'betting' || hand.toAct === 0) return;
    const seat = hand.toAct;
    const a = botDecision(hand, seat, seeded(99));
    // Copie avec des cartes privées adverses différentes (même état public).
    const clone: PokerHand = {
      ...hand,
      players: hand.players.map((p, i) =>
        i === 0 || i === seat || p.cards.length < 2 ? p : { ...p, cards: [{ ...p.cards[0]!, rank: 'A' }, { ...p.cards[1]!, rank: 'K' }] },
      ),
    };
    const b = botDecision(clone, seat, seeded(99));
    expect(b).toEqual(a);
    expect(legalActions(hand, seat).canCheck || a.type !== 'check').toBe(true);
  });

  it('tutoriel d’une main : étape d’attente puis étapes par rue, sans fuite de cartes adverses', () => {
    expect(tutorialStepFor(null).id).toBe('sit');
    const { hand } = playWithChecks();
    const finale = tutorialStepFor(hand);
    expect(finale.id).toBe('showdown');
    expect(finale.bodyFr).toMatch(/jetons/);
    const fresh = startHoldem4Hand(defaultHoldem4Session(), seeded(31))!.hand;
    const step = tutorialStepFor(fresh);
    expect(['preflop', 'preflop-act']).toContain(step.id);
    expect(step.target).toContain('p28-holdem');
    expect(step.bodyFr.length).toBeGreaterThan(10);
    expect(step.bodyEn.length).toBeGreaterThan(10);
    expect(step.bodyFr).not.toMatch(/As de|Roi de/);
  });

  it('historique de main, conversion jetons ↔ RC et plateau d’achat', () => {
    const { hand } = playWithChecks();
    const line = handHistoryRecap(hand);
    expect(line).toMatch(/^#1 · /);
    expect(line).toContain('tableau');
    expect(chipsToRc(1000)).toBe(500);
    expect(chipsToRc(0)).toBe(0);
    expect(rcToChips(500)).toBe(1000);
  });

  it('la table est branchée dans l’interface avec aide en direct, historique et caméra', () => {
    const src = readFileSync('src/ui/phase28/Holdem4Game.tsx', 'utf8');
    expect(src).toContain('<HelpButton id="holdem"');
    expect(src).toContain('Historique des mains');
    expect(src).toContain('focusTableById(\'pk-1\')');
    expect(src).toContain('bankCredit(rc');
    const hub = readFileSync('src/ui/phase19/Phase19Hub.tsx', 'utf8');
    expect(hub).toContain('<Holdem4Game />');
    const game = readFileSync('src/game/Game.ts', 'utf8');
    expect(game).toContain('focusTableById(tableId: string)');
  });
});
