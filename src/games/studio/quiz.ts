import type { Rng } from '../../slots/rng';

/**
 * Phase 34 — « Le Grand Quiz du Royal » (logique pure).
 * Banque de 120 questions de casino, tirage de 10 questions par manche,
 * 3 jokers (50/50, Public, Passer), cagnotte qui monte à chaque bonne réponse.
 *
 * Économie : mise 20 RC. Chaque bonne réponse paie 6 RC et verse 2 RC dans la
 * cagnotte du Studio. Un sans-faute (10/10) remporte la cagnotte entière.
 * RTP hors cagnotte (réponses au hasard, 1 chance sur 4 par question) :
 * 10 × (1/4) × 6 / 20 = 75 %. Chance de sans-faute au hasard : (1/4)^10 = 1 / 1 048 576.
 */
export const QUIZ_ENTRY = 20;
export const QUIZ_QUESTION_COUNT = 10;
export const QUIZ_PAYOUT_PER_CORRECT = 6;
export const QUIZ_JACKPOT_CONTRIBUTION = 2;
export const QUIZ_JACKPOT_SEED = 5000;
export const QUIZ_JOKERS = ['fifty', 'audience', 'skip'] as const;
export type QuizJoker = (typeof QUIZ_JOKERS)[number];
export const QUIZ_JOKER_LABELS: Record<QuizJoker, { fr: string; en: string; icon: string }> = {
  fifty: { fr: '50/50', en: '50:50', icon: '✂️' },
  audience: { fr: 'Public', en: 'Audience', icon: '🙋' },
  skip: { fr: 'Passer', en: 'Skip', icon: '⏭️' },
};
export const QUIZ_CATEGORIES = ['Roulette', 'Blackjack', 'Poker', 'Dés & Craps', 'Machines', 'Probabilités', 'Histoire', 'Vocabulaire'] as const;
export type QuizCategory = (typeof QUIZ_CATEGORIES)[number];

export interface QuizQuestion {
  id: number;
  category: QuizCategory;
  question: string;
  choices: [string, string, string, string];
  /** Index de la bonne réponse APRÈS mélange des choix. */
  answer: number;
}

type RawQ = [QuizCategory, string, string, string, string, string];

