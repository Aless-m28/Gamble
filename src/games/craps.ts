import type { Rng } from '../slots/rng';

/**
 * Craps — logique pure (Phase 4b).
 * Deux dés, phase come-out / point établi, 7-out.
 * Mises : Pass Line, Don't Pass, Come, Don't Come, Odds Pass, Odds Don't, Place 6 et Place 8.
 * Paiements : Pass / Don't Pass / Come / Don't Come 1:1 ; Odds Pass 2:1 (4/10), 3:2 (5/9), 6:5 (6/8) ;
 * Odds Don't inverses (1:2, 2:3, 5:6) ; Place 6/8 7:6 ; Don't Pass / Don't Come : 12 annule (push).
 * Les mises gagnantes (et perdantes) sont retirées et réglées à chaque lancer.
 */

export type CrapsPhase = 'comeout' | 'point';

export type CrapsBetKind =
  | 'pass'
  | 'dontPass'
  | 'come'
  | 'dontCome'
  | 'oddsPass'
  | 'oddsDont'
  | 'place6'
  | 'place8';

export interface CrapsPointBet {
  point: number;
  amount: number;
}

export interface CrapsBets {
  pass: number;
  dontPass: number;
  /** Mises Come en attente du prochain lancer. */
  come: number;
  dontCome: number;
  /** Odds sur la mise Pass Line / Don't Pass, valides seulement point établi. */
  oddsPass: number;
  oddsDont: number;
  /** Mises Come / Don't Come ayant trouvé leur numéro. */
  comePoints: CrapsPointBet[];
  dontComePoints: CrapsPointBet[];
  place6: number;
  place8: number;
}

export interface CrapsPayoutLine {
  key: string;
  label: string;
  bet: number;
  returned: number;
  net: number;
  result: 'win' | 'lose' | 'push';
}

export interface CrapsRollOutcome {
  dice: [number, number];
  total: number;
  phaseBefore: CrapsPhase;
  pointBefore: number | null;
  phaseAfter: CrapsPhase;
  pointAfter: number | null;
  events: string[];
  lines: CrapsPayoutLine[];
  /** Total des mises réglées (gagnées ou perdues) sur ce lancer. */
  totalStaked: number;
  /** Total crédité (mises rendues + gains + pushes). */
  totalReturned: number;
  betsAfter: CrapsBets;
  sevenOut: boolean;
  pointMade: boolean;
}

export function emptyCrapsBets(): CrapsBets {
  return {
    pass: 0,
    dontPass: 0,
    come: 0,
    dontCome: 0,
    oddsPass: 0,
    oddsDont: 0,
    comePoints: [],
    dontComePoints: [],
    place6: 0,
    place8: 0,
  };
}

export function cloneCrapsBets(bets: CrapsBets): CrapsBets {
  return {
    ...bets,
    comePoints: bets.comePoints.map((p) => ({ ...p })),
    dontComePoints: bets.dontComePoints.map((p) => ({ ...p })),
  };
}

/** Total des mises encore en jeu (non réglées). */
export function crapsAtRisk(bets: CrapsBets): number {
  return (
    bets.pass +
    bets.dontPass +
    bets.come +
    bets.dontCome +
    bets.oddsPass +
    bets.oddsDont +
    bets.place6 +
    bets.place8 +
    bets.comePoints.reduce((s, p) => s + p.amount, 0) +
    bets.dontComePoints.reduce((s, p) => s + p.amount, 0)
  );
}

export function rollDice(rng: Rng): [number, number] {
  const d1 = 1 + Math.min(5, Math.floor(rng() * 6));
  const d2 = 1 + Math.min(5, Math.floor(rng() * 6));
  return [d1, d2];
}

/** Montant rendu (mise incluse) d'une mise Odds Pass gagnante. */
export function passOddsReturn(point: number, stake: number): number {
  if (point === 4 || point === 10) return stake + stake * 2;
  if (point === 5 || point === 9) return stake + Math.floor((stake * 3) / 2);
  return stake + Math.floor((stake * 6) / 5);
}

/** Montant rendu (mise incluse) d'une mise Odds Don't gagnante. */
export function dontOddsReturn(point: number, stake: number): number {
  if (point === 4 || point === 10) return stake + Math.floor(stake / 2);
  if (point === 5 || point === 9) return stake + Math.floor((stake * 2) / 3);
  return stake + Math.floor((stake * 5) / 6);
}

/** Montant rendu (mise incluse) d'une mise Place 6 ou 8 gagnante (7:6). */
export function placeReturn(stake: number): number {
  return stake + Math.floor((stake * 7) / 6);
}

export function isPointNumber(total: number): boolean {
  return total === 4 || total === 5 || total === 6 || total === 8 || total === 9 || total === 10;
}

/**
 * Résout un lancer de dés : met à jour phase, point et mises, et calcule les paiements.
 * Fonction pure : `bets` n'est pas modifié.
 */
