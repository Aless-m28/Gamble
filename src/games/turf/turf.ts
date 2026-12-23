import type { Rng } from '../../slots/rng';
import { createRng } from '../../slots/rng';

/**
 * Le Turf — moteur de courses hippiques et de paris (étape 1 : logique pure).
 * Aucune dépendance au rendu, aucun accès direct au solde Royal Chips : chaque
 * opération (mise, annulation, non-partant, paiements) renvoie des ordres que
 * l'appelant applique à la banque existante (bankStake / bankRefund / bankCredit).
 *
 * --- Modèle de course ---
 * 8 partants, chacun avec 4 attributs : vitesse, endurance, forme du jour (0–100)
 * et poste de départ (corde 1 à 8, 1 = le plus à l'intérieur).
 * Note de forme : rating = 0,55 × vitesse + 0,25 × endurance + 0,20 × forme
 * + bonus de corde (4 points pour le poste 1, 0 pour le poste 8).
 * Poids w_i = exp(rating_i / T) et modèle de Plackett-Luce :
 *   P(i gagne) = w_i / Σ w_j  (somme des probabilités = 1).
 * La course tire le bruit de Gumbel de chaque partant avec la graine : les
 * utilités X_i = ln(w_i) + G_i classent les chevaux exactement selon ce modèle
 * (même loi que le tirage séquentiel pondéré). Les cotes et la simulation
 * reposent donc sur les mêmes probabilités : pas de résultat truqué.
 * Le même couple (course, graine) donne toujours exactement la même course.
 *
 * --- Déroulement ---
 * 1000 m en 60 secondes à vitesse normale (segments de 1 s). Le vainqueur arrive
 * vers 55,5–56,5 s, les places suivantes s'échelonnent de 0,30 à 0,45 s environ.
 * Chaque partant suit une allure liée à sa corde et à son profil vitesse /
 * endurance, avec un bruit de segment reproductible. `frames` donne la liste des
 * positions (distance, rang) à chaque seconde de 0 à 60 s pour l'animation 3D.
 *
 * --- Cotes fixes (affichées avant le départ, prélevées de 15 % pour la maison) ---
 * Cote décimale (mise comprise) = arrondi au centième de 0,85 / probabilité,
 * avec un plancher (cote minimale) : gagnant 1,05 ; placé 1,01 ; couplé 1,02.
 * Si un plancher joue, les autres cotes du même marché sont réduites dans la même
 * proportion (facteur λ) pour que le prélèvement global reste de 15 %.
 * - Gagnant : le cheval doit finir 1er.
 * - Placé : le cheval doit finir dans les 3 premiers ; la cote est calculée sur
 *   la probabilité exacte d'être placé (donc réduite par rapport au gagnant).
 * - Couplé gagnant : DEUX chevaux doivent occuper les deux premières places,
 *   DANS LE DÉSORDRE (comme le « couplé gagnant » PMU ; l'ordre exact n'est pas
 *   exigé). La cote est calculée sur la probabilité exacte que la paire prenne
 *   les 1re et 2e places.
 * RTP théorique des trois paris : 85 % (prélèvement global de 15 %), aux arrondis
 * de cote près ; les marchés où le plancher rend plus de 85 % sont signalés.
 *
 * --- Paris et arrivée ---
 * Mise entière ≥ 1 RC, validée sur le solde fourni (miroir `market.balance`),
 * débitée à la validation (ordre `debit`), cote figée dans le ticket.
 * Annulation possible uniquement avant le départ (phase `betting`), avec ordre
 * de remboursement (`credit`, raison `cancel`).
 * Un cheval déclaré non partant avant le départ est retiré de la course, les
 * cotes des partants restants sont recalculées et les paris qui le concernent
 * sont remboursés (raison `non-partant`). Les tickets déjà pris sur d'autres
 * chevaux gardent leur cote affichée (cote fixe).
 * Paiement à l'arrivée (phase `settled`) : montant rendu = mise × cote × part,
 * arrondi au RC le plus proche ; les tickets perdants ne rendent rien.
 *
 * --- Arrivée à égalité (dead heat, photo-finish) ---
 * `result.finish` est une liste de groupes : [[1er], [2e], ...] ou [[a, b], ...]
 * quand des chevaux partagent la même place. Règles de partage équitables :
 * - Gagnant : part = 1 / nombre de chevaux à égalité pour la 1re place.
 *   (Deux chevaux à égalité : la moitié de la mise est payée à la cote pleine,
 *   l'autre moitié est perdue — règle classique du dead heat.)
 * - Placé : les 3 places sont réparties dans l'ordre des groupes ; un groupe à
 *   cheval sur la 3e place partage les places restantes (part = places
 *   restantes / taille du groupe). Ex. : 3e à égalité entre 2 chevaux → part 1/2.
 * - Couplé gagnant : si 2 chevaux à égalité pour la 1re place, la paire est
 *   payée en entier ; si n ≥ 3 chevaux sont à égalité pour la 1re place, une
 *   paire reçoit 1 / C(n, 2) ; si un seul gagnant précède m chevaux à égalité
 *   pour la 2e place, la paire gagnante reçoit 1 / m.
 */

