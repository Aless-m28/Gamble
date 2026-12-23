/**
 * Phase 27 — Contenu de l'aide « Comment jouer ».
 *
 * Chaque jeu et chaque salle possède une courte suite d'étapes. Les étapes sont
 * construites à partir de l'état réel de la table (phase, mises, tirage en cours)
 * et pointent un élément visible de l'écran via un sélecteur CSS. Le contenu est
 * pur (aucun accès au DOM ni aux stores) : il est testable directement.
 */

export type HelpLang = 'fr' | 'en';

export interface HelpStep {
  id: string;
  /** Sélecteurs CSS (séparés par des virgules) de l'élément réel à montrer. */
  target: string;
  title: string;
  body: string;
}

/** État minimal de l'écran, extrait des stores par HelpOverlay. */
export interface HelpContext {
  lang?: HelpLang;
  bjPhase?: string;
  roulettePhase?: string;
  rouletteBet?: number;
  baPhase?: string;
  crapsPhase?: string;
  crapsPoint?: number | null;
  pokerPhase?: string;
  slotPhase?: string;
  wheelSpinning?: boolean;
  wheelBets?: number;
  kenoPicks?: number;
  kenoDrawing?: boolean;
  sicboRolling?: boolean;
  sicboBets?: number;
  lotteryPicks?: number;
  precisionState?: string;
  videoPhase?: string;
  fortuneSpinning?: boolean;
  grandPhase?: string;
  grandActive?: boolean;
  tourPhase?: string;
  holdemPhase?: string;
  room?: string;
  prompt?: boolean;
  roomName?: string;
  roomDescription?: string;
}

export const GAME_HELP_IDS = [
  'blackjack',
  'roulette',
  'baccara',
  'craps',
  'poker',
  'machines',
  'roue',
  'keno',
  'sicbo',
  'videopoker',
  'bingo',
  'tournoi',
  'cabaret',
  'holdem',
  'precision',
  'challenge',
  'highcard',
] as const;

import { ROOM_HELP_IDS, roomHelpId, type RoomHelpId } from './roomHelp';
export { ROOM_HELP_IDS, roomHelpId };
export type { RoomHelpId };

export type GameHelpId = (typeof GAME_HELP_IDS)[number];
export type HelpId = GameHelpId | RoomHelpId;