export function resolveCrapsRoll(
  phase: CrapsPhase,
  point: number | null,
  betsIn: CrapsBets,
  diceIn: [number, number] | number,
): CrapsRollOutcome {
  const dice: [number, number] = typeof diceIn === 'number' ? [diceIn, 0] : [diceIn[0], diceIn[1]];
  const total = typeof diceIn === 'number' ? diceIn : diceIn[0] + diceIn[1];
  const b = cloneCrapsBets(betsIn);
  const lines: CrapsPayoutLine[] = [];
  const events: string[] = [];
  let phaseAfter: CrapsPhase = phase;
  let pointAfter: number | null = point;
  let sevenOut = false;
  let pointMade = false;

  const win = (key: string, label: string, bet: number, returned: number): void => {
    lines.push({ key, label, bet, returned, net: returned - bet, result: 'win' });
  };
  const lose = (key: string, label: string, bet: number): void => {
    lines.push({ key, label, bet, returned: 0, net: -bet, result: 'lose' });
  };
  const push = (key: string, label: string, bet: number): void => {
    lines.push({ key, label, bet, returned: bet, net: 0, result: 'push' });
  };

  const resolvePlace = (): void => {
    if (b.place6 > 0) {
      if (total === 6) {
        win('place6', 'Place 6', b.place6, placeReturn(b.place6));
        b.place6 = 0;
      } else if (total === 7) {
        lose('place6', 'Place 6', b.place6);
        b.place6 = 0;
      }
    }
    if (b.place8 > 0) {
      if (total === 8) {
        win('place8', 'Place 8', b.place8, placeReturn(b.place8));
        b.place8 = 0;
      } else if (total === 7) {
        lose('place8', 'Place 8', b.place8);
        b.place8 = 0;
      }
    }
  };

  const resolveComeWaiting = (): void => {
    if (b.come > 0) {
      if (total === 7 || total === 11) {
        win('come', 'Come', b.come, b.come * 2);
        b.come = 0;
      } else if (total === 2 || total === 3 || total === 12) {
        lose('come', 'Come', b.come);
        b.come = 0;
      } else if (isPointNumber(total)) {
        b.comePoints.push({ point: total, amount: b.come });
        b.come = 0;
      }
    }
    if (b.dontCome > 0) {
      if (total === 2 || total === 3) {
        win('dontCome', 'Don’t Come', b.dontCome, b.dontCome * 2);
        b.dontCome = 0;
      } else if (total === 12) {
        push('dontCome', 'Don’t Come', b.dontCome);
        b.dontCome = 0;
      } else if (total === 7 || total === 11) {
        lose('dontCome', 'Don’t Come', b.dontCome);
        b.dontCome = 0;
      } else if (isPointNumber(total)) {
        b.dontComePoints.push({ point: total, amount: b.dontCome });
        b.dontCome = 0;
      }
    }
  };

  // Mises Come / Don't Come ayant déjà trouvé leur numéro : elles se règlent AVANT
  // que les mises Come en attente ne voyagent sur le numéro sorti à ce lancer.
  const resolveComePoints = (): void => {
    const remainingCome: CrapsPointBet[] = [];
    for (const cp of b.comePoints) {
      if (total === cp.point) win('comePoint', `Come ${cp.point}`, cp.amount, cp.amount * 2);
      else if (total === 7) lose('comePoint', `Come ${cp.point}`, cp.amount);
      else remainingCome.push(cp);
    }
    b.comePoints = remainingCome;
    const remainingDontCome: CrapsPointBet[] = [];
    for (const cp of b.dontComePoints) {
      if (total === 7) win('dontComePoint', `Don’t Come ${cp.point}`, cp.amount, cp.amount * 2);
      else if (total === cp.point) lose('dontComePoint', `Don’t Come ${cp.point}`, cp.amount);
      else remainingDontCome.push(cp);
    }
    b.dontComePoints = remainingDontCome;
  };

  if (phase === 'comeout' || point === null) {
    // ---- Come-out
    if (b.pass > 0) {
      if (total === 7 || total === 11) {
        win('pass', 'Pass Line', b.pass, b.pass * 2);
        b.pass = 0;
      } else if (total === 2 || total === 3 || total === 12) {
        lose('pass', 'Pass Line', b.pass);
        b.pass = 0;
      }
    }
    if (b.dontPass > 0) {
      if (total === 2 || total === 3) {
        win('dontPass', 'Don’t Pass', b.dontPass, b.dontPass * 2);
        b.dontPass = 0;
      } else if (total === 12) {
        push('dontPass', 'Don’t Pass', b.dontPass);
        b.dontPass = 0;
      } else if (total === 7 || total === 11) {
        lose('dontPass', 'Don’t Pass', b.dontPass);
        b.dontPass = 0;
      }
    }
    resolveComePoints();
    resolveComeWaiting();
    resolvePlace();
    if (isPointNumber(total)) {
      phaseAfter = 'point';
      pointAfter = total;
      events.push(`Point établi : ${total}`);
    } else if (total === 7 || total === 11) {
      events.push(`Natural ${total} !`);
    } else {
      events.push(`Craps ${total} !`);
    }
  } else {
    // ---- Point établi
    if (b.pass > 0) {
      if (total === point) {
        win('pass', 'Pass Line', b.pass, b.pass * 2);
        b.pass = 0;
      } else if (total === 7) {
        lose('pass', 'Pass Line', b.pass);
        b.pass = 0;
      }
    }
    if (b.oddsPass > 0) {
      if (total === point) {
        win('oddsPass', `Odds Pass ${point}`, b.oddsPass, passOddsReturn(point, b.oddsPass));
        b.oddsPass = 0;
      } else if (total === 7) {
        lose('oddsPass', `Odds Pass ${point}`, b.oddsPass);
        b.oddsPass = 0;
      }
    }
    if (b.dontPass > 0) {
      if (total === 7) {
        win('dontPass', 'Don’t Pass', b.dontPass, b.dontPass * 2);
        b.dontPass = 0;
      } else if (total === point) {
        lose('dontPass', 'Don’t Pass', b.dontPass);
        b.dontPass = 0;
      }
    }
    if (b.oddsDont > 0) {
      if (total === 7) {
        win('oddsDont', `Odds Don’t ${point}`, b.oddsDont, dontOddsReturn(point, b.oddsDont));
        b.oddsDont = 0;
      } else if (total === point) {
        lose('oddsDont', `Odds Don’t ${point}`, b.oddsDont);
        b.oddsDont = 0;
      }
    }
    resolveComePoints();
    resolveComeWaiting();
    resolvePlace();

    if (total === 7) {
      phaseAfter = 'comeout';
      pointAfter = null;
      sevenOut = true;
      events.push(`7-out — le point ${point} est perdu`);
    } else if (total === point) {
      phaseAfter = 'comeout';
      pointAfter = null;
      pointMade = true;
      events.push(`Point ${point} répété !`);
    } else {
      events.push(`Point ${point} · lancer ${total}`);
    }
  }

  const totalStaked = lines.reduce((s, l) => s + l.bet, 0);
  const totalReturned = lines.reduce((s, l) => s + l.returned, 0);
  return {
    dice,
    total,
    phaseBefore: phase,
    pointBefore: point,
    phaseAfter,
    pointAfter,
    events,
    lines,
    totalStaked,
    totalReturned,
    betsAfter: b,
    sevenOut,
    pointMade,
  };
}