export type TurfRng = Rng;

/** Nombre de partants par course. */
export const TURF_RUNNERS = 8;
/** Distance de la course, en mètres. */
export const TURF_DISTANCE_METERS = 1000;
/** Durée nominale de la course à vitesse normale, en secondes (segments de 1 s). */
export const TURF_RACE_SECONDS = 60;
/** Durée d'un segment de course, en secondes. */
export const TURF_SEGMENT_SECONDS = 1;
/** Prélèvement de la maison sur les cotes (15 %). */
export const TURF_HOUSE_EDGE = 0.15;
/** Nombre de places payées par le pari placé. */
export const TURF_PLACE_LIMIT = 3;
/** Cotes minimales (décimales, mise comprise). */
export const TURF_MIN_ODDS = { win: 1.05, place: 1.01, forecast: 1.02 } as const;
/** Poids des attributs dans la note de forme. */
export const TURF_WEIGHTS = { speed: 0.55, endurance: 0.25, form: 0.2 } as const;
/** Avantage maximal (points de note) de la corde la plus à l'intérieur. */
export const TURF_DRAW_ADVANTAGE = 4;
/** Échelle du modèle Plackett-Luce (plus la valeur est haute, plus la course est ouverte). */
export const TURF_TEMPERATURE = 7.5;

const HORSE_NAMES: readonly string[] = [
  'Éclair du Nord',
  'Belle Étoile',
  'Vent d’Ouest',
  'Tempête d’Or',
  'Fleur de Sel',
  'Nuit d’Argent',
  'Comète Bleue',
  'Prince du Pré',
  'Flamme d’Été',
  'Sirocco',
  'Rubis du Soir',
  'Aurore du Matin',
  'Grand Chêne',
  'Perle Rare',
  'Orage Fidèle',
  'Zéphyr',
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampAttr(value: number): number {
  return Number.isFinite(value) ? clamp(value, 0, 100) : 0;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Attributs d'un partant. */
export interface TurfAttributes {
  /** Vitesse (0–100). */
  speed: number;
  /** Endurance (0–100). */
  endurance: number;
  /** Forme du jour (0–100), propre à la course. */
  form: number;
  /** Poste de départ (1 à 8), 1 = corde la plus à l'intérieur. */
  draw: number;
}

export interface TurfRunner {
  /** Identifiant du cheval dans la course (1 à 8). */
  id: number;
  name: string;
  attributes: TurfAttributes;
  /** Partant (true) ou non partant (false) : un non-partant ne court pas et ses paris sont remboursés. */
  partant: boolean;
}

/** Une course : son identifiant et ses 8 chevaux (partants ou non). */
export interface TurfRace {
  id: string;
  runners: TurfRunner[];
}

/** Bonus de note lié au poste de départ : poste 1 = avantage maximal, dernier poste = 0. */
export function drawBonus(draw: number, runnerCount = TURF_RUNNERS): number {
  if (runnerCount <= 1) return 0;
  const d = clamp(draw, 1, runnerCount);
  return (TURF_DRAW_ADVANTAGE * (runnerCount - d)) / (runnerCount - 1);
}

/** Note de forme d'un cheval (vitesse, endurance, forme du jour, corde). */
export function runnerRating(attributes: TurfAttributes): number {
  return (
    TURF_WEIGHTS.speed * clampAttr(attributes.speed) +
    TURF_WEIGHTS.endurance * clampAttr(attributes.endurance) +
    TURF_WEIGHTS.form * clampAttr(attributes.form) +
    drawBonus(attributes.draw)
  );
}

/** Poids Plackett-Luce d'un cheval : w = exp(note / T). */
export function runnerWeight(runner: Pick<TurfRunner, 'attributes'>): number {
  return Math.exp(runnerRating(runner.attributes) / TURF_TEMPERATURE);
}

function partantsOf(runners: readonly TurfRunner[]): TurfRunner[] {
  return runners.filter((r) => r.partant);
}

/** Clé de cote du couplé gagnant (désordre), toujours avec le plus petit identifiant en premier. */
export function forecastKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/** Probabilités théoriques (modèle Plackett-Luce) des partants. */
export interface TurfProbabilities {
  /** Probabilité de victoire par identifiant de cheval. */
  win: Record<number, number>;
  /** Probabilité de finir dans les `places` premiers par identifiant. */
  place: Record<number, number>;
  /** Probabilité que la paire (désordre) prenne les 1re et 2e places, clé `forecastKey`. */
  forecast: Record<string, number>;
}

/**
 * Calcule les probabilités exactes de victoire, de placé (top 3 par défaut) et
 * de couplé gagnant (désordre) des partants, sous le modèle Plackett-Luce.
 */
export function computeTurfProbabilities(
  runners: readonly TurfRunner[],
  places: number = TURF_PLACE_LIMIT,
): TurfProbabilities {
  const partants = partantsOf(runners);
  const n = partants.length;
  if (n === 0) throw new Error('computeTurfProbabilities attend au moins un partant');

  const weights = partants.map((r) => runnerWeight(r));
  const total = weights.reduce((sum, w) => sum + w, 0);

  const win: Record<number, number> = {};
  for (let i = 0; i < n; i++) {
    win[partants[i]!.id] = weights[i]! / total;
  }

  // Probabilité d'être placé : programme dynamique exact sur les sous-ensembles
  // de chevaux déjà classés devant (2^n états, n ≤ 8).
  const placeCount = Math.min(Math.max(0, Math.floor(places)), n);
  const place: Record<number, number> = {};
  for (const r of partants) place[r.id] = 0;

  if (placeCount > 0) {
    const size = 1 << n;
    const dp = new Float64Array(size);
    const weightSum = new Float64Array(size);
    const count = new Uint8Array(size);
    dp[0] = 1;
    for (let mask = 1; mask < size; mask++) {
      const lsb = mask & -mask;
      const bit = 31 - Math.clz32(lsb);
      const prev = mask ^ lsb;
      weightSum[mask] = weightSum[prev]! + weights[bit]!;
      count[mask] = count[prev]! + 1;
    }
    for (let mask = 0; mask < size; mask++) {
      const p = dp[mask]!;
      if (p === 0 || count[mask]! >= placeCount) continue;
      const remaining = total - weightSum[mask]!;
      if (remaining <= 0) continue;
      for (let i = 0; i < n; i++) {
        const bit = 1 << i;
        if (mask & bit) continue;
        dp[mask | bit]! += (p * weights[i]!) / remaining;
      }
    }
    for (let mask = 1; mask < size; mask++) {
      const p = dp[mask]!;
      // Seuls les sous-ensembles complets de `placeCount` chevaux donnent P(i dans les places).
      if (p === 0 || count[mask]! !== placeCount) continue;
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i)) place[partants[i]!.id]! += p;
      }
    }
  }

  // Couplé gagnant (désordre) : P(i 1er puis j 2e) + P(j 1er puis i 2e).
  const forecast: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const wi = weights[i]!;
      const wj = weights[j]!;
      const idA = partants[i]!.id;
      const idB = partants[j]!.id;
      const prob = win[idA]! * (wj / (total - wi)) + win[idB]! * (wi / (total - wj));
      forecast[forecastKey(idA, idB)] = prob;
    }
  }

  return { win, place, forecast };
}

