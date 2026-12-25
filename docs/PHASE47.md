# Phase 47 — Personnages 3D plus réalistes (assis aux tables + croupier)

Sections 1 à 10 (lots 1 à 10) : voir [PHASE47_archive.md](PHASE47_archive.md).

## 11. Lot 11 — passe de rendu des salles (lumières, matériaux, reflets)

Objectif : rendre les salles plus crédibles sans changer les règles, les montants
ni les soldes, et sans régression de fluidité. Aucun fichier de jeu n'est touché ;
aucun nouveau post-traitement, aucune nouvelle lumière, aucun maillage ajouté.

### Changements

- **Lumière** : `kit.spotLight` devient la lumière clé à ombres douces
  (`RoomKeySpot_*`, `castShadow = true`, `mapSize` du preset, near 0.5, far =
  distance, bias -0.0009, normalBias 0.03, radius 3.5). La shadow map reste
  statique (`autoUpdate = false`) et `HallScene.updateVisibility` la recalcule
  (`renderer.shadowMap.needsUpdate = true`) uniquement à l'entrée dans une salle,
  quand `preset.shadows` est vrai. Le renderer coupe les ombres en faible et
  moyenne. L'appoint chaud par salle est conservé (budget inchangé : 2 lumières
  par salle, 3 dans le hall).
- **Matériaux** (`MaterialLibrary.ts`) : marbre noir/blanc plus poli
  (roughness 0.56/0.58, clearcoat 0.72/0.68, env 0.95/0.85), laiton/or
  (roughness 0.22, metalness 1, env 1.35), or brillant (0.15, env 1.3), métal
  sombre (0.32, env 1.25), chrome (0.09, env 1.8), laque (0.1, env 1.55), bois
  satiné (roughness 0.52, metalness 0.04, env 0.85), velours très mat
  (roughness 0.96, sheen 1.15, env 0.35), moquette (0.95, env 0.3), verre
  (roughness 0.02, transmission 0.94, ior 1.52, env 1.85), cuir (0.4, env 0.95).
  `emeraldFelt` devient un `MeshPhysicalMaterial` avec clearcoat 0.28.
- **Lambris** (`walls.ts`) : roughness +0.08 (plafonnée à 0.92), `envMapIntensity`
  0.55.
- **Reflets** : `Environment.ts` ajoute 4 séries de tubes or/bleu nuit autour des
  murs pour des reflets lisibles sur le laiton, le verre et le marbre. Presets :
  `envIntensity` faible 0.72, moyenne 0.88, élevée 0.98, ultra 1.06.
- **Reflet du tapis de table** : les feutres de table (baccara/poker, roulette ×2,
  craps ×2) passent en `MeshPhysicalMaterial` avec clearcoat 0.3,
  clearcoatRoughness 0.36, `envMapIntensity` 0.55. C'est un reflet par clearcoat +
  env map, sans Reflector par table.
- `roomBuilders.ts` est inchangé (les réglages d'`artLights` n'ont pas été
  modifiés au final).

### Vérifications

- `npx tsc -b` : 0 erreur.
- `npm run test` : 73 fichiers, 817 tests verts.
- `npm run build` : vert (avertissement préexistant `INEFFECTIVE_DYNAMIC_IMPORT`).
- Aucune règle, aucun montant, aucun solde modifié (aucun fichier de jeu touché).

### Captures avant/après

Qualité Élevée, 1280×720, mêmes vues de jeu. Les images sont locales seulement
(`shots/` est dans `.gitignore`) :

- `shots/phase47-lot11-hall-before.png` / `-after.png`
- `shots/phase47-lot11-poker-before.png` / `-after.png`
- `shots/phase47-lot11-roulette-before.png` / `-after.png`

Gain visible : clé plus nette avec ombres portées des tables et des PNJ, appoint
chaud en rebond, laiton et verre qui accrochent l'env map, velours qui reste mat,
marbre plus poli.

### Budgets mesurés (qualité Élevée, vue de jeu)

| Salle | Avant (snapshot) | Après (snapshot) | Après (pic `roomStats`) |
| --- | --- | --- | --- |
| Hall | 137 appels / 218 601 tri. | 127–137 / 199 001–217 033 | 244 / 546 749 |
| Poker | 183 / 298 793 | 183 / 298 793 | 209 / 468 147 |
| Roulette | 182 / 238 145 | 182 / 238 145 | 239 / 444 381 |

En qualité Faible (inchangé : aucun maillage ni lumière ajouté, ombres coupées) :
hall 65 appels / 65 250 triangles ; poker 143 / 210 496 ; roulette 140 / 133 916.

Les budgets demandés (150 appels / 150 000 triangles en élevée ; 60 / 70 000 en
faible) étaient déjà dépassés avant le lot par la géométrie existante (PNJ, GLB
de tables, coque, lustres). La passe de rendu n'ajoute aucun appel de dessin ni
triangle : aucun réglage n'a donc été baissé, et l'écart est noté comme
préexistant.

### Limites

- Ombres statiques : recalculées seulement à l'entrée dans une salle, pas d'ombre
  dynamique des PNJ marcheurs ; coût ponctuel d'une passe d'ombre par changement
  de salle.
- Reflet des tapis de table par clearcoat + env map, pas un vrai miroir plan :
  pas de reflet exact des cartes ni des jetons.
- Env map procédurale : reflets stylisés, pas de HDRI externe.
- Dépassement des budgets déjà présent avant le lot ; réduction possible plus
  tard (PNJ marcheurs en `low: true`, masquage de détails en faible).
- Captures non commitées (`shots/` ignoré).

## 12. Lot 12 — Budgets de performance des salles

Cible : qualité élevée ≤ 150 appels et ≤ 150 000 triangles par salle ; qualité faible ≤ 60 appels et ≤ 70 000 triangles.
Mesures en ligne (`window.__royalePerf.snapshot()`, qualité Élevée puis Faible, version `mxza9qx4-1274ql`).

### Changements

- **PNJ décoratifs** (`src/three/models/Npc.ts`) : tous les PNJ (assis, debout, boisson, marcheurs) passent en personnage segmenté allégé `low: true` (4 à 6 segments, un seul matériau partagé `matLow`, géométries en cache). Les PNJ fixes sont fusionnésDans `NpcStatic_<salle>` (un appel par matériau pour toute la salle) ; seuls le torse (debout) ou le bras droit (boisson) restent dynamiques. Les marcheurs ne sont plus dessinés ni animés au-delà de 22 m du joueur (`WALKER_VIEW_DISTANCE`).
- **Segments réduits** (`SegmentedCharacterHeads.ts`, `SegmentedCharacterLimbs.ts`) : tête, yeux, cheveux et bras des personnages allégés utilisent des sphères/cylindres à 4 à 10 segments.
- **PNJ assis de table** (`propsParts.ts`) : `addSeatedNpc` construit un personnage segmenté allégé (au lieu du patron GLB à 11 258 triangles par PNJ) et ses matériaux de cartes sont mutualisés par type (`cardMatCache`, 3 matériaux par salle).
- **Jetons** (`propsParts.ts`) : piles de jetons en cylindres partagés par couleur (≈ 100 triangles par pile au lieu de 1 500 pour le GLB `chips_*`).
- **Bords de tables** (`propsTables.ts`) : anneaux de bordure des tables de feutre à 24 segments au lieu de 40.
- Aucun changement de règle, de montant, de solde ni dans `roomBuilders.ts`. Les feutres clearcoat, cartes, reflets et ombres du lot 11 sont conservés.

### Mesures avant / après (appels de dessin / triangles)

| Salle | Élevée lot 11 | Élevée lot 12 | Faible lot 11 | Faible lot 12 |
| --- | --- | --- | --- | --- |
| Poker | 183 / 298 793 | **97 / 151 803** | 143 / 210 496 | **57 / 63 506** |
| Roulette | 182 / 238 145 | **128 / 187 165** | 140 / 133 916 | **86 / 82 936** |
| Blackjack | — | 120 / 162 885 | — | 79 / 72 408 |
| Craps | — | 126 / 220 713 | — | 70 / 43 198 |
| Machines | — | 148 / 123 053 | — | 116 / 37 334 |
| Hall | 137 / 218 601 | **99 / 192 853** | 65 / 65 250 | **45 / 61 342** |

### Ce qui rentre et ce qui reste