/** Libellé court d'un lancer pour l'historique de l'écran de table. */
export function rollLabel(outcome: CrapsRollOutcome): string {
  const dice = outcome.dice[1] > 0 ? `${outcome.dice[0]} + ${outcome.dice[1]} = ${outcome.total}` : '';
  return `${dice} · ${outcome.events.join(' · ')}`;
}

/** RTP théoriques du craps (en %) pour les mises simples et les cotes. */
export const CRAPS_RTP = {
  pass: 98.59,
  dontPass: 98.64,
  odds: 100,
  place6: 98.48,
  place8: 98.48,
} as const;

/** Explication honnête du RTP affichée dans l’interface et les règles. */
export const CRAPS_RTP_INFO = {
  fr: 'RTP Pass Line 98,59 % : 7 ou 11 au come-out gagne 1:1, 2/3/12 perd, puis le point doit être répété avant un 7 (probabilités réelles des deux dés, aucun résultat truqué). Don’t Pass 98,64 % (1:1, le 12 annule la mise). Les cotes sont payées aux cotes réelles (RTP 100 %) et Place 6/8 à 98,48 %.',
  en: 'Pass Line RTP 98.59%: 7 or 11 on the come-out wins 1:1, 2/3/12 loses, then the point must repeat before a 7 (true two-dice probabilities, no rigged roll). Don’t Pass 98.64% (1:1, 12 pushes). Odds pay true odds (100% RTP) and Place 6/8 pays 98.48%.',
} as const;

export const CRAPS_RULES =
  'Deux dés, deux phases : le come-out puis le point. ' +
  'Pass Line : 7 ou 11 au come-out gagne 1:1 ; 2, 3 ou 12 perd ; sinon le total devient le point, que vous gagnez s’il est répété avant un 7. ' +
  'Don’t Pass : l’inverse (2 ou 3 gagnent, 12 annule la mise, 7 ou 11 perdent au come-out). ' +
  'Come et Don’t Come se règlent comme Pass / Don’t Pass au lancer suivant, puis suivent leur propre numéro. ' +
  'Odds Pass (point établi uniquement) : 2:1 sur 4/10, 3:2 sur 5/9, 6:5 sur 6/8. Odds Don’t : 1:2, 2:3, 5:6. ' +
  'Place 6 et Place 8 paient 7:6 et perdent sur un 7. ' +
  'Un 7 pendant la phase de point est un 7-out : toutes les mises sont réglées et la table revient au come-out. ' +
  'Les mises gagnantes sont retirées et créditées à chaque lancer.';