/** Cotes fixes affichées avant le départ : gagnant, placé et couplé gagnant (désordre). */
export interface TurfOdds {
  /** Cote décimale gagnant (mise comprise), par identifiant de partant. */
  win: Record<number, number>;
  /** Cote décimale placé (3 premiers, mise comprise), par identifiant de partant. */
  place: Record<number, number>;
  /** Cote décimale couplé gagnant (désordre, mise comprise), clé `forecastKey`. */
  forecast: Record<string, number>;
}

/** Cote brute d'une sélection : 0,85 / p, arrondie au centième, plancher appliqué. */
export function oddsFromProbability(probability: number, minOdds: number): number {
  if (!(probability > 0) || !Number.isFinite(probability)) return minOdds;
  return Math.max(minOdds, round2((1 - TURF_HOUSE_EDGE) / probability));
}

/**
 * Cotes d'un marché équilibré : cote_k = max(plancher, λ × 0,85 / p_k), avec λ ≤ 1
 * choisi pour que le prélèvement global reste de 15 % (Σ p_k × cote_k = 0,85 × m).
 * Sans plancher déclenché, λ = 1 et la cote vaut simplement 0,85 / p_k.
 * Si un gros favori touche le plancher, les autres cotes sont réduites dans la même
 * proportion pour conserver un taux de retour global de 85 %.
 * Cas limite : si même au plancher le marché rend plus de 85 % (ex. une seule
 * sélection, comme un couplé à 2 partants), λ = 0 et toutes les cotes sont au plancher.
 */
function balancedBookOdds(probabilities: readonly number[], minOdds: number): number[] {
  const m = probabilities.length;
  if (m === 0) return [];
  const payout = 1 - TURF_HOUSE_EDGE;
  const target = payout * m;
  const book = (lambda: number): number =>
    probabilities.reduce((sum, p) => sum + (p > 0 ? p * Math.max(minOdds, (lambda * payout) / p) : minOdds), 0);

  let lambda = 1;
  if (book(1) > target + 1e-12) {
    if (book(0) >= target) {
      lambda = 0;
    } else {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        if (book(mid) < target) lo = mid;
        else hi = mid;
      }
      lambda = (lo + hi) / 2;
    }
  }
  return probabilities.map((p) => {
    if (lambda === 0 || !(p > 0)) return minOdds;
    return Math.max(minOdds, round2((lambda * payout) / p));
  });
}

/** Calcule les cotes fixes (prélèvement global de 15 %) des partants à partir de leurs probabilités. */
export function computeTurfOdds(runners: readonly TurfRunner[]): TurfOdds {
  const probs = computeTurfProbabilities(runners);
  const ids = Object.keys(probs.win).map(Number);
  const winValues = balancedBookOdds(
    ids.map((id) => probs.win[id]!),
    TURF_MIN_ODDS.win,
  );
  const placeValues = balancedBookOdds(
    ids.map((id) => probs.place[id]!),
    TURF_MIN_ODDS.place,
  );
  const win: Record<number, number> = {};
  const place: Record<number, number> = {};
  ids.forEach((id, i) => {
    win[id] = winValues[i]!;
    place[id] = placeValues[i]!;
  });

  const forecastKeys = Object.keys(probs.forecast);
  const forecastValues = balancedBookOdds(
    forecastKeys.map((key) => probs.forecast[key]!),
    TURF_MIN_ODDS.forecast,
  );
  const forecast: Record<string, number> = {};
  forecastKeys.forEach((key, i) => {
    forecast[key] = forecastValues[i]!;
  });
  return { win, place, forecast };
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
  return items;
}