- **Appels de dessin (élevée)** : les six salles prioritaires sont sous 150 (97 à 148). **Triangles (élevée)** : poker dépasse de 1 803 triangles ; l'essentiel du restant vient des modèles GLB des tables (poker 10 838, roulette 17 056, craps 12 472 triangles chacun) et des lustres (12 704).
- **Qualité faible** : poker (57 / 63 506) et hall (45 / 61 342) rentrent dans les deux budgets. Roulette (86 appels, 82 936 triangles), blackjack (79 / 72 408), craps (70 appels, 43 198 triangles) et machines (116 appels, 37 334 triangles) dépassent encore le budget d'appels : la fusion par matériau réduit les triangles, mais les matériaux distincts des tables et du décor restent visibles en faible (le masquage `p32LowHide` ne couvre pas tous les matériaux).
- **À faire au lot suivant** : LOD effectif sur les tables GLB (version procédurale légère au-delà d'une distance ou pour les tables secondaires), suppression des lustres/second lustre en faible, et marquage `p32LowHide` des matériaux secondaires des salles de table.

## 13. Lot 13 — LOD des tables, lustres et suite des budgets

### Changements (version en ligne `mxzb2k6p-i3ieux`)

- **LOD des tables** (`propsTables.ts`) : le GLB détaillé est réservé à la table n°1 (`-1`) de chaque jeu ; les tables secondaires (poker, blackjack, roulette, craps) utilisent le repli procédural allégé (mêmes feutres clearcoat, mêmes cartes et jetons allégés du lot 12).
- **Lustres** (`p32Decor.ts`) : le lustre d'entrée des salles de table (GLB 10–13k triangles) est retiré ; dans le hall, les deux lustres secondaires passent en repli procédural allégé, le lustre principal reste le GLB.
- **Colonnes et palmiers** (`p32Decor.ts`) : les 4 colonnes du hall et les 6 palmiers passent en repli procédural ; le repli centré sur les GLB reste disponible via `fallbackOnly`.
- Aucun changement de règle, de montant, de solde ; `p33Decor.ts` et `roomBuilders.ts` inchangés.

### Mesures en ligne (`window.__royalePerf.snapshot()`)

| Salle | Élevée lot 12 | Élevée lot 13 | Faible lot 12 | Faible lot 13 |
| --- | --- | --- | --- | --- |
| Poker | 97 / 151 803 | **98 / 142 575** | 57 / 63 506 | **58 / 54 278** |
| Roulette | 128 / 187 165 | **112 / 158 693** | 86 / 82 936 | **70 / 54 464** |
| Blackjack | 120 / 162 885 | **118 / 154 649** | 79 / 72 408 | **77 / 64 172** |
| Craps | 126 / 220 713 | **128 / 210 413** | 70 / 43 198 | **72 / 32 898** |
| Machines | 148 / 123 053 | **148 / 123 053** | 116 / 37 334 | **116 / 37 374** |
| Hall | 99 / 192 853 | **90 / 157 587** | 45 / 61 342 | **45 / 64 312** |

### Ce qui rentre et ce qui reste

- **Élevée** : poker (98 / 142 575) et machines (148 / 123 053) tiennent les deux budgets. Roulette dépasse de 8 693 triangles, blackjack de 4 649, hall de 7 587 ; craps reste à 210 413 (60 413 au-dessus) car le second lustre p33 (17 992 triangles), les colonnes et palmiers p33 n'ont pas pu être poussés faute de taille de transfert.
- **Faible** : tous les triangles sont sous 70 000 (poker 54 278, roulette 54 464, blackjack 64 172, craps 32 898, machines 37 374, hall 64 312). Les appels restent au-dessus de 60 à cause des matériaux distincts visibles : poker 58 passe, roulette 70, blackjack 77, craps 72, machines 116, hall 45 passe. Le marquage `p32LowHide` des matériaux secondaires des salles de table et des machines reste à faire.
- **Lustres en élevée** : segments des GLB non modifiés (fichiers binaires) ; seuls les lustres secondaires du hall et le lustre d'entrée des salles de table ont été remplacés ou retirés.

## 14. Lot 14 — retrait des GLB décoratifs lourds sans ré-export

- `HallScene.ts` retire, après construction de la salle et avant fusion : craps = 4 colonnes p33, 2 palmiers p33, second lustre p33, 2 planters ; roulette = 2 des 4 colonnes p33 ; hall = une des deux statues. Aucun autre changement, règles/montants/soldes intacts.
- Lustres GLB : baisse des segments impossible sans ré-export Blender des GLB (`p33_lustre`, `chandelier`, `chandelier_b`…) ; les options de chargement ne changent pas la géométrie intégrée.

### Mesures en ligne (`mxzbiup4-phfimq`, appels / triangles)

| Salle | Élevée lot 13 → lot 14 | Faible lot 13 → lot 14 |
| --- | --- | --- |
| Poker | 98 / 142 575 → 98 / 142 575 | 58 / 54 278 → 58 / 54 278 |
| Roulette | 112 / 158 693 → **109 / 145 097** | 70 / 54 464 → 70 / 54 464 |
| Blackjack | 118 / 154 649 → 118 / 154 649 | 77 / 64 172 → 77 / 64 172 |
| Craps | 128 / 210 413 → **113 / 135 641** | 72 / 32 898 → 72 / 32 898 |
| Machines | 148 / 123 053 → 148 / 123 053 | 116 / 37 334 → 116 / 37 334 |
| Hall | 90 / 157 587 → **84 / 148 235** | 45 / 64 312 → 45 / 64 130 |

- Élevée : 5 salles sur 6 tiennent les deux budgets ; blackjack reste à 154 649 (4 649 triangles de trop).
- Faible : triangles tous sous 70 000 ; appels inchangés (le marquage `p32LowHide` n'est pas encore posé sur les salles de table et les machines).

## 15. Phase 48 — Le Stud (22e salle) : Three Card Poker et Let It Ride jouables en 3D

Salle Art déco nuit bleue et or (`stud`, bounds `{120,132, 3,22}`, porte sud `x = 126`, entrée du plan colonne 12 ligne 2), comptoir, enseigne « LE STUD », croupier, tables `stud-threecard-1` et `stud-letitride-1`. Le plan, le voyage rapide et les portes la relient aux 21 autres salles. Aucune règle, aucun montant ni aucun solde des jeux existants n'est modifié.

### Règles et stratégie simple (fiches d'aide rapide `threecard` et `letitride`)

- **Three Card Poker** : Ante + Play (mise Play = Ante), cote 1:1 ; le croupier se qualifie avec Dame ou mieux (croupier non qualifié : le Play paie 1:1 et l'Ante est rendu). Fold : l'Ante est perdu. Pair Plus optionnel : paire 1:1, couleur 4:1, suite 6:1, brelan 30:1, quinte flush 40:1. Bonus Ante standard **5-4-1** (si le joueur joue) : quinte flush 5:1, brelan 4:1, suite 1:1. **Stratégie simple : jouer avec Dame-6-4 ou mieux, sinon se coucher.**
- **Let It Ride** : trois mises égales, la mise 1 reste toujours ; retrait de la mise 2 après les 3 premières cartes, retrait de la mise 3 après la 1re carte du croupier (2 cartes du croupier partagées, main payée sur 5 cartes). Table standard : paire de 10 ou mieux 1:1, deux paires 2:1, brelan 3:1, suite 5:1, couleur 8:1, full 11:1, carré 50:1, quinte flush 200:1, quinte flush royale 1000:1. **Stratégie simple : retirer la mise 2 sans paire de 10 ni mieux, retirer la mise 3 sans paire ou mieux.**
- Limites : 5–500 RC par mise ; soldes via la banque Royal Chips existante (`bankStake`, `bankRefund`, `bankCredit`), jetons 5/10/25/50/100 RC.
- Raccourcis (rappel et fiche d'aide) : `Espace` action principale (distribuer / jouer / garder la mise / main suivante), `F` se coucher au Three Card Poker, `1`–`5` valeur du jeton, `V` vue de dessus / vue au siège, `T` voyage rapide, `Échap` quitter ou fermer l'aide.

### RTP mesurés (simulation déterministe, 100 000 donnes, stratégie optimale)

| Table | Mise de référence | RTP mesuré | Détail |
| --- | --- | --- | --- |
| Three Card Poker | Ante + Play, sans Pair Plus | **97,94 %** du total misé · **96,54 %** par Ante | 67 384 mains jouées, 32 616 plis (graine 4801) |
| Let It Ride | 3 mises égales, 2 retraits | **97,18 %** | 122 218 mises conservées au total sur 100 000 mains (graine 4803) |

### Budgets de la salle

- Mesures en ligne (`window.__royalePerf.snapshot()`, version `mxzgs91c-twvaz1`) : **qualité élevée 90 appels / 138 225 triangles** (deux relevés identiques, budgets ≤ 150 / ≤ 150 000) ; **qualité faible 57 appels / 34 456 triangles** (sous 60 appels).
- Test statique de la salle : 33 maillages, 21 914 triangles, 2 lumières, 26 matériaux (budgets ≤ 55 / ≤ 50 000 / ≤ 2 / ≤ 55).

### Succès

| Identifiant | Nom | Condition | XP / RC |
| --- | --- | --- | --- |
| `ach-p48-stud-royal-flush` | Quinte flush royale | Obtenir une quinte flush royale au Let It Ride du Stud | 180 XP / 500 RC |
| `ach-p48-stud-low-pair` | Paire modeste, main gagnante | Gagner une main avec une paire de 10 ou moins au Three Card Poker du Stud | 100 XP / 200 RC |

Succès définis dans `src/progression/studAchievements.ts` (ajoutés à la liste `ACHIEVEMENTS`), compteurs `studRoyalFlushes` et `studLowPairWins` tenus par `src/games/stud/studCareer.ts` (instantané carrière lu par le moteur, appelé par `studTableStore`), affichés dans Profil → Succès avec toast de déblocage. Les deux identifiants sont aussi ajoutés à `ACH_RAW` dans `server/src/progression.js` en local, mais ce fichier (42 Ko) n'a pas pu être transféré : la synchro compte de ces deux succès reste à faire côté serveur.

## 16. Lot 15 — table entre amis : lisibilité des sièges, vues et mise en page

Version déployée : voir `version.json` (section mise à jour après déploiement).

### Changements

- **Étiquettes de siège sans chevauchement** (`src/ui/online/seatLabelLayout.ts`, `Poker3DTable.tsx`, `Blackjack3DTable.tsx`) : les largeurs réelles des étiquettes sont mesurées dans la scène, puis `packSeatLabels` range les adversaires en rangées centrées sous le HUD (une étiquette qui ne tient plus passe à la rangée suivante) et garde l'étiquette du joueur local en bas, décalée si elle touche une autre. Toutes les étiquettes restent dans le cadre et commencent sous le bord bas mesuré du HUD (`hudRef`), donc jamais sous les boutons « Vue au siège » / « Sièges ».
- **Vue au siège identique à la table solo** (`onlineCameraPose` dans `src/three/online/pokerTableLayout.ts`) : reprise exacte des profils de `tableCamera.ts` (poker : œil 1,76 m, recul 2,75 m, regard 0,88 m / −0,48 m, fov 58° ; blackjack : œil 1,72 m, recul 2,55 m). `OnlinePokerScene` et `OnlineBlackjackScene` transmettent leur jeu, le bouton et la touche V basculent vue de dessus ↔ vue au siège.
- **Mobile 390×844 sans zone vide** (`src/styles/poker3d.css`) : le panneau de table occupe `100dvh`, la scène 3D grandit jusqu'à remplir la place disponible (`flex: 1`), le dock reste en bas. La scène est étirée sur toute la largeur (`align-items: stretch`, largeur 378 px mesurée) et le cadrage de dessus étroit est resserré (`halfW 2,3`, `halfH 1,85`) pour une table plus grande. Le titre `♠ ROYALE POKER` / `♣ ROYALE BLACKJACK` reste affiché dans le HUD à 0,62 rem.
- **1024×768 sans défilement** : sur bureau, la carte de table fait `calc(100vh - 16px)` en colonne flex ; la scène se réduit pour laisser visibles le pot, les boutons Se coucher / Parole-Suivre / Tapis, le champ « Relancer à (JT) » et le bouton Relancer. En paysage mobile (≤ 520 px de haut), la scène garde 200 px (poker) ou 150 px (blackjack), et 150 px en poker quand le panneau de résultat est affiché.
- **Blackjack paysage** : le correctif CSS du lot 14 (scène 150 px) est conservé et repris dans le bloc paysage du lot 15 ; capture refaite à 844×390 après redéploiement.

### Vérifications

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : 99 fichiers, 1045 tests verts (dont `src/net/__tests__/lot15.test.ts` : cadrage siège identique au solo pour les deux jeux, étiquettes sans chevauchement sur 6 sièges en 667×369, 378×596 et 560×200, règles CSS mobile/bureau).
- `npm run build` : vert.
- Vérification locale (1024×768, 390×844, 844×390) : aucun scroll de page à 1024×768 (`scrollHeight = innerHeight = 768`), dock entièrement dans la fenêtre (bas à 745 px), scène 390×844 de 378×596 px avec panneau de résultat et boutons Rejouer / Copier le lien visibles, aucun débordement horizontal.
- Vérification déployée : deux onglets (hôte + `?join=CODE`) jusqu'à une main terminée, panneau de résultat sous la table avec Rejouer et Copier le lien, vue de dessus et vue au siège, captures `shots/lot15-*`.

### Limites

- Les étiquettes restent dans la scène et peuvent recouvrir une partie du décor (croupier ou joueurs) en vue au siège ; elles ne recouvrent ni les cartes en vue de dessus ni le HUD.
- En vue au siège, un jeton au premier plan peut passer devant le tableau à l'écran (même cadrage que la table solo) ; les positions au sol restent disjointes.

## 17. Lot 16 — table entre amis : cartes des adversaires et étiquettes sur petits écrans

Version déployée : voir `version.json`.

### Changements

- **Deux cartes par joueur, juste devant son siège** : `onlineHoleCardSpots` renvoie toujours deux positions (`holeCardPositions`) et `OnlinePokerScene` crée deux cartes par siège, masquées tant que l'adversaire n'est pas dévoilé. Les paires sont alignées sur la tangente du siège, tournées vers le centre (lisibles depuis le siège), dans le feutre (`OPPONENT_CARD_INSET = 0,35`). La table solo suit la même règle : `pokerCardPositions` renvoie deux cartes même pour un adversaire masqué et `syncPoker` ne supprime plus la seconde carte. Les mises des sièges sud-est / sud-ouest sont décalées (`0,86 / 0,58`) pour rester hors des paires.
- **Étiquettes 390×844 visibles et compactes** : calque explicite (canvas `z-index: 0`, étiquettes `z-index: 7`, badges de mise `6`, HUD `8`, panneau des sièges `9`). Sous 520 px de large, les étiquettes font au plus 68 px avec pseudo tronqué + pile ; les 4 adversaires tiennent sur une seule rangée sous le HUD (vérifié avec 5 sièges). L'étiquette locale reste en bas à gauche.
- **Paysage 844×390** : la scène occupe la hauteur disponible (`flex: 1`, `min-height: 130 px`, sans largeur max 560 px : 832×254 mesurés), les étiquettes sont sur une seule rangée (largeur max 112 px, pseudo tronqué + pile) et le dock tient sur une rangée : statut, Se coucher / Suivre / Tapis, « Relancer à (JT) », Relancer. Aucun débordement horizontal, pas de bande vide sous les boutons.
- **Copie fiable** (`useCopyFeedback` / `CopyFeedback` dans `src/ui/online/parts.tsx`) : « Lien copié ✓ » / « Code copié ✓ » s'affichent quand le presse-papiers fonctionne ; sinon un champ sélectionnable (sélectionné au focus) avec le lien ou le code et un bouton « Copier » apparaît. Appliqué au bouton d'en-tête, au panneau Partager le code, aux boutons de résultat poker/blackjack et aux codes longs du salon.

### Tests

- `src/net/__tests__/lot16.test.ts` : deux cartes par joueur (solo et en ligne), projection de chaque paire dans la couronne projetée devant son siège (vue dessus et vue au siège, bureau / portrait / paysage), absence de chevauchement avec le pot, le tableau et les autres paires, 5 étiquettes compactes sur une rangée à 390×844, règles CSS de calque et de paysage, présence du retour de copie et du repli.
- Tests existants adaptés : `pokerTableLayout.test.ts` (deux cartes cachées), `phase44.test.ts` (paires masquées et clés de main), `lot13.test.ts` et `lot15.test.ts` (source de la copie et règle du titre mobile).

### Vérifications

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : 100 fichiers, 1050 tests verts.
- `npm run build` : vert.
- Vérification locale (5 sièges, hôte + 4 bots) : 1024×768 sans scroll, 4 étiquettes adverses sur une rangée + locale en bas, paires de cartes devant les sièges, vue au siège ; 390×844 étiquettes sur une rangée à y = 144, largeurs 44–68 px, calque au-dessus de la scène ; 844×390 scène 832×254, dock une rangée avec champ Relancer et bouton Relancer visibles ; copie réussie → « Lien copié ✓ », copie simulée en échec → champ sélectionnable et bouton « Copier ».
- Vérification déployée : deux onglets (hôte + `?join=CODE`), main jouée jusqu'à l'abattage, captures `shots/lot16-*`.

### Captures

- `shots/lot16-poker-top-1024.png` (vue de dessus, 5 sièges), `shots/lot16-poker-seat-1024.png` (vue au siège)
- `shots/lot16-poker-390.png`, `shots/lot16-poker-844x390.png`
- `shots/lot16-table-zoom.png` (zoom du tapis avec les paires devant les sièges)

## 18. Lot 17 — table entre amis : compteur réel, copie persistante, cadrage mobile, cartes montrées et dernières mains

Version déployée : voir `version.json`.

### Changements

- **Compteur réel de joueurs** : `countSeatedPlayers` (`src/net/onlineLogic.ts`) compte tous les sièges occupés, humains et bots. Le titre de la table et la pastille `OnlineBar` affichent ce nombre et suivent les arrivées et départs (vérifié avec 5 sièges : hôte + invité + 3 bots).
- **Copie toujours visible** : `useCopyFeedback` garde le message « Lien copié ✓ » / « Code copié ✓ » 3,5 s et `CopyFeedback` peut flotter au-dessus de la table (`online-copy-feedback--floating`) sans décaler la scène. Si la permission presse-papiers est refusée ou bloquée (délai 1,2 s), `copyToClipboard` renvoie un échec et un panneau sélectionnable (champ + bouton « Copier », focus et sélection automatiques) s'affiche. Même comportement pour le partage du code et les boutons de résultat.
- **Cadrage 390×844** : en vue du dessus portrait, la caméra est rapprochée (`halfW = 2,02`) et recentrée vers le bas (`lookZ = -1,25`) pour que le tapis occupe la hauteur utile sans bande de sol vide sous la table.
- **Cadrage 844×390** : en vue du dessus très large (`aspect ≥ 2,15`), la caméra utilise une focale plus longue (`fov = 36`, `halfH = 2,1`, `lookZ = -0,45`) qui garde le bord proche et le croupier entiers tout en agrandissant la table. La bande « Dernières mains » tient sur une ligne en paysage ; le dock reste sur une ligne avec Fold / Call / All-in, champ Raise et bouton Raise visibles sans scroll.
- **« Montrer mes cartes »** : action `poker:show` dans `HostEngine`, acceptée uniquement après la fin de la main (`handover`), jamais automatique. Le bouton `p2p-poker-show` s'affiche dans le dock pour un joueur dont les cartes ne sont pas déjà dévoilées ; l'état `shown` diffuse les deux cartes aux autres joueurs (3D, panneau des sièges) et affiche l'indicateur « cartes montrées » sur son siège et dans le panneau, ainsi qu'une note « Tes cartes sont montrées aux autres joueurs ». Les joueurs non couchés restent dévoilés automatiquement à l'abattage par les règles du poker.
- **Bande « Dernières mains »** : `PokerState.recentHands` contient les 3 dernières mains de la session (numéro, tableau final, gagnant(s) et montant, pot). Elle s'affiche sous le panneau de résultat (`p2p-recent-hands`) et repart vide à chaque nouvelle salle ou quand on quitte la table.

### Tests

- `src/net/__tests__/lot17.test.ts` : compteur avec bots et départ d'un invité, durée et panneau flottant de copie, projection du bord proche et du croupier dans les cadrages portrait/paysage, action `poker:show` refusée avant la fin de main puis cartes visibles pour l'autre onglet avec `shown`, historique limité à 3 mains avec tableau/gagnant/pot et remise à zéro.
- Suites existantes mises à jour / conservées : `lot16.test.ts` (paires et couronne), `lot15.test.ts` (vue au siège), `phase45.test.ts` (moteur hôte et protocole).

### Vérifications

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : 101 fichiers, 1055 tests verts.
- `npm run build` : vert.
- Vérification locale (2 onglets, 5 sièges, hôte + invité + 3 bots) : titre « Poker entre amis · 5 joueurs » et pastille 5 joueurs ; abattage joué ; bouton « Montrer mes cartes » cliqué par le joueur couché → l'autre onglet voit ses cartes et le tag « cartes montrées » ; bande « Dernières mains » avec 3 mains (tableau, gagnant, pot).
- Copie : permission `clipboard-write` refusée via le navigateur (`NotAllowedError`) → panneau flottant avec champ sélectionné (`[0, n]`), focus et bouton « Copier » visibles ; permission accordée → « Lien copié ✓ » encore affiché à 3,2 s.
- Vérification déployée : deux onglets (hôte + `?join=CODE`), abattage, captures `shots/lot17-*`.

### Captures

- `shots/lot17-poker-top-1024.png` (1024×768, 5 sièges, main terminée et dernières mains)
- `shots/lot17-poker-390.png` (390×844, tapis agrandi sans bande de sol)
- `shots/lot17-poker-844x390.png` (844×390, table entière et dock complet)
- `shots/lot17-copy-fallback.png` (panneau « lien de secours » quand le presse-papiers est refusé)

## 19. Lot 18 — correctifs table entre amis, tournoi, cosmétiques, messages rapides et résumé de session

Version déployée : voir `version.json`.

### Changements

- **Pastille du bandeau 3D** : `OnlineBar` affiche le compte réel des joueurs assis (`countSeatedPlayers`) dès que la table quitte le salon ou que la manche tourne, des deux côtés (hôte et invité). Le libellé « waiting » ne reste que pour l'attente réelle en salon.
- **Panneau de secours du lien ancré** : `CopyAnchor` / `copyAnchor(el)` mémorisent le bouton cliqué ; `CopyFeedback` s'affiche en `position: fixed` juste sous ce bouton (largeur 380 px, décalage 6 px), avec une croix `✕`, fermeture automatique après 8 s, fermeture au clic ailleurs et à Échap. Le succès (« Lien copié ✓ ») reste 3,5 s. Même comportement pour le partage du code et les boutons de la salle d'attente.
- **Cadrage 844×390** : en vue du dessus ultra-large (`aspect ≥ 2,15`), `onlineCameraPose` renvoie `stretchX = 2,2` ; la scène applique `camera.aspect = rawAspect / stretchX` à partir de l'aspect brut mémorisé, ce qui élargit la table et remplit la largeur disponible sans rogner le bord proche ni le croupier. Les projections des jetons et des bulles utilisent la caméra étirée.
- **« Dernières mains » sur une ligne** : la bande passe à 34 px de haut (28 px en paysage 844×390, 30 px sur mobile 390×844) avec une liste horizontale scrollable (`flex-direction: row; overflow-x: auto`) ; la table 3D récupère la hauteur perdue en 1024×768.
- **Mode tournoi entre amis** : option à la création (`p2p-opt-tournament`), blindes qui doublent toutes les 60 s (`TOURNAMENT_LEVEL_MS`, `tournamentBlinds`), niveau, blindes courantes et compte à rebours affichés dans le HUD (`p2p-tournament-info`). En tournoi, pas de recharge automatique entre les mains : un joueur à 0 jeton est éliminé et classé selon le nombre de joueurs encore en course ; la partie se termine quand il reste moins de deux joueurs actifs. L'overlay de fin (`p2p-tournament-end`) affiche le podium (`p2p-tournament-podium`, places 1 à 3), le classement complet et un bouton « Rejouer » (`p2p-tournament-replay`) qui réinitialise jetons, blindes, statistiques et historique. Les joueurs éliminés portent le tag « éliminé » dans la liste des sièges.
- **Cosmétiques de table** : choix du dos de cartes (`cb-classique`, `cb-or`, `cb-as`, `cb-dragon`, `cb-neon`, `cb-monogramme`) et de la couleur du tapis (`felt-classique`, `felt-bordeaux`, `felt-nuit`, `felt-emeraude`, `felt-or`, `felt-violet`) à la création, repris du catalogue de la boutique (`shop39Item`). Les identifiants sont validés par `sanitizeTableOptions`, diffusés dans `TableState.cosmetics` et rendus en 3D pour tous les joueurs (matériau du dos de cartes et couleur du feutre `h.feltColor`).
- **Messages rapides et émotes** : 6 messages rapides (`p2p-quick-0..5`) et 12 émotes (`p2p-emote-0..11`) envoient un message de chat typé (`kind: 'text' | 'emote'`) de l'invité vers l'hôte puis diffusé à tous. Chaque siège affiche une bulle `p3d__seat-bubble` au-dessus du siège (`p2p-seat-bubble-{siège}`) pendant 6,5 s, avec un style distinct pour les émotes.
- **Résumé de session** : `HostEngine.sessionStats` suit par siège les mains jouées, le plus gros pot gagné, la meilleure main évaluée et les jetons finaux ; `TableState.sessionSummary` est filtré pour chaque joueur (`sessionSummaryFor`). Le bouton « Quitter la table » ouvre l'overlay `p2p-leave-overlay` avec le résumé (`p2p-summary-hands`, `p2p-summary-pot`, `p2p-summary-hand`, `p2p-summary-chips`) avant de confirmer ou rester. L'overlay de fin de tournoi ou de session sans jetons affiche le même résumé.

### Tests

- `src/net/__tests__/lot18.test.ts` : pastille non « waiting » et compte réel, panneau de copie ancré/croix/auto-fermeture, projection de la table élargie en 844×390 sans rognage, bande « Dernières mains » sur une ligne avec défilement horizontal, tournoi (montée des blindes, élimination à 0 jeton, podium, redémarrage par `table:replay`), validation et diffusion des cosmétiques + rendu 3D, envoi des messages rapides/émotes avec `kind` et bulles de siège, résumé de session (mains, pot, meilleure main, jetons finaux) et overlays.
- Suites existantes mises à jour : `lot13.test.ts` (nouvelles valeurs par défaut des options), `lot17.test.ts` conservé.

### Vérifications

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : 102 fichiers, 1063 tests verts.
- `npm run build` : vert.
- Vérification locale (2 onglets, 1024×768, salle XFBZMH, hôte + invité + 3 bots, tournoi, dos `cb-dragon`, tapis `felt-bordeaux`) : titre « Poker entre amis · 5 joueurs » et pastille « 5 joueurs » sur les deux onglets ; HUD « Tournoi · Niv. 1 · blindes 25/50 » ; « Dernières mains » hauteur 28 px en 844×390 et 30 px en 390×844, liste `row` / `auto` ; stage 832×222 sans scroll en 844×390, stage 378×560 sans scroll en 390×844 (`scrollWidth = innerWidth`, `scrollHeight = innerHeight`).
- Copie refusée (`NotAllowedError`) : panneau ancré sous « Copier le lien » (bord gauche 32 px = bouton, haut 179 px = bas du bouton 173 + 6 px, largeur 380 px), sans chevaucher le titre ni les boutons ; croix fonctionnelle, fermeture au clic ailleurs fonctionnelle.
- Messages : message rapide « Bonne chance ! » puis émote 😀 → chat et bulle `p2p-seat-bubble-*` visibles sur les deux onglets.
- Résumé : clic sur « Quitter la table » → overlay avec mains jouées, plus gros pot, meilleure main et jetons finaux, boutons « Quitter la table » / « Rester à la table ».
- Vérification déployée : deux onglets (hôte + `?join=CODE`) en 1024×768, 390×844 et 844×390, captures `shots/lot18-*`.

### Captures

- `shots/lot18-top-1024.png` (1024×768, 5 joueurs, tournoi, cosmétiques, « Dernières mains » sur une ligne)
- `shots/lot18-copy-fallback.png` (panneau de secours ancré sous « Copier le lien », avec croix)
- `shots/lot18-844x390.png` (844×390, table élargie sur toute la largeur, bande sur une ligne)
- `shots/lot18-390x844.png` (390×844, sans bande de sol vide)
- `shots/lot18-quick-emote.png` (message rapide et émote avec bulle au-dessus du siège)
- `shots/lot18-leave-summary.png` (résumé de session avant de quitter la table)
- `shots/lot18-tournament-end.png` (podium, classement et résumé de fin de tournoi)
- `shots/lot18-guest-1024.png` (onglet invité `?join=CODE`, même compte et mêmes cosmétiques)

## 20. Lot 19 — table entre amis : HUD lisible, Sit out, replay, stats en direct, nom de table et structures de blindes

Version déployée : voir `version.json`.

### Changements

- **HUD 3D sur deux lignes** : `.p3d__hud` devient une colonne avec une ligne titre/boutons (`.p3d__hud-row--top`) et une ligne info (`.p3d__hud-row--info`, `flex-wrap: wrap`). Le statut, la main, le pot et la puce tournoi ne peuvent plus recouvrir le titre « ♠ ROYALE POKER », y compris en 390×844 ; les étiquettes de sièges restent rangées sous le HUD (mesure du bord bas conservée).
- **Puce tournoi compacte et complète** : libellé court `T · <structure> · Lv <n> · <sb>/<bb> · +<s> s` (ex. `T · Turbo · Lv 2 · 50/100 · +18 s`), sans `text-overflow: ellipsis` (`overflow: visible`, `text-overflow: clip`, `flex: 0 0 auto`). La puce n'est plus masquée en 844×390 (règle `display: inline-block` en fin de feuille) et affiche la structure choisie.
- **Tournoi complet à 5 joueurs** : parcours hôte + invité + 3 bots jusqu'au podium ; l'overlay `p2p-tournament-end` montre le podium (`p2p-podium-1..3`) et le classement complet (`p2p-standings`).
- **Sit out / Je reviens** : actions `poker:sitout` et `poker:return` dans `HostEngine` (ensemble `sitOutIds`). Un joueur en pause : est couché automatiquement s'il doit parler dans la main en cours, n'est plus inclus dans `activePokerSeats()` pour les mains suivantes (aucune blinde prélevée), garde ses jetons et reste assis avec le badge `away` au-dessus du siège (`p3d__seat-away`, `p2p-seat-away-*`) et le tag « away » dans le panneau/liste. Le dock « Je reviens » reste visible même quand le joueur n'est pas dans la main courante (`p2p-poker-actions-away`). La partie ou le tournoi attend son retour au lieu de se terminer.
- **Replay de la dernière main** : `HostEngine` enregistre des images publiques de la main (`replayFrames`) à la distribution, à chaque action/rue, à l'abattage (cartes révélées) et au résultat ; `TableState.replay` expose `handNo` et `frames` sans jamais exposer les cartes fermées avant l'abattage. Le bouton « Revoir la main » (`p2p-poker-watch-replay`) ouvre une barre `p3d__replay-bar` (précédent, lecture/pause, suivant, quitter, compteur d'étape) qui reconstruit un `PokerState` affiché dans la scène 3D (distribution, mises, tapis, abattage), puis rend la main au dock.
- **Stats de session en direct** : `SessionSummary` gagne `handsWon` (mains gagnées) ; bouton « Stats en direct » (`p2p-session-stats-open`) dans l'en-tête, overlay `p2p-session-stats` avec mains jouées, mains gagnées, plus gros pot gagné, meilleure main et jetons, consultable à tout moment pendant la partie.
- **Nom de table libre** : champ « Nom de table » (`p2p-opt-name`, 28 caractères max, nettoyé par `sanitizeTableName`), diffusé dans `TableState.tableName`, affiché dans le lobby (`p2p-table-name-lobby`) et dans l'en-tête de la table (`p2p-table-name`) en plus du code.
- **Structures de blindes au choix** : « Turbo · 30 s », « Normale · 60 s », « Longue · 120 s » (`p2p-opt-speed-*`, `TOURNAMENT_SPEED_MS`, `tournamentIntervalMs`). Le libellé de structure est repris dans la puce du tournoi et le texte d'aide est mis à jour.
- **Hôte parti** : `onlineStore.init()` écoute `pagehide` et `beforeunload` et appelle `hostSession.closeAll('L’hôte a quitté la table.')` ; les invités voient le message clair « L’hôte a quitté la table » et un lien « Créer une nouvelle table » (`p2p-host-left-recreate` dans la table, `p2p-host-left-recreate-lobby` dans le lobby) qui pointe vers l'origine sans `?join=CODE`, en plus de « Retour au salon ».

### Tests

- `src/net/__tests__/lot19.test.ts` : HUD deux lignes et puce tournoi sans troncature (source + CSS), nom nettoyé/diffusé et vitesses 30/60/120 s avec niveaux et intervalle, sit out sans blinde + badge away + retour à la main suivante, replay (distribution, actions, rues, abattage, cartes cachées masquées, frame résultat), stats en direct avec mains gagnées, hôte parti (`pagehide`/`beforeunload`, `closeAll`) et lien de recréation sans `?join=`.
- Suites existantes mises à jour : `lot13.test.ts` (nouveaux champs par défaut `tournamentSpeed`, `tableName`), `lot14.test.ts` et `lot18.test.ts` conservés.

### Vérifications

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : 103 fichiers, 1070 tests verts.
- `npm run build` : vert.
- Vérification locale (salle K7Q3AM, « Salle du vendredi », tournoi turbo, tapis 2 000 JT, blindes 25/50, 3 bots) : puce `T · Turbo · Lv 1 · 25/50 · +29 s` entière en 1024×768, `T · Turbo · Lv 2 · 50/100 · +18 s` en 390×844 et `T · Turbo · Lv 2 · 50/100 · +6 s` en 844×390 ; logo et statut sur deux lignes distinctes (aucun chevauchement : logo bas 170,6 px / statut haut 180,6 px en 390×844), aucun scroll (`scrollWidth = innerWidth`, `scrollHeight = innerHeight`) dans les trois tailles.
- Sit out : clic sur « Sit out » → badge « AWAY » au-dessus du siège, tag « away », bouton « Je reviens », cave inchangée à 2 000 JT ; retour → réintégré à la main suivante.
- Replay : « Revoir la main » → `Replay main #10 · 1/2`, étape « Distribution » puis « Résultat » après suivant, « Quitter le replay » referme la barre.
- Stats en direct : overlay avec mains jouées, mains gagnées, plus gros pot, meilleure main et jetons pendant la partie.
- Vérification déployée : deux onglets (hôte + `?join=CODE`) en 1024×768, 390×844 et 844×390, tournoi 5 joueurs joué jusqu'au podium, hôte rechargé → message + lien de recréation, captures `shots/lot19-*`.

### Captures

- `shots/lot19-hud-1024.png` (1024×768, HUD deux lignes, puce tournoi complète, nom de table)
- `shots/lot19-hud-390.png` (390×844, statut et puce tournoi sans chevaucher le titre, puce complète)
- `shots/lot19-hud-844.png` (844×390, puce tournoi visible et complète, aucun scroll)
- `shots/lot19-sitout.png` (badge « away » au-dessus du siège et bouton « Je reviens »)
- `shots/lot19-replay.png` (barre de replay de la dernière main sur la table 3D)
- `shots/lot19-stats.png` (panneau de stats de session en direct)
- `shots/lot19-host-left.png` (message « L'hôte a quitté la table » et lien de recréation chez l'invité)
- `shots/lot19-tournament-end.png` (podium et classement final du tournoi à 5 joueurs)

## 21. Lot 20 — table entre amis : replay unifié, resynchronisation, revanche, courbe, sièges/spectateur et messages rapides

Version déployée : voir `version.json`.

### Changements

- **Replay unifié** : le bouton « Rejouer / Replay » (`p2p-poker-replay`) de la barre de résultat ouvre désormais le replay de la dernière main, comme « Revoir la main / Watch replay » (`p2p-poker-watch-replay`). Les deux passent par `openReplay()` (index 0 + lecture) ; le repli `table:replay` ne sert plus que si aucune image de replay n'existe.
- **Resynchronisation au retour sur l'onglet invité** : `onlineStore` écoute `visibilitychange` (retour visible) et `focus` ; un invité concerné envoie `table:sync` à l'hôte. `HostEngine` accepte `table:sync` même sans siège : un siège expiré est réinscrit comme spectateur puis réasssé si une place est libre. Tant que l'état n'est pas revenu, un bandeau `p2p-resync-banner` s'affiche ; après 3,5 s sans réponse il passe en échec avec « La table a avancé, resynchronisation impossible. » et un bouton `p2p-resync-button` « Se remettre à jour ».
- **Podium** : « Revanche » (`p2p-tournament-replay`) relance un tournoi avec les mêmes réglages, les mêmes joueurs/bots et des stacks neufs, sans repasser par le lobby. « Nouvelle table » (`p2p-new-table`) est ajouté à côté de « Fermer la table » et rouvre le salon.
- **Courbe de jetons** : `SessionSummary.stackHistory` mémorise le tapis de départ puis la fin de chaque main (40 derniers points max). Le panneau de stats en direct (et les résumés) affiche un graphique SVG maison (`p2p-stack-curve`, `<polyline>`) avec départ, numéro de main et tapis actuel, sans librairie.
- **Choix du siège et spectateur** : en salle d'attente, un bouton « Choisir un siège » (`p2p-choose-seat`) affiche les sièges libres (`p2p-seat-choice-N`) ; `table:chooseSeat` déplace le joueur vers le siège libre choisi. Un délai de 10 s (`AUTO_START_GRACE_MS`) avant le lancement automatique laisse le nouvel arrivant voir la salle et choisir son siège (l'hôte peut lancer tout de suite). Si la table est pleine (6 joueurs), l'arrivant devient spectateur (`TableState.spectating`) avec le bandeau « Spectateur · tu seras assis dès qu'un siège se libère. » (`p2p-spectating-banner`) et aucun contrôle de jeu ; `HostEngine` le garde dans sa file de spectateurs et l'assied automatiquement dès qu'un siège se libère (`seatSpectators` après `removeSeat`), en tenant compte du tournoi.
- **Messages rapides** : 12 messages rapides en français (6 nouveaux : « Bien reçu. », « À toi de jouer. », « Joli bluff ! », « Je me couche. », « Une dernière main ? », « Merci ! »). Le dernier message s'affiche dans une bande au-dessus de la liste du chat (`p2p-chat-latest`).

### Tests

- `src/net/__tests__/lot20.test.ts` (7 tests) : les deux boutons Replay passent par `openReplay`, Revanche réinitialise les stacks avec les mêmes joueurs, `table:sync` resynchronise un invité expiré, choix de siège libre/refusé, table pleine → spectateur → siège automatique à la libération, courbe main par main avec stack final, 12 messages rapides + dernier message, délai de 10 s et libellé d'attente.
- Suites existantes : `lot14`, `lot18` et `phase44` conservées vertes.

### Vérifications

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : 104 fichiers, 1077 tests verts.
- `npm run build` : vert.
- Vérification déployée (version `my1noael-x4vky2`, 1024×768 puis 390×844) :
  - résultat de main #3 : clic souris réel sur « Rejouer » → barre `Replay main #3 · 1/6`, étape « Distribution » ; sortie puis clic souris réel sur « Revoir la main » → même barre `Replay main #3 · 1/6` ;
  - onglet invité laissé en arrière-plan 65 s (hôte actif, mains #11 → #13) : au retour, statut invité « Main #13 » aligné sur l'hôte, aucun bandeau d'échec ;
  - stats en direct : courbe SVG « Départ 500 JT · Main 4 · Actuel 550 JT » avec 5 points ;
  - chat : 12 boutons rapides, clic sur « Bien reçu. » → bande dernier message « Joueur Bien reçu. » ;
  - salle : « Choisir un siège » → « Siège 2 » à « Siège 6 », sélection du siège 4 (hôte) ;
  - tournoi turbo 1 bot terminé : podium avec « Revanche », « Nouvelle table », « Fermer la table » ; clic « Revanche » → Main #1, Lv 1, stack 500 JT, mêmes joueurs ;
  - table pleine 6 joueurs : invité reçu en spectateur avec bandeau « Spectateur · tu seras assis dès qu'un siège se libère. », sans bouton d'action, largeur 1024 sans scroll ;
  - délai de 10 s en salle pour le choix du siège : couvert par `lot20.test.ts` ; le parcours invité complet (choix du siège puis lancement automatique) n'a pas pu être rejoué après le second déploiement, le navigateur de test s'étant bloqué — à revérifier manuellement.

### Captures

- `shots/lot20-replay-click.png` (replay ouvert depuis le bouton Rejouer, barre « Replay main #3 »)
- `shots/lot20-stats-curve.png` (panneau de stats en direct avec courbe de jetons SVG)
- `shots/lot20-seat-picker.png` (salle d'attente, bouton « Choisir un siège » et sièges libres)
- `shots/lot20-podium.png` (podium, courbe de session, boutons Revanche / Nouvelle table / Fermer la table)
- `shots/lot20-spectator.png` (table pleine, bandeau spectateur côté invité)
- `shots/lot20-chat-desktop.png` (chat 1024 avec dernier message dans la bande)

## 22. Lot 21 — table entre amis : registre des sièges, choix du siège à 45 s, reconnexion, changement de siège, historique complet et réglages hôte

Version déployée finale : `my1s3tg5-g50bnx` (voir `version.json`).

### Changements

- **Registre des sièges (défaut 1)** : `HostEngine.moveSeat()` s'appuie sur `seats.indexOf(seat)` (et non `seat.index`) ; `repairRegistry()` répare le registre à chaque `table:sync` et à chaque action de salle ; un heartbeat d'état est diffusé toutes les 1 s par `hostTick` (`lastStateBroadcastAt`) pour que les deux côtés convergent. `table:chooseSeat` marque aussi l'invité comme prêt et ne fait plus perdre son siège. Une reconnexion du même joueur (même jeton) remplace son ancien lien avant le hello dans `HostSession` et retrouve son siège.
- **Lien perdu côté invité** : un chien de garde (`checkGuestLink`, seuil `GUEST_LINK_TIMEOUT_MS = 5000`) détecte le silence de l'hôte même sans événement `close` WebRTC. Le bandeau `p2p-link-lost-banner` « Lien avec l’hôte perdu. La table peut avancer sans toi. » s'affiche avec le bouton `p2p-link-reconnect` « Se reconnecter » : il recharge proprement la page avec `?join=CODE`, rouvre une connexion PeerJS neuve et reprend le même siège. En cas de silence, une resynchronisation `table:sync` est tentée immédiatement ; le bandeau `p2p-resync-banner` garde aussi son bouton de remise à jour.
- **Fenêtre de choix du siège (défaut 2)** : `AUTO_START_GRACE_MS` passe de 10 s à 45 s. Le lancement automatique exige désormais `now >= autoStartAt` ET `hostEngine.allGuestsReady()` : l'invité doit avoir choisi son siège (`table:chooseSeat`) ou explicitement laissé faire (`table:ready`, bouton « Laisser faire l’hôte »). L'hôte garde « Start the game » pour lancer immédiatement.
- **Fichier manquant (défaut 3)** : `index.html` garde le filet `boot-error` (« The casino could not be displayed / an application file could not be loaded ») et `BootBoundary` ; `main.tsx` écoute aussi `unhandledrejection` pour les erreurs de chargement de chunk et appelle `window.__royaleBootFail`, afin qu'un fichier absent affiche ce message au lieu d'un écran noir.
- **Changer de siège** : action `table:changeSeat` (payload `{seat}` ou `{seat: null}` pour annuler), valable seulement pendant la pause entre deux mains (`handover`) ; la réservation est stockée dans `pendingSeatChanges` puis appliquée par `applyPendingSeatChanges()` au début de la main suivante. Exposé par `TableState.pendingSeat` ; UI dans le panneau des sièges (`p2p-change-seat`, `p2p-change-seat-N`, `p2p-change-seat-confirm`, `p2p-change-seat-cancel`, `p2p-pending-seat`).
- **Historique complet des mains** : `allPokerHands` (100 dernières) conserve `{ summary, replay }` ; exposé par `PokerState.handHistory`. Le bouton « All hands » (`p2p-all-hands-open`) à côté de « Recent hands » ouvre l'overlay `p2p-all-hands` (liste défilante `p2p-all-hands-list`, lignes `p2p-all-hand-N` avec numéro, tableau, gagnant, pot) ; un clic lance le replay de cette main via `openHandReplay()` (barre `p2p-replay-bar`).
- **Réglages de table en cours de partie** : action hôte `table:updateSettings` (nom, vitesse des blindes, émotes on/off), stockée dans `pendingSettings` et appliquée par `applyPendingSettings()` au début de la main/manche suivante ; `TableState.emotesEnabled` bloque les émotes invité dans `HostSession` et `sendTableChat`. Panneau réservé à l'hôte (`p2p-table-settings-open/name/speed/emotes/save/close/saved`), visibilité chez l'invité (nom, puce de vitesse, `p2p-emotes-off` dans le chat).
- **Fichiers** : `src/net/p2p/{types,hostEngine,session}.ts`, `src/net/onlineStore.ts`, `src/ui/online/{OnlineLobby,OnlineTable,Poker3DTable,parts}.tsx`, `src/main.tsx`, `src/styles/poker3d.css`, `src/net/__tests__/lot21.test.ts` et `lot20.test.ts`.

### Tests

- `src/net/__tests__/lot21.test.ts` (8 tests) : registre complet hôte/invité après `table:chooseSeat` (2 humains + 3 bots, 5 sièges des deux côtés), reconnexion du même invité qui remplace son ancien lien sans perdre son siège, délai de 45 s et attente de l'accord explicite de l'invité, changement de siège en handover appliqué à la main suivante, historique complet + replay, réglages hôte appliqués à la main suivante et émotes bloquées, chien de garde et bandeau de reconnexion.
- `src/net/__tests__/lot20.test.ts` mis à jour (45 s et libellé « Ne démarre pas toute seule avant ta réponse »).
- Suites existantes : `lot13`, `lot14`, `lot18`, `lot19`, `lot20`, `phase44`, `phase45` conservées vertes.

### Vérifications

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : 105 fichiers, 1085 tests verts.
- `npm run build` : vert.
- Vérification navigateur sur le déployé final `my1s3tg5-g50bnx` (1024×768) :
  - salle `D7Q7C7` créée avec 3 bots (tournoi, tapis 2 000 JT, blindes 25/50, « Table lot 21 »), invité ouvert sur `?join=D7Q7C7` ;
  - après 11 s sans choix côté invité : toujours en salle, hôte avec `p2p-wait-seat-choice`, invité avec « Choisir un siège » et « Laisser faire l’hôte » (aucun lancement automatique avant accord) ;
  - clic « Siège 3 » → « ✓ Siège 3 validé. L’hôte peut lancer ; la partie démarre seule après 45 s. » ; côté hôte l'attente disparaît et le joueur est prêt ; clic sur « Start the game » : les deux côtés affichent « 5 joueurs » et 5 sièges (2 humains + 3 bots), l'invité est bien au siège 3 et la main #1 tourne normalement (les deux côtés voient le même pot et le même joueur à parler) ;
  - perte de lien (onglet hôte bloqué plus de 9 s) : l'invité affiche le bandeau clair « Lien avec l’hôte perdu. La table peut avancer sans toi. » et « Se reconnecter » ; un clic recharge `?join=D7Q7C7` et ramène l'invité à la table, 5 joueurs des deux côtés, même siège, bandeau disparu, hôte aligné ;
  - le même scénario complet a aussi été rejoué sur la version intermédiaire `my1qlwka-u6bsaa` (salle `YQ98ZH`) : 11 s sans lancement, siège 3 accepté, 5 joueurs des deux côtés, main #1 tourne ;
  - « All hands » (version intermédiaire) : overlay ouvert avec les mains #1 à #3, défilement `overflow-y: auto`, clic sur la main #1 → barre « Replay main #1 · 1/11 » et étape « Distribution » ;
  - réglages hôte : panneau ouvert, note « ✓ Enregistré : appliqué au début de la main suivante. », nom resté « Table lot 21 » sur la main en cours puis « Table du soir 21 » appliqué à la main suivante côté hôte (vitesse turbo et émotes off couvertes par les tests ; leur affichage chez l'invité n'a pas pu être rejoué jusqu'au bout à cause des coupures de lien de l'environnement de test) ;
  - changement de siège : le bouton et la confirmation sont couverts par `lot21.test.ts` et le code est déployé, mais le parcours complet dans la pause entre deux mains n'a pas pu être rejoué sur le déployé (les onglets de test perdaient le lien WebRTC avant la fin de la main) — à revérifier manuellement ;
  - fichier manquant : message et filet de sécurité vérifiés dans `index.html`, `BootBoundary` et `main.tsx` (tests/source), pas de test navigateur avec un asset bloqué.

### Captures

- `shots/lot21-guest-ready.png` (salle, « Choisir un siège » et siège 3 validé côté invité)
- `shots/lot21-link-lost.png` (bandeau « Lien avec l’hôte perdu » et bouton « Se reconnecter »)
- `shots/lot21-settings.png` (panneau « Réglages de table » réservé à l'hôte)
- `shots/lot21-all-hands.png` (overlay « All hands » avec la liste des mains)
- `shots/lot21-replay-history.png` (replay lancé depuis l'historique complet)

## 23. Lot 22 — reconnexion fiable, rattrapage, français unifié, spectateur, sons, résumé et siège en partie libre

### Défauts corrigés

- **Reconnexion en cours de partie (défaut 1)** : cause racine trouvée dans le transport. `connectPeerGuest` ouvrait la connexion PeerJS avec `serialization: 'json'` ; or le canal JSON de PeerJS refuse tout message d'environ 16 Ko (`MessageToBig`) sans le découper. Dès que l'historique complet des mains (`handHistory` avec replays) grossissait l'état de table, le message d'état n'arrivait plus, le lien mourait, et le `welcome` de toute reconnexion (ou d'un nouvel onglet) était lui aussi trop gros : l'hôte semblait ne pas répondre. Le transport invité utilise désormais la sérialisation binaire par défaut, qui découpe et réassemble les gros messages. En plus : `HostSession` libère le siège du même jeton avant chaque `hello` et accepte donc un `join` à n'importe quel moment (lobby, main, pause, tournoi) ; `GuestSession` réémet le `hello` toutes les 2,2 s (5 fois max) après un rechargement tant que l'hôte n'a pas répondu ; le bandeau de perte de lien garde le repli par code d'invitation long (`p2p-link-longcode`, panneau `ManualPanel` invité directement dans le bandeau).
- **Rattrapage après reconnexion (défaut 2)** : l'état reçu de l'hôte (`welcome` ou `state`) remplace d'un coup la table (numéro de main, tapis, pot, tour de parole). Après un rechargement, le dernier état léger connu de l'invité est conservé dans `sessionStorage` (`royale_p2p_last_table_v1`, sans historique lourd) et réaffiché avec le bandeau « ⏳ Rattrapage en cours… » (`p2p-catchup-banner`) jusqu'à la réponse de l'hôte ; le bandeau de resynchronisation affiche aussi « Rattrapage en cours… ». En cas d'échec, le bandeau de lien perdu et le bouton « Se remettre à jour » prennent le relais.
- **Français unifié (défaut 3)** : tous les composants de la table entre amis (`OnlineTable`, `OnlineLobby`, `Poker3DTable`, `Blackjack3DTable`, `parts`, `OnlineBar`) sont désormais rendus en français, quels que soient les bandeaux, boutons de reconnexion et messages de reconnexion.

### Ajouts

- **Mode spectateur après élimination (tournoi)** : un joueur à 0 jeton reste à la table en spectateur. Son siège est marqué `eliminated` (affiché grisé, classe `online-seat--eliminated`, `p2p-seat-eliminated`) et n'est plus supprimé par `expireDisconnected` ni recréé au remplacement : une reconnexion retrouve le siège à 0 jeton. `TableState.eliminated` déclenche le bandeau spectateur `p2p-eliminated-spectator` avec le bouton `p2p-eliminated-new-table` « Créer une nouvelle table » ; le chat, l'abattage (cartes du gagnant visibles) et « Toutes les mains » restent accessibles, et le bouton « Nouvelle table » figure aussi sur le podium de fin.
- **Sons d'action** : `PokerState.lastAction` diffuse la dernière action (`check`, `call`, `raise`, `allin`). `sfx.ts` ajoute `tableActionSfx` (parole, mise, relance, tapis, victoire de pot) et `setTableVolume`. `Poker3DTable` joue les sons selon l'action et le résultat de la main, en respectant le réglage émotes de l'hôte (`emotesEnabled`) et le volume `TableState.soundVolume`. Le panneau « Réglages de table » ajoute un curseur `p2p-table-settings-volume` (0 à 100 %, `p2p-table-settings-volume-value`), mémorisé dans les options de table (`soundVolume`, défaut 70) et appliqué à la main suivante.
- **Résumé de session copiable** : `buildSessionSummaryText` (`onlineLogic.ts`) produit un texte propre (classement complet, mains jouées, plus gros pot gagné, meilleure main, jetons finaux, mention jetons d'entraînement). Le bouton `p2p-copy-session-summary` « Copier le résumé de session » est ajouté sur le podium avec retour « Résumé copié ✓ » et un repli manuel (`p2p-copy-session-summary-fallback`).
- **Changer de siège aussi en partie libre** : le moteur acceptait déjà `table:changeSeat` en cash game ; le contrôle est maintenant rendu hors du panneau des sièges, dans le dock principal pendant la pause entre deux mains (`p2p-change-seat-box`), avec la même confirmation et la même application au début de la main suivante.
- **Fichiers** : `src/net/p2p/{transport,session,hostEngine,types,tableOptions,sfx}.ts`, `src/net/onlineStore.ts`, `src/net/onlineLogic.ts`, `src/ui/online/{OnlineTable,OnlineLobby,Poker3DTable,Blackjack3DTable,parts,OnlineBar}.tsx`, `src/styles/poker3d.css`, `src/net/__tests__/lot22.test.ts`, `lot13.test.ts`.

### Tests

- `src/net/__tests__/lot22.test.ts` (7 tests) : acceptation d'un `hello` en pleine main avec réémission de l'état courant et même siège, absence de `serialization: 'json'` et réémission du `hello`, textes français et rattrapage, changement de siège en cash game appliqué à la main suivante, volume des sons + `lastAction` + réglages appliqués à la main suivante, résumé de session copiable, spectateur éliminé (siège conservé, `eliminated`, reconnexion à 0 jeton).
- `src/net/__tests__/lot13.test.ts` mis à jour (nouveau champ `soundVolume`).
- Suite complète : 106 fichiers, 1092 tests verts.

### Vérifications

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : 106 fichiers, 1092 tests verts.
- `npm run build` : vert.
- Vérification navigateur locale (serveur Vite, deux onglets `?join=CODE`, salle `95CKWM`, 3 bots, tournoi, 5 joueurs) :
  - avant correctif : l'invité se figeait sur la main #1 pendant que l'hôte jouait la main #3, puis « L'hôte a ouvert la connexion mais n'a pas répondu » (reproduit le défaut) ;
  - après correctif : les deux côtés restent synchronisés jusqu'à la main #4 et au-delà (même pot, même joueur à parler, mêmes 5 sièges) ;
  - rechargement de l'onglet invité en pleine main #4 : retour automatique sur `?join=95CKWM`, même siège, même main #4, pot à jour, 5 sièges, aucun bandeau d'erreur ;
  - nouvel onglet `?join=95CKWM` en pleine main : accepté par l'hôte, état courant reçu (main #4), siège attribué pour la main suivante ;
  - libellés de table vérifiés en français (aucun « Connection / Reconnect / All hands / Table settings / Copy link » restant).
- Vérification sur le déployé (version `my1um6hc-lgsyhy`, `builtAt 2026-12-24T17:41:39Z`) avec le scénario demandé :
  - salle tournoi turbo `AEBGA7` créée avec « Lancer la partie (+3 bots) », invité ouvert dans un second onglet sur `?join=AEBGA7` ;
  - fenêtre de siège côté invité : « Choisis ton siège (45 s max)… », clic « Siège 3 » → « Siège 3 validé », côté hôte « 2 joueurs présents » puis après lancement « 5 joueurs » et 5 sièges des deux côtés, main #1 jouée des deux côtés (pot et tapis identiques) ;
  - coupure simulée par rechargement de l'onglet invité en pleine main #2 (même chemin que le bouton « Se reconnecter » : `?join=AEBGA7` avec nouveau peer id et réémission du `hello`) : l'invité retrouve immédiatement son siège 3, la main #2 et le pot de 500 JT, affiche « ⏳ Rattrapage en cours… », puis reçoit l'état frais (main #2 terminée, pot 1 560 JT, mêmes tapis que l'hôte), le bandeau disparaît, les 5 joueurs et l'historique « Toutes les mains (2) » sont présents, et la main #3 suit de façon synchronisée ;
  - « Réglages de table » côté hôte : curseur de volume présent (0 à 100, valeur 70 %) ;
  - non vérifié visuellement sur le déployé : coupure réelle du canal WebRTC (le bandeau de lien perdu et le bouton « Se reconnecter » sont couverts par les tests ; l'émulation réseau du navigateur ne coupe pas WebRTC), lecture des sons et curseur, copie du résumé sur le podium, affichage du siège éliminé spectateur.

## 24. Lot 23 — table entre amis : français complet, test du son, dotation avant/après, export des mains, compteur de spectateurs et siège en partie libre

### Ajouts et correctifs

- **Français complet** : balayage des chaînes visibles de la table entre amis. « Sit out » → « Me mettre en pause », bandeau « En pause : … », étiquette de siège « en pause », « Relecture main #X », « Niv. » (au lieu de « Lv »), « Quitter la relecture », « lancer sa relecture ». La barre `SessionBar` est masquée quand la table entre amis est active (`App.tsx`) : plus de bouton « Leave the table » anglais ni de doublon avec « Quitter la table ». BTN / SB / BB, Pot, Flop / Turn / River et les noms de mains standard restent inchangés.
- **Tester le son** : bouton `p2p-table-settings-sound-test` « Tester le son » à côté du curseur de volume dans « Réglages de table ». `playTableSoundTest(volumePct)` (`sfx.ts`) joue 3 sons courts (carte distribuée, jetons poussés à +260 ms, gain à +560 ms) au volume courant et renvoie `played` ou `blocked`. Retour « 🔊 Son de test joué : carte distribuée, jetons poussés, gain (volume 70 %). » (`p2p-table-settings-sound-test-result`) ou avertissement si l’appareil bloque l’audio avant un clic (`p2p-table-settings-sound-test-blocked`).
- **Dotation avant / après le tournoi** : `prizeStructure` (`onlineLogic.ts`) calcule la dotation sur cave × joueurs avec répartition 60/25/15 (≥ 4 joueurs), 65/35 (3 joueurs) ou 100 % « Le gagnant rafle tout » (2 joueurs), montants arrondis et somme exacte. Composant `PrizeStructure` (`parts.tsx`, `p2p-prize-structure`, `p2p-prize-pool`, `p2p-prize-winner-takes`, `p2p-prize-place-N`) affiché dans la salle d’attente de l’hôte avant lancement (`OnlineLobby.tsx`) et sur le podium (`OnlineTable.tsx`). Le résumé de session (`buildSessionSummaryText`) ajoute « Cave : X JT · Blindes : 25/50 · Turbo (×2 toutes les 30 s) » (`p2p-summary-structure`) ; `hostEngine.ts` renseigne `buyIn` (= cave), `prizePool` (= cave × inscrits) et `baseSmallBlind` / `baseBigBlind`.
- **Export des mains** : bouton `p2p-copy-hands-history` « Exporter l’historique des mains (texte) » à côté de « Copier le résumé de session » sur le podium → retour « Historique copié ✓ » (repli `p2p-copy-hands-history-fallback`). `buildHandHistoryText` / `buildHandText` / `handSummaryLine` copient toutes les mains (numéro, cartes communes, gagnant, pot). Dans « Toutes les mains », chaque main a un bouton `p2p-copy-hand-${handNo}` « Copier cette main » → « Main copiée ✓ » (repli `p2p-copy-hand-fallback`).
- **Compteur de spectateurs** : `countTournamentSpectators` compte les joueurs humains éliminés ou à 0 jeton en tournoi ; pastille `p2p-spectator-count` « 👀 N spectateur(s) » dans l’en-tête de table, visible côté hôte et côté invité.
- **Fichiers** : `src/net/{onlineLogic,onlineStore}.ts`, `src/net/p2p/{hostEngine,sfx,types}.ts`, `src/ui/online/{OnlineTable,OnlineLobby,Poker3DTable,parts}.tsx`, `src/ui/App.tsx`, `src/styles/poker3d.css`, `src/net/__tests__/lot23.test.ts`.

### Tests

- `src/net/__tests__/lot23.test.ts` (8 tests) : dotation 60/25/15, 65/35, 100 % à 2 joueurs et sommes exactes, libellé de structure de blindes, résumé de session enrichi (cave + blindes), historique et ligne de main, compteur de spectateurs (humains éliminés seulement, rien en partie libre), sons de test.
- `npx tsc -b` : 0 erreur.
- `npx vitest run` : 107 fichiers, 1100 tests verts.
- `npm run build` : vert (avertissement bénin `[INEFFECTIVE_DYNAMIC_IMPORT] src/net/onlineStore.ts`).

### Vérifications sur le déployé

Version `my1vwx8n-bx43j3` (`builtAt 2026-12-24T18:18:00.398Z`), `https://aless-m28.github.io/Gamble/?v=lot23` :

- **Tournoi 4 joueurs (hôte + 3 bots, salle `EZXYAD`, cave 2 000 JT)** : dans la salle d’attente avant lancement, « DOTATION — Dotation totale : 8 000 JT (2 000 JT × 4 joueurs) », 1er 60 % 4 800 JT, 2e 25 % 2 000 JT, 3e 15 % 1 200 JT. En jeu : « 👀 0 spectateur », « Niv. 1 », « Me mettre en pause », aucun « Sit out » ni « Leave the table » ; « Réglages de table » → « Tester le son » → « 🔊 Son de test joué : carte distribuée, jetons poussés, gain (volume 70 %). » ; « Toutes les mains (1) » → « Copier cette main » → « Main copiée ✓ ».
- **Tournoi 2 joueurs (hôte + 1 bot, cave 500 JT, salle `L2HMWH`) avec invité `?join=L2HMWH` en cours de partie** : l’invité est accepté (« Tu n’as pas de siège dans cette main : tu regardes la table. »), en-tête « 👀 0 spectateur » des deux côtés ; après élimination de l’hôte, « 👀 1 spectateur » affiché côté hôte (éliminé) comme côté invité gagnant. Podium de l’invité : « DOTATION — Dotation totale : 1 000 JT (500 JT × 2 joueurs) », « Le gagnant rafle tout : 1 000 JT », 1er 100 % 1 000 JT ; « RÉSUMÉ DE SESSION » avec « Cave : 500 JT · Blindes : 25/50 · Turbo (×2 toutes les 30 s) » ; « Exporter l’historique des mains (texte) » → « Historique copié ✓ ». Capture : `shots/lot23-podium.png`.
- **Partie libre (salle `CWPJQD`, hôte + 1 bot)** : après la main #1, pendant la pause entre deux mains, « Changer de siège » → choix « Siège 3 » → « Passer au siège 3 au début de la main suivante ? Confirmer » → « Changement prévu : Siège 3 au début de la main suivante. » ; à la main #3 l’hôte a bien changé de siège dans la table (siège affiché `p2p-seat-0` → `p2p-seat-1` en vue relative à 2 joueurs ; le siège 3 de la table à 6 places est bien le nouveau siège du joueur). Captures avant / après : `shots/lot23-cash-seat-before.png`, `shots/lot23-cash-seat-after.png`.
- **Non vérifiable dans le navigateur cloud** : sortie réelle du son à l’oreille (seul le retour « Son de test joué » est vérifié ; le blocage audio `blocked` dépend de l’appareil), coupure WebRTC réelle, et essai sur deux vrais ordinateurs.


## 25. Lot 24 — table entre amis : français par défaut et bascule FR/EN, spectateurs ?watch=CODE, stats d’entraînement, banque de temps, straddle et blackjack entre amis

### Ajouts et correctifs

- **Français par défaut et bascule FR/EN réelle** : `polishStore.ts` passe à `lang: 'fr'` par défaut ; `sanitizePolish` garde le français si `langChosen !== true` (un choix explicite enregistré est respecté). Composant global `LangToggle` (`data-testid="lang-toggle"`, boutons `lang-toggle-fr` / `lang-toggle-en`) monté dans `App.tsx`, mémorisé sur l’appareil (`royale-casino:v2:polish`). Les composants de la table entre amis lisent `usePolish((s) => s.lang)` au lieu de `const lang: Lang = 'fr'` figé (OnlineLobby, OnlineTable, Poker3DTable, Blackjack3DTable, parts, OnlineBar). Textes du HUD du hall : « Quitter la table », « Budget et pauses », « Prochain tournoi en direct : 13:45 · dans 5 min · 300 RC » (`formatLiveCountdownLabel`), « Jackpot progressif du hall », « foule 85 % », « Journée normale ». Map `ONLINE_EN` dans `messages.ts` pour les messages d’erreur online (~50 messages).
- **Lien spectateur `?watch=CODE`** : bouton `p2p-watch-link` « 👀 Regarder cette table » et URL `p2p-watch-url` (`watchShareLink`) dans la salle ; `App.tsx` accepte `watch` comme `join` ; entrée `watch: true` dans le `hello`, map `watchers` dans `HostEngine`, jamais de siège ni de jetons ; `spectatorCount` = spectateurs + éliminés de tournoi. Bandeau `p2p-watching-banner`, compteur `p2p-spectator-count` « 👀 N spectateur(s) » toujours visible hors salle. Le spectateur voit les cartes communes, le pot, les tapis, le straddle et le chat (il peut écrire) ; les cartes cachées restent masquées ; aucun bouton d’action (à la place : « Tu n’as pas de siège dans cette main : tu regardes la table. »).
- **Stats d’entraînement mémorisées** : `trainingStats.ts` (pur) et `trainingStatsStore.ts` (zustand, clé `royale_p2p_training_stats_v1`) observent les résumés de session de l’hôte et de l’invité : sessions, mains jouées, mains gagnées, plus gros pot, meilleure main, jetons nets. Ligne `p2p-training-stats-line` « 📈 Depuis toujours : … » dans le salon avant de créer/rejoindre, bouton `p2p-training-stats-reset` « Remettre à zéro », et ligne `p2p-training-forever` sur le podium de tournoi.
- **Banque de temps 30 s** : 30 000 ms par joueur humain assis, action `table:timebank` (poker et blackjack), ajoutée au `deadline` du tour en cours une seule fois puis remise à zéro ; `timeBankMs` exposé dans `TableState`. Boutons `p2p-time-bank` et `p2p-bj-time-bank` « ⏱ Banque de temps 30 s » quand c’est au joueur de parler ; le décompte augmenté est visible des deux côtés.
- **Straddle en partie libre** : `HandConfig.straddle` dans `poker.ts`, mise 2 × BB par le joueur à gauche du BB, dès 3 joueurs, seulement en partie libre ; option `p2p-opt-straddle` / `p2p-opt-straddle-off` avec aide `p2p-straddle-hint`, mémorisée dans `royale_p2p_table_options_v1` ; annonce sur le tapis via `p2p-straddle-pill` (« Straddle 2 × BB »), `p2p-straddle-announce` (« · Straddle : Nom (2 × BB) ») et pastille `p2p-straddle-seat-N`. L’option est masquée en tournoi.
- **Blackjack entre amis** : changement de siège immédiat accepté en phase `betting` / `result` (`p2p-bj-change-seat` → `p2p-bj-change-seat-N` → `p2p-bj-change-seat-confirm` « Passer au siège N maintenant ? »), déplacement appliqué tout de suite ; UI ajoutée dans `Blackjack3DTable.tsx`.
- **Fichiers** : `src/polish/{polishStore,messages}.ts`, `src/ui/LangToggle.tsx`, `src/ui/App.tsx`, `src/ui/SessionBar.tsx`, `src/ui/phase28/DayNightBadge.tsx`, `src/ui/phase41/LiveTournamentTicker.tsx`, `src/ui/online/{OnlineBar,OnlineLobby,OnlineTable,Poker3DTable,Blackjack3DTable,parts}.tsx`, `src/net/p2p/{types,protocol,session,hostEngine,tableOptions,trainingStats,trainingStatsStore}.ts`, `src/net/{onlineLogic,onlineStore}.ts`, `src/games/poker.ts`, `src/games/phase41/tournamentLive.ts`, `src/styles/polish.css`, `src/net/__tests__/{lot24,lot13,lot22}.test.ts`, `src/polish/__tests__/polish.test.ts`.

### Tests

- `src/net/__tests__/lot24.test.ts` (12 tests) : compte à rebours « 5 min », langue par défaut française, bascule globale et libellés du hall, spectateur sans siège/ni jetons (voit pot, tapis, cartes communes, pas les cartes cachées), lien spectateur câblé, banque de temps ajoutée une fois sans sauter le joueur, boutons poker/blackjack, straddle à 3 joueurs et désactivé en tournoi, statistiques cumulées/assainies/remises à zéro et observées, changement de siège blackjack immédiat.
- `lot13.test.ts`, `lot22.test.ts` et `polish.test.ts` ajustés. Deux assertions de langue ont été corrigées après le premier déploiement (OnlineBar lit la langue du magasin dans `7df8cc8`, test lot22 aligné dans `ad7f3d7`).
- `npx tsc -b` : 0 erreur.
- `npx vitest run` : 108 fichiers, 1112 tests verts.
- `npm run build` : vert (avertissement bénin `[INEFFECTIVE_DYNAMIC_IMPORT] src/net/onlineStore.ts`).

### Vérifications sur le déployé

Version `my1za32z-kht0gu` (`builtAt 2026-12-24T19:52:13.404Z`), `https://aless-m28.github.io/Gamble/?v=lot24c` :

- **Hall** : HUD en français (« Quitter la table », « Budget et pauses », « Prochain tournoi en direct : 15:00 · dans 5 min · 300 RC », « Jackpot progressif du hall : 64 443 RC », « Journée normale / Nuit · foule 55 % »), aucun libellé anglais. Bascule EN : « Leave the table », « Budget & breaks », « Next live tournament: 15:00 · in 3 min · 300 RC », « MAIN HALL », « Rank 3 » ; après rechargement la langue EN reste (mémorisée), retour FR persistant. Les noms d’événements (« Défi éclair », « LE GRAND SOIR · CE SOIR DÈS 20 H ») restent en français en mode EN.
- **Salon entre amis** : bloc « 📈 Depuis toujours : aucune session d’entraînement pour l’instant. » + « Remettre à zéro » ; bascule EN dans le salon (« All time: no practice session yet. », « Reset stats », « CREATE A ROOM ») puis retour FR.
- **Poker entre amis (salle `VKYJA9`, hôte + 1 bot + invité, partie libre, straddle activé)** : option « Straddle (2 × BB) » avec aide, pastille « Straddle 2 × BB » et annonce « · Straddle : Joueur (2 × BB) » main #1 puis « · Straddle : Comtesse Vera (2 × BB) » main #2. Banque de temps côté invité : à 16 s restantes, clic « ⏱ Banque de temps 30 s » → 41 s affichées côté invité et côté hôte, bouton consommé. Invité `?join=VKYJA9` : « Choisis ton siège » → « Siège 3 validé ».
- **Spectateurs (salle `VKYJA9`)** : premier onglet `?watch=VKYJA9` → « 👀 1 spectateur » sur l’hôte, l’invité et le spectateur ; deuxième onglet → « 👀 2 spectateurs » partout. Le spectateur voit pot, tapis, cartes communes, straddle, bandeau « 👀 Spectateur : tu regardes la table sans siège ni jetons… », « Ta cave : 0 JT », aucun bouton d’action ; message écrit par le spectateur visible dans le chat de l’hôte, de l’invité et des deux spectateurs.
- **Fin de session poker** : overlay « Quitter la table ? » avec résumé (3 mains jouées, 1 gagnée, plus gros pot 175 JT, jetons 500 JT, cave, blindes, courbe), retour au hall propre. Statistiques enregistrées (`sessions: 1, handsPlayed: 3, handsWon: 1, biggestPot: 175, netChips: 0`) puis affichées dans le salon « 📈 Depuis toujours : 1 session · 3 mains jouées · 1 main gagnée · plus gros pot 175 JT · meilleure main — · jetons nets 0 JT », et « Remettre à zéro » ramène la ligne à « aucune session d’entraînement pour l’instant. ».
- **Blackjack entre amis (salle `9Q2DJB`, hôte + 1 bot + invité)** : salon FR, code, invité → « ✓ Siège 3 validé », lancement à 3 joueurs, « Place ta mise d’entraînement », « Banque — », changement de siège en phase de mise : « Choisis un siège libre » → « Passer au siège 4 maintenant ? Confirmer » → siège changé immédiatement, mise 50 JT, manche jouée et « Résultats de la manche · Banque 19 » synchronisé des deux côtés, spectateur `?watch=9Q2DJB` → « 👀 1 spectateur » des trois côtés, bandeau spectateur, aucun bouton de mise pour le spectateur ; fin de session claire des deux côtés (« Quitter la table ? · RÉSUMÉ DE SESSION · JOUEUR », retour au hall sans erreur).
- **Tournoi entre amis (salle `FQJS2G`, hôte + 1 bot, 500 JT, turbo)** : option Straddle absente (partie libre uniquement), partie jouée jusqu’à l’élimination de l’hôte ; podium : classement, « DOTATION — Dotation totale : 1 000 JT (500 JT × 2 joueurs) », « Le gagnant rafle tout : 1 000 JT », résumé de session, « 📈 Depuis toujours : 1 session · 5 mains jouées · 1 main gagnée · plus gros pot 150 JT · meilleure main Paire de 5 · jetons nets −500 JT ». Compteur : « 👀 1 spectateur » pendant la main (un onglet `?watch=FQJS2G`), puis « 👀 2 spectateurs » après l’élimination de l’hôte côté éliminé comme côté spectateur.
- **Tailles d’écran** : hall à 1024×768, 390×844 et 844×390, podium à 1024×768 : aucun scroll de page (`scrollHeight = innerHeight`, `scrollWidth = innerWidth`). Captures : `shots/lot24-hall-1024x768.png`, `shots/lot24-hall-390x844.png`, `shots/lot24-hall-844x390.png`, `shots/lot24-lobby-stats.png`, `shots/lot24-guest-join.png`, `shots/lot24-podium-1024.png`.
- **Non vérifiable dans le navigateur cloud** : sortie sonore réelle à l’oreille, coupure WebRTC réelle, essai sur deux vrais ordinateurs ; texte décoratif 3D « LIVE · LAS VEGAS » signalé par l’utilisateur (introuvable dans les sources, probablement une texture du hall, non modifié) ; libellés de noms d’événements restant en français en mode EN.

## 26. Lot 25 — roulette entre amis (P2P), traductions restantes EN et panneau audio

### Ajouts et correctifs

- **Roulette entre amis (3e jeu du salon)** : `P2PGame` accepte `'roulette'` (`types.ts`, `protocol.ts`, `onlineStore.ts`). Salon : bouton `p2p-create-roulette`, options `p2p-opt-roulette-timer-15/30/60`, `p2p-opt-announce` (« Le croupier annonce les mises »), aide `p2p-roulette-hint`. Moteur `hostEngine.ts` : phases `betting` (15/30/60 s) → `spinning` (6 s) → `result` (9 s) → `betting` ; l’hôte est croupier (son navigateur tire le numéro, `roulette:spin` « Lancer la bille maintenant »), hôte et invités misent (`roulette:bet` / `roulette:undo` / `roulette:clear`), les bots misent seuls leurs jetons d’entraînement, `table:replay` relance, `table:updateSettings` accepte `rouletteTimer` + `announceBets` (tour suivant). Roulette européenne à 37 cases, 0 inclus : plein 35:1, cheval 17:1, transversale 11:1, carré 8:1, douzaine/colonne 2:1, rouge/noir, pair/impair, manque/passe 1:1 ; gains calculés et jetons crédités par `settleRoulette`, historique des tirages de la session (`history`, `lastResult`) visible de tous. `useTimeBank` refusé.
- **Table 3D et interface** : `OnlineRouletteScene.ts` (décor `buildRoom`/`buildCharacters` réutilisé, suspension du plafond masquée en vue du dessus, tapis `createRouletteMatTexture`, roue `createRouletteWheelTexture`, bille et jetons InstancedMesh colorés par siège, étiquettes pseudo + total) ; `Roulette3DTable.tsx` (tapis cliquable, modes Plein/Cheval/Transversale/Carré, jetons 5/10/20/50/100 JT, compte à rebours, annonce croupier, historique, résultat, « Lancer la bille maintenant », « Rejouer », « Quitter la table », voix `audio.announceDealer(lang)`), styles `src/styles/lot25.css`. Spectateur `?watch=CODE` : bandeau spectateur, voit la bille, les mises et l’historique, aucun jeton d’action. Barre et libellés FR + EN.
- **Traductions restantes EN** : `casinoEvents.ts` (`nameEn`/`summaryEn` : Flash Challenge, Jackpot Hour, Happy Hour ; `titleEn`/`descriptionEn` des 4 Défis éclair), `grandSoir.ts` / `GrandSoirBanner` (« THE GRAND SOIR · TONIGHT FROM 8 PM · double prizes, jackpot ×2, Hold’em exhibition table »), `casinoEventsStore`, `profileStore`, `slotStore`, `game/store`, `SeatOverlay`, `SlotGame` ; enseigne 3D `HallLiveMarquee` (`p32Decor.ts`) : « EN DIRECT · LAS VEGAS » en FR, « LIVE · LAS VEGAS » en EN, redessinée au changement de langue (aucune texture source « LIVE · LAS VEGAS » n’existait dans le dépôt/GLB).
- **Panneau AUDIO** : `AudioSettings` gagne `tables` (0.7) et `voice` (0.7) ; `AudioEngine` : bus `tablesGain` / `voiceGain`, `announceDealer(text, lang)`, `testChannel(channel, lang)` ; `src/audio/mix.ts` (`onAudioMixChange`, `currentChannelGain`) ; `src/ui/AudioPanel.tsx` (curseurs `audio-slider-master/music/ambience/tables/voice/effects`, boutons de test `audio-test-*`, retour `audio-test-status`, muet global `audio-mute`, volumes mémorisés sur l’appareil) ; `src/net/p2p/sfx.ts` applique le mix global et le canal `tables` (muet inclus) et reconnaît `'roulette'` pour l’ambiance.
- **Fichiers** : `src/net/p2p/{hostEngine,types,protocol,tableOptions,sfx}.ts`, `src/net/onlineStore.ts`, `src/three/online/OnlineRouletteScene.ts`, `src/ui/online/{Roulette3DTable,OnlineTable,OnlineLobby}.tsx`, `src/styles/lot25.css`, `src/audio/{settings,AudioEngine,audioStore,index,mix}.ts`, `src/ui/AudioPanel.tsx`, `src/events/casinoEvents.ts`, `src/events/casinoEventsStore.ts`, `src/games/phase29/grandSoir.ts`, `src/ui/phase29/GrandSoirBanner.tsx`, `src/three/scenes/rooms/p32Decor.ts`, `src/progression/profileStore.ts`, `src/slots/slotStore.ts`, `src/game/store.ts`, `src/ui/seat/SeatOverlay.tsx`, `src/ui/slot/SlotGame.tsx`, `src/ui/PauseMenu.tsx`, `src/main.tsx`.

### Tests

- `src/net/__tests__/lot25.test.ts` (11 tests) : gains par type de mise (37 cases, 0 inclus), numéro tiré et historique, tours de mise synchronisés (hôte + invité + bots), annulation/effacement, options timer/annonce, `table:replay`, refus de la banque de temps, spectateur.
- `src/audio/__tests__/lot25Audio.test.tsx` (7 tests) : curseurs séparés, persistance, muet global, test par catégorie, mix des tables.
- `src/events/__tests__/lot25I18n.test.ts` (4 tests) : noms/résumés d’événements EN, Défis éclair EN, bandeau Grand Soir EN, enseigne 3D FR/EN.
- `npx tsc -b` : 0 erreur. `npx vitest run` : 111 fichiers, 1134 tests verts. `npm run build` : vert.

### Vérifications sur le déployé

Version `my22vs9g-ec614g` (`builtAt 2026-12-24T21:33:04.596Z`) puis correctif de cadrage 3D (suspension masquée) ; `https://aless-m28.github.io/Gamble/?v=lot25c` :

- **Roulette entre amis (salle `KAXF7P`, hôte + 1 bot + invité `?join=KAXF7P` + 1 spectateur `?watch=KAXF7P`)** : salon FR « Roulette », options « Temps de mise 15 s » et « Le croupier annonce les mises » ; table 3D avec roue, tapis, bille, jetons et étiquettes « Joueur · 20 JT », « Comtesse Vera · 60 JT » ; mises hôte (Rouge 10 + Plein 7 10) et invité (Noir 10) synchronisées des deux côtés (« Ta mise : 20 JT · Jetons : 480 JT »), annonce croupier « Joueur — 20 JT : Rouge (10 JT), Plein 7 (10 JT) · Comtesse Vera — 60 JT : Passe (19-36) (50 JT), Plein 14 (10 JT) » ; compte à rebours puis bille, résultat « Numéro sorti : 34 Rouge », historique « 34 21 22 21 9 28 » identique sur l’hôte, l’invité et le spectateur ; solde après gain Rouge de l’hôte 480 → 500 JT. Spectateur : bandeau « 👀 Spectateur : tu regardes la roulette sans siège ni jetons… », « 👀 1 spectateur » des deux côtés, aucun bouton de mise ni « Lancer la bille ». Captures : `shots/lot25-roulette-betting-1024x768.png`, `shots/lot25-roulette-result-1024x768.png`, `shots/lot25-roulette-guest-1024x768.png`, `shots/lot25-roulette-watch-1024x768.png`, `shots/lot25-roulette-390x844.png`, `shots/lot25-roulette-844x390.png`.
- **Tailles d’écran** : table roulette sans scroll de page à 1024×768, 390×844 et 844×390 (`scrollHeight = innerHeight`, `scrollWidth = innerWidth`).
- **Panneau Audio** : dans le menu pause, 6 curseurs (général 60 %, musique 35 %, ambiance 45 %, effets des tables 70 %, voix/croupier 70 %, effets casino 60 %), test par catégorie « 🔊 Test joué : carte distribuée, jeton, bille de roulette. » / « 🔊 Test joué : annonce du croupier. » / « 🔊 Test joué : musique d’ambiance. », curseur tables réglé à 40 % mémorisé (`royale-casino:v2:audio`), muet global → « 🔇 Son coupé ou volume à zéro : remonte le curseur ou réactive le son. », puis son réactivé. Capture : `shots/lot25-audio-panel-1024x768.png`.
- **Hall en EN** : « MAIN HALL », « Rank 3 », « Next live tournament », « Jackpot Hour », « THE GRAND SOIR · TONIGHT FROM 8 PM », menu principal « Bank / Rooms / Daily / Play with friends · practice » ; plus aucun texte FR listé dans le menu. Captures : `shots/lot25-hall-fr-1024x768.png`, `shots/lot25-hall-en-1024x768.png`, `shots/lot25-events-en.png`.
- **Non vérifiable dans le navigateur cloud** : rendu sonore réel à l’oreille (seuls les retours de test sont vérifiés), voix SpeechSynthesis réelle, vraie coupure WebRTC, essai sur deux vrais ordinateurs ; restes non traduits signalés : enseignes 3D des salles (`ROOM_SIGN`), textes du bar `SeatOverlay` hors ligne Happy Hour, libellés du tapis 3D « MANQUE / PASSE / PAIR / IMPAIR / ROUGE / NOIR ».

## 27. Lot 26 — jeu sur téléphone : mise en couche 3D, ergonomie tactile, paliers responsive et qualité automatique

### Ajouts et correctifs

- **Mise en couche définitive (canvas 3D sous l’interface)** : `.app { isolation: isolate }` et `.viewport { z-index: -1 }` dans `src/styles/base.css`, rappelés dans `src/styles/lot26.css` importé en dernier dans `src/main.tsx`. Le canvas reste sous toute l’interface quel que soit l’ordre du DOM ou le chargement (bug `?table=poker` sur téléphone où bandeau et panneau « Choisissez votre partie » passaient derrière la scène 3D ; vérifié aussi sur roulette, blackjack, baccarat, craps, machines, Stud/Cercle et tables entre amis).
- **Accueil / menu (390×844, 360×800, 844×390)** : profil et portefeuille sur une deuxième rangée sous la marque, plus de chevauchement avec « LAS VEGAS · 24 SALLES À EXPLORER » ; bascule FR/EN en boutons 44×44 et marge droite réservée (102 px) ; scrollbar de page masquée ; paysage en deux colonnes (héros à gauche, salon à droite) sans débordement.
- **Salon « Entre amis · entraînement »** : croix de fermeture descendue sous la bascule FR/EN (plus de recouvrement), boutons Poker / Blackjack / Roulette sur trois colonnes égales, tous boutons et champs à 44 px minimum (champs en 16 px, pas de zoom iOS), pastilles de tapis et contrôles de siège élargis.
- **Tables solo 2D (poker, blackjack, baccarat, craps, roulette)** : en-tête compact avec titre protégé de la bascule FR/EN, fond opaque (fini le hall 3D qui transparaît), compagnons masqués, tapis qui défile à l’intérieur pendant que le dock de mise reste visible en bas (blackjack, baccarat, roulette) ou que la table défile sans chevauchement (craps), jetons et boutons de zone à 44 px, grille de roulette défilante horizontalement, panneau d’accueil poker opaque.
- **Machines à sous 2D** : en-tête en grille (titre sur deux lignes à gauche, bascule FR/EN réservée à droite, jackpot retiré sur petit écran), boutons du haut à 44 px, aucun débordement.
- **Tables entre amis sur téléphone** : HUD 3D et dock de mise à 44 px (Vue au siège / Sièges, Se coucher, Suivre, Tapis, Relancer, Banque de temps), champs en 16 px, boutons d’action de l’en-tête à 44 px, code de salle et lien spectateur lisibles.
- **Qualité automatique téléphone** : `detectDefaultQualityFor(caps)` (petit écran ≤ 500 px de petit côté ou largeur < 700, mode économie de données → `low` ; tactile puissant grand écran → `medium`), `cappedPixelRatio(dpr, low, w, h)` plafonne la résolution (0,85 en faible / petit écran, 1,5 sinon) ; utilisé par `OnlinePokerScene`, `OnlineBlackjackScene`, `OnlineRouletteScene` et `BonusStage`, sans changement pour le bureau. HUD allégé : flous d’arrière-plan désactivés sur petit écran, scrollbars masquées, pas de zoom involontaire (`touch-action: manipulation`, champs 16 px, safe-area sur tous les bords).
- **Fichiers** : `src/styles/lot26.css` (nouveau), `src/styles/base.css`, `src/main.tsx`, `src/config/settings.ts`, `src/three/online/OnlineBlackjackScene.ts`, `OnlinePokerScene.ts`, `OnlineRouletteScene.ts`, `src/three/BonusStage.tsx`, `src/ui/__tests__/lot26.test.ts` (nouveau, 12 tests : mise en couche, paliers responsive/tactile, qualité auto et plafond de résolution).

### Tests

- `src/ui/__tests__/lot26.test.ts` (12 tests) : isolation `.app` / `.viewport` négatif et ordre d’import de `lot26.css` après `lot25.css` ; `.table:not(.table--3d)` opaque et défilement interne ; boutons 44 px, champs 16 px, safe-area, `touch-action: manipulation` ; accueil et salon sans chevauchement (marge bascule, croix sous la bascule, 3 colonnes égales) ; machines 2D ; `detectDefaultQualityFor` (téléphone, économie de données, tactile puissant) et `cappedPixelRatio`.
- `npx tsc -b` : 0 erreur. `npx vitest run` : 112 fichiers, 1146 tests verts. `npm run build` : vert (avertissement bénin `[INEFFECTIVE_DYNAMIC_IMPORT] src/net/onlineStore.ts`).

### Vérifications sur le déployé

Version `my262m3t-wb4k1t` (`builtAt 2026-12-24T23:02:22.152Z`), `https://aless-m28.github.io/Gamble/?v=l26…` :

- **Accueil / menu** : 390×844, 360×800 et 844×390 sans scroll de page (`scrollWidth = innerWidth`, `scrollHeight = innerHeight`), aucun bouton hors écran, marque et pastilles profil/portefeuille sans chevauchement, bascule FR/EN 2 × 44 px, paysage en deux colonnes. Captures `shots/lot26-menu-390x844.png`, `-360x800.png`, `-844x390.png`, `lot26-hall-390x844.png`.
- **Salon entre amis** : croix à `y = 65` sous la bascule (`y ≤ 52`), aucun recouvrement, Poker / Blackjack / Roulette en 3 × 95 px sur une ligne, boutons 44 px. Captures `lot26-lobby-390x844.png`, `lot26-online-room-390x844.png`.
- **Tables solo** : `?table=poker&view=3d` montre le bandeau, les actions et « Choisissez votre partie » (Cash game / Sit & Go / S’asseoir et distribuer) au-dessus de la scène ; `?table=roulette`, `blackjack`, `baccarat`, `craps`, `?slot=1` en 2D : fond opaque, en-tête sans recouvrement par la bascule, tapis défilant, dock de mise visible, boutons 44 px. Captures `lot26-poker-3d-390x844.png`, `lot26-roulette-390x844.png`, `-blackjack`, `-baccarat`, `-craps`, `-slot`.
- **Entre amis de bout en bout (390×844)** : création de salle (code court, options, tapis), lancement avec 1 bot, main de poker avec boutons Se coucher / Suivre / Tapis / Banque de temps à 44 px, lien `?join=CODE` testé (ouvre le salon puis la table ; le second onglet sans siège voit le bouton « Réessayer » et « Annuler »). Chat/emotes : boutons ≥ 44 px par CSS, non rejoués en capture. Captures `lot26-online-poker-390x844.png`, `lot26-online-table-390x844.png`, `lot26-online-join-390x844.png`.
- **Panneaux** : profil, décorations, réglages et salles & jeux s’ouvrent en plein écran mobile avec contenu défilant, boutons 44 px, fermeture accessible ; sur le profil, la bascule FR/EN recouvre le nom du joueur dans le bandeau (titre non cliquable, pas bloquant). Captures `lot26-panel-profil-390x844.png`, `-decorations`, `-reglages`, `-salles`.
- **Tests de page** : `scrollHeight = innerHeight` et `scrollWidth = innerWidth` sur accueil, salon et tables solo ; aucun bouton cliquable hors écran (hors grilles à défilement interne).

### Restes connus sur téléphone

- **Le Stud / Le Cercle** : non ouverts dans le navigateur cloud (accès par hotspot 3D du hall) ; leurs overlays héritent des modales `p34`/`p35` déjà responsive et de la mise en couche corrigée, mais non vérifiés visuellement au téléphone.
- **Panneaux secondaires** : banque, boutique, missions, classements, succès, tournois, carrière, soirées, bar, lagon et audio non rouverts un par un en 390×844 ; ils partagent les mêmes modales plein écran et la règle générique 44 px / 16 px de `lot26.css`.
- **Poker entre amis** : le second onglet `?join=CODE` a été testé sur un même navigateur (même stockage), il a affiché l’écran de reprise « Réessayer » (l’hôte était dans un autre onglet cloud) ; un essai sur deux vrais téléphones reste à faire.
- **Lobby pages longues** : le salon et le menu défilent intérieurement (normal sur 390×844) ; la page elle-même ne défile pas.

## 28. Lot 27 — finitions téléphone : HUD en salle, Stud/Cercle, panneaux, sièges, perf

### Ajouts et correctifs

- **Nouveau fichier `src/styles/lot27.css`**, importé après `lot26.css` dans `src/main.tsx` :
  - **HUD en salle (≤ 560 px, portrait)** : la pastille de pièce ne passe plus sous la bascule FR/EN fixe (`.hud__topleft` borné à `calc(100% - 100px)`, marque décorative masquée sur téléphone, pièce seule sur sa ligne) ; « Plan / Voyage rapide » descend à `9.3rem` ; le bandeau des Soirées du Cercle passe à `12.6rem` et le bandeau du Grand Soir à `19rem`, ce qui supprime les trois chevauchements mesurés en 390×844 (pièce/toggle, Voyage rapide/bandeau, bandeau/Grand Soir).
  - **Stud et Cercle en fenêtre 2D (≤ 700 px)** : la carte commence sous la bascule FR/EN (`padding-top: 60px + safe-top`), reste dans l’écran (`max-height: 100%`, défilement interne), le titre n’est plus écrasé sur trois lignes, le paragraphe de règles long est masqué (les règles restent dans « ? Aide »), les boutons d’action font 44–46 px, les cartes 40×54 px, les mains sont compactées et **la barre d’action principale est collée en bas** (`.p19-actions:last-of-type { position: sticky }`). En paysage bas, la zone des mains passe en deux colonnes.
  - **Profil / missions / classements / succès / portefeuille / boutique** : `progression.css` forçait `padding: 0 !important`, ce qui annulait la marge du haut de `lot26.css` ; `lot27.css` rétablit `padding-top: 60px + safe-top !important`, passe l’en-tête en deux lignes (titre du joueur pleine largeur, `overflow-wrap: anywhere`), place la croix de fermeture à droite en 44×44 px. Vérifié sur le déployé : le titre « JOUEUR » et l’en-tête ne croisent plus la bascule FR/EN.
  - **Réglages & aide** : le bouton « Fermer » collant ne recouvre plus le contenu (`.polish-panel { padding-bottom: 84px }`, pied remonté dans cette marge).
  - **Bar et Lagon** : le panneau de siège est ancré en bas (`0.6rem + safe-bottom`), large de `100vw - 1rem`, défilable si besoin, carte des boissons sur 2 colonnes, boissons 48 px et boutons 46 px.
  - **Entre amis** : liste du chat ramenée à 132 px sur téléphone pour ne pas pousser les mises hors écran, émotes et champ de saisie conservés à 44 px.
- **Stud / Cercle — plus de résultat en double** : dans `StudTableOverlay.tsx` et `CercleTableOverlay.tsx`, la notice transitoire (`p34-notice`) n’est plus rendue à l’étape `result` (le bandeau de résultat contient déjà le gain, le retour et les paiements).
- **Tests** : `src/ui/__tests__/lot27.test.ts` (10 tests) — import de `lot27.css` après `lot26.css`, HUD sans chevauchement (pièce/toggle, Voyage rapide/bandeau, Grand Soir), carte Stud/Cercle sous la bascule + défilement + action collante + cibles 44 px, absence de doublon de résultat dans les deux overlays, en-tête de progression et fermeture 44 px, marge du panneau Réglages, panneau de siège défilable et boissons 48 px.
- **Fichiers** : `src/styles/lot27.css`, `src/main.tsx`, `src/ui/stud/StudTableOverlay.tsx`, `src/ui/cercle/CercleTableOverlay.tsx`, `src/ui/__tests__/lot27.test.ts`, `docs/PHASE47.md`.

### Vérifications

- `npx tsc -b` : 0 erreur. `npx vitest run src/ui/__tests__/lot26.test.ts src/ui/__tests__/lot27.test.ts` : 22 tests verts. `npm run build` : vert (`index-cvSDXcef.css`).
- **Le Stud — Let It Ride joué au doigt en 390×844 sur le déployé** (voyage rapide → Le Stud → déplacement tactile jusqu’au prompt « Jouer au Let It Ride », interaction) : mise par défaut 50 RC × 3, « Distribuer la main », « Garder la mise 2 » (carte du croupier retournée), « Garder la mise 3 », résultat « Paire de valets · Main payée ×1 : +150 RC nets (retour 300 RC) », solde 9 850 → 10 150 RC, bouton « Main suivante ». Captures avant : `shots/lot27-before-stud-open-390x844.png`, `-decision`, `-decision2`, `-result`.
- **HUD en salle (après)**, mesures DOM en 390×844 : pièce `[111,30,274,57]` vs bascule `[286,6,384,58]` → aucun recouvrement ; Voyage rapide `[10,114,219,160]` vs bandeau `[98,202,293,261]` → aucun ; bandeau vs Grand Soir `[98,304,293,368]` → aucun. Capture `shots/lot27-after-hud-hall-390x844.png`.
- **Profil et Réglages (après)** en 390×844 : en-tête `[9,82,381,192]`, titre `[21,108,369,129]`, bascule `[286,6,384,58]` → aucun recouvrement ; croix `44×44` à `[325,137]` ; panneau Réglages défile (`1046/774`), « Fermer » à `[772,816]`, marge basse 84 px. Captures `shots/lot27-after-panel-profil-390x844.png`, `lot27-after-panel-reglages-390x844.png`.
- **Panneaux ouverts avant correctif en 390×844** (captures `shots/lot27-before-panel-*`) : banque, profil, portefeuille, missions, classements, succès, boutique, décorations, carrière, ligue, son, événements, tournoi en direct — tous s’ouvrent en plein écran mobile, contenu défilant, boutons ≥ 44 px ; aucun débordement horizontal mesuré (`scrollWidth = 390`).
- **Performance mobile (`?perf=1&touch=1`, 390×844, déployé avant lot 27)** : panneau « PERF · Faible (auto) » → la qualité faible automatique se déclenche bien sur petit écran ; canvas 312×675 pour 390×844 (DPR plafonné) ; hall : 23 draw calls, 27 482 triangles au repos (relevé par salle : 97 calls / 90 951 triangles / 51 maillages) ; FPS non significatif dans le navigateur cloud (2–3 FPS, rendu logiciel, pics de chargement) — à confirmer sur un vrai téléphone. Captures `shots/lot27-before-perf-menu-390x844.png`, `shots/lot27-before-perf-hall-390x844.png`.
- **Version déployée** : `my2ati34-qv5vvb` (`builtAt 2026-12-25T01:15:14.995Z`), `main` = `d0f124aeaf914b4d8ee472b14be5f3eeae7ab241`, CSS déployé `assets/index-cvSDXcef.css` (sha256 identique au build local).

### Restes connus sur téléphone

- **Le Cercle** (Caribbean Stud / Casino War) : le trajet tactile jusqu’aux deux tables n’a pas été refait après déploiement ; l’overlay partage les mêmes règles CSS que Le Stud (vérifiées sur Let It Ride), mais aucune main du Cercle n’a été jouée au doigt dans ce lot.
- **Three Card Poker** : non rouvert spécifiquement après correctif ; même overlay et même docker que Let It Ride.
- **Bar et Lagon** : le panneau de siège et la carte des boissons ont été ajustés par CSS (2 colonnes, 48 px, défilement), mais l’achat d’une boisson et le transat n’ont pas été rejoués au doigt dans le navigateur cloud pendant ce lot.
- **Entre amis** : le flux complet chat/émotes/Relancer/Banque de temps/?join=CODE n’a pas été rejoué après lot 27 (lot 26 l’avait testé avec un second onglet sur le même navigateur) ; seules les retouches CSS mobiles du chat/émotes sont nouvelles.
- **Paysage 844×390 sur Stud/Cercle** : règle CSS ajoutée (carte sous la bascule, mains en 2 colonnes), non capturée sur le déployé.
- **Qualité faible** : confirmée « Faible (auto) » en 390×844 ; la fluidité réelle (FPS) reste à juger sur un téléphone physique, le navigateur cloud mesurant 2–3 FPS en rendu logiciel.


## 29. Lot 28 — mobile : parties réelles au doigt (Cercle, Stud, bar, Lagon, entre amis), paysage, panneaux, tests complets

### Ajouts et correctifs

- **Nouveau `src/styles/lot28.css`**, importé après `lot27.css` dans `src/main.tsx` (deux itérations déployées) :
  - **Tables entre amis ≤ 900 px — en-tête** : les 5 actions (« Copier le lien », « Partager le code », « Stats en direct », « Réglages de table », « Quitter la table ») ne sont plus tassées sur une seule ligne (`flex-wrap: nowrap` dans `poker3d.css`) ; elles passent sur deux colonnes (`flex: 1 1 calc(50% - 3px)`, `min-height: 40px`, texte sur plusieurs lignes). Avant : libellés qui se chevauchaient et « Quitter la table » coupé au bord droit.
  - **Tables entre amis en portrait (≤ 900 px et hauteur ≥ 521 px) — chat et émotes** : `poker3d.css` masquait `.online-table__side` (chat + joueurs) sous 900 px, ce qui rendait le chat inutilisable au téléphone. `lot28.css` le rétablit sous la table et rend la table défilante (`.online-table` en `overflow-y: auto`, carte en `height: auto` / `min-height: 100dvh` / `overflow: visible`, jeu et dock en `flex: none`, scène 3D à hauteur fixe `min(44vh, 275px)` en poker et `min(46vh, 290px)` en blackjack). Sans cela, la carte à hauteur figée `100dvh` écrasait la scène 3D (hauteur 0) et superposait le dock au chat (constaté sur le premier déploiement). Chat : liste 132 px, « Messages rapides » / émotes visibles, champ 46 px / 16 px, bouton « Envoyer » 46 px.
  - **Paysage bas (≤ 900 px et hauteur ≤ 520 px)** : le panneau latéral reste masqué comme avant (non modifié).
- **`src/ui/__tests__/lot28.test.ts`** (nouveau, 5 tests) : ordre d'import, en-tête deux colonnes, chat visible (poker et blackjack), défilement portrait et hauteurs de scène, cibles tactiles du chat.

### Vérifications sur le déployé (390×844 sauf mention)

- **Le Cercle — Caribbean Stud** (joué sur `my2ati34-qv5vvb` avant le correctif CSS, puis « Abandon » rejoué sur `my2dhcp9-fivokf`) : trajet tactile réel (joystick + zone de regard + `.touch__interact`) jusqu'à la table en 23–24 pas ; prompt « Jouer au Caribbean Stud Poker » ; overlay 2D : mise +25 (Mise totale 50 RC), Distribuer, décision avec 5 cartes et croupier visible, Relancer 2× (100 RC) → résultat « Main perdue : -150 RC nets », Ante -50 / Relance -100, « Manche suivante » à `[19,575,371,627]` dans l'écran, carte 576/576, aucun doublon de notice. Autre main : Abandon → « Abandon : Ante perdu (-50 RC) », « Relance : non jouée », « Manche suivante » à `[19,575,371,627]`, puis retour à la mise (Ante et Distribuer présents). Captures `shots/lot28-cercle-caribbean-{prompt,betting,decision,result,result-bottom}-390x844.png` et `lot28-after-cercle-caribbean-fold-390x844.png`.
- **Le Cercle — Casino War** : trajet tactile (look +44, 24–25 pas) ; prompt « Jouer au Casino War » ; mise 50 RC (25 mise + 25 pari d'égalité), Distribuer → une carte chacun (4♦ contre 9♥), résultat immédiat lisible « Manche perdue : -50 RC nets sur la mise principale », « Manche suivante » dans l'écran. Pas d'égalité ce jour-là, donc pas de bataille. Captures `lot28-cercle-war-{prompt,betting,stage}-390x844.png` (le résultat est dans `stage` ; l'écran final n'a pas été capturé séparément avant la coupure du script).
- **Le Stud — Three Card Poker** : trajet tactile (look +61, 24 pas) ; prompt ; overlay 2D 390×844 : Ante +25 et Pair Plus +25 (Mise totale 75 RC), Distribuer, décision (5♣ K♦ Q♠ / croupier caché), Jouer (Play = 50 RC) → « Main gagnée : +75 RC nets », Ante ✅ +50, Pair Plus ❌ -25, « Main suivante » à `[19,534,371,586]`, carte 535/535, aucun doublon. Captures `lot28-stud-threecard-{betting,bets,decision,result}-390x844.png`.
- **Bar Le Royale** : trajet tactile (look -129, 10 pas) ; prompt « 🍸 S’asseoir au bar » ; panneau de siège `[8,399,382,834]` (434/434) : 5 boissons sur 2 colonnes (171×80 px), « Discuter avec le barman », « Se lever · Échap » visibles ; achat du Cocktail Royal : solde 10 000 → 9 975 RC, message du barman, boisson active, XP +25 % / 5:00. Captures `lot28-bar-{prompt,seat-before,seat-after}-390x844.png`.
- **Le Lagon** : trajet tactile (look +161, 3 pas) ; prompt « 🛋️ S’allonger sur le transat » ; panneau `[8,658,382,834]` (174/174) « transat 2/4 », « Changer de transat » → transat 3/4, « Se relever · Échap » visible. Captures `lot28-lagon-{prompt,seat,after-change}-390x844.png`.
- **Entre amis sur le déployé final `my2dhcp9-fivokf` (`assets/index-Ci7Je2UQ.css`)** : salon → « Créer la salle » (Poker, code court `DRU2Y8`) → « Lancer la partie (+2 bots) ». Mesures 390×844 : scène `[11,274,379,549]`, dock `[11,589,379,820]`, panneau latéral `[11,834,379,1154]`, aucun chevauchement, table défilante `1188/844`. Chat au doigt : « Salut les amis ! » envoyé et affiché ; « Messages rapides » ouvre 12 émotes ; émote 😮 envoyée et affichée (« Joueur 😮 »). Au tour du joueur : Parole, Banque de temps 30 s → minuteur 47 s, bouton consommé (une fois par session), Relancer à 100 JT → « En attente de la prochaine action… ». Second onglet `?join=DRU2Y8` : la table s'ouvre sur le bon code (`DRU2Y8`), le chat est visible (`display: block`), émote 😭 envoyée et affichée. Limite : le second onglet est arrivé en cours de main et a joué en spectateur ; il n'a pas relancé de main. Captures `lot28-friends-*` (avant : `lot28-friends-table-390x844.png`, `lot28-friends-actions-390x844.png`, `lot28-friends-guest-join-390x844.png` ; après : `lot28-after-friends-{room,table-top,chat,emotes,chat-emotes,turn,raise,guest-join,guest-chat}-390x844.png`).
- **Paysage 844×390** : `Le Stud` et `Le Cercle` capturés au déployé (HUD : bascule `[744,3,840,53]`, Voyage rapide `[9,67,223,111]`, jackpot et Grand Soir dans l'écran, joystick `[22,256,134,368]`, aucun scroll `844/390`), plus le menu. Overlay 2D du Cercle en paysage : le prompt a été atteint (17 pas) mais l'ouverture de l'overlay n'a pas été confirmée avant la coupure du script (capture non obtenue) — la règle paysage de `lot27.css` reste donc non vérifiée. Captures `lot28-landscape-{stud,cercle,menu}-844x390.png`.
- **Panneaux 390×844** : avant (`shots/lot28-before-<panneau>-390x844.png`, `my2ati34-qv5vvb`) et après (`shots/lot28-after-<panneau>-390x844.png`, `my2dhcp9-fivokf`) pour banque, boutique (panneau `[16,25,374,819]`), décorations, missions, classements, succès, tournois (Tournoi en direct), carrière, soirées (Événements), audio : les 10 s'ouvrent, contenu défilant, `scrollWidth = 390`, aucun débordement horizontal. Restes cosmétiques : le bas de la modale Banque et le bas de Son sont coupés au repos (contenu défilant), et sur Carrière le pied collant (« Ouvrir la Ligue hebdomadaire / Ouvrir le plan du casino / Fermer ») recouvre les premières cartes de stats tant qu'on n'a pas défilé.
- **Version déployée finale** : `my2dhcp9-fivokf` (`builtAt 2026-12-25T02:29:46.975Z`), `main` = `0c3b5daae82584d509ebee671b42b36522e2b5c8`, CSS déployé `assets/index-Ci7Je2UQ.css` (sha256 `16235e40839f16fcd8de5de765288e80c47807816c7d5c22c7367c18f0ce7db5`, identique au build local), workflow `deploy.yml` vert. Déploiement intermédiaire : `my2d2wuq-sszlxo` (premier jet en-tête/chat), puis correction du défilement portrait. GD et The Last Call ne sont pas touchés ; FR et la bascule FR/EN sont conservées.

### Tests

- `npx tsc -b` : 0 erreur.
- `npx vitest run src/ui/__tests__/lot28.test.ts` : 5 tests verts.
- `npx vitest run` (suite complète, 114 fichiers) : 1161 tests verts.
- `npm run build` : vert (avertissement bénin `[INEFFECTIVE_DYNAMIC_IMPORT] src/net/onlineStore.ts`).

### Restes connus sur téléphone

- **Caribbean Stud — Relancer 2× et Abandon** : les deux mains ont été jouées sur deux versions déployées différentes (avant/après CSS lot28) ; aucun correctif lot28 ne touche l'overlay du Cercle.
- **Casino War** : aucune égalité rencontrée → « Bataille » et « Abandon » sur égalité non joués au doigt ; capture du résultat final manquante (texte lu, pas d'image dédiée).
- **Paysage Stud/Cercle (overlay 2D)** : non capturé après correctif ; les salles elles-mêmes sont propres en 844×390.
- **Entre amis — chat/émotes en paysage** : non testés (le panneau latéral y reste masqué comme avant).
- **Second onglet `?join=CODE`** : entre en spectateur si la main a déjà commencé et que les sièges sont pris ; il faut attendre la main suivante pour jouer. Pas de test sur deux vrais téléphones.
- **Panneaux** : bas de Banque/Audio coupé au repos et pied collant de Carrière qui recouvre les stats au repos (défilement nécessaire) ; pas de correctif CSS dédié au lot 28 pour ces trois points.
- **Confort du trajet tactile** : pour atteindre les tables du Cercle et du Stud, il faut ~24 pas de joystick depuis le spawn (trajet non guidé) ; cela fonctionne mais reste long sur un vrai téléphone.
- **Bar/Lagon/Stud/Cercle** ont été joués sur `my2ati34-qv5vvb` / `my2d2wuq-sszlxo` ; comme `lot28.css` ne cible que les tables entre amis, ces parcours ne sont pas affectés par le déploiement final, mais ils n'ont pas été rejoués sur `my2dhcp9-fivokf`.

## 30. Lot 29 — téléphone : paysage 844×390, chat en paysage, panneaux, trajet vers les tables, invité en cours de main

### Ajouts et correctifs

- **Nouveau `src/styles/lot29.css`**, importé après `lot28.css` dans `src/main.tsx` :
  - **Chat entre amis en paysage (≤ 900 px et hauteur ≤ 520 px)** : bouton `💬 Chat` dans l'en-tête (44 px) qui ouvre le panneau latéral en tiroir fixe (`p2p-mobile-open`, 380 × 378 max, défilement interne), avec bouton `Fermer le chat` (44 px). Champ message 46 px / 16 px, bouton Envoyer 76 × 46, boutons émotes et messages rapides 44 × 44 (`.online-emote`, `.online-chip`). Les 6 actions d'en-tête passent sur deux rangées de 3, chacune ≥ 44 px.
  - **Panneaux téléphone** : Banque bornée à `100dvh - 26px` avec défilement interne et barre d'actions (Emprunter / Rembourser / Fermer) collante en bas ; fenêtres `slot-modal` (Son) bornées et bouton Fermer collant ; Carrière : le pied n'est plus collant sur mobile (`position: static`), il reprend sa place sous les stats et le corps `.p20-body` défile jusqu'au bas.
  - **Cibles tactiles ≥ 44 px** : boutons de fermeture, onglets de progression, boutons du panneau du menu, boutons de test audio (44 px, grille 22 / 1fr / 46 / 46).
  - **Paysage** : cartes de progression et Carrière avec `padding-top: 54px !important` pour dégager la bascule FR/EN ; panneaux `.slot-modal` et Réglages & aide bornés à `100dvh` avec actions collantes ; accueil `.p46-menu` en `height: 100dvh; overflow-y: hidden` et panneau `.p46-panel` défilant en interne.
- **Trajet tactile Stud / Cercle** : nouveau bouton HUD « Aller à la table » (`hud__table-travel`, 44 px) visible dans Le Stud (« Aller à Three Card Poker », « Aller à Let It Ride ») et Le Cercle (« Aller à Caribbean Stud Poker », « Aller à Casino War »). `Game.teleportToTable(tableId)` place le joueur 2,4 m devant la table, regard vers elle (prompt immédiat, 0 pas de joystick). Les spawns de salle restent inchangés (invariant « près de la porte » des tests).
- **Invité `?join=CODE` en cours de main** : `TableState.nextHandInMs` (décompte host : échéance réelle en `handover`, sinon temps restant du tour en cours) + bandeau `p2p-next-hand-banner` / `p2p-next-hand-countdown` dans `Poker3DTable` : « ⏳ La main est en cours : tu prends ton siège (Siège N) à la main suivante. » puis « Prochaine main dans X s » quand la main se termine, « Main en cours · prochaine étape dans X s » pendant la main. À la main suivante, `startNextPokerHand` applique `applyPendingSeatChanges` puis distribue avec `activePokerSeats()` : l'invité déjà assis (siège libre attribué par `joinOrReconnect`) reçoit ses cartes et ses boutons sans recharger.
- **Tests** : `src/ui/__tests__/lot29.test.ts` (6 tests) : import CSS, tiroir chat paysage, panneaux Banque/Son/Carrière, bouton Aller à la table + `teleportToTable`, `nextHandInMs` host → UI, accueil paysage.

### Vérifications réelles (navigateur cloud, déployé)

- **Déployé final** : version `my2f31ra-xvphb4` (`builtAt 2026-12-25T03:14:39.065Z`), `main` = `55d8194f2633dc1d4af379b6206ac5ab90d8ecbd`, CSS `assets/index-CXjeyiZo.css` (sha256 `7b3485919fba360cf05141607f42d01a153c2519700f12061a56e25e46f62e10`, identique au build local).
- **Le Cercle — Caribbean Stud, paysage 844×390, déployé final** : Le Cercle via voyage rapide → « Aller à Caribbean Stud Poker » → prompt immédiat → interaction → overlay 3D (capture `lot29-landscape-cercle-overlay-3d-844x390.png`) → « Vue 2D » → overlay 2D (capture `lot29-landscape-cercle-overlay-2d-844x390.png`) : carte `[8,52,836,382]`, `scrollHeight = 328 = clientHeight`, page `390/390`, aucun bouton hors écran. Main jouée : Ante 25 + Relance 100, croupier non qualifié (As haut), « Main gagnante : Vous · Main gagnée : +50 RC nets · Retour : 200 RC », bouton « Main suivante » présent ; capture `lot29-cercle-caribbean-result-844x390.png`. **Écart mesuré** : dans cet overlay 2D en paysage, les boutons font 38 px de haut (< 44 px) ; non corrigé.
- **Le Stud — Three Card Poker, portrait 390×844, déployé final** : boutons « Aller à Three Card Poker » (195 × 44) et « Aller à Let It Ride » (163 × 44) visibles à l'entrée ; clic → prompt immédiat (captures `lot29-portrait-stud-door-390x844.png`, `lot29-portrait-stud-table-390x844.png`) → interaction → overlay → Vue 2D (`stud2-ante`, `stud2-pairplus`, `stud2-deal`) ; Ante 50 + Pair Plus 25, Play 50 : « Main perdue : -125 RC nets · Retour : 0 RC · Ante -50 RC · Pair Plus -25 RC », bouton `stud2-next` présent ; captures `lot29-stud-threecard-bets-390x844.png`, `lot29-stud-threecard-result-390x844.png`.
- **Bar Le Royale, portrait 390×844, déployé final** : voyage rapide → Bar, 12 pas de joystick, prompt « 🍸 S'asseoir au bar », interaction → panneau de siège (`seat-overlay`, 5 boissons 171 × 80) ; achat Cocktail Royal : solde 10 000 → 9 975 RC, message « Le barman sert votre Cocktail Royal : ambiance +1, XP de carrière +25 % pendant 5 min » ; captures `lot29-bar-seat-390x844.png`, `lot29-bar-drink-390x844.png`.
- **Le Lagon, portrait 390×844, déployé final** : voyage rapide → Lagon, 4 pas, prompt « 🛋️ S'allonger sur le transat », interaction → « Le Lagon · transat 2/4 » puis « Changer de transat » → « Le Lagon · transat 3/4 » ; captures `lot29-lagon-transat-390x844.png`, `lot29-lagon-transat-change-390x844.png`.
- **Chat et émotes entre amis en paysage 844×390** (salle `PZMHB7`, vérifié sur `my2etr39-pay4ir`, CSS tiroir inchangé depuis) : `💬 Chat` 275 × 44 ; tiroir ouvert `[458,6,838,384]` (380 × 378), `display: flex`, aucun débordement (`scrollWidth 378 = clientWidth`, `scrollHeight 376 = clientHeight`), champ 276 × 46, Envoyer 76 × 46, Fermer 136 × 44, émote 44 × 44 ; message « Salut paysage ! » et émote 😀 envoyés et affichés (`p2p-chat-latest` = « Joueur 😀 ») ; page `390/390`. Capture `lot29-landscape-chat-drawer-844x390.png`.
- **Invité `?join=PZMHB7` en cours de main** (vérifié sur `my2effrk-nthbfp` / `my2etr39-pay4ir`) : arrivée pendant la main → bandeau « ⏳ La main est en cours : tu prends ton siège (Siège 3) à la main suivante. » avec décompte « Main en cours · prochaine étape dans 3 s » puis « Prochaine main dans 4 s » (capture `lot29-join-midhand-banner-390x844.png`) ; à la main suivante, sans recharger : cartes distribuées et boutons « Se coucher / Suivre 325 JT / Tapis 1000 JT » (capture `lot29-join-next-hand-seated-390x844.png`). Aucun mécanisme de « réservation de siège par l'hôte » n'existe dans le code : l'invité reçoit le premier siège libre ; un changement de siège (`pendingSeat`) reste appliqué à la main suivante (couvert par lot21 et `applyPendingSeatChanges`).
- **Paysage 844×390 — accueil et panneaux (déployé final)** : accueil `.p46-menu` `scrollHeight 390 = innerHeight 390` ; 16 boutons d'actions du panneau « LE SALON » sont sous la ligne de flottaison (top 393 px) : le panneau défile en interne mais ces boutons ne sont pas visibles au repos en paysage — **reste à corriger**. Panneaux mesurés en paysage : Banque `[18,21,826,397]` (déborde de 7 px en bas), `overflow-y: auto`, `scrollHeight 696`, 7 boutons, 0 petit, 0 hors écran ; Boutique carte `[87,25,757,393]` (déborde de 3 px), contenu défilant, 26 boutons de 43 px ; Carrière carte `[12,29,832,389]`, corps défilant, pied dans le flux (à 7263 px dans le contenu), boutons 43 px ; Audio carte `[82,6,762,384]`, `scrollHeight 822 > 376`, actions collantes, boutons d'en-tête 34 px. Captures `lot29-landscape-{accueil,banque,boutique,carriere,audio}-844x390.png`. Les 10 panneaux n'ont pas tous été remesurés en paysage après le dernier correctif ; Missions/Classements/Décorations/Succès/Tournois/Soirées ont été capturés avant correctif (`lot29-landscape-*` du premier passage).
- **Panneaux portrait 390×844 (déployé final)** : Banque défile en interne (`sh 1135`, `ch 830`, carte `[9,26,381,846]` avant réduction à `100dvh - 26px`), carte 830 px ; Audio `sh 922`, `ch 830`, bouton Fermer collant, 5 boutons de test passés de 32 à 44 px ; Carrière : capture avant/après, pied rendu statique. Captures après : `lot29-after-{banque,banque-bas,boutique,carriere,carriere-bas,classements,decorations,missions,succes,tournois}-390x844.png`, `lot29-after-{soirees,audio,audio-bas}-390x844.png` (les captures Carrière/Son du dernier passage ont été prises avant l'ultime retouche de cible ; les mesures finales sont dans le texte ci-dessus). Les captures « avant » restent `shots/lot28-before-<panneau>-390x844.png`.
- **Casino War — égalité (Bataille et Abandon)** : **pas fait**. Aucune égalité rencontrée pendant les essais ; le code gère `stage === 'tie'` avec `cercle2-surrender` (moitié rendue) et `cercle2-war` (bataille + mise égale), mais le scénario n'a pas été joué sur le déployé final ; capture dédiée du résultat final Casino War non obtenue.
- **Table entre amis sur le déployé final** : **pas rejouée intégralement sur `my2f31ra-xvphb4`**. Création de salle `PZMHB7`, chat paysage, émotes, invité en cours de main et main suivante ont été vérifiés sur `my2effrk-nthbfp` / `my2etr39-pay4ir` (même code, CSS tiroir/table identique) ; aucune partie entre amis complète (création → main) n'a été relancée sur la dernière version.

### Tests et build

- `npx tsc -b` : 0 erreur. `npx vitest run src/ui/__tests__/lot29.test.ts` : 6 tests verts. `npx vitest run` : 1167 tests verts (115 fichiers) après le premier correctif (les 3 tests de spawns obsolètes ayant été corrigés par le retour aux spawns d'origine + bouton « Aller à la table »). `npm run build` : vert (`assets/index-CXjeyiZo.css`, sha256 `7b348591…`).
- `deploy.yml` : dispatché et vert sur `55d8194f2633dc1d4af379b6206ac5ab90d8ecbd` ; `version.json` = `my2f31ra-xvphb4`, `builtAt 2026-12-25T03:14:39.065Z`.

### Restes connus

- **Overlay 2D paysage** : boutons à 38 px (< 44 px) malgré « aucun bouton hors écran » ; `p34-sub` (règles) prend de la place.
- **Accueil paysage** : les 16 boutons du panneau « LE SALON » sont sous l'écran au repos (panneau défilant) ; pas de scroll de page mais pas « tout dans l'écran ».
- **Paysage panneaux** : Banque déborde de 7 px, Boutique de 3 px, plusieurs boutons à 43 px (Boutique, Carrière, onglets), en-tête Audio 34 px ; à harmoniser.
- **Casino War** : égalité Bataille/Abandon non testée, pas de capture de résultat final.
- **Entre amis sur le déployé final** : pas rejoué de bout en bout sur `my2f31ra-xvphb4`.
- **Réservation de siège par l'hôte** : pas de fonctionnalité existante ; seul le premier siège libre / changement de siège différé est garanti.

---

## Section 31 — Lot 30 : Casino War sur égalité, panneaux paysage 844×390, table entre amis sur le déployé final

Périmètre : fermer les trois trous du lot 29, sans toucher à GD ni à The Last Call, sans changement d'interface publique ni de budget de performance. Jeu en FR, mobile/téléphone d'abord.

### Version en ligne et commits

- **Déployé final** : version `my2j69fr-bo6law` (`builtAt 2026-12-25T05:09:07.332Z`), `version.json` vérifié en ligne ; HTML déployé référençant `assets/index-DuRTLTTF.css`, sha256 `febaf15fbd60c77521894a6909ce3f6f347affb968136d393786f538b8a8ce9a` identique au CSS du build local. `main` validé localement après `git fetch origin main`.
- **Code final sur `main`** : `7b0f4fe` (retrait du helper `apply-lot30f`) et `fc2b2b2` (bouton « Titre » du Profil à 44 px, `.prog-link`) ; avant : `68897a2` (helper), `75c8c4c` (retrait helper lot30e), `b76c328` (sélecteur `data-testid="p2p-quick-toggle"`), `7288287`, `d8542e3`, `fdc36da` (CSS chat), `eb94b74`, `04202e1`, `7ed166b` (max-height modales + 44 px), `3f33607`, `43554cb`, `fb6cfb2` (overlay 2D paysage compact), `1d8946e`, `bf223d2`, `9ca3637` (lot 30 initial). Base lot 29 : `ee4dc19` / `my2f31ra-xvphb4`.
- **Fichiers touchés (code)** : `src/styles/lot30.css` (nouveau, importé dans `src/main.tsx` après `lot29.css`), `src/games/casinoWar.ts` (`CasinoWarRig`, `warDebugRig(search)`, option `rig` de `startCasinoWarRound`), `src/games/cercle/cercleTableStore.ts` (transmet `rig` au deal Casino War), `src/ui/__tests__/lot30.test.ts` (8 tests).
- **Docs et captures** : section 31 ci-dessous + `shots/lot30-*` (42 PNG) ajoutés par le commit docs/captures qui suit `7b0f4fe`.

### 1. Casino War — égalité provoquée en mise au point (fait, joué et mesuré)

- **Moyen de mise au point** : paramètre d'URL `?war=tie`, `?war=tie-win`, `?war=tie-lose`, lu uniquement par `warDebugRig(search)` et passé en option `rig` au deal. Aucun réglage ni bouton dans l'interface publique ; le mode normal est inchangé. Cartes forcées : `tie` → 8♠ (joueur) / 8♥ (croupier) ; `tie-win` → 8♠/8♥ puis K♣ (joueur) / 5♦ (croupier) ; `tie-lose` → 8♠/8♥ puis 5♣ (joueur) / K♦ (croupier).
- **Soldes RC (nouveau profil à chaque cas, affichés à l'écran)** :

| Cas `?war=` | Avant | Après mise (25 RC) | Après action | Net jeu | Détail |
|---|---:|---:|---:|---:|---|
| `tie` — **Abandon** | 10 000 RC | 9 975 RC | **10 107 RC** | −13 RC | Rendu moitié = 12 RC ; +120 RC de succès « Membre du Cercle » (premier pas sur un profil neuf) ; `10 107 − 120 = 9 987` ; pill « Mise principale : ↩️ 12 RC » |
| `tie-win` — **Bataille gagnée** | 10 000 RC | 9 975 RC | **10 145 RC** | +25 RC | Gain 50 RC (mise doublée 25 + 25) ; +120 RC de succès ; `10 145 − 120 = 10 025` ; pill « ✅ +25 RC » ; `8♠ K♣` vs `8♥ 5♦` |
| `tie-lose` — **Bataille perdue** | 10 000 RC | 9 975 RC | **10 070 RC** | −50 RC | Mise doublée perdue ; +120 RC de succès ; `10 070 − 120 = 9 950` ; pill « ❌ -50 RC » ; `8♠ 5♣` vs `8♥ K♦` |

  Les soldes « Après action » sont les soldes RC bruts affichés (succès inclus) ; le net jeu isole la partie Casino War. Les mêmes valeurs sont observées en 390×844 et en 844×390.
- **Écrans et captures (18 fichiers)** : `shots/lot30-war-{abandon,win,lose}-{bet,tie,result}-{390x844,844x390}.png`. Le choix Bataille (doubler) et Abandon est visible sur l'écran `tie`, le résultat et le solde après action sur `result`. Captures portrait prises sur le déployé lot 30 `my2gdnyz`, captures paysage sur `my2hd8w3` (CSS overlay compact) ; le code jeu et le CSS de l'overlay n'ont plus changé ensuite (seuls panneaux, Profil et chat ont été ajustés).
- **Mesures overlay** : portrait 390×844, carte `[6,60,384,688]` (tie) / `[6,60,384,615]` (result), page 390×844, boutons 44/52 px. Paysage 844×390, carte `[4,61,840,329]` (tie) / `[4,15,840,375]` (result), page 844×390, Abandon 44 px, Bataille 52 px, « Manche suivante » 185,7×52 dans l'écran `[15,314,200,366]`, FR/EN non chevauché (Quitter finit x=741).

### 2. Panneaux — mesures finales 390×844 et 844×390 (fait, mesuré)

Correctifs lot 30 : suppression des `transform`/`animation` sur les cartes de modales, modales fixes plein écran, cartes `max-height: calc(100dvh - 8px - safe)` avec défilement interne, cibles ≥ 44 px (dont `.prog-link` du bouton « Titre » du Profil, `.prog-name-edit button`, `.audio-mute/.audio-reset`, `.prog-name-edit`, `.p34-btn`, `[data-testid="p2p-quick-toggle"]`), overlay 2D paysage compact avec actions principales collantes, `.p34-sub` masqué. Les 20 captures de panneaux sont dans `shots/lot30-panel-<nom>-{844x390,390x844}.png`.

Légende : carte = rectangle `[gauche, haut, droite, bas]` de la carte de la modale dans la fenêtre ; « petit » = nombre de boutons visibles < 44 px en largeur ou hauteur ; défilement = conteneur interne qui défile (scrollHeight / clientHeight).

| Panneau | 844×390 : carte | 844×390 : petit btn | 844×390 : défilement interne | 390×844 : carte | 390×844 : petit btn | 390×844 : défilement interne |
|---|---|---:|---|---|---:|---|
| Profil | `[16.9,4,827.1,386]` | 0 / 23 | `.prog-body` 774/218 ; `.prog-tabs` horizontal 64/31 | `[6,4,384,840]` | 0 / 23 | `.prog-body` 1284/486 |
| Banque | `[12,4,832,386]` | 0 / 7 | carte `overflow-y: auto` | `[6,4,384,840]` | 0 / 7 | carte 1135/834 |
| Boutique | `[82,4,762,386]` | 0 / 27 | carte (contenu long, scroll interne) | `[6,4,384,840]` | 0 / 27 | carte 3997/834 |
| Réglages | `[6,4,838,386]` | 0 / 9 | carte `overflow-y: auto` | `[6,4,384,840]` | 0 / 9 | carte 891/834 |
| Son (Audio) | `[224,4,620,386]` | 0 / 8 | carte / contenu audio | `[6,4,384,840]` | 0 / 8 | carte 990/834 |
| Missions | `[16.9,4,827.1,386]` | 0 / 25 | `.prog-body` (scroll interne) | `[6,4,384,840]` | 0 / 25 | `.prog-body` 2468/486 |
| Classements | `[16.9,4,827.1,386]` | 0 / 17 | `.prog-body` (scroll interne) | `[6,4,384,840]` | 0 / 17 | `.prog-body` 737/486 |
| Succès | `[16.9,4,827.1,386]` | 0 / 7 | `.prog-body` (scroll interne) | `[6,4,384,840]` | 0 / 7 | `.prog-body` 13412/486 |
| Tournois | `[6,4,838,386]` | 0 / 5 | `.p41-body` (scroll interne) | `[6,4,384,840]` | 0 / 5 | `.p41-body` 1246/556 |
| Carrière | `[6,4,838,386]` | 0 / 5 | `.p20-body` 7133/104 (carte `overflow: hidden`) | `[6,4,384,840]` | 0 / 5 | `.p19-body` 14736/457 (carte `overflow: hidden`) |

- **Résultat** : sur les 10 panneaux, dans les deux orientations, aucune carte ne dépasse la fenêtre (page = 390×844 ou 844×390 exactement, aucun débordement horizontal ni vertical de page), **0 bouton < 44 px**, contenu long accessible par défilement interne. Les débordements du lot 29 sont fermés : Banque `[18,21,826,397]` → `[12,4,832,386]` en paysage, Boutique `[87,25,757,393]` → `[82,4,762,386]`, boutons 43 → 44 px, en-tête Audio 34 → 44 px.
- **Origine des mesures** (honnêteté) : Profil (les deux orientations), Banque (portrait), Boutique (portrait), Réglages (portrait), Son (portrait), Missions, Classements, Succès, Tournois (portrait) et Carrière (les deux orientations) remesurés sur `my2j69fr-bo6law` ; Banque, Boutique, Réglages, Son, Missions, Classements et Succès en paysage sont repris de `my2iu70y-msvzb4`, inchangés par le seul correctif suivant (`.prog-link` du Profil) ; Tournois en paysage est repris de `my2hd8w3`, aucune règle lot 30 le concernant n'ayant changé depuis. Les captures de panneaux datent des déployés lot 30 `my2hd8w3`/`my2i1zxx` (avant le dernier ajustement de 4 px et `.prog-link`) ; les mesures finales ci-dessus font foi.
- **Limite restante** : en Carrière, le pied d'actions est dans le flux de `.p20-body` (pas collant) et le contenu est très long (7 133 px en paysage, 14 736 px en portrait) : les actions sont atteignables par défilement interne, mais demandent un long scroll. Le pied de Carrière n'est pas rendu fixe.

### 3. Table entre amis sur le déployé final `my2j69fr-bo6law` (fait, joué et mesuré)

- **Salle finale** : `NDQYHV`, hôte `?v=lot30finalnet&touch=1` et invitée `?join=NDQYHV&touch=1&v=lot30finalnetg`, deux pages du même contexte navigateur (identité localStorage partagée, les deux joueurs s'appellent donc « Joueur »). 3 joueurs : hôte + invité + bot « Comtesse Vera ». Main jouée jusqu'au bout par clics réels sur `p2p-poker-call` / `p2p-poker-check` (8 clics).
- **Chat 844×390** : tiroir `[458,6,838,384]` (380×378), `scrollWidth 363 = clientWidth 363`, `scrollHeight 544`, `clientHeight 376` (défilement interne) ; zone chat 343×168, `scrollHeight 484` ; 27 boutons visibles, **0 < 44 px**, dont `p2p-quick-toggle` 131,3×44 ; page 844×390. Message « Salut lot30 final » + émote 😀 envoyés, visibles côté hôte. Capture `shots/lot30-friends-chat-844x390.png`.
- **Chat 390×844** : tiroir `[10.8,54.4,379.2,810]` dans la fenêtre 390×844, largeur 368,4 (aucun débordement horizontal), zone chat 366,4×623,6, `scrollHeight 624 = clientHeight 624` ; 26 boutons visibles, **0 < 44 px**, dont `p2p-quick-toggle` 127,3×44 (corrigé depuis le constat de 40 px sur `my2ihr70`) ; page 390×844, `scrollY 0`. Message « Portrait lot30 final » + émote 😂 envoyés, visibles côté hôte. Capture `shots/lot30-friends-chat-390x844.png`.
- **Main #2 jouée jusqu'à l'abattage** : les deux côtés affichent exactement « Main terminée · Main #2 · Pot 300 JT » et « Abattage · Pot 300 JT | 🏆 Joueur +300 JT | Joueur : 10♣ 5♥ — Paire de 9 | Comtesse Vera : A♣ 3♣ — Paire de 9 | Joueur : 7♠ 2♠ — Double paire (9 et 2) » (pot 300 JT identique des deux côtés). Capture `shots/lot30-friends-hand-844x390.png` (844×390).
- **Main suivante** : distribution automatique de la **Main #3** des deux côtés, même état : « Enchères en cours · Main #3 · Pot 300 JT », « À Joueur » côté hôte / « ⚡ À toi de jouer » côté invité, mêmes tapis `Joueur=275 JT`, `Comtesse Vera=225 JT`, `Joueur=700 JT`. Capture `shots/lot30-friends-next-844x390.png` (844×390).
- **Note** : les deux joueurs partageant le même pseudo « Joueur », la liste des tapis contient deux lignes « Joueur » (275 et 700 JT) ; les valeurs et l'ordre sont identiques sur les deux pages, le bot est à 225 JT. La salle précédente `SCQ9GH` (déployé `my2ihr70`) avait montré le même comportement sur la Main #4 (pot 1 200 JT, gain « Joueur +1 200 JT ») et la Main #5 (pot 125 JT) ; la vérification de référence est celle de `NDQYHV` sur `my2j69fr-bo6law`.
- **Section 3 du lot 29 (accueil paysage, panneau LE SALON qui défile en interne, `?table=poker`)** : non modifiée par ce lot (aucune règle lot 30 sur l'accueil), rien de nouveau à signaler ; elle reste comme mesurée en section 30.

### Tests et build

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : suite complète verte, **1175 tests / 116 fichiers** (dont `src/ui/__tests__/lot30.test.ts` : 8 tests — `warDebugRig` et remises, CSS lot 30, ordre d'import). Dernière exécution complète sur l'arbre final : verte ; `lot30.test.ts` revérifié après le dernier changement de sélecteur (`.prog-link`).
- `npm run build` : vert, CSS local `assets/index-DuRTLTTF.css`, sha256 `febaf15f…`, identique au CSS déployé.
- `deploy.yml` : dispatché sur `main` après `7b0f4fe` ; `version.json` en ligne = `my2j69fr-bo6law`, `builtAt 2026-12-25T05:09:07.332Z`.

### Ce qui reste cassé ou non fait

- **Carrière** : pied d'actions non collant et contenu très long (scroll interne de 7 133 px en paysage, 14 736 px en portrait) ; actions atteignables mais peu pratiques. Non corrigé dans ce lot (pas demandé au-delà de l'accessibilité par défilement).
- **Captures** : les captures de panneaux et de Casino War datent de déployés lot 30 antérieurs au tout dernier CSS (`.prog-link`, `max-height` 4 px, `p2p-quick-toggle`) ; les mesures finales du tableau et de la table entre amis ont été refaites sur `my2j69fr-bo6law`. Les captures de panneaux n'ont pas toutes été reprises sur la version finale.
- **Casino War** : l'égalité reste uniquement provoquable par URL de mise au point (`?war=tie*`) ; aucune interface publique n'a été ajoutée, volontairement. Le solde brut après action inclut +120 RC de succès « Membre du Cercle » sur un profil neuf (détaillé dans le tableau).
- **Entre amis** : deux pages du même navigateur partagent le même pseudo « Joueur » (limite du test, pas du jeu) ; aucun test avec deux appareils physiques distincts dans ce lot.
- **Hors périmètre** : GD et The Last Call non touchés ; budget de performance inchangé.

## Section 32 — Lot 31 : accueil propre sans `?dev=1`, Carrière repliable, pseudo par onglet, captures finales

### 1. Entrées, titres et boutons de développement / test masqués hors `?dev=1`

- **Drapeau** : `src/config/devMode.ts` expose `isDevMode(search?)` qui ne lit que `?dev=1` ou `?dev=true`. Sans ce paramètre, un joueur ne voit que des fonctions réelles ; avec `?dev=1`, les outils de mise au point restent disponibles.
- **Menu du hall** : « 🎯 Suivi P41 » n'est plus rendu que sous `{dev && …}`. Vérifié en ligne sur `my2l48xy-f5ctoe` en 390×844 : 24 boutons visibles, aucun « Suivi P41 » ni « P41 ».
- **Menu pause** : `pause-p41-tracking` et « Diagnostic perf » sont masqués hors mode dev ; le titre « Nouveautés Phase 41 » devient « Tournois & événements ».
- **Hub P41** : l'onglet « 🎯 Suivi P41 » est filtré hors dev (`TABS.filter((t) => t.id !== 'tracking')`), le contenu `TrackingView` n'est monté que si `dev`, et l'eyebrow / l'aria-label ne contiennent « Phase 41 » qu'en mode dev. Vérifié en ligne : onglets `🏆 Tournoi en direct` et `🎆 Événements` uniquement, aucun onglet Suivi, aucun titre « Phase 41 ».
- **Social** : « Simuler une demande (démo solo) » et « Enregistrer un coup (exemple) » masqués hors dev ; les mentions « Phase 14 » des explications sont retirées.
- **Réglages & aide (Polish)** : les lignes FPS et `?perf=1` sont réservées à `?dev=1` ; « Mode démo » et « Tester le son » restent visibles (fonctions réelles). Le texte « Testé en… » est reformulé sans numéro de phase.
- **Titres de phase nettoyés dans les panneaux publics** : `Phase19Hub`, `GrandTournoiPanel`, `DecorationShopPanel`, `P12Hub` (3 occurrences « Phase 14 »), `P29TablesGame` (2), `RoueSoirGame`, `AstralBonusWheel`, `AstralCascadeGame`, `Holdem4Game` (« Phase 28 »), `SocialHub`, `PauseMenu`, `Phase41Hub`.

### 2. Carrière : sections repliables et pied d'actions toujours visible

- **Avant (section 31 / capture `lot31-carriere-avant-*`)** : `.p20-body` défilait sur **14 736 px** en portrait 390×844 (`clientHeight` 457) et **7 133 px** en paysage 844×390 (`clientHeight` 104) ; carte `[6,4,384,840]` / `[6,4,838,386]` ; pied d'actions non collant, loin sous le contenu.
- **Après (en ligne `my2l48xy-f5ctoe`, CSS `index-CBOnADec.css` sha256 `721f23524824b11d24caa7cb34135c3940e3f2781f5cd32e7b055bf0144f0d98`) :**
  - **Portrait 390×844** : saison 1 ouverte, saisons 2 à 8 fermées avec un résumé d'une ligne (`Sx | titre | x/10 · Ch. N | chevron`) ; `scrollHeight` **1 701 px** (objectif < 3 000), `clientHeight` 458, corps `[7,322.3,383,780]`, carte `[6,4,384,840]`, page 390×844. Pied d'actions **`[7,780,383,839]`** (59 px, visible sans défiler), 3 boutons de **116×44 px**, **0 bouton < 44 px**. Autres états : saison 2 ouverte en plus → **2 210 px** ; statistiques détaillées dépliées → **2 059 px** (tous < 3 000).
  - **Paysage 844×390** : `scrollHeight` **1 403 px** (objectif < 2 000), `clientHeight` 190, corps `[7,142.2,837,332]`, carte `[6,4,838,386]`, page 844×390. Pied d'actions **`[7,332,837,385]`** (53 px, visible sans défiler), 3 boutons de **267,3×44 px**, **0 bouton < 44 px**. Autres états : saison 2 ouverte en plus → **1 912 px** ; statistiques détaillées dépliées → **1 591 px** (tous < 2 000).
- **Implémentation** : `src/games/phase20/careerSeasons.ts` regroupe les 80 chapitres en 8 saisons de 10 (`CAREER_SEASONS`, `seasonNumberForChapter`, `seasonForChapter`). `CareerPanel.tsx` n'ouvre par défaut que la saison active ; dans la saison ouverte, seul le chapitre actif est une carte complète, les autres sont des lignes compactes `.p20-chapter-row` (bouton Rejouer sur les chapitres terminés) ; les statistiques secondaires sont dans `<details class="p20-more">` ; `.p20-actions` est un frère hors `.p20-body` dans `.p20-card`, en ligne compacte sur mobile grâce à `src/styles/lot31.css` (importé après `lot30.css`).
- **Captures** : `shots/lot30-panel-carriere-{390x844,844x390}.png` remplacées sur la version finale ; états détaillés dans `shots/lot31-carriere-{portrait,paysage}-{defaut,saison2,stats}.png` ; avant conservé dans `shots/lot31-carriere-avant-{390x844,844x390}.png`.

### 3. Table entre amis : pseudo par défaut distinct par onglet

- **Implémentation** : `defaultTabPlayerName(tabId)` dans `src/net/p2p/protocol.ts` dérive un pseudo déterministe `Joueur 1..999` de l'identifiant aléatoire de session propre à l'onglet (sessionStorage) ; `loadIdentity` dans `src/net/onlineStore.ts` l'utilise comme valeur par défaut et remplace un nom stocké égal à « Joueur ». Aucun localStorage n'est utilisé pour l'identité (le test existant `localStorage.length === 0` reste vert).
- **Vérification en ligne sur `my2l48xy-f5ctoe`, deux onglets du même contexte navigateur (390×844), salle `3H5PTV`** :
  - Pseudos par défaut distincts : **`Joueur 590`** (hôte) et **`Joueur 155`** (invité) ; liste des joueurs de la salle : `Joueur 590` (hôte), `Joueur 155` (prêt).
  - Main #1 jouée jusqu'à l'abattage (clics réels `p2p-poker-check` / `p2p-poker-call`), 4 joueurs (2 humains + bots `Comtesse Vera` et `Marco « Lux »`). Les deux pages affichent exactement le même état : **`Main terminée · Main #1 · Pot 220 JT`** et **`Abattage · Pot 220 JT | 🏆 Comtesse Vera +220 JT | Joueur 590 : 4♠ A♣ — Paire de 9 | Joueur 155 : 9♦ A♠ — Brelan de 9 | Comtesse Vera : 6♣ 5♣ — Suite (10 haut) | Marco « Lux » : Q♠ K♦ — Paire de 9`**.
  - Tapis identiques des deux côtés : `Joueur 590 = 945 JT`, `Joueur 155 = 945 JT`, `Comtesse Vera = 1 165 JT`, `Marco « Lux » = 945 JT` ; les deux lignes humaines sont maintenant lisibles et distinctes.
  - Captures : `shots/lot31-amis-final-p1-390x844.png` et `shots/lot31-amis-final-p2-390x844.png`.

### 4. Captures refaites sur la version finale `my2l48xy-f5ctoe`

- **10 panneaux × 2 orientations (20 fichiers, remplacés dans `shots/`)** : `lot30-panel-{banque,boutique,carriere,classements,missions,profil,reglages,son,succes,tournois}-{390x844,844x390}.png`. Banque capturée après fermeture du tutoriel qui s'ouvre à la première visite (panneau `La Banque Royale` bien visible) ; Tournois = hub P41 onglet `Tournoi en direct` ; Carrière = nouvel écran repliable. Aucun bouton < 44 px relevé sur la Banque et le panneau Actifs.
- **Casino War égalité (18 fichiers, remplacés dans `shots/`)** : `lot30-war-{abandon,win,lose}-{bet,tie,result}-{390x844,844x390}.png`, refaits avec `?war=tie`, `?war=tie-win`, `?war=tie-lose` sur profil neuf. Paysage capturé en `Vue 2D` pour montrer cartes, décision et résultat. Soldes observés (profil neuf, +120 RC de succès « Membre du Cercle » inclus) : abandon `10 000 → 9 975 → 10 107` (net −13) ; bataille gagnée `10 000 → 9 975 → 10 145` (net +25) ; bataille perdue `10 000 → 9 975 → 10 070` (net −50). Textes de résultat identiques aux captures lot 30 : abandon `Abandon : 12 RC rendus`, gain `+25 RC nets… Retour : 75 RC`, perte `−50 RC nets… Retour : 0 RC`.
- **Table entre amis** : captures `lot31-amis-final-p1/p2-390x844.png` ajoutées ; les anciennes captures `lot30-friends-*` ne sont pas remplacées (hors demande du lot 31).

### Tests, build et déploiement

- `npx tsc -b` : **0 erreur**.
- `npx vitest run` (suite complète) : **1 185 tests / 117 fichiers verts**, dont `src/ui/__tests__/lot31.test.ts` (10 tests : `isDevMode`, masquage dev dans MainMenu/PauseMenu/Phase41Hub/Social, `defaultTabPlayerName`, 8 saisons × 10 chapitres, CSS lot31 importé après lot30).
- `npm run build` : vert ; CSS local `assets/index-CBOnADec.css`, sha256 `721f23524824b11d24caa7cb34135c3940e3f2781f5cd32e7b055bf0144f0d98`, identique au CSS déployé.
- **Version en ligne vérifiée** : `version.json` = `my2l48xy-f5ctoe`, `builtAt 2026-12-25T06:03:32.449Z` ; HTML en ligne référence `assets/index-CBOnADec.css`.
- **Commits code** : `cf55ae3` (Carrière repliable, pied d'actions, entrées dev masquées hors `?dev=1`, pseudo par onglet), `d6bf22e` (pied d'actions Carrière compact sur une ligne en portrait), `1c4fb03` et `ab57fe6` (retrait des helpers de workflow temporaires). Docs, captures et ce document sont poussés dans le commit suivant sur `main`.

### Ce qui reste cassé ou non fait

- **Menu pause** : le masquage de `pause-p41-tracking` et de « Diagnostic perf » hors `?dev=1` est vérifié par le test unitaire et la lecture de `PauseMenu.tsx`, pas par un clic en ligne sur la version finale.
- **Carrière** : les objectifs de hauteur sont atteints avec la saison active ouverte et une autre saison ouverte ; si l'utilisateur ouvre plusieurs saisons à la fois, le corps défile en interne (pas de régression fonctionnelle).
- **Casino War** : l'égalité reste uniquement provoquable par URL de mise au point (`?war=tie*`), aucune interface publique ajoutée ; les captures paysage utilisent `Vue 2D` pour montrer les cartes et le résultat.
- **Entre amis** : testé sur deux onglets du même navigateur en 390×844 uniquement ; pas de test sur deux appareils physiques ni en paysage dans ce lot.
- **Hors périmètre** : GD et The Last Call non touchés ; budget de performance inchangé ; anciennes captures `lot30-friends-*` conservées telles quelles.

## Section 33 — Lot 32 : vérifications en ligne, table entre amis à deux navigateurs, Casino War semé, durcissement téléphone

### Version en ligne et commits

- **Version finale vérifiée** : `version.json` = **`my2q507v-cwyi9j`**, `builtAt 2026-12-25T08:24:05.888Z` ; HTML en ligne : `assets/index-C39r4xiE.js`, CSS **`assets/index-nHTOnYZG.css`**, sha256 local et en ligne **`6702a327e1272564e62cf5853e6725cc400f992cdb65d8f2436a9df16ed9b9bd`**.
- **Commits sur `main`** : `4d2a009` (code lot 32 : durcissement téléphone, wake lock, retour Android/Échap, haptique, tests War semé), `1e181e5` et `2bbe122` (retrait des helpers), `2ca6a01` (zones sûres via `var(--safe-*)` dans tous les styles), `d8110a9` (onglets Social en paysage qui passent à la ligne), `cbc0830` (retrait du helper CSS2), puis commit docs/captures de cette section.

### 1. Pause, hub P41 et Social sur le déployé, sans puis avec `?dev=1`

Captures 390×844 et 844×390 (12 fichiers) : `shots/lot32-pause-{nodev,dev}-{390x844,844x390}.png`, `shots/lot32-p41-{nodev,dev}-{390x844,844x390}.png`, `shots/lot32-social-{nodev,dev}-{390x844,844x390}.png`.

- **Pause sans `?dev=1`** : `[data-testid="pause-p41-tracking"]` **absent** (isVisible false) en portrait et paysage ; avec `?dev=1`, présent et visible. Aucune autre entrée de test (pas de « Diagnostic perf ») sans drapeau.
- **Hub P41 sans `?dev=1`** : onglets visibles = `🏆 Tournoi en direct`, `🎆 Événements` (2). Avec `?dev=1` : 3 onglets avec `🎯 Suivi`. Aucun « Phase 41 » hors dev.
- **Social sans `?dev=1`** : boutons visibles `✕, Amis, Invitations, Chat & émotes, Spectateurs, Classements, Replay, Objets 3D, Ajouter` ; **« Simuler une demande (démo solo) » absent**. Avec `?dev=1`, il est présent. Aucune entrée de test résiduelle sans drapeau : rien à corriger.
- Note : captures fonctionnelles prises sur `my2p9bb8` (même code lot 32) ; les captures `lot32-safe-*` ci-dessous sont prises sur la version finale après le correctif CSS des zones sûres.

### 2. Table entre amis en paysage 844×390, deux navigateurs distincts du même poste

- **Méthode** : deux `browser.newContext()` Playwright isolés (deux profils navigateur séparés, pas deux onglets), viewport 844×390, `isMobile`, `hasTouch`, `locale fr-FR`, sur `?touch=1` ; table « Table lot 21 » (code à 6 caractères), poker, 3 joueurs avec le bot `Comtesse Vera`.
- **Pseudos** : `Alice` (hôte, contexte A) et `Bob` (invité, contexte B). Les deux écrans affichent la même liste : `Alice 500 JT`, `Bob 475 JT`, `Comtesse Vera 450 JT`.
- **Tapis** : même tapis par défaut (vert classique) et même table 3D des deux côtés ; captures `shots/lot32-amis-tapis-hote-844x390.png` et `shots/lot32-amis-tapis-invite-844x390.png`.
- **Chat et émotes** : Alice envoie « Salut Bob ! » puis l'émote 🦊. Côté Bob : message reçu dans le chat (`Alice Salut Bob !`), bulle d'émote `Salut Bob !` sur son siège ; côté Alice : message dans son chat et émote envoyée. Captures `shots/lot32-amis-chat-hote-844x390.png` et `shots/lot32-amis-chat-invite-844x390.png`.
- **Côte à côte dans la doc** : `shots/lot32-amis-deux-ecrans-844x390.png` (hôte à gauche, invité à droite ; ligne 1 tapis, ligne 2 chat/émotes).
- **Abattage** : main jouée par clics réels `check`/`call` ; la capture hôte finale `shots/lot32-amis-abattage-hote-844x390.png` montre `Abattage · Pot 200 JT | 🏆 Comtesse Vera +200 JT | Alice : J♦ 7♠ — Carte haute (as haut) | Comtesse Vera : Q♦ K♥ — Paire de rois`. Une main précédente (contexte invité encore ouvert) avait aussi montré l'abattage des deux côtés (`Alice : Q♦ K♠ — Full aux rois par les dames`, `Bob : J♠ Q♣ — Double paire`, `Comtesse Vera : J♣ A♣ — Suite`).
- **Limite** : la capture d'abattage de l'écran invité n'a pas été refaite après la fermeture de son contexte ; l'abattage final est donc capturé côté hôte uniquement, tandis que tapis, pseudos, chat et émotes sont capturés des deux côtés.

### 3. Casino War : tirage semé 500 mains et égalités naturelles en jeu normal

- **Tirage semé (mode test, sans `?war=`)** : `measureCasinoWarRtp(createRng(20261225), 500, { ante: 100, tieBet: 0, decision: () => 'war' })` :
  - 500 mains, **36 égalités initiales** (7,2 %), **36 batailles** jouées, **17 gagnées**, **19 perdues**, 0 abandon ;
  - misé 53 600 RC, rendu 51 100 RC, net −2 500 RC, RTP 95,34 % ; résultat identique deux fois (déterminisme) ; test ajouté dans `src/ui/__tests__/lot32.test.ts`.
  - Sur les 500 mains, la décision `surrender` donne 36 abandons et 0 bataille ; l'écart de net avec la décision `war` vérifie la comptabilité −50 RC par abandon (ante 100 → moitié rendue 50).
- **Égalité trouvée naturellement, sans `?war=`** : profil existant, Casino War via le voyage rapide, `Vue 2D`, clic réel sur « Distribuer ». **Main n° 5** : `2♥` contre `2♦`, mise principale 25 RC ; les boutons `Abandon (moitié : 12 RC)` et `Bataille (mise +25 RC)` sont apparus.
  - **Abandon** : clic réel, résultat `Abandon : 12 RC rendus (moitié de la mise). · Retour : 12 RC` ; solde après **12 004 RC** (net −13 RC sur la main : −25 + 12) ; capture `shots/lot32-war-egalite-abandon-844x390.png` (844×390).
  - **Bataille perdue** : égalité naturelle suivante, clic sur Bataille ; cartes `O♠ 10♠` contre `O♦ J♠` ; résultat `Manche perdue : −50 RC nets sur la mise principale. · Retour : 0 RC` ; solde affiché **12 224 RC** ; capture `shots/lot32-war-bataille-perdue-844x390.png` (432×659, panneau).
  - **Bataille gagnée** : égalité naturelle suivante, clic sur Bataille ; cartes `6♣ Q♣` contre `6♦ J♦` ; résultat `Manche gagnée : +25 RC nets sur la mise principale. · Retour : 75 RC` ; solde au moment de l'égalité **12 224 RC**, solde final **12 274 RC** (l'Ante de 25 était déjà débitée avant l'égalité ; +25 nets sur la main) ; capture `shots/lot32-war-bataille-gagnee-844x390.png` (432×659).
- **Conclusion** : l'égalité est atteignable naturellement en jeu normal (36/500 au tirage semé, main n° 5 en session réelle sans paramètre). Le joueur a bien le choix Abandon / Bataille et les soldes correspondent aux règles (−13, −50, +25 RC nets pour une mise de 25).

### 4. Durcissement téléphone

- **Zones sûres** : `base.css` définit `--safe-top/bottom/left/right` depuis `env(safe-area-inset-*)` ; tous les styles utilisent désormais `var(--safe-*)` (remplacement de 32 usages `env(...)` dans 8 fichiers, comportement identique sur téléphone) et `lot32.css` ajoute les marges des overlays 2D, du dock poker/chat, de la bascule FR/EN et des modales. Mesures avec zones simulées (`--safe-top:47px`, `--safe-bottom:34px` en portrait ; `--safe-left/right:44px`, `--safe-bottom:21px` en paysage) :
  - **Portrait 390×844** : carte Pause `[6,51,384,806]` dans la zone utile `[0,47,390,810]` ; carte P41 `[6,51,384,806]`, croix `[313,156,357,200]`, onglets à `top 219` ; carte Social `[6,51,384,806]` ; bascule FR/EN `[288,51,386,103]` ; HUD Pause `[286,748,374,796]`, voyage rapide `top 161`. **Aucun bouton important sous l'encoche (47 px) ni sous la barre gestuelle (34 px).** Captures `shots/lot32-safe-pause-390x844.png`, `shots/lot32-safe-p41-390x844.png`, `shots/lot32-safe-social-390x844.png`.
  - **Paysage 844×390** : carte P41 `[61,4,783,365]` (limite basse 369, bordures sûres 44 à gauche/droite), croix `[706,40,750,84]`, onglets dans `[75..769]` ; carte Social `[50,4,794,365]`, onglets Social `[57..749]` sur deux rangées (le dernier `Objets 3D` `[57,149,165,193]`, plus aucun débordement sous l'encoche droite) ; HUD Pause `[704,321,784,365]`, FR/EN `[700,4,796,54]`, voyage rapide `[53,67,267,111]`. Captures `shots/lot32-safe-pause-844x390.png`, `shots/lot32-safe-p41-844x390.png`, `shots/lot32-safe-social-844x390.png`.
  - **Overlay Cercle (Casino War)** : portrait carte `[6,107,384,696]`, paysage `[50,4,794,365]` ; boutons dans les zones sûres.
- **Rotation en pleine main** : Casino War, main avec `10♠` contre `6♣`, résultat `Manche gagnée : +25 RC nets`, solde `12 299 RC`. Passage 390×844 → 844×390 par simple redimensionnement, **sans rechargement** : URL inchangée, mêmes cartes, même solde, même état de table, aucun retour menu. Captures `shots/lot32-rotation-main-390x844.png` et `shots/lot32-rotation-main-844x390.png`.
- **Bouton retour Android et Échap** :
  - `Game.handleBackButton()` et `handleEscape` ne mettent plus en pause par surprise : ils ferment l'overlay/panneau ouvert, sinon renvoient au hall ; `InputManager` Échap et `installBackNavigation()` partagent ce chemin. Une sentinelle `history.pushState({__royaleBack:true})` est posée dès qu'une partie/surface est ouverte.
  - **Échap** en jeu : 1er appui ferme P41 (retour au jeu), 2e appui ferme la pause (HUD visible), jamais le menu (`menu:false`).
  - **Retour Android (`history.back()`)** overlay Cercle ouvert : 1er retour ferme l'overlay, `hud:true`, `menu:false`, sentinelle reposée ; 2e retour ramène au hall (`HALL PRINCIPAL`), `menu:false`, partie non quittée. Aucun rechargement, URL inchangée.
- **Zoom, surbrillance, sélection** : `index.html` avec `viewport-fit=cover`, `user-scalable=no`, `maximum-scale=1` ; styles calculés sur bouton HUD : `touch-action: manipulation`, `user-select: none`, `-webkit-tap-highlight-color: rgba(0, 0, 0, 0)` ; `dblclick` annulé (`defaultPrevented: true`) et `gesturestart` annulé (`true`).
- **Haptique** : `installMobileHarden()` branché dans `main.tsx` ; sur la version en ligne, `navigator.vibrate` instrumenté reçoit **`[10]` ms** sur un `pointerdown` tactile visant un bouton d'action `cercle2-*` ; rien à la souris ; API absente/exception → aucune erreur (test unitaire).
- **Screen Wake Lock** : `createWakeLockController()` branché dans `App.tsx` sur `screen === 'playing'`. En ligne : **1 demande `screen`** à l'entrée en jeu, **1 libération** au retour au menu principal ; avec `request()` qui rejette (`NotAllowedError`), le HUD reste fonctionnel et **0 `pageerror`**. `visibilitychange` réacquiert le verrou ; API absente/refusée = aucune erreur (tests unitaires).

### 5. Tests, build et déploiement

- `npx tsc -b` : **0 erreur**.
- `npx vitest run` (suite complète) : **1 198 tests / 118 fichiers verts**, dont `src/ui/__tests__/lot32.test.ts` (13 tests : War semé 500 mains et égalités, Abandon, CSS zones sûres/anti-zoom, haptique, Wake Lock présent/refusé/absent, retour Android/Échap sans moteur 3D et popstate).
- `npm run build` : vert ; CSS local `assets/index-nHTOnYZG.css` sha256 `6702a327…`, identique au CSS en ligne.
- **Déploiement** : `deploy.yml` dispatché sur `main` (`cbc0830`), déploiement GitHub Pages vert ; `version.json` final `my2q507v-cwyi9j`, `builtAt 2026-12-25T08:24:05.888Z`.

### Ce qui reste cassé ou non fait

- **Abattage entre amis côté invité** : la capture finale d'abattage n'existe que côté hôte ; tapis, pseudos, chat et émotes sont capturés des deux côtés. Limite de test (contexte invité fermé trop tôt), pas du jeu.
- **Casino War, dimensions** : les captures naturelles « choix », « Bataille gagnée » et « Bataille perdue » font 432×659 (taille du panneau du navigateur de contrôle), pas 844×390 ; « Abandon » est en 844×390. Les chiffres et textes ont été relevés dans la session réelle sans `?war=`.
- **Zones sûres** : mesurées avec des variables CSS simulées (encoche 47 px, barre 34 px, bords paysage 44/21 px), pas sur un téléphone physique à encoche réelle. `env(safe-area-inset-*)` reste la source sur appareil réel.
- **Wake Lock / vibration** : vérifiés en ligne avec des API instrumentées (stub) et en test unitaire, pas sur un capteur physique ; le refus d'API est couvert sans erreur.
- **Captures pause/P41/Social** : prises sur `my2p9bb8` (code lot 32 identique) ; seules les captures `lot32-safe-*` et la vérification Social paysage ont été refaites sur la version finale après le passage aux variables `--safe-*`.
- **Hors périmètre** : GD et The Last Call non touchés ; budgets de performance inchangés.

## Section 34 — Lot 33 bis : pause tactile en jeu et bouton « Répéter la dernière mise »

### Ce qui est fait

- **Pause tactile en jeu** : bouton flottant unique `pause-fab` rendu dans `src/ui/App.tsx`, visible quand `screen === 'playing'`, hors panneau (`panel === null`), hors Banque Royale et hors P41, sur les tables (`inTable`, y compris les overlays `studOpen` et `cercleOpen` : Caribbean Stud, Three Card Poker, Casino War) et les machines à sous (`inMachine`). Il appelle `setPaused(true)` comme Échap et ouvre donc le même panneau Pause ; `closePanel()`/Reprendre referme sans modifier les stores de table ou de machine (siège, mises, jetons, main, tour en cours conservés). Aucun autre écran de table ou machine n'ajoute de bouton pause (pas de doublon avec les boutons HUD existants, hors tables/machines).
- **Style et zones sûres** : `src/styles/lot33.css`, importé après `lot32.css` dans `main.tsx`. `.pause-fab` mesure 48×48 px (46×46 en paysage très bas), utilise `var(--safe-right)`, reste dans la zone sûre au milieu de la hauteur et passe au-dessus des overlays de table (`z-index: 980`) ; le panneau Pause est remonté à `z-index: 1000` pour s'afficher au-dessus de Stud/Cercle. `.lot33-repeat` et `.slot-repeat-btn` font au moins 44×44 px, avec état `:disabled` grisé et curseur interdit ; la colonne des commandes machine passe à la ligne sur petit écran/paysage.
- **Répéter la dernière mise** :
  - **Roulette** (`repeatRouletteBets`) : remplace les mises en préparation par la mise exacte du dernier tour, contrôle les limites de table et le solde, ne débite rien avant `spinRoulette` ; bouton `repeat-roulette`, libellé `Répéter · X RC`.
  - **Blackjack** (`bjLastBet`, `bjRepeatBet`) : `bjLastBet` vaut `0` sans main précédente ; en phase `settled`, le bouton `repeat-blackjack` restaure la mise exacte puis relance (`bjClearRound` + `dealBlackjack`), en `idle` il prépare seulement `bjBet` ; aucun débit lors de la préparation, débit unique à la donne.
  - **Baccara** (`repeatBaccaratBets`) : remplace les mises Joueur/Banque/Égalité par celles de la dernière donne, contrôle limites/solde, pas de débit avant `dealBaccarat` ; bouton `repeat-baccarat`.
  - **Craps** (`crapsLastBets`, `repeatCrapsBets`) : instantané pris au lancer ; si les mises en cours sont déjà identiques, aucun mouvement d'argent ; sinon rembourse une fois les mises en cours (`refundChips`) puis engage une seule fois la mise précédente après précontrôle limites/solde ; bouton `repeat-craps`.
  - **Machines à sous** (`lastSpinBet`, `repeatLastSpin`) : mémorise `{ betPerLine, activeLines }` au tour, remis à `null` en entrant/quittant la machine ; `repeatLastSpin` remet la mise exacte dans le portefeuille via `setBetting` sans débiter, contrôle le solde ; bouton `repeat-slot`.
  - Tous les boutons sont désactivés proprement sans mise précédente (`disabled`, `title="Aucune mise précédente à répéter"`), affichent le montant avant validation et ne touchent ni au mode entre amis P2P ni au solde d'entraînement JT (aucun import `net/`, uniquement `bank()` / portefeuille solo et démo).
- **Tests** : `src/ui/__tests__/lot33.test.ts` (12 tests) couvre le bouton pause unique et ses conditions, l'ouverture/fermeture de la pause sans perte d'une main de blackjack ni d'un tour de machine, les libellés/désactivations/44 px, la répétition roulette/blackjack/baccara/craps/machine avec mise précédente, le désactivé sans mise précédente, l'absence de double débit, le refus hors limites et l'absence d'impact P2P.

### Version en ligne, tests et build

- `npx tsc -b` : **0 erreur**.
- `npx vitest run` (suite complète) : **1 210 tests / 119 fichiers verts**.
- `npm run build` : vert (CSS local `assets/index-BXFMu-qv.css`, JS local `assets/index-CvFeneKF.js`).
- **Déploiement** : `deploy.yml` dispatché sur `main` (commit code `e715b67`, retrait du helper `1788331`) ; `version.json` vérifié en ligne : **`my2uc3ni-0n07uw`**, `builtAt 2026-12-25T10:21:35.552Z` ; HTML en ligne : CSS **`assets/index-BXFMu-qv.css`**, JS **`assets/index-szyf6A5x.js`** (HTTP 200) ; le CSS contient `.pause-fab`, `.lot33-repeat` et `.modal[aria-labelledby='pause-title']`, le JS contient `pause-fab` ; chargement de page vérifié sur le déployé : titre « Royale Casino », `version.json` `my2uc3ni-0n07uw`, canvas et accueil affichés (12 299 RC).

### Ce qui reste non vérifié (lot suivant)

- **Captures et mesures téléphone** : non faites dans ce lot ; le rendu réel du bouton pause et des boutons « Répéter » en portrait 390×844 et paysage 844×390 (positions, chevauchements éventuels avec les en-têtes/overlays, zones sûres simulées) reste à contrôler visuellement.
- **Clics réels sur le déployé** : la pause n'a pas été ouverte puis refermée au doigt sur chaque table/machine, et les boutons « Répéter » n'ont pas été cliqués en direct (couverture par les tests unitaires uniquement) ; téléphone physique à encoche non testé.
- **Hors périmètre** : GD et The Last Call non touchés ; budgets de performance inchangés.

## Section 35 — Lot 34 : « Répéter » en vue 3D, zones sûres des docks, vérifications et captures

### Ce qui a été fait et corrigé

- **« Répéter la dernière mise » en vue 3D (`src/ui/table/Table3DView.tsx`)** : la vue 3D ne proposait pas les boutons du lot 33 bis. Elle utilise désormais `tableLimitsFor` et les mêmes sélecteurs que la vue 2D (`bjLastBet`, `crLast`, etc.) et rend quatre boutons `lot33-repeat` avec `data-testid` : `repeat-roulette-3d`, `repeat-blackjack-3d` (en `settled` : relance la mise exacte ; en `idle` : prépare la mise), `repeat-baccarat-3d`, `repeat-craps-3d`. Libellés `Répéter · X RC`, `disabled` et `title="Aucune mise précédente à répéter"` identiques à la 2D. Blackjack : `bjReplay` efface puis relance avec la mise précédente ; aucun débit lors de la préparation.
- **Zones sûres des docks (`src/styles/lot33.css`)** : `.t3d__dock` est borné par `calc(100vw - … - var(--safe-left) - var(--safe-right))` et recentré ; `.table-dock` et `.slot__dock` sont limités à `calc(100vw - 1rem - var(--safe-left) - var(--safe-right))`. Les commandes de mise, pause et « Répéter » restent hors encoche et hors barre gestuelle.
- **Tests (`src/ui/__tests__/lot34.test.ts`, 3 tests)** : présence des quatre boutons 3D et de leurs libellés/testids, bornes `--safe-left`/`--safe-right` des docks 3D, table et machines, et pause unique sur Stud/Cercle/machines.
- **Rappel du lot 33 bis** : pause `pause-fab` sur blackjack, baccara, craps, machines, Caribbean Stud, Three Card Poker, Casino War ; « Répéter » sur roulette, blackjack, baccara, craps et machines (rejoue la mise du dernier tour sans double débit : préparation sans débit, débit unique à la validation).

### Mesures des boutons (variables `--safe-*` simulées, serveur local, aucune page en débordement, `scrollWidth == innerWidth`)

- **360×800** — zone utile `[0,47,360,766]` : pause 48×48 `[304,376,352,424]` ; Répéter 3D 118×44 `[121,653,239,697]` ; dock roulette `[11,446,349,757]` ; Répéter machine 86×44 `[56,654,142,698]`, dock machine `[8,380,352,758]`.
- **390×844** — zone utile `[0,47,390,810]` : pause 48×48 `[334,398,382,446]` ; Répéter 3D 118×44 `[24,748,142,792]` ; dock roulette `[11,563,379,801]` ; Répéter machine 86×44 `[71,698,157,742]`, dock machine `[8,424,382,802]`.
- **412×915** — zone utile `[0,47,412,881]` : pause 48×48 `[356,434,404,482]` ; Répéter 3D 118×44 `[273,768,390,812]` ; dock roulette `[11,634,401,872]` ; Répéter machine 86×44 `[35,820,122,864]`, dock machine `[8,547,404,873]`.
- **844×390** — zone utile `[44,0,800,369]` : pause 46×46 `[748,172,794,218]` ; Répéter 3D 138×44 `[394,310,531,354]` ; dock `[52,255,792,360]` ; Répéter machine 155×44 `[606,244,762,288]`, dock machine `[58,149,786,286]`.

Toutes ces mesures sont dans la zone utile (aucun chevauchement encoche/barre gestuelle).

### Version en ligne, tests et build

- `npx tsc -b` : **0 erreur**.
- `npx vitest run` (suite complète) : **1 213 tests / 120 fichiers verts** (dont `lot34.test.ts`, 3 tests).
- `npm run build` : vert (build local `dist/assets/index-BCxsgtm8.js`, CSS `assets/index-BXFMu-qv.css`).
- **Déploiement** : helper `lot34-push.yml` exécuté avec succès (run `51773111460`), commits `ada35aa` (code lot 34) et `6bd02f9` (retrait du helper) ; `deploy.yml` dispatché sur `main`, run vert ; `version.json` vérifié en ligne : **`my2vgnst-75efuc`**, `builtAt 2026-12-25T10:53:07.880Z` ; HTML en ligne : CSS **`assets/index-DT1dYP6x.css`** et JS **`assets/index-BAWAg10L.js`** (HTTP 200) ; le chunk `assets/TableGame-p0mw_fIK.js` (HTTP 200) contient `repeat-roulette-3d`, `repeat-blackjack-3d`, `repeat-baccara-3d`, `repeat-craps-3d`, `lot33-repeat` et `t3d__dock`.

### Vérifications navigateur et captures : limites de ce lot

- **Plafond de 8 appels navigateur atteint** : les appels de mesure des zones sûres (point 2) ont été faits sur le serveur local avec les variables `--safe-*` injectées (1 chargement de page, mesures ci-dessus). Les appels suivants sur le déployé (War, pause Stud/Cercle, jeux, P2P) ont échoué sur des attentes de sélecteurs/chargement (bouton `.p32-play` non prêt dans le délai, transition de salle incomplète) avant d'atteindre les écrans ; le plafond de 8 appels a alors été atteint et les appels navigateur ont été arrêtés comme demandé.
- **Captures `shots/lot34-*`** : **aucune capture finale n'a pu être produite** sur ce lot. Ne sont pas capturés : Casino War « choix », « Bataille gagnée », « Bataille perdue », « Abandon » ; abattage entre amis avec deux contextes isolés (hôte et invité, cartes, pot, gagnant). Le dossier `shots/` ne contient aucun fichier `lot34-*`.
- **Vérification fonctionnelle sur le déployé** : la couverture navigateur complète de pause et « Répéter » sur blackjack, baccara, craps, deux machines, Caribbean Stud et Three Card Poker sur `my2vgnst-75efuc` **n'a pas été terminée** dans le plafond d'appels. Elle est couverte par les tests unitaires (`lot33.test.ts`, `lot34.test.ts`) et les mesures de layout locales ; la vérification directe sur le déployé et les captures restent à refaire dans un prochain lot (prévoir un délai de chargement plus large et des clics réels plutôt que `element.click()` après chargement des chunks).
- **Zones sûres** : encoche et barre simulées par variables CSS, pas sur téléphone physique ; `env(safe-area-inset-*)` reste la source sur appareil réel.
- **Hors périmètre** : GD et The Last Call non touchés ; budgets de performance inchangés.

## Section 36 — Lot 35 : correction du pupitre de machine après rotation, mesures et captures

### Bug corrigé (machine à sous, rotation portrait → paysage)

- **Cause** : en 844×390, la règle mobile `@media (max-width: 860px)` de `slot.css` remettait la grille des rouleaux dans le flux et passait le pupitre en `order: 3` ; avec `flex-direction: column` et `overflow-y: auto` (règle paysage de `phase46b.css`), le pupitre `.slot__dock` se rétractait sous la pression de flexbox. Résultat mesuré par l'utilisateur avant correctif : pupitre de 13 px de haut, « Répéter » à y=440 sous un écran de 390 px.
- **Correctif (`src/styles/lot33.css`, media `(orientation: landscape) and (max-height: 520px)`)** : `.slot .slot__dock` passe à `flex: 0 0 auto`, `max-height: none`, `overflow: visible`, `margin-top: auto` ; les commandes `.slot-controls` tiennent sur une seule rangée (`grid-template-columns: minmax(0,1fr) auto minmax(0,1fr)`, `grid-area: auto`), avec bouton « Tourner » 60 px, pas de diagramme/total, « Répéter » à 44 px minimum ; la grille `.slot__grid-wrap` repasse en surimpression centrée (`position: absolute`, largeur bornée par `--safe-left`/`--safe-right`, `max-height: 38dvh`). Le pupitre ne peut plus être écrasé et reste dans la zone sûre.
- **Tests** : `src/ui/__tests__/lot35.test.ts` (3 tests) vérifie `flex: 0 0 auto` + `max-height: none` + `overflow: visible` du pupitre en paysage, la rangée unique des commandes avec « Répéter » ≥ 44 px, et la grille en surimpression bornée par les zones sûres.

### Mesures après correctif (serveur local, variables `--safe-*` injectées ; `scrollWidth == innerWidth`, `scrollHeight == innerHeight`)

- **classic-slots, rotation 390×844 → 844×390** (zones sûres portrait : haut 47, bas 34 ; paysage : gauche/droite 44, bas 21) :
  - Portrait 390×844 : pause 48×48 `[334,398,382,446]` ; « Répéter » 86×44 `[71,698,157,742]` ; pupitre `[8,424,374,378]` bas 802 ≤ 810 ; pas de défilement de page.
  - Paysage 844×390 après rotation : pause 46×46 `[748,172,794,218]` ; « Répéter » 65×44 `[550,186,615,230]` ; pupitre `[58,176,727,115]` bas 291 ; commandes sur une rangée, aucun débordement, `sh = ih = 844×390`. Plus de pupitre à 13 px ni de bouton sous l'écran.
- **royal-five, rotation 390×844 → 844×390** : paysage pause 46×46 `[748,172,794,218]` ; « Répéter » 65×44 `[550,202,615,246]` ; pupitre `[58,192,727,115]` bas 307 ; aucun défilement.
- **golden-fortune, rotation 390×844 → 844×390** : paysage pause 46×46 `[748,172,794,218]` ; « Répéter » 65×44 `[550,202,615,246]` ; pupitre `[58,192,727,115]` bas 307 ; aucun défilement.
- **Baccara** (zones sûres complètes, portrait haut 47/bas 34, paysage gauche/droite 44/bas 21) : portrait pause 48×48 `[334,398,382,446]` ; « Répéter » 76×44 `[240,700,316,744]` ; pupitre `[7,616,374,187]` bas 804 ≤ 810. Paysage pause 46×46 `[748,172,794,218]` ; « Répéter » 90×44 `[542,309,632,353]` ; pupitre `[58,254,727,105]` bas 359 ≤ 369 ; `sh = ih`.
- **Craps** (portrait zones sûres complètes ; paysage premier passage avec bords 44 et barre basse 0, le passage à barre 21 décale le pupitre de 21 px vers le haut comme pour baccara) : portrait pause 48×48 `[334,398,382,446]` ; « Répéter · 10 RC » 118×44 `[97,697,215,741]` actif ; pupitre `[11,590,368,211]` bas 801 ≤ 810. Paysage pause 46×46 `[748,172,794,218]` ; « Répéter · 10 RC » 138×44 `[347,331,485,375]` ; pupitre `[52,276,740,105]` bas 381 ≤ 390 ; `sh = ih`.
- **Three Card Poker (overlay Stud, vue 2D)** : aucun bouton « Répéter » n'existe sur cette table (pause uniquement, comme Caribbean Stud) ; pause 48×48 `[334,398,382,446]` en portrait et 46×46 `[748,172,794,218]` en paysage ; « Ante » 352×44 / « Distribuer » 352×52 en portrait, « Ante » 141×44 / « Distribuer » 215×52 en paysage ; aucun bouton < 44 px, `sh = ih`.
- **Caribbean Stud (overlay Cercle, vue 2D)** : pas de bouton « Répéter » sur cette table (pause uniquement) ; pause 48×48 `[334,398,382,446]` en portrait et 46×46 `[748,172,794,218]` en paysage ; « Ante » 352×44 / « Distribuer » 352×52 en portrait, « Ante » 141×44 / « Distribuer » 157×52 en paysage ; aucun bouton < 44 px, `sh = ih`.
- **Pause sur Cercle** : le bouton `pause-fab` est présent et mesure 48×48 (46×46 en paysage) dans la zone sûre ; le test d'ouverture/fermeture via clic simulé dans le même passage n'a pas confirmé le panneau (« Reprendre » non détecté), la couverture reste celle des tests `lot33.test.ts` ; l'overlay est resté intact.

### Captures (844×390)

- **Casino War — faites** sur le code final en local (`?war=tie`, `?war=tie-win`, `?war=tie-lose`, vues 2D) : `shots/lot34-war-choix-844x390.png`, `shots/lot34-war-abandon-844x390.png`, `shots/lot34-war-bataille-gagnee-844x390.png`, `shots/lot34-war-bataille-perdue-844x390.png` et copies `shots/lot35-war-*.png` (4 fichiers). Les quatre états sont distincts : choix (égalité 8♠/8♥), Abandon, Bataille gagnée (K♣ contre 5♦), Bataille perdue (5♣ contre K♦).
- **Abattage entre amis — NON capturé** : le plafond de 8 appels navigateur du lot a été atteint avant de pouvoir ouvrir deux contextes isolés sur le déployé ; sur le serveur local, un second contexte isolé reçoit une page 403 (« preview privée ») car seul le contexte signé du panneau navigateur a l'accès. Aucune capture `lot34-p2p-abattage-*` / `lot35-p2p-abattage-*` n'a été produite. Reste à refaire sur le site déployé public avec deux contextes.
- Capture du bug classic-slots après rotation non enregistrée (le screenshot a échoué dans le délai de l'appel) ; les mesures ci-dessus documentent le résultat.

### Version en ligne, tests et build

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : **1 216 tests / 121 fichiers verts** (dont `lot35.test.ts`, 3 tests).
- `npm run build` : vert ; build local CSS `assets/index-a_gQ_I3K.css`, JS `assets/index-DD9bdU4Y.js`.
- **Commit / push / déploiement** : commit code `7af9c599d4c709fa963e7308e7cbb012cf7ae146` (« Lot 35 : pupitre machine apres rotation, tests et captures War »), `deploy.yml` vert ; `version.json` du déploiement code : **`my2ww1zl-r3eij6`**, `builtAt 2026-12-25T11:33:05.582Z`. Un redéploiement automatique suit la création du helper de documentation (même code) : la version en ligne finale est indiquée dans la réponse du lot.
- **Limites** : mesures sur serveur local avec zones sûres simulées, pas sur téléphone physique ; `--safe-bottom` valait 0 dans le premier passage paysage de craps/Stud/Cercle (les boutons restent dans l'écran et remontent avec une barre basse comme mesuré sur baccara) ; P2P non capturé ; GD et The Last Call non touchés, budgets de performance inchangés.

## Section 37 — Lot 36 : « Répéter » sur Caribbean Stud, Three Card Poker et Casino War, reprise de table après refresh

### 1. « Répéter la dernière mise » sur les trois tables du Cercle et de la guerre

- **Avant (constat lot 35)** : Caribbean Stud, Three Card Poker et Casino War n'avaient aucun bouton « Répéter » (pause seulement) ; pause mesurée 48×48 en 390×844 et 46×46 en 844×390 ; aucune autre action de répétition.
- **Implémentation** : `lastAnte` / `lastTieBet` (Cercle) et `lastAnte` / `lastPairPlus` (Stud) enregistrés uniquement quand `deal()` engage la manche ; action `repeatLastBets()` qui remet les mises exactes sans aucun appel bancaire (`bankStake`/`bankCredit` absents de l'action) ; bouton `className=\"p34-btn lot33-repeat\"` dans le pupitre 3D (`repeat-<game>-3d`) et dans l'overlay 2D (`repeat-<game>`), libellé `Répéter · X RC` (X = mise totale de la manche précédente), texte « Répéter » et `disabled` tant qu'aucune mise précédente n'existe (ou si la mise dépasse le solde), hauteur 44 px minimum (règle `.lot33-repeat` du lot 33 bis). Casino War : X = Ante + pari d'égalité ; Three Card Poker : X = Ante + Pair Plus.
- **Mesures après (code final, serveur local, zones sûres simulées : portrait haut 47 / bas 34, paysage gauche/droite 44 / bas 21 ; tous les boutons sont dans l'écran)** :

| Table | 390×844 avant manche | 390×844 après manche | 844×390 après manche | Distribuer / pause |
|---|---|---|---|---|
| Caribbean Stud | « Répéter » désactivé 84×44 `[80,643,164,687]` | « Répéter · 50 RC » 130×44 `[57,643,187,687]` | 130×44 `[219,279,348,323]` | 214×53 `[88,694,302,747]` / pause 48×48 `[334,398,382,446]` ; paysage 214×53 `[502,275,716,328]` / pause 46×46 `[748,172,794,218]` |
| Casino War | « Répéter » désactivé 84×44 `[80,643,164,687]` | « Répéter · 25 RC » 129×44 `[57,643,186,687]` | 129×44 `[219,279,348,323]` | 214×53 `[88,694,302,747]` / pause 48×48 `[334,398,382,446]` ; paysage 214×53 `[502,275,716,328]` / pause 46×46 `[748,172,794,218]` |
| Three Card Poker | « Répéter » désactivé 84×44 `[226,643,310,687]` | « Répéter · 50 RC » 130×44 `[204,643,333,687]` | 130×44 `[336,279,466,323]` | 272×53 `[59,694,331,747]` / pause 48×48 `[334,398,382,446]` ; paysage 272×53 `[473,275,745,328]` / pause 46×46 `[748,172,794,218]` |

- **Preuve d'un seul débit (clics réels sur les boutons, solde lu dans le portefeuille)** :
  - Caribbean Stud : `9925 → 9925` (1er clic Répéter) `→ 9925` (2e clic) `→ 9875` (Distribuer, −50 RC, étape `decision`).
  - Casino War (forcé égalité `?war=tie`, sans pari d'égalité) : `9862 → 9862 → 9862 → 9837` (Distribuer, −25 RC, étape `tie`).
  - Three Card Poker : `9787 → 9787 → 9787 → 9737` (Distribuer, −50 RC, étape `decision`).
  - Deux clics sur « Répéter » ne débitent donc rien ; la manche suivante débite exactement une fois.

### 2. Reprise de la table après verrouillage ou refresh

- **Module `src/games/sessionPersist.ts`** : clés `royale-casino:v2:session-table` (blackjack, roulette) et `royale-casino:v2:session-slot` (`classic-slots`), une seule session active à la fois ; lecture/écriture tolérantes aux erreurs et au stockage indisponible. Aucun appel à `bankStake`, `bankCredit` ou `setBetting` n'est fait à la restauration.
- **Blackjack** : sauvegarde `bjBet`, `bjLastBet`, `bjRound` (seulement si `phase !== 'settled'`), `bjShoe`. À la reprise : manche en cours restaurée (cartes, étape `player`/`dealer`/`insurance`), `bjBet` = mise initiale de la manche, `bjLastBet` conservé ; si la manche était déjà réglée, `bjRound = null`, `bjBet = bjLastBet` (dernière mise seulement, pas de gain repris), solde inchangé.
- **Roulette** : sauvegarde mises en préparation, `rouletteLastBets`, phase, résultat, mise engagée et jeton de tour. À la reprise : préparation restaurée telle quelle sans débit ; tour `spinning` restauré avec son résultat et réglé une seule fois par le mécanisme existant (`finishRoulette`), sans double crédit ; manche `result` → phase `betting`, `rouletteBets = rouletteLastBets` (dernière mise préparée), `rouletteResult = null`, aucun crédit/débit.
- **classic-slots** : sauvegarde `betPerLine`, `activeLines`, `lastSpinBet`, phase. À la reprise : machine, mise en préparation et `lastSpinBet` restaurés sans débit/crédit ; un tour interrompu pendant `spinning` n'est pas rejoué (pas de gain ni de remise en jeu à la restauration), la dernière mise reste disponible pour « Répéter ». Les tables et machines hors périmètre ne sont jamais sauvegardées.
- **Restauration automatique (`App.tsx`)** : au chargement sans `?table=`/`?slot=`, lit la session et ouvre la même table (blackjack/roulette) ou `classic-slots` après `teleportToRoom`, sans toucher au solde.
- **Bug détecté et corrigé** : lors de la vérification sur le déployé `my2xueij-cfuakh`, un refresh après une main de blackjack rouvrait bien la table et conservait le solde (`12249 RC`) mais repartait sur une mise neuve (`bjLastBet = 0`, main perdue) : `teleportToRoom()` appelle `leaveTable()`/`leaveMachine()` au démarrage et le nouvel abonnement de sauvegarde effaçait la session avant sa lecture. Correctif : les abonnements ignorent un `leaveTable()`/`leaveMachine()` sans table/machine ouverte (`state.tableId === prev.tableId && state.kind === prev.kind`, idem `machineId`). Test dédié ajouté dans `lot36.test.ts`.
- **Tests unitaires `src/ui/__tests__/lot36.test.ts` (13 tests)** : présence des boutons et classes/libellés ; répétition sans débit et débit unique pour les trois tables ; blackjack main en cours restaurée puis réglée une seule fois, manche réglée → dernière mise seulement, mise préparée ; roulette préparation, tour en cours crédité une seule fois, manche réglée → dernière mise préparée ; `classic-slots` mise + dernier tour sans crédit/débit ; périmètre fermé (baccara, `royal-five` non sauvegardés) ; téléportation au démarrage sans perte de sauvegarde. La vérification navigateur du correctif final n'a pas pu être refaite (plafond de 8 appels navigateur atteint).

### Captures

- `shots/lot36-caribbeanstud-390x844.png`, `shots/lot36-caribbeanstud-844x390.png`
- `shots/lot36-casinowar-390x844.png`, `shots/lot36-casinowar-844x390.png`
- `shots/lot36-threecard-390x844.png`, `shots/lot36-threecard-844x390.png`

### Tests, build, commits et version en ligne

- `npx tsc -b` : **0 erreur**.
- `npx vitest run` : **1 229 tests / 122 fichiers verts** (dont `lot36.test.ts`, 13 tests).
- `npm run build` : vert (JS local `assets/index-XVJJQ1cF.js`, CSS `assets/index-a_gQ_I3K.css`).
- **Commits code** : `c9d328fcbc9c9218d4fc2c5d82da1150610a5254` (« Lot 36 : Repeter sur Cercle/War et reprise de table apres refresh ») puis `3723011acd7f7622e666af1327b6eac819372442` (« Lot 36 : la teleportation au demarrage ne perd plus la session sauvegardee ») ; déploiements `deploy.yml` verts.
- **Version en ligne finale** : `version.json` **`my2ym4mg-sogv87`**, `builtAt 2026-12-25T12:21:21.720Z` ; assets en ligne `assets/index-DxMB0_p4.js` et `assets/index-a_gQ_I3K.css`.
- **Vérifié sur le déployé public avec `?v=lot36-deploy-1`** : `?table=blackjack` ouvre la table, la mise par défaut et « Répéter » désactivé (84×44) sont présents, `Distribuer · 50 RC` débite 50 RC et enregistre la session (`bjBet=50, bjLastBet=50, phase=player, 2 cartes`). Après rechargement sans paramètre, la table était rouverte et le solde inchangé, mais le bug de téléportation ci-dessus a été constaté puis corrigé ; le comportement final corrigé est couvert par les tests unitaires et le build déployé `my2ym4mg-sogv87`, sans nouveau test navigateur (plafond atteint).
- **Limites** : mesures et captures réalisées sur serveur local avec zones sûres simulées (pas de téléphone physique) ; vérification navigateur de la reprise après refresh sur le déployé final non refaite après le correctif ; reprise roulette et `classic-slots` validée par tests unitaires seulement en navigateur ; GD, The Last Call et budgets de performance non touchés.

## Section 38 — Lot 37 : reprise roulette vérifiée, bouton « Reprendre ta partie » sur l'accueil et plein écran téléphone

### 1. Reprise de la roulette après F5 (vérifiée sur le déployé public)

- **Scénario sur `https://aless-m28.github.io/Gamble/?table=roulette&v=lot37a2`** (version `my2ze4gi-g3p1tt`, viewport 390×844, stockage vidé puis `?v=lot37a1`) : mises de 10 RC sur Rouge, 10 RC sur Noir et 10 RC sur le Plein 0 (total 30 RC), puis clic sur « Lancer la bille · 30 RC ».
- **Avant F5** : le portefeuille passe de 10 000 à **9 970 RC** (−30, un seul débit) ; la session `royale-casino:v2:session-table` est en `roulettePhase: "spinning"`, `rouletteBets` = les 3 mises (total 30), `roulettePendingStake: 30`, `rouletteSpinToken: 1`, `rouletteResult.result: 32` (retour précalculé 20 RC), libellé « La bille tourne… ».
- **Après F5** (rechargement de la même URL avec `?table=roulette`) : la table se rouvre directement, la session est toujours `spinning` avec les mêmes 3 mises, `roulettePendingStake: 30`, `rouletteSpinToken: 1` et le résultat 32 ; le solde reste **9 970 RC** (aucun débit supplémentaire, mise non perdue) et « La bille tourne… » est toujours affiché.
- **Règlement** : après 8 s, la session passe à `roulettePhase: "result"`, `rouletteBets` est vidé, `rouletteLastBets` garde les 3 mises et le solde est **9 990 RC** (9 970 + 20 de retour du Rouge, le Noir et le 0 sont perdants, soit un net de −10 sur le tour). Une récompense de succès de +200 RC (« Récompenses de succès ») est créditée séparément au même moment, soit **10 190 RC**. À 12 s le solde est toujours **10 190 RC** (aucun second crédit), `tableHistory` contient **une seule** entrée roulette (`staked: 30`, `returned: 20`, `net: -10`, `balanceAfter: 9990`). Le tour est donc réglé **une seule fois** après F5.
- Capture : `shots/lot37-roulette-reprise-390x844.png`.

### 2. Bouton « Reprendre ta partie » sur l'accueil

- **Implémentation** : `src/games/resumeSession.ts` (`resumeSavedSession()`) lit `readPersistedSession()`, entre en jeu si besoin, téléporte vers la salle de la table, réécrit l'instantané après la téléportation (qui appelle `leaveTable`/`leaveMachine`) puis appelle `enterTable()`/`enterMachine()` — même mécanique que la restauration du lot 36, sans aucun appel bancaire (`bankStake`, `bankCredit`, `settleTableRound` absents du module). `sessionPersist.ts` émet l'événement `royale-session-change` à chaque écriture/effacement ; `MainMenu.tsx` lit `readPersistedSession()` et écoute cet événement ainsi que `storage`. Le bouton `data-testid="resume-session"` (« ▶ Reprendre ta partie ») n'est rendu que si `hasSession` est vrai. `PauseMenu.tsx` (`quitToMenu`) conserve l'instantané de table/machine avant `resetPlayer()` puis le réécrit, pour que l'accueil puisse proposer la reprise.
- **Preuve sur le déployé `my2ze4gi-g3p1tt`** :
  - Accueil sans sauvegarde (`?v=lot37c1`, stockage vidé puis `?v=lot37c2`) : `resume-session` **absent**, aucune session.
  - `?table=blackjack&v=lot37c3` : clic « Distribuer · 50 RC » → solde 10 000 → **9 950 RC**, session `kind: "blackjack"`, `tableId: "bj-1"`, `bjBet: 50`, `bjRound.phase: "player"`.
  - Pause (`pause-fab`) puis « Retour au menu principal » : l'accueil s'affiche avec le bouton **« ▶ Reprendre ta partie »**, la session est conservée (`bjBet: 50`, `phase: "player"`) et le solde passe à **10 150 RC** (récompense de succès de +200 RC créditée au retour à l'accueil, sans rapport avec la reprise).
  - Clic sur « Reprendre ta partie » : la table blackjack revient directement, `bjBet: 50`, `bjRound.phase: "player"` et le solde reste **10 150 RC** (delta 0 : la reprise ne débite rien).
  - Test unitaire avec succès/carrière neutralisés : solde 9 900 avant sauvegarde → 9 900 après reprise. Sans sauvegarde, `resumeSavedSession()` renvoie `null` et ne change ni écran ni solde.
- Capture : `shots/lot37-accueil-reprendre-390x844.png`.

### 3. Bouton « Plein écran » (HUD tables, machines, hall et accueil)

- **Implémentation** : `src/ui/FullscreenButton.tsx` détecte l'API Fullscreen native (`requestFullscreen`, `webkitRequestFullscreen`, `msRequestFullscreen`), sinon le repli iOS `is-pseudo-fullscreen` (classe CSS + touche Échap), sinon renvoie `null` (bouton masqué). Le bouton `data-testid="fullscreen-btn"` fait 44×44 px, `aria-label` « Plein écran » / « Quitter le plein écran », bascule par second appui, et **Échap** est intercepté en phase de capture : il quitte le plein écran et bloque le raccourci de table qui fermerait la table. Aucun écouteur de rotation ne recharge la table. Rendu : `FullscreenButton` dans `MainMenu` (variante `.fs-btn` dans `.menu__top-right`) et dans `App` en jeu (`.fs-fab` fixe, au-dessus du HUD, quand `inMachine || inTable || studOpen || cercleOpen || (room === 'hall' && !hudHidden)`). CSS `src/styles/lot37.css` : `.fs-fab` `left: calc(8px + var(--safe-left))` en portrait et `calc(6px + var(--safe-left))` en paysage ≤ 520 px de haut, `top: 50%`, 44×44 px.
- **Mesures sur le déployé `my2ze4gi-g3p1tt`** (rectangles `[x, y, right, bottom]`, tous dans l'écran) :

| Contexte | 390×844 | 844×390 |
|---|---|---|
| Table blackjack (`.fs-fab`) | 44×44 `[8, 400, 52, 444]` | 44×44 `[6, 173, 50, 217]` |
| Accueil (`.fs-btn`) | 44×44 `[126, 76, 170, 120]` | 44×44 `[479, 20, 523, 64]` |
| Machine classic-slots (`.fs-fab`) | non mesuré séparément (même règle `.fs-fab`) | 44×44 `[6, 173, 50, 217]` |
| Hall (`.fs-fab`) | non mesuré séparément (même règle `.fs-fab`) | non mesuré séparément (même règle `.fs-fab`) |

- **Plein écran et rotation (table blackjack, déployé `my2ze4gi-g3p1tt`)** : clic sur le bouton → `document.fullscreenElement` vrai, libellé « Quitter le plein écran », classe `fs-fab is-active`, même nœud DOM `.bj` (table non rechargée), solde 10 150 et session `bjBet: 50`, `phase: "player"` inchangés. Passage en 844×390 → toujours plein écran, même nœud DOM, session et solde inchangés. Second clic → `fullscreenElement` faux, libellé « Plein écran », même nœud DOM. Un nouveau clic puis Échap a révélé que le raccourci Échap de la table fermait la table au lieu de quitter le plein écran ; corrigé par le listener capture décrit ci-dessus (test `lot37.test.ts`), **non re-vérifié en navigateur après ce correctif** (plafond de 8 appels navigateur atteint).
- Captures : `shots/lot37-plein-ecran-table-390x844.png`, `shots/lot37-plein-ecran-table-844x390.png`.

### 4. Tests, build, commits et versions

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : **1 236 tests / 123 fichiers verts** (dont `src/ui/__tests__/lot37.test.ts`, 7 tests : détection native/iOS/non supporté, CSS 44 px + zone sûre, API Fullscreen + Échap capture, bouton accueil conditionnel et sans opération bancaire, reprise blackjack sans changement de solde, reprise roulette gagnante réglée une seule fois, reprise classic-slots sans crédit/débit).
- `npm run build` : vert (JS local `assets/index-CfItVgmQ.js`, CSS local `assets/index-BRb5DUL9.css`).
- **Commits code** : `75aa7297784dd6a31e6d566336aa7c99608bd1e8` (lot 37 reprise accueil et plein écran) puis `53dae4365f8056d220ab9b9ae26e06b2126a86b1` (Échap quitte le plein écran sans fermer la table) ; `deploy.yml` verts.
- **Versions déployées** : code `my2ze4gi-g3p1tt` (`builtAt 2026-12-25T12:43:08.023Z`), correctif Échap `my2zz8u0-bq1j1i` (`builtAt 2026-12-25T12:59:33.261Z`). Le commit de documentation déclenche un dernier redéploiement à code identique : la version finale est indiquée dans la réponse du lot.
- **Limites** : vérifications navigateur faites en émulation mobile Chromium sur le déployé public, pas sur téléphone physique ; repli iOS non testé sur un vrai iPhone (seulement test unitaire de détection) ; hall et classic-slots non mesurés séparément en 390×844, hall non mesuré en 844×390 (même composant/règle `.fs-fab` que la table) ; Échap natif corrigé après le dernier appel navigateur, non re-vérifié en navigateur ; GD, The Last Call et budgets de performance non touchés.

## Section 39 — Lot 38 : reprise sans crédit, plein écran dans le HUD du hall, retour haptique et 5 succès mobiles

### 1. « Reprendre ta partie » réellement utilisable

- **Accueil au démarrage avec sauvegarde** : l'effet d'auto-reprise de `src/ui/App.tsx` (qui sautait l'accueil) est supprimé. `MainMenu.play()` (« Jouer ») appelle `clearPersistedSessions()` puis `setHasSession(false)` avant `enterGame()` : repartir à zéro efface proprement la sauvegarde. Le bouton `resume-session` reste rendu uniquement quand `readPersistedSession()` trouve une sauvegarde.
- **Quitter en cours de main garde la sauvegarde** : `tableStore.leaveTable(options?: { preserve?: boolean })` ; en mode `preserve`, tous les règlements, remboursements et abandons (roulette, baccara, craps, blackjack, poker) sont sautés et seul l'état d'affichage est vidé. `Game.resetPlayer(preserveSession)` transmet `preserve` à `leaveTable`. `PauseMenu.quitToMenu` appelle `game.resetPlayer(true)` puis réécrit l'instantané table/machine ; `TableGame` (bouton « Quitter la table » et événement `royale-leave-table`) et `backToHall` capturent l'instantané, quittent avec `{ preserve: true }` et le réécrivent.
- **Aucun changement de solde à la reprise, même avec un succès en attente** : `profileStore` expose `withResumeGuard(fn)` ; tant que le guard est actif, `recordGame` et `refreshAchievements` retournent immédiatement (aucune récompense de succès en attente ne peut être créditée). `resumeSavedSession()` s'exécute entièrement sous ce guard, puis appelle `recordSessionResume()` : il incrémente `stats.sessionResumes`, débloque uniquement `ach-p52-mobile-resume` (XP, 0 RC) et n'appelle jamais la banque. Les 3 modules `haptics.ts`, `mobileAchievements.ts`, `mobileTracking.ts` sont ajoutés et branchés.

### 2. Plein écran dans le HUD du hall

- `src/ui/Hud.tsx` rend désormais `<FullscreenButton />` (classe `.fs-fab`, 44×44, masqué si l'API Fullscreen/le repli iOS est absent). `App.tsx` limite `showFullscreenFab` à `(inMachine || inTable || studOpen || cercleOpen)` pour éviter un doublon dans le hall. `FullscreenButton` appelle `noteFullscreenUsed()` après une activation native/iOS réussie (succès « premier plein écran »).
- **Mesures sur le déployé `my319hcd-1wp7ch` (émulation Chromium)** : hall 390×844 → `.fs-fab` 44×44 à `[8, 400, 52, 444]`, `sw=iw=390`, `sh=ih=844`, un seul `.fs-fab` ; hall 844×390 → 44×44 à `[6, 173, 50, 217]`, dans l'écran ; machine `classic-slots` 390×844 → 44×44 à `[8, 400, 52, 444]`, un seul bouton. Captures : `shots/lot38-hall-390x844.png`, `shots/lot38-hall-844x390.png`, `shots/lot38-classic-slots-390x844.png`.

### 3. Retour haptique réglable et 5 succès mobiles

- **`src/haptics.ts`** : `HAPTIC_PATTERNS` = mise `20` ms, cartes `30` ms, gain `[18, 40, 18]` (2 impulsions), jackpot `[40, 50, 40, 50, 90]` (motif long). `useHapticsStore` persiste l'interrupteur dans `royale-casino:v2:haptics` (actif par défaut) ; `hapticFeedback()`/`vibratePattern()` ne font rien si l'interrupteur est coupé ou si `navigator.vibrate` est absent. `mobileHarden.haptic()` respecte aussi l'interrupteur.
- **Réglage** : `AudioPanel.tsx` (section Son/Jeu du menu pause) ajoute le bouton `data-testid="haptics-toggle"`, `aria-pressed`, libellé « 📳 Retour haptique : activé/désactivé », aide sur les motifs ou sur l'absence de `navigator.vibrate` ; style 44 px dans `src/styles/lot38.css` importé par `main.tsx`.
- **Déclencheurs réels** : `hapticFeedback('bet')` sur les mises (roulette, blackjack, baccara, craps, Cercle, Stud, spin machine), `hapticFeedback('deal')` à la distribution (blackjack, baccara, Cercle, Stud), `noteSettledRound()` sur les règlements (tables, machines, Cercle, Stud) pour gain/jackpot et les compteurs `mobileHands`, `landscapeHands`, `hapticWins`.
- **5 succès réels** (`src/progression/mobileAchievements.ts`, importés par `engine.ts`) : `ach-p52-mobile-fullscreen` (Ouvrir le plein écran sur téléphone), `ach-p52-mobile-landscape` (Terminer une main en paysage), `ach-p52-mobile-10-hands` (10 mains sur mobile), `ach-p52-mobile-haptic-win` (Gagner avec le retour haptique actif), `ach-p52-mobile-resume` (Reprendre une partie sauvegardée). XP 50 à 80, aucun `reward` RC. Compteurs ajoutés à `AchievementStats`/`ProfileStats` (`emptyStats`, `sanitizeProfile`).
- **Vérifié sur le déployé `my319hcd-1wp7ch`** : accueil avec sauvegarde `session-table` → `app--menu` et bouton « ▶ Reprendre ta partie » visible ; accueil sans sauvegarde → bouton absent ; dans le menu pause, `haptics-toggle` présent avec `aria-pressed="true"` et libellé « 📳 Retour haptique : activé », clic → `aria-pressed="false"`, libellé « désactivé », `localStorage['royale-casino:v2:haptics'] = "0"`.

### 4. Tests, build, commits et versions

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : **1 246 tests / 124 fichiers verts** (dont `src/ui/__tests__/lot38.test.ts`, 10 tests : `leaveTable({preserve:true})` sans règlement ni historique, sauvegarde des sorties PauseMenu/TableGame/backToHall, reprise blackjack sans changement de solde avec succès en attente (solde inchangé, XP +50, seul le succès de reprise validé), « Jouer » efface, motifs haptiques exacts et toggle persistant, absence d'API `vibrate`, déclencheurs stores, réglage 44 px, 5 succès sans RC et déblocage par compteurs).
- `npm run build` : vert (JS local `assets/index-Iyz6MDhT.js`).
- **Commits** : code `36e36c763431ded0b3c1ee06c282748751b5c3af` (« Lot 38: reprise sans credit, plein ecran hall, haptique et succes mobile »), helper `8a07ce4472c61be7e178cfa4b498dbe30f1926dc`, retrait helper `55d70b69e62fdfdeab8d9c4b854be17365beaed5` ; puis commit documentation. Version déployée du code : `my319hcd-1wp7ch` (`builtAt 2026-12-25T13:35:30.606Z`).
- **Limites (non vérifié sur le déployé)** : le scénario navigateur complet « quitter en cours de main → reprise avec succès en attente » n'a pas abouti sur le déployé (clics précoces sur l'accueil encore en chargement, puis plafond de 8 appels navigateur atteint) ; il est couvert par les tests unitaires `lot38.test.ts`. De même, l'effacement par « Jouer » d'une sauvegarde existante, les vibrations réellement émises (20/30/gain/jackpot) et le déblocage des 5 succès sur le déployé ne sont couverts que par les tests unitaires ; le toggle et son stockage ont été vérifiés en navigateur. Captures de reprise/table non conservées (les captures prises pendant le script interrompu montraient l'accueil) ; mesures en émulation Chromium 390×844/844×390, pas sur téléphone physique ; repli iOS non testé sur iPhone ; GD, The Last Call et budgets de performance non touchés.

## Section 40 — Lot 39 : reprise étendue (roulette, machines, Cercle/Stud) et pause auto en arrière-plan

### 1. Reprise étendue à toutes les sauvegardes persistées

- **Clés séparées** dans `src/games/sessionPersist.ts` : `session-table` (tableId/kind, dont blackjack et roulette), `session-slot` (`classic-slots`, `royal-five` : mise et dernier tour), `session-cercle` (Caribbean Stud, Casino War : état complet sérialisable de la main), `session-stud` (Three Card Poker, Let It Ride : état complet). Chaque écriture supprime les trois autres clés ; `clearPersistedSessions()` efface les quatre ; `readPersistedSession()` reconnaît les quatre types.
- **Règle unique** : quitter en cours de main garde le snapshot, sans règlement, sans remboursement et sans RC crédité ni débité. Les abonnements `slotStore`, `cercleTableStore` et `studTableStore` écrivent en continu et **ne suppriment pas** la sauvegarde quand la machine/table passe à `null` (sortie en cours de main). `Game.handleBackButton` (Échap) sur une table utilise `leaveTable({ preserve: true })` puis réécrit le snapshot ; `PauseMenu` et `backToHall` capturent/réécrivent les quatre types avant sortie.
- **Accueil et « Jouer »** : `MainMenu.play()` appelle `clearPersistedSessions()` ; « ▶ Reprendre ta partie » s'affiche au démarrage si `readPersistedSession()` trouve une sauvegarde. `resumeSavedSession()` retourne `'table' | 'slot' | 'cercle' | 'stud' | null`, réécrit le snapshot après `teleportToRoom`, hydrate le store puis ouvre la table/le cercle/le stud ; il appelle `recordSessionResume()` (XP seulement, aucun reward RC).

### 2. Pause automatique sur téléphone et minuteur multi gelé

- **App** (`src/ui/App.tsx`) : nouvel effet sur `visibilitychange` (`hidden`) et `pagehide` ; si `isMobileExperience()` et que l’écran est en jeu, `setPaused(true)` ouvre le menu pause (y compris quand un overlay Cercle/Stud avait déjà `paused: true` mais `panel: null`) et `exitPointerLock()` est appelé. La main reste en place ; la reprise se fait par « Reprendre ».
- **Minuteurs de table** (`src/ui/table/TableGame.tsx`) : les délais de règlement (roulette 5600 ms, blackjack 950 ms, baccara 600 ms, poker bot 950 ms, craps 2100 ms) sont gardés par `paused` et relancés à la reprise.
- **Banque de temps multi** : `src/net/p2p/pausableClock.ts` (`pausableNow()`) pour les compte à rebours d’interface (`useRemaining` de blackjack, poker, roulette en ligne) ; `HostEngine.pauseTimers(ms)` décale `deadline`, `actAt`, `disconnectedAt` et `nowMs` ; `onlineStore` mémorise `hostHiddenAt`, ne tick pas quand `document.visibilityState === 'hidden'` et appelle `pauseTimers(delta)` au retour. Aucun changement des règles ni des messages du multi entre amis.

### 3. Vérifications sur le déployé `my32j3vh-03xnn3`

- **Vraie sauvegarde classic-slots et « Jouer »** (émulation Chromium 844×390) : un tour réel sur `classic-slots` crée `session-slot` (longueur 155) ; au retour à l’accueil avec `?v=lot39e`, le bouton « ▶ Reprendre ta partie » est présent et actif, la sauvegarde existe. Clic sur « Reprendre » → la machine revient (`slot: true`, `.spin-btn` présent), `sessionResumes` passe de 0 à 1 et le succès `ach-p52-mobile-resume` est débloqué. Retour accueil (`?v=lot39f`) : « Reprendre » présent ; clic sur « Jouer » → les quatre clés `session-table`, `session-slot`, `session-cercle`, `session-stud` sont `null`.
- **Succès téléphone** (profil `localStorage['royale-casino:v2:profile']`) :
  - `ach-p52-mobile-fullscreen` : plein écran réel du hall en 844×390 (`.fs-fab` 44×44, rectangle `[6, 173, 50, 217]`, dans l’écran ; bandeau tournoi `[258, 118, 329, 28]`, sans chevauchement) obtenu par activation clavier Entrée sur le bouton focalisé → `document.fullscreenElement` = `HTML`, bouton `is-active`, `fullscreenOpens: 1`, succès débloqué. Le clic souris headless n’avait pas déclenché l’API au premier essai.
  - `ach-p52-mobile-10-hands` et `ach-p52-mobile-landscape` : compteur `mobileHands` préparé à 9, puis un tour classic-slots réel terminé en 844×390 → `mobileHands: 10`, `landscapeHands: 1`, succès « 10 mains » et « paysage » débloqués.
  - `ach-p52-mobile-haptic-win` : baccarat `?table=baccarat&force=payout` en 844×390, `navigator.vibrate` espionné (retour `true`), haptique activée : mise Joueur + « Distribuer » → gain (solde 10 170 → solde crédité, `wins: 1`), appels vibrés `[20, 30, [18, 40, 18]]` (mise, donne, gain), `hapticWins: 1`, succès « Gain vibré » débloqué. Le toast « Neuf naturel (+200 RC) » vient d’un succès baccarat existant, pas des succès mobiles (XP seule) ni de la reprise.
  - `ach-p52-mobile-resume` : débloqué par la reprise classic-slots ci-dessus.
- **Interrupteur haptique** : dans le menu pause de classic-slots, `haptics-toggle` présent avec `aria-pressed="true"` ; clic → `aria-pressed="false"`, `localStorage['royale-casino:v2:haptics'] = "0"`. Avant extinction, un tour réel appelle `navigator.vibrate([20])` ; après extinction et reprise, un nouveau tour réel n’appelle plus `navigator.vibrate` (`[]`). Seul l’appel est vérifié, pas la vibration physique.
- **Captures** : `shots/lot39-home-reprise.png`, `shots/lot39-classic-slots-paysage.png`, `shots/lot39-hall-844x390.png`, `shots/lot39-baccarat-gain-haptique.png`.

### 4. Tests, build, commits et versions

- `npx tsc -b` : 0 erreur.
- `npx vitest run` : **1 254 tests / 125 fichiers verts** (dont `src/ui/__tests__/lot39.test.ts`, 8 tests : reprise royal-five, sortie classic-slots en cours conservée, Caribbean Stud et Casino War, Three Card Poker, une seule sauvegarde à la fois + « Jouer » efface, pause auto source, banque de temps multi avec `pauseTimers`). `src/ui/__tests__/lot36.test.ts` mis à jour (machine hors périmètre `double-bonus` à la place de `royal-five`).
- `npm run build` : vert (JS local `assets/index-4Z_udMnb.js`).
- **Commits code** : `080fd0a4a60f43a66176eede33649b55df971091` (« Lot 39: reprise etendue des sauvegardes et pause auto en arriere-plan »), helper `4988be2b9e66510e3c0bb5a8e2bf236e195c02b1`, retrait helper `04231db403b4f6fdab667a6d4bd74a89bf75b490` ; puis commit documentation. Version déployée du code : `my32j3vh-03xnn3` (`builtAt 2026-12-25T14:10:59.281Z`). Le commit de documentation déclenche un dernier déploiement à code identique.
- **Limites (non vérifié sur le déployé)** : vérifications navigateur en émulation Chromium 390×844/844×390 sur le déployé public, pas sur téléphone physique ; le passage réel en arrière-plan (`visibilitychange`/`pagehide`) et la reprise automatique au retour n’ont pas été déclenchés dans un vrai onglet caché (couverts par les tests unitaires de source) ; le minuteur de la banque de temps multi n’a pas été chronométré en ligne sur le déployé (test unitaire `pauseTimers` uniquement) ; les reprises roulette, royal-five, Caribbean Stud, Casino War et Three Card Poker sont couvertes par `lot39.test.ts` mais pas rejouées en navigateur (le scénario navigateur a porté sur classic-slots, baccarat et l’accueil) ; le compteur `mobileHands` a été préparé à 9 avant le tour réel qui a débloqué le succès « 10 mains » ; le plein écran a été obtenu par clavier (Entrée), pas par clic souris headless ; vibration physique non testée ; GD, The Last Call et budgets de performance non touchés.
