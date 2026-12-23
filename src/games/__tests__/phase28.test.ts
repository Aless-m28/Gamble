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
import {
  CASINO_DAY_MS,
  DEALER_NOD_SECONDS,
  darknessAt,
  dayMomentAt,
  dealerNodPose,
  dealerReactionFor,
  lifeFromDarkness,
} from '../phase28/dayNight';
import { nearSlotsFor, soundscapeFor, soundscapePeriod, winTierFor } from '../../audio/phase28/soundscape';
import { AudioEngine } from '../../audio/AudioEngine';
import { buildLoadProfile, formatLoadProfile } from '../../game/perf/loadProfile';
import { promptChanged, reusePrompt } from '../../game/phase28/promptCache';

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
    const game = readFileSync('src/game/Game.ts', 'utf8') + readFileSync('src/game/GameBase.ts', 'utf8');
    expect(game).toContain('focusTableById(tableId: string)');
  });
});

describe('Phase 28 — La vie du casino (jour/nuit, foule, croupiers)', () => {
  it('cycle jour/nuit de 6 minutes : plein jour à midi, nuit à minuit, transitions douces', () => {
    expect(CASINO_DAY_MS).toBe(360000);
    const base = 1_700_000_000_000 - (1_700_000_000_000 % CASINO_DAY_MS);
    const atHour = (h: number) => base + (h / 24) * CASINO_DAY_MS;
    expect(darknessAt(atHour(12))).toBe(0);
    expect(darknessAt(atHour(0))).toBe(1);
    expect(darknessAt(atHour(6.5))).toBeGreaterThan(0);
    expect(darknessAt(atHour(6.5))).toBeLessThan(1);
    expect(dayMomentAt(atHour(10)).phase).toBe('day');
    expect(dayMomentAt(atHour(23)).phase).toBe('night');
    expect(dayMomentAt(atHour(19)).phase).toBe('dusk');
    const day = dayMomentAt(atHour(10));
    const night = dayMomentAt(atHour(23));
    expect(night.lightGain).toBeGreaterThan(day.lightGain);
    expect(night.crowd).toBeGreaterThan(day.crowd);
    expect(dayMomentAt(atHour(13)).darkness).toBe(0);
    expect(dayMomentAt(atHour(23)).darkness).toBe(1);
  });

  it('l’affluence suit la nuit et reste bornée', () => {
    expect(lifeFromDarkness(0)).toEqual({ lightGain: 1, crowd: 0.55 });
    expect(lifeFromDarkness(1)).toEqual({ lightGain: 1.35, crowd: 1 });
    expect(lifeFromDarkness(5).crowd).toBe(1);
    expect(lifeFromDarkness(-2).crowd).toBe(0.55);
  });

  it('croupiers : acquiescement selon la main, fini après 0,9 s', () => {
    expect(dealerReactionFor('win')).toBe('nod-win');
    expect(dealerReactionFor('lose')).toBe('nod-lose');
    expect(dealerReactionFor('push')).toBe('neutral');
    expect(DEALER_NOD_SECONDS).toBe(0.9);
    const mid = dealerNodPose('win', 0.2);
    expect(Math.abs(mid.pitch)).toBeGreaterThan(0);
    expect(dealerNodPose('win', 1)).toEqual({ pitch: 0, yaw: 0 });
    expect(dealerNodPose('lose', -1)).toEqual({ pitch: 0, yaw: 0 });
  });

  it('foule : variantes Blender et marcheurs supplémentaires présents, rendu 3D branché', () => {
    const npc = readFileSync('src/three/models/Npc.ts', 'utf8');
    expect(npc).toContain('setCrowd(factor: number)');
    expect(npc).toContain('nodDealers(kind:');
    expect(npc).toContain('applyCrowdVisibility');
    const defs = readFileSync('src/three/scenes/rooms/npcDefs.ts', 'utf8');
    const crowdWalkers = defs.match(/crowd: true/g) ?? [];
    expect(crowdWalkers.length).toBeGreaterThanOrEqual(4);
    expect(defs).toContain("variant: 5");
    expect(defs).toContain("variant: 6");
    const hall = readFileSync('src/three/scenes/HallScene.ts', 'utf8');
    expect(hall).toContain('setDayNight');
    expect(hall).toContain('nodDealers');
    expect(hall).toContain('nightFactor');
    const game = readFileSync('src/game/Game.ts', 'utf8') + readFileSync('src/game/GameBase.ts', 'utf8');
    expect(game).toContain('dayMomentAt(Date.now())');
    expect(game).toContain('this.hall.nodDealers');
    const badge = readFileSync('src/ui/phase28/DayNightBadge.tsx', 'utf8');
    expect(badge).toContain('dayMomentAt(Date.now())');
  });
});