/** Tire les 8 chevaux d'une course (attributs, noms, cordes) depuis un générateur. */
function generateRunners(rng: Rng, nonPartants: readonly number[] = []): TurfRunner[] {
  const draws = shuffle([1, 2, 3, 4, 5, 6, 7, 8], rng);
  const names = shuffle([...HORSE_NAMES], rng).slice(0, TURF_RUNNERS);
  const runners: TurfRunner[] = [];
  for (let i = 0; i < TURF_RUNNERS; i++) {
    const id = i + 1;
    runners.push({
      id,
      name: names[i] ?? `Cheval ${id}`,
      attributes: {
        speed: 40 + Math.round(rng() * 55),
        endurance: 35 + Math.round(rng() * 60),
        form: 25 + Math.round(rng() * 70),
        draw: draws[i] ?? id,
      },
      partant: !nonPartants.includes(id),
    });
  }
  return runners;
}

/**
 * Crée une course reproductible : même graine → mêmes 8 chevaux, mêmes attributs.
 * `nonPartants` permet de déclarer d'emblée des chevaux non partants.
 */
export function createTurfRace(
  seed: number,
  options: { id?: string; nonPartants?: readonly number[] } = {},
): TurfRace {
  return {
    id: options.id ?? `turf-${seed >>> 0}`,
    runners: generateRunners(createRng(seed), options.nonPartants ?? []),
  };
}

/** Position d'un cheval à un instant donné. */
export interface TurfFramePosition {
  runnerId: number;
  /** Distance parcourue depuis le départ, en mètres. */
  distance: number;
  /** Rang à cet instant (1 = en tête). */
  rank: number;
}

/** Instantané de la course (une position par seconde, pour l'animation future). */
export interface TurfFrame {
  /** Temps écoulé depuis le départ, en secondes (entier, 0 à 60). */
  time: number;
  /** Positions de tous les partants à cet instant, triées du 1er au dernier. */
  positions: TurfFramePosition[];
}

/** Temps d'arrivée d'un partant. */
export interface TurfFinishTime {
  runnerId: number;
  /** Temps d'arrivée en secondes (précision milliseconde). */
  time: number;
  distance: number;
}

/** Résultat complet et rejouable d'une course. */
export interface TurfRaceResult {
  seed: number;
  distance: number;
  /** Durée couverte par les images, en secondes. */
  duration: number;
  /** Identifiants des partants classés du 1er au dernier. */
  order: number[];
  /** Groupes d'arrivée : [[1er], [2e], ...] ou [[a, b], ...] en cas d'égalité. */
  finish: number[][];
  /** Temps d'arrivée de tous les partants, triés par temps croissant. */
  times: TurfFinishTime[];
  /** Positions à chaque seconde de 0 à 60 s (61 images). */
  frames: TurfFrame[];
}

/** Fraction de distance parcourue à l'instant normalisé τ = t / temps d'arrivée. */
function paceFraction(tau: number, profile: number): number {
  const t = clamp(tau, 0, 1);
  // f(0) = 0, f(1) = 1, f'(τ) = 1 + profile × (1 − 2τ) > 0 car |profile| ≤ 0.45.
  return t + profile * t * (1 - t);
}

/**
 * Simule une course en segments de 1 seconde avec une graine reproductible.
 * Même course + même graine → même résultat exact (classement, temps, images).
 */
