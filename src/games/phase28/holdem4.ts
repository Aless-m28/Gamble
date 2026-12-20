import type { Rng } from '../../slots/rng';
import {
  applyAction,
  legalActions,
  nextSeat,
  startHand,
  type PokerAction,
  type PokerHand,
  type SeatDef,
} from '../poker';
import { decideBotAction } from '../pokerBots';

/**
 * Phase 28 — Texas Hold'em 4-max : vous contre 3 adversaires IA.
 * Logique pure, réutilise le moteur exact de `poker.ts` (évaluateur 7 cartes,
 * pots secondaires, tapis court, all-in) et l'IA de `pokerBots.ts`.
 * Aucune information cachée n'est donnée aux bots : `botDecision` ne reçoit
 * que la main publique et le siège du bot.
 */

export const HOLDEM4_SEATS = 4;
export const HOLDEM4_BUY_IN_RC = 500;
export const HOLDEM4_START_CHIPS = 1000;
export const HOLDEM4_SMALL_BLIND = 10;
export const HOLDEM4_BIG_BLIND = 20;
/** 2 jetons = 1 RC (achat 500 RC pour 1 000 jetons). */
export const HOLDEM4_CHIPS_PER_RC = 2;

export const HOLDEM4_BOTS: readonly SeatDef[] = [
  { id: 'vera', name: 'Comtesse Vera', style: 'prudent', stack: HOLDEM4_START_CHIPS },
  { id: 'marco', name: 'Marco « Lux »', style: 'agressif', stack: HOLDEM4_START_CHIPS },
  { id: 'dorian', name: 'Dorian Bluff', style: 'bluffeur', stack: HOLDEM4_START_CHIPS },
];

export interface Holdem4Session {
  stacks: number[];
  out: boolean[];
  button: number;
  handNumber: number;
}

export function defaultHoldem4Session(): Holdem4Session {
  return {
    stacks: [HOLDEM4_START_CHIPS, HOLDEM4_START_CHIPS, HOLDEM4_START_CHIPS, HOLDEM4_START_CHIPS],
    out: [false, false, false, false],
    button: HOLDEM4_SEATS - 1,
    handNumber: 0,
  };
}

export function chipsToRc(chips: number): number {
  const c = Math.max(0, Math.floor(Number.isFinite(chips) ? chips : 0));
  return Math.floor(c / HOLDEM4_CHIPS_PER_RC);
}

export function rcToChips(rc: number): number {
  const r = Math.max(0, Math.floor(Number.isFinite(rc) ? rc : 0));
  return r * HOLDEM4_CHIPS_PER_RC;
}

export function holdem4Blinds(level = 0): { smallBlind: number; bigBlind: number } {
  const mult = 2 ** Math.max(0, Math.min(6, Math.floor(level)));
  return { smallBlind: HOLDEM4_SMALL_BLIND * mult, bigBlind: HOLDEM4_BIG_BLIND * mult };
}

function defsFor(stacks: number[], out: boolean[]): SeatDef[] {
  return [
    { id: 'humain', name: 'Vous', style: 'humain', stack: stacks[0] ?? 0, out: !!out[0] },
    ...HOLDEM4_BOTS.map((b, i) => ({
      id: b.id,
      name: b.name,
      style: b.style,
      stack: stacks[i + 1] ?? 0,
      out: !!out[i + 1],
    })),
  ];
}

/** Démarre une main 4-max. Renvoie la main, la session mise à jour et un résumé. */
export function startHoldem4Hand(
  session: Holdem4Session,
  rng: Rng,
): { hand: PokerHand; session: Holdem4Session; history: string } | null {
  const stacks = session.stacks.slice();
  const out = session.out.map((o, i) => !!o || (stacks[i] ?? 0) <= 0);
  const active = stacks.map((_, i) => i).filter((i) => !out[i]);
  if (active.length < 2) return null;
  const seatRefs = stacks.map((stack, index) => ({ index, out: !!out[index] || stack <= 0 }));
  let button = nextSeat(seatRefs, session.button, (p) => !p.out);
  if (button < 0) button = active[0]!;
  const handNumber = session.handNumber + 1;
  const level = Math.floor((handNumber - 1) / 6);
  const blinds = holdem4Blinds(level);
  let hand: PokerHand;
  try {
    hand = startHand(
      defsFor(stacks, out),
      { handNumber, button, smallBlind: blinds.smallBlind, bigBlind: blinds.bigBlind },
      rng,
    );
  } catch {
    return null;
  }
  const nextSession: Holdem4Session = {
    stacks: hand.players.map((p) => p.stack),
    out: hand.players.map((p) => p.out),
    button: hand.button,
    handNumber,
  };
  return { hand, session: nextSession, history: handHistoryRecap(hand) };
}

/** Action d'un adversaire : uniquement main publique + son siège + aléa. */
export function botDecision(hand: PokerHand, seat: number, rng: Rng): PokerAction {
  if (seat <= 0 || seat >= HOLDEM4_SEATS) return { type: 'check' };
  return decideBotAction(hand, seat, rng);
}

