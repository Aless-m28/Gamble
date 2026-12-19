import {
  ROULETTE_WHEEL_ORDER,
  evaluateRoulette,
  type RouletteBet,
  type RouletteBetType,
} from '../roulette';

/**
 * Phase 19 — Mises annoncées de la roulette française (monnaie virtuelle).
 * Chaque annonce est décomposée en mises réelles du tapis (plein, cheval,
 * transversale, carré) avec les paiements exacts 35:1 / 17:1 / 11:1 / 8:1.
 * Pour toute mise, le RTP théorique reste 36/37 = 97,30 %.
 */
export type AnnouncedKind = 'voisins' | 'tiers' | 'orphelins' | 'neighbors';

export interface AnnouncedComponent {
  type: RouletteBetType;
  numbers: number[];
  units: number;
}

export interface AnnouncedDef {
  kind: AnnouncedKind;
  fr: string;
  en: string;
  units: number;
  numbersCount: number;
  components: (chosen?: number) => AnnouncedComponent[];
}

/** Numéros voisins d'un pivot sur le cylindre (pivot + 2 de chaque côté). */
export function wheelNeighbours(number: number, span = 2): number[] {
  const n = ((Math.round(number) % 37) + 37) % 37;
  const idx = ROULETTE_WHEEL_ORDER.indexOf(n);
  const out: number[] = [];
  for (let d = -span; d <= span; d++) {
    out.push(ROULETTE_WHEEL_ORDER[(idx + d + 37) % 37] as number);
  }
  return out;
}

const VOISINS_COMPONENTS: AnnouncedComponent[] = [
  { type: 'street', numbers: [0, 2, 3], units: 2 },
  { type: 'split', numbers: [4, 7], units: 1 },
  { type: 'split', numbers: [12, 15], units: 1 },
  { type: 'split', numbers: [18, 21], units: 1 },
  { type: 'split', numbers: [19, 22], units: 1 },
  { type: 'corner', numbers: [25, 26, 28, 29], units: 2 },
  { type: 'split', numbers: [32, 35], units: 1 },
];

const TIERS_COMPONENTS: AnnouncedComponent[] = [
  { type: 'split', numbers: [5, 8], units: 1 },
  { type: 'split', numbers: [10, 11], units: 1 },
  { type: 'split', numbers: [13, 16], units: 1 },
  { type: 'split', numbers: [23, 24], units: 1 },
  { type: 'split', numbers: [27, 30], units: 1 },
  { type: 'split', numbers: [33, 36], units: 1 },
];

const ORPHELINS_COMPONENTS: AnnouncedComponent[] = [
  { type: 'straight', numbers: [1], units: 1 },
  { type: 'split', numbers: [6, 9], units: 1 },
  { type: 'split', numbers: [14, 17], units: 1 },
  { type: 'split', numbers: [17, 20], units: 1 },
  { type: 'split', numbers: [31, 34], units: 1 },
];

export const ANNOUNCED_DEFS: readonly AnnouncedDef[] = [
  { kind: 'voisins', fr: 'Voisins du zéro', en: 'Neighbours of zero', units: 9, numbersCount: 17, components: () => VOISINS_COMPONENTS },
  { kind: 'tiers', fr: 'Tiers du cylindre', en: 'Thirds of the wheel', units: 6, numbersCount: 12, components: () => TIERS_COMPONENTS },
  { kind: 'orphelins', fr: 'Orphelins', en: 'Orphans', units: 5, numbersCount: 8, components: () => ORPHELINS_COMPONENTS },
  {
    kind: 'neighbors',
    fr: 'Voisins en pleine piste',
    en: 'Full-track neighbours',
    units: 5,
    numbersCount: 5,
    components: (chosen = 0) => wheelNeighbours(chosen).map((n) => ({ type: 'straight' as RouletteBetType, numbers: [n], units: 1 })),
  },
];

export function announcedDef(kind: AnnouncedKind): AnnouncedDef {
  return ANNOUNCED_DEFS.find((d) => d.kind === kind) as AnnouncedDef;
}

export function announcedComponents(kind: AnnouncedKind, chosen = 0): AnnouncedComponent[] {
  return announcedDef(kind).components(chosen).map((c) => ({ ...c, numbers: [...c.numbers] }));
}