export function simulateTurfRace(runners: readonly TurfRunner[], seed: number): TurfRaceResult {
  const partants = partantsOf(runners);
  const n = partants.length;
  if (n < 2) throw new Error('simulateTurfRace attend au moins 2 partants');

  const rng = createRng(seed);
  const weights = partants.map((r) => runnerWeight(r));

  // Utilités aléatoires de Gumbel : le classement suit exactement Plackett-Luce.
  const scores = partants.map((runner, i) => {
    const u = Math.max(rng(), 1e-12);
    const gumbel = -Math.log(-Math.log(u));
    return { runner, x: Math.log(weights[i]!) + gumbel };
  });
  scores.sort((a, b) => b.x - a.x || a.runner.id - b.runner.id);

  // Temps d'arrivée : vainqueur vers 55,5–56,5 s, places espacées de 0,30–0,45 s.
  const winnerTime = 55.5 + rng() * 1.0;
  const gap = 0.3 + rng() * 0.15;
  const timesOf = new Map<number, number>();
  scores.forEach((s, rank) => {
    const time = winnerTime + rank * gap + rank * rng() * 0.03;
    timesOf.set(s.runner.id, Math.round(time * 1000) / 1000);
  });

  // Trajectoire de chaque partant, segment par segment (1 segment = 1 seconde).
  const distancesOf = new Map<number, number[]>();
  for (const s of scores) {
    const attrs = s.runner.attributes;
    // Profil d'allure : corde intérieure → départ rapide ; vitesse > endurance → départ rapide.
    const early = (4.5 - clamp(attrs.draw, 1, TURF_RUNNERS)) / 3.5;
    const profile = clamp(
      0.25 * early + (0.35 * (clampAttr(attrs.speed) - clampAttr(attrs.endurance))) / 60,
      -0.45,
      0.45,
    );
    const finishTime = timesOf.get(s.runner.id)!;
    const series: number[] = [0];
    let current = 0;
    let basePrev = 0;
    for (let k = 1; k <= TURF_RACE_SECONDS; k++) {
      // Bruit de segment reproductible (±3,5 %), tiré pour chaque seconde.
      const noise = (rng() * 2 - 1) * 0.035;
      const baseCur = k >= finishTime ? TURF_DISTANCE_METERS : TURF_DISTANCE_METERS * paceFraction(k / finishTime, profile);
      if (k >= finishTime) {
        current = TURF_DISTANCE_METERS;
      } else {
        const step = (baseCur - basePrev) * (1 + noise);
        current = clamp(current + step, 0, Math.min(TURF_DISTANCE_METERS, baseCur + 8));
      }
      series.push(current);
      basePrev = baseCur;
    }
    distancesOf.set(s.runner.id, series);
  }

  // Images : positions de tous les partants à chaque seconde de 0 à 60 s.
  const frames: TurfFrame[] = [];
  for (let k = 0; k <= TURF_RACE_SECONDS; k++) {
    const entries = partants.map((r) => ({
      runnerId: r.id,
      distance: round2(distancesOf.get(r.id)![k]!),
      time: timesOf.get(r.id)!,
    }));
    entries.sort((a, b) => b.distance - a.distance || a.time - b.time || a.runnerId - b.runnerId);
    frames.push({
      time: k,
      positions: entries.map((e, index) => ({ runnerId: e.runnerId, distance: e.distance, rank: index + 1 })),
    });
  }

  // Classement d'arrivée et groupes d'égalité (temps égaux à la milliseconde près).
  const sorted = [...partants].sort(
    (a, b) => timesOf.get(a.id)! - timesOf.get(b.id)! || a.id - b.id,
  );
  const finish: number[][] = [];
  for (const r of sorted) {
    const t = timesOf.get(r.id)!;
    const last = finish[finish.length - 1];
    if (last && timesOf.get(last[0]!)! === t) last.push(r.id);
    else finish.push([r.id]);
  }

  return {
    seed,
    distance: TURF_DISTANCE_METERS,
    duration: TURF_RACE_SECONDS,
    order: sorted.map((r) => r.id),
    finish,
    times: sorted.map((r) => ({
      runnerId: r.id,
      time: timesOf.get(r.id)!,
      distance: TURF_DISTANCE_METERS,
    })),
    frames,
  };
}

/* ------------------------------------------------------------------ */
/* Paris, annulation, non-partants et règlement                        */
/* ------------------------------------------------------------------ */

export type TurfBetType = 'win' | 'place' | 'forecast';
export type TurfPhase = 'betting' | 'running' | 'settled';

export type TurfBetError =
  | 'course-fermee'
  | 'course-non-partie'
  | 'mise-invalide'
  | 'solde-insuffisant'
  | 'cheval-inconnu'
  | 'cheval-non-partant'
  | 'cheval-repete'
  | 'pari-inconnu'
  | 'trop-peu-de-partants';

/** Demande de pari : gagnant, placé (un cheval) ou couplé gagnant désordre (deux chevaux). */
export type TurfBetRequest =
  | { type: 'win' | 'place'; runnerId: number; stake: number }
  | { type: 'forecast'; runnerIds: readonly [number, number]; stake: number };

/** Ticket validé : la cote affichée au moment du pari y est figée. */
export interface TurfTicket {
  id: number;
  raceId: string;
  type: TurfBetType;
  /** Un identifiant pour gagnant / placé, deux identifiants triés pour le couplé. */
  runnerIds: number[];
  /** Mise en Royal Chips (entier ≥ 1). */
  stake: number;
  /** Cote décimale (mise comprise) figée à la validation. */
  odds: number;
}

/** Ordre de mouvement de solde que le moteur rend à l'appelant (banque Royal Chips). */
export type TurfOrder =
  | { kind: 'debit'; amount: number; reason: 'bet'; label: string }
  | { kind: 'credit'; amount: number; reason: 'cancel' | 'non-partant' | 'payout'; label: string };

/** État d'une course côté paris. `balance` est le miroir du solde RC pour validation. */
export interface TurfMarket {
  race: TurfRace;
  phase: TurfPhase;
  /** Cotes fixes affichées avant le départ. */
  odds: TurfOdds;
  /** Tickets en cours (non annulés, non réglés). */
  tickets: TurfTicket[];
  /** Miroir du solde RC de l'appelant, mis à jour par les ordres émis. */
  balance: number;
  nextTicketId: number;
  result: TurfRaceResult | null;
}

