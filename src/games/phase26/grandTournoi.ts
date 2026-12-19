import type { Rng } from '../../slots/rng';
import {
  createBlackjackShoe,
  declineInsurance,
  handValue,
  playDealer,
  playerHit,
  playerStand,
  startBlackjackRound,
} from '../blackjack';
import { dateKey, dayNumber } from '../challenges';

/**
 * Phase 26 — Le Grand Tournoi quotidien (données pures, testables).
 * Gratuit, une inscription par jour calendaire. Le jeu tourne chaque jour
 * entre blackjack, roulette et sic bo. 15 adversaires IA aux profils variés,
 * 3 manches, tapis de départ égal (1 000 jetons), mises qui montent
 * (50, 100, 200), élimination à zéro jeton, classement en direct et
 * récompenses en RC pour les 5 premiers.
 */
export type GrandGame = 'blackjack' | 'roulette' | 'sicbo';
export type BotProfile = 'prudent' | 'agressif' | 'mathematique' | 'bluffeur';
export type GrandChoice = 'auto' | 'rouge' | 'noir' | 'petit' | 'grand';

export const GRAND_ROUNDS = 3;
export const GRAND_START_STACK = 1000;
export const GRAND_BETS = [50, 100, 200] as const;
export const GRAND_PRIZES = [1200, 700, 450, 300, 200] as const;
export const GRAND_OPPONENTS = 15;

export const GRAND_GAME_INFO: Record<GrandGame, { fr: string; en: string; icon: string; accent: string }> = {
  blackjack: { fr: 'Blackjack', en: 'Blackjack', icon: '🃏', accent: '#2fbf71' },
  roulette: { fr: 'Roulette européenne', en: 'European roulette', icon: '🔴', accent: '#e0362f' },
  sicbo: { fr: 'Sic Bo', en: 'Sic Bo', icon: '🎲', accent: '#19b8c9' },
};

export const BOT_PROFILE_LABELS: Record<BotProfile, { fr: string; en: string; icon: string }> = {
  prudent: { fr: 'Prudent', en: 'Cautious', icon: '🛡️' },
  agressif: { fr: 'Agressif', en: 'Aggressive', icon: '🔥' },
  mathematique: { fr: 'Mathématicien', en: 'Mathematician', icon: '🧮' },
  bluffeur: { fr: 'Bluffeur', en: 'Bluffer', icon: '🎭' },
};

const BOT_NAMES: readonly string[] = [
  'Léa la Rapide', 'Marco Slots', 'Nina Jackpot', 'Gaspard Chance', 'Zoé Rouleaux',
  'Comtesse Vera', 'Dorian Bluff', 'Prof. Ada', 'Bruno Tonnerre', 'Luna Vif-Argent',
  'Sacha Prudent', 'Élise Martingale', 'Rachid Pile ou Face', 'Maud Sang-Froid', 'Victor Banque',
];

export interface GrandBot {
  id: string;
  name: string;
  profile: BotProfile;
}

export const GRAND_BOTS: readonly GrandBot[] = BOT_NAMES.map((name, i) => ({
  id: `bot-${i + 1}`,
  name,
  profile: (['prudent', 'agressif', 'mathematique', 'bluffeur'] as const)[i % 4]!,
}));

/** Jeu du jour : rotation déterministe blackjack → roulette → sic bo. */
export function grandGameForDay(at: number): GrandGame {
  const order: GrandGame[] = ['blackjack', 'roulette', 'sicbo'];
  const idx = ((dayNumber(at) % order.length) + order.length) % order.length;
  return order[idx]!;
}

/** Prochain tournoi : minuit local suivant. */
export function nextGrandTournoiAt(at: number): number {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0).getTime();
}

export function msUntilNextGrandTournoi(at: number): number {
  return Math.max(0, nextGrandTournoiAt(at) - at);
}

export function grandDayKey(at: number): string {
  return dateKey(at);
}

export function formatGrandResultDate(at: number, lang: 'fr' | 'en' = 'fr'): string {
  try {
    return new Date(at).toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '—';
  }
}

export interface GrandEntrant {
  id: string;
  name: string;
  isPlayer: boolean;
  profile: BotProfile | null;
  stack: number;
  eliminated: boolean;
  lastDelta: number;
  lastResult: string;
}

export interface GrandStanding extends GrandEntrant {
  rank: number;
  prize: number;
}

export function prizeForGrandRank(rank: number): number {
  if (!Number.isInteger(rank) || rank < 1) return 0;
  return GRAND_PRIZES[rank - 1] ?? 0;
}

