# Phase 51 — Le Cercle (24e salle) : étape 2 (salle et tables) et étape 3 (succès, doc, déploiement)

Le Cercle est un club privé des années 20 : boiseries sombres, cuir vert bouteille, laiton
doré, lustres bas, tapis à motifs, éclairage chaud tamisé, une lampe sur chaque table.
La salle se trouve à l'est du bâtiment (`bounds { minX: 132, maxX: 144, minZ: -27, maxZ: -3 }`,
`BUILDING.maxX = CORRIDOR.maxX = 144`), porte nord à x = 138, 15e colonne du plan
(grille CSS 15 × 3). Elle contient deux tables jouables en 3D (caméra vue de dessus par
défaut, bascule vue siège) : Caribbean Stud Poker et Casino War.

## Condition d'accès

**Solde minimum : 20 000 RC** (`CERCLE_MIN_BALANCE = 20_000` dans `src/data/rooms.ts`) : le solde de départ de 10 000 RC ne suffit pas, il faut gagner au moins 10 000 RC. Le verrou
est vérifié à trois endroits : au plan (`MapModal`), au voyage rapide (`teleportToRoom`) et
à la marche par la porte (`updateRoomIndicator`, session `cercleSession`). Message affiché :
« Le Cercle est réservé aux membres : solde minimum 20 000 RC (votre solde : X RC). ». Une fois
dans la salle, on peut redescendre sous 20 000 RC sans être expulsé jusqu'à la sortie. Les
autres salles et leurs conditions d'accès n'ont pas changé.

## Les deux jeux