/**
 * Ouvre les paris sur une course : calcule les cotes fixes (15 % de prélèvement).
 * Le solde fourni n'est pas modifié ici ; il sert de référence pour valider les mises.
 */
export function createTurfMarket(race: TurfRace, balance: number): TurfMarket {
  if (partantsOf(race.runners).length < 2) {
    throw new Error('createTurfMarket attend au moins 2 partants');
  }
  if (!Number.isFinite(balance) || balance < 0) {
    throw new Error('createTurfMarket attend un solde valide');
  }
  return {
    race: { ...race, runners: race.runners.map((r) => ({ ...r, attributes: { ...r.attributes } })) },
    phase: 'betting',
    odds: computeTurfOdds(race.runners),
    tickets: [],
    balance,
    nextTicketId: 1,
    result: null,
  };
}

export type TurfPlaceResult =
  | { ok: true; ticket: TurfTicket; market: TurfMarket; orders: TurfOrder[] }
  | { ok: false; error: TurfBetError };

/**
 * Valide un pari avant le départ : vérifie la phase, la mise et le solde, fige
 * la cote affichée, ajoute le ticket et rend l'ordre de débit (mise).
 */
export function placeTurfBet(market: TurfMarket, request: TurfBetRequest): TurfPlaceResult {
  if (market.phase !== 'betting') return { ok: false, error: 'course-fermee' };
  const stake = request.stake;
  if (!Number.isFinite(stake) || !Number.isInteger(stake) || stake < 1) {
    return { ok: false, error: 'mise-invalide' };
  }
  const byId = new Map(market.race.runners.map((r) => [r.id, r]));
  const checkRunner = (id: number): TurfBetError | null => {
    const runner = byId.get(id);
    if (!runner) return 'cheval-inconnu';
    if (!runner.partant) return 'cheval-non-partant';
    return null;
  };

  let runnerIds: number[];
  let odds: number | undefined;
  if (request.type === 'forecast') {
    const [a, b] = request.runnerIds;
    if (a === b) return { ok: false, error: 'cheval-repete' };
    const errorA = checkRunner(a);
    if (errorA) return { ok: false, error: errorA };
    const errorB = checkRunner(b);
    if (errorB) return { ok: false, error: errorB };
    runnerIds = a < b ? [a, b] : [b, a];
    odds = market.odds.forecast[forecastKey(a, b)];
  } else {
    const error = checkRunner(request.runnerId);
    if (error) return { ok: false, error };
    runnerIds = [request.runnerId];
    odds = market.odds[request.type][request.runnerId];
  }
  if (odds === undefined || !Number.isFinite(odds)) return { ok: false, error: 'cheval-inconnu' };
  if (stake > market.balance) return { ok: false, error: 'solde-insuffisant' };

  const ticket: TurfTicket = {
    id: market.nextTicketId,
    raceId: market.race.id,
    type: request.type,
    runnerIds,
    stake,
    odds,
  };
  const next: TurfMarket = {
    ...market,
    tickets: [...market.tickets, ticket],
    balance: market.balance - stake,
    nextTicketId: market.nextTicketId + 1,
  };
  const orders: TurfOrder[] = [{ kind: 'debit', amount: stake, reason: 'bet', label: 'Turf · mise' }];
  return { ok: true, ticket, market: next, orders };
}

export type TurfCancelResult =
  | { ok: true; ticket: TurfTicket; market: TurfMarket; orders: TurfOrder[] }
  | { ok: false; error: TurfBetError };

/** Annule un pari : avant le départ seulement. Rend l'ordre de remboursement de la mise. */
export function cancelTurfBet(market: TurfMarket, ticketId: number): TurfCancelResult {
  if (market.phase !== 'betting') return { ok: false, error: 'course-fermee' };
  const ticket = market.tickets.find((t) => t.id === ticketId);
  if (!ticket) return { ok: false, error: 'pari-inconnu' };
  const next: TurfMarket = {
    ...market,
    tickets: market.tickets.filter((t) => t.id !== ticketId),
    balance: market.balance + ticket.stake,
  };
  const orders: TurfOrder[] = [
    { kind: 'credit', amount: ticket.stake, reason: 'cancel', label: 'Turf · annulation pari' },
  ];
  return { ok: true, ticket, market: next, orders };
}

export type TurfScratchResult = { ok: true; market: TurfMarket; orders: TurfOrder[] } | { ok: false; error: TurfBetError };

/**
 * Déclare un cheval non partant avant le départ : il quitte la course, les cotes
 * des partants restants sont recalculées et les paris qui le concernent sont
 * remboursés (un seul ordre de crédit agrégé). Refusé si moins de 2 partants restent.
 */