/** Classe les 16 participants : survivants par tapis décroissant, puis éliminés. */
export function rankGrandEntrants(entrants: readonly GrandEntrant[]): GrandStanding[] {
  const rows = [...entrants].sort((a, b) => {
    if (!!a.eliminated !== !!b.eliminated) return a.eliminated ? 1 : -1;
    if (b.stack !== a.stack) return b.stack - a.stack;
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return rows.map((e, i) => ({ ...e, rank: i + 1, prize: prizeForGrandRank(i + 1) }));
}

export function makeGrandEntrants(): GrandEntrant[] {
  return [
    { id: 'player', name: 'Vous', isPlayer: true, profile: null, stack: GRAND_START_STACK, eliminated: false, lastDelta: 0, lastResult: '' },
    ...GRAND_BOTS.map((b) => ({
      id: b.id, name: b.name, isPlayer: false, profile: b.profile,
      stack: GRAND_START_STACK, eliminated: false, lastDelta: 0, lastResult: '',
    })),
  ];
}

export interface GrandResult {
  game: GrandGame;
  day: string;
  rank: number;
  prize: number;
  stack: number;
  standings: GrandStanding[];
  at: number;
}

export interface GrandActive {
  game: GrandGame;
  day: string;
  startedAt: number;
  round: number;
  phase: 'bet' | 'finished';
  minBet: number;
  bet: number;
  choice: GrandChoice;
  entrants: GrandEntrant[];
  lastSummary: string;
  /** Résumé de chaque manche jouée (3 lignes maximum). */
  roundLog: string[];
  result: GrandResult | null;
}

export interface GrandPersisted {
  lastDay: string | null;
  bestRank: number | null;
  played: number;
  history: GrandResult[];
}

export function defaultGrandPersisted(): GrandPersisted {
  return { lastDay: null, bestRank: null, played: 0, history: [] };
}

export function sanitizeGrandPersisted(raw: unknown): GrandPersisted {
  const base = defaultGrandPersisted();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const history: GrandResult[] = [];
  if (Array.isArray(d.history)) {
    for (const item of d.history) {
      if (!item || typeof item !== 'object') continue;
      const h = item as Record<string, unknown>;
      const game: GrandGame = h.game === 'roulette' || h.game === 'sicbo' || h.game === 'blackjack' ? h.game : 'blackjack';
      const standings: GrandStanding[] = Array.isArray(h.standings)
        ? (h.standings as Array<Record<string, unknown>>).filter((s) => s && typeof s === 'object').map((s, i) => ({
          id: typeof s.id === 'string' ? s.id : `s-${i}`,
          name: typeof s.name === 'string' ? s.name : 'IA',
          isPlayer: s.isPlayer === true,
          profile: s.profile === 'prudent' || s.profile === 'agressif' || s.profile === 'mathematique' || s.profile === 'bluffeur' ? s.profile : null,
          stack: int(s.stack),
          eliminated: s.eliminated === true,
          lastDelta: typeof s.lastDelta === 'number' && Number.isFinite(s.lastDelta) ? Math.round(s.lastDelta) : 0,
          lastResult: typeof s.lastResult === 'string' ? s.lastResult : '',
          rank: int(s.rank) || i + 1,
          prize: int(s.prize),
        }))
        : [];
      history.push({
        game,
        day: typeof h.day === 'string' ? h.day : '',
        rank: int(h.rank) || 16,
        prize: int(h.prize),
        stack: int(h.stack),
        standings,
        at: int(h.at),
      });
      if (history.length >= 10) break;
    }
  }
  return {
    lastDay: typeof d.lastDay === 'string' ? d.lastDay : null,
    bestRank: typeof d.bestRank === 'number' && Number.isFinite(d.bestRank) && d.bestRank >= 1 ? Math.floor(d.bestRank) : null,
    played: int(d.played),
    history,
  };
}

export function canEnterGrandTournoi(persisted: GrandPersisted, now: number): boolean {
  return persisted.lastDay !== grandDayKey(now);
}

export function defaultBetForRound(round: number, stack: number): number {
  const min = GRAND_BETS[Math.min(GRAND_BETS.length - 1, Math.max(0, round - 1))] ?? GRAND_BETS[0];
  return Math.max(0, Math.min(Math.max(0, Math.floor(stack)), min));
}

export function startGrandTournoi(now: number, rng: Rng): GrandActive {
  void rng;
  return {
    game: grandGameForDay(now),
    day: grandDayKey(now),
    startedAt: now,
    round: 1,
    phase: 'bet',
    minBet: GRAND_BETS[0],
    bet: GRAND_BETS[0],
    choice: 'auto',
    entrants: makeGrandEntrants(),
    lastSummary: '',
    roundLog: [],
    result: null,
  };
}

export function clampGrandBet(active: Pick<GrandActive, 'minBet'>, stack: number, bet: number): number {
  const max = Math.max(0, Math.floor(stack));
  if (max <= 0) return 0;
  const rounded = Math.round(Number.isFinite(bet) ? bet : active.minBet);
  return Math.max(Math.min(active.minBet, max), Math.min(max, rounded));
}

function redNumbers(): Set<number> {
  return new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
}

export interface PlayerOutcome {
  delta: number;
  returned: number;
  label: string;
}

/** Joue la main du joueur pour une manche (règles réelles du jeu du jour). */
export function playPlayerRound(game: GrandGame, bet: number, choice: GrandChoice, rng: Rng): PlayerOutcome {
  const stake = Math.max(0, Math.round(bet));
  if (stake <= 0) return { delta: 0, returned: 0, label: 'Mise nulle' };
  if (game === 'blackjack') {
    const shoe = createBlackjackShoe(rng);
    let round = startBlackjackRound(shoe, stake, rng);
    if (round.phase === 'insurance') round = declineInsurance(round);
    let guard = 0;
    while (round.phase === 'player' && guard < 20) {
      const hand = round.hands[round.active];
      if (!hand) break;
      if (handValue(hand.cards).total < 17) round = playerHit(round, rng);
      else round = playerStand(round);
      guard += 1;
    }
    if (round.phase === 'dealer') round = playDealer(round, rng);
    const hand = round.hands[0];
    const returned = hand?.returned ?? 0;
    const res = hand?.result;
    const label = res === 'blackjack' ? 'Blackjack' : res === 'win' ? 'Gain' : res === 'push' ? 'Égalité' : 'Perte';
    return { delta: returned - stake, returned, label: `${label} (${returned - stake >= 0 ? '+' : ''}${returned - stake})` };
  }
  if (game === 'roulette') {
    const n = Math.floor(rng() * 37);
    const red = redNumbers().has(n);
    const wantRed = choice === 'rouge' || choice !== 'noir';
    const win = n !== 0 && (wantRed ? red : !red);
    const returned = win ? stake * 2 : 0;
    const label = `Roulette ${n} ${n === 0 ? 'vert' : red ? 'rouge' : 'noir'} · ${win ? 'gagné' : 'perdu'}`;
    return { delta: returned - stake, returned, label: `${label} (${returned - stake >= 0 ? '+' : ''}${returned - stake})` };
  }
  const d1 = 1 + Math.floor(rng() * 6);
  const d2 = 1 + Math.floor(rng() * 6);
  const d3 = 1 + Math.floor(rng() * 6);
  const total = d1 + d2 + d3;
  const triple = d1 === d2 && d2 === d3;
  const wantSmall = choice === 'petit' || choice !== 'grand';
  const win = !triple && (wantSmall ? total >= 4 && total <= 10 : total >= 11 && total <= 17);
  const returned = win ? stake * 2 : 0;
  const label = `Sic Bo ${d1}+${d2}+${d3}=${total}${triple ? ' (brelan)' : ''} · ${win ? 'gagné' : 'perdu'}`;
  return { delta: returned - stake, returned, label: `${label} (${returned - stake >= 0 ? '+' : ''}${returned - stake})` };
}

function botBet(profile: BotProfile, minBet: number, stack: number, rng: Rng): number {
  const max = Math.max(0, Math.floor(stack));
  const base = Math.min(minBet, max);
  if (base <= 0) return 0;
  if (profile === 'agressif') return Math.min(max, base * 2);
  if (profile === 'bluffeur') return rng() < 0.5 ? Math.min(max, base * 2) : base;
  return base;
}

function botWinChance(game: GrandGame, profile: BotProfile): number {
  const base = game === 'blackjack' ? 0.46 : 18 / 37;
  const bonus = profile === 'mathematique' ? 0.04 : profile === 'agressif' ? 0.015 : 0;
  return Math.min(0.55, base + bonus);
}

function playBotRound(game: GrandGame, entrant: GrandEntrant, minBet: number, rng: Rng): GrandEntrant {
  if (entrant.eliminated || entrant.stack <= 0) return { ...entrant, eliminated: true, lastDelta: 0, lastResult: 'Éliminé' };
  const profile = entrant.profile ?? 'prudent';
  const bet = botBet(profile, minBet, entrant.stack, rng);
  if (bet <= 0) return { ...entrant, eliminated: true, lastDelta: 0, lastResult: 'Éliminé' };
  const p = botWinChance(game, profile);
  const roll = rng();
  let delta: number;
  let label: string;
  if (game === 'blackjack') {
    if (roll < p) { delta = bet; label = 'Gain'; }
    else if (roll < p + 0.09) { delta = 0; label = 'Égalité'; }
    else { delta = -bet; label = 'Perte'; }
  } else if (roll < p) {
    delta = bet;
    label = 'Gain';
  } else {
    delta = -bet;
    label = 'Perte';
  }
  const stack = Math.max(0, entrant.stack + delta);
  return {
    ...entrant,
    stack,
    eliminated: stack <= 0,
    lastDelta: delta,
    lastResult: label,
  };
}

export interface GrandAdvance {
  active: GrandActive;
  /** Résultat final si le tournoi se termine pendant cette manche. */
  result: GrandResult | null;
}

function finishGrand(active: GrandActive, now: number): { active: GrandActive; result: GrandResult } {
  const standings = rankGrandEntrants(active.entrants);
  const me = standings.find((s) => s.isPlayer) ?? standings[standings.length - 1]!;
  const result: GrandResult = {
    game: active.game,
    day: active.day,
    rank: me.rank,
    prize: me.prize,
    stack: me.stack,
    standings,
    at: now,
  };
  return {
    active: { ...active, phase: 'finished', entrants: standings.map(({ rank: _r, prize: _p, ...e }) => e), result },
    result,
  };
}

/** Simule les manches restantes pour les IA seules (quand le joueur est éliminé). */
function finishBotsOnly(activeIn: GrandActive, rng: Rng, now: number): GrandAdvance {
  let active = activeIn;
  while (active.round <= GRAND_ROUNDS) {
    const minBet = GRAND_BETS[Math.min(GRAND_BETS.length - 1, active.round - 1)] ?? GRAND_BETS[0];
    const entrants = active.entrants.map((e) => (e.isPlayer ? e : playBotRound(active.game, e, minBet, rng)));
    active = { ...active, entrants, round: active.round + 1, minBet };
  }
  const done = finishGrand(active, now);
  return { active: done.active, result: done.result };
}

/** Joue la manche en cours (mise + choix du joueur), fait jouer les 15 IA et avance. */
export function playGrandRound(activeIn: GrandActive, now: number, rng: Rng): GrandAdvance {
  if (activeIn.phase !== 'bet' || activeIn.round > GRAND_ROUNDS) return { active: activeIn, result: null };
  const me = activeIn.entrants.find((e) => e.isPlayer)!;
  const bet = clampGrandBet(activeIn, me.stack, activeIn.bet);
  if (bet <= 0 || me.eliminated || me.stack <= 0) {
    const eliminated = activeIn.entrants.map((e) => (e.isPlayer ? { ...e, stack: 0, eliminated: true, lastResult: 'Éliminé' } : e));
    return finishBotsOnly({ ...activeIn, entrants: eliminated, bet: 0 }, rng, now);
  }
  const choice: GrandChoice = activeIn.game === 'roulette'
    ? (activeIn.choice === 'noir' ? 'noir' : 'rouge')
    : activeIn.game === 'sicbo'
      ? (activeIn.choice === 'grand' ? 'grand' : 'petit')
      : 'auto';
  const outcome = playPlayerRound(activeIn.game, bet, choice, rng);
  const minBet = GRAND_BETS[Math.min(GRAND_BETS.length - 1, activeIn.round - 1)] ?? GRAND_BETS[0];
  const entrants = activeIn.entrants.map((e) => {
    if (e.isPlayer) {
      const stack = Math.max(0, e.stack + outcome.delta);
      return { ...e, stack, eliminated: stack <= 0, lastDelta: outcome.delta, lastResult: outcome.label };
    }
    return playBotRound(activeIn.game, e, minBet, rng);
  });
  const roundLabel = `Manche ${activeIn.round} · ${GRAND_GAME_INFO[activeIn.game].fr} · mise ${bet} · ${outcome.label}`;
  const roundLog = [...activeIn.roundLog, roundLabel];
  const nextRound = activeIn.round + 1;
  const playerOut = entrants.find((e) => e.isPlayer)!;
  const nextMin = GRAND_BETS[Math.min(GRAND_BETS.length - 1, nextRound - 1)] ?? GRAND_BETS[0];
  const active: GrandActive = {
    ...activeIn,
    entrants,
    round: nextRound,
    minBet: nextMin,
    bet: defaultBetForRound(nextRound, playerOut.stack),
    lastSummary: roundLabel,
    roundLog,
    choice: activeIn.game === 'blackjack' ? 'auto' : activeIn.game === 'roulette' ? 'rouge' : 'petit',
  };
  if (playerOut.eliminated || playerOut.stack <= 0) {
    return finishBotsOnly(active, rng, now);
  }
  if (nextRound > GRAND_ROUNDS) {
    const done = finishGrand(active, now);
    return { active: done.active, result: done.result };
  }
  return { active, result: null };
}
