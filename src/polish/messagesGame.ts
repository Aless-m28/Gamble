import { ROOM_LIST } from '../data/rooms';
import { TABLE_LIST, tablePromptLabel } from '../data/tables';
import { P12_GAME_NAMES } from '../games/p12/games';
import { PHASE23_SLOT_MACHINE_LIST, SLOT_MACHINE_LIST } from '../data/machines';

/**
 * Dictionnaire anglais des messages dynamiques de jeu (Phase 16) : chaînes
 * françaises émises par les stores, moteurs, données de salles/tables/machines
 * et règles, affichées via `msg(lang, texte)`.
 */
export const MESSAGES_GAME_EN: Record<string, string> = {
  // ---------------------------------------------------------------- Salles
  'Avenue Royale': 'Royal Avenue',
  'Hall Principal': 'Main Hall',
  'Accueil, marbre et lustres — le cœur du casino.': 'Welcome desk, marble and chandeliers — the heart of the casino.',
  'Salle des Machines à Sous': 'Slot Machine Hall',
  'Machines à sous': 'Slots',
  'Dix machines, dix univers, un seul jackpot à chaque fois.': 'Ten machines, ten worlds, one jackpot every time.',
  'Douze machines, trois rangées, un jackpot commun.': 'Twelve machines, three rows, one shared jackpot.',
  'Salle de Blackjack': 'Blackjack Hall',
  'Trois tables de 21, croupiers et cartes prêtes.': 'Three 21 tables, dealers and cards ready.',
  'Salle de Poker': 'Poker Room',
  'Tables de Texas Hold’em sous les suspensions.': 'Texas Hold’em tables under the pendant lights.',
  'Salle de Roulette': 'Roulette Hall',
  'Roulette européenne : la roue tourne, le zéro veille.': 'European roulette: the wheel spins, the zero keeps watch.',
  'Salle des Dés': 'Dice Hall',
  'Table de craps, dés porte-bonheur et ambiance bouillante.': 'Craps table, lucky dice and a buzzing atmosphere.',
  'Salle des Tournois': 'Tournament Hall',
  'Tournois': 'Tournaments',
  'Scène, tableau des tournois et gradins.': 'Stage, tournament board and bleachers.',
  'Salon VIP': 'VIP Lounge',
  'Salon privé : baccarat, fauteuils de velours et champagne.': 'Private lounge: baccarat, velvet armchairs and champagne.',
  'Espace Social': 'Social Hub',
  'Coins salon, fontaine des vœux et rencontres.': 'Cosy corners, wishing fountain and good company.',
  'Bar Le Royale': 'The Royale Bar',
  'Comptoir, tabourets et boissons virtuelles.': 'Counter, stools and virtual drinks.',
  'Salon Astral': 'Astral Lounge',
  'Station orbitale, néons violets et gravité douce.': 'Orbital station, purple neon and gentle gravity.',
  'Taverne du Pirate': 'Pirate’s Tavern',
  'Taverne': 'Tavern',
  'Rhumerie enfumée, tonneaux et dés du Kraken.': 'Smoky rum den, barrels and Kraken dice.',

  // ---------------------------------------------------------------- Réglages / crédits
  'Faible': 'Low',
  'Moyenne': 'Medium',
  'Élevée': 'High',
  'Le grand casino 3D — en monnaie virtuelle uniquement': 'The grand 3D casino — virtual currency only',
  'Royale Casino est un jeu de divertissement. Toute la monnaie du jeu (Royal Chips) est virtuelle et offerte : elle ne peut jamais être achetée, vendue ou échangée contre de l’argent réel. Aucun dépôt, aucun retrait, aucun paiement.':
    'Royale Casino is an entertainment game. All in-game currency (Royal Chips) is virtual and free: it can never be bought, sold or exchanged for real money. No deposits, no withdrawals, no payments.',
  'Initialisation du moteur graphique…': 'Starting the graphics engine…',
  'Chargement des modèles Blender…': 'Loading Blender models…',
  'Murs, marbre et couloir…': 'Walls, marble and hallway…',
  'Lumières et décor…': 'Lights and décor…',
  'Allumage des lumières…': 'Turning on the lights…',
  'Bienvenue au Royale Casino': 'Welcome to Royale Casino',

  // ---------------------------------------------------------------- Invites d'interaction
  'Jouer à Cascade Astrale 243': 'Play Astral Cascade 243',
  'Jouer au Tour de bonus Astral': 'Play the Astral Bonus Wheel',

  // ---------------------------------------------------------------- Machines à sous
  'Atlantide': 'Atlantis',
  'Cascade Astrale 243': 'Astral Cascade 243',
  'Ankh': 'Ankh',
  'Croissant': 'Crescent',
  'Œil d’Horus': 'Eye of Horus',
  'Soleil de Râ': 'Sun of Ra',
  'Scarabée': 'Scarab',
  'Comète': 'Comet',
  'Cristal': 'Crystal',
  'Planète': 'Planet',
  'Étoile': 'Star',
  'Coquillage': 'Shell',
  'Poisson': 'Fish',
  'Perle': 'Pearl',
  'Trident': 'Trident',
  'Poséidon': 'Poseidon',
  'Pique': 'Spade',
  'Trèfle': 'Club',
  'Carreau': 'Diamond',
  'Sept': 'Seven',
  'Soleil': 'Sun',
  'Trou noir': 'Black hole',
  'Clé dorée': 'Golden key',
  'Pièce': 'Coin',
  'Perle de feu': 'Fire pearl',
  'Couronne': 'Crown',
  'Cerise': 'Cherry',
  'Citron': 'Lemon',
  'Cloche': 'Bell',
  'Séléné': 'Selene',
  'Laurier': 'Laurel',
  'Foudre': 'Lightning',
  'Couronne d’Olympe': 'Crown of Olympus',
  'Lune': 'Moon',
  'Cœur néon': 'Neon heart',
  'Diamant': 'Diamond',
  'Éclair': 'Bolt',
  'Doublon': 'Doubloon',
  'Clé du coffre': 'Chest key',
  'Ancre': 'Anchor',
  'Lune des pirates': 'Pirate moon',
  'Crâne': 'Skull',
  'Rubis': 'Ruby',
  'Fer à cheval': 'Horseshoe',
  'Chapeau': 'Hat',
  'Shérif': 'Sheriff',
  'Milieu': 'Middle',
  'Haut': 'Top',
  'Bas': 'Bottom',
  'Solde insuffisant pour cette mise. Baissez la mise ou le nombre de lignes.':
    'Not enough credits for this bet. Lower the bet or the number of lines.',
  'Mise invalide pour cette machine.': 'Invalid bet for this machine.',

  // ---------------------------------------------------------------- Roulette / Blackjack / Baccara / Craps / Poker (messages)
  'Solde insuffisant pour ajouter ce jeton.': 'Not enough credits to add this chip.',
  'Solde insuffisant : aucune mise possible.': 'Not enough credits: no bet is possible.',
  'Solde insuffisant pour répéter la mise précédente.': 'Not enough credits to repeat the previous bet.',
  'Effacez le tapis avant de répéter la mise précédente.': 'Clear the layout before repeating the previous bet.',
  'Placez au moins un jeton sur le tapis avant de lancer la bille.': 'Place at least one chip on the layout before spinning the ball.',
  'Solde insuffisant pour cette mise.': 'Not enough credits for this bet.',
  'Gain': 'Win',
  'Gain !': 'Win!',
  'Blackjack !': 'Blackjack!',
  'Mise remboursée': 'Bet returned',
  'Perdu': 'Lost',
  'Égalité': 'Push',
  'Couché': 'Folded',
  'Victoire !': 'Victory!',
  'Main remportée': 'Hand won',
  'Pot remporté': 'Pot won',
  'Main perdue': 'Hand lost',
  'Éliminé': 'Eliminated',
  'Solde insuffisant pour miser.': 'Not enough credits to bet.',
  'Solde insuffisant pour répéter la mise.': 'Not enough credits to repeat the bet.',
  'Solde insuffisant pour l’assurance.': 'Not enough credits for insurance.',
  'Solde insuffisant pour doubler.': 'Not enough credits to double down.',
  'Solde insuffisant pour séparer.': 'Not enough credits to split.',
  'Solde insuffisant pour répéter la mise. ': 'Not enough credits to repeat the bet.',
  'Effacez les mises avant de répéter la mise précédente.': 'Clear the bets before repeating the previous bet.',
  'Placez au moins un jeton sur Joueur, Banque ou Égalité.': 'Place at least one chip on Player, Banker or Tie.',
  'Sit & Go terminé : lancez « Nouvelle partie » pour rejouer.': 'Sit & Go finished: start “New game” to play again.',
  'Solde insuffisant : ajoutez des Royal Chips pour jouer au cash game.': 'Not enough credits: get Royal Chips to play the cash game.',
  'Solde insuffisant : ajoutez des Royal Chips pour continuer.': 'Not enough credits: get Royal Chips to keep playing.',
  'Il faut au moins deux joueurs avec des jetons pour jouer.': 'At least two players with chips are needed to play.',
  'Impossible de démarrer la main.': 'Could not start the hand.',
  'Solde insuffisant pour poster la blinde.': 'Not enough credits to post the blind.',
  'Solde insuffisant pour cette action.': 'Not enough credits for this action.',
  'Sit & Go abandonné': 'Sit & Go abandoned',
  'Sit & Go abandonné en cours de partie': 'Sit & Go abandoned mid-game',
  'Odds Pass : uniquement quand un point est établi et qu’une mise Pass Line est en jeu.':
    'Odds Pass: only when a point is established and a Pass Line bet is in play.',
  'Odds Don’t : uniquement quand un point est établi et qu’une mise Don’t Pass est en jeu.':
    'Odds Don’t: only when a point is established and a Don’t Pass bet is in play.',
  'Placez au moins une mise (Pass, Don’t Pass, Come, Odds ou Place) avant de lancer les dés.':
    'Place at least one bet (Pass, Don’t Pass, Come, Odds or Place) before rolling the dice.',
  'Mise maximale de la table atteinte (1000 RC par tour).': 'Table maximum bet reached (1,000 RC per round).',
  'Mise maximale de la table atteinte (500 RC par tour).': 'Table maximum bet reached (500 RC per round).',
  'Main abandonnée en quittant la table': 'Hand abandoned when leaving the table',
  'Solde de démo insuffisant.': 'Not enough demo credits.',

  // Règles
  '21 sans dépasser ; le croupier tire à 16 et reste à 17 ; blackjack naturel 3:2.':
    'Get 21 without going bust; the dealer hits on 16 and stands on 17; natural blackjack pays 3:2.',
  'Meilleure combinaison de 5 cartes ; Texas Hold’em, deux cartes privées.':
    'Best 5-card hand wins; Texas Hold’em, two hole cards.',
  'Roulette européenne 37 numéros, perte simple : le zéro fait perdre toutes les mises.':
    '37-number European roulette, single zero rule: zero loses all bets.',
  '7 ou 11 au premier jet gagne ; 2, 3 ou 12 perd ; sinon le point est relancé.':
    '7 or 11 on the first roll wins; 2, 3 or 12 loses; otherwise the point is rolled again.',
  'Duel de cartes contre le croupier : la plus haute carte gagne, égalité remboursée.':
    'Card duel against the dealer: highest card wins, ties push.',
  'Trois dés : Petit/Grand, Somme, Brelan, Paire et Simple numéro.':
    'Three dice: Small/Big, Sum, Any Triple, Pair and Single number.',
  'Roulette française 37 numéros : La Partage ou En Prison sur le zéro.':
    '37-number French roulette: La Partage or En Prison on zero.',
  'Les deux cartes du croupier sont visibles ; 21 sans dépasser.':
    'Both dealer cards are face up; get 21 without going bust.',
  '5 rouleaux, 3 rangées, 243 façons de gagner et cascades successives.':
    '5 reels, 3 rows, 243 ways to win and chain cascades.',
  '3 dés : Tentacule ×8, Kraken ×4, Tempête ×2, Trésor ×3.':
    '3 dice: Tentacle ×8, Kraken ×4, Storm ×2, Treasure ×3.',
  'Une carte contre le croupier ; la plus forte gagne, égalité = bataille.':
    'One card against the dealer; highest wins, a tie means war.',
  'Le plus proche de 9 gagne ; Banque 0,95:1, Joueur 1:1, Égalité 8:1.':
    'Closest to 9 wins; Banker 0.95:1, Player 1:1, Tie 8:1.',
  'Scène et tableau des inscriptions des tournois Royale ; emplacement décoratif.':
    'Royale tournament stage and sign-up board; decorative spot.',
  'Punto Banco : le plus proche de 9 gagne ; Joueur 1:1, Banque 0,95:1, Égalité 8:1.':
    'Punto Banco: closest to 9 wins; Player 1:1, Banker 0.95:1, Tie 8:1.',
  'Billet 20 RC, 5 numéros sur 49, tirage toutes les 5 minutes.':
    '20 RC ticket, 5 numbers out of 49, draw every 5 minutes.',
  'Arrêtez le curseur sur la cible : ×6, ×3 ou ×2 la mise.':
    'Stop the cursor on the target: ×6, ×3 or ×2 your bet.',
  'Comptoir décoratif du bar : boissons virtuelles sans effet sur le solde.':
    'Decorative bar counter: virtual drinks with no effect on your balance.',
  'Roue de 38 secteurs : couleur, pair/impair, numéro précis et multiplicateur ×2.':
    '38-segment wheel: colour, even/odd, exact number and ×2 multiplier.',
  'Grille de 80 numéros, 1 à 10 numéros cochés, tirage de 20 numéros.':
    '80-number grid, pick 1 to 10 numbers, draw of 20 numbers.',
  'Un défi par jour, une récompense en Royal Chips à réclamer.':
    'One challenge per day, one Royal Chips reward to claim.',
  'Arrêtez le curseur au centre de la barre : ×6, ×3 ou ×2 la mise.':
    'Stop the cursor in the centre of the bar: ×6, ×3 or ×2 your bet.',
  'Fontaine décorative du Royale Casino ; aucun effet sur le solde.':
    'Decorative Royale Casino fountain; no effect on your balance.',
  'Trophées des tournois Royale ; exposition seule.': 'Royale tournament trophies; display only.',
  'Coin salon décoratif pour discuter entre joueurs.': 'Decorative lounge corner for chatting with players.',
  'Informations, plan du casino et retour au hall principal.':
    'Information, casino map and return to the main hall.',

  // Règles complètes des jeux
  'Sabot de 6 jeux. Le croupier tire à 16 et reste à 17. Blackjack naturel payé 3:2. Assurance pays 2:1. Double et split autorisés (jusqu’à 4 mains, as séparés = une carte). Règle européenne sans trou noir : sans assurance, le croupier ne vérifie sa carte cachée qu’à la fin.':
    'Six-deck shoe. The dealer hits on 16 and stands on 17. Natural blackjack pays 3:2. Insurance pays 2:1. Double and split allowed (up to 4 hands, split aces get one card). European no-hole-card rule: without insurance, the dealer checks the hole card only at the end.',
  'Roulette européenne à 37 numéros. Plein 35:1, cheval 17:1, transversale 11:1 et carré 8:1, douzaine et colonne 2:1, chances simples 1:1. Règle de la perte simple : le zéro fait perdre toutes les mises, y compris rouge/noir, pair/impair, manque/passe (pas de mise en prison).':
    '37-number European roulette. Straight 35:1, split 17:1, street 11:1 and corner 8:1, dozen and column 2:1, even-money bets 1:1. Single zero rule: zero loses all bets, including red/black, even/odd, low/high (no en prison).',
  'Règle de la perte simple : le zéro fait perdre toutes les mises, y compris rouge/noir, pair/impair, manque/passe (pas de mise en prison).':
    'Single zero rule: zero loses all bets, including red/black, even/odd, low/high (no en prison).',
  'Baccarat Punto Banco : le Joueur et le Banquier reçoivent 2 cartes, la 3e suit la table de tirage fixe. Le plus proche de 9 gagne. Joueur 1:1, Banque 0,95:1 (commission 5 %), Égalité 8:1. En cas d’Égalité, les mises Joueur et Banque sont rendues.':
    'Punto Banco baccarat: Player and Banker get 2 cards, the 3rd follows the fixed drawing table. Closest to 9 wins. Player 1:1, Banker 0.95:1 (5% commission), Tie 8:1. On a Tie, Player and Banker bets are returned.',
  'Une carte face visible pour vous, une pour le croupier. La plus haute carte gagne : As > Roi > Dame > Valet > 10 … > 2. Les couleurs ne départagent pas. Victoire : gain 1:1 (vous récupérez le double de votre mise). Égalité : mise remboursée. Défaite : mise perdue.':
    'One face-up card for you, one for the dealer. Highest card wins: Ace > King > Queen > Jack > 10 … > 2. Suits do not break ties. Win: 1:1 payout (you get back double your bet). Push: bet returned. Loss: bet lost.',
  'Roue de 38 secteurs : 0 et 00 (verts), 1 à 36 rouges ou noirs. Six numéros (5, 11, 17, 23, 29, 35) portent un badge ×2. Paris : Rouge ou Noir 1:1, Pair ou Impair 1:1 (0 et 00 perdent), Multiplicateur 5:1 (secteur badgé), Numéro précis 35:1. Chaque mise gagnante rend la mise plus le gain. La roue s’arrête sur un secteur tiré au hasard à chaque tour.':
    '38-segment wheel: 0 and 00 (green), 1 to 36 red or black. Six numbers (5, 11, 17, 23, 29, 35) carry a ×2 badge. Bets: Red or Black 1:1, Even or Odd 1:1 (0 and 00 lose), Multiplier 5:1 (badged segment), Exact number 35:1. Each winning bet returns the stake plus the win. The wheel stops on a randomly drawn segment every spin.',
  'Trois dés à six faces. Petit (somme 4 à 10) et Grand (somme 11 à 17) paient 1:1, mais perdent sur un brelan. Somme exacte : 4 ou 17 → 60:1, 5 ou 16 → 30:1, 6 ou 15 → 17:1, 7 ou 14 → 12:1, 8 ou 13 → 8:1, 9 à 12 → 6:1. Brelan (n’importe lequel) 30:1, brelan précis 180:1. Paire précise (au moins deux dés identiques) 10:1. Simple numéro : 1:1 si le numéro sort une fois, 2:1 deux fois, 3:1 trois fois. Chaque gain rend la mise plus le gain.':
    'Three six-sided dice. Small (sum 4 to 10) and Big (sum 11 to 17) pay 1:1 but lose on any triple. Exact sum: 4 or 17 → 60:1, 5 or 16 → 30:1, 6 or 15 → 17:1, 7 or 14 → 12:1, 8 or 13 → 8:1, 9 to 12 → 6:1. Any triple 30:1, specific triple 180:1. Specific pair (at least two matching dice) 10:1. Single number: 1:1 if it appears once, 2:1 twice, 3:1 three times. Each win returns the stake plus the win.',
  'Deux dés, deux phases : le come-out puis le point. Pass Line : 7 ou 11 au come-out gagne 1:1 ; 2, 3 ou 12 perd ; sinon le total devient le point, que vous gagnez s’il est répété avant un 7. Don’t Pass : l’inverse (2 ou 3 gagnent, 12 annule la mise, 7 ou 11 perdent au come-out). Come et Don’t Come se règlent comme Pass / Don’t Pass au lancer suivant, puis suivent leur propre numéro. Odds Pass (point établi uniquement) : 2:1 sur 4/10, 3:2 sur 5/9, 6:5 sur 6/8. Odds Don’t : 1:2, 2:3, 5:6. Place 6 et Place 8 paient 7:6 et perdent sur un 7. Un 7 pendant la phase de point est un 7-out : toutes les mises sont réglées et la table revient au come-out. Les mises gagnantes sont retirées et créditées à chaque lancer.':
    'Two dice, two phases: the come-out then the point. Pass Line: 7 or 11 on the come-out wins 1:1; 2, 3 or 12 loses; otherwise the total becomes the point, which you win if it repeats before a 7. Don’t Pass: the opposite (2 or 3 win, 12 pushes the bet, 7 or 11 lose on the come-out). Come and Don’t Come settle like Pass / Don’t Pass on the next roll, then follow their own number. Odds Pass (point established only): 2:1 on 4/10, 3:2 on 5/9, 6:5 on 6/8. Odds Don’t: 1:2, 2:3, 5:6. Place 6 and Place 8 pay 7:6 and lose on a 7. A 7 during the point phase is a 7-out: all bets settle and the table returns to the come-out. Winning bets are taken down and credited on each roll.',
  'Texas Hold’em contre quatre adversaires gérés par l’ordinateur (styles prudent, agressif, bluffeur et mathématique). Chaque joueur reçoit deux cartes fermées, puis le flop (3 cartes), le turn et la rivière sont dévoilés au centre. À chaque tour : se coucher, parler (check), suivre (call), relancer (raise) ou faire tapis (all-in). La meilleure combinaison de 5 cartes parmi les 7 cartes départage les mains, des kickers départagent les égalités et le pot est partagé en cas d’égalité parfaite. Cash game : blindes 10/20, vous jouez avec votre solde de Royal Chips et les adversaires se recavent. Sit & Go : 500 RC d’inscription, 1 000 jetons chacun, blindes qui montent toutes les 4 mains, éliminations et 2 000 RC pour le vainqueur. Les tables privées et le multijoueur arrivent à la Phase 5.':
    'Texas Hold’em against four computer opponents (tight, aggressive, bluffer and mathematical styles). Each player gets two hole cards, then the flop (3 cards), turn and river are dealt in the centre. On each turn: fold, check, call, raise or go all-in. The best 5-card hand out of 7 wins, kickers break ties and the pot is split on a perfect tie. Cash game: 10/20 blinds, you play with your Royal Chips balance and opponents rebuy. Sit & Go: 500 RC buy-in, 1,000 chips each, blinds up every 4 hands, eliminations and 2,000 RC for the winner. Private tables and multiplayer arrive in Phase 5.',
  'Un curseur fait des allers-retours sur une barre. Arrêtez-le au centre de la zone dorée. Au centre parfait (zone Parfait) : retour ×6 ; zone Excellent : ×3 ; zone Bien : ×2 ; ailleurs : mise perdue. Le curseur accélère à chaque essai : 10, 20, 50 ou 100 RC par partie.':
    'A cursor moves back and forth along a bar. Stop it in the centre of the golden zone. Dead centre (Perfect zone): ×6 return; Excellent zone: ×3; Good zone: ×2; anywhere else: bet lost. The cursor speeds up each attempt: 10, 20, 50 or 100 RC per game.',
  'Une cible est placée au hasard sur la barre, puis un curseur oscille. Arrêtez le curseur sur la cible. En plein centre (Parfait) : retour ×6 ; Excellent : ×3 ; Bien : ×2 ; ailleurs : mise perdue. La cible et la vitesse changent à chaque lancer : 10, 20, 50 ou 100 RC par partie.':
    'A target is placed at random on the bar, then a cursor oscillates. Stop the cursor on the target. Dead centre (Perfect): ×6 return; Excellent: ×3; Good: ×2; anywhere else: bet lost. Target and speed change on every throw: 10, 20, 50 or 100 RC per game.',
  'Grille de 80 numéros. Cochez de 1 à 10 numéros, choisissez votre mise, puis lancez le tirage de 20 numéros. Plus vous trouvez de numéros, plus le gain est élevé (par exemple 10 numéros cochés : 4 trouvés rendent 1×, 5 → 2×, 6 → 5×, 7 → 25×, 8 → 120×, 9 → 1 500×, 10 → 50 000×). Un ticket sans gain perd sa mise. Le tableau complet des gains est affiché dans l’écran Keno.':
    '80-number grid. Pick 1 to 10 numbers, choose your bet, then run the 20-number draw. The more numbers you hit, the bigger the payout (for example with 10 picks: 4 hits return 1×, 5 → 2×, 6 → 5×, 7 → 25×, 8 → 120×, 9 → 1,500×, 10 → 50,000×). A ticket with no win loses its stake. The full paytable is shown on the Keno screen.',
  'Chaque billet coûte 20 RC et porte 5 numéros entre 1 et 49 (choisis à la main ou automatiques). Un tirage a lieu toutes les 5 minutes : les 5 numéros sortants sont calculés par le moteur à partir de l’heure du tirage, identiques pour tout le monde. Gains : 3 numéros trouvés → 500 RC, 4 numéros → 25 000 RC, 5 numéros → 9 000 000 RC (RTP 50,4 %). Moins de 3 numéros : billet perdu. Les billets en attente et l’historique sont conservés dans ce navigateur.':
    'Each ticket costs 20 RC and carries 5 numbers between 1 and 49 (chosen by hand or at random). A draw takes place every 5 minutes: the 5 winning numbers are computed by the engine from the draw time, identical for everyone. Payouts: 3 hits → 500 RC, 4 hits → 25,000 RC, 5 hits → 9,000,000 RC (50.4% RTP). Fewer than 3 hits: losing ticket. Pending tickets and history are kept in this browser.',
  'Un nouveau défi chaque jour (renouvelé à minuit, heure locale). Sa progression se remplit automatiquement en jouant aux jeux concernés. Une fois l’objectif atteint, réclamez la récompense en Royal Chips : elle est créditée une seule fois par défi. La progression et la réclamation sont sauvegardées dans ce navigateur.':
    'A new challenge every day (resets at midnight, local time). Its progress fills automatically as you play the relevant games. Once the goal is reached, claim the Royal Chips reward: it is credited only once per challenge. Progress and claims are saved in this browser.',

  // ---------------------------------------------------------------- Défis
  'Gagner 200 RC aux machines à sous': 'Win 200 RC on slots',
  'Jouer 4 mains de blackjack': 'Play 4 blackjack hands',
  'Jouer 3 tours de roulette': 'Play 3 roulette rounds',
  'Trouver au moins 3 numéros sur un tirage Keno': 'Hit at least 3 numbers in a Keno draw',
  'Gagner 2 lancers au craps': 'Win 2 craps rolls',
  'Jouer 2 tours de roue de la fortune': 'Spin the wheel of fortune 2 times',
  'Jouer 2 mains de poker': 'Play 2 poker hands',
  'Gagner 2 duels de High Card': 'Win 2 High Card duels',
  'Gagner 2 lancers au Sic Bo': 'Win 2 Sic Bo rolls',
  'Réussir 2 mini-jeux de précision': 'Win 2 precision mini-games',
  'Acheter un ticket de loterie virtuelle': 'Buy a virtual lottery ticket',
  'Jouer 2 tours de baccarat': 'Play 2 baccarat rounds',

  // ---------------------------------------------------------------- Roue / High Card / Sic Bo / Keno / Loterie / Précision
  'Gain sur la roue !': 'Wheel win!',
  'Duel gagné !': 'Duel won!',
  'Duel perdu': 'Duel lost',
  'Gain au Sic Bo !': 'Sic Bo win!',
  'Gain au Keno !': 'Keno win!',
  'Ticket gagnant !': 'Winning ticket!',
  'Tirage effectué': 'Draw complete',
  'Raté': 'Missed',
  'Parfait': 'Perfect',
  'Parfait !': 'Perfect!',
  'Excellent': 'Excellent',
  'Excellent !': 'Excellent!',
  'Bien': 'Good',
  'Bien !': 'Good!',
  'Arrêt parfait': 'Perfect Stop',
  'Lancer sur cible': 'Target Throw',
  'Précision': 'Precision',
  'Placez au moins un jeton sur la roue avant de la lancer.': 'Place at least one chip on the wheel before spinning it.',
  'Placez au moins une mise avant de lancer les trois dés.': 'Place at least one bet before rolling the three dice.',
  'Maximum 10 numéros par ticket Keno.': 'Maximum 10 numbers per Keno ticket.',
  'Cochez au moins 1 numéro (1 à 10) avant de lancer le tirage.': 'Pick at least 1 number (1 to 10) before running the draw.',
  'Solde insuffisant pour ce ticket.': 'Not enough credits for this ticket.',
  'Un billet comporte 5 numéros : retirez-en un pour en choisir un autre.': 'A ticket has 5 numbers: remove one to pick another.',
  'Choisissez 5 numéros entre 1 et 49, ou activez le choix automatique.': 'Pick 5 numbers between 1 and 49, or turn on auto-pick.',
  'Solde insuffisant pour cette partie.': 'Not enough credits for this game.',
  'Impossible de quitter pendant une animation : attendez la fin.': 'You cannot leave during an animation: wait until it ends.',

  // ---------------------------------------------------------------- Poker (mains, actions)
  'Carte haute': 'High card',
  'Paire': 'Pair',
  'Double paire': 'Two pair',
  'Brelan': 'Three of a kind',
  'Suite': 'Straight',
  'Couleur': 'Flush',
  'Full': 'Full house',
  'Carré': 'Four of a kind',
  'Quinte flush': 'Straight flush',
  'Quinte flush royale': 'Royal flush',
  'Se couche': 'Fold',
  'Parole': 'Check',
  'Petite blinde': 'Small blind',
  'Grosse blinde': 'Big blind',
  'Vous': 'You',
  'Joueur': 'Player',
  'Vous : couché': 'You: folded',

  // ---------------------------------------------------------------- Sic Bo (cases)
  'Petit (4-10)': 'Small (4-10)',
  'Grand (11-17)': 'Big (11-17)',
  'Brelan (tous)': 'Any triple',
};

