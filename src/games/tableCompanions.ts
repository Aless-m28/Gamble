import type { Rng } from '../slots/rng';
import { isRed } from './roulette';

/**
 * Phase 18 — Joueurs IA autour des tables.
 * Chaque table porte trois accompagnateurs avec un tapis plausible, une mise
 * comprise dans les limites, un temps de réflexion simulé côté interface et
 * des réactions (soupir, exclamation, applaudissement). Un joueur qui n'a plus
 * de quoi miser quitte la table (bust) et peut être remplacé au tour suivant.
 * Aucun ne triche : les résultats de roulette utilisent le numéro réellement
 * sorti, les autres jeux utilisent les probabilités publiées du jeu.
 */
export type CompanionMood = 'seated' | 'thinking' | 'won' | 'lost' | 'busted';

export interface Companion {
  id: string;
  name: string;
  initials: string;
  archetype: string;
  stack: number;
  bet: number;
  mood: CompanionMood;
  reaction: string | null;
  lastNet: number;
  rounds: number;
  bustRounds: number;
}

export interface TableLimits {
  min: number;
  max: number;
}

const NAMES = [
  'Camille', 'Lina', 'Sofia', 'Diego', 'Nadia', 'Hugo', 'Inès', 'Malik', 'Chloé', 'Rayan', 'Elsa', 'Théo',
];

const ARCHETYPES = ['prudent', 'audacieux', 'mathématicien', 'chanceux', 'nocturne'];

const WIN_REACTIONS = ['Oui !', 'Bravo !', 'Encore !', 'Superbe !', 'Ça paie !'];
const LOSE_REACTIONS = ['Soupir…', 'Tant pis.', 'Encore perdu ?', 'Oh non…', 'La prochaine est la bonne.'];
const BUST_REACTIONS = ['Je n’ai plus rien… je quitte la table.', 'Tapis vide, bonne chance à vous.', 'C’est fini pour moi ce soir.'];

/** Probabilité de gain / égalité par table (hors roulette, réglée sur le numéro réel). */
const TABLE_CHANCES: Record<string, { win: number; push: number }> = {
  blackjack: { win: 0.43, push: 0.085 },
  baccarat: { win: 0.446, push: 0.095 },
  craps: { win: 0.48, push: 0.0 },
  poker: { win: 0.24, push: 0.04 },
  roulette: { win: 0.486, push: 0.0 },
};

function pick<T>(rng: Rng, arr: readonly T[]): T {
  return arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))] as T;
}

/** Crée trois joueurs IA autour d'une table, avec des tapis variés et plausibles. */
export function createCompanions(tableId: string, rng: Rng, limits: TableLimits = { min: 5, max: 500 }): Companion[] {
  const out: Companion[] = [];
  for (let i = 0; i < 3; i++) {
    const name = pick(rng, NAMES);
    const units = 1 + Math.floor(rng() * 4);
    const stack = Math.min(2500, Math.round((limits.min * 20 + rng() * limits.min * 60) / 5) * 5 * units);
    out.push({
      id: `${tableId}-ai-${i}-${Math.floor(rng() * 1e6).toString(36)}`,
      name,
      initials: name.slice(0, 2).toUpperCase(),
      archetype: pick(rng, ARCHETYPES),
      stack: Math.max(limits.min * 4, stack),
      bet: 0,
      mood: 'seated',
      reaction: null,
      lastNet: 0,
      rounds: 0,
      bustRounds: 0,
    });
  }
  return out;
}

/** Choisit une mise plausible dans les limites et selon le tapis restant. */
export function chooseCompanionBet(companion: Companion, limits: TableLimits, rng: Rng): number {
  if (companion.stack < limits.min) return 0;
  const bankrollShare = 0.02 + rng() * 0.05;
  const raw = Math.max(limits.min, companion.stack * bankrollShare);
  const rounded = Math.round(raw / Math.max(1, limits.min)) * Math.max(1, limits.min);
  return Math.min(limits.max, companion.stack, Math.max(limits.min, rounded));
}

