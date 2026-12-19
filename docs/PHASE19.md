# Phase 19 — Le Casino Vivant : règles, RTP, probabilités et simulations

Monnaie virtuelle uniquement : les Royal Chips (RC) sont offerts et n’ont aucune valeur réelle. Aucun achat, aucun dépôt, aucun retrait. Tous les jeux, tournois, primes, bonus et jackpots de cette phase utilisent exclusivement des RC virtuels via la banque `src/economy/bank.ts` et sont couverts par le budget de session de la Phase 18.

Les fonctions de calcul pures sont dans `src/games/phase19/` et les tests qui échouent si les maths ne collent pas sont dans `src/games/__tests__/phase19.statistics.test.ts` et `src/games/__tests__/phase19.units.test.ts`.

## 1. Texas Hold’em 6-max (`holdem.ts`, `holdemStore.ts`)

- Table de 6 joueurs : 1 joueur humain et 5 IA (`Comtesse Vera` prudente, `Marco « Lux »` agressif, `Dorian Bluff` bluffeur, `Prof. Ada` mathématique, `Bruno Tonnerre` agressif).
- Achat de session : 500 RC → tapis de 2 000 jetons. Les jetons restants sont reversés à la sortie à raison de 1 jeton = 0,25 RC (2 000 jetons = 500 RC). Achat débité par `bank().stakeChips`, suivi par `useSessionStore.record(500, 0)` ; reversement crédité et enregistré via `record(0, cashout)`.
- Déroulement complet : 2 cartes fermées par joueur, flop (3 cartes), turn, rivière, une carte à la fois (animations `PlayingCard` échelonnées), mises, relances, tapis, abattage avec toutes les combinaisons (évaluateur exact `evaluateBest` : carte haute, paire, deux paires, brelan, suite, couleur, full, carré, quinte flush, quinte flush royale).
- Blindes : 10/20, doublées toutes les 5 mains : 10/20, 20/40, 40/80, 80/160, 160/320, 320/640 (niveau plafonné à 6). Le bouton tourne à chaque main.
- Cotes affichées pour le joueur : cotes du pot = `montant à suivre / (pot actuel + montant à suivre)` ; équité estimée par Monte Carlo (140 itérations en jeu, 400 dans les tests) contre les adversaires encore en jeu, cartes adverses inconnues, sans jamais regarder les cartes cachées des IA.
- Probabilités exactes d’une main de 7 cartes (utilisées comme référence dans le test à 100 000 donnes) :

| Catégorie | Probabilité exacte |
| --- | ---: |
| Carte haute | 17,4119 % |
| Paire | 43,8225 % |
| Deux paires | 23,4955 % |
| Brelan | 4,8299 % |
| Suite | 4,6194 % |
| Couleur | 3,0255 % |
| Full | 2,5961 % |
| Carré | 0,1681 % |
| Quinte flush (royale incluse) | 0,03108 % |

- Conservation des jetons vérifiée sur 1 000 mains complètes : la somme des tapis des 6 sièges reste exactement 12 000 jetons après chaque abattage (aucun jeton créé ni perdu).

## 2. Roulette à mises annoncées (`announcedBets.ts`, intégration `tableStore.ts` / `RouletteGame.tsx`)

Roue européenne unique 0–36, 37 cases équiprobables (1/37). Paiements réels du tapis : plein 35:1, cheval 17:1, transversale 11:1, carré 8:1, douzaine/colonne 2:1, chances simples 1:1. Chaque annonce est décomposée en mises réelles et posée sur le tapis avec la valeur du jeton sélectionnée.

| Annonce | Jetons | Numéros couverts | Décomposition |
| --- | ---: | ---: | --- |
| Voisins du zéro | 9 | 17 | 2 sur transversale 0-2-3 ; 1 sur chevaux 4-7, 12-15, 18-21, 19-22, 32-35 ; 2 sur carré 25-26-28-29 |
| Tiers du cylindre | 6 | 12 | 1 sur chaque cheval 5-8, 10-11, 13-16, 23-24, 27-30, 33-36 |
| Orphelins | 5 | 8 | 1 plein sur 1 ; 1 sur chevaux 6-9, 14-17, 17-20, 31-34 |
| Voisins en pleine piste | 5 | 5 | 1 plein sur le pivot choisi et ses 4 voisins du cylindre (pivot ±2) |