// ------------------------------------------------------------------ Motifs dynamiques
export const MESSAGE_PATTERNS_GAME_EN: Array<[RegExp, string]> = [
  // Chargement / invites composées
  [/^Préparation : (.+)…$/, 'Preparing: $1…'],
  [/^Jouer à « (.+) »$/, 'Play “$1”'],
  [/^Jouer à « (.+) » — (.+)$/, 'Play “$1” — $2'],
  [/^(.+) — (.+)$/, '$1 — $2'],

  // Limites de table (Phase 18)
  [/^Mise maximale de la table atteinte \((\d+) RC par tour\)\.$/, 'Table maximum bet reached ($1 RC per round).'],
  [/^Mise hors limites de la table \((\d+) à (\d+) RC\)\.$/, 'Bet outside the table limits ($1 to $2 RC).'],
  [/^Main #(\d+) abandonnée en quittant la table$/, 'Hand #$1 abandoned when leaving the table'],

  // Roulette
  [/^(\d+) vert$/, '$1 green'],
  [/^(\d+) rouge$/, '$1 red'],
  [/^(\d+) noir$/, '$1 black'],

  // Blackjack / Baccara / Poker
  [/^Joueur : (.+) · Croupier : (\d+) \((.+)\)$/, 'Player: $1 · Dealer: $2 ($3)'],
  [/^Joueur (\d+) · Banque (\d+) · Joueur gagne$/, 'Player $1 · Banker $2 · Player wins'],
  [/^Joueur (\d+) · Banque (\d+) · Banque gagne$/, 'Player $1 · Banker $2 · Banker wins'],
  [/^Joueur (\d+) · Banque (\d+) · Égalité$/, 'Player $1 · Banker $2 · Tie'],
  [/^Main #(\d+) · (.+)$/, 'Hand #$1 · $2'],
  [/^Main #(\d+) terminée$/, 'Hand #$1 finished'],
  [/^Vous : (.+)$/, 'You: $1'],
  [/^Sit & Go · éliminé à la main #(\d+)$/, 'Sit & Go · eliminated on hand #$1'],
  [/^Sit & Go terminé à la main #(\d+) · inscription perdue$/, 'Sit & Go ended on hand #$1 · buy-in lost'],
  [/^Sit & Go terminé à la main #(\d+)$/, 'Sit & Go ended on hand #$1'],
  [/^Sit & Go remporté en (\d+) mains?$/, 'Sit & Go won in $1 hand(s)'],
  [/^Sit & Go remporté · récompense (\d+) RC$/, 'Sit & Go won · $1 RC prize'],
  [/^Solde insuffisant : le Sit & Go coûte (\d+) RC\.$/, 'Not enough credits: Sit & Go costs $1 RC.'],

  // Poker : actions et journal
  [/^Tapis (\d+)$/, 'All-in $1'],
  [/^Suit (\d+)$/, 'Call $1'],
  [/^Relance à (\d+)$/, 'Raise to $1'],
  [/^Empoche (\d+)$/, 'Wins $1'],
  [/^Gagne (\d+)$/, 'Wins $1'],
  [/^Petite blinde (\d+)$/, 'Small blind $1'],
  [/^Grosse blinde (\d+)$/, 'Big blind $1'],
  [/^(.+) se couche$/, '$1 folds'],
  [/^(.+) : parole$/, '$1: check'],
  [/^(.+) fait tapis pour (\d+)$/, '$1 goes all-in for $2'],
  [/^(.+) suit (\d+)$/, '$1 calls $2'],
  [/^(.+) : tapis à (\d+)$/, '$1: all-in to $2'],
  [/^(.+) relance à (\d+)$/, '$1 raises to $2'],
  [/^(.+) empoche le pot de (\d+) jetons$/, '$1 wins the pot of $2 chips'],

  // Craps : événements et historique
  [/^Point établi : (\d+)$/, 'Point set: $1'],
  [/^7-out — le point (\d+) est perdu$/, '7-out — point $1 lost'],
  [/^Point (\d+) répété !$/, 'Point $1 made!'],
  [/^Point (\d+) · lancer (\d+)$/, 'Point $1 · roll $2'],
  [/^(.+) annulé$/, '$1 pushed'],

  // Roue de la fortune
  [/^(0|00|\d+) vert( ×2)? · aucune mise$/, '$1 green$2 · no bets'],
  [/^(0|00|\d+) rouge( ×2)? · aucune mise$/, '$1 red$2 · no bets'],
  [/^(0|00|\d+) noir( ×2)? · aucune mise$/, '$1 black$2 · no bets'],

  // High Card
  [/^Vous (.+) · Croupier (.+) · Victoire$/, 'You $1 · Dealer $2 · Win'],
  [/^Vous (.+) · Croupier (.+) · Égalité, mise rendue$/, 'You $1 · Dealer $2 · Push, bet returned'],
  [/^Vous (.+) · Croupier (.+) · Perdue$/, 'You $1 · Dealer $2 · Lost'],

  // Sic Bo
  [/^Somme (\d+)$/, 'Sum $1'],
  [/^Brelan de (\d+)$/, 'Triple $1'],
  [/^Paire de (\d+)$/, 'Pair $1'],
  [/^Simple (\d+)$/, 'Single $1'],

  // Keno
  [/^Cochés (.+) · Tirés (.+) · 1 trouvé$/, 'Picked $1 · Drawn $2 · 1 hit'],
  [/^Cochés (.+) · Tirés (.+) · (\d+) trouvés$/, 'Picked $1 · Drawn $2 · $3 hits'],
  [/^1 numéro trouvé sur (\d+)$/, '1 number hit out of $1'],
  [/^(\d+) numéros trouvés sur (\d+)$/, '$1 numbers hit out of $2'],

  // Loterie
  [/^Ticket (.+) · tirage (.+) \((.*)\) · (\d+) n° · gain (\d+) RC$/, 'Ticket $1 · draw $2 ($3) · $4 # · win $5 RC'],
  [/^Ticket (.+) · tirage (.+) \((.*)\) · (\d+) n° · perdu$/, 'Ticket $1 · draw $2 ($3) · $4 # · lost'],
  [/^Solde insuffisant : un billet coûte (\d+) RC\.$/, 'Not enough credits: a ticket costs $1 RC.'],
  [/^1 billet réglé · meilleur billet : (\d+) n°$/, '1 ticket settled · best ticket: $1 #'],
  [/^(\d+) billets réglés · meilleur billet : (\d+) n°$/, '$1 tickets settled · best ticket: $2 #'],

  // Précision
  [/^Arrêt parfait · Parfait \(écart (.+) %\)$/, 'Perfect Stop · Perfect (off by $1%)'],
  [/^Arrêt parfait · Excellent \(écart (.+) %\)$/, 'Perfect Stop · Excellent (off by $1%)'],
  [/^Arrêt parfait · Bien \(écart (.+) %\)$/, 'Perfect Stop · Good (off by $1%)'],
  [/^Arrêt parfait · Raté \(écart (.+) %\)$/, 'Perfect Stop · Missed (off by $1%)'],
  [/^Lancer sur cible · Parfait \(écart (.+) %\)$/, 'Target Throw · Perfect (off by $1%)'],
  [/^Lancer sur cible · Excellent \(écart (.+) %\)$/, 'Target Throw · Excellent (off by $1%)'],
  [/^Lancer sur cible · Bien \(écart (.+) %\)$/, 'Target Throw · Good (off by $1%)'],
  [/^Lancer sur cible · Raté \(écart (.+) %\)$/, 'Target Throw · Missed (off by $1%)'],
];

// ------------------------------------------------------------------ Compléments générés
const MACHINE_NAMES_EN: Record<string, string> = {
  'Cascade Astrale 243': 'Astral Cascade 243',
  'Atlantide': 'Atlantis',
  'Couronne Expansible': 'Expanding Crown',
  'Jackpot Commun': 'Shared Jackpot',
};

for (const config of [...SLOT_MACHINE_LIST, ...PHASE23_SLOT_MACHINE_LIST]) {
  MESSAGES_GAME_EN[`Jouer à « ${config.name} »`] = `Play “${MACHINE_NAMES_EN[config.name] ?? config.name}”`;
  if (MACHINE_NAMES_EN[config.name]) MESSAGES_GAME_EN[config.name] = MACHINE_NAMES_EN[config.name]!;
}

const TABLE_NAME_EN: Record<string, string> = {
  'Accueil du Royale Casino': 'Royale Casino Reception',
  'Table de blackjack n°1': 'Blackjack Table 1',
  'Table de blackjack n°2': 'Blackjack Table 2',
  'Table de blackjack n°3': 'Blackjack Table 3',
  'Table de poker n°1': 'Poker Table 1',
  'Table de poker n°2': 'Poker Table 2',
  'Table de poker n°3': 'Poker Table 3',
  'Table de roulette n°1': 'Roulette Table 1',
  'Table de roulette n°2': 'Roulette Table 2',
  'Grande roulette du Royale': 'Royale Grand Roulette',
  'Table de craps n°1': 'Craps Table 1',
  'Table de craps n°2': 'Craps Table 2',
  'Table High Card': 'High Card Table',
  'Table de Sic Bo': 'Sic Bo Table',
  'Roulette française · Salon Astral': 'French Roulette · Astral Lounge',
  'Blackjack Double Exposure · Salon Astral': 'Double Exposure Blackjack · Astral Lounge',
  'Cascade 243 · Salon Astral': 'Cascade 243 · Astral Lounge',
  'Dé du Kraken · Taverne du Pirate': 'Kraken Dice · Pirate’s Tavern',
  'Guerre de cartes · Taverne du Pirate': 'Card War · Pirate’s Tavern',
  'Baccarat Banque · Taverne du Pirate': 'Baccarat Banque · Pirate’s Tavern',
  'Scène des tournois': 'Tournament Stage',
  'Table de baccarat': 'Baccarat Table',
  'Loto Royal · Loterie virtuelle': 'Royal Lotto · Virtual Lottery',
  'Stand « Lancer sur cible »': '“Target Throw” Stand',
  'Comptoir du bar Le Royale': 'The Royale Bar Counter',
  'Roue de la Fortune': 'Wheel of Fortune',
  'Borne Keno Royale': 'Royale Keno Machine',
  'Stand du Défi du jour': 'Daily Challenge Stand',
  'Borne « Arrêt parfait »': '“Perfect Stop” Machine',
  'Fontaine des vœux': 'Wishing Fountain',
  'Vitrine des trophées': 'Trophy Showcase',
  'Coin salon': 'Lounge Corner',
};

for (const table of TABLE_LIST) {
  const nameEn = TABLE_NAME_EN[table.name];
  const rulesEn = MESSAGES_GAME_EN[table.rules];
  if (nameEn) MESSAGES_GAME_EN[table.name] = nameEn;
  const prompt = tablePromptLabel(table);
  if (nameEn && rulesEn) {
    const p12 = table.p12Game;
    if (p12) {
      const frName = P12_GAME_NAMES[p12].fr;
      const enName = P12_GAME_NAMES[p12].en;
      MESSAGES_GAME_EN[`Jouer à « ${frName} » — ${table.rules}`] = `Play “${enName}” — ${rulesEn}`;
    } else if (prompt.startsWith('Jouer à « ')) {
      MESSAGES_GAME_EN[`Jouer à « ${table.name} » — ${table.rules}`] = `Play “${nameEn}” — ${rulesEn}`;
    } else {
      MESSAGES_GAME_EN[`${table.name} — ${table.rules}`] = `${nameEn} — ${rulesEn}`;
    }
  }
}

const ROOM_NAMES_EN: Record<string, string> = {
  'Avenue Royale': 'Royal Avenue',
  'Hall Principal': 'Main Hall',
  'Salle des Machines à Sous': 'Slot Machine Hall',
  'Salle de Blackjack': 'Blackjack Hall',
  'Salle de Poker': 'Poker Room',
  'Salle de Roulette': 'Roulette Hall',
  'Salle des Dés': 'Dice Hall',
  'Salle des Tournois': 'Tournament Hall',
  'Salon VIP': 'VIP Lounge',
  'Espace Social': 'Social Hub',
  'Bar Le Royale': 'The Royale Bar',
  'Salon Astral': 'Astral Lounge',
  'Taverne du Pirate': 'Pirate’s Tavern',
};

for (const room of ROOM_LIST) {
  const en = ROOM_NAMES_EN[room.name];
  if (en) MESSAGES_GAME_EN[`Préparation : ${room.name}…`] = `Preparing: ${en}…`;
}

// ------------------------------------------------------------------ Noms de mains de poker
const RANK_FR_SINGULAR = ['deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'valet', 'dame', 'roi', 'as'];
const RANK_FR_PLURAL = ['deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'valets', 'dames', 'rois', 'as'];
const RANK_EN_SINGULAR = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
const RANK_EN_PLURAL = ['twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings', 'aces'];

for (let i = 0; i < RANK_FR_SINGULAR.length; i++) {
  const fs = RANK_FR_SINGULAR[i]!;
  const fp = RANK_FR_PLURAL[i]!;
  const es = RANK_EN_SINGULAR[i]!;
  const ep = RANK_EN_PLURAL[i]!;
  MESSAGES_GAME_EN[`Carré de ${fp}`] = `Four of a kind, ${ep}`;
  MESSAGES_GAME_EN[`Brelan de ${fp}`] = `Three of a kind, ${ep}`;
  MESSAGES_GAME_EN[`Paire de ${fp}`] = `Pair of ${ep}`;
  MESSAGES_GAME_EN[`Quinte flush (${fs} haut)`] = `Straight flush (${es} high)`;
  MESSAGES_GAME_EN[`Couleur (${fs} haut)`] = `Flush (${es} high)`;
  MESSAGES_GAME_EN[`Suite (${fs} haut)`] = `Straight (${es} high)`;
  MESSAGES_GAME_EN[`Carte haute (${fs} haut)`] = `High card (${es} high)`;
  for (let j = 0; j < RANK_FR_PLURAL.length; j++) {
    const fp2 = RANK_FR_PLURAL[j]!;
    const ep2 = RANK_EN_PLURAL[j]!;
    MESSAGES_GAME_EN[`Full aux ${fp} par les ${fp2}`] = `Full house, ${ep} over ${ep2}`;
    MESSAGES_GAME_EN[`Double paire (${fp} et ${fp2})`] = `Two pair, ${ep} and ${ep2}`;
  }
}

// ------------------------------------------------------------------ Phase 18 : joueurs IA & réactions
Object.assign(MESSAGES_GAME_EN, {
  'prudent': 'cautious',
  'audacieux': 'bold',
  'mathématicien': 'mathematician',
  'chanceux': 'lucky',
  'nocturne': 'night owl',
  'Oui !': 'Yes!',
  'Bravo !': 'Bravo!',
  'Encore !': 'Again!',
  'Superbe !': 'Superb!',
  'Ça paie !': 'It pays!',
  'Soupir…': 'Sigh…',
  'Tant pis.': 'Oh well.',
  'Encore perdu ?': 'Lost again?',
  'Oh non…': 'Oh no…',
  'La prochaine est la bonne.': 'Next one is the one.',
  'Je n’ai plus rien… je quitte la table.': 'I’m out of chips… I’m leaving the table.',
  'Tapis vide, bonne chance à vous.': 'Tapped out, good luck to you.',
  'C’est fini pour moi ce soir.': 'That’s it for me tonight.',
});

// ------------------------------------------------------------------ Phase 21 : baccara 6 jeux, craps, Saison 2 et Ligue
Object.assign(MESSAGES_GAME_EN, {
  'Nouveau sabot de 6 jeux mélangé.': 'New six-deck shoe shuffled.',
  'Nouveau sabot de 6 jeux mélangé': 'New six-deck shoe shuffled',
});