export function scratchTurfRunner(market: TurfMarket, runnerId: number): TurfScratchResult {
  if (market.phase !== 'betting') return { ok: false, error: 'course-fermee' };
  const target = market.race.runners.find((r) => r.id === runnerId);
  if (!target) return { ok: false, error: 'cheval-inconnu' };
  if (!target.partant) return { ok: false, error: 'cheval-non-partant' };

  const runners = market.race.runners.map((r) =>
    r.id === runnerId ? { ...r, partant: false, attributes: { ...r.attributes } } : r,
  );
  if (runners.filter((r) => r.partant).length < 2) return { ok: false, error: 'trop-peu-de-partants' };

  const race: TurfRace = { ...market.race, runners };
  const odds = computeTurfOdds(runners);
  const affected = market.tickets.filter((t) => t.runnerIds.includes(runnerId));
  const kept = market.tickets.filter((t) => !t.runnerIds.includes(runnerId));
  const refund = affected.reduce((sum, t) => sum + t.stake, 0);
  const orders: TurfOrder[] =
    refund > 0
      ? [{ kind: 'credit', amount: refund, reason: 'non-partant', label: 'Turf · remboursement non-partant' }]
      : [];
  const next: TurfMarket = { ...market, race, odds, tickets: kept, balance: market.balance + refund };
  return { ok: true, market: next, orders };
}

export type TurfStartResult =
  | { ok: true; market: TurfMarket; result: TurfRaceResult }
  | { ok: false; error: TurfBetError };

/**
 * Donne le départ : simule la course avec la graine fournie. Plus aucun pari ni
 * annulation n'est accepté ensuite (phase `running`). Les paiements attendent
 * l'arrivée (`settleTurfRace`).
 */
export function startTurfRace(market: TurfMarket, seed: number): TurfStartResult {
  if (market.phase !== 'betting') return { ok: false, error: 'course-fermee' };
  if (partantsOf(market.race.runners).length < 2) return { ok: false, error: 'trop-peu-de-partants' };
  const result = simulateTurfRace(market.race.runners, seed);
  return { ok: true, result, market: { ...market, phase: 'running', result } };
}

/** Part de gain d'un pari gagnant selon les groupes d'arrivée (égalités partagées). */
export function turfWinShare(runnerId: number, finish: readonly (readonly number[])[]): number {
  const first = finish[0];
  if (!first || !first.includes(runnerId)) return 0;
  return 1 / first.length;
}

/** Part de gain d'un pari placé (3 premiers, égalités partagées au prorata des places restantes). */
export function turfPlaceShare(
  runnerId: number,
  finish: readonly (readonly number[])[],
  places: number = TURF_PLACE_LIMIT,
): number {
  let used = 0;
  for (const group of finish) {
    if (group.includes(runnerId)) {
      const left = places - used;
      if (left <= 0) return 0;
      return Math.min(1, left / group.length);
    }
    used += group.length;
    if (used >= places) return 0;
  }
  return 0;
}

/**
 * Part de gain du couplé gagnant (désordre) : les deux chevaux doivent occuper
 * les deux premières places. Égalités : voir l'en-tête du module.
 */
export function turfForecastShare(
  runnerIds: readonly number[],
  finish: readonly (readonly number[])[],
): number {
  const a = runnerIds[0];
  const b = runnerIds[1];
  if (a === undefined || b === undefined || a === b) return 0;
  const first = finish[0] ?? [];
  const second = finish[1] ?? [];
  const aFirst = first.includes(a);
  const bFirst = first.includes(b);
  if (aFirst && bFirst) {
    const n = first.length;
    return 1 / ((n * (n - 1)) / 2);
  }
  if (first.length === 1) {
    const winner = first[0];
    if (winner === a && second.includes(b)) return 1 / second.length;
    if (winner === b && second.includes(a)) return 1 / second.length;
  }
  return 0;
}

/** Résultat du règlement d'un ticket. */
export interface TurfTicketSettlement {
  ticket: TurfTicket;
  /** Part de gain (0 à 1) selon l'arrivée et les égalités. */
  share: number;
  /** Montant rendu (mise + gains), arrondi au RC le plus proche. */
  returned: number;
  won: boolean;
}

/** Calcule le montant rendu d'un ticket au vu des groupes d'arrivée. */
export function turfTicketReturn(
  ticket: TurfTicket,
  finish: readonly (readonly number[])[],
): TurfTicketSettlement {
  let share: number;
  if (ticket.type === 'win') share = turfWinShare(ticket.runnerIds[0] ?? -1, finish);
  else if (ticket.type === 'place') share = turfPlaceShare(ticket.runnerIds[0] ?? -1, finish);
  else share = turfForecastShare(ticket.runnerIds, finish);
  const returned = share > 0 ? Math.round(ticket.stake * ticket.odds * share) : 0;
  return { ticket, share, returned, won: share > 0 };
}

/** Règle une liste de tickets sur des groupes d'arrivée : un ordre de crédit par ticket payé. */
export function settleTurfFinish(
  tickets: readonly TurfTicket[],
  finish: readonly (readonly number[])[],
): { settlements: TurfTicketSettlement[]; orders: TurfOrder[]; totalReturned: number } {
  const settlements = tickets.map((t) => turfTicketReturn(t, finish));
  const orders: TurfOrder[] = [];
  let totalReturned = 0;
  for (const s of settlements) {
    if (s.returned > 0) {
      totalReturned += s.returned;
      orders.push({
        kind: 'credit',
        amount: s.returned,
        reason: 'payout',
        label: `Turf · gains pari #${s.ticket.id}`,
      });
    }
  }
  return { settlements, orders, totalReturned };
}