/** Numéros couverts par l'annonce (ensemble trié). */
export function announcedNumbers(kind: AnnouncedKind, chosen = 0): number[] {
  const set = new Set<number>();
  for (const c of announcedComponents(kind, chosen)) for (const n of c.numbers) set.add(n);
  return [...set].sort((a, b) => a - b);
}

/** Mises réelles à poser sur le tapis pour une annonce et une valeur de jeton. */
export function announcedBets(kind: AnnouncedKind, unit: number, chosen = 0): RouletteBet[] {
  const u = Math.max(1, Math.round(unit));
  return announcedComponents(kind, chosen).map((c, i) => {
    const sorted = [...c.numbers].sort((a, b) => a - b);
    return {
      key: `ann-${kind}-${chosen}-${i}-${c.type}:${sorted.join(',')}`,
      type: c.type,
      numbers: sorted,
      amount: u * c.units,
      label: `${announcedDef(kind).fr} · ${c.type} ${sorted.join('-')}`,
    };
  });
}

export interface AnnouncedEvaluation {
  kind: AnnouncedKind;
  chosen: number;
  unit: number;
  result: number;
  totalStaked: number;
  totalReturned: number;
  net: number;
  won: boolean;
}

/** Évalue une annonce pour un numéro sorti, avec les paiements exacts du tapis. */
export function evaluateAnnounced(kind: AnnouncedKind, result: number, unit: number, chosen = 0): AnnouncedEvaluation {
  const bets = announcedBets(kind, unit, chosen);
  const evalRound = evaluateRoulette(bets, result);
  return {
    kind,
    chosen,
    unit: Math.max(1, Math.round(unit)),
    result,
    totalStaked: evalRound.totalBet,
    totalReturned: evalRound.totalReturned,
    net: evalRound.net,
    won: evalRound.totalReturned > 0,
  };
}

/** Paiement maximal (retour total) pour une annonce et une valeur de jeton. */
export function announcedMaxReturn(kind: AnnouncedKind, unit: number, chosen = 0): number {
  let max = 0;
  for (let n = 0; n <= 36; n++) {
    const e = evaluateAnnounced(kind, n, unit, chosen);
    if (e.totalReturned > max) max = e.totalReturned;
  }
  return max;
}

/**
 * Disposition réelle du tapis : 0 à gauche, puis 3 colonnes et 12 rangées,
 * la rangée du haut étant 3-2-1 et celle du bas 36-35-34.
 */
export function realTableRows(): number[][] {
  const rows: number[][] = [];
  for (let r = 0; r < 12; r++) {
    const high = 3 + r * 3;
    rows.push([high, high - 1, high - 2]);
  }
  return rows;
}

export const ANNOUNCED_RULES_FR =
  'Mises annoncées de la roulette française : Voisins du zéro (9 jetons, 17 numéros : 2 sur 0-2-3, 1 sur 4-7, 12-15, 18-21, 19-22, 2 sur le carré 25-26-28-29, 1 sur 32-35), ' +
  'Tiers du cylindre (6 jetons, 12 numéros : 1 sur chaque cheval 5-8, 10-11, 13-16, 23-24, 27-30, 33-36), ' +
  'Orphelins (5 jetons, 8 numéros : 1 plein sur 1 et 1 sur chaque cheval 6-9, 14-17, 17-20, 31-34), ' +
  'Voisins en pleine piste (5 jetons en plein sur le numéro choisi et ses 4 voisins du cylindre). ' +
  'Chaque annonce est posée comme des mises réelles du tapis ; le RTP est 36/37 = 97,30 % sur toutes les annonces.';

export const ANNOUNCED_RULES_EN =
  'French roulette call bets: Neighbours of zero (9 chips, 17 numbers: 2 on 0-2-3, 1 on 4-7, 12-15, 18-21, 19-22, 2 on corner 25-26-28-29, 1 on 32-35), ' +
  'Thirds of the wheel (6 chips, 12 numbers: 1 on each split 5-8, 10-11, 13-16, 23-24, 27-30, 33-36), ' +
  'Orphans (5 chips, 8 numbers: 1 straight on 1 and 1 on each split 6-9, 14-17, 17-20, 31-34), ' +
  'Full-track neighbours (5 straight chips on the chosen number and its 4 wheel neighbours). ' +
  'Every call bet is placed as real table bets; RTP is 36/37 = 97.30% on all of them.';