- RTP théorique : 36/37 = 97,2973 % sur chaque composant et donc sur chaque annonce (vérifié exactement par énumération des 37 cases dans les tests).
- Exemples de paiements exacts pour un jeton de 10 RC : Voisins sortie 25 → 180 RC retournés pour 90 misés (carré 25-26-28-29, 2 jetons) ; Tiers sortie 5 → 180 pour 60 ; Orphelins sortie 17 → 360 pour 50 (deux chevaux) ; Voisins pleine piste pivot 17 sortie 17 → 360 pour 50.
- Disposition réelle du tapis : 0 à gauche, grille 12 rangées × 3 colonnes avec 3-2-1 en haut et 36-35-34 en bas (`realTableRows()`).
- Simulation : 100 000 tours par annonce, écart au RTP théorique borné (test à ±2 points, chaque numéro ≈ couverture/37).

## 3. Poker vidéo multi-mains Jacks or Better 9/6 (`multiVideoPoker.ts`, `MultiVideoPokerGame.tsx`)

- 3, 5 ou 10 mains jouées en parallèle, 10 RC par main (30, 50 ou 100 RC par donne).
- Une main de base de 5 cartes est distribuée ; le joueur garde ou remplace chaque carte ; chaque main tire ses cartes de remplacement depuis son propre jeu indépendant de 47 cartes (les 5 cartes de base retirées).
- Table 9/6 : quinte royale 250×, quinte couleur 50×, carré 25×, full 9×, couleur 6×, suite 4×, brelan 3×, deux paires 2×, paire de valets ou mieux 1×.
- RTP optimal de la table 9/6 : 99,54 %. Stratégie de base intégrée (`chooseVideoPokerHolds`) : RTP mesuré ≈ 96,8 %.
- Simulation : 20 000 donnes × 5 mains = 100 000 mains, RTP simulé attendu 0,9677 ± 0,02 (test statistique).

## 4. Tournois (`tournaments.ts`, `tournamentStore.ts`, `TournamentsPanel.tsx`)

| Tournoi | Type | Entrée | Départ | Format | Prix (1er / 2e / 3e) |
| --- | --- | ---: | --- | --- | --- |
| Rush 21 | Blackjack | 200 RC | Prochaine tranche de 15 min | 8 manches à 100 jetons contre 5 IA, blackjack 3:2, croupier 16/17 | 700 / 300 / 100 RC |
| Coupe Royale | Poker Hold’em | 500 RC | Prochaine tranche de 15 min | 6 joueurs, 1 000 jetons, blindes 10/20 doublées toutes les 4 mains, éliminations | 1 800 / 800 / 400 RC |
| Fortune Express | Machines à sous | 100 RC | Prochaine tranche de 15 min | 10 tours à 10 RC sur Classic Slots contre 5 IA, gains cumulés | 300 / 150 / 60 RC |

- Inscription : droit d’entrée débité du solde (démo ou réel selon le mode) et enregistré dans le budget de session (`record(entryFee, 0)`). Annulation avant le début : remboursement intégral (`refundChips`, `record(0, entryFee)`).
- Classement en direct : score décroissant, le joueur passe devant à égalité, les éliminés sont classés derrière ; au poker, les éliminés les plus récents sont classés devant les premiers sortis.
- Fin propre : écran de résultat (rang, score, prix, classement complet), prix crédités (`creditChips` + `record(0, prize)`) et enregistrés dans le profil, historique local des 30 derniers tournois (`royale-casino:v2:tournaments`).
- Les trois tournois sont joués de bout en bout contre les IA dans les tests unitaires, avec vérification du solde, du budget de session et de l’historique.