const ROOM_TEXT: Record<string, { fr: string; en: string; tipFr: string; tipEn: string }> = {
  hall: {
    fr: 'Hall principal',
    en: 'Main hall',
    tipFr: 'Le hall et l’Avenue Royale relient les 21 salles. Approchez-vous d’un stand et touchez l’objet (ou E) pour ouvrir un jeu.',
    tipEn: 'The hall links all 18 rooms. Walk up to a stand and touch the object (or press E) to open a game.',
  },
  slots: {
    fr: 'Salle des machines à sous',
    en: 'Slot floor',
    tipFr: 'Chaque machine a sa mise, ses lignes et sa cagnotte. Touchez une machine pour jouer.',
    tipEn: 'Each machine has its own bet, lines and jackpot. Touch a machine to play.',
  },
  blackjack: {
    fr: 'Salle de blackjack',
    en: 'Blackjack room',
    tipFr: 'Trois tables de blackjack. Asseyez-vous à une table pour miser, tirer ou rester.',
    tipEn: 'Three blackjack tables. Sit at a table to bet, hit or stand.',
  },
  poker: {
    fr: 'Salle de poker',
    en: 'Poker room',
    tipFr: 'Tables Texas Hold’em : deux cartes privées, puis le flop, la turn et la river.',
    tipEn: 'Texas Hold’em tables: two hole cards, then the flop, turn and river.',
  },
  roulette: {
    fr: 'Salle de roulette',
    en: 'Roulette hall',
    tipFr: 'Roulette européenne à zéro unique : posez vos jetons sur le tapis puis lancez la bille.',
    tipEn: 'Single-zero European roulette: place chips on the layout, then spin the ball.',
  },
  craps: {
    fr: 'Salle de craps',
    en: 'Craps room',
    tipFr: 'Deux dés, deux phases : le come-out puis le point. Pariez sur Pass Line ou Don’t Pass.',
    tipEn: 'Two dice, two phases: come-out then the point. Bet Pass Line or Don’t Pass.',
  },
  tournaments: {
    fr: 'Salle des tournois',
    en: 'Tournament hall',
    tipFr: 'Inscrivez-vous à un tournoi programmé depuis le panneau des tournois.',
    tipEn: 'Enter a scheduled tournament from the tournaments panel.',
  },
  vip: {
    fr: 'Salon VIP',
    en: 'VIP lounge',
    tipFr: 'Baccara Punto Banco et tables privées dans un salon calme.',
    tipEn: 'Punto Banco baccarat and private tables in a quiet lounge.',
  },
  social: {
    fr: 'Espace social',
    en: 'Social lounge',
    tipFr: 'Retrouvez les activités sociales, les émotes et les amis depuis le menu.',
    tipEn: 'Find social activities, emotes and friends from the menu.',
  },
  bar: {
    fr: 'Bar',
    en: 'Bar',
    tipFr: 'Au bar : loterie virtuelle et mini-jeux de précision. Touchez la borne pour jouer.',
    tipEn: 'At the bar: virtual lottery and precision mini-games. Touch the terminal to play.',
  },
  astral: {
    fr: 'Salon Astral',
    en: 'Astral Lounge',
    tipFr: 'Cascade Astrale 243 et Tour de bonus Astral s’ouvrent depuis la machine et la roue 3D.',
    tipEn: 'Astral Cascade 243 and the Astral Bonus Wheel open from the 3D machine and wheel.',
  },
  taverne: {
    fr: 'Taverne du Pirate',
    en: 'Pirate Tavern',
    tipFr: 'Dés du Kraken, War et Baccara Banque : approchez-vous d’une table pour jouer.',
    tipEn: 'Kraken Dice, War and Baccarat Banque: walk up to a table to play.',
  },
  prestige: {
    fr: 'Salle Prestige',
    en: 'Prestige Room',
    tipFr: 'Tables haute limite : blackjack, roulette et poker avec des mises plus élevées.',
    tipEn: 'High-limit tables: blackjack, roulette and poker with higher stakes.',
  },
  cabaret: {
    fr: 'Cabaret d’Or',
    en: 'Golden Cabaret',
    tipFr: 'Le spectacle est automatique. Keno et Sic Bo se jouent sur les bornes du cabaret.',
    tipEn: 'The show plays automatically. Keno and Sic Bo are played at the cabaret terminals.',
  },
  belvedere: {
    fr: 'Le Belvédère',
    en: 'The Belvedere',
    tipFr: 'Salle haute limite débloquée au rang 3 : quatre tables avec vue sur le casino.',
    tipEn: 'High-limit room unlocked at rank 3: four tables overlooking the casino.',
  },
  turf: {
    fr: 'Le Turf',
    en: 'Le Turf',
    tipFr: 'Hippodrome couvert : approchez-vous du guichet près de l’entrée et touchez-le (ou E) pour parier sur la course en cours.',
    tipEn: 'Covered racecourse: walk up to the desk near the entrance and touch it (or press E) to bet on the current race.',
  },
};

function tr(ctx: HelpContext, fr: string, en: string): string {
  return ctx.lang === 'en' ? en : fr;
}

function step(id: string, target: string, title: string, body: string): HelpStep {
  return { id, target, title, body };
}