/** Applique l'action d'un bot, avec filet de sécurité pour rester légale. */
export function applyBotAction(hand: PokerHand, seat: number, rng: Rng): PokerHand {
  if (hand.phase !== 'betting' || hand.toAct !== seat || seat <= 0) return hand;
  const action = botDecision(hand, seat, rng);
  let next = applyAction(hand, seat, action);
  if (next === hand) {
    const legal = legalActions(hand, seat);
    next = applyAction(hand, seat, legal.canCheck ? { type: 'check' } : { type: 'fold' });
  }
  return next;
}

/** Action du joueur humain (siège 0). */
export function applyHumanAction(hand: PokerHand, action: PokerAction): PokerHand {
  if (hand.phase !== 'betting' || hand.toAct !== 0) return hand;
  return applyAction(hand, 0, action);
}

/** Résumé court d'une main pour l'historique (Résultat, tableau, gain). */
export function handHistoryRecap(hand: PokerHand): string {
  const board = hand.community.map((c) => `${c.rank}${c.suit}`).join(' ') || '—';
  const winnings = hand.outcome?.winnings ?? {};
  const winner = Object.keys(winnings)
    .map((k) => {
      const i = Number(k);
      return { w: winnings[i] ?? 0, name: hand.players[i]?.name ?? `Siège ${i + 1}` };
    })
    .filter((x) => x.w > 0)
    .map((x) => `${x.name} +${x.w}`)
    .join(', ');
  const net = (winnings[0] ?? 0) - (hand.players[0]?.totalBet ?? 0);
  const result = hand.outcome ? (net >= 0 ? `Vous +${net}` : `Vous ${net}`) : 'Main en cours';
  return `#${hand.handNumber} · ${hand.street} · tableau ${board} · ${result}${winner ? ` · ${winner}` : ''}`;
}

export interface TutorialStep {
  id: string;
  titleFr: string;
  titleEn: string;
  bodyFr: string;
  bodyEn: string;
  target: string;
}

/**
 * Tutoriel d'une seule main : une étape par moment clé, tant que la main est
 * en cours (préflop, flop, tour, rivière) puis l'abattage.
 */
export function tutorialStepFor(hand: PokerHand | null): TutorialStep {
  if (!hand) {
    return {
      id: 'sit',
      titleFr: 'Une main guidée',
      titleEn: 'One guided hand',
      bodyFr: 'Asseyez-vous : le tutoriel vous suit pendant toute la main, du préflop à l’abattage.',
      bodyEn: 'Sit down: the tutorial follows you through the whole hand, from preflop to showdown.',
      target: '.p28-holdem__start',
    };
  }
  if (hand.phase === 'complete') {
    const net = (hand.outcome?.winnings[0] ?? 0) - (hand.players[0]?.totalBet ?? 0);
    return {
      id: 'showdown',
      titleFr: 'Abattage et gains',
      titleEn: 'Showdown and winnings',
      bodyFr: net >= 0
        ? `Main terminée : +${net} jetons pour vous (${chipsToRc(Math.max(0, net))} RC à l’encaissement).`
        : `Main terminée : ${net} jetons. Les jetons restent sur votre tapis pour la main suivante.`,
      bodyEn: net >= 0
        ? `Hand over: +${net} chips for you (${chipsToRc(Math.max(0, net))} RC at cash-out).`
        : `Hand over: ${net} chips. Chips stay on your stack for the next hand.`,
      target: '.p28-holdem__banner',
    };
  }
  if (hand.street === 'preflop') {
    if (hand.toAct === 0) {
      return {
        id: 'preflop-act',
        titleFr: 'À vous de parler',
        titleEn: 'Your turn to act',
        bodyFr: 'Regardez vos deux cartes, puis suivez, relancez, parole ou couchez-vous. Les cotes du pot sont affichées.',
        bodyEn: 'Look at your two cards, then call, raise, check or fold. Pot odds are shown.',
        target: '.p28-holdem__actions',
      };
    }
    return {
      id: 'preflop',
      titleFr: 'Vos cartes privées',
      titleEn: 'Your hole cards',
      bodyFr: 'Deux cartes pour vous, deux pour chacun des 3 adversaires. Les blindes sont déjà posées.',
      bodyEn: 'Two cards for you, two for each of the 3 opponents. Blinds are already posted.',
      target: '.p28-holdem__seats',
    };
  }
  if (hand.street === 'flop') {
    return {
      id: 'flop',
      titleFr: 'Le flop',
      titleEn: 'The flop',
      bodyFr: 'Trois cartes communes sont retournées au centre. Vous combinez vos 2 cartes avec ces 3 cartes.',
      bodyEn: 'Three community cards are dealt in the middle. You combine your 2 cards with these 3 cards.',
      target: '.p28-holdem__board',
    };
  }
  if (hand.street === 'turn') {
    return {
      id: 'turn',
      titleFr: 'Le tour',
      titleEn: 'The turn',
      bodyFr: 'Une quatrième carte commune arrive. Un tirage couleur ou suite peut encore se compléter.',
      bodyEn: 'A fourth community card arrives. A flush or straight draw may still complete.',
      target: '.p28-holdem__board',
    };
  }
  return {
    id: 'river',
    titleFr: 'La rivière',
    titleEn: 'The river',
    bodyFr: 'Cinquième et dernière carte commune : c’est le moment des derniers paris avant l’abattage.',
    bodyEn: 'Fifth and final community card: last betting round before showdown.',
    target: '.p28-holdem__board',
  };
}