## 5. Progression du joueur (`loyalty.ts`, `loyaltyStore.ts`, `LoyaltyPanel.tsx`)

- Niveau 1 à 50 : `niveau = 1 + floor(sqrt(RC joués / 100))`, plafonné à 50. Minimum de RC joués pour le niveau n : `(n − 1)² × 100`.
- Paliers et titres :

| Palier | RC joués minimum |
| --- | ---: |
| Nouveau venu | 0 |
| Habitué | 1 000 |
| Habitué confirmé | 5 000 |
| High roller | 20 000 |
| VIP Royal | 100 000 |
| Légende du casino | 500 000 |

- Prime quotidienne (une fois par jour local) : `100 + 25 × (niveau − 1) + 50 × floor((niveau − 1) / 5)` RC virtuels, multipliée par le multiplicateur de récompense de l’événement actif. Exemples : niveau 1 = 100 RC, niveau 6 = 275 RC, niveau 50 = 1 775 RC.
- Jetons de fidélité : 1 jeton par 100 RC joués. Boutique : Cadre Néon Royal (60, cosmétique `frame-neon`), Tapis Bordeaux royal (70, cosmétique `table-bordeaux`), Titre Légende du Hall (100, cosmétique `title-hall`), Partie gratuite 100 RC (40), Partie gratuite 250 RC (90).
- Page de profil : niveau et progression, palier et titre, solde de fidélité, prime quotidienne, statistiques par jeu, plus gros gain, temps passé (suivi toutes les 10 s en jeu), succès débloqués, boutique et historique des tournois.

## 6. Vie du casino (`casinoLife.ts`, `casinoLifeStore.ts`, `CasinoLifePanel.tsx`, `CasinoLifeTicker.tsx`)

Événements selon l’heure réelle locale (les multiplicateurs ne modifient jamais les probabilités ni les RTP des jeux) :

| Événement | Créneau | Limites de table | Fidélité | Jackpot |
| --- | --- | --- | --- | --- |
| Soirée High Roller | 20h–23h | ×5 | ×2 | ×1 |
| Heure du jackpot | 18h–20h | ×1 | ×1,5 | ×2 |
| Nuit calme | 0h–6h | ÷2 | ×2 | ×1 |
| Journée normale | autres heures | ×1 | ×1 | ×1 |

- Les limites effectives s’appliquent aux tables de roulette, blackjack, baccara et craps (`tableLimitsFor(kind, now)`), avec les valeurs de base 5–1 000, 10–500, 20–1 000 et 10–1 000 RC.
- Annonces visibles dans le hall, au bar et sur l’écran d’accueil (`CasinoLifeTicker`) : événement actif, compte à rebours, jackpot progressif du hall.
- Jackpot progressif du hall : machine `cosmic-jackpot` (Cosmic Jackpot), graine 25 000 RC. Il augmente de 1 % des mises du joueur (arrondi, minimum 1 RC, ×2 pendant l’Heure du jackpot) et des mises simulées des joueurs IA (5 à 200 RC toutes les 4 s, 1 % versée, même multiplicateur). Il est versé au joueur qui décroche le jackpot sur cette machine (crédité comme bonus et enregistré dans le budget de session), puis remis à 25 000 RC. Le solde est conservé localement (`royale-casino:v2:hall-jackpot`).

## 7. Vérification

- Tests statistiques : 100 000 mains Hold’em de 7 cartes (fréquences), 1 000 mains complètes (conservation des jetons), 100 000 tours par annonce de roulette (RTP exact et simulé, couvertures), 100 000 mains de poker vidéo multi-mains (RTP ≈ 96,8 %).
- Tests unitaires : formules de niveau/paliers/prime/boutique, événements par heure locale, limites effectives, jackpot et remise à la graine, définitions/classement/blindes des tournois, stores Hold’em, fidélité, roulette annoncée et les 3 tournois joués de bout en bout.
- Vérification navigateur réel et captures : voir `README.md`, section Phase 19 (`shots/p19-*.png`, dossier ignoré par Git).