export type TurfSettleResult =
  | {
      ok: true;
      market: TurfMarket;
      settlements: TurfTicketSettlement[];
      orders: TurfOrder[];
      totalReturned: number;
    }
  | { ok: false; error: TurfBetError };

/** Paie les paris à l'arrivée (phase `running` → `settled`) et rend les ordres de crédit. */
export function settleTurfRace(market: TurfMarket): TurfSettleResult {
  if (market.phase !== 'running' || !market.result) return { ok: false, error: 'course-non-partie' };
  const { settlements, orders, totalReturned } = settleTurfFinish(market.tickets, market.result.finish);
  const next: TurfMarket = {
    ...market,
    phase: 'settled',
    tickets: [],
    balance: market.balance + totalReturned,
  };
  return { ok: true, market: next, settlements, orders, totalReturned };
}

export type TurfRunResult =
  | {
      ok: true;
      market: TurfMarket;
      result: TurfRaceResult;
      settlements: TurfTicketSettlement[];
      orders: TurfOrder[];
      totalReturned: number;
    }
  | { ok: false; error: TurfBetError };

/** Raccourci : départ (simulation), arrivée et paiement des paris en un appel. */
export function runTurfRace(market: TurfMarket, seed: number): TurfRunResult {
  const started = startTurfRace(market, seed);
  if (!started.ok) return started;
  const settled = settleTurfRace(started.market);
  if (!settled.ok) return settled;
  return {
    ok: true,
    market: settled.market,
    result: started.result,
    settlements: settled.settlements,
    orders: settled.orders,
    totalReturned: settled.totalReturned,
  };
}

/* ------------------------------------------------------------------ */
/* Mesure du RTP                                                       */
/* ------------------------------------------------------------------ */

export interface TurfRtpLine {
  /** Retour joueur en pourcentage (100 × rendu / misé). */
  rtp: number;
  /** Nombre de paris simulés. */
  bets: number;
  wagered: number;
  returned: number;
}

export interface TurfRtpResult {
  races: number;
  win: TurfRtpLine;
  place: TurfRtpLine;
  forecast: TurfRtpLine;
  /** RTP attendu du livre (Σ probabilité × cote / nombre de sélections), en pourcentage. */
  theoretical: { win: number; place: number; forecast: number };
}

/**
 * Mesure le RTP sur `races` courses tirées par un seul générateur reproductible.
 * Pour chaque course, on mise 1 RC à parts égales sur toutes les sélections
 * possibles (8 gagnants, 8 placés, 28 couplés), ce qui mesure le retour du
 * preneur de cotes sans biais de choix. Les rendus sont calculés avec la cote
 * affichée (arrondie au centième), avant l'arrondi du paiement en RC entiers.
 */
export function measureTurfRtp(seed: number, races = 20_000): TurfRtpResult {
  const rng = createRng(seed);
  let winW = 0;
  let winR = 0;
  let winBets = 0;
  let placeW = 0;
  let placeR = 0;
  let placeBets = 0;
  let forecastW = 0;
  let forecastR = 0;
  let forecastBets = 0;
  let theoWin = 0;
  let theoPlace = 0;
  let theoForecast = 0;

  for (let r = 0; r < races; r++) {
    const runners = generateRunners(rng);
    const raceSeed = Math.floor(rng() * 0x1_0000_0000) >>> 0;
    const odds = computeTurfOdds(runners);
    const probs = computeTurfProbabilities(runners);
    const result = simulateTurfRace(runners, raceSeed);
    const ids = runners.map((x) => x.id);

    for (const id of ids) {
      winW += 1;
      winBets += 1;
      winR += (odds.win[id] ?? 0) * turfWinShare(id, result.finish);
      theoWin += (probs.win[id] ?? 0) * (odds.win[id] ?? 0);

      placeW += 1;
      placeBets += 1;
      placeR += (odds.place[id] ?? 0) * turfPlaceShare(id, result.finish);
      theoPlace += (probs.place[id] ?? 0) * (odds.place[id] ?? 0);
    }

    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i]!;
        const b = ids[j]!;
        const key = forecastKey(a, b);
        forecastW += 1;
        forecastBets += 1;
        forecastR += (odds.forecast[key] ?? 0) * turfForecastShare([a, b], result.finish);
        theoForecast += (probs.forecast[key] ?? 0) * (odds.forecast[key] ?? 0);
      }
    }
  }

  return {
    races,
    win: { rtp: winW > 0 ? (winR / winW) * 100 : 0, bets: winBets, wagered: winW, returned: winR },
    place: { rtp: placeW > 0 ? (placeR / placeW) * 100 : 0, bets: placeBets, wagered: placeW, returned: placeR },
    forecast: {
      rtp: forecastW > 0 ? (forecastR / forecastW) * 100 : 0,
      bets: forecastBets,
      wagered: forecastW,
      returned: forecastR,
    },
    theoretical: {
      win: winBets > 0 ? (theoWin / winBets) * 100 : 0,
      place: placeBets > 0 ? (theoPlace / placeBets) * 100 : 0,
      forecast: forecastBets > 0 ? (theoForecast / forecastBets) * 100 : 0,
    },
  };
}