/** Construit les étapes d'aide adaptées à l'état réel de l'écran. */
export function buildHelpSteps(helpId: HelpId, ctx: HelpContext): HelpStep[] {
  const t = (fr: string, en: string) => tr(ctx, fr, en);

  if (helpId === 'room-turf') {
    // Étape 3 — fiche dédiée au Turf : où parier, les trois paris, le prélèvement de 15 %, le ticket.
    return [
      step(
        'turf-where',
        '[data-help="hud-room"], .turf-live__bet-btn',
        t('Parier au guichet', 'Bet at the desk'),
        t('Approchez-vous du guichet près de l’entrée et touchez-le, ou appuyez sur E. Le bouton « Parier au guichet » ouvre aussi la fiche.', 'Walk to the desk near the entrance and touch it, or press E. The “Bet at the desk” button also opens the sheet.'),
      ),
      step(
        'turf-bets',
        '.turf-bet, .turf-live',
        t('Trois paris', 'Three bets'),
        t('Trois paris : Gagnant (le cheval finit 1er), Placé (dans les 3 premiers). Couplé gagnant : deux chevaux aux deux premières places, dans le désordre.', 'Three bets: Win (the horse finishes 1st), Place (in the top 3). Forecast: two horses take the first two places, in any order.'),
      ),
      step(
        'turf-edge',
        '.turf-bet__summary',
        t('Cote et prélèvement de 15 %', 'Odds and 15% takeout'),
        t('La cote est fixe, mise comprise, avec une retenue de 15 % pour la maison. Le gain éventuel vaut mise × cote, arrondi au RC.', 'Odds are fixed and include the stake, with a 15% house takeout. The return is stake × odds, rounded to whole RC.'),
      ),
      step(
        'turf-ticket',
        '.turf-live',
        t('Ticket, annulation et paiement', 'Ticket, cancel and payout'),
        t('La mise est débitée à la validation et le ticket s’affiche avec le numéro de course. Vous pouvez annuler avant le départ pour être remboursé ; le gain est crédité seul à l’arrivée.', 'The stake is debited on placing and the ticket shows the race number. You can cancel before the start for a refund; winnings are credited automatically at the finish.'),
      ),
    ];
  }

  if (helpId.startsWith('room-')) {
    const room = helpId.slice(5);
    const text = ROOM_TEXT[room] ?? ROOM_TEXT.hall!;
    const steps: HelpStep[] = [
      step(
        'room-place',
        '[data-help="hud-room"]',
        t('Vous êtes ici', 'You are here'),
        t(`Vous explorez : ${ctx.roomName ?? text.fr}.`, `You are exploring: ${ctx.roomName ?? text.en}.`),
      ),
      step(
        'room-tip',
        '[data-help="hud-help"]',
        t('Un doute ? Aide en direct', 'Not sure? Live help'),
        t(text.tipFr, text.tipEn),
      ),
      step(
        'room-wallet',
        '[data-help="hud-wallet"]',
        t('Votre solde', 'Your balance'),
        t('Vos Royal Chips sont communs à toutes les salles. Ce bouton d’aide reste disponible partout.', 'Your Royal Chips are shared across every room. This help button is available everywhere.'),
      ),
      step(
        'room-move',
        '[data-help="hud-pause"]',
        t('Se déplacer et ouvrir le menu', 'Move and open the menu'),
        ctx.prompt
          ? t('Un élément est à portée : touchez l’écran ou appuyez sur E. Échap ouvre le menu pause.', 'Something is in reach: tap the screen or press E. Escape opens the pause menu.')
          : t('Utilisez Z Q S D ou le joystick pour marcher, la souris pour regarder, Échap pour le menu pause.', 'Use W A S D or the joystick to walk, the mouse to look, Escape for the pause menu.'),
      ),
    ];
    return steps;
  }

  if (helpId === 'cabaret') return buildHelpSteps('room-cabaret', ctx);

  switch (helpId) {
    case 'blackjack': {
      const phase = ctx.bjPhase ?? 'idle';
      if (phase === 'player') {
        return [
          step('bj-hand', '.bj__hand.is-active', t('Votre main', 'Your hand'), t('Visez 21 sans dépasser. Un as vaut 1 ou 11.', 'Aim for 21 without busting. An ace counts as 1 or 11.')),
          step('bj-actions', '.table-dock__actions', t('Tirer ou rester', 'Hit or stand'), t('Tirez une carte, restez sur votre total, doublez ou séparez si les boutons sont actifs.', 'Take a card, stand on your total, double or split when the buttons are enabled.')),
        ];
      }
      if (phase === 'dealer') {
        return [
          step('bj-dealer', '.bj__side', t('Le croupier joue', 'The dealer plays'), t('Le croupier retourne sa carte cachée et tire jusqu’à 17. Attendez le résultat.', 'The dealer reveals the hole card and draws to 17. Wait for the result.')),
        ];
      }
      if (phase === 'settled') {
        return [
          step('bj-result', '.bj__hands', t('Résultat de la main', 'Hand result'), t('Gagné, perdu ou égalité : le gain est crédité sur votre solde.', 'Win, lose or push: winnings are credited to your balance.')),
          step('bj-again', '.table-dock__actions', t('Rejouer', 'Play again'), t('Touchez « Rejouer » ou « Nouvelle mise » pour une autre main.', 'Tap “Play again” or “New bet” for another hand.')),
        ];
      }
      return [
        step('bj-chips', '.table-dock__chips', t('Choisissez un jeton', 'Pick a chip'), t('Touchez un jeton pour régler votre mise de départ.', 'Tap a chip to set your starting bet.')),
        step('bj-deal', '.table-dock__actions .table-btn--primary', t('Distribuer', 'Deal'), t('Touchez « Distribuer » : deux cartes pour vous, deux pour le croupier.', 'Tap “Deal”: two cards for you, two for the dealer.')),
        step('bj-felt', '.bj__felt', t('La table', 'The table'), t('Votre main est en bas, celle du croupier en haut. 21 naturel paie 3:2.', 'Your hand is below, the dealer’s above. A natural 21 pays 3:2.')),
      ];
    }

    case 'roulette': {
      const phase = ctx.roulettePhase ?? 'betting';
      const hasBet = (ctx.rouletteBet ?? 0) > 0;
      if (phase === 'spinning') {
        return [
          step('rl-status', '.roulette__status', t('La bille tourne', 'The ball is spinning'), t('Attendez l’annonce du numéro gagnant.', 'Wait for the winning number.')),
          step('rl-history', '.roulette__history', t('Derniers tirages', 'Latest numbers'), t('Les 12 derniers numéros restent affichés ici.', 'The last 12 numbers stay listed here.')),
        ];
      }
      if (phase === 'result') {
        return [
          step('rl-result', '.roulette__result', t('Numéro gagnant', 'Winning number'), t('Le numéro sorti et le retour de vos mises s’affichent ici.', 'The drawn number and your returned stake show here.')),
          step('rl-board', '.roulette__grid', t('Rejouer', 'Play again'), t('Posez de nouveaux jetons sur le tapis pour le prochain tour.', 'Place new chips on the layout for the next spin.')),
        ];
      }
      return [
        step('rl-chips', '.table-dock__chips', t('Choisissez votre jeton', 'Choose your chip'), t('La valeur du jeton s’applique à chaque case touchée.', 'The chip value applies to every spot you tap.')),
        step(
          'rl-bets',
          '.roulette__board-scroll, .roulette__simples',
          hasBet ? t('Vos mises sont posées', 'Your bets are placed') : t('Posez une mise sur le tapis', 'Place a bet on the layout'),
          hasBet
            ? t('Touchez encore une case pour ajouter un jeton, ou lancez la bille.', 'Tap another spot to add a chip, or spin the ball.')
            : t('Touchez un numéro, une douzaine ou Rouge / Noir. Plein 35:1, chances simples 1:1.', 'Tap a number, a dozen or Red / Black. Straight 35:1, even money 1:1.'),
        ),
        step('rl-spin', '.table-dock__actions .table-btn--primary', t('Lancer la bille', 'Spin the ball'), hasBet ? t('Touchez « Lancer la bille » pour jouer le tour.', 'Tap “Spin the ball” to play the round.') : t('Le bouton s’active dès qu’une mise est posée.', 'The button turns on as soon as a bet is placed.')),
      ];
    }

    case 'baccara': {
      const phase = ctx.baPhase ?? 'betting';
      if (phase === 'dealing' || phase === 'result') {
        return [
          step('ba-hands', '.ba__hands, .ba__table', t('Les mains', 'The hands'), t('Joueur et Banque reçoivent deux cartes ; une troisième suit la règle fixe.', 'Player and Banker get two cards; a third follows the fixed drawing rule.')),
          step('ba-result', '.ba__outcome', t('Résultat', 'Result'), t('Le camp le plus proche de 9 gagne. Joueur 1:1, Banque 0,95:1, Égalité 8:1.', 'The side closest to 9 wins. Player 1:1, Banker 0.95:1, Tie 8:1.')),
        ];
      }
      return [
        step('ba-zones', '.ba__zones', t('Choisissez un camp', 'Pick a side'), t('Touchez Joueur, Banque ou Égalité pour poser un jeton.', 'Tap Player, Banker or Tie to place a chip.')),
        step('ba-chips', '.table-dock__chips', t('Valeur du jeton', 'Chip value'), t('Changez la valeur du jeton avant de miser.', 'Change the chip value before betting.')),
        step('ba-deal', '.table-dock__actions .table-btn--primary', t('Distribuer', 'Deal'), t('Touchez « Distribuer » pour lancer la main.', 'Tap “Deal” to start the hand.')),
      ];
    }

    case 'craps': {
      const phase = ctx.crapsPhase ?? 'comeout';
      const point = ctx.crapsPoint ?? null;
      return [
        step('cr-spots', '.cr__board, .cr__spots', t('Zones de mise', 'Betting spots'), t('Touchez Pass Line ou Don’t Pass, puis les autres paris disponibles.', 'Tap Pass Line or Don’t Pass, then the other available bets.')),
        step(
          'cr-status',
          '.cr__status',
          phase === 'point' ? t(`Point établi : ${point ?? '—'}`, `Point established: ${point ?? '—'}`) : t('Come-out', 'Come-out'),
          phase === 'point'
            ? t('Le point doit sortir avant un 7. Les paris Odds sont ouverts.', 'The point must repeat before a 7. Odds bets are open.')
            : t('7 ou 11 gagne sur Pass Line ; 2, 3 ou 12 perd. Sinon le total devient le point.', '7 or 11 wins Pass Line; 2, 3 or 12 loses. Otherwise the total becomes the point.'),
        ),
        step('cr-roll', '.table-dock__actions .table-btn--primary', t('Lancer les dés', 'Roll the dice'), t('Touchez le bouton principal pour lancer les deux dés.', 'Tap the main button to roll the two dice.')),
      ];
    }

    case 'poker': {
      const phase = ctx.pokerPhase ?? 'idle';
      if (phase === 'betting') {
        return [
          step('pk-hand', '.pk__self', t('Votre main', 'Your hand'), t('Deux cartes privées ; le tableau complet arrive ensuite.', 'Two hole cards; the full board comes next.')),
          step('pk-actions', '.pk__actions-main', t('Votre action', 'Your action'), t('Se coucher, parole, suivre, relancer ou tapis selon les boutons actifs.', 'Fold, check, call, raise or go all-in with the enabled buttons.')),
        ];
      }
      if (phase === 'complete') {
        return [
          step('pk-result', '.pk__log', t('Fin de la main', 'End of hand'), t('Le gagnant et le montant du pot sont annoncés.', 'The winner and pot size are announced.')),
          step('pk-next', '.pk__next .table-btn--primary', t('Main suivante', 'Next hand'), t('Touchez « Main suivante » pour rejouer.', 'Tap “Next hand” to play again.')),
        ];
      }
      return [
        step('pk-self', '.pk__self', t('Votre siège', 'Your seat'), t('Vos cartes, votre tapis et votre mise sont en bas de l’écran.', 'Your cards, stack and bet are at the bottom of the screen.')),
        step('pk-actions', '.pk__next .table-btn--primary', t('Commencer la main', 'Start the hand'), t('Touchez le bouton principal pour recevoir vos cartes.', 'Tap the main button to receive your cards.')),
      ];
    }

    case 'machines': {
      const spinning = ctx.slotPhase === 'spinning';
      return [
        spinning
          ? step('sl-status', '.slot__last, .slot-controls__spin', t('Rouleaux en rotation', 'Reels spinning'), t('Attendez l’arrêt des rouleaux : le gain s’affiche ensuite.', 'Wait for the reels to stop: the win is shown next.'))
          : step('sl-bet', '.slot-controls__bets', t('Mise et lignes', 'Bet and lines'), t('Réglez la mise par ligne avec − / +, puis le nombre de lignes actives.', 'Set the bet per line with − / +, then the number of active lines.')),
        step('sl-spin', '.spin-btn', t('Tourner', 'Spin'), spinning ? t('Le bouton se réactive à la fin du tour.', 'The button turns back on after the spin.') : t('Touchez « Tourner » ou appuyez sur Espace. Le coût total est affiché dessous.', 'Tap “Spin” or press Space. The total cost is shown below.')),
        step('sl-pay', '.slot-controls__side', t('Table de paiement', 'Paytable'), t('La table de paiement et l’historique sont accessibles à droite du pupitre.', 'The paytable and history are available to the right of the controls.')),
      ];
    }

    case 'roue': {
      const spinning = ctx.fortuneSpinning;
      return [
        step(
          'fw-stage',
          '.fw__stage, .wh__result, .wh__board',
          spinning ? t('La roue tourne', 'The wheel is spinning') : t('La grande roue', 'The great wheel'),
          spinning ? t('Le meneur annonce le secteur et le multiplicateur à l’arrêt.', 'The host announces the sector and multiplier when it stops.') : t('54 secteurs, multiplicateurs de ×1 à ×5. Le résultat et l’annonce du meneur s’affichent ici.', '54 sectors, multipliers from ×1 to ×5. The result and host announcement show here.'),
        ),
        step('fw-bet', '.fw__bet, .wh__board', t('Choisissez votre mise', 'Choose your bet'), t('Touchez une mise ou une case (Rouge, Noir, Numéro) avant de lancer.', 'Tap a bet or a spot (Red, Black, Number) before spinning.')),
        step('fw-spin', '.fw__spin, .table-dock__actions .table-btn--primary', t('Lancer la roue', 'Spin the wheel'), spinning ? t('Attendez la fin de la rotation.', 'Wait for the spin to end.') : t('Touchez « Lancer la roue » pour jouer le tour.', 'Tap “Spin the wheel” to play the round.')),
      ];
    }

    case 'keno': {
      const drawing = ctx.kenoDrawing;
      const picks = ctx.kenoPicks ?? 0;
      return [
        step(
          'kn-grid',
          '.kn__grid',
          picks === 0 ? t('Cochez vos numéros', 'Pick your numbers') : t(`${picks} numéro${picks > 1 ? 's' : ''} coché${picks > 1 ? 's' : ''}`, `${picks} number${picks > 1 ? 's' : ''} picked`),
          drawing ? t('Le tirage est en cours, la grille est verrouillée.', 'The draw is running, the grid is locked.') : t('Touchez de 1 à 10 numéros sur la grille de 80.', 'Tap 1 to 10 numbers on the 80-number grid.'),
        ),
        step('kn-pay', '.kn__pay', t('Table des gains', 'Payout table'), t('Choisissez le nombre de numéros cochés pour voir les multiplicateurs et le RTP.', 'Choose the number of picks to see multipliers and RTP.')),
        step('kn-draw', '.table-dock__actions .table-btn--primary', t('Lancer le tirage', 'Start draw'), drawing ? t('Tirage en cours…', 'Drawing…') : t('Le tirage sort 20 numéros sur 80. Touchez « Lancer le tirage ».', 'The draw picks 20 of 80 numbers. Tap “Start draw”.')),
      ];
    }

    case 'sicbo': {
      const rolling = ctx.sicboRolling;
      const bets = ctx.sicboBets ?? 0;
      return [
        step('sb-dice', '.sb__dice', t('Les trois dés', 'The three dice'), rolling ? t('Les dés roulent, attendez le résultat.', 'The dice are rolling, wait for the result.') : t('Somme, triplet ou simple : le résultat des trois dés s’affiche ici.', 'Sum, triple or single: the three-dice result shows here.')),
        step(
          'sb-board',
          '.sb__board',
          bets === 0 ? t('Choisissez une famille de mises', 'Pick a bet family') : t('Vos mises sont posées', 'Your bets are placed'),
          rolling ? t('Les mises sont verrouillées pendant le lancer.', 'Bets are locked during the roll.') : t('Ouvrez un onglet (Somme, Triplet, Simple…) puis touchez une case.', 'Open a tab (Sum, Triple, Single…) then tap a spot.'),
        ),
        step('sb-roll', '.table-dock__actions .table-btn--primary', t('Lancer les dés', 'Roll the dice'), rolling ? t('Lancer en cours…', 'Rolling…') : t('Touchez « Lancer les dés » pour jouer le tour.', 'Tap “Roll the dice” to play the round.')),
      ];
    }

    case 'videopoker': {
      const phase = ctx.videoPhase ?? 'idle';
      return [
        step('vp-cards', '.p19-video__base', t('Vos cinq cartes', 'Your five cards'), t('Touchez une carte pour la garder (HOLD), puis validez.', 'Tap a card to hold it, then confirm.')),
        step(
          'vp-action',
          '.p19-actions .btn--gold',
          phase === 'holding' ? t('Tirer les cartes', 'Draw cards') : phase === 'result' ? t('Nouvelle donne', 'New deal') : t('Distribuer', 'Deal'),
          phase === 'holding'
            ? t('Gardez les cartes utiles puis touchez « Tirer les cartes ».', 'Hold the useful cards then tap “Draw cards”.')
            : t('Une paire de Valets ou mieux paie. RTP 99,5 % en stratégie optimale.', 'A pair of Jacks or better pays. RTP 99.5% with optimal strategy.'),
        ),
        step('vp-bet', '.p19-toolbar', t('Mains et mise', 'Hands and bet'), t('Choisissez 1, 3, 5 ou 10 mains et le nombre de pièces avant de distribuer.', 'Choose 1, 3, 5 or 10 hands and the number of coins before dealing.')),
      ];
    }

    case 'bingo': {
      const picks = ctx.lotteryPicks ?? 0;
      return [
        step(
          'bi-grid',
          '.lt__grid',
          picks === 0 ? t('Choisissez 5 numéros', 'Pick 5 numbers') : t(`${picks} / 5 numéros choisis`, `${picks} / 5 numbers chosen`),
          t('Loto Royal : cochez 5 numéros sur la grille, puis validez un ticket.', 'Royal Lotto: tick 5 numbers on the grid, then confirm a ticket.'),
        ),
        step('bi-draw', '.lt__last', t('Tirage automatique', 'Automatic draw'), t('Le tirage tourne à intervalle régulier ; les numéros sortis s’affichent ici.', 'The draw runs at regular intervals; drawn numbers show here.')),
        step('bi-ticket', '.lt__actions .table-btn--primary', t('Valider le ticket', 'Confirm ticket'), t('Le bouton s’active quand 5 numéros sont cochés.', 'The button turns on once 5 numbers are ticked.')),
      ];
    }

    case 'tournoi': {
      if (ctx.grandActive || ctx.grandPhase === 'bet') {
        return [
          step('gt-standings', '.p26-standings', t('Classement en direct', 'Live standings'), t('16 joueurs, 3 manches : votre rang et votre tapis se mettent à jour à chaque manche.', '16 players, 3 rounds: your rank and stack update each round.')),
          step('gt-bet', '.p26-panel', t('Choisissez votre mise', 'Choose your bet'), t('La mise monte à chaque manche (50, 100, 200).', 'The bet rises each round (50, 100, 200).')),
          step('gt-play', '.p26-actions .btn--gold, .p26-panel .btn--gold', t('Jouer la manche', 'Play the round'), t('Touchez le bouton principal pour jouer la manche suivante.', 'Tap the main button to play the next round.')),
        ];
      }
      return [
        step('gt-info', '.p26-summary', t('Le tournoi du jour', 'Today’s tournament'), t('Un jeu différent chaque jour (blackjack, roulette, sic bo), 16 joueurs et 3 manches.', 'A different game each day (blackjack, roulette, sic bo), 16 players and 3 rounds.')),
        step('gt-enter', '.p26-actions .btn--gold, .p26-panel .btn--gold', t('S’inscrire', 'Enter'), t('Tournoi gratuit, une inscription par jour. Cliquez pour recevoir 1 000 jetons.', 'Free tournament, one entry per day. Click to get 1,000 chips.')),
      ];
    }

    case 'holdem': {
      const phase = ctx.holdemPhase ?? 'idle';
      return [
        step('ho-seats', '.p19-holdem__seats, .p19-holdem', t('Vos adversaires', 'Your opponents'), t('Six joueurs à la table : suivez leurs tapis et leurs mises.', 'Six players at the table: watch their stacks and bets.')),
        step(
          'ho-board',
          '.p19-holdem__board',
          phase === 'idle' || phase === 'waiting' ? t('Le tableau', 'The board') : t('Pot et tableau', 'Pot and board'),
          t('Le flop, la turn et la river complètent vos deux cartes privées.', 'The flop, turn and river complete your two hole cards.'),
        ),
        step('ho-actions', '.p19-holdem__actions', t('Vos actions', 'Your actions'), t('Se coucher, parole, suivre, relancer ou tapis quand c’est votre tour.', 'Fold, check, call, raise or go all-in on your turn.')),
      ];
    }

    case 'precision': {
      return [
        step('pr-arena', '.pr__arena', t('La zone de précision', 'The precision zone'), t('Touchez la zone quand le curseur passe sur la cible.', 'Tap the zone when the cursor crosses the target.')),
        step('pr-stop', '.pr__actions .table-btn--primary, .pr__stop', t('Arrêter au bon moment', 'Stop at the right time'), t('Plus le curseur est proche du centre, plus le multiplicateur est élevé.', 'The closer the cursor is to the centre, the higher the multiplier.')),
      ];
    }

    case 'challenge': {
      return [
        step('ch-list', '.ch-wrap', t('Défis du jour', 'Daily challenges'), t('Chaque défi se termine en jouant normalement aux tables et machines concernées.', 'Each challenge completes by playing the relevant tables and machines normally.')),
        step('ch-help', '.arcade .slot__actions', t('Règles et aide', 'Rules and help'), t('Le bouton Règles détaille les conditions ; ce bouton rouvre cette aide à tout moment.', 'The Rules button details the conditions; this button reopens this help anytime.')),
      ];
    }

    case 'highcard': {
      return [
        step('hc-table', '.hc__table', t('Votre carte contre le croupier', 'Your card vs the dealer'), t('La carte la plus haute gagne.', 'The highest card wins.')),
        step('hc-draw', '.table-dock__actions .table-btn--primary', t('Tirer une carte', 'Draw a card'), t('Touchez le bouton principal pour lancer le duel.', 'Tap the main button to start the duel.')),
      ];
    }

    default:
      return [];
  }
}

/** Identifiant d'aide pour un jeu de table. */
export function tableHelpId(kind: string): GameHelpId {
  if (kind === 'baccarat') return 'baccara';
  if (kind === 'blackjack' || kind === 'roulette' || kind === 'craps' || kind === 'poker') return kind;
  return 'poker';
}