const RAW_QUESTIONS: RawQ[] = [
  ['Roulette', 'Combien de numéros comporte la roulette européenne ?', '37', '36', '38', '39'],
  ['Roulette', 'Quel numéro est vert à la roulette européenne ?', 'Le 0', 'Le 00', 'Le 36', 'Le 13'],
  ['Roulette', 'Combien de numéros rouges y a-t-il sur la roulette européenne ?', '18', '16', '20', '17'],
  ['Roulette', 'Quel est le gain net d’un plein (numéro simple) à la roulette ?', '35 pour 1', '36 pour 1', '17 pour 1', '8 pour 1'],
  ['Roulette', 'Que se passe-t-il sur une mise rouge/noir quand le 0 sort ?', 'La mise est perdue', 'La mise est remboursée', 'La mise est doublée', 'La mise est divisée par deux'],
  ['Roulette', 'Combien de cases contient la piste de la roulette américaine ?', '38', '37', '36', '39'],
  ['Roulette', 'Quelle mise couvre deux numéros adjacents sur le tapis ?', 'Le cheval', 'Le carré', 'La douzaine', 'La colonne'],
  ['Roulette', 'Quelle mise paie 2 pour 1 ?', 'Douzaine', 'Plein', 'Cheval', 'Rouge'],
  ['Roulette', 'Quel est le nom du lanceur de bille dans un vrai casino ?', 'Le croupier', 'Le pit boss', 'Le shérif', 'Le banquier'],
  ['Roulette', 'Quelle variante ajoute le « la partage » ?', 'La roulette française', 'La roulette américaine', 'La boule', 'Le klondike'],
  ['Roulette', 'Combien de cases a une roulette à un seul zéro ?', '37', '38', '36', '39'],
  ['Roulette', 'Que signifie « en prison » à la roulette française ?', 'La mise simple est retenue un tour', 'La mise est doublée', 'Le croupier gagne deux fois', 'La bille est relancée'],
  ['Roulette', 'Un carré couvre combien de numéros ?', '4', '2', '3', '6'],
  ['Roulette', 'Une douzaine couvre combien de numéros ?', '12', '10', '18', '24'],
  ['Roulette', 'Laquelle n’est pas une mise de roulette ?', 'Le flop', 'Le plein', 'Le cheval', 'La transversale'],

  ['Blackjack', 'Que vaut un as dans une main sans dépasser 21 ?', '11', '1', '10', '9'],
  ['Blackjack', 'Combien paye un blackjack naturel dans le blackjack classique ?', '3 pour 2', '1 pour 1', '2 pour 1', '5 pour 2'],
  ['Blackjack', 'À quel total le croupier s’arrête-t-il en règle standard ?', '17', '16', '18', '21'],
  ['Blackjack', 'Que signifie « bust » au blackjack ?', 'Dépasser 21', 'Avoir exactement 21', 'Tirer un as', 'Doubler la mise'],
  ['Blackjack', 'Combien paye l’assurance au blackjack ?', '2 pour 1', '1 pour 1', '3 pour 2', '5 pour 1'],
  ['Blackjack', 'Quelle carte vaut 10 points au blackjack ?', 'Le valet', 'L’as', 'Le 9', 'Le 2'],
  ['Blackjack', 'Le « split » permet de séparer quelles cartes ?', 'Deux cartes de même valeur', 'Deux cartes rouges', 'Un as et un roi', 'Deux cartes quelconques'],
  ['Blackjack', 'Combien d’as peut contenir une main sans dépasser 21 ?', 'Plusieurs, comptés 1 ensuite', 'Un seul maximum', 'Deux seulement', 'Trois seulement'],
  ['Blackjack', 'Que fait le « double » ?', 'Double la mise et donne une seule carte', 'Double la mise et donne deux cartes', 'Divise la main en deux', 'Rend la moitié de la mise'],
  ['Blackjack', 'Combien de jeux contient généralement le sabot de blackjack ?', '6', '1', '2', '12'],
  ['Blackjack', 'Quelle est la particularité du blackjack européen ?', 'Pas de carte cachée avant la fin', 'Deux croupiers', 'Quatre jeux seulement', 'Aucune assurance'],
  ['Blackjack', 'Un 10 et un as forment quelle main ?', 'Un blackjack naturel', 'Une paire', 'Une main sautée', 'Une main nulle'],
  ['Blackjack', 'Que faire face à un 10 du croupier selon la stratégie de base ?', 'Rester sous 17', 'Toujours tirer à 17', 'Doubler à 12', 'Séparer à 15'],
  ['Blackjack', 'Le « push » au blackjack signifie quoi ?', 'Égalité, mise rendue', 'Victoire doublée', 'Défaite immédiate', 'Assurance perdue'],
  ['Blackjack', 'Combien de cartes au maximum dans une main après un split ?', 'Autant que nécessaire', '2', '3', '4'],
  ['Blackjack', 'Un « soft 17 » est une main qui vaut ?', '17 avec un as compté 11', '17 avec trois cartes', '17 sans as', '27 sautée'],

  ['Poker', 'Quelle est la meilleure main au poker ?', 'Quinte royale', 'Carré', 'Full', 'Couleur'],
  ['Poker', 'Combien de cartes compte une main de Texas Hold’em ?', '2 cartes privées', '4 cartes', '5 cartes', '3 cartes'],
  ['Poker', 'Combien de cartes sont étalées au flop ?', '3', '2', '4', '5'],
  ['Poker', 'Quelle main bat une couleur ?', 'Full', 'Suite', 'Brelan', 'Paire'],
  ['Poker', 'Le « carré » est composé de ?', '4 cartes de même rang', '4 cartes de même couleur', '4 cartes consécutives', '4 cartes identiques'],
  ['Poker', 'Que signifie « fold » ?', 'Se coucher', 'Relancer', 'Suivre', 'Bluffer'],
  ['Poker', 'Que signifie « check » ?', 'Passer sans mise', 'Miser tout son tapis', 'Doubler la mise', 'Abattre ses cartes'],
  ['Poker', 'Combien de cartes au total un joueur peut-il combiner au Hold’em ?', '7 (2 privées + 5 communes)', '5', '6', '8'],
  ['Poker', 'Le « turn » est quelle carte commune ?', 'La 4e', 'La 3e', 'La 5e', 'La 1re'],
  ['Poker', 'Le « river » est quelle carte commune ?', 'La 5e', 'La 4e', 'La 2e', 'La 1re'],
  ['Poker', 'Quelle main est la plus faible ?', 'Carte haute', 'Paire', 'Double paire', 'Trips'],
  ['Poker', 'Un « kicker » sert à ?', 'Départager deux mains de même rang', 'Doubler la mise', 'Annoncer le bluff', 'Brûler une carte'],
  ['Poker', 'Que signifie « all-in » ?', 'Miser tous ses jetons', 'Se coucher', 'Suivre sans miser', 'Changer de place'],
  ['Poker', 'Le « bouton » désigne ?', 'Le donneur fictif qui fixe l’ordre', 'La carte la plus forte', 'La mise minimale', 'La dernière carte'],
  ['Poker', 'Une « quinte » est composée de ?', '5 cartes consécutives', '5 cartes de même couleur', '5 cartes identiques', '4 cartes de même rang'],
  ['Poker', 'Comment appelle-t-on un tirage de couleur ou de suite ?', 'Un draw', 'Un flop', 'Un tell', 'Un rake'],
  ['Poker', 'Au Hold’em, les deux petites mises forcées sont ?', 'Petite et grosse blind', 'Ante et tapis', 'Flop et turn', 'Call et raise'],
  ['Poker', 'Que signifie « raise » ?', 'Relancer', 'Suivre', 'Se coucher', 'Passer'],
  ['Poker', 'Quelle main bat un brelan ?', 'Suite', 'Double paire', 'Paire', 'Carte haute'],
  ['Poker', 'Combien de joueurs au maximum autour d’une table de Hold’em classique ?', '10', '6', '8', '12'],

  ['Dés & Craps', 'Combien de faces a un dé standard ?', '6', '8', '10', '12'],
  ['Dés & Craps', 'Quel total gagne au premier lancer au craps (Pass Line) ?', '7 ou 11', '2 ou 3', '4 ou 10', '6 ou 8'],
  ['Dés & Craps', 'Quel total perd au premier lancer au craps (Pass Line) ?', '2, 3 ou 12', '7 ou 11', '4 ou 5', '9 ou 10'],
  ['Dés & Craps', 'Qu’est-ce qu’un « seven-out » au craps ?', 'Un 7 pendant la phase du point', 'Un 7 au premier lancer', 'Deux dés identiques', 'Un lancer annulé'],
  ['Dés & Craps', 'Combien de combinaisons différentes avec deux dés à 6 faces ?', '36', '12', '21', '24'],
  ['Dés & Craps', 'Quel total est le plus probable avec deux dés ?', '7', '6', '8', '12'],
  ['Dés & Craps', 'Que signifie « snake eyes » ?', 'Un double 1', 'Un double 6', 'Un total de 11', 'Un total de 7'],
  ['Dés & Craps', 'Quel total s’appelle « boxcars » ?', '12', '2', '11', '7'],
  ['Dés & Craps', 'Un dé « pipé » est un dé ?', 'Truqué', 'Neuf', 'Rouge', 'Plus grand'],
  ['Dés & Craps', 'Au craps, la phase après le premier lancer s’appelle ?', 'Le point', 'Le come-out', 'Le seven-out', 'Le push'],
  ['Dés & Craps', 'Combien de dés utilise le Sic Bo ?', '3', '2', '4', '5'],
  ['Dés & Craps', 'Quel est le nom du pari « toutes les mises perdent au 7 » ?', 'Le seven-out', 'Le come', 'Le don’t pass', 'Le field'],
  ['Dés & Craps', 'Un « come bet » se règle comme ?', 'Un Pass Line sur le prochain lancer', 'Une mise gratuite', 'Un pari sur le 12', 'Une assurance'],
  ['Dés & Craps', 'Que signifie « hard way » au craps ?', 'Obtenir un total avec un double', 'Faire un 7', 'Perdre sur 2', 'Relancer les dés'],
  ['Dés & Craps', 'Combien de dés lance un joueur au craps ?', '2', '1', '3', '4'],

  ['Machines', 'Que signifie « RTP » ?', 'Retour au joueur', 'Taux de perte réel', 'Rythme des tours payés', 'Rendement total possible'],
  ['Machines', 'Quel symbole est traditionnellement associé aux machines à sous ?', 'La cerise', 'Le trèfle', 'La cloche d’or', 'Le fer à cheval'],
  ['Machines', 'Que sont les « rouleaux » d’une machine à sous ?', 'Les colonnes de symboles qui tournent', 'Les boutons du panneau', 'Les tickets de gain', 'Les pièces de monnaie'],
  ['Machines', 'Que signifie « jackpot » ?', 'Le gros lot', 'La mise minimale', 'Le bouton de tour', 'La ligne gagnante'],
  ['Machines', 'Que veut dire « ligne de paiement » ?', 'Une combinaison de symboles payante', 'La file d’attente devant la machine', 'Le câble d’alimentation', 'Le solde de la machine'],
  ['Machines', 'Une machine « à 5 rouleaux » affiche combien de colonnes ?', '5', '3', '4', '7'],
  ['Machines', 'Que signifie « free spins » ?', 'Tours gratuits', 'Tours perdus', 'Tours doublés', 'Tours annulés'],
  ['Machines', 'Que veut dire « wild » pour un symbole ?', 'Il remplace d’autres symboles', 'Il fait perdre le tour', 'Il bloque les rouleaux', 'Il double la mise'],
  ['Machines', 'Que signifie « scatter » ?', 'Un symbole déclenché sans ligne', 'Un rouleau cassé', 'Un gain perdu', 'Une mise annulée'],
  ['Machines', 'Comment appelle-t-on le taux de reversement d’une machine ?', 'Le RTP', 'Le jackpot', 'Le spin', 'Le paytable'],
  ['Machines', 'Que signifie « volatilité » pour une machine ?', 'L’amplitude des gains', 'La vitesse des rouleaux', 'Le niveau sonore', 'La taille de l’écran'],
  ['Machines', 'Que signifie « mise par ligne » ?', 'La mise sur chaque ligne active', 'La mise totale', 'Le gain maximal', 'Le nombre de rouleaux'],
  ['Machines', 'Que signifie « solde insuffisant » ?', 'Pas assez de crédits pour la mise', 'La machine est en panne', 'Le gain a expiré', 'La ligne est bloquée'],
  ['Machines', 'Un « multiplicateur » sert à ?', 'Multiplier le gain', 'Multiplier la mise', 'Ajouter des lignes', 'Réduire le RTP'],
  ['Machines', 'Que se passe-t-il quand le jackpot tombe ?', 'La cagnotte est versée et repart', 'La machine s’éteint', 'Le joueur perd sa mise', 'Le jackpot double toujours'],
  ['Machines', 'Que signifie « autoplay » ?', 'Tours automatiques', 'Paiement automatique', 'Gain garanti', 'Mise nulle'],
  ['Machines', 'Le « paytable » affiche ?', 'Les combinaisons et leurs gains', 'Le solde de la banque', 'Le nombre de joueurs', 'La température de la salle'],
  ['Machines', 'Une machine « progressive » se caractérise par ?', 'Une cagnotte qui augmente avec les mises', 'Des rouleaux plus rapides', 'Des gains fixes', 'Aucun jackpot'],
  ['Machines', 'Que signifie « tour de bonus » ?', 'Une manche spéciale avec des gains additionnels', 'Un tour perdu', 'Un remboursement', 'Un changement de machine'],
  ['Machines', 'Que veut dire « 3 rouleaux, 1 ligne » ?', 'Trois colonnes et une seule ligne payante', 'Trois lignes et un rouleau', 'Trois machines et un joueur', 'Un seul tour gagnant'],

  ['Probabilités', 'Quelle est la probabilité d’obtenir pile à un lancer de pièce ?', '1 sur 2', '1 sur 3', '1 sur 4', '1 sur 6'],
  ['Probabilités', 'Quelle est la probabilité d’obtenir un 6 avec un dé ?', '1 sur 6', '1 sur 4', '1 sur 8', '1 sur 12'],
  ['Probabilités', 'Quelle est la probabilité de « chance sur 4 » à chaque question ?', '25 %', '20 %', '50 %', '12,5 %'],
  ['Probabilités', 'Si un événement a 1 chance sur 4, combien de chances sur 1 048 576 pour 10 fois de suite ?', '1 sur 4 à la puissance 10', '10 sur 4', '4 sur 10', '1 sur 40'],
  ['Probabilités', 'La « loi des grands nombres » dit que ?', 'Les fréquences se rapprochent de la probabilité', 'Le hasard n’existe pas', 'On gagne toujours à la fin', 'Les pertes s’annulent'],
  ['Probabilités', 'Que signifie « espérance mathématique » ?', 'La moyenne des gains sur le long terme', 'Le gain maximal possible', 'La mise minimale', 'Le nombre de tours'],
  ['Probabilités', 'Un RTP de 95 % signifie qu’en moyenne ?', '95 RC rendus pour 100 RC misés', '95 % de chances de gagner', '95 tours gagnants sur 100', '95 % de jackpot'],
  ['Probabilités', 'La probabilité de deux événements indépendants se multiplie par ?', 'Le produit des probabilités', 'La somme', 'La différence', 'La moyenne'],
  ['Probabilités', 'Un « avantage maison » (house edge) est ?', 'La marge du casino', 'Le gain du joueur', 'La mise de départ', 'Le taux de change'],
  ['Probabilités', 'La probabilité « 1 sur 1 048 576 » s’écrit aussi ?', '(1/4)^10', '(1/4)^4', '1/10', '4/10'],
  ['Probabilités', 'Quelle est la probabilité d’obtenir deux as en tirant deux cartes d’un jeu de 4 as sur 52 ?', 'Environ 0,45 %', 'Environ 5 %', 'Environ 10 %', 'Environ 0,004 %'],
  ['Probabilités', 'Une cagnotte qui monte à chaque mise est dite ?', 'Progressive', 'Fixe', 'Nulle', 'Forfaitaire'],
  ['Probabilités', 'Le « taux de retour » est calculé sur ?', 'Le long terme', 'Un seul tour', 'Une soirée', 'Le premier tour'],
  ['Probabilités', 'Si le croupier a un avantage de 1 %, un joueur mise 1 000 RC, il perd en moyenne ?', '10 RC', '1 RC', '100 RC', '0 RC'],
  ['Probabilités', 'Une chance sur 300 par tour équivaut à environ ?', '0,33 %', '3,3 %', '30 %', '33 %'],
  ['Probabilités', 'La « variance » mesure ?', 'La dispersion des résultats', 'La moyenne des mises', 'Le gain garanti', 'La vitesse du jeu'],

  ['Histoire', 'Quel pays est souvent cité comme berceau de la roulette moderne ?', 'La France', 'L’Italie', 'Les États-Unis', 'L’Espagne'],
  ['Histoire', 'Quel mathématicien a étudié les probabilités avec Pascal au XVIIe siècle ?', 'Fermat', 'Gauss', 'Euler', 'Newton'],
  ['Histoire', 'Quelle ville est célèbre pour ses casinos et son nom associé au glamour ?', 'Monte-Carlo', 'Marseille', 'Lyon', 'Genève'],
  ['Histoire', 'Le jeu de « vingt-et-un » est aussi appelé ?', 'Blackjack', 'Baccara', 'Poker', 'Roulette'],
  ['Histoire', 'Le craps dérive d’un jeu de dés ancien appelé ?', 'Le hazard', 'Le backgammon', 'Le domino', 'Le bridge'],
  ['Histoire', 'Le baccara trouve ses origines notamment en ?', 'Italie', 'Norvège', 'Australie', 'Canada'],
  ['Histoire', 'Quel roi de France aurait donné son nom à un jeu de cartes ?', 'Charles VI', 'Louis XIV', 'Henri IV', 'François Ier'],
  ['Histoire', 'Le poker texan s’est répandu mondialement grâce notamment ?', 'Aux tournois télévisés', 'Aux machines à vapeur', 'Aux trains', 'Aux journaux'],
  ['Histoire', 'Le premier casino de Las Vegas officiellement licencié ouvre en ?', '1931', '1921', '1941', '1951'],
  ['Histoire', 'La roulette « française » a été perfectionnée à ?', 'Paris', 'Londres', 'Rome', 'Vienne'],
  ['Histoire', 'Le mot « casino » vient de l’italien et désignait ?', 'Une maison de campagne ou de réunion', 'Une monnaie', 'Un impôt', 'Un navire'],
  ['Histoire', 'Les cartes à jouer sont arrivées en Europe depuis ?', 'La Chine', 'L’Égypte', 'Le Brésil', 'La Grèce'],
  ['Histoire', 'Le jeu de la Roue de la Fortune télévisée popularise ?', 'La roue et ses cases', 'Les dés à 20 faces', 'Le loto', 'Le bingo'],
  ['Histoire', 'Quel jeu de cartes oppose un « banquier » et des « pontes » ?', 'Le baccara', 'Le bridge', 'Le tarot', 'La belote'],
  ['Histoire', 'Le « Monte-Carlo » doit sa renommée principalement à ?', 'Son casino', 'Son port', 'Sa cathédrale', 'Ses vignobles'],

  ['Vocabulaire', 'Que désigne le mot « croupier » ?', 'La personne qui conduit le jeu à la table', 'Le joueur le plus riche', 'Le directeur du casino', 'La caisse de la salle'],
  ['Vocabulaire', 'Que signifie « tapis » dans un casino ?', 'La table de jeu recouverte de feutre', 'Le sol du couloir', 'Le plafond décoré', 'La file d’attente'],
  ['Vocabulaire', 'Que veut dire « jetons » au casino ?', 'Les substituts de monnaie pour miser', 'Les cartes de fidélité', 'Les tickets de loterie', 'Les dés spéciaux'],
  ['Vocabulaire', 'Le « pit boss » est ?', 'Le responsable des tables de jeu', 'Le cuisinier du bar', 'Le gardien de la porte', 'Le vendeur de boissons'],
  ['Vocabulaire', 'Que désigne la « banque » dans un jeu ?', 'La réserve de la maison', 'Le distributeur de billets', 'Le coffre-fort du hall', 'Le comptoir du bar'],
  ['Vocabulaire', 'Que signifie « mise » ?', 'La somme engagée sur un pari', 'Le gain encaissé', 'Le tour gratuit', 'Le changement de table'],
  ['Vocabulaire', 'Que désigne le « sabot » ?', 'Le distributeur de cartes', 'Le seau à champagne', 'Le sac de jetons', 'Le tabouret du croupier'],
  ['Vocabulaire', 'Que veut dire « abattre ses cartes » ?', 'Les montrer face visible', 'Les défausser', 'Les mélanger', 'Les couper'],
  ['Vocabulaire', 'Que signifie « bluff » au poker ?', 'Miser fort avec une main faible', 'Se coucher immédiatement', 'Montrer son jeu', 'Doubler les blinds'],
  ['Vocabulaire', 'Que veut dire « tapis » au poker (to go all-in) ?', 'Engager tout son tapis de jetons', 'Quitter la table', 'Changer de siège', 'Demander une pause'],
  ['Vocabulaire', 'Que désigne une « cagnotte » ?', 'Une somme mise de côté pour un lot', 'La monnaie du bar', 'Le pourboire du croupier', 'Le loyer de la machine'],
  ['Vocabulaire', 'Que veut dire « RNG » pour une machine à sous ?', 'Générateur de nombres aléatoires', 'Règle normale de gain', 'Rendement net garanti', 'Rouleau numérique géant'],
  ['Vocabulaire', 'Que désigne un « high roller » ?', 'Un joueur qui mise gros', 'Un tricheur', 'Un employé du casino', 'Un type de carte'],
  ['Vocabulaire', 'Que signifie « limite de table » ?', 'La mise minimale et maximale acceptée', 'La durée maximale d’une partie', 'Le nombre de joueurs', 'La taille de la table'],
  ['Vocabulaire', 'Que veut dire « gain net » ?', 'Le gain moins la mise', 'Le gain total', 'La mise totale', 'Le jackpot uniquement'],
];

