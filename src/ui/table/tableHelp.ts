import type { TableGameKind } from '../../games/tableStore';

/**
 * Phase 40 — aide rapide contextuelle : règles courtes de la table où l'on est
 * et rappel des raccourcis clavier cohérents (Espace = action principale,
 * H = tirer, S = rester, chiffres = jetons ou choix, V = cadrage, T = plan).
 */
export type QuickHelpId = TableGameKind | 'quiz' | 'switch' | 'auction' | 'cascades' | 'baccarat-royal' | 'machine' | 'threecard' | 'letitride' | 'caribbeanstud' | 'casinowar';

export interface QuickShortcut {
  /** Touches affichées (ex. ['Espace'], ['H'], ['1', '…', '6']). */
  keys: string[];
  fr: string;
  en: string;
}

export interface QuickHelpDef {
  titleFr: string;
  titleEn: string;
  rulesFr: string[];
  rulesEn: string[];
  shortcuts: QuickShortcut[];
}

const GLOBAL_HELP: QuickShortcut = { keys: ['T'], fr: 'Voyage rapide (plan des salles)', en: 'Fast travel (room map)' };

const SHARED_TOP: QuickShortcut = { keys: ['V'], fr: 'Vue de dessus / vue au siège', en: 'Top view / seat view' };