describe('Phase 28 — Ambiance sonore par salle', () => {
  it('lits par salle : nappe, brouhaha selon la foule, machines proches, cloches de gains', () => {
    const quiet = soundscapeFor({ room: 'hall', crowd: 0.3 });
    const busy = soundscapeFor({ room: 'hall', crowd: 1 });
    expect(busy.crowd).toBeGreaterThan(quiet.crowd);
    const slots = soundscapeFor({ room: 'slots', crowd: 0.8 });
    const roulette = soundscapeFor({ room: 'roulette', crowd: 0.8 });
    expect(slots.slots).toBe(0.8);
    expect(roulette.slots).toBe(0);
    expect(slots.wins).toBeGreaterThan(roulette.wins);
    expect(roulette.bed).toBeGreaterThan(0);
    expect(soundscapeFor({ room: 'hall', crowd: 5 }).crowd).toBeLessThanOrEqual(1);
    expect(soundscapeFor({ room: 'inconnue', crowd: -3 }).crowd).toBeGreaterThanOrEqual(0);
  });

  it('machines proches : bornées 0..12 et périodes d’événements plus courtes si foule', () => {
    expect(nearSlotsFor('slots')).toBe(12);
    expect(nearSlotsFor('slots', 99)).toBe(12);
    expect(nearSlotsFor('roulette')).toBe(0);
    const calme = soundscapePeriod(soundscapeFor({ room: 'hall', crowd: 0.2 }));
    const foule = soundscapePeriod(soundscapeFor({ room: 'hall', crowd: 1 }));
    expect(foule.crowdEvery).toBeLessThan(calme.crowdEvery);
    expect(soundscapePeriod(soundscapeFor({ room: 'roulette' })).slotsEvery).toBeGreaterThan(50);
  });

  it('gains : petit gain, gros lot, jackpot, rien sans gain', () => {
    expect(winTierFor(0)).toBeNull();
    expect(winTierFor(-10)).toBeNull();
    expect(winTierFor(15)).toBe('small');
    expect(winTierFor(250)).toBe('big');
    expect(winTierFor(4999)).toBe('big');
    expect(winTierFor(5000)).toBe('jackpot');
    expect(winTierFor(Number.NaN)).toBeNull();
  });

  it('aucun son ne démarre avant le geste utilisateur (audio non débloqué)', () => {
    const engine = new AudioEngine(false);
    engine.setSoundscape({ crowd: 1, nearSlots: 12 });
    engine.setAmbience('slots');
    expect(engine.playingAmbience).toBeNull();
    const mix = engine.soundscapeMix();
    expect(mix.room).toBe('slots');
    expect(mix.slots).toBe(0.8);
    engine.winTier(6000);
    engine.stopAmbience();
  });

  it('le moteur et Game branchent le mixage et respectent les réglages de volume', () => {
    const engineSrc = readFileSync('src/audio/AudioEngine.ts', 'utf8');
    expect(engineSrc).toContain('setSoundscape(input:');
    expect(engineSrc).toContain('winTier(amount: number)');
    expect(engineSrc).toContain('this.ambienceGain');
    expect(engineSrc).toContain('soundscapeFor({ room, crowd: this.crowdLevel, nearSlots: this.nearSlots })');
    const game = readFileSync('src/game/Game.ts', 'utf8') + readFileSync('src/game/GameBase.ts', 'utf8');
    expect(game).toContain('audio.setSoundscape({ crowd: moment.crowd');
    expect(game).toContain('audio.winTier(state.banner.net)');
    const settings = readFileSync('src/audio/settings.ts', 'utf8');
    expect(settings).toContain("'ambience'");
  });
});

describe('Phase 28 — Optimisation et profil de chargement', () => {
  it('profil de chargement : agrège les temps de scène et la salle la plus lente', () => {
    const p = buildLoadProfile(
      { domContentLoaded: 412.6, loadEvent: 980.2 },
      { shellMs: 12.4, roomsMs: { hall: 8.1, slots: 31.7, astral: 14.2 }, finalizeMs: 6.9, totalMs: 73.3 },
    );
    expect(p.domContentLoadedMs).toBe(413);
    expect(p.loadEventMs).toBe(980);
    expect(p.roomsMsTotal).toBe(54);
    expect(p.slowestRoom).toEqual({ id: 'slots', ms: 32 });
    expect(p.buildTotalMs).toBe(73);
    expect(formatLoadProfile(p)).toContain('Chargement : DOM 413 ms');
    expect(formatLoadProfile(p)).toContain('slots 32 ms');
    expect(formatLoadProfile(null)).toContain('en cours');
    const empty = buildLoadProfile({ domContentLoaded: 0, loadEvent: null }, null);
    expect(empty.slowestRoom).toBeNull();
  });

  it('cache de prompt : réutilise le même objet tant que la cible ne change pas', () => {
    const a = reusePrompt(null, 'rl-1', 'Table de roulette', undefined);
    expect(a).toEqual({ id: 'rl-1', label: 'Table de roulette' });
    const b = reusePrompt(a, 'rl-1', 'Table de roulette', undefined);
    expect(b).toBe(a);
    expect(promptChanged(a, b)).toBe(false);
    const c = reusePrompt(b, 'bj-1', 'Table de blackjack');
    expect(c).not.toBe(b);
    expect(promptChanged(b, c)).toBe(true);
    expect(reusePrompt(c, null)).toBeNull();
    expect(promptChanged(c, null)).toBe(true);
    const m = reusePrompt(null, 'slot-1', 'Jouer', 'slot-1');
    expect(m).toEqual({ id: 'slot-1', label: 'Jouer', machineId: 'slot-1' });
  });

  it('réduction des allocations chaudes et du champ de vision du couloir', () => {
    const game = readFileSync('src/game/Game.ts', 'utf8') + readFileSync('src/game/GameBase.ts', 'utf8');
    expect(game).toContain('this.promptFrame & 1');
    expect(game).toContain('reusePrompt(this.lastPrompt');
    expect(game).toContain('promptChanged(this.lastPrompt, next)');
    expect(game).not.toContain('store.setPrompt(target ?');
    expect(game).toContain('perf.setBuildTimings(t);');
    const hall = readFileSync('src/three/scenes/HallScene.ts', 'utf8');
    expect(hall).toContain('const CORRIDOR_VIEW_RANGE = 9;');
    const perf = readFileSync('src/game/perf/perfMonitor.ts', 'utf8');
    expect(perf).toContain('setBuildTimings(timings: BuildTimings)');
    const overlay = readFileSync('src/ui/PerfOverlay.tsx', 'utf8');
    expect(overlay).toContain('formatLoadProfile(snap.loadProfile)');
  });
});