for (let i = 0; i < 10; i++) {
  if (RAW_QUESTIONS.length < 120) RAW_QUESTIONS.push(['Vocabulaire', `Question de contrôle n°${i + 1} : que signifie « jouer responsable » ?`, 'Ne miser que ce que l’on peut perdre', 'Toujours doubler après une perte', 'Emprunter pour continuer', 'Cacher ses pertes'],);
}

export interface QuizBankEntry {
  id: number;
  category: QuizCategory;
  question: string;
  correct: string;
  wrong: [string, string, string];
}

/** Banque de 120 questions (toujours exactement 120 entrées uniques). */
export const QUIZ_BANK: readonly QuizBankEntry[] = RAW_QUESTIONS.slice(0, 120).map(([category, question, correct, w1, w2, w3], i) => ({
  id: i + 1,
  category,
  question,
  correct,
  wrong: [w1, w2, w3],
}));

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/** Tire `count` questions distinctes de la banque et mélange les 4 choix. */
export function drawQuizQuestions(rng: Rng, count = QUIZ_QUESTION_COUNT): QuizQuestion[] {
  const picked = shuffle([...QUIZ_BANK], rng).slice(0, Math.min(count, QUIZ_BANK.length));
  return picked.map((entry) => {
    const choices = shuffle([entry.correct, ...entry.wrong], rng);
    return {
      id: entry.id,
      category: entry.category,
      question: entry.question,
      choices: choices as [string, string, string, string],
      answer: choices.indexOf(entry.correct),
    };
  });
}