export const QUICK_HELP: Record<QuickHelpId, QuickHelpDef> = {
  roulette: {
    titleFr: 'Roulette européenne',
    titleEn: 'European roulette',
    rulesFr: [
      '37 numéros (0 à 36) : un seul zéro, sans prison.',
      'Plein 35:1, cheval 17:1, douzaine et colonne 2:1, chances simples 1:1.',
      'Choisissez un jeton, cliquez une case du tapis pour miser, puis lancez la bille.',
    ],
    rulesEn: [
      '37 numbers (0 to 36): single zero, no prison.',
      'Straight 35:1, split 17:1, dozen and column 2:1, even-money bets 1:1.',
      'Pick a chip, click a spot on the layout to bet, then spin the ball.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Lancer la bille', en: 'Spin the ball' },
      { keys: ['1', '…', '6'], fr: 'Choisir la valeur du jeton', en: 'Pick the chip value' },
      SHARED_TOP,
      GLOBAL_HELP,
    ],
  },
  blackjack: {
    titleFr: 'Blackjack',
    titleEn: 'Blackjack',
    rulesFr: [
      'Approchez-vous de 21 sans dépasser ; le croupier tire à 16 et reste à 17.',
      'Blackjack naturel payé 3:2, assurance 2:1, doubler et séparer autorisés.',
      'Touchez vos cartes sur le tapis pour tirer une carte.',
    ],
    rulesEn: [
      'Get close to 21 without busting; the dealer hits 16 and stands on 17.',
      'Natural blackjack pays 3:2, insurance 2:1, double and split allowed.',
      'Tap your cards on the felt to hit.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Distribuer / rejouer', en: 'Deal / play again' },
      { keys: ['H'], fr: 'Tirer', en: 'Hit' },
      { keys: ['S'], fr: 'Rester', en: 'Stand' },
      { keys: ['D'], fr: 'Doubler', en: 'Double' },
      { keys: ['P'], fr: 'Séparer', en: 'Split' },
      { keys: ['1', '…', '5'], fr: 'Choisir un jeton', en: 'Pick a chip' },
      SHARED_TOP,
      GLOBAL_HELP,
    ],
  },
  baccarat: {
    titleFr: 'Baccara Punto Banco',
    titleEn: 'Punto Banco Baccarat',
    rulesFr: [
      'Le plus proche de 9 gagne : Joueur 1:1, Banque 0,95:1, Égalité 8:1.',
      'Sur une égalité, les mises Joueur et Banque sont rendues.',
      'Choisissez un jeton puis cliquez Joueur, Banque ou Égalité sur le tapis.',
    ],
    rulesEn: [
      'Closest to 9 wins: Player 1:1, Banker 0.95:1, Tie 8:1.',
      'On a tie, Player and Banker stakes are returned.',
      'Pick a chip then click Player, Banker or Tie on the felt.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Distribuer la main', en: 'Deal the hand' },
      { keys: ['1', '…', '5'], fr: 'Choisir un jeton', en: 'Pick a chip' },
      SHARED_TOP,
      GLOBAL_HELP,
    ],
  },
  poker: {
    titleFr: 'Poker Texas Hold’em',
    titleEn: 'Texas Hold’em Poker',
    rulesFr: [
      'Deux cartes privées, puis le flop, le tour et la rivière au centre.',
      'Meilleure main de 5 cartes sur 7 ; à égalité le pot est partagé.',
      'À votre tour : se coucher, parler, suivre, relancer ou tapis. Cliquez vos cartes pour parler/suivre.',
    ],
    rulesEn: [
      'Two hole cards, then the flop, turn and river in the middle.',
      'Best 5-card hand out of 7 wins; ties split the pot.',
      'On your turn: fold, check, call, raise or go all-in. Click your cards to check/call.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Main suivante (après le résultat)', en: 'Next hand (after showdown)' },
      { keys: ['F'], fr: 'Se coucher', en: 'Fold' },
      { keys: ['C'], fr: 'Parler / suivre', en: 'Check / call' },
      { keys: ['R'], fr: 'Relancer', en: 'Raise' },
      { keys: ['A'], fr: 'Tapis', en: 'All-in' },
      SHARED_TOP,
      GLOBAL_HELP,
    ],
  },
  craps: {
    titleFr: 'Craps',
    titleEn: 'Craps',
    rulesFr: [
      'Au come-out, 7 ou 11 gagne la Pass Line, 2, 3 ou 12 la perd.',
      'Sinon le total devient le point : répétez-le avant un 7 pour gagner.',
      'Choisissez un jeton puis cliquez une zone du tapis pour miser.',
    ],
    rulesEn: [
      'On the come-out, 7 or 11 wins the Pass Line, 2, 3 or 12 loses.',
      'Otherwise the total becomes the point: repeat it before a 7 to win.',
      'Pick a chip then click a spot on the felt to bet.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Lancer les dés', en: 'Roll the dice' },
      { keys: ['1', '…', '5'], fr: 'Choisir un jeton', en: 'Pick a chip' },
      SHARED_TOP,
      GLOBAL_HELP,
    ],
  },
  switch: {
    titleFr: 'Blackjack Switch',
    titleEn: 'Blackjack Switch',
    rulesFr: [
      'Deux mains à la même mise ; le blackjack paie 1:1.',
      'Avant de tirer, échangez une fois la seconde carte entre vos deux mains.',
      'Un 22 du croupier pousse vos mains non sautées (sauf blackjack naturel).',
    ],
    rulesEn: [
      'Two hands with the same bet; blackjack pays 1:1.',
      'Before hitting, swap the second card between both hands once.',
      'A dealer 22 pushes your non-busted hands (except a natural blackjack).',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Distribuer / nouvelle manche', en: 'Deal / new round' },
      { keys: ['H'], fr: 'Tirer (main active)', en: 'Hit (active hand)' },
      { keys: ['S'], fr: 'Rester (main active)', en: 'Stand (active hand)' },
      { keys: ['D'], fr: 'Doubler', en: 'Double' },
      { keys: ['X'], fr: 'Échanger la 2e carte', en: 'Swap 2nd card' },
      { keys: ['1', '…', '6'], fr: 'Choisir la mise par main', en: 'Pick the bet per hand' },
      SHARED_TOP,
      GLOBAL_HELP,
    ],
  },
  quiz: {
    titleFr: 'Le Grand Quiz du Royal',
    titleEn: 'The Royal Grand Quiz',
    rulesFr: [
      '10 questions tirées parmi 120, 4 choix et une seule bonne réponse.',
      'Chaque bonne réponse paie 6 RC et verse 2 RC dans la cagnotte ; 10/10 remporte la cagnotte.',
      'Trois jokers : 50/50, Public et Passer. Touchez directement une réponse à l’écran.',
    ],
    rulesEn: [
      '10 questions drawn from 120, 4 choices and one correct answer.',
      'Each correct answer pays 6 RC and adds 2 RC to the jackpot; 10/10 wins the jackpot.',
      'Three jokers: 50/50, Audience and Skip. Tap an answer directly on screen.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Commencer / question suivante / rejouer', en: 'Start / next question / replay' },
      { keys: ['1', '…', '4'], fr: 'Choisir la réponse A à D', en: 'Pick answer A to D' },
      GLOBAL_HELP,
    ],
  },
  auction: {
    titleFr: 'La Vente aux enchères',
    titleEn: 'The Auction Sale',
    rulesFr: [
      '18 lots uniques, 5 lots par vente, chrono de 20 s avec clôture douce à 8 s.',
      'Trois enchérisseurs IA (prudente, agressive, bluffeuse) avec budget et tempérament.',
      'Le plus offrant à la fin du chrono remporte le lot ; tout se règle en Royal Chips.',
    ],
    rulesEn: [
      '18 unique lots, 5 lots per sale, 20 s timer with soft close at 8 s.',
      'Three AI bidders (cautious, aggressive, bluffer) with budget and temperament.',
      'The highest bidder when the timer ends wins the lot; all in Royal Chips.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Ouvrir la vente / enchérir / lot suivant', en: 'Open sale / bid / next lot' },
      { keys: ['P'], fr: 'Passer ce lot', en: 'Pass this lot' },
      GLOBAL_HELP,
    ],
  },
  cascades: {
    titleFr: 'Cascades',
    titleEn: 'Cascades',
    rulesFr: [
      '5 rouleaux × 3 rangées, 10 lignes de paiement, l’Étoile est un joker.',
      'Les symboles gagnants disparaissent : chaque cascade monte le multiplicateur (×1 à ×8).',
      '3 symboles Bonus ou plus déclenchent des tours gratuits à ×2.',
    ],
    rulesEn: [
      '5 reels × 3 rows, 10 paylines, the Star is a wild.',
      'Winning symbols vanish: each cascade raises the multiplier (×1 to ×8).',
      '3+ Bonus symbols trigger free spins at ×2.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Tourner', en: 'Spin' },
      { keys: ['1', '…', '4'], fr: 'Choisir la mise', en: 'Pick the bet' },
      GLOBAL_HELP,
    ],
  },
  'baccarat-royal': {
    titleFr: 'Baccarat Royal',
    titleEn: 'Royal Baccarat',
    rulesFr: [
      'Punto Banco 6 jeux : le plus proche de 9 gagne.',
      'Joueur 1:1, Banque 0,95:1, Égalité 8:1 ; sur égalité, Joueur et Banque sont rendus.',
      'Pari annexe Paire Royale 11:1 : les deux premières cartes du Joueur ont le même rang.',
    ],
    rulesEn: [
      '6-deck Punto Banco: closest to 9 wins.',
      'Player 1:1, Banker 0.95:1, Tie 8:1; on a tie, Player and Banker are returned.',
      'Royal Pair side bet 11:1: the Player’s first two cards share the same rank.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Distribuer la main', en: 'Deal the hand' },
      { keys: ['1', '…', '5'], fr: 'Choisir la valeur du jeton', en: 'Pick the chip value' },
      SHARED_TOP,
      GLOBAL_HELP,
    ],
  },
  threecard: {
    titleFr: 'Three Card Poker · Le Stud',
    titleEn: 'Three Card Poker · Le Stud',
    rulesFr: [
      'Ante + Play (mise Play = Ante), cote 1:1 ; le croupier se qualifie avec Dame ou mieux.',
      'Croupier non qualifié : le Play paie 1:1 et l’Ante est rendu. Fold : l’Ante est perdu.',
      'Pair Plus optionnel : paire 1:1, couleur 4:1, suite 6:1, brelan 30:1, quinte flush 40:1.',
      'Bonus Ante 5-4-1 (si vous jouez) : quinte flush 5:1, brelan 4:1, suite 1:1.',
      'Stratégie simple : jouer avec Dame-6-4 ou mieux, sinon se coucher.',
    ],
    rulesEn: [
      'Ante + Play (Play bet = Ante), 1:1 payout; the dealer qualifies with Queen or better.',
      'Dealer not qualified: Play pays 1:1 and the Ante is returned. Fold: the Ante is lost.',
      'Optional Pair Plus: pair 1:1, flush 4:1, straight 6:1, three of a kind 30:1, straight flush 40:1.',
      '5-4-1 ante bonus (when you play): straight flush 5:1, three of a kind 4:1, straight 1:1.',
      'Simple strategy: play with Queen-6-4 or better, otherwise fold.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Distribuer / jouer (Play)', en: 'Deal / play' },
      { keys: ['F'], fr: 'Se coucher (Fold)', en: 'Fold' },
      { keys: ['1', '…', '5'], fr: 'Choisir la valeur du jeton', en: 'Pick the chip value' },
      SHARED_TOP,
      GLOBAL_HELP,
    ],
  },
  letitride: {
    titleFr: 'Let It Ride · Le Stud',
    titleEn: 'Let It Ride · Le Stud',
    rulesFr: [
      'Trois mises égales ; la mise 1 reste toujours, deux retraits possibles.',
      'Retrait de la mise 2 après vos 3 cartes, puis de la mise 3 après la 1re carte du croupier.',
      'Le croupier reçoit 2 cartes partagées ; votre main de 5 cartes est payée selon la table.',
      'Table : paire de 10 ou mieux 1:1, deux paires 2:1, brelan 3:1, suite 5:1, couleur 8:1, full 11:1, carré 50:1, quinte flush 200:1, quinte flush royale 1000:1.',
      'Stratégie simple : retirer la mise 2 sans paire de 10 ni mieux, retirer la mise 3 sans paire ou mieux.',
    ],
    rulesEn: [
      'Three equal bets; bet 1 always stays, two withdrawals are possible.',
      'Withdraw bet 2 after your 3 cards, then bet 3 after the dealer’s 1st card.',
      'The dealer gets 2 shared cards; your 5-card hand pays according to the paytable.',
      'Paytable: pair of tens or better 1:1, two pair 2:1, three of a kind 3:1, straight 5:1, flush 8:1, full house 11:1, four of a kind 50:1, straight flush 200:1, royal flush 1000:1.',
      'Simple strategy: withdraw bet 2 without a pair of tens or better, withdraw bet 3 without a pair or better.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Distribuer / garder la mise / main suivante', en: 'Deal / keep bet / next hand' },
      { keys: ['1', '…', '5'], fr: 'Choisir la valeur du jeton', en: 'Pick the chip value' },
      SHARED_TOP,
      GLOBAL_HELP,
    ],
  },
  caribbeanstud: {
    titleFr: 'Caribbean Stud Poker · Le Cercle',
    titleEn: 'Caribbean Stud Poker · Le Cercle',
    rulesFr: [
      'Ante obligatoire, 5 cartes pour vous et 5 pour le croupier dont une visible ; relance 2× l’Ante ou abandon.',
      'Abandon : l’Ante est perdu. Le croupier se qualifie avec As-Roi ou mieux (paire ou main supérieure).',
      'Croupier non qualifié : l’Ante paie 1:1 et la relance est rendue (aucun bonus de table).',
      'Croupier qualifié et main gagnante : Ante 1:1 ; relance : deux paires 2:1, brelan 3:1, suite 4:1, couleur 5:1, full 7:1, carré 20:1, quinte flush 50:1, royale 100:1.',
      'Stratégie simple : relancer avec une paire ou mieux ; sans paire, relancer seulement avec As-Roi (selon la carte visible du croupier), sinon abandonner.',
    ],
    rulesEn: [
      'Mandatory Ante, 5 cards for you and 5 for the dealer with one face up; raise 2× the Ante or fold.',
      'Fold: the Ante is lost. The dealer qualifies with Ace-King or better (a pair or higher).',
      'Dealer not qualified: the Ante pays 1:1 and the raise is returned (no table bonus).',
      'Dealer qualified and winning hand: Ante 1:1; raise: two pair 2:1, three of a kind 3:1, straight 4:1, flush 5:1, full house 7:1, four of a kind 20:1, straight flush 50:1, royal 100:1.',
      'Simple strategy: raise with a pair or better; without a pair, raise only with Ace-King (depending on the dealer upcard), otherwise fold.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Distribuer / relancer (2×)', en: 'Deal / raise (2×)' },
      { keys: ['F'], fr: 'Abandonner', en: 'Fold' },
      { keys: ['1', '…', '5'], fr: 'Choisir la valeur du jeton', en: 'Pick the chip value' },
      SHARED_TOP,
      GLOBAL_HELP,
    ],
  },
  casinowar: {
    titleFr: 'Casino War · Le Cercle',
    titleEn: 'Casino War · Le Cercle',
    rulesFr: [
      'Une carte au joueur, une au croupier : la plus haute gagne 1:1 (As fort, les couleurs ne comptent pas).',
      'Égalité : deux choix. Abandon : vous récupérez la moitié de l’Ante (arrondie au RC inférieur).',
      'Bataille : vous ajoutez une mise égale à l’Ante, le croupier brûle 3 cartes puis une seconde carte à chacun ; carte égale ou supérieure gagne (Ante rendu, relance 1:1).',
      'Pari d’égalité optionnel 10:1 : il gagne si les deux premières cartes sont de même rang (retour 11×).',
      'Stratégie : aller à la bataille en cas d’égalité (coûte moins cher que l’abandon) ; le pari d’égalité reste un pari de démonstration.',
    ],
    rulesEn: [
      'One card to the player, one to the dealer: the highest wins 1:1 (Ace high, suits do not count).',
      'Tie: two choices. Surrender: you get half the Ante back (rounded down).',
      'War: you add a bet equal to the Ante, the dealer burns 3 cards then deals a second card to each; equal or higher card wins (Ante returned, raise paid 1:1).',
      'Optional tie bet 10:1: wins if the first two cards share the same rank (11× returned).',
      'Strategy: go to war on a tie (cheaper than surrender); the tie bet is a demonstration bet.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Distribuer / bataille', en: 'Deal / war' },
      { keys: ['F'], fr: 'Abandonner (sur égalité)', en: 'Surrender (on a tie)' },
      { keys: ['1', '…', '5'], fr: 'Choisir la valeur du jeton', en: 'Pick the chip value' },
      SHARED_TOP,
      GLOBAL_HELP,
    ],
  },
  machine: {
    titleFr: 'Machine à sous',
    titleEn: 'Slot machine',
    rulesFr: [
      'Réglez la mise par ligne et le nombre de lignes actives, puis lancez les rouleaux.',
      'Les lignes gagnantes s’allument sur la machine et le gain est crédité sur votre solde.',
      'Chaque mise alimente la cagnotte progressive (ou commune) affichée en haut.',
    ],
    rulesEn: [
      'Set the bet per line and active lines, then spin the reels.',
      'Winning lines light up on the machine and the win is credited to your balance.',
      'Every bet feeds the progressive (or shared) jackpot shown at the top.',
    ],
    shortcuts: [
      { keys: ['Espace'], fr: 'Tourner', en: 'Spin' },
      { keys: ['T'], fr: 'Voyage rapide (plan des salles)', en: 'Fast travel (room map)' },
    ],
  },
};

export function quickHelpFor(id: QuickHelpId): QuickHelpDef {
  return QUICK_HELP[id];
}

/** Raccourcis affichés dans le petit rappel permanent (4 maximum, les plus utiles). */
export function reminderShortcuts(id: QuickHelpId, max = 4): QuickShortcut[] {
  return QUICK_HELP[id].shortcuts.slice(0, max);
}

/** Libellé lisible des touches d'un raccourci (« 1–6 », « Espace »…). */
export function shortcutKeysLabel(sc: QuickShortcut): string {
  if (sc.keys.length > 1 && sc.keys[1] === '…') return `${sc.keys[0]}–${sc.keys[sc.keys.length - 1]}`;
  return sc.keys.join(' / ');
}