/** Une manche pour les trois joueurs IA ; `rouletteResult` est le numéro réellement sorti. */
export function settleCompanions(
  kind: 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps',
  companions: readonly Companion[],
  rng: Rng,
  limits: TableLimits,
  rouletteResult?: number,
): Companion[] {
  const chance = TABLE_CHANCES[kind] ?? { win: 0.47, push: 0.02 };
  return companions.map((c) => {
    if (c.mood === 'busted') {
      const bustRounds = c.bustRounds + 1;
      if (bustRounds >= 2) {
        // Un nouveau joueur s'assoit après le départ du précédent.
        const fresh = createCompanions(`${c.id}-next`, rng, limits)[0] as Companion;
        return { ...fresh, id: `${c.id}-r${bustRounds}`, mood: 'seated', reaction: 'Bonsoir ! Je m’assois.' };
      }
      return { ...c, bustRounds, reaction: null };
    }
    const bet = chooseCompanionBet(c, limits, rng);
    if (bet <= 0) {
      return { ...c, bet: 0, stack: 0, mood: 'busted', reaction: pick(rng, BUST_REACTIONS), lastNet: 0 };
    }
    let net: number;
    let won = false;
    let push = false;
    if (kind === 'roulette' && typeof rouletteResult === 'number') {
      // Mise simple : rouge ou noir (ou un plein de temps en temps).
      const r = rng();
      if (r < 0.75) {
        const onRed = rng() < 0.5;
        won = rouletteResult > 0 && (onRed ? isRed(rouletteResult) : !isRed(rouletteResult));
        net = won ? bet : -bet;
      } else {
        const lucky = 1 + Math.floor(rng() * 36);
        won = rouletteResult === lucky;
        net = won ? bet * 35 : -bet;
      }
    } else {
      const roll = rng();
      if (roll < chance.win) {
        won = true;
        net = bet;
      } else if (roll < chance.win + chance.push) {
        push = true;
        net = 0;
      } else {
        net = -bet;
      }
    }
    const stack = Math.max(0, c.stack + net);
    const busted = stack < limits.min;
    const mood: CompanionMood = busted ? 'busted' : won ? 'won' : push ? 'seated' : 'lost';
    const reaction = busted
      ? pick(rng, BUST_REACTIONS)
      : won
        ? pick(rng, WIN_REACTIONS)
        : push
          ? 'Égalité.'
          : pick(rng, LOSE_REACTIONS);
    return {
      ...c,
      stack,
      bet,
      mood,
      reaction,
      lastNet: net,
      rounds: c.rounds + 1,
      bustRounds: busted ? 1 : 0,
    };
  });
}

/** Texte de réaction pour l'interface (FR/EN). */
export function companionReaction(reaction: string | null, lang: 'fr' | 'en'): string {
  if (!reaction || lang === 'fr') return reaction ?? '';
  const map: Record<string, string> = {
    'Oui !': 'Yes!',
    'Bravo !': 'Bravo!',
    'Encore !': 'Again!',
    'Superbe !': 'Superb!',
    'Ça paie !': 'It pays!',
    'Soupir…': 'Sigh…',
    'Tant pis.': 'Never mind.',
    'Encore perdu ?': 'Lost again?',
    'Oh non…': 'Oh no…',
    'La prochaine est la bonne.': 'Next one is the one.',
    'Je n’ai plus rien… je quitte la table.': 'I am out of chips… leaving the table.',
    'Tapis vide, bonne chance à vous.': 'Empty stack, good luck to you.',
    'C’est fini pour moi ce soir.': 'That is it for me tonight.',
    'Égalité.': 'Push.',
    'Bonsoir ! Je m’assois.': 'Good evening! Taking a seat.',
  };
  return map[reaction] ?? reaction;
}