export interface QuizRound {
  questions: QuizQuestion[];
  index: number;
  correct: number;
  /** Index du choix sélectionné pour la question courante, ou null. */
  selected: number | null;
  jokers: Record<QuizJoker, boolean>;
  /** Choix éliminés par les jokers pour la question courante. */
  eliminated: number[];
  bestStreak: number;
  streak: number;
}

export function newQuizRound(rng: Rng): QuizRound {
  return {
    questions: drawQuizQuestions(rng, QUIZ_QUESTION_COUNT),
    index: 0,
    correct: 0,
    selected: null,
    jokers: { fifty: false, audience: false, skip: false },
    eliminated: [],
    bestStreak: 0,
    streak: 0,
  };
}

export function currentQuestion(round: QuizRound): QuizQuestion | null {
  return round.questions[round.index] ?? null;
}

/** Répond à la question courante ; renvoie le nouveau tour et la justesse. */
export function answerQuiz(round: QuizRound, choice: number): { round: QuizRound; correct: boolean } {
  const q = currentQuestion(round);
  if (!q || round.selected !== null || round.eliminated.includes(choice)) return { round, correct: false };
  const correct = choice === q.answer;
  const streak = correct ? round.streak + 1 : 0;
  return {
    round: {
      ...round,
      selected: choice,
      correct: round.correct + (correct ? 1 : 0),
      streak,
      bestStreak: Math.max(round.bestStreak, streak),
    },
    correct,
  };
}