Moteurs purs de l'étape 1 : `src/games/caribbeanStud.ts` et `src/games/casinoWar.ts`.
Aucune règle ni aucun montant n'a été modifié. Jetons : 5, 10, 25, 50, 100 RC. Limites :
5 à 500 RC par mise (5 à 500 RC pour le pari d'égalité du Casino War). Store :
`src/games/cercle/cercleTableStore.ts`, branché sur la banque existante
(`bankStake` / `bankCredit`). Interface : `src/ui/cercle/CercleTableOverlay.tsx`
(vue 3D et vue 2D, testids `cercle-*` et `cercle2-*`, raccourcis Échap / Espace / F / chiffres,
sons existants). Aide rapide française dans `src/ui/table/tableHelp.ts` (`QUICK_HELP`).

### Caribbean Stud Poker (`cercle-caribbeanstud-1`)

- Ante obligatoire. Le joueur reçoit 5 cartes, le croupier 5 cartes dont une visible.
- Le joueur choisit **Relance 2×** (2 × Ante) ou **Abandon** (Ante perdu).
- Le croupier se qualifie avec **As-Roi ou mieux** (carte haute As-Roi, ou toute paire ou mieux).
- Croupier non qualifié : Ante payé 1:1, relance rendue (aucun bonus de table).
- Croupier qualifié : main plus forte → Ante 1:1 + relance selon la table ci-dessous ;
  plus faible → Ante et relance perdus ; égale → Ante et relance rendus.
- Stratégie simple conseillée : relancer avec une paire ou mieux, se coucher en dessous
  d'As-Roi, cas particuliers As-Roi décrits dans l'aide.

Table de paiement de la relance (table US standard complète) :

| Main du joueur (croupier qualifié) | Relance |
| --- | --- |
| Quinte flush royale | 100:1 |
| Quinte flush | 50:1 |
| Carré | 20:1 |
| Full | 7:1 |
| Couleur | 5:1 |
| Suite | 4:1 |
| Brelan | 3:1 |
| Deux paires | 2:1 |
| Paire ou carte haute gagnante | 1:1 |

### Casino War (`cercle-casinowar-1`)

- Mise obligatoire (Ante), pari d'égalité optionnel à 10:1.
- Sabot de 6 jeux (312 cartes), mélangé à chaque donne. Une carte au joueur, une au croupier ;
  la plus haute gagne 1:1 (As fort, couleurs indifférentes).
- Égalité : **Abandon** (moitié de la mise rendue, arrondie au RC inférieur si la mise est
  impaire) ou **Bataille** (mise égale à l'Ante, le croupier brûle 3 cartes puis une seconde
  carte à chacun ; joueur ≥ croupier → relance payée 1:1 et Ante rendu, gain net +1 Ante ;
  croupier plus haut → les deux mises sont perdues ; seconde égalité = victoire de bataille).
- Pari d'égalité : gagne si les deux premières cartes ont le même rang (mise rendue + 10×).

| Évènement | Paiement |
| --- | --- |
| Carte du joueur plus haute | 1:1 |
| Carte plus basse | mise perdue |
| Égalité → Abandon | moitié de la mise rendue |
| Égalité → Bataille gagnée | relance 1:1, Ante rendu (gain net +1 Ante) |
| Égalité → Bataille perdue | Ante et relance perdus |
| Pari d'égalité gagnant | 10:1 |

## RTP mesurés (100 000 donnes, graines 4804 / 4810 / 4811)

| Jeu / pari | RTP mesuré | Théorique |
| --- | --- | --- |
| Caribbean Stud — par Ante (stratégie simple) | **94,47 %** | 94,775 % |
| Caribbean Stud — sur le total misé (Ante + relance) | **97,30 %** | 97,445 % |
| Casino War — mise principale (toujours Bataille) | **97,45 %** | 97,12 % |
| Casino War — pari d'égalité 10:1 | **83,39 %** | 81,35 % |
| Casino War — Abandon systématique (comparaison) | **96,10 %** | 96,30 % |

Caribbean Stud : 52 344 relances / 47 656 abandons sur 100 000 donnes. Casino War :
7 581 batailles (4 071 gagnées / 3 510 perdues).

## Succès (4)

Même format que les succès existants (`AchievementDef`), ajoutés à `ACHIEVEMENTS` par
`src/progression/cercleAchievements.ts`. Compteurs dédiés dans `src/games/cercle/cercleCareer.ts`
(clé locale `royale-casino:v2:cercle`), exposés dans `careerSnapshot` et lus par
`achievementContext`. Miroir serveur : mêmes identifiants, noms, icônes, XP, récompenses,
métriques et cibles dans `ACH_RAW` de `server/src/progression.js`.

| Identifiant | Nom | Condition | Icône | XP | RC |
| --- | --- | --- | --- | --- | --- |
| `ach-p51-cercle-member` | Membre du Cercle | Jouer une main dans Le Cercle pour la première fois | 🎩 | 60 | 120 |
| `ach-p51-cercle-war-streak` | Trois batailles d’affilée | Gagner 3 batailles d’affilée au Casino War | ⚔️ | 120 | 250 |
| `ach-p51-cercle-caribbean-qualified-loss` | Relance payante | Gagner une main où le croupier se qualifie et où vous relancez | 🃏 | 110 | 220 |
| `ach-p51-cercle-caribbean-royal` | Royale au Cercle | Obtenir une quinte flush royale au Caribbean Stud | 👑 | 180 | 500 |

Métriques : `cercleHandsPlayed` (cible 1), `cercleWarBestStreak` (cible 3 ; une main perdue
ou un abandon remet la série courante à zéro), `cercleCaribbeanQualifiedWins` (cible 1),
`cercleCaribbeanRoyals` (cible 1). Chaque main terminée du store appelle `recordCercleHand`,
qui met à jour l'instantané carrière puis `refreshAchievements` débloque et notifie.

## Performance de la salle

Mesures du test `src/three/scenes/rooms/__tests__/cercle.test.ts` (log `CERCLE_PERF`) :

| Qualité | Appels de dessin | Triangles | Budget |
| --- | --- | --- | --- |
| Élevée | **34** | **23 074** | ≤ 150 appels / ≤ 150 000 triangles |
| Faible | **30** | **19 286** | < 60 appels |

La salle compte 2 lumières, 27 matériaux et 34 maillages fusionnés ; les décors lourds sont
masqués en qualité faible (`p32LowHide`).

## Ce qui n'a pas bougé

- Aucune règle, aucun montant, aucun solde et aucun moteur des jeux existants (Blackjack,
  Roulette, Baccara, Craps, Poker, machines, Pai Gow, Chemin de fer, Stud, Turf, etc.).
- Aucune autre salle : seules la plomberie partagée (extension du bâtiment à l'est, mur
  séparateur, caméras, HUD, aide rapide, thème d'ambiance) et les tests de comptage / grille
  ont été mis à jour pour la 24e salle.
- Les succès existants du Stud et du Turf restent inchangés.

## Vérifications

- `npm run typecheck` : vert.
- `npm run test` : tous les fichiers verts (dont 13 tests dans `src/games/__tests__/cercle.test.ts`,
  dont 5 nouveaux pour les succès et compteurs carrière).
- `npm run build` : vert.
- `cd server && npm test` : 104 tests passés.