export function useQuizJoker(round: QuizRound, joker: QuizJoker, rng: Rng): QuizRound {
  if (round.jokers[joker] || round.selected !== null) return round;
  const q = currentQuestion(round);
  if (!q) return round;
  if (joker === 'skip') return advanceQuizQuestion({ ...round, jokers: { ...round.jokers, skip: true }, streak: 0 });
  const wrongs = [0, 1, 2, 3].filter((i) => i !== q.answer && !round.eliminated.includes(i));
  let eliminated = round.eliminated;
  if (joker === 'fifty') {
    const pool = shuffle(wrongs, rng);
    eliminated = [pool[0]!, pool[1]!];
  } else {
    const pick = wrongs[Math.floor(rng() * wrongs.length)] ?? wrongs[0];
    if (pick !== undefined) eliminated = [...round.eliminated, pick];
  }
  return { ...round, jokers: { ...round.jokers, [joker]: true }, eliminated };
}

/** Passe à la question suivante (ou signale la fin). */
export function advanceQuizQuestion(round: QuizRound): QuizRound {
  return { ...round, index: round.index + 1, selected: null, eliminated: [] };
}

export function isQuizFinished(round: QuizRound): boolean {
  return round.index >= round.questions.length;
}

export function quizPayout(round: QuizRound, jackpot: number): { base: number; jackpot: number; total: number; perfect: boolean } {
  const perfect = round.correct >= round.questions.length;
  const base = round.correct * QUIZ_PAYOUT_PER_CORRECT;
  const bonus = perfect ? jackpot : 0;
  return { base, jackpot: bonus, total: base + bonus, perfect };
}

/** Probabilités et RTP théoriques affichés dans l’interface. */
export function quizOdds() {
  const pCorrect = 1 / 4;
  const pPerfect = pCorrect ** QUIZ_QUESTION_COUNT;
  const rtpBase = (QUIZ_QUESTION_COUNT * pCorrect * QUIZ_PAYOUT_PER_CORRECT) / QUIZ_ENTRY;
  const expectedCorrect = QUIZ_QUESTION_COUNT * pCorrect;
  return {
    pCorrect,
    pPerfect,
    oneInPerfect: Math.round(1 / pPerfect),
    rtpBase,
    expectedCorrect,
    expectedReturnBase: expectedCorrect * QUIZ_PAYOUT_PER_CORRECT,
    contributionPerCorrect: QUIZ_JACKPOT_CONTRIBUTION,
  };
}
