# Royale Casino

Casino 3D multijoueur jouable dans le navigateur (PC et mobile), en **monnaie virtuelle uniquement** : les Royal Chips sont offerts et n’ont aucune valeur réelle. Aucun dépôt, aucun retrait, aucun paiement.

**Version : Phase 39 — Boutique du Royale et trois nouvelles salles (21 salles, carte 13 × 3) : 81 articles en 6 catégories (décors, tenues & accessoires, objets de table, thèmes d’interface, consommables, collection & luxe) avec achats/équipement persistants et effets réels en jeu ; trois nouvelles salles thématiques (Néon 80, La Terrasse Vista, Le Club High-Roller) ; correctif des murs séparateurs nord et collisions normalisées ; 26 nouveaux tests (66 fichiers, 723 tests front, 93 tests serveur) ; vérifié sur le déployé. Détail : [docs/PHASE39.md](docs/PHASE39.md).**

_Phase 38 (archive) : ambiance sonore dans les 18 salles (19 thèmes distincts : 18 salles + couloir, 6 nouveaux thèmes, volumes 60/35/60 %, pas et SFX par surface, déblocage au premier geste réel) ; rendu par shaders en qualité moyenne/haute (poussière et étincelles animées, 60 points par salle, eau du Lagon à caustiques animées, bar enrichi : pompes en laiton, verres en cristal, cocktail devant le tabouret) sans alourdir la qualité faible ; plans retravaillés (Salle des Dés : colonnes au fond, fauteuils aux coins de l’entrée, banquettes centrales supprimées ; 18 salles sans zone isolée, 0 cellule isolée à la Salle des Dés contre 410 avant ; bar : table basse rapprochée, PNJ décalé) ; s’asseoir au bar (tabouret central, commander un verre à 25 RC, discuter avec le barman, se lever) et entrer dans le bassin du Lagon (se détendre, rouvrir les yeux, sortir) avec caméras dédiées et overlay ; 15 nouveaux tests (64 fichiers, 697 tests front, 93 tests serveur) ; JS initial déployé 225 689 o gzip -9 ; vérifié sur le déployé (sonde audio, bar, bassin, shaders en élevé, plan).**

## Phase 39 — Boutique du Royale et trois nouvelles salles (résumé)

- **Boutique du Royale** : **81 articles** uniques en 6 catégories — Décors 17, Tenues & accessoires 18, Objets de table 21 (dos de cartes 6, tapis 6, dés 4, jetons 5), Thèmes d’interface 15 (accent 7, cadre 4, ambiance 4), Consommables 5, Collection & luxe 5 — de 25 RC à 1 000 000 RC ; 8 articles gratuits possédés d’office. `src/games/phase39/shop39.ts` (logique pure achat/équipement/retrait/consommables/paliers de luxe Invité → Bronze 50 000 → Argent 250 000 → Or 750 000 → Platine 1 500 000 → Diamant 3 000 000 RC, sanitize, save/load **`royale-casino:v2:boutique39`**) + `shop39Store.ts` (zustand, débit via la Banque Royale, hooks 3D) + `BoutiquePanel.tsx` / `phase39.css` ; ouvert depuis le menu principal (`🛍️ BOUTIQUE DU ROYALE`) et le menu pause. Effets réels : décors 3D du hall (7 emplacements) et des salles (totem, lanternes, buste) plus 5 pièces de luxe au hall (buste, voiture, diamant, jet, Suite Privée), avatar segmenté du hall avec tenue et accessoires attachés à la tête / au bras / au torse, dos de cartes / tapis (re-texture à chaud des tables déjà construites) / dés / jetons des tables 3D, thèmes CSS (`data-p39-*`), consommables (**verre offert au bar** 25 RC, **jeton de chance** 150 RC : +10 % du gain net d’une main de table gagnante avec mise, plafonné 500 RC, crédité à part sans modifier les RTP ; **relance du défi du jour** 120 RC ; **entrée VIP** Salle Prestige 500 RC ; **boost d’XP ×2** 300 RC), jamais consommés en mode démo. Vérifié sur le déployé : achats Statue d’argent 1 200 RC, Costume émeraude 2 200 RC, Dos de cartes Or royal 500 RC (5 056 102 → 5 052 202 RC), rechargement → les 3 restent équipés ; build final : tapis bordeaux 700 RC (5 051 502 RC, 12 possédés, 4 600 RC dépensés).
- **Trois nouvelles salles (21 au total, carte 13 × 3)** : **Néon 80** (salle 19, `x 96..108` nord, porte 102 : piste en shader animé, jukebox interactif, roulette + Duel High Card Néon 80), **La Terrasse Vista** (salle 20, `x 108..120` nord, porte 114 : shader ciel étoilé et skyline avec zoom, télescope interactif, blackjack + roulette), **Le Club High-Roller** (salle 21, `x 96..120` sud, porte 108 : panneau d’or en shader, concierge interactif, baccara + roulette) ; ambiances sonores et revêtements dédiés ; budgets par salle ≤ 2 lumières / 55 maillages / 50 000 triangles / 55 matériaux (tests), perf faible déployé : 93 / 100 / 68 appels (≤ 150). **Correctif** : murs séparateurs nord (bornes Z inversées, désormais bloquants) et normalisation des rectangles dans `CollisionSystem` ; textes 21 salles (menu, aide, crédits).
- **Tests et build** : **26 nouveaux tests** (`phase39.test.ts` boutique 15, `phase39.test.ts` salles 11). `npm test` : **66 fichiers, 723 tests front** ; 93 tests serveur ; `tsc`, `npm run build` et `deploy.yml` verts. Détail des commits et du build final : [docs/PHASE39.md](docs/PHASE39.md).
- **Vérifié sur le déployé** : boutique (3 achats + rechargement + achat tapis bordeaux, puis fedora et lunettes aviateur équipés et visibles sur la tête de l’avatar du hall), décors et avatar dans le hall, entrée à pied dans Néon 80 et Vista depuis le hall / couloir, aller-retour par la porte du High-Roller, jukebox (pulsation de la piste) / télescope (éclat de la skyline) / concierge déclenchés (toasts), main High Card gagnée (A♦ contre 3♣, +20 RC), table de baccara ouverte, 18 anciennes salles visitées via le plan (26–143 appels). Captures : `shots/p39-*.png` (14 fichiers, dont `p39-hall-accessoires.png` et `p39-neon80-juke.png`). Limites : FPS sans GPU, son à l’oreille non testé, High-Roller rejointe par le plan puis porte à pied, téléphone réel — détail dans [docs/PHASE39.md](docs/PHASE39.md).

## Phase 38 — Immersion des salles : son, shaders, plans, bar et piscine (résumé)

- **Son dans les 18 salles** : 6 thèmes ajoutés (`prestige`, `cabaret`, `lagoon`, `belvedere`, `studio`, `encheres`) → 19 thèmes distincts : les 18 salles (Hall Principal inclus) et le couloir Avenue Royale ; défauts `master 0,6 · music 0,35 · effects 0,6 · ambience 0,45` ; `unlock()` relance l’ambiance mémorisée au premier geste réel (un clic synthétique ne débloque pas) ; `stepSurfaceFor(room)` (bois, eau, marbre/moquette) ; nouveaux SFX `step`, `chipPush`, `potCollect`, `stool`, `orderDrink`, `splash`, `relaxChime` ; accroches pas (1,75 m), pot/jetons poker, règlement blackjack, dés craps, verre au bar, détente au bassin. Mesuré sur le déployé : `ctx 0` avant geste → `ctx 1, osc 8, buf 6` au clic réel → au Lagon `osc 26, buf 10` → entrée dans le bassin `osc 36, buf 12` (+10 osc / +2 buf : `splash(false)`) → détente `osc 65, buf 18` → sortie `osc 76, buf 21` ; assise au bar : `stool(false)` câblé. Détail : `docs/PHASE38.md`.
- **Shaders (qualité faible = version actuelle)** : `roomAtmosphere.ts` ajoute 1 `Points` + `ShaderMaterial` par salle (poussière/étincelles, teinte or + accent de salle, `uTime` dans `HallScene.update`), masqué en faible ; eau du Lagon en `ShaderMaterial` à caustiques animées ; bar : pompes laiton, verres cristal, seau à champagne, cocktail et deux verres devant le tabouret central ; échelle dorée du bassin. Élevé mesuré sur le déployé : Le Lagon 149 appels / 158 391 triangles / 60 points ; Salle des Dés 145 / 228 169 / 60 ; budgets `phase22.test.ts` verts.
- **Plans** : Salle des Dés — colonnes reculées à `z = minZ + 2,0` (−25), fauteuils aux coins de l’entrée (`z = −7,0`), banquettes centrales supprimées ; bar — table basse rapprochée du canapé (`tableX = bx − 12,2`), PNJ `bar-sitter-3` à `[24,2 ; 7,2]`. Test BFS des 18 salles (grille 0,25 m, rayon 0,38 m) : 0 zone isolée, micro-coins ≤ 40 cases tolérés (≤ 14 au total), spawns/portes/interactions atteignables ; Salle des Dés : 1 898 cellules libres, 1 898 atteignables, 0 isolée (plan avant/après par script : `shots/p38-plan-craps.png`). Cible d’interaction élargie pour les sièges de bar et l’entrée du bassin (`minDot − 0,16`, bonus `+0,35`).
- **Bar et piscine** : état `seat / seatSpot / poolRelax / barDrinks / seatMessage` et actions `sitAtBar / enterPool / leaveSeat / orderDrink / talkToBarman / togglePoolRelax` ; `DRINK_PRICE = 25` RC, répliques `BAR_LINES` ; prompts `E 🍸 S’asseoir au bar (tabouret central)` (seul le tabouret central est interactif, les deux autres sont occupés par des clients ; client supplémentaire attablé sur le canapé ouest) et `E 🏊 Entrer dans le bassin du Lagon` ; caméras dédiées (comptoir : fov 64, regard vers le barman ; bassin : fov 66, dans l’eau, regard vers le panneau LE LAGON, détente fov 72 + roulis) ; overlay `SeatOverlay` au-dessus de la barre de session, pointeur déverrouillé, `Échap` pour sortir, libération au voyage rapide/reset ; `TouchControls` masqués pendant la séance. Vérifié au clic souris réel sur le build final (`96bd5aa`) : bar (client attablé sur le canapé ouest, prompt → E → `Commander un verre · 25 RC` : 5 056 127 → 5 056 102 RC, « Ambiance +1 », message du barman, `Se lever` → overlay fermé, pointeur reverrouillé ; `Discuter` → réplique vérifié sur le build précédent `CcQ0FVYP`) et Lagon (marche 3,3 m, prompt → E → `Se détendre` → « Détente · respiration lente » + message, `Sortir du bassin` → overlay fermé).
- **Tests et build** : **15 nouveaux tests** (`phase38.test.ts` salles 6, `phase38.test.ts` store 6, `audio.test.ts` 13 au total). `npm test` : **64 fichiers, 697 tests front** ; 93 tests serveur ; `tsc`, `npm run build` et `deploy.yml` verts. Build final déployé (commit `96bd5aa`) : JS `assets/index-DUnnxmiU.js` 734 969 o (**225 678 o gzip -9**) ; CSS `assets/index-BBQns62s.css` 267 900 o (**52 697 o gzip -9**).
- **Vérifié sur le déployé** : sonde audio, bar, bassin, plan des 18 salles (`T`), poussière 60 points et eau à caustiques en qualité élevée, craps parcouru à pied et table 3D craps en vue de dessus (builds de la phase au code inchangé). Captures : `shots/p38-*.png` (9 fichiers, dont le client attablé sur le canapé du bar). Limites : son à l’oreille, FPS réels (VM sans GPU), téléphone réel, autres salles en qualité élevée — détaillées dans `docs/PHASE38.md`.

## Phase 37 — Vue de dessus par défaut, croupiers et bots segmentés, voyage rapide (résumé) (poker, blackjack, baccara, roulette, craps : tapis droit, tous les sièges, cartes, jetons, pot et boutons visibles ; bascule `Vue au siège` / bouton ou touche `V`) avec les humeurs de la phase 36 toujours ramenées à la verticale ; croupiers et bots en corps segmentés articulés (tête, torse, bras, avant-bras, mains, jambes ; 12 segments / 10 294 triangles pour le croupier détaillé, 6 / 1 988 en qualité faible ; 4 bots de poker assis à 8 segments, visibles en vue de dessus en qualité moyenne/haute seulement, masqués en qualité faible et en vue au siège) avec animations de mélange, distribution, poussée des jetons, lancer de dés, coucher et demi-levée du gagnant ; voyage rapide par bouton HUD (`🧭 Voyage rapide`), bouton d'en-tête de table et touche `T` depuis n'importe où en jeu, fermeture au même bouton, à `T`, à `Échap` ou `Fermer`, priorité gardée aux jeux plein écran ; 18 nouveaux tests (62 fichiers, 682 tests front, 93 tests serveur) ; JS initial déployé 223 767 o gzip -9 ; vérifié sur le déployé (vue de dessus poker et blackjack, croupier qui distribue, bouton et touche `T`).**

## Phase 37 — Vue de dessus par défaut, croupiers et bots segmentés, voyage rapide (résumé)

- **Caméra vue de dessus par défaut** : œil à 4,20 m au-dessus du centre de la table, regard à 0,93 m, fov 60°, axe vertical (aucun lacet ni roulis) : le tapis est cadré droit, tous les sièges, ses cartes, les cartes communes, les jetons, le pot et les boutons restent visibles. Bascule `Vue au siège` / `Vue de dessus` dans l'en-tête de table et touche `V` (`useTableStore.cameraView`, défaut `'top'`). Les humeurs de la phase 36 restent actives mais reviennent toujours à la verticale : `center` → `none` en vue de dessus, entrée à table forcée à `none`, zoom `winner` du poker ramené à `none` après 3 s dans les deux vues (caméra 3D et projection HUD d'accord). Projection HUD déterministe par vue ; étiquettes et zones recalées en vue de dessus (sièges poker ×1,55/×1,65, pot à `z −0,42`, « Votre main » à `x 0,8 / z 0,72`, zone `Joueur` du baccara à `z 0,74`). Détail : `docs/PHASE37.md`.
- **Croupiers et bots segmentés** : `SegmentedCharacter.ts` construit des pivots articulés (bassin → torse → cou → tête, épaules → coudes → mains, hanches → genoux → chaussures), chaque segment fusionnant ses sous-parties en un maillage à couleurs par sommet (un matériau partagé, géométries en cache). 12 segments / 10 294 triangles pour le croupier détaillé, 6 / 1 988 en qualité faible ; 4 bots de poker assis à 8 segments (8 450 triangles), construits en qualité moyenne/haute et visibles en vue de dessus uniquement : en vue au siège, les PNJ statiques déjà assis aux places restent seuls (pas de doublon) ; en qualité faible, les bots sont masqués comme les PNJ statiques. 8 palettes, 4 coiffures, nœud papillon ou cravate, moustache/barbe. Animations : respiration, tête tournée vers les joueurs, mélange riffle à deux bras, distribution (épaule + coude + main), poussée des jetons (fin de main poker, règlement blackjack), lancer des dés ; bots : poussée de jetons, tête tournée à leur tour, buste couché quand ils se couchent, demi-levée bras levés quand ils gagnent (seuls les bots qui remportent des jetons).
- **Voyage rapide** : bouton HUD `🧭 Voyage rapide [T]` sous le nom de la salle (toujours visible, même HUD en veille), bouton `🧭` dans l'en-tête de chaque table (libellé `Voyage rapide` au-delà de 1 200 px), bouton flottant en vue machine ; touche `T` globale (hors champs de saisie) qui ouvre le plan des 18 salles depuis n'importe où en jeu, même depuis un autre panneau ou une table 3D, sauf par-dessus un jeu plein écran (banque, quiz, roue, tables Phase 12/29, etc.) qui garde la priorité. Fermeture au même bouton, à `T`, à `Échap` ou à `Fermer` : retour au jeu ou à la pause selon l'origine (`mapOrigin`). Les raccourcis de table sont inactifs quand un panneau est ouvert.
- **Tests et build** : **18 nouveaux tests** (`tableCamera.test.ts` +5, 17 au total ; `SegmentedCharacter.test.ts` 7 ; `phase37.test.ts` 6). `npm test` : **62 fichiers, 682 tests front** ; 93 tests serveur ; `tsc`, `npm run build` et `deploy.yml` verts. Build final déployé (commit `815ba37`) : JS `assets/index-D0-AOnLO.js` 728 134 o (**223 767 o gzip -9**) ; CSS `assets/index-DHwMxnKd.css` 265 395 o (**52 167 o gzip -9**).
- **Perfs relevées (overlay `?perf=1`)** : qualité faible poker vue de dessus 56 draw calls / 120 030 triangles au repos (sous 60 et sous 150 000), 70–72 / 120 300–120 500 en main (cartes et jetons 3D individuels) ; blackjack vue de dessus 41 / 80 374 au repos et 47 / 80 526 en main ; blackjack qualité élevée 82 / 148 669 (sous 150 / 150 000) ; poker qualité élevée vue de dessus avec les 4 bots et le croupier 136 / 249 163 au repos et 150 / 249 471 en main (sous 150 appels ; la salle de poker seule dépassait déjà 150 000 triangles en phase 36 : 197 appels / 318 607 triangles en vue au siège) ; poker élevé vue au siège bots masqués 206 / 328 869 ; poker faible vue au siège 129 / 193 832 (salle entière visible).
- **Vérifié sur le déployé** : vue de dessus par défaut sur poker et blackjack (tapis droit, cartes, sièges, pot, dock cliquable), main de blackjack jouée au clic souris (`Distribuer`, `Rester`, `Rejouer`), croupier segmenté en vue au siège (qualité faible et élevée) et distribution avec bras levé, 4 bots segmentés autours du tapis de poker en vue de dessus qualité élevée (masqués en faible et au siège), bouton HUD, bouton d'en-tête de table et touche `T` (ouverture/fermeture, `Échap` referme en restant à table), voyage Poker → Blackjack depuis le plan ouvert en jeu. Captures : `shots/p37-*.png` (20 fichiers). Limites détaillées dans `docs/PHASE37.md` (FPS réels sans GPU, animations de bots non observées image par image, blackjack non rejoué sur le build final, autres tables non rejouées à l'écran sur le build final, vue machine non vérifiée visuellement, tactile réel, son).

## Phase 36 — Vue de table 3D, animations de croupier et règles retravaillées (résumé)

- **Vue de table 3D (par défaut à partir de 760 px)** : `Table3DView` remplace la fenêtre 2D par un HUD transparent sur la scène 3D ; la caméra reste au siège du joueur (yeux 1,72–1,76 m, distance 2,55–3,10 m, fov 58°, plongée ≈ 15°) avec croupier, tapis, cartes, jetons et autres joueurs dans le champ. Bascule `Vue 2D` / `Vue 3D` dans l'en-tête, préférence `royale-casino:v2:table-view`, secours 2D sous 760 px. Le panneau des spectateurs et la barre de session sont masqués en vue 3D ; les PNJ statiques de la salle sont masqués pendant la main.
- **Actions en 3D** : poker (clic `Suivre`, touches `F`/`C`/`R`/`A` + curseur de relance, `Espace` main suivante), blackjack (jetons, `Distribuer`, `Tirer H`, `Rester S`, `Doubler D`, `Séparer P`, assurance), roulette (tapis 0–36, douzaines, colonnes, 1-18/PAIR/ROUGE/NOIR/IMPAIR/19-36, `Lancer la bille`), baccara (Joueur/Banque/Égalité), craps (Pass Line, Don't Pass, Come, Don't Come, Odds Pass/Don't, Place 6/8) ; zones calées sur le tapis 3D par `tableScreenPoint`. Jetons de mise 3D posés sur le feutre : pot et mises du poker, mises de roulette, mise du blackjack (aperçu avant la donne, une pile par main, effacée au règlement), mises Joueur/Banque/Égalité du baccara, mises Pass/Don't Pass/Come/Odds/Place du craps (`TableGames3D.syncBetChips`). Le bouton `Tapis` n'est actif que s'il suit ou relance (`canGoAllIn`).
- **Caméra et animations** : directeur d'ambiance (`dealer`, `center`, `wheel`, `dice`, `winner`) + travelling doux (amplitude 0,07, vitesse 0,32) ; croupier 3D et mélange riffle (1,15 s) au poker, blackjack et baccara ; distribution carte par carte depuis le sabot ; retournements avec effet et abattage échelonné (0,08 s + 0,16 s par siège) ; jetons volants siège → pot puis pot → gagnant ; bille de roulette et dés 3D au résultat exact ; rouleaux des machines conservés.
- **Règles retravaillées** : poker (tapis pour suivre accepté quand le tapis est inférieur à la mise à suivre, pots secondaires) ; craps (mises Come / Don't Come en point réglées avant que les mises Come en attente ne voyagent sur le numéro sorti, et aussi aux come-out) ; blackjack (croupier 16/17 souple, blackjack 3:2, assurance 2:1) ; roulette (plein 35:1, cheval 17:1, transversale 11:1, carré 8:1, douzaine/colonne 2:1, simple 1:1, zéro sans prison) ; baccara (table de tirage, naturels, paiements 1:1 / 0,95:1 / 8:1) ; machines (10 lignes valides, ≥ 10 machines). RTP mesurés inchangés.
- **Tests et build** : **20 nouveaux tests** `phase36.test.ts`, `tableCamera.test.ts` à **12 tests** (profils de siège, directeur, travelling, projection). `npm test` : **60 fichiers, 664 tests** ; 93 tests serveur ; `tsc`, `npm run build` et `deploy.yml` verts. Build déployé final (`404e97f`) : JS `assets/index-B9PtT6dv.js` 726 575 o (**223 242 o gzip -9**) ; CSS `assets/index-Dt8IWUZQ.css` 263 770 o (**51 862 o gzip -9**). Chargement déployé : DOM 214 ms, scène **1 434 ms** (< 2 s) ; passage de salle 0,10 ms bloquant + fondu 380 ms.
- **Vérifié sur le déployé** : depuis le hall, plan 18 salles ; main de poker complète en vue 3D (clic `Suivre 20`, touches `C`, pot 3 090 remporté par Dorian Bluff), blackjack (clic `Distribuer`, `Rester` sur 14, croupier à 26, +50 RC ; assurance proposée sur As), roulette (mises cliquées, bille, 33 noir), craps (Pass Line, dés 1+6=7, +20 RC), baccara (Joueur, Banque 7), machine Royal Five (`TOURNER`, rouleaux, « Pas de gain »), salles Enchères et Studio OK, menu en animations réduites affiché sans écran noir (captures `shots/p36-*.png`). Limites : FPS réels sans GPU (2–3 i/s en WebGL logiciel ici), son non vérifié à l'oreille, téléphone réel non testé. Détails : [docs/PHASE36.md](docs/PHASE36.md).

## Phase 35 — Les Enchères, La Vente aux enchères, Baccarat Royal et Cascades (résumé)

- **Les Enchères (18e salle)** : salle de vente aux enchères 3D (estrade, marteau, écran des lots, pupitres, vitrines, Maître Bellac, 3 enchérisseurs IA et 4 spectateurs), 5 GLB Blender `p35_*` générés par `tools/blender/p35.py`, visibles aussi en qualité faible. Salle déverrouillée après 70 chapitres (`isEncheresUnlocked`), plan du casino en grille 11 × 3 (18 salles). Budgets sur le déployé : **132 draw calls / 146 189 triangles** en Élevée, **40 / 55 704** en faible (≤ 150 / 150 000, ≤ 60 en faible).
- **La Vente aux enchères** : 18 lots uniques (6 décorations exclusives, 6 machines, 6 tableaux), vente par 5 lots, 3 IA (Vera prudente, Marco agressif, Dorian bluffeur) avec budget et tempérament, timer 20 s, clôture douce 8 s, tout en Royal Chips, collection persistée `royale-casino:v2:auction`.
- **Baccarat Royal** : Punto Banco 6 jeux dans la salle de Blackjack, Joueur 1:1, Banque 0,95:1, Égalité 8:1, Paire Royale 11:1 ; RTP mesurés sur 100 000 mains (seed 3504) : **98,70 / 99,01 / 86,18 / 87,55 %** ; probabilités affichées 44,56 / 45,86 / 9,58 / 7,30 %.
- **Cascades** : machine à sous 5 × 3, 10 lignes, 8 symboles (Étoile joker, Bonus), chaîne ×1 à ×8, 10 tours gratuits (+2 pour 4 Bonus, +5 pour 5, re-trigger +5), gains ×2 ; RTP mesurés sur 100 000 tours (seeds 3501–3503) : **95,10 / 95,34 / 94,54 %**.
- **Progression** : carrière saison 6 (chapitres 71 à 80, 80 au total), 10 succès `ach-p35-*`, quêtes `auction-bid` / `auction-win` / `cascade-play`, 20 nouvelles décorations (60 au total, 15 par catégorie) dont 6 lots exclusifs refusés en boutique.
- **Allègement** : stores et composants lourds chargés à la demande, overlays Phase 35 en lazy. JS initial déployé : **726 539 o / 223 200 o gzip -9** contre 257 032 o en phase 34 (−33 832 o, −13,2 %). Premier écran déployé : DOM 1 331 ms, scène 1 637 ms (rechargement : 430 / 1 583 ms).
- **Tests et build** : `npm test` (**59 fichiers, 641 tests**), 93 tests serveur, `tsc`, `npm run build` et `deploy.yml` (run `50756885261`) verts. Vérifié sur le déployé : plan 18 salles, salle des Enchères en Élevée et en faible, GLB en HTTP 200 (captures `shots/p35-*.png`). Détails : [docs/PHASE35.md](docs/PHASE35.md).

## Phase 34 — Le Studio, Grand Quiz, Blackjack Switch et jackpot personnel (résumé)

- **Le Studio (17e salle)** : plateau télévisé avec pupitre, grand écran, gradins, projecteurs, trois caméras et public ; Léo l'animateur, un caméraman et quatre spectateurs. Salle déverrouillée après 60 chapitres terminés (`isStudioUnlocked`). 5 nouveaux GLB Blender `p34_*` générés par `tools/blender/p34.py` et en CI. Budgets sur le déployé : **91 draw calls / 75 173 triangles** en Élevée, **22 / 25 810** en faible (≤ 150 / 150 000, ≤ 60 en faible).
- **Le Grand Quiz du Royal** : 10 questions tirées dans une banque de 120, mise 20 RC, 6 RC par bonne réponse, +2 RC dans la cagnotte, 10/10 remporte la cagnotte (départ 5 000 RC, persistée sous `royale-casino:v2:studio-quiz`), 3 jokers (50/50, Public, Passer), RTP hors cagnotte **75,08 %** mesuré sur 100 000 manches au hasard et affiché (75,0 %), sans-faute 1 sur 1 048 576 ; Léo et le public réagissent.
- **Blackjack Switch** : table `switch-1` dans la salle de Blackjack, deux mains à mise égale, échange unique de la seconde carte, blackjack 1:1, croupier à 17 souple, 22 du croupier pousse les mains non sautées, double sur deux cartes ; **RTP 98,09 %** mesuré sur 100 000 mains (stratégie échange + base + double 9–11, 2 181 120 / 2 223 600 RC) et affiché.
- **Jackpot personnel** : 5 % de chaque mise aux machines (minimum 1 RC) alimentent une cagnotte personnelle ; chute au hasard 1 sur 300 (simulation 100 000 tours : 326 chutes, 362 464 RC versés), remise à 500 RC après chute, persistance `royale-casino:v2:personal-jackpot`, panneaux canvas dans le hall et au Studio.
- **Progression** : carrière saison 5 avec les chapitres 61 à 70 (70 chapitres au total), 10 succès `ach-p34-*`, quête du jour Studio (`studio-quiz-play` 350 RC, `studio-switch-play` 300 RC), **20 nouvelles décorations** (40 au total, 10 par catégorie). Miroir serveur des succès et des décorations mis à jour.
- **Tests et build** : `tsc --noEmit`, `npm test` (**58 fichiers, 627 tests**), 92 tests serveur, `npm run build` et `deploy.yml` verts. JS initial déployé `assets/index-BbgxzqjH.js` : 824 255 o (**257 032 o gzip -9**, 260,27 kB gzip Vite) ; CSS 49 276 o gzip -9. Premier écran mesuré : DOM 1 131 ms, scène 1 599 ms (rechargement : DOM 301 ms, scène 1 746–1 762 ms).
- **Vérifié sur le déployé** : accueil, hall, plan (17 salles), Studio déverrouillé, Grand Quiz (mise, joker Public, bonne réponse), Blackjack Switch (deux mains, échange, manche complète), panneau jackpot 1 240 RC au Studio (captures `shots/p34-*.png`). Limites : FPS réels sans GPU, son à l'oreille, téléphone physique et chute de jackpot observée en vrai non vérifiés ; les 16 anciennes salles ne sont pas retraversées une à une à l'écran. Détails et chiffres : [docs/PHASE34.md](docs/PHASE34.md).

## Phase 33 — Refonte des 11 salles restantes et allègement du premier écran (résumé)

- **Modèles Blender `tools/blender/p33.py`** : 9 nouveaux GLB Draco (lustre, colonne, palmier, lanterne, fauteuil, chaise, banquette, applique, cadre), avec courbes, moulures et matériaux PBR, repli procédural détaillé dans `p33Decor.ts`. Un bug de génération (compteur de bras de lustre passé en flottant) a été corrigé ; les 9 GLB sont générés en CI et servis en HTTP 200.
- **Décors** : ornements p33 (colonnes cannelées, lustres, appliques, cadres dorés, fauteuils et banquettes de velours, lanternes, palmiers, rideaux, médaillons, couronne dorée) dans les 11 salles, tous marqués « détail » et masqués en qualité faible ; sols de marbre mats sans voile brillant ; enseignes réorientées (Bar, Social, Lagon visibles).
- **Corrections visuelles** : Lagon — miroir du bar sans transmission (258 → 138 draw calls), bassin à caustiques bleu-vert (plus de rendu blanc rosé), transats décalés sur les côtés, PNJ assis replacé ; Prestige — lumières 56 → 38 et intensité 4,6 → 3,0 ; Roulette et Belvédère allégés sous 150 draw calls.
- **Premier écran** : `App.tsx` charge le moteur par import dynamique (`Game`) et passe en `React.lazy` les jeux et panneaux lourds (slots, tables, Banque, plan, pause, aide, overlays). JS initial **1 933,82 → 803,84 kB** (gzip **566,11 → 254,63 kB**, −55,0 %) ; `three.core` 64,58 kB gzip, `three.module` 83,84 kB gzip, `Game` 78,14 kB gzip, `SlotGame` 18,79 kB gzip, `TableGame` 16,56 kB gzip, `BankPanel` 1,91 kB gzip. Aucune sauvegarde `royale-casino:v2:*`, la Banque Royale ou le mode démo ne change.
- **Budgets et mesures déployées (Élevée)** : construction de scène **1 702 ms** (< 2 s, plus lente : machines à sous 206 ms), passage de salle 0,10 ms, hall au spawn en faible **28 draw calls / 55 694 triangles** (< 60). Salles : Astral 81 calls / 61 m / 52 mat ; Taverne 75 / 60 / 55 ; Prestige 103 / 56 / 54 ; Cabaret 148 / 62 / 48 ; Belvédère 149 / 71 / 62 ; Lagon 138 / 81 / 81 ; Tournois 83 / 38 / 38 ; VIP 123 / 60 / 60 ; Social 116 / 74 / 74 ; Roulette 149 / 86 / 55 ; Craps 148 / 74 / 82. Triangles de décor : 74 826 à 149 112 par salle (≤ 150 000) ; test `phase22.test.ts` vert (≤ 55 maillages, 55 matériaux, 50 000 triangles en repli).
- **Tests et build** : `tsc -b`, `npm test` (**57 fichiers, 614 tests** : 611 + 3 nouveaux `phase33.test.ts`), 92 tests serveur et `vite build` verts. Vérifié sur le déployé : accueil, clic Jouer, Banque Royale, les 11 salles en Élevée (captures `shots/refonte-p33-*.png`), qualité Ultra (Belvédère) et mobile 390 × 844 (Taverne). Limites : FPS réels sans GPU, son à l’oreille et téléphone physique non vérifiés. Détails et chiffres : [docs/PHASE33.md](docs/PHASE33.md).

## Phase 32 — Refonte graphique complète (résumé)

- **Rendu et lumière** : environnement PMREM enrichi (chaud, or, rouge, bleu, émeraude), exposition du tone mapping 0,88, bloom réglé par palier (0,14 à 0,20 ; seuil 1,32), nouveau shader de étalonnage avant `OutputPass` (vignette, saturation 1,07, contraste 1,05, chaleur 0,4), brouillard par salle conservé. Matériaux PBR enrichis : normal maps marbre, tissu, cuir, moquette et bois ; marbre, or, velours, cuir et moquette retravaillés ; moquette « Palace » bordeaux à rosaces dorées et enseignes 768 × 288 à halo et double filet.
- **Décors 3D (assets Blender réutilisés, aucun nouveau binaire GLB)** : hall avec 4 colonnes cannelées de marbre à chapiteau doré, grand lustre cristal + 2 lustres latéraux, tapis à médaillon central, canapés et fauteuils de velours, tables basses en marbre, 6 palmiers, 2 statues dorées, cadres Art déco et appliques, comptoir d’accueil, cordon de velours et grand rideau de velours théâtral peint dans l’embrasure ; salles de tables (blackjack, poker, roulette, craps) avec chemin de moquette, cadres, appliques, palmiers, lustres et suspensions colorées ; salons (machines à sous, tournois, VIP, bar, social) avec lustres, appliques, cadres et tapis ; structure enrichie (plinthes et corniches dorées, coving lumineux, pilastres de marbre à chapiteau/base dorés, filets d’or au sol, caissons et spots au plafond).
- **Interface** : nouvel emblème SVG `RoyalCrest`, police **Cinzel** pour le logo et les titres, accueil en deux colonnes (héros avec gros bouton Jouer, Banque, Carte, Défis + panneau « Le Salon » de 17 boutons sans débordement), ticker/bandeau Grand Soir/jour-nuit/barre de session masqués sur l’accueil et repositionnés sans chevauchement en jeu, HUD et panneau de la Banque Royale redessinés.
- **Budgets et mesures** : test `phase22.test.ts` vert — toutes les salles sous 55 maillages, 55 matériaux, 50 000 triangles et 2 lumières (3 pour les machines à sous). Hall : 22 → 31 maillages, 6 292 → 45 270 triangles ; poker au plafond exact 55 maillages / 55 matériaux / 48 254 triangles ; machines à sous 120 maillages / 20 962 triangles au total (plafond 150 / 150 000). En qualité faible sur le déployé : **57 draw calls / 61 626 triangles au spawn du hall** (< 60), ligne de salle 115 calls / 172 459 triangles, construction de scène 982 ms, salle la plus lente 176 ms, préparation de salle 0 ms. En qualité Élevée : 115 draw calls, 173 443 triangles, sol et lumières équilibrés (capture `shots/refonte-apres-hall-eleve.png`).
- **Tests et build** : `npm run typecheck`, `npm test` (56 fichiers, **611 tests**) et `npm run build` verts ; JS initial 1 933,82 kB (gzip 566,11 kB), CSS 244,67 kB (gzip 48,87 kB).
- **Vérifié sur le déployé** : nouvel accueil, hall, banque et salle de blackjack contrôlés par captures (`shots/refonte-deploy-*.png`) après déploiement GitHub Actions vert. Limites : qualité Ultra et rendu des autres salles non parcourus à l’écran, son inchangé, FPS réels et téléphone non mesurés (WebGL logiciel 4–6 FPS sur la VM). Détails et chiffres : [docs/PHASE32.md](docs/PHASE32.md).

## Phase 31 — La Banque Royale (résumé)

## Phase 31 — La Banque Royale (résumé)

- **Comptoir 3D dans le hall** : comptoir « BANQUE » et banquier GLB générés avec Blender (`banque_comptoir.glb` 39 156 o, `banquier.glb` 26 056 o, repli procédural), placés dans le hall principal. En visant le comptoir, le prompt affiche « 🏦 Banque Royale — emprunter des Royal Chips, sans plafond ni condition » ; `E` ouvre le panneau et rapproche la caméra du guichet. Un bouton « 🏦 Banque » dans le menu d’accueil ouvre le même panneau. Vérifié sur le déployé : GLB en HTTP 200, prompt affiché, panneau ouvert depuis le menu et depuis le comptoir.
- **Emprunt illimité** : boutons +100 / +1 000 / +10 000 / +100 000 RC et saisie libre d’un entier positif sans plafond (espaces acceptés, décimales, zéro et texte refusés). Le montant est crédité immédiatement sur le solde et ajouté à la dette, jamais bloquante ; le remboursement est facultatif. Vérifié sur le déployé : 34 667 → clic +100 → 34 767 → +1 000 → 35 767 → +10 000 → 45 767 → saisie libre 5 000 000 → 5 045 767 RC (dette 5 034 545 RC), historique du panneau et du portefeuille (« Emprunt à la Banque Royale », « Banque · emprunt (sans plafond) ») à jour.
- **Mode démo séparé** : vérifié sur le déployé : solde démo 10 000 → emprunt +100 → 10 100 RC (dette démo 100 RC, journal démo), solde et dette réels inchangés (5 045 767 RC / 5 034 545 RC).
- **Fluidité** : Perf overlay au spawn du hall en mode faible : 20 draw calls / 5 238 triangles ; ligne de salle `hall: 82 calls / 66 290 tri / 28 meshes`. Le repère Phase 30 (40 draw calls / 9 598 triangles) portait sur un autre cadrage : ce n’est pas un avant/après strict.
- **Tests et build** : `tsc -b`, `eslint`, `vite build` verts ; **611 tests front / 56 fichiers** (dont 6 `phase31.test.ts`), **92 tests serveur** (dont 1 `p31.test.js`). Limites : remboursement non cliqué sur le déployé (couvert par tests), pas de son ni d’animation, prompt légèrement chevauché par le bandeau d’annonce. Détails et captures : [docs/PHASE31.md](docs/PHASE31.md).

## Phase 30 — Tables 3D, soir d’exhibition et Roue du Grand Soir (résumé)

- **Tables 3D dédiées** : table de Pai Gow GLB avec chaises, jetons et croupier animé dans Le Lagon (72 / 18,6) ; table de Chemin de fer GLB avec chaises, sabot, jetons et croupier animé au Salon VIP (35 / −20,6). Viser la table puis `E` : la caméra se place au-dessus de la table et le jeu s’ouvre par-dessus la scène. Vérifié sur le déployé pour le Chemin de fer ; clic Pai Gow au Lagon non refait à la marche.
- **Soir d’exhibition Hold’em** : de 20 h à 23 h (`?p29=21`), 5 IA fortes (Sonia la Légende, Marco « Lux », Dorian Bluff, Comtesse Vera, Aurélien du VIP), plafond de relance 1 000 jetons (400 hors soir), relances plus larges. Vérifié sur le déployé à 21 h (line-up affiché) et hors plage (line-up normal, roue fermée) ; sur 200 mains simulées à graines égales, les pots du soir dépassent de plus de 5 % les pots normaux.
- **Roue du Grand Soir** : 12 secteurs équiprobables (×0 à ×3), mise 20 RC, ouverte seulement de 20 h à 23 h, RTP théorique 91,67 % (mesuré sur 100 000 tours en test). Tour gagnant ×2 vérifié sur le déployé (+20 RC nets, retour 40 RC).
- **6 succès** `ach-p30-*` et **1 quête du jour** `d-grand-soir-1`. Pai Gow, Chemin de fer et tables 3D alimentent la carrière et les succès.
- **Gains vérifiés sur le déployé** : Chemin de fer Ponte 10 RC gagnant → historique « Chemin de fer · gain +20 RC » ; Pai Gow 10 RC gagnant → historique « Pai Gow poker · gain +20 RC » (net 9,5 arrondi à 10 par le portefeuille). Lots du tournoi ×2 affichés (1 400 / 600 / 200 RC). Jackpot ×2 vérifié par test déterministe (contribution doublée) et indicateur UI, pas par un tour réel.
- **Fluidité mesurée sur le déployé (`?perf=1&p29=21`)** : scène **591 ms**, hall en mode faible **40 draw calls / 9 598 triangles**, Lagon **100 draw calls / 100 894 triangles** (budget 150 / 150 000), préparation 0,20 ms.
- **Tests et build** : `tsc -b`, `eslint`, `vite build` verts ; **605 tests front / 55 fichiers**, **91 tests serveur**. JS initial 1 880 757 o (gzip 544 523 o), CSS 228 517 o (gzip 45 084 o). Détails et limites : [docs/PHASE30.md](docs/PHASE30.md).

## Phase 29 — Le Grand Soir (résumé)

- **Le Lagon (16e salle)** : bassin animé, transats, palmiers, bar à cocktails, lumière bleu-vert, 5 PNJ ; 52 draw calls / 29 240 triangles mesurés (budget 150 / 150 000).
- **Pai Gow poker** : 53 cartes (joker), partage 5/2 selon la règle de la maison, égalités à la banque, commission 5 %, limites 10–2 000 RC, croupier pas à pas, aide en direct, débit/crédit RC. RTP mesuré sur 100 000 mains : **97,95 %**.
- **Baccarat Chemin de fer** : sabot de 416 cartes, banque tournante sur 4 sièges, Banque 0,95:1 / Ponte 1:1, croupier pas à pas, aide en direct, débit/crédit RC. RTP mesuré sur 100 000 coups : **98,68 % Ponte**, **99,13 % Banque**.
- **Le Grand Soir** : de 20 h à 23 h heure locale (démo `?p29=21`), bandeau, lots du tournoi quotidien ×2, contribution jackpot ×2, guirlandes lumineuses dans le hall et le couloir, 5 IA fortes définies pour la table d'exhibition (support 6-max existant non modifié).
- **Progression** : carrière saison 4 chapitres **51 à 60**, **10 succès** `ach-p29-*`, **4 décorations du Belvédère** (20 décorations au total).
- **Fluidité mesurée sur le site déployé** : construction de la scène **2 529 → 631 ms**, hall en mode faible **90 → 56 draw calls**, 11 changements de salle sans hausse mémoire (138–140 Mo), préparation 0–0,2 ms.
- **Tests et build** : `tsc`, `eslint`, `vite build` verts ; **599 tests front / 54 fichiers**, **90 tests serveur**. JS initial 1 862 156 o (gzip 539 023 o), CSS 228 214 o (gzip 44 991 o). Détails et limites : [docs/PHASE29.md](docs/PHASE29.md).

## Phase 28 — Hold’em 4-max, vie du casino, ambiance et optimisation (résumé)

- **Texas Hold’em 4-max** : vous contre 3 IA (Prudent, Agressif, Bluffeur), moteur exact `poker.ts` (flop/turn/river, tapis court, all-in, pots secondaires), achat 500 RC = 1 000 jetons, encaissement en RC (2 jetons = 1 RC), historique des mains et journal, tutoriel d’une main étape par étape, aide en direct, caméra de table. Les bots ne voient jamais les cartes adverses (test dédié).
- **La vie du casino** : cycle jour/nuit de 6 min (nuit 21 h–5 h, jour 8 h–18 h), lumières des salles ×1,35 la nuit, 4 marcheurs de foule supplémentaires affichés selon l’affluence, croupiers qui acquiescent (2 hochements sur gain, 1 sur perte) à chaque résultat de table, badge HUD jour/nuit + affluence.
- **Ambiance sonore** : mixage par salle (nappe, brouhaha selon la foule, machines proches 0–12, cloches de gains), `winTier` (petit gain, gros lot ≥ 250, jackpot ≥ 5 000), réglages de volumes existants respectés, aucun son avant `audio.unlock()`.
- **Optimisation** : profil de chargement dans `?perf=1` (DOM + construction de la scène + salle la plus lente), cache de prompt (0 allocation et 0 notification Zustand par image sans changement), recherche d’interactable une image sur deux, champ de visibilité du couloir 12 → 9 m. Bundle : JS initial **1 838 338 → 1 846 883 o** (gzip 531 709 → 534 678 o), CSS **225 241 → 227 024 o** (gzip 44 355 → 44 721 o).
- **Boutique et progression** : **33 rangs** (3 nouveaux paliers : Roi des délices, Veilleur de minuit, Grand architecte du Royale ; rang 33 à 82 560 XP, décoration au rang 33), **16 décorations** (Tapis des Dés, Lanterne de Taverne, Tableau Nébuleuse Astrale, Olivier du Belvédère).
- **Tests** : `tsc`, `eslint`, `vite build` verts ; **590 tests front / 53 fichiers** et **89 tests serveur** (dont 20 tests `phase28.test.ts` et 2 tests `server/test/p28.test.js`). Détails et chiffres : [docs/PHASE28.md](docs/PHASE28.md).

## Phase 27 — « Comment jouer » en direct et passe d’interfaces (résumé)

- **Aide en direct** : mini bouton « ? Aide » discret dans chaque jeu (blackjack, roulette, baccara, craps, poker, Hold’em 6-max, machines à sous, Roue de la Fortune, Keno, Sic Bo, poker vidéo, bingo/Loto Royal, tournoi, cabaret, précision, défis, High Card) et dans le HUD de chaque salle. Un clic ou un tap ouvre une bulle avec **halo sur l’élément réel** et une phrase courte par étape ; les étapes changent avec l’état réel (mise posée ou non, bille en rotation, tirage en cours, tour du croupier, point établi…). Fermeture par croix, Échap ou « Compris », flèches gauche/droite, focus rendu, `role="dialog"`, `aria-*`, cibles tactiles 36–40 px, calque fixe sans décalage de mise en page.
- **Passe d’interfaces** : jetons `--p27-*`, titres équilibrés, surtitres dorés, contraste AA (texte `#f6f1e7`, secondaire `#d2cabd`, or `#f2cd7b`, focus `#82e0c7` sur `#15141b`), états clairs des boutons et `:focus-visible`, transitions 160 ms, panneaux mobiles en feuille basse avec zones sûres et onglets défilants, docks collants, cartes/tableaux de gains/historique/HUD/menu/hubs uniformisés. Aucune fonctionnalité retirée.
- **Optimisation** : `TableHeader` mémoïsé (une mise ne re-rend plus toute la table), `Stepper`, `PaylineDiagram`, `ChipRow` mémoïsés ; hubs et overlays en `React.lazy` (bundle JS initial **2 092,6 → 1 838,3 kB**, gzip **596,8 → 537,7 kB**, −12,2 % ; 13 morceaux différés) ; polices préchargées (`preload` + `display=swap`) ; sprite SVG inline ; onglet caché → animations CSS en pause et boucle 3D qui saute le rendu.
- **Chiffres mesurés (local, même VM)** : mise à jour d’une mise roulette **9,2 → 6,0 ms** (−35 %, 2 mutations DOM) ; ouverture du profil **20,6 → 9,5 ms** (−54 %) ; ouverture du panneau Bonus à chaud **151,2 → 103,1 ms** (−32 %) ; DOM menu **165 → 140** (dev) et **138 → 144** (déployé, bouton d’aide inclus) ; DOM table de roulette **270 → 282** (budget ≤ 320). CSS **211,6 → 225,2 kB** brut (gzip 41,7 → 44,5 kB) pour la bulle d’aide et la passe d’interfaces.
- **Tests** : `npx tsc -b`, `npx eslint .`, `npx vite build` verts ; **570 tests front / 52 fichiers** et **87 tests serveur** verts (dont 12 nouveaux tests Phase 27 : couverture des 13 jeux et 15 salles, étapes adaptatives, clavier/ARIA, budgets DOM, non-régression, onglet caché, lazy/mémo). Playwright : en local, 4 jeux (roulette, blackjack, machine à sous, Roue de la Fortune) sur ordinateur et téléphone ; sur le déployé, 4 jeux (roulette, blackjack, machines, Sic Bo) sur ordinateur avec 3 étapes capturées chacun, et le Sic Bo sur téléphone (390×844). Non-régression déployée : 15 salles, tournoi (inscription gratuite), rang, boutique de décorations. Console : aucune erreur JS ; un 503 transitoire sur `models/visiteur_1.glb`, réessayé en 200. Détails : [docs/PHASE27.md](docs/PHASE27.md).

## Phase 26 — Le Grand Tournoi, le rang et le Belvédère (résumé) — version précédente

- **Phase 26 (version précédente : résumé complet ci-dessous)** — Le Grand Tournoi, le rang du joueur et le Belvédère : tournoi quotidien gratuit (une inscription par jour, rotation blackjack/roulette/sic bo, 15 IA aux 4 profils, 3 manches, tapis égal de 1 000, mises 50/100/200, classement en direct, élimination à 0, primes RC 1 200/700/450/300/200 pour les 5 premiers, compte à rebours avant le prochain tournoi), rang de 30 niveaux avec XP à chaque mise (courbe en racine carrée plafonnée, seuil rang 30 à 67 860 XP), récompenses à chaque palier (RC, clés de coffre, décorations), badge dans la barre du haut et le profil ; 15e salle Le Belvédère (haute limite, baie vitrée sur la ville de nuit, luminaire suspendu, 4 tables neuves, 4 croupiers dédiés, moquette et tapis Blender `p26.py` avec repli procédural, débloquée au rang 3, 132 draw calls) ; boutique de 12 décorations (tapis, luminaires, tableaux, plantes) achetées en RC ou clés, aperçu avant achat, appliquées salle par salle et conservées ; carrière chapitres 41 à 50, 8 nouveaux succès FR/EN et miroir serveur, défis du jour du tournoi (monnaie virtuelle uniquement).**

## Phase 26 — Le Grand Tournoi, le rang et le Belvédère (résumé)

- **Grand Tournoi quotidien gratuit** : une inscription par jour calendaire, rotation quotidienne blackjack → roulette européenne → sic bo, **15 IA** aux profils prudent/agressif/mathématicien/bluffeur, **3 manches**, tapis de départ égal **1 000 jetons**, mises montantes **50/100/200**, classement en direct des 16 participants, élimination à 0 jeton, **primes en RC pour les 5 premiers : 1 200 / 700 / 450 / 300 / 200**. Compte à rebours HH:MM:SS avant le prochain tournoi, rejouable le lendemain sans gel. Bouton dédié au menu principal, panneau `GrandTournoiPanel`.
- **Rang du joueur** : **30 rangs** nommés FR/EN avec emblème, XP à **chaque mise** (toutes salles, tous jeux) via la banque et `rankBus`. `xpForWager = clamp(1 + floor(sqrt(mise) × 0,85), 1, 30)` ; seuils `80(n−1)² + 20(n−1)` : rang 2 à 100 XP, rang 3 à 360 XP, rang 30 à **67 860 XP** — 2 000 mises de 50 000 RC ne donnent que 60 000 XP. Récompenses à chaque palier : `40 + 20×rang` RC, 1 clé tous les 5 rangs, décorations aux rangs 6/12/18/24/30. Badge compact dans la barre du haut, le menu et le profil. Migration des sauvegardes sans perte.
- **Le Belvédère (15e salle)** : salle haute limite à l’est (`x 68..84`, `z −27..−3`), baie vitrée sur la ville de nuit, luminaire suspendu, colonnes de marbre, **4 tables neuves** (2 blackjacks haute limite, 1 roulette européenne, 1 baccara), **4 croupiers dédiés**, 2 joueurs et 2 invités. Moquette et tapis **Blender** (`tools/blender/p26.py`, `belvedere_carpet`/`belvedere_rug`, GLB en CI + repli procédural). Débloquée au **rang 3** (verrou dans le plan, `teleportToRoom` et refoulement). **132 draw calls / 156 274 triangles / 69 maillages** (< 200), 2 lumières, 12 obstacles.
- **Boutique de décorations** : **12 objets** (3 tapis, 3 luminaires, 3 tableaux, 3 plantes), 8 en RC (300–900 RC) et 4 en clé de coffre, aperçu avant achat (2D + 3D temporaire non sauvegardé), application **salle par salle** sur les 15 salles, sauvegarde `royale-casino:v2:decorations` avec nettoyage des objets inconnus/applications orphelines. Rendu 3D : **2 maillages max**, aucune lumière ni collision ajoutée.
- **Carrière saison 4 — chapitres 41 à 50** (tournoi, podium, victoire, Belvédère, tables hautes, rang, décorations), **8 nouveaux succès** (`ach-p26-*`) FR/EN + miroir serveur, **2 défis du jour** liés au tournoi (`grand-tournoi-play`, `grand-tournoi-top5`), 9 nouvelles métriques de carrière, migration sans perte.
- **Performance** : `prepareRoom`/changement de salle avec 15 salles **≤ 0,20 ms bloquant** (objectif < 250 ms) + fondu 380 ms ; Belvédère **132 draw calls** (< 200) ; les 14 autres salles restent dans leurs budgets (hall 87, machines 158, blackjack 104, poker 153, roulette 116, craps 100, tournois 37, VIP 77, social 66, bar 53, Astral 46, taverne 33, cabaret 103 draw calls mesurés).
- **Tests** : `npx tsc -b`, `npx eslint .`, `npx vite build` verts ; **558 tests front / 51 fichiers** et **87 tests serveur** verts (dont 17 tests tournoi/rang/boutique/carrière, 6 tests salle Belvédère, 4 tests serveur Phase 26 ; les 535 tests front et 83 serveur précédents restent verts après mise à jour des seuls compteurs 15 salles / 50 chapitres / grille 10 × 3). Détails et chiffres : [docs/PHASE26.md](docs/PHASE26.md).

## Phase 25 — Le Cabaret d’Or, le Keno et le Sic Bo (résumé)

- **Le Cabaret d’Or (14e salle)** : scène surélevée, rideau de velours animé, trois projecteurs colorés, cinq tables rondes en marbre noir avec sièges et boissons (collisions), balcon, piano et micro ; deux danseuses stylisées Blender (`tools/blender/p25.py`, `danseuse_1.glb` et `danseuse_2.glb`, repli procédural) et Léo sur scène ; huit visiteurs assis face à la scène. **Spectacle automatique** : cycle de 6 min, spectacle de 40 s, premier 4 s après l’entrée, musique WebAudio de Léo, lumières et rideaux animés, danse, salut ; piloté par l’horloge, sans boucle bloquante. Budget : **115 draw calls / 62 590 triangles / 58 maillages** (< 200) ; décor statique fusionné 44 maillages / 13 442 triangles / 3 lumières.
- **Keno** : grille de **80 numéros**, **1 à 10** cochés, **20** tirés, gains par correspondances (table complète accessible), RTP exact affiché dynamiquement (3 numéros 90,19 %, 5 : 79,67 %, 10 : 64,63 %) et **RTP mesuré sur 100 000 tickets** (92,20 % / 81,16 % / 63,55 %) ; mise 10–100 RC, tirage animé, historique, mode démo.
- **Sic Bo** : **3 dés**, Petit/Grand (1:1, perdent sur brelan), sommes 4–17 (60:1 à 6:1), brelan tous 30:1, brelan précis 180:1, paire précise 10:1, simple numéro 1:1/2:1/3:1 ; tableau des gains par famille avec **RTP exact** (Petit/Grand 97,22 %, brelan tous 86,11 %, brelan précis 83,80 %, paire 81,48 %, simple 92,13 %, somme 4 84,72 %, somme 7 90,28 %, somme 9 81,02 %) et **RTP mesuré sur 100 000 lancers** ; dés animés au résultat exact, mise réglable, historique, mode démo.
- **Fin des gels au changement de salle** : `HallBuild.prepareRoom` préchauffe matrices et lumières de la salle cible et d’une voisine (et des salles à ±12 m dans le couloir) ; `Game.teleportToRoom` saute une fois la cible prête, mesure la préparation et affiche un **fondu de 380 ms** (`.room-fade`) ; **un seul moteur 3D** reste monté. Préparation bloquante mesurée sur le site déployé : **0,10–0,30 ms** (objectif < 250 ms) sur 6 changements enchaînés.
- **Carrière saison 4** : chapitres **31 à 40** (Cabaret d’Or, Keno, Sic Bo : visites, spectacles, tickets, 3 numéros trouvés, gain Keno, lancers et gains Sic Bo, tableau des gains, 3 puis 5 spectacles), récompenses 600 à 1 200 RC ; **rendez-vous du jour au cabaret** (« Voir le spectacle du Cabaret d’Or », 250 RC) ; métriques `cabaretVisits`, `cabaretShows`, `kenoPlays`, `kenoWins`, `kenoBestHits`, `sicboRolls`, `sicboWins` ; sauvegardes existantes compatibles (reprise sans perte).
- **8 nouveaux succès** FR/EN (Premier rideau, Habitué du Cabaret, Premier ticket Keno, Adepte du Keno, Cinq numéros, Premier lancer Sic Bo, Adepte du Sic Bo, Cinq lancers gagnants) + miroir serveur et migration des anciens profils.
- **Performance** : hall **82 draw calls** (< 200), salle des machines **146** (< 150, marge 4), cabaret **115** (< 200), Keno **33** (< 180), Sic Bo **70** (< 180). Les 13 anciennes salles, les 12 jeux, la carrière et la Ligue restent verts.
- **Tests** : `npx tsc -b`, `npx eslint .`, `npx vite build` verts ; **535 tests front / 49 fichiers** et **83 tests serveur** verts (dont RTP Keno et Sic Bo mesurés sur 100 000 parties/lancers, cycle du spectacle, 40 chapitres, 8 succès, décor et PNJ du cabaret, métriques de passage de salle, script Blender `p25.py`). Détails : [docs/PHASE25.md](docs/PHASE25.md).

## Phase 24 — Les gens du casino et la Roue de la Fortune (résumé)

- **Les gens du casino** : `tools/blender/p24.py` génère 6 variantes de visiteur (`visiteur_1.glb` … `visiteur_6.glb`) avec silhouette, vêtements en plusieurs pièces (costume, robe, tailleur, tenue de soirée, chapeaux), mains avec doigts et tête avec visage simple (yeux, sourcils, nez, bouche, oreilles, coiffure). Animations dans le code : debout qui regarde (tête animée), marche, joue assis, lève son verre. Placés dans le hall et la salle des machines, aux tables de blackjack, poker, roulette, craps et baccarat, au bar (barman et clients) et près de la roue (Léo le meneur). **Aucun chemin de marche ne traverse une table, une machine, une colonne, un canapé ou la roue** (vérifié par test géométrique). Les PNJ fixes sont regroupés par salle et fusionnés par matériau (1 draw call par matériau).
- **Roue de la Fortune 3D** : grande roue de **54 secteurs équiprobables** dans le hall (texture canvas dessinée depuis les mêmes données que le calcul du gain), jante et pointeur dorés, socle en marbre, animation de lancer avec décélération `easeOutQuart` (4,6 s) qui s'arrête exactement sur le secteur tiré. Gains variés : 0 (×24), ×0,5 (×12), ×1 (×6), ×1,5 (×5), ×2 (×2), ×3 (×2), ×5, ×8, ×10. **Somme des multiplicateurs 52,5 / 54 = RTP mathématique 97,22 %**, affiché dans le jeu et sur l'enseigne, mesuré à 100 000 tours par test. Mise réglable 10, 20, 50, 100, 200 RC, historique des 20 derniers tours, mode démo à solde fictif séparé (10 000 RC), annonce du meneur à chaque résultat, compte rendu « Secteur / ×multiplicateur / gain net ».
- **Carrière saison 3** : chapitres **21 à 30** (machines à sous et jackpot, Roue de la Fortune, fréquentation et salles visitées), nouveaux personnages Léo (meneur) et Nora (hôtesse), récompenses en Royal Chips et cosmétiques ; **quête du jour dédiée à la roue** (« Lancer 5 fois la Roue de la Fortune du hall », 250 RC) ; sauvegardes existantes compatibles (un joueur ayant fini les 20 premiers chapitres reprend au chapitre 21).
- **Succès et i18n** : **8 nouveaux succès** (premier tour, 10 tours, 50 tours, 5 gains, multiplicateur ×5, 500 RC nets, 100 visites, 8 salles distinctes), miroir serveur dans `server/src/progression.js` (métriques `wheelBestMultiplier`, `wheelNetWon`, `casinoVisits`, `distinctRooms`), traductions FR/EN complètes.
- **Performance** : budgets visuels respectés malgré les personnages — salle des machines **< 150 draw calls et < 150 000 triangles**, hall **< 200 draw calls** ; maillages et matériaux partagés, PNJ fixes fusionnés par salle. Tableau avant/après et mesure sur le site déployé : [docs/PHASE24.md](docs/PHASE24.md).
- **Tests** : `npx tsc -b`, `npx eslint .`, `npx vite build` verts ; **519 tests front / 47 fichiers** et **79 tests serveur** verts (dont tests Phase 24 : RTP sur 100 000 tours, mode démo, carrière saison 3, succès, quête, collisions PNJ, modèles Blender). Détails : [docs/PHASE24.md](docs/PHASE24.md).

## Phase 23 — La salle des machines, refondue et magnifique (résumé)

- **Salle des machines** : 12 machines en 3 rangées de 4, une seule famille de meubles (marbre noir, laiton, verre fumé, 3 variantes d'accent), géométries fusionnées et instanciées, écrans en textures canvas, un tapis continu, 3 suspensions douces, aucun petit objet, 4 sièges de bar, croupier-technicien animé, 2 écrans muraux de jackpot et son d'ambiance discret. **Avant / après : 600 → 115 draw calls (−80,8 %) et 500 356 → 8 226 triangles (−98,4 %)** (budget < 150 / < 150 000).
- **4 nouvelles machines** : **Royal Five** (5×3, 10 lignes, RTP affiché 95,0 %), **Double Bonus** (2 bonus doublent les lignes, 3 bonus = +7× la mise, 93,0 %), **Couronne Expansible** (colonne remplie par une couronne centrale, 95,0 %) et **Jackpot Commun** (cagnotte commune aux 12 machines, graine 5 000 RC, 2 % des mises, 1 chance sur 5 000 par tour, 94,0 %). RTP vérifiés par simulation de **100 000 tours par machine**.
- **Interface** : panneau épuré, grosses valeurs, bouton Tour unique lisible, gain affiché dans la scène (écran de la machine, canvas 58 px) au lieu d'une bannière lourde ; tableau des gains avec RTP, règle bonus et jackpot commun.
- **Progression** : **6 nouveaux succès** liés aux machines et au jackpot, miroir serveur, traductions FR/EN, compatibilité des anciennes sauvegardes (nouvelles cagnottes complétées par défaut).
- **Tests** : budget visuel mis à jour, **499 tests front / 45 fichiers** et **75 tests serveur** verts, `tsc`, `eslint`, `vite build` verts. Détails : [docs/PHASE23.md](docs/PHASE23.md).

## Phase 22 — Direction artistique minimaliste (résumé)

- **14 salles, une identité chacune** : noir profond + 2 accents, beaucoup de vide, moins d'objets mais plus grands, matières sobres (marbre, laiton, velours, verre fumé), 1 lumière conique contrastée + 1 appoint (2 lumières max par salle), brume légère par salle, une seule enseigne 3D au style uniforme. Tables jouables et collisions conservées.
- **Netteté** : MSAA 4× sur les cibles post-traitement, bloom adouci (0,10–0,15), exposition 0,96, caméra near 0,14 / far 88, textures d'enseignes sans scanlines, texte 3D uniforme, particules réduites de 36 à 24.
- **Interface** : HUD minimal qui s'efface après 3,6 s d'inactivité, typographie plus grande, moins de cadres, voile de transition doux entre menus et salles, sons d'interface plus doux.
- **Performance** : mesures runtime avant/après sur le site déployé — total des 13 salles 1 899 → 1 411 draw calls (−25,7 %) et 3 202 902 → 1 684 196 triangles (−47,4 %) ; salle Slots 836 → 600 draw calls et 672 800 → 500 356 triangles (parties fixes des rouleaux fusionnées, −117 draw calls). 2 lumières max par salle.
- **Tests** : nouveau test de budget visuel (`phase22.test.ts` : palettes, brume, décor, plafonds slots, particules), tests de décor/collisions adaptés ; **488 tests front** et **75 tests serveur** verts, `tsc`, `eslint`, `vite build` verts. Détails et captures avant/après : [docs/PHASE22.md](docs/PHASE22.md).

## Phase 21 — Nouveaux jeux et Ligue (résumé)

## Phase 21 — Nouveaux jeux et Ligue (résumé)

- **Baccara Punto Banco** : sabot de **6 jeux (312 cartes)** remélangé sous 52 cartes et **sabot visible** ; règles exactes (Joueur à 5 ou moins / s'arrête à 6-7, Banque à 5 ou moins / s'arrête à 6-7 et table de tirage complète) ; mises Joueur / Banque / Égalité avec **commission de 5 %** sur Banque ; **RTP affichés** Joueur **98,76 %**, Banque **98,94 %**, Égalité **85,64 %** ; **croupier pas à pas** (cartes révélées une à une) ; **historique B/P/T** en grille de perles et tableau des mains ; **3 IA** autour de la table, limites 20–1000 RC, budget de session et mode démo ; grandes cartes HTML lisibles et tapis procédural CSS soigné (aucun draw call WebGL ajouté).
- **Craps** : version simple et honnête (Pass / Don't Pass, point établi, relances, 7/11 naturels, craps 2/3/12, cotes réelles, 12 annule sur Don't Pass) ; **RTP affiché et expliqué** (Pass 98,59 %, Don't Pass 98,64 %, Odds 100 %, Place 6/8 98,48 %) ; dés 3D animés au résultat exact, historique des lancers (10 visibles sur 16 conservés), 3 IA, table dans la **Salle des Dés** dédiée.
- **Carrière saison 2 « Devenir une légende »** : chapitres **11 à 20** (nouveaux personnages : Aurélien banquier du VIP, Inès croupière du craps, M. Diamant directeur, Sonia légende du Royale), objectifs baccara/craps/Ligue/Prestige, **5 150 RC virtuels** et **3 cosmétiques** (`title-legende`, `emote-legende`, `frame-legende`) ; sauvegarde compatible avec les chapitres 1 à 10 (reprise au chapitre 11) et rejeu sans double récompense.
- **Ligue hebdomadaire locale** : saisons de **7 jours** (lundi 00:00 → lundi suivant) avec **remise à zéro automatique** et archivage des semaines précédentes ; classement local des **sessions** (triées par gain net), agrégat **par jeu** et **global** ; **4 paliers** à atteindre (Bronze 100 RC → +100, Argent 300 → +250, Or 800 → +600, Légende 2 000 → +1500), réclamation unique par semaine ; accessible depuis le menu principal, la pause et la carrière.
- **Succès et i18n** : **9 nouveaux succès** (6 jeux/carrière + 3 Ligue), miroir serveur (`server/src/progression.js`), titre et cosmétiques Saison 2 côté serveur, traductions FR/EN complètes (garde-fou vert).
- **Tests** : 15 nouveaux tests front (baccara 100 000 donnes + RTP, craps 100 000 mains + RTP, carrière saison 2 et compatibilité, Ligue et paliers, succès) et 1 test serveur ; **485 tests front / 43 fichiers** et **75 tests serveur** verts, `tsc`, `eslint`, `vite build` verts. Détails : [docs/PHASE21.md](docs/PHASE21.md).

Le frontend est un site statique (React + TypeScript + Vite + Three.js + Zustand) déployé sur GitHub Pages. Le futur serveur multijoueur (Node.js + Socket.IO, autoritaire) vivra dans un dossier séparé `server/` du même dépôt et sera hébergé ailleurs que sur Pages.

## Multijoueur (Phase 5)

Le mode en ligne est fourni par le serveur autoritaire du dossier `server/` (Node.js + Socket.IO, comptes,
salons, tables publiques/privées, bots, chat, poker cash et Sit & Go, roulette, blackjack, baccarat, craps,
machines à sous partagées). Voir [server/README.md](server/README.md) pour le lancement, les tests et le déploiement.

- **Indicateur permanent** dans le HUD : « Hors ligne · solo », « Connexion… », « En ligne · N joueurs » ou
  « Serveur injoignable · solo ». Sans `VITE_SERVER_URL` au build (ou si le serveur est absent), le jeu reste
  exactement le casino solo : 15 salles, jeux, défis et portefeuille local, sans aucune régression.
- **Accès** : bouton de l’indicateur (souris libre / mobile) ou menu pause → « Salon multijoueur ».
  Pseudo + avatar, jeton de session conservé dans le navigateur (reconnexion automatique).
- **En jeu** : les autres joueurs de la salle apparaissent en 3D (modèle Blender `patron.glb` teinté par avatar,
  pseudo au-dessus de la tête, déplacements interpolés, marche animée).
- **Configuration** : `VITE_SERVER_URL` (voir `.env.example`) ; en local `cd server && npm install && npm start`
  puis `VITE_SERVER_URL=http://localhost:8787 npm run dev`.
- **Portée** : le solde en ligne (serveur, 10 000 RC au départ) est distinct du portefeuille solo local.
  Les mini-jeux d’arcade et les défis restent solo.

## État actuel — Phase 4b : poker Texas Hold’em et craps jouables (avec roulette, blackjack et baccarat)

### Les 15 salles

Le casino est un bâtiment 3D de 80 m × 49 m relié par un couloir central, l’**Avenue Royale** (tapis de velours, lustres, piliers, enseignes lumineuses au-dessus de chaque porte, écrans d’information, bancs, PNJ qui déambulent). Chaque salle a son sol, ses murs, son éclairage, son enseigne et son ambiance propres :

| Salle | Contenu |
| --- | --- |
| **Hall Principal** | Accueil, marbre en damier, lustres monumentaux, comptoir d’accueil, banquettes, bornes d’information |
| **Salle des Machines à Sous** | Les **10 machines jouables**, chacune avec son modèle 3D distinct (couleurs, enseigne, symboles, ornements de bandeau, médaillons latéraux, néons) |
| **Salle de Blackjack** | 3 tables de blackjack (cartes, sabot, jetons, chaises), croupier et joueurs décoratifs |
| **Salle de Poker** | 3 tables de poker sous suspensions, cartes communes, jetons et 4 PNJ assis par table (styles prudent, agressif, bluffeur, mathématique) |
| **Salle de Roulette** | 3 tables de roulette européenne avec roue 3D animée (rotor numéroté, bille en orbite) et tapis de mise |
| **Salle des Dés (Craps)** | 2 tables de craps : dés 3D animés, croupier animé au lancer, tapis de mises, sculpture de dés |
| **Salle des Tournois** | Scène surélevée, écran de classement, pupitre, rangées de sièges, faisceaux lumineux, faisceaux lumineux |
| **Salon VIP** | Baccarat, velours rouge, lustres, coin salon, champagne, statue dorée, cordons |
| **Bar Le Royale** | Comptoir, 5 tabourets, contre-bar avec 66 bouteilles instanciées, tireuses, tables hautes, juke-box, néon |
| **Espace Social** | Fontaine des vœux animée, quatre coins salon, vitrine des trophées, écrans muraux |
| **Salon Astral** | Station orbitale : voûte étoilée, planète, modules de sièges, lampadaires, machine Cascade 243 et roue de bonus animées, 3 tables jouables (Phase 13) |
| **Taverne du Pirate** | Rhumerie enfumée : poutres, tonneaux, canons, comptoir de rhum, lanternes, 3 tables jouables avec dés animés (Phase 13) |
| **Salle Prestige** | Salon privé marbre noir et velours pourpre : 3 tables à hautes limites (blackjack, roulette, poker), croupier privé, lustres, colonnes, banquettes (Phase 20 ; accès niveau 5 ou 2 chapitres de carrière) |
| **Le Cabaret d’Or** | Salle de spectacle : scène surélevée, rideau de velours, trois projecteurs, cinq tables rondes avec sièges et boissons, balcon, piano, deux danseuses Blender et Léo sur scène ; spectacle automatique de 40 s toutes les 6 min, 8 visiteurs assis face à la scène ; accès à la borne Keno (Espace Social) et à la borne Sic Bo (Salle des Dés) (Phase 25) |

- **Plan du casino** : bouton « Plan du casino » dans le menu principal et dans la pause. Il affiche les 15 salles sur une carte (grille 10 × 3) et permet de **s’y téléporter instantanément**.
- **HUD de salle** : nom de la salle en cours et **mini-boussole** (la flèche indique le nord du casino) en jeu.
- **Tables et objets interactifs** : chaque table, comptoir, fontaine, vitrine, scène et l’accueil est approchable avec une invite cohérente (`E` sur PC, bouton Interagir sur mobile) affichant le nom et la règle en une ligne. Les tables de roulette, de blackjack, de baccarat, **de poker et de craps ouvrent un vrai jeu** (voir ci-dessous). Le bar, la fontaine, la vitrine, la scène, le coin salon et l’accueil ouvrent une fiche **« Disponible à la Phase 4 »** : aucun bouton factice, aucun Royal Chip engagé.
- **PNJ décoratifs** : marcheurs dans le couloir, le hall et la salle des machines ; joueurs assis aux tables de blackjack, poker, roulette, craps, baccarat et au bar ; croupiers, barman, intervenant sur scène et invités debout. Animations simples (marche, rebond, oscillation). Ils ne bloquent pas le joueur.
- **Décor** : fontaine animée, statues, jardinières, écrans LED, vitrines, néons, lustres et suspensions.
- **Collisions** : murs, cloisons, portes (ouvertures de 3,6 à 5 m), tables, comptoirs, mobilier et bornes bloquent le joueur ; les 10 salles et le couloir sont entièrement parcourables à pied.
- **Qualité Faible / Moyenne / Élevée / Ultra** respectée partout : reflets au sol (uniquement dans le hall et le couloir, et seulement en Élevée / Ultra), ombres, bloom, lumières d’appoint. Seule la salle du joueur (et les salles proches de sa porte dans le couloir) est rendue à chaque image ; les bouteilles du bar et les cristaux des lustres sont instanciés.
- **Contrôles conservés** : ZQSD / WASD, souris, `E`, `Échap` ; mobile : joystick, regard tactile, bouton Interagir. `Échap` ouvre la pause, ferme les modales et la fiche Phase 4 sans casser l’état.
- **Roue de la Fortune (Phase 24)** : dans le hall, on s’approche de la grande roue et `E` ouvre le panneau de jeu (la roue 3D reste visible à gauche, le meneur Léo à côté). Mise réglable (10 à 200 RC), mode démo séparé, RTP affiché 97,22 %, répartition des 54 secteurs, historique des 20 derniers tours, annonce du résultat par le meneur. `Échap` ou « Quitter » referme le panneau. Aucun argent réel.
- **Machines à sous (Phase 2 conservée)** : on s’approche d’une machine, `E` glisse la caméra face à elle, `Échap` ou « Quitter » rend la caméra au joueur au même endroit. Rouleaux 3D qui tournent et s’arrêtent un par un, 5 lignes visibles, mise par ligne × lignes, gains, jackpot progressif (5 % de chaque mise, 3 symboles sur la ligne centrale), table de paiement, historique, sons synthétisés, export GLB.

### Les 10 machines de la spécification

Toutes exposées dans la salle des machines et **réellement jouables** avec le moteur générique de la Phase 2 et leur configuration propre (thème, symboles, bandes, table de paiement, mises, cagnotte de jackpot, musique) :

| Machine | Couleur d’accent | Jackpot de départ |
| --- | --- | --- |
| Classic Slots | rouge | 5 000 |
| Golden Fortune | or | 7 500 |
| Lucky Seven | vert | 6 000 |
| Dragon Treasure | émeraude | 8 000 |
| Royal Diamonds | bleu roi | 10 000 |
| Neon Nights | rose néon | 9 000 |
| Ancient Egypt | sable | 11 000 |
| Cosmic Jackpot | violet | 12 000 |
| Pirate Gold | ambre | 7 000 |
| Mythic Legends | pourpre | 15 000 |

**Phase 23** : la salle expose désormais **12 machines** en 3 rangées de 4 — 8 historiques (`classic-slots`, `golden-fortune`, `lucky-seven`, `royal-diamonds`, `neon-nights`, `cosmic-jackpot`, `pirate-gold`, `las-vegas-retro`) et les 4 nouvelles :

| Nouvelle machine | Règles | RTP affiché | RTP mesuré (100 000 tours) |
| --- | --- | ---: | ---: |
| Royal Five | 5 rouleaux × 3 rangées, 10 lignes | 95,0 % | 94,99 % |
| Double Bonus | 2 bonus = lignes ×2 ; 3 bonus = +7× la mise | 93,0 % | 92,79 % |
| Couronne Expansible | couronne centrale = colonne entière | 95,0 % | 95,04 % |
| Jackpot Commun | cagnotte commune (graine 5 000, 1/5 000 par tour) | 94,0 % | 94,31 % |

Les 3 machines bonus historiques (`wild-west`, `atlantis`, `las-vegas-retro`) restent jouables via leur configuration ; `las-vegas-retro` est dans la salle. Le jackpot commun (`room-jackpot`) est alimenté par les 12 machines et affiché sur les écrans muraux.

Les configurations sont séparées dans `src/data/machines/` (`phase23.ts` pour les 4 nouvelles) ; les emplacements dans `src/data/machines/placements.ts`.

## Jeux de table (Phase 4a)

Les tables de roulette (salle de roulette, 3 tables), de blackjack (salle de blackjack, 3 tables) et de baccarat (salon VIP) sont jouables avec de vrais calculs et des Royal Chips virtuels. `E` entre à table : la caméra passe sur la table en 3D, `Échap` ou « Quitter » rend la caméra au joueur au même endroit (impossible de quitter pendant une animation en cours).

| Jeu | Règles appliquées | Paiements |
| --- | --- | --- |
| **Roulette européenne** | 37 numéros (0 à 36), roue 3D qui ralentit, bille qui tombe dans la case, tapis cliquable, jetons 3D posés sur le tapis, historique des tirages | Plein 35:1, cheval 17:1, transversale et carré 8:1, douzaine et colonne 2:1, chances simples 1:1. **Perte simple** : le zéro fait perdre toutes les mises, y compris les chances simples (pas de mise en prison) |
| **Blackjack** | Sabot de 6 jeux (312 cartes), cartes 3D distribuées et retournées, croupier qui tire à 16 et reste à 17 (17 souple inclus), assurance 2:1, blackjack naturel 3:2, règle européenne **sans trou noir** si l’assurance est refusée | Tirer, rester, doubler, séparer (jusqu’à 4 mains, as séparés = une carte chacun), égalité = mise rendue |
| **Baccarat Punto Banco** | **Phase 21** : sabot de **6 jeux (312 cartes)** visible et remélangé sous 52 cartes, **croupier pas à pas** (cartes révélées une à une), **table de tirage fixe complète** (Joueur sur 0-5, Banque sur 0-5 puis règles selon la 3e carte), 3 IA, historique B/P/T, RTP affichés (Joueur 98,76 %, Banque 98,94 %, Égalité 85,64 %) | Joueur 1:1, Banque 0,95:1 (commission 5 %), Égalité 8:1 ; en cas d’égalité, Joueur et Banque récupèrent leur mise |

- **Interface** : tapis / mains en HTML au-dessus de la vue 3D, gros boutons tactiles, sélecteur de jetons, mise totale, annuler / effacer / **mise max** / **mise répétée**, bandeau de gain ou de perte animé, historique des parties par table (conservé dans le portefeuille localStorage), modale « Règles ».
- **3D et sons** : cartes 3D créées pour la main (rang et couleur), jetons 3D sur le tapis, roue et bille animées, sons synthétisés de jetons, de cartes, de roue et de bille, résultats de gain / perte.
- **Économie** : le solde ne devient jamais négatif ; une mise n’est acceptée que si elle est couverte ; les parties de table sont enregistrées dans `tableHistory` (même sauvegarde localStorage que les machines à sous, rétrocompatible).

## Poker Texas Hold'em et Craps (Phase 4b)

Les tables de poker (salle de poker, 3 tables) et de craps (salle des dés, 2 tables) sont désormais **réellement jouables** avec des Royal Chips virtuels. `E` entre à table : la caméra se braque sur la table 3D, `Échap` ou « Quitter » rend la caméra au joueur au même endroit (impossible pendant une main de poker, un lancer de dés ou tant que des mises de craps sont en jeu). Les tables privées et le multijoueur restent réservés à la Phase 5.

### Poker Texas Hold'em

| Élément | Détail |
| --- | --- |
| **Adversaires** | 4 bots gérés par l'ordinateur, un par style : Comtesse Vera (prudent), Marco « Lux » (agressif), Dorian Bluff (bluffeur), Prof. Ada (mathématique). Décisions mêlant force de main, cotes du pot et tirage aléatoire pondéré : jamais prévisibles. |
| **Déroulement** | Bouton tournant, blindes, 2 cartes fermées, flop (3 cartes), turn, river ; check, call, raise, fold, all-in ; tours de parole, relances minimales, relance qui rouvre l'action, tapis, élimination, main suivante. |
| **Classement des mains** | Évaluateur exact de 7 cartes (21 combinaisons de 5) : carte haute, paire, double paire, brelan, suite (roue A-2-3-4-5 incluse), couleur, full, carré, quinte flush, quinte flush royale ; départage par les kickers ; partage du pot en cas d'égalité parfaite (odd chips au premier siège après le bouton). |
| **Pots** | Pots principal et secondaires calculés automatiquement en cas d'all-in (chaque joueur ne peut gagner que ce qu'il a couvert) ; les jetons sont toujours conservés. |
| **Cash game fictif** | Blindes 10/20 ; le joueur joue avec son solde de Royal Chips (chaque mise est débitée du portefeuille, les gains sont crédités au règlement de la main) ; les 4 adversaires ont 1 000 jetons et se recavent s'ils tombent à zéro. |
| **Sit & Go** | Inscription 500 RC, 1 000 jetons chacun, blindes qui doublent toutes les 4 mains (10/20 → 320/640), éliminations, fin quand un seul joueur possède des jetons ; récompense de 2 000 RC au vainqueur, inscription perdue si éliminé ou si la table est quittée en cours de tournoi. |
| **3D et sons** | Cartes 3D distribuées depuis le sabot, retournées au flop/turn/river et révélées au showdown, jetons 3D pour le pot et les mises de chaque siège, PNJ assis autour de la table, sons de cartes, de jetons et de gain/perte. |
| **Interface** | Panneaux des 4 adversaires (style, cartes, tapis, mise, dernière action, main au showdown), pot et cartes communes, votre main et votre main actuelle, boutons Se coucher / Parole / Suivre / Relancer (curseur + ½ pot / Pot / Tapis) / Tapis, journal des coups, bandeau de résultat, modales « Règles » et « Historique » (une entrée par main). |

### Craps 3D

| Élément | Détail |
| --- | --- |
| **Dés** | Deux dés physiques 3D qui roulent, rebondissent et s'arrêtent sur le résultat tiré aléatoirement ; le croupier 3D au bout de la table arme et lance son bras. |
| **Phases** | Come-out (pastille OFF) puis point établi (pastille ON avec le numéro) ; 7-out ou point répété ramènent au come-out. |
| **Mises** | Pass Line, Don't Pass, Come, Don't Come, Odds Pass, Odds Don't, Place 6, Place 8. Odds disponibles uniquement point établi avec la mise Pass / Don't Pass correspondante. |
| **Paiements** | Pass / Don't Pass / Come / Don't Come 1:1 ; Odds Pass 2:1 sur 4/10, 3:2 sur 5/9, 6:5 sur 6/8 ; Odds Don't 1:2 sur 4/10, 2:3 sur 5/9, 5:6 sur 6/8 ; Place 6/8 7:6 ; Don't Pass / Don't Come : 12 annule la mise (push). |
| **Résolution** | Come et Don't Come se règlent au lancer suivant (7/11 gagnent pour Come, 2/3/12 perdent ; 2/3 gagnent pour Don't Come, 12 annule, 7/11 perdent) puis suivent leur propre numéro, avec gain sur ce numéro (Come) ou sur 7 (Don't Come). Toutes les mises sont réglées à chaque lancer et les mises gagnantes retirées et créditées ; un 7 en phase de point résout toutes les mises. |
| **RTP (Phase 21)** | RTP affiché et expliqué dans l'interface : Pass Line **98,59 %**, Don't Pass **98,64 %**, Odds **100 %** (cotes réelles), Place 6/8 **98,48 %** ; dés équilibrés, résultat 3D exactement égal au tirage du moteur. |
| **Interface** | Pastille ON/OFF, deux dés animés, total et événements du lancer, encart « RTP expliqué », tapis de 8 boutons de mise avec montant en jeu et paiement affiché, mises Come/Don't Come « en voyage », sélecteur de jetons, total en jeu, boutons Effacer (remboursé avant lancer) et Lancer les dés, historique des 10 derniers lancers, bandeau de gain/perte, modales « Règles » et « Historique ». |

- **Économie** : solde jamais négatif ; les mises de craps sont débitées à la pose (remboursées si « Effacer » avant le lancer) et les mises réglées à chaque lancer ; poker et craps enregistrent leurs parties dans `tableHistory` (même sauvegarde localStorage rétrocompatible, `game: 'poker' | 'craps'`).
- **Fichiers** : moteurs purs `src/games/poker.ts`, `src/games/pokerBots.ts`, `src/games/craps.ts` ; magasin `src/games/tableStore.ts` ; 3D `src/three/models/TableGames3D.ts` et `src/three/scenes/rooms/props.ts` ; écrans `src/ui/table/PokerGame.tsx` et `src/ui/table/CrapsGame.tsx` ; styles `src/styles/tables.css`.

## Logique de jeu testable et prête pour un serveur autoritaire

La logique des machines à sous est dans `src/slots/`, en **fonctions pures sans aucune dépendance à l’affichage** (ni Three.js, ni React, ni DOM) :

| Fichier | Rôle |
| --- | --- |
| `src/slots/types.ts` | types des configurations, lignes, tables de paiement, jackpot |
| `src/slots/rng.ts` | générateur déterministe (mulberry32) et tirage de graine |
| `src/slots/engine.ts` | validation d’une configuration et d’une mise, tirage des positions d’arrêt, grille visible, calcul des lignes gagnantes |
| `src/slots/jackpot.ts` | part de mise versée à la cagnotte, montée, paiement et remise à la valeur de départ |
| `src/slots/resolveSpin.ts` | **point d’entrée unique d’un tour** : entrée `{ config, balance, jackpotPool, betPerLine, activeLines, rng }` → résultat complet ou erreur (`insufficient-funds`, `invalid-bet`, `invalid-lines`…) |
| `src/slots/stripBuilder.ts` | construction déterministe des bandes de rouleaux à partir de poids |

Le serveur autoritaire pourra réutiliser `resolveSpin()` tel quel. Côté client, `src/slots/slotStore.ts` orchestre uniquement l’affichage, le portefeuille et l’audio.

### Données pures des salles et des tables

| Fichier | Rôle |
| --- | --- |
| `src/data/rooms.ts` | plan du casino : 15 salles (dont Salon Astral, Taverne du Pirate, Salle Prestige, Cabaret d’Or et Belvédère), bornes, portes, points d’arrivée, carte du menu, `getZoneAt()`, `teleportDestination()` |
| `src/data/tables.ts` | tables et objets interactifs : salle, type, nom, règle en une ligne, position |
| `src/data/machines/placements.ts` | emplacements des 10 machines dans la salle des machines |

### Tests unitaires (Vitest)

```bash
npm test
```

Les tests (**535 tests front répartis en 49 fichiers + 83 tests serveur** après la Phase 25, dont 11 tests `phase25.test.ts` : Keno et Sic Bo RTP exacts et mesurés sur 100 000 parties/lancers, cycle du spectacle, carrière 31–40, 8 succès, défi du jour ; 5 tests `phase25.test.ts` des salles : 14e salle, danseuses Blender, Léo et 8 visiteurs, budget et collisions du cabaret, métriques de passage de salle ; et 4 tests serveur Phase 25 : 8 succès en miroir, métriques cabaret/Keno/Sic Bo, migration des anciens profils, script Blender `p25.py`) couvrent : l’audio (réglages, bus, ambiances, mute), les VFX (plafonds, recyclage), puis : la logique des machines (configurations, mises, rouleaux, lignes, jackpot, déterminisme, portefeuille, RTP sur 60 000 tours), les données des 10 salles (unicité, pas de chevauchement, portes dans les murs et non bloquées, points d’apparition, carte 7 × 3, `getZoneAt`), les emplacements des 10 machines et les tables interactives ; les moteurs de table (roulette, blackjack, baccarat, **poker** : catégories, kickers, roue, tours de mise, relances, all-in, pots secondaires, partage du pot, simulation de bots ; **craps** : come-out, point, 7-out, Come/Don't Come, Odds Pass/Don't, Place 6/8, paiements) et l’intégration au magasin de table et au portefeuille (débits, crédits, historique, blocage de sortie pendant une animation).

## Économie Royal Chips

Solde de départ 10 000, sauvegardé dans le navigateur (`localStorage`), avec l’historique des 60 derniers tours, les cagnottes de jackpot par machine, la mise, les lignes et le réglage du son. Impossible de miser plus que son solde (bouton désactivé et contrôle dans la logique).

## Commandes

```bash
npm install
npm run dev        # serveur de développement Vite
npm run typecheck  # vérification TypeScript stricte (tsc -b)
npm run lint       # ESLint
npm test           # tests unitaires Vitest
npm run build      # build de production
```

Déploiement : chaque push sur `main` déclenche `.github/workflows/deploy.yml`, qui vérifie les types, lance les tests, construit le site et le publie sur GitHub Pages (source : GitHub Actions).

## Phase 7 — Finition : audio, VFX, optimisation, responsive

### Audio (100 % synthèse WebAudio, aucun fichier audio)

Tous les sons sont générés par code (oscillateurs + bruit filtré) dans `src/audio/AudioEngine.ts` : **0 fichier audio**, **0 dépendance externe**.

- **Bus séparés** : général (master), musique, effets, ambiance, avec réglages persistés (`royale-casino:v2:audio`) et coupure du son (déjà dans le portefeuille). Réglables depuis le menu principal (bouton « 🔊 Son ») et le menu pause.
- **Ambiance par salle** : 11 thèmes (`hall`, `corridor`, `slots`, `blackjack`, `poker`, `roulette`, `craps`, `tournaments`, `vip`, `social`, `bar`) — pad lent + souffle filtré + événements lointains (jetons, cloches, verres). Un seul timer et une seule nappe de bruit, recyclés à chaque changement de salle.
- **Machines à sous** : musique propre à chaque machine (WebAudio, boucle de croches), rouleaux, arrêts, gain, gros gain, jackpot. **Roue de la Fortune** : ambiance du hall, rotation de la roue, clics de secteur, gain ou perte, annonce du meneur.
- **Tables** : jetons, cartes distribuées / retournées, roue de la roulette, lancer et chute des dés, gains et pertes.
- **Réactions** : succès, niveau, mission, récompense (toasts de progression) et résultats `slots:win` diffusés par le serveur en multijoueur (jackpot / gros gain / gain).
- **Politique navigateur** : le contexte audio n’est créé qu’après le premier clic / touche ; sans WebAudio ou dans un environnement de test, le moteur reste silencieux sans erreur.

### VFX (`src/vfx/`, `src/ui/VfxLayer.tsx`)

- Confettis / pièces / étoiles / étincelles en CSS animé (`transform` + `opacity`), flash lumineux, texte flottant (« +X RC », « GROS GAIN ! », « JACKPOT ! », « Succès débloqué ! »).
- **Plafonds** : 36 particules DOM au maximum par événement (18 en jackpot sur mobile, 12 en gros gain…), 6 événements simultanés, suppression automatique après ~1,5 s (recyclage).
- Déclencheurs : règlement des machines à sous, gains de table (roulette, blackjack, poker), toasts de progression, résultats `slots:win` du serveur.
- Enseigne LED défilante dans le menu, respect de `prefers-reduced-motion`.

### Optimisation — chiffres mesurés

Mesures relevées dans le navigateur (build de développement, `window.__royale.perfReset()` puis `roomTo(salle)`, une trame stabilisée par salle, panneau `?perf=1` actif) :

| Salle | Draw calls | Triangles | Meshes |
| --- | ---: | ---: | ---: |
| Hall | 285 | 301 270 | 86 |
| Machines à sous | 595 | 421 678 | 577 |
| Blackjack | 88 | 154 890 | 45 |
| Poker | 164 | 329 268 | 112 |
| Roulette | 104 | 152 892 | 48 |
| Craps | 95 | 130 164 | 32 |
| Tournois | 56 | 106 106 | 22 |
| VIP | 168 | 196 380 | 77 |
| Social | 89 | 165 974 | 51 |
| Bar | 95 | 152 654 | 83 |

- **Avant / après Phase 7** : la scène 3D n’a pas été alourdie ; le seul changement de rendu est le **cache de visibilité** dans `HallScene.ts` (`updateVisibility`) : groupes et lumières ne sont recalculés que lors d’un changement de salle, ou tous les 25 cm dans le couloir, au lieu de chaque image.
- Acquis conservés : qualité **Auto** par défaut, plafonds de pixel ratio, reflets limités, ombres statiques, `?perf=1`.
- Pas de nouvelle allocation par image dans la boucle de rendu ; les particules VFX sont des nœuds DOM éphémères supprimés par timer (aucune fuite).
- `perf.resetRoomStats()` + `window.__royale.perf()` / `perfReset()` (mode dev uniquement) permettent de refaire les mesures.

### Responsive PC + mobile

- Testé en 390 × 844 (portrait tactile), 844 × 390 (paysage) et bureau : menu, hub de progression, panneau audio, monde 3D, HUD tactile (joystick, pause, interaction), barre en ligne.
- Correctifs Phase 7 (`src/styles/phase7.css`) : safe areas `env(safe-area-inset-*)` (menu, joystick, pause, interaction, toasts), enseigne LED dans le flux sur mobile, hub plein écran avec bouton fermer 42 px et titres compacts, barre en ligne placée entre le titre et le bouton pause en portrait (sans recouvrir le joystick), menu défilable en paysage, zones tactiles ≥ 44 px pour les réglages audio.

### Poids du build

`npm run build` : `index-*.js` ≈ 1 476 kB (gzip ≈ 409 kB), `index-*.css` ≈ 119 kB (gzip ≈ 24 kB), 40 modèles GLB ≈ 4,9 Mo, total `dist/` ≈ 8,5 Mo.

## Déployer le serveur multijoueur (Render gratuit, pas-à-pas)

> **État actuel : le serveur n’est pas hébergé.** Le site public fonctionne en solo / progression locale ; le mode en ligne reste « Serveur injoignable · solo » tant que `VITE_SERVER_URL` n’est pas défini.

1. Pousser le dépôt sur GitHub (déjà fait : `Aless-m28/Gamble`).
2. Sur [render.com](https://render.com), créer un compte gratuit, puis **New → Web Service**.
3. Choisir **Build and deploy from a Git repository**, sélectionner le dépôt `Gamble`.
4. Renseigner :
   - **Root Directory** : `server`
   - **Runtime** : `Node`
   - **Build Command** : `npm ci`
   - **Start Command** : `npm start`
   - **Instance Type** : Free
5. Dans **Environment**, ajouter :
   - `ALLOWED_ORIGINS` = `https://aless-m28.github.io` (CORS : le serveur n’accepte que les origines listées ici, séparées par des virgules ; ajouter aussi l’URL de prévisualisation si besoin)
   - `DATA_FILE` = `/var/data/db.json` (ajouter un disque persistant gratuit si disponible, sinon les données restent en mémoire du disque Render et sont perdues au redéploiement)
   - `PORT` est fourni automatiquement par Render (ne pas le fixer).
6. Déployer, puis copier l’URL fournie par Render (par ex. `https://gamble-server.onrender.com`). Vérifier `https://<url>/health` → `{"ok":true,...}`.
7. Dans GitHub : **Settings → Secrets and variables → Actions → Variables → New repository variable** : nom `VITE_SERVER_URL`, valeur l’URL Render (sans slash final).
8. Relancer le workflow : **Actions → Deploy to GitHub Pages → Run workflow** (ou pousser un commit sur `main`). Le build injecte `VITE_SERVER_URL` ; le site public passe alors « En ligne ».
9. Le serveur gratuit Render s’endort après ~15 min d’inactivité : le premier réveil peut prendre ~30 s.

CORS : le serveur autorise les origines de `ALLOWED_ORIGINS` et les requêtes sans origine (santé, tests). Avec `https://aless-m28.github.io`, le site GitHub Pages est autorisé ; Socket.IO passe par WebSocket sur la même origine autorisée.

## Phase bonus 8 — Nouveaux jeux et tables

Sept activités supplémentaires, toutes 100 % virtuelles (Royal Chips), sans bouton factice. Accessibles depuis le menu principal : **🎁 Activités bonus** (`src/ui/bonus/BonusHub.tsx`, `src/styles/bonus.css`). Chaque activité dépense/crédite le portefeuille, déclenche l'audio (bus existants) et les VFX, et alimente le profil (XP, succès, missions, historique, niveau).

| Activité | Règles | Logique pure | Serveur (autoritaire) |
| --- | --- | --- | --- |
| **Poker vidéo · Jacks or Better** | 5 cartes, tenir/relancer, table complète (quinte royale ×250 → paire de Valets ×1) | `src/games/bonus/videoPoker.ts` | solo |
| **Bingo 3D · 75 boules** | Carton 5×5 (B/I/N/G/O, centre offert), 35 boules, ligne ×4, double ligne ×15, carton plein ×150, machine à boules animée | `src/games/bonus/bingo.ts` | `bingo:play` (carton, boules et gain tirés serveur) |
| **Machines exclusives** | 3 nouvelles machines : **Las Vegas Retro**, **Wild West**, **Atlantide** — rouleaux 3D, 5 lignes, jackpot progressif, musique propre | `src/data/machines/{lasVegasRetro,wildWest,atlantis}.ts` | solo (mêmes règles que les 10 machines) |
| **Tournoi de machines à sous** | Inscription 100 RC, 10 tours, 5 bots, classement, récompenses 500/250/120/60/30 RC | `src/games/bonus/slotsTournament.ts` | `tournament:enter` (10 tours résolus serveur) |
| **Roue de la fortune quotidienne** | 8 secteurs (20 à 500 RC ou clé de coffre), 1 tour par jour calendaire local, anti-abus par date persistée, compte à rebours | `src/games/bonus/dailyWheel.ts` | `bonus:wheel` (garde 1 tour/jour par joueur) |
| **Coffres virtuels** | Bronze 150 RC / Argent 400 RC / Or 1000 RC, ou avec 1–2 clés ; gains 40 à 1 600 RC + titres cosmétiques exclusifs conservés dans l'inventaire | `src/games/bonus/chests.ts` | solo (débit/crédit locaux) |
| **3 machines à sous bonus** | Voir « Machines exclusives » ci-dessus (3 activités jouables à part entière) | — | — |

- **Multijoueur** : en ligne (`status === 'online'`), le hub appelle les événements Socket.IO `bingo:play`, `tournament:enter`, `bonus:wheel` (serveur `server/src/bonus.js`, tests `server/test/bonus.test.js`) ; le serveur tire cartons, boules, rouleaux et segment de roue, tient les soldes et renvoie `balance`. Hors ligne ou serveur injoignable, tout fonctionne en solo local (contre bots pour le tournoi).
- **Modèles Blender** : `tools/blender/bonus.py` (exécuté par `build_all.py` et par la CI) génère `video_poker.glb`, `bingo_machine.glb`, `daily_wheel.glb` ; `tools/blender/slots.py` ajoute `slot_las-vegas-retro.glb`, `slot_wild-west.glb`, `slot_atlantis.glb` (13 machines à sous + 3 modèles bonus, soit 46 GLB au total avec les 30 autres modèles). Le rendu procédural sert de repli si un GLB manque.
- **Sauvegarde inventaire** : `royale-casino:v2:bonus` (clés, cosmétiques, coffres ouverts, jour de roue, records de tournoi, victoires bingo/poker vidéo), assainie au chargement.

### Ajouts de la Phase bonus 8 aux chiffres

- 6 nouveaux GLB (3 machines à sous, machine de poker vidéo, machine à boules de bingo, roue quotidienne) : 40 → 46 GLB générés par la CI.
- Bundle : voir le poids du build ci-dessus (Phase 7 : JS ≈ 1,51 Mo / gzip ≈ 420 ko, CSS ≈ 135 ko / gzip ≈ 27 ko après la Phase bonus 8).

## Phase bonus 9 — Événements live, saisons, battle pass, boutique, album, profil

Toute la phase fonctionne en solo local (stockage navigateur) et sa logique autoritaire est prête côté serveur (`server/src/meta.js`, événements Socket.IO `meta:*`) pour quand le serveur sera hébergé. Aucun argent réel : le pass premium s'achète uniquement en **Royal Chips virtuels (1 500 RC)**.

| Nouveauté | Détails | Logique pure | Serveur |
| --- | --- | --- | --- |
| **Saison 1 « Néon Royal »** | Dates 01/11/2026 → 01/03/2027, thème néon, récompenses gratuites et premium, compte à rebours, remise de saison −20 % | `src/games/meta/season.ts` | `meta:state` |
| **Battle pass cosmétique** | 30 paliers × 150 XP, pistes gratuite et premium, 12 objets exclusifs (skin de jetons Prisme, bannière Galaxie, dos Cosmos, cadres Aurore/Inferno, émotes, tapis Galaxie, effet Tempête, titres), XP gagnée par toutes les activités (slots, tables, bonus, missions, succès) | `src/games/meta/battlePass.ts` | `meta:pass-claim`, `meta:premium` |
| **Événements live** | Week-end double XP (sam–dim, ×2), Heures du jackpot (18h–22h, ×1,5 + 80 RC/jour), Quête du directeur en 5 étapes (parties, victoires, tours de slots, activité bonus, coffre) ; bandeau + compte à rebours dans le hub, récompenses réelles | `src/games/meta/liveEvents.ts` | `meta:quest-claim`, `meta:jackpot-bonus` |
| **Boutique étendue** | 20 objets achetables + 2 gratuits + 12 objets de pass (dont 11 exclusifs), 8 rayons (jetons, bannières, dos de cartes, cadres, titres, tapis, émotes, effets), remise de saison, filtres (rayon, possédés, pass, prix max), tri (prix, nom, nouveautés), aperçu avant achat | `src/games/meta/shop.ts` | `meta:shop-buy`, `meta:equip` |
| **Album de cartes** | 24 cartes en 4 raretés (10 communes, 7 rares, 5 épiques, 2 légendaires), gagnées en jouant (1 toutes les 4 parties, 1 par coffre, 1 par roue, 1 toutes les 3 activités bonus, tournois), doublons convertis en fragments, échange 40 fragments → carte commune, 5 récompenses de complétion | `src/games/meta/album.ts` | `meta:album-claim`, `meta:card-craft`, `album:roll` |
| **Profil enrichi** | Vitrine (bannière, titre, cadre, skin de jetons, objet épinglé, devise), niveau de compte (profil + serveur + pass), 8 statistiques, équipement depuis la collection | `src/games/meta/profile.ts` | `meta:bio`, `meta:equip` |
| **Correction Phase 8** | Les 3 machines exclusives (Las Vegas Retro, Wild West, Atlantide) sont placées dans la salle des machines (13 machines, `BONUS_SLOT_ROOM_PLACEMENTS`) ; les GLB `video_poker.glb`, `bingo_machine.glb`, `daily_wheel.glb` sont chargés dans de vraies scènes Three.js (`BonusStage.tsx`) dans le hub bonus, avec repli procédural | `src/three/BonusStage.tsx`, `src/data/machines/placements.ts` | — |

- **Application en jeu** : les skins de jetons et dos de cartes modifient le portefeuille et les cartes du poker vidéo (`data-coin`, `data-cardback`), les bannières/objets épinglés/titres/cadres s'affichent dans la vitrine et le hub ; les meubles et récompenses passent par le portefeuille et le profil existants (XP, succès, missions, historique).
- **Sauvegarde** : `royale-casino:v2:meta` (pass, objets, vitrine, album, quête, bonus jackpot, compteurs vus), assainie au chargement.
- **Tests** : 29 tests front Phase bonus 9 (`src/games/meta/__tests__/meta.test.ts`) et 6 tests serveur (`server/test/meta.test.js`).

## Phase bonus 10 — Social

Tout fonctionne en solo local (`royale-casino:v2:social` dans le navigateur) ; les mêmes règles existent côté serveur autoritaire (`server/src/social.js`, événements Socket.IO `social:*`, `table:spectate` / `table:unspectate`).

| Nouveauté | Détails | Logique pure | Serveur |
| --- | --- | --- | --- |
| **Amis** | Code d’ami à 6 caractères, demande par pseudo ou code, demandes envoyées/reçues, accepter/refuser/supprimer, présence (en ligne / en salle / hors ligne), « Rejoindre la salle », « Inviter à une table » ; en solo, demandes de démonstration simulées localement | `src/games/social/social.ts` | `social:friend-request`, `social:friend-respond`, `social:friend-remove`, `social:dm`, `social:state` |
| **Invitations** | Invitation d’un ami à une table privée (poker privé par code existant, blackjack, roulette) : code de table généré, notification accepter/refuser, code copiable | `src/games/social/social.ts` | `social:invite`, `social:invite-respond` |
| **Chat & émotes** | Chat de salon filtré et anti-spam (0,9 s entre messages, doublons 8 s, liens interdits), roue de 16 émotes, réactions rapides avec emojis flottants, commandes `/amis`, `/inviter <pseudo>`, `/table [jeu]` | `src/games/social/social.ts` | `social:chat`, `social:reaction` |
| **Spectateurs** | Mode spectateur : toutes les cartes visibles, mises à jour en direct, bouton quitter, liste des spectateurs (12 max) | `src/games/social/social.ts` | `table:spectate`, `table:unspectate`, `table:spectators`, `table:state` |
| **Classements de salle** | Par salle et par jeu (slots, roulette, poker, blackjack, baccara, craps, bonus), filtres jour / semaine / saison, gains nets | `src/games/social/social.ts` | `social:board` |
| **Replay des coups** | Roulette, blackjack, poker, craps : étapes enregistrées, lecture pas à pas, précédent/suivant, lecture auto, vitesses ×0,5 / ×1 / ×2 / ×4, code de replay partageable avec somme de contrôle | `src/games/social/social.ts` | `social:replay-save`, `social:replay-load` |
| **Objets méta en 3D** | La feutrine 3D des tables (blackjack, poker, roulette) lit le tapis équipé ; scène Three.js réelle dans l’onglet « Objets 3D » : tapis, émote en bulle au-dessus du personnage, effet lié au joueur (or, royal, tempête) | `src/games/social/social.ts`, `src/three/scenes/rooms/propsTables.ts` | `social:state` (`meta3DLook`) |

- **Interface** : bouton « 👥 Social » dans le menu principal (`src/ui/social/SocialHub.tsx`, `src/styles/social.css`), 7 onglets : Amis, Invitations, Chat & émotes, Spectateurs, Classements, Replay, Objets 3D.
- **Tests** : 16 tests front Phase bonus 10 (`src/games/social/__tests__/social.test.ts`) et 7 tests serveur (`server/test/social.test.js`).

## Phase bonus 11 — Polish final et PWA

| Nouveauté | Détails | Fichiers |
| --- | --- | --- |
| **PWA installable** | Manifest (nom, icônes 192/512, thème #07070b, standalone, raccourcis), service worker qui précache la coque, les 40 GLB (4,9 Mo) et Draco (0,75 Mo) puis sert cache-first ; navigation réseau puis repli hors ligne ; bouton « Installer l’app » (événement `beforeinstallprompt`) et poids du cache dans le hub | `public/manifest.webmanifest`, `public/icons/`, `public/sw.js`, `src/pwa/registerSW.ts` |
| **Multilingue FR / EN** | Dictionnaire FR/EN pour le menu et les nouveaux écrans, détection de la langue du navigateur (`en*` → anglais sinon français), choix persisté (`royale-casino:v2:polish`) | `src/polish/polish.ts`, `src/polish/polishStore.ts` |
| **Accessibilité** | Focus clavier visible (contour 3px), Échap ferme les hubs, rôles ARIA (`tablist`/`tab`/`tabpanel`, `dialog`, `aria-modal`, `aria-pressed`), tailles de police Normale / Grande (112 %) / Très grande (125 %), mouvement réduit (système ou manuel), contrastes renforcés, textes alternatifs | `src/styles/polish.css`, `src/ui/polish/PolishHub.tsx` |
| **Tutoriel** | Parcours guidé en 6 étapes au premier lancement (se déplacer, choisir une machine, jouer un tour, hub bonus, boutique, mode démo), relançable depuis « 🎓 Tutoriel », plus une aide « comment jouer » pour 11 jeux (roulette, blackjack, poker, craps, baccara, bingo, poker vidéo, slots, keno, roue, sic bo) | `src/polish/polish.ts`, `PolishHub.tsx` |
| **Mode démo** | Mode visiteur avec solde de démonstration séparé de 5 000 RC, bandeau permanent, crédit/reset, passage en compte complet, gains de démo exclus des classements de salle | `polishStore.ts`, `src/ui/App.tsx`, `src/games/social/socialStore.ts` |
| **Perf mobile** | Modes Auto / Min / Basse (palier low : DPR 1, sans ombres, particules ×0,35, flous et animations coupés, GLB à la demande), FPS et état du cache dans le hub, `?perf=1` conservé, mises en page testées en 390×844 et 844×390 | `src/polish/polish.ts`, `src/styles/polish.css` |
| **Capture auto des replays** | Les coups réels de roulette, blackjack, poker et craps enregistrés par le profil sont convertis automatiquement en replays (4-5 étapes, FR/EN) et apparaissent dans l’onglet Replay du hub Social ; même règle côté serveur (`replayFromRound`) | `src/games/social/socialStore.ts`, `polish.ts`, `server/src/social.js` |

- **Interface** : bouton « ⚙️ Réglages & aide » (et « 🎓 Tutoriel », « 📲 Installer l’app ») dans le menu principal → `src/ui/polish/PolishHub.tsx`, 6 onglets : Installer, Langue & accès, Tutoriel, Aide jeux, Mode démo, Perf mobile. Le tutoriel s’ouvre seul au premier lancement.
- **Tests** : 14 tests front Phase bonus 11 (`src/polish/__tests__/polish.test.ts`) et 3 tests serveur (`server/test/polish.test.js`).
- **Limites honnêtes** : le service worker ne s’enregistre qu’en build de production ; l’installation native dépend du navigateur ; la traduction FR/EN couvre désormais toutes les interfaces, tables et machines (Phase 16) ; le mode démo débite et crédite réellement les tables et machines (Phase 16) ; le serveur n’est toujours pas hébergé.

## Phase bonus 12 — Nouvelles salles et nouveaux jeux

- **Salles thématiques** : `Salon Astral` (spatial : lumière `#8f7bff`, brume `#080a1e`, nappe 220/330/440/660 Hz, 3 tables) et `Taverne du Pirate` (lumière `#ffb25e`, brume `#1a0f08`, accordéon 147/175/220/262 Hz, 3 tables), définies dans `src/games/p12/games.ts` (`P12_ROOMS`, `P12_AMBIENCES`) avec budget de draw calls (≤ 70 et ≤ 80). 6 modèles GLB ajoutés dans `public/models/` (astral_holo_table, astral_pod, astral_lamp, pirate_table, pirate_barrel, pirate_cannon). Accès depuis le menu « 🌌 Salles & nouveaux jeux » (onglet Nouvelles salles, boutons de lancement de chaque table). Limite : ce sont des salles définies en données et jouables via le hub ; elles n'ont pas encore de coque 3D complète ni de raccord au plan/à la téléportation du hall.
- **6 nouveaux jeux complets** (`src/games/p12/games.ts`, `src/games/p12/p12Store.ts`, hub `src/ui/p12/P12Hub.tsx`) : Roulette française (La Partage / En Prison), Blackjack Double Exposure, Baccarat Banque (commission 5 %), Guerre de cartes (avec bataille), Dé du Kraken (dé original : tentacule, kraken, tempête, trésor, Kraken royal ×12), machine à sous Cascade 243 (5×3, 243 façons, cascades). Mise, gains, historique, XP/succès/missions via `recordGame`, son de gain/perte, 3D via les modèles de salle.
- **Mode démo corrigé pour les nouveaux jeux** : en mode démo, les mises des nouveaux jeux débitent le solde de démo et les gains le créditent (vérifié : `demo: true` dans le journal). Les tables et machines historiques sont branchées sur le solde de démo depuis la Phase 16.
- **Saison 2 « Croisière Astrale »** : 6 paliers d'XP (300 RC, tapis Nébuleuse, émote Comète, 800 RC, effet Tempête du Kraken, titre Légende Astrale) réclamables dans l'onglet Saison 2. Limite : les cosmétiques sont enregistrés dans `royale-casino:v2:p12` et crédités, mais pas encore équipés dans les scènes 3D.
- **Traductions** : les nouveaux écrans et les noms des nouveaux jeux sont FR/EN ; les libellés historiques des tables et machines sont traduits depuis la Phase 16.
- **Serveur** : `server/src/p12.js` (roulette française, dé du Kraken, cascade, saison, `playP12Round` autoritaire) + 4 tests `server/test/p12.test.js`.
- **Tests** : 11 tests front (`src/games/p12/__tests__/p12.test.ts`).

## Phase 13 - Salles Astral et Pirate

Le **Salon Astral** et la **Taverne du Pirate** sont désormais de vraies salles 3D du casino, parcourables à pied depuis l’Avenue Royale et accessibles par le plan. Les 10 salles historiques ne changent pas.

- **Plan et téléportation** : `src/data/rooms.ts` contient 12 salles (`astral` et `taverne` ajoutées au nord-est, portes de 4 m sur le couloir, points d’arrivée, brume propre). Le bâtiment et l’Avenue Royale sont étendus jusqu’à x = 68 ; le plan du menu passe sur une grille 9 × 3 et la téléportation depuis le hall fonctionne comme pour les autres salles. Descriptions, noms de salles, brume et téléportation sont aussi dans le README et couverts par `src/data/__tests__/rooms.test.ts` et `src/data/__tests__/p13rooms.test.ts`.
- **Coque et ambiance** : sol, murs lambrissés, plafond, enseignes, écrans et lumières construits par `src/three/scenes/rooms/shell.ts`, `walls.ts`, `roomBuilders.ts` et `src/three/scenes/rooms/p12Decor.ts`.
  - **Salon Astral** : lumière principale `#8f7bff`, appoint cyan, brume et fond `#080a1e`, voûte étoilée clignotante, planète à anneaux, anneaux de plafond, modules `astral_pod`, lampadaires `astral_lamp`.
  - **Taverne du Pirate** : lumière principale `#ffb25e` (vacillement des lanternes), brume et fond `#1a0f08`, poutres, tonneaux `pirate_barrel`, canons `pirate_cannon`, comptoir de rhum, lanternes.
  - Ambiances sonores dédiées dans `src/audio/settings.ts` (`astral` : nappe spatiale 220/330/440/660 Hz ; `taverne` : accordéon 147/175/220/262 Hz).
- **Décor GLB p12** : les 8 modèles générés par `tools/blender/p12.py` et la CI (`public/models/`) sont chargés par `ModelLibrary.ts` et mis en cache par le service worker : `astral_holo_table`, `astral_pod`, `astral_lamp`, `astral_cascade_slot`, `astral_bonus_wheel`, `pirate_table`, `pirate_barrel`, `pirate_cannon`. Un repli procédural équivalent est construit si un GLB est absent (développement local sans Blender).
- **Tables 3D jouables** : chaque salle contient 3 tables 3D interactives (`src/data/tables.ts`, `kind: 'p12'`). Approcher une table et appuyer sur `E` (ou « Interagir » sur mobile) ouvre l’interface du hub p12 (`src/ui/p12/P12Hub.tsx`) par-dessus la salle, directement sur le bon jeu ; `Échap` ou « Fermer » rend la main au joueur. La logique reste `src/games/p12/games.ts` et `p12Store.ts` (monnaie virtuelle uniquement, solo local, démo gérée).
  - **Salon Astral** : Roulette française (La Partage / En Prison), Blackjack Double Exposure, Cascade 243.
  - **Taverne du Pirate** : Dé du Kraken, Guerre de cartes, Baccarat Banque.
  - Le hub « 🌌 Salles & nouveaux jeux » du menu principal reste disponible comme raccourci.
- **Animations 3D visibles** : Salon Astral = roue de bonus qui tourne (disque + jante) et 5 rouleaux de la machine Cascade 243 qui tournent puis se figent en cascade, étoiles qui scintillent ; Taverne du Pirate = 3 dés du Kraken qui roulent et rebondissent sur la table centrale, lanternes qui vacillent.
- **Draw calls mesurés** avec le panneau `?perf=1` (outil `window.__royale.perf()`, `perfReset()` après `roomTo()`, repli procédural local sans GLB p12) :

| Salle | Draw calls | Budget | Triangles | Meshes |
| --- | ---: | ---: | ---: | ---: |
| Salon Astral | 40–42 | ≤ 70 | ≈ 87 700 | 24 |
| Taverne du Pirate | 28–29 | ≤ 80 | ≈ 77 100 | 18 |

  Les maillages statiques sont fusionnés par matériau (`staticMerge.ts`) ; seules la roue, les rouleaux, les étoiles et les dés restent dynamiques.
- **Captures** : `shots/p13-rooms-astral.png`, `shots/p13-rooms-pirate.png`, `shots/p13-table3d.png` (table Dé du Kraken avec dés animés et invite).
- **Tests** : 9 nouveaux tests front (`src/data/__tests__/p13rooms.test.ts`) : présence des 2 salles dans le plan, portes et brume, carte 9 × 3, téléportation, ouverture/fermeture du hub p12, 3 tables jouables par salle reliées à `P12_ROOMS`, dégagement des tables, non-régression des tables historiques et tour joué sur chacun des 6 jeux. Total front : 347 tests / 30 fichiers ; serveur : 68 tests inchangés.
- **Build** : `tsc -b`, `eslint`, `vitest` et `vite build` propres ; bundle `index-*.js` ≈ 1 686 kB (gzip ≈ 476 kB), CSS ≈ 160 kB (gzip ≈ 31,5 kB).
- **Serveur multijoueur** : toujours non hébergé ; les deux salles et leurs tables fonctionnent en solo local.

## Phase 14 - Contenu Astral et Pirate

Nouveau contenu autour du **Salon Astral** et de la **Taverne du Pirate** : deux jeux dédiés, de la progression et des cosmétiques de la Saison 2 visibles en 3D. Tout reste en **monnaie virtuelle uniquement**, en solo local, sans aucun bouton factice ; les jeux et salles existants ne changent pas.

- **Machine à sous `astral_cascade_slot` — Cascade Astrale 243** :
  - Configuration dédiée dans `src/data/machines/astralCascade.ts` (`ASTRAL_CASCADE_CONFIG`, `ASTRAL_CASCADE_BETS`, réexportée par `src/data/machines/index.ts`) : grille 5 × 3 (243 façons), multiplicateurs croissants ×1 → ×8, jackpot cosmique à partir de 4 cascades, 5 paliers de mise (10 à 250 RC), thème astral.
  - Moteur pur dans `src/games/p12/astralCascade.ts` (`playAstralCascade`, `astralCascadeMultiplier`, `astralCascadeCheck`, `describeAstralCascade`) : réutilise les symboles, les 243 façons et la chute de Cascade 243 (`src/games/p12/games.ts`). Chaque cascade gagnante retire les symboles, fait tomber les autres et augmente le multiplicateur.
  - Store `useAstralCascade` (`src/games/p12/astralStore.ts`) : mise débitée du portefeuille unifié, gain crédité avec le libellé `Cascade Astrale 243 · gain`, journal persisté (`royale-casino:v2:astral-cascade`, 30 entrées), record du meilleur nombre de cascades et des jackpots, mode démo géré, chance de carte d'album en cas de gain (20 %).
  - 3D : le GLB `astral_cascade_slot` (déjà généré par `tools/blender/p12.py`) reste dans le Salon Astral avec ses 5 rouleaux animés (rotation puis arrêt en cascade) ; la machine est cliquable (`astral-cascade-slot`, touche E / Interagir) et ouvre l'interface dédiée `src/ui/astral/AstralCascadeGame.tsx`.
- **Jeu solo « Tour de bonus Astral » — `astral_bonus_wheel`** :
  - Logique pure dans `src/games/p12/astralBonus.ts` : 3 niveaux de mise (Bronze 25 RC / jackpot 500, Argent 50 RC / jackpot 1 000, Or 100 RC / jackpot 2 500) et roue de 12 secteurs : 4 petits gains ×1,5, 2 multi ×2, 1 multi ×3, 1 jackpot, 2 tours perdus, 2 relances gratuites (le tour suivant ne débite aucune mise).
  - Store `useAstralBonus` (`astralStore.ts`) : gains crédités dans le portefeuille unifié (`Tour de bonus Astral · gain`), journal dédié persisté (`royale-casino:v2:astral-bonus`), historique de progression (`astral-bonus`), relance gratuite conservée entre les tours, jackpot qui offre une carte d'album, mode démo géré.
  - 3D : le GLB `astral_bonus_wheel` et son disque animé sont cliquables (`astral-bonus-wheel`) et ouvrent l'interface dédiée `src/ui/astral/AstralBonusWheel.tsx` (roue CSS à 12 secteurs, rotation vers le secteur tiré, journal des résultats).
- **Progression liée aux nouveaux jeux** :
  - 4 nouveaux succès (`src/progression/catalog.ts` et miroir `server/src/progression.js`, total 30) : Pluie d'étoiles (gagner à Cascade Astrale 243), Cascade cosmique (5 tours), Roue des astres (3 tours de bonus), Habitué du Salon Astral (10 tours combinés).
  - 1 nouvelle mission quotidienne : Croisière astrale (3 tours à Cascade Astrale 243 ou au Tour de bonus Astral, métrique `astralPlays`, 180 RC + 35 XP) — 6 missions quotidiennes.
  - 2 nouvelles cartes d'album (total 26) : Écu du Kraken (rare, doublon 10 fragments) et Comète Nébuleuse (épique, doublon 20 fragments) ; récompenses de complétion mises à jour (8 rares, 6 épiques, album complet 26 cartes). Cartes obtenables en jouant (gain à Cascade Astrale, jackpot du Tour de bonus).
  - Le hub « Salles & nouveaux jeux » (`src/ui/p12/P12Hub.tsx`, onglets Nouvelles salles et Nouveaux jeux) expose les deux jeux astraux et ouvre leurs interfaces dédiées ; la boutique et les missions restent accessibles depuis les hubs existants.
- **Cosmétiques Saison 2 « Croisière Astrale » équipés en 3D** :
  - `table-nebula` (tapis Nébuleuse, valeur `nebula`, feutrine `#241a5e`), `emote-comet` (émotes Comète : ☄️ 🌠 ✨ 🌌 💫) et `effect-kraken` (Tempête du Kraken, valeur `kraken`) sont ajoutés au catalogue (`TABLE_THEMES`, `EMOTE_PACKS`, `VICTORY_ANIMATIONS`, `SHOP_ITEMS` avec `seasonOnly`) et au miroir serveur. Ils ne sont pas achetables : réclamer le palier correspondant dans la Saison 2 les ajoute à l'inventaire et les équipe automatiquement (`src/games/p12/p12Store.ts`). Le miroir social 3D (`src/games/social/social.ts`) connaît le tapis Nébuleuse, l'émote ☄️ et l'effet `kraken`.
  - Les salles 3D `Salon Astral` et `Taverne du Pirate` (`src/three/scenes/rooms/p12Decor.ts`, fonction `addSeasonCosmetics`) affichent, quand ils sont équipés et lus depuis le profil à chaque image : le tapis Nébuleuse constellé sur les tables, l'émote Comète (comète lumineuse en orbite au-dessus de la salle) et l'effet Tempête du Kraken (nuage d'orage, éclairs clignotants et pluie tropicale). Les maillages sont construits une fois, masqués par défaut, et ne coûtent aucun rendu quand rien n'est équipé.
- **Serveur (toujours non hébergé)** : `server/src/p12.js` ajoute `playAstralCascadeServer`, `spinAstralBonusServer`, les paliers de mise et les 12 secteurs ; `playP12Round` accepte `astral-cascade` et `astral-bonus` (relance gratuite sans débit). `server/src/progression.js` et `server/src/meta.js` reflètent les nouveaux succès, la mission `d-astral-3`, les cosmétiques `seasonOnly` et les 26 cartes d'album. Aucun serveur n'est déployé : tout fonctionne en solo local.
- **Captures** : `shots/p14-cascade-game.png`, `shots/p14-bonus-wheel.png`, `shots/p14-cosmetics-astral.png`, `shots/p14-cosmetics-pirate.png` (générées localement via le serveur de développement ; `shots/` est ignoré par Git).
- **Tests** : 15 nouveaux tests front (`src/games/p12/__tests__/p14.test.ts`) : configuration et moteur Cascade Astrale (multiplicateurs croissants, jackpot), roue de 12 secteurs et 3 mises (gains, relance gratuite, jackpot), cosmétiques 3D purs, stores (portefeuille unifié, journaux, refus solde insuffisant, ouverture/fermeture par la 3D) ; 6 nouveaux tests serveur (`server/test/p14.test.js`). Total : 362 tests front / 32 fichiers, 74 tests serveur / 14 fichiers.
- **Build** : `tsc -b`, `eslint .`, `vitest` et `vite build` propres ; bundle `index-*.js` ≈ 1 714 kB (gzip ≈ 484 kB), CSS ≈ 161,5 kB (gzip ≈ 31,8 kB) ; service worker `royale-casino-v14-0`.
- **Limite** : les captures et les modèles GLB (`public/models/`, générés par la CI avec Blender) ne sont pas versionnés localement dans `shots/` ; en développement sans Blender, les replis procéduraux de `p12Decor.ts` prennent le relais. Le serveur multijoueur n'est toujours pas hébergé.

## Phase 15 - Caméra de table et chargement des salles

- **Caméra de table** : quand on interagit avec une table 3D (blackjack, poker, baccara, roulette, craps), une table Phase 13 (Salon Astral, Taverne du Pirate), une machine à sous ou les machines astrales (Cascade Astrale 243, Tour de bonus Astral) et les bornes, la caméra monte en vue au-dessus de la table (plongée douce, table centrée). L'animation dure 0,6 s avec une courbe d'easing (`smoothstep`), gérée par `TableCameraRig` dans `src/game/camera/tableCamera.ts`. La caméra revient à la vue de marche à la fermeture de l'interface (Échap ou Fermer). La téléportation, le reset du joueur et le déplacement à pied remettent la caméra sur la vue normale sans changer la position du joueur.
- **Chargement des salles** : la scène est construite une seule fois. `Game.create` utilise `createHallAssembler` (`src/three/scenes/HallScene.ts`) pour construire la coque puis chaque salle une par image pendant l'écran de chargement (aucune image bloquée, progression salle par salle). Le cache `RoomBuildCache` (`src/three/scenes/roomCache.ts`) garantit une seule construction par salle ; entrer dans une salle, passer une porte ou se téléporter ne fait qu'afficher/masquer le groupe déjà en cache et allumer ses lumières (`HallBuild.roomBuildCounts` vaut 1 pour chaque salle). Les GLB sont chargés une seule fois (`ModelLibrary`) et les shaders de chaque salle sont pré-compilés pendant le chargement (`precompileVariants`).
- **Mesures (sans GPU, dans le navigateur de test)** : construction répartie en 14 étapes (coque 38,6 ms, 12 salles 539,5 ms dont la salle des machines 280,2 ms, finitions 8,9 ms), au lieu d'un bloc unique. Draw calls mesurés : hall ≈ 102–111 (budget ≤ 300), Salon Astral 48 (budget ≤ 70), Taverne 35–36 (budget ≤ 80) ; aucun maillage n'a changé (22, 31 et 25 maillages). Les freezes réels en FPS ne sont pas mesurables sans GPU : on mesure le temps de construction et le nombre de constructions.
- **Tests** : 12 nouveaux tests front (`src/game/camera/__tests__/tableCamera.test.ts` : poses au-dessus et centrées, rotation, ancre, montée 0,6 s, retour, reset ; `src/three/scenes/__tests__/roomCache.test.ts` : salle construite une seule fois et réutilisée, 12 salles → 12 constructions). Total : 374 tests front / 34 fichiers, 74 tests serveur / 14 fichiers.

## Phase 16 - Mode demo et traductions

- **Mode démo réellement débité** : toutes les tables et machines passent par la banque unifiée `src/economy/bank.ts` (`bank()`, `bankStake`, `bankSettleTableRound`, `bankSpinStart`, `bankSpinSettle`, `bankCredit`, `bankSpend`, `bankBalance`, `useBankBalance`). Quand le mode démo est actif, les mises et achats débitent le solde de démonstration (`demoDebit`) et les gains le recréditent (`demoCredit`) ; sinon, le vrai portefeuille est utilisé. Couverture : les 11 machines à sous (classiques et exclusives, donc la Cascade Astrale), roulette, blackjack, baccara, poker, craps, roue de la fortune, high card, sic bo, keno, loterie (et les jeux de précision/défis via le même chemin), plus les bonus déjà branchés. Les bonus en ligne et la synchronisation serveur sont désactivés en démo.
- **Isolation stricte** : en démo, `useWallet` (solde, cagnottes, journal, historiques, totaux) et la progression réelle (XP, succès, missions, classements) ne sont jamais modifiés ; `recordGame` ne fait rien en démo. Les historiques et statistiques de démo sont stockés à part dans `src/economy/demoLedger.ts` (`royale-casino:v2:demo-history`), chaque entrée porte `demo: true`, et les écrans Historique (machines et tables) affichent l’historique démo quand le mode démo est actif. Le solde affiché dans le HUD, les tables, les machines et les hubs est le solde démo (`useBankBalance`). Les gains démo reviennent au solde démo. Le bouton « Réinitialiser le solde démo » des réglages remet 5 000 RC et vide l’historique démo.
- **Traductions FR/EN complètes** : tous les libellés visibles en dur des interfaces historiques passent par `src/polish/polish.ts` : `L(lang, fr, en)` pour les textes statiques (menus, HUD, plan, pause, crédits, réglages, audio, tactile, perf, machines à sous, tables roulette/blackjack/baccara/poker/craps, arcade roue/high card/sic bo/keno/loterie/défis, hub bonus, profil/portefeuille/classements/missions/succès/album, pass/événements, social, en ligne, historique), `t(lang, clé)` pour le dictionnaire, et `msg(lang, texte)` pour les messages dynamiques émis par les stores, moteurs et catalogues. Les traductions anglaises des messages dynamiques sont dans `src/polish/messagesGame.ts` (jeux, salles, machines, règles, notices, bandeaux, détails) et `src/polish/messagesContent.ts` (catalogue, succès, missions, boutiques, bonus, pass, album, social, en ligne), avec des motifs pour les textes interpolés et les pluriels. Anglais naturel.
- **Tests** : `src/economy/__tests__/demoMode.test.ts` (14 tests : une mise sur chaque machine à sous, roulette, blackjack, baccara, poker, craps, roue, high card, sic bo, keno, loterie débite le solde démo et laisse le solde réel, les historiques, les cagnottes et la progression inchangés ; gain démo crédité en démo ; reset ; hors démo le vrai portefeuille est débité) et `src/polish/__tests__/i18nCoverage.test.ts` (9 tests : clés FR/EN identiques et non vides, `t`/`L`, tutoriel et aide bilingues, tables de messages complètes, messages clés traduits, motifs interpolés, garde-fou qui échoue si un texte JSX ou un attribut `aria-label`/`title`/`placeholder` reste en dur en français dans `src/ui`). Total : 397 tests front / 36 fichiers, 74 tests serveur / 14 fichiers.
- **Build** : `tsc -b`, `eslint`, `vitest`, tests serveur et `vite build` propres ; bundle JS 1 820 kB (gzip 520,9 kB), CSS 161,5 kB (gzip 31,8 kB).
- **Limites restantes** : le serveur n’est toujours pas hébergé (mode en ligne indisponible en production) ; la traduction anglaise de certains détails composites générés par les moteurs de jeu (fragments imbriqués de quelques détails de mains ou de lancers) peut rester partiellement en français ; le rendu WebGL logiciel reste lent sans GPU ; les traductions des contenus dynamiques ne couvrent que les textes connus (repli sur le texte français d’origine pour un texte inconnu).

## Phase 17 - Modeles detailles et roulette

- **Bug de la roulette (cause exacte)** : dans `src/three/scenes/rooms/propsTables.ts`, la branche GLB de `addRouletteTable()` n'installait pas `Wheel`, `Rotor` et `Ball` comme nœuds dynamiques. Or `HallScene.buildRoom` appelle `mergeStaticMeshes()` sur le groupe de la salle : les maillages `RotorBody` et `BallBody` étaient fusionnés dans le décor puis retirés de l'arbre (leurs parents `Rotor` et `Ball` restaient sans maillage), tandis que `TableGames3D.update()` animait ces nœuds détachés. La roue ne tournait donc plus à l'écran. En plus, le calcul de la case d'arrivée utilisait deux erreurs de signe qui se compensaient pour placer la bille sous le pointeur mais pas sur la case du numéro tiré.
- **Correction** : nouvelle fonction `rouletteWheelRefs()` qui marque `Wheel`, `Rotor` et `Ball` avec `userData.dynamic = true` (la fusion statique ignore alors tout le sous-arbre de la roue) ; `TableGames3D.spinRoulette()` calcule la rotation du rotor avec `roulettePocketAngle(index) - π/2` (contrat identique au modèle Blender et au repli), renvoie `true` quand l'animation démarre, et la bille décrit une spirale en sens inverse du rotor de 8,5 tours qui ralentit (`1 - (1-u)^2,2`), descend de la piste vers les cases (rayon 0,98 R → 0,78 R), puis se pose exactement sur la case gagnante sous le pointeur, avec un léger rebond, et y reste immobile jusqu'à la sortie de table. Le modèle `roulette_table.glb` a été refait avec les 37 cases placées à ces angles (couleurs rouge/noir/vert selon `ROULETTE_WHEEL_ORDER`) et une bille en ivoire de 4,2 cm.
- **Vérifications navigateur** : en mode démo, mise de 10 RC sur le plein 19, tirage forcé 19 : la bille tourne (captures `shots/p17-roulette-spin-a/b/c.png`), s'arrête sous le pointeur (`shots/p17-after-roulette-result.png`), le bandeau affiche « Gain +350 RC · 19 rouge », l'historique contient `[19]`, le solde démo passe de 5 730 à 6 080 RC (+350 net) et le solde réel ne change pas. Les autres roues ont été vérifiées dans le navigateur : roue de la fortune (rotation 1 871,05° vers le secteur 30 noir, `ArcadeGames.tsx`), Tour de bonus Astral (matrice CSS modifiée après relance gratuite, `AstralBonusWheel.tsx`) et roue quotidienne (2 002,5° pour le segment 3 « 100 RC », `.bw__wheel` et `BonusStage.tsx`).
- **Tests** : `src/three/models/__tests__/TableGames3D.roulette.test.ts` (4 tests) : l'animation démarre (`spinRoulette` renvoie `true`, le rotor tourne et la bille bouge dès la première image), la spirale ralentit et s'arrête exactement sur la case du numéro tiré (4 numéros testés, case sous le pointeur, bille immobile ensuite), refus si la table active n'est pas une roulette, et `rouletteWheelRefs` + `mergeStaticMeshes` préservent bien `Wheel`, `Rotor` et `Ball` d'un GLB. Total : 401 tests front / 37 fichiers, 74 tests serveur / 14 fichiers.
- **Modèles Blender retravaillés** (`tools/blender/`, 54 → 84 GLB, 5,67 → 8,30 Mo, soit 8 302 584 octets, sous les 9 Mo) : bords chanfreinés, profils tournés (`lathe`), tubes et chaînes, bruit de relief (`noise`), plusieurs matériaux par objet (maillages séparés fusionnés par matériau dans Three.js), variantes `_b` sélectionnées par `instantiateVariant()`. Principaux modèles (triangles, Ko avant → après) : `roulette_table` 9 872 / 208,9 → 17 056 / 246,2 (+ `_b` 17 056 / 227,1) ; `blackjack_table` 9 730 / 170,6 → 8 950 / 227,2 (+ `_b` 8 830 / 223,5) ; `poker_table` 11 786 / 236,5 → 10 838 / 294,1 (+ `_b` 10 718 / 275,5) ; `baccarat_table` 9 730 / 210,2 → 8 950 / 235,6 (+ `_b` 8 830 / 223,5) ; `craps_table` 6 196 / 186,4 → 12 472 / 242,5 (+ `_b` 12 472 / 218,2) ; `bar_counter` 14 804 / 646,2 → 20 076 / 407,0 ; `bar_stool` 1 492 / 54,1 → 2 796 / 47,2 (+ `_b` 2 068 / 44,1) ; `bottle`, `bottle_b`, `glass`, `glass_b` ; `prize_wheel` 4 252 / 77,6 (+ `_b` 4 624 / 77,8) ; `video_poker` 2 256 / 43,2 → 4 408 / 56,2 ; `bingo_machine` 6 504 / 65,6 → 8 096 / 67,5 ; `daily_wheel` 2 720 / 40,4 → 4 480 / 62,3 ; les 13 machines à sous (ex. `slot_classic-slots` 11 848 / 120,0 → 12 904 / 160,7, `slot_ancient-egypt` 12 300 / 122,4 → 13 276 / 160,9) avec corps bombé, pilastres, grilles, vitres, boutons et ampoules ; `chandelier` 14 336 / 189,4 → 12 704 / 169,7 (+ `_b` 9 996 / 127,0), `statue_b`, `pendant_lamp_b`, `column_b`, `planter_b` ; objets astraux `astral_holo_table` 2 520 / 31,5 → 5 596 / 52,8 (+ `_b`), `astral_pod` 1 868 / 24,1 → 4 144 / 32,8 (+ `_b`), `astral_lamp` 2 488 / 24,2 → 3 800 / 33,9 (+ `_b`), `astral_cascade_slot` 2 688 / 53,1 → 5 684 / 66,4 (+ `_b`), `astral_bonus_wheel` 2 632 / 42,9 → 9 136 / 106,5 (+ `_b`) et de la taverne `pirate_table` 1 460 / 28,2 → 5 300 / 87,6 (+ `_b`), `pirate_barrel` 2 000 / 20,6 → 6 224 / 110,5 (+ `_b`), `pirate_cannon` 1 280 / 19,9 → 9 564 / 101,0 (+ `_b`).
- **Murs et sols** : nouveaux GLB `wall_panel_a/b/c` (lambris moulurés), `wall_poster_a/b/c` (affiches encadrées), `baseboard` (plinthes) et `molding_crown` (corniches), placés le long des murs dans `decorateWalls()` (`src/three/scenes/rooms/walls.ts`) sans traverser les portes ; le Salon Astral n'en reçoit pas pour tenir son budget. Le sol garde ses réflexions et le tapis procédural.
- **Draw calls et poids** : `mergeStaticMeshes()` fusionne maintenant aussi les maillages transparents d'un même matériau (cristaux, vitres, bouteilles), ce qui compense les matériaux supplémentaires. Mesures `__royale.perf()` dans le navigateur de test (rendu logiciel, qualité « Faible (auto) ») : hall 345 → 149 (budget ≤ 300) ; Salon Astral 61 → 68 (budget ≤ 70) ; Taverne 43 → 56 (budget ≤ 80) ; roulette 130 → 123 ; bar 90 ; salle des machines 780 → 836 (pas de budget demandé pour cette salle) ; maillages de salle 86 → 34 (hall), 37 → 41 (Astral), 30 → 42 (Taverne). Fichiers servis : les 84 GLB répondent HTTP 200 sur le serveur de développement. Repli procédural vérifié en retirant `public/models/` : les salles se construisent et s'affichent (hall 93 appels, roulette 58, Astral 48, Taverne 35, capture `shots/p17-fallback-room.png`).
- **Captures** : `shots/p17-before-{hall,roulette,astral,taverne,bar,slots}.png` et `shots/p17-after-{hall,roulette,astral,taverne,bar,slots}.png`, `shots/p17-roulette-spin-a/b/c.png`, `shots/p17-after-roulette-result.png`, `shots/p17-fallback-room.png` (générées localement, `shots/` est ignoré par Git).
- **Build** : `tsc -b`, `eslint .`, `vitest`, tests serveur et `vite build` propres ; bundle JS 1 822,51 kB (gzip 521,91 kB), CSS 161,51 kB (gzip 31,80 kB).
- **Limites** : le navigateur de test tourne en WebGL logiciel (≈ 1,5–6 images/s) : les temps de chute réels et la fluidité sur GPU n'ont pas été mesurés ; le paiement hors mode démo n'a pas été rejoué à la main dans le navigateur (couvert par les tests `tableStore.test.ts` et `demoMode.test.ts`) ; les modèles de décor de base déjà moulurés (fontaine, vitrine, canapé, fauteuil, arche, comptoir d'accueil) n'ont pas été refaits en profondeur, seules leur quantification Draco et leurs UV ont été allégées ; l'orientation exacte de chaque texte d'affiche n'a pas été relue une par une.

## Phase 18 - La vraie simulation de casino (monnaie virtuelle uniquement)

- **Règles et probabilités réelles, testées** : une seule roue européenne à un zéro (0 à 36) partout, 1/37 par case, ordre physique de la roue respecté, paiements exacts (plein 35:1, cheval 17:1, transversale 11:1, carré 8:1, douzaine/colonne 2:1, chances simples 1:1), mise nulle refusée. La roue de la fortune à 38 secteurs est clairement nommée « 00 » et applique 2/38. Blackjack : croupier qui tire à 16 et reste à 17, blackjack 3:2, double, split, assurance, sabot de 6 jeux mélangé à chaque sabot. Poker : classement exact des mains et adversaires qui n’utilisent que les actions légales. Craps, sic bo, keno, loterie, video poker, machines à sous, jeux du Salon Astral et de la Taverne : probabilités documentées et RTP affiché dans les règles ou la table de paiement de chaque jeu.
- **RTP vérifiés (simulation de 100 000 tours minimum par jeu dans `src/games/__tests__/phase18.statistics.test.ts`, marge statistique raisonnable)** :
  - Roulette européenne : 36/37 = **97,30 %** ; roulette française avec La Partage : **98,65 %** ; roue de la fortune 36/38 : **94,74 %**.
  - Blackjack 6 jeux, stratégie simple des tests : **≈ 97,1 %** ; blackjack naturel joueur **≈ 4,75 %** ; blackjack croupier **≈ 4,75 %** ; Double Exposure : **≈ 92,2 %**.
  - Baccarat Banque : Joueur **98,96 %**, Banque **98,95 %** (commission 5 %), Égalité **83,9 %** ; fréquences Joueur/Banque/Égalité 44,75 % / 45,69 % / 9,56 %.
  - Craps Pass Line : **98,59 %** ; Guerre de cartes : **99,97 %** (bataille) et **99,34 %** (égalité simple).
  - Machines à sous : 13 machines historiques (RTP théorique exact lignes + jackpot de départ, **91,5 % à 95,7 %**) + 4 nouvelles machines Phase 23 (RTP affiché 93,0 % à 95,0 %, mesuré sur 100 000 tours à ±0,4 point).
  - Video poker Jacks or Better 9/6, stratégie de base : **≈ 96,8 %** (99,54 % avec la stratégie optimale).
  - Cascade Astrale 243 : **≈ 94,5 %** (cascades et multiplicateurs ×1 à ×8 inclus) ; Tour de bonus Astral : **≈ 94,8 %** (relances gratuites incluses).
  - Dé du Kraken : Tentacule **97,2 %**, Kraken **97,2 %**, Tempête **92,6 %**, Trésor **97,2 %** (vérifiés contre l’énumération exacte des 216 lancers).
  - Keno : **55 % à 90 %** selon le nombre de numéros cochés (75 % à 1 numéro, 90,2 % à 3) ; Loterie : **50,4 %** (billet 20 RC : 3 numéros → 500 RC, 4 → 25 000 RC, 5 → 9 000 000 RC) ; Sic Bo Petit/Grand **97,2 %**.
- **Comportement d’un vrai casino** : croupier pas à pas (distribution des cartes une par une avec le son du sabot, carte cachée retournée puis une carte tirée toutes les ~950 ms, annonce des totaux), bille de roulette qui tourne avant le résultat, dés lancés à l’écran, mises ramassées et gains payés par le magasin de table. Trois joueurs IA autour de chaque table : tapis et mises plausibles compris dans les limites, temps de réflexion, réactions bilingues (soupirs, exclamations, applaudissements), départ de la table quand le tapis est vide. Limites affichées pour chaque table : roulette 5–1 000 RC, blackjack 10–500 RC, baccara 20–1 000 RC, poker 10–100 000 RC, craps 10–1 000 RC. Mise au tapis entre les coups, jetons détaillés par couleur et valeur, impossible de miser plus que son solde. Historique et statistiques de table : dernier numéro, numéros chauds et froids, couleurs, pair/impair. Ambiance sonore existante conservée.
- **Jeu responsable (monnaie virtuelle uniquement)** : barre permanente `src/ui/SessionBar.tsx` et magasin `src/economy/session.ts`. Le joueur fixe un budget de session avant de jouer ; une alerte s’affiche à 80 % puis à 100 % de la perte autorisée, avec suivi du gain/perte net de la session (mises et retours de tous les jeux via `src/economy/bank.ts`). Rappels de pause optionnels (15, 30 ou 60 minutes) avec bouton « Quitter la table ». Bouton « Quitter la table » disponible à tout moment : un tour de roulette/baccara/craps en cours est réglé proprement, les mises encore en jeu au craps sont rendues, une main de blackjack ou de poker en cours est abandonnée. En mode démo, bouton clair « Recharger +1 000 RC démo (gratuit) » : jetons virtuels offerts, aucun achat, aucun lien de paiement, portefeuille réel jamais touché.
- **Graphismes** : cartes à jouer HTML lisibles (coins répétés en haut à gauche et en bas à droite, enseigne centrale, dos à motif), jetons de casino détaillés par couleur et valeur, dés et bille existants conservés ; modèles GLB et budgets de draw calls de la Phase 17 inchangés (hall ≤ 300, Astral ≤ 70, Taverne ≤ 80, GLB < 9 Mo), aucun nouveau modèle Blender nécessaire.
- **Tests** : `src/games/__tests__/phase18.statistics.test.ts` (20 tests, 100 000 tours ou mains par jeu, fréquences et RTP contre les maths, échec si l’écart dépasse la marge statistique) et `src/games/__tests__/phase18.units.test.ts` (11 tests : budget 80 %/100 %, rechargement démo seul et portefeuille réel intact, rappel de pause, statistiques de table, joueurs IA, limites, sortie à tout moment, croupier pas à pas, lignes RTP FR/EN). Total : **432 tests front / 39 fichiers**, **74 tests serveur / 14 fichiers** (inchangés). Les tests existants adaptés proprement : roulette transversale 11:1, loterie 50,4 %, sortie de table autorisée à tout moment, paiements Cascade arrondis au centième.
- **Vérification navigateur (mode démo)** : parties réelles jouées dans le navigateur sur la roulette (mise rouge + plein, bille en rotation, résultat 13 noir, statistiques chaud/froid, joueurs IA et réactions), le blackjack (donne carte par carte, cartes lisibles, croupier qui retourne sa carte cachée puis tire 7♥ une carte à la fois) et la machine Classic Slots (RTP théorique 95,7 % affiché dans la table de paiement, tour joué). Captures : `shots/p18-roulette-spinning.png`, `shots/p18-roulette-result.png`, `shots/p18-blackjack.png`, `shots/p18-slot-rtp.png` (`shots/` reste ignoré par Git).
- **Limites restantes** : le rendu du navigateur de test est en WebGL logiciel, donc la fluidité sur GPU et les temps de chute exacts n’ont pas été mesurés ; le mode démo a été rejoué à la main sur la roulette, le blackjack et une machine, pas table par table (le reste est couvert par les tests unitaires et statistiques) ; le serveur multijoueur n’a pas été modifié ni déployé ; les gestes 3D du croupier restent ceux des modèles existants (la distribution pas à pas est animée côté interface) ; la roulette française et les autres variantes historiques gardent leurs propres règles documentées.

## Phase 19 - Le Casino Vivant (monnaie virtuelle uniquement)

- **Trois nouveaux jeux** (accès : menu principal → « ✨ Casino vivant · Phase 19 » → onglet Jeux) :
  - **Texas Hold’em 6-max** : 1 joueur contre 5 IA aux styles différents, achat 500 RC → 2 000 jetons, blindes 10/20 doublées toutes les 5 mains (plafond 320/640), actions se coucher / parole / suivre / relancer / tapis, abattage avec toutes les combinaisons, cotes du pot et équité Monte Carlo affichées, cartes distribuées une par une. Les jetons restants sont reversés à 1 jeton = 0,25 RC.
  - **Roulette à mises annoncées** : Voisins du zéro (9 jetons, 17 n°), Tiers du cylindre (6 jetons, 12 n°), Orphelins (5 jetons, 8 n°) et Voisins en pleine piste (5 jetons, 5 n° autour du pivot choisi), décomposés en mises réelles du tapis (plein 35:1, cheval 17:1, transversale 11:1, carré 8:1) ; grille du tapis remise dans la disposition réelle 3-2-1 en haut, 36-35-34 en bas, 0 à gauche ; RTP 36/37 = 97,30 % sur chaque annonce.
  - **Poker vidéo multi-mains Jacks or Better 9/6** : 3, 5 ou 10 mains en parallèle à 10 RC par main, un jeu indépendant de 47 cartes par main, table 9/6 (quinte royale 250×, quinte couleur 50×, carré 25×, full 9×, couleur 6×, suite 4×, brelan 3×, deux paires 2×, paire de valets ou mieux 1×), RTP optimal 99,54 %, RTP mesuré ≈ 96,8 % avec la stratégie de base intégrée.
- **Tournois** (onglet Tournois) : Rush 21 (blackjack, 8 manches à 100 jetons, entrée 200 RC, prix 700/300/100), Coupe Royale (Hold’em, 6 joueurs, 1 000 jetons, blindes doublées toutes les 4 mains, entrée 500 RC, prix 1 800/800/400) et Fortune Express (machines, 10 tours à 10 RC sur Classic Slots, entrée 100 RC, prix 300/150/60). Inscription débitée du solde et du budget de session, départ à la prochaine tranche de 15 minutes, classement en direct, écran de résultat et historique local des 30 derniers tournois ; les trois épreuves se jouent de bout en bout contre 5 IA (tests unitaires inclus).
- **Progression** (onglet Profil & fidélité) : niveau 1 à 50 basé sur les RC joués (`1 + floor(sqrt(RC / 100))`), 6 paliers/titres (Nouveau venu, Habitué 1 000, Habitué confirmé 5 000, High roller 20 000, VIP Royal 100 000, Légende du casino 500 000), prime quotidienne croissante (100 RC au niveau 1 → 275 RC au niveau 6 → 1 775 RC au niveau 50, × multiplicateur d’événement), 1 jeton de fidélité par 100 RC joués échangeable contre 3 cosmétiques et 2 parties gratuites (100 / 250 RC). Page de profil : niveau, palier, statistiques par jeu, plus gros gain, temps passé, succès, boutique et historique des tournois.
- **Vie du casino** (onglet Vie du casino, ticker dans le hall, au bar et au menu) : événements selon l’heure réelle locale — Soirée High Roller 20h–23h (limites de table ×5, fidélité ×2), Heure du jackpot 18h–20h (jackpot ×2, fidélité ×1,5), Nuit calme 0h–6h (limites ÷2, fidélité ×2) — avec limites effectives appliquées aux tables et multiplicateurs sans effet sur les probabilités/RTP. Jackpot progressif du hall sur la machine Cosmic Jackpot : graine 25 000 RC, +1 % des mises du joueur et des mises simulées des IA (toutes les 4 s), versé au joueur qui décroche le jackpot sur cette machine puis remis à 25 000 RC.
- **Documentation et maths** : règles, RTP, probabilités et formules dans [docs/PHASE19.md](docs/PHASE19.md) ; simulation 100 000 mains Hold’em (fréquences exactes + conservation des jetons), 100 000 tours par annonce de roulette (RTP exact 36/37 et simulé), 100 000 mains de poker vidéo multi-mains (RTP ≈ 96,8 %), tests unitaires des paliers, primes, événements, jackpot, tournois et stores. `GAME_RTP` documente aussi `rouletteAnnounced` et `multiVideoPoker`.
- **Contraintes respectées** : aucun argent réel, aucun achat ; banque `src/economy/bank.ts` (démo/réel) ; budget de session Phase 18 couvrant achats Hold’em, inscriptions, primes et parties gratuites ; traductions FR/EN et garde-fou i18n ; aucun nouveau GLB (poids et budgets de salles inchangés : hall ≤ 300, Astral ≤ 70, Taverne ≤ 80, GLB < 9 Mo).
- **Vérification navigateur et tests** : voir le bilan ci-dessous (captures `shots/p19-*.png`, dossier ignoré par Git).

## Phase 20 - La Carrière et la Salle Prestige (monnaie virtuelle uniquement)

- **Réparation WebGL** : le gel après la Phase 19 venait de `StrictMode` (deux moteurs `Game.create` en parallèle sur le même canvas en développement) et de plusieurs onglets 3D ouverts. Un moteur unique partagé (`gameBoot` dans `src/ui/App.tsx`, libération différée) corrige le problème ; roulette 3D, blackjack, poker et machines revérifiés dans le navigateur (captures `shots/p19-roulette3d.png`, `shots/p20-roulette3d*.png`, `shots/p20-blackjack.png`, `shots/p20-poker.png`, `shots/p20-slots.png`).
- **Statistiques en démo** : profil démo séparé (`royale-casino:v2:profile-demo`) alimenté par les historiques démo (machines, tables), sans jamais toucher le profil réel ni le portefeuille réel ; le joueur en démo voit ses parties, gains, XP et succès.
- **Carrière solo « Devenir un habitué »** (menu principal ou pause → « 🎬 Carrière ») : 10 chapitres scénarisés avec Camille (physionomiste), Marcel (croupier) et Mme Royale (patronne), objectifs concrets et variés (blackjack, session de roulette, Salon Astral, top 3 en tournoi, Hold’em, jackpot, poker vidéo, niveau 5, manches et mises en Salle Prestige). Récompenses : 3 850 RC virtuels et 4 cosmétiques ; chapitre validé ouvre le suivant ; bouton pour rejouer un chapitre terminé sans nouvelle récompense ; progression sauvegardée (`royale-casino:v2:career`) ; page dédiée avec état, récompenses et récapitulatif.
- **Salle Prestige** : 13e salle 3D (marbre noir, or `#e6c15c`, velours pourpre, brume `#0b0a12`), accessible au niveau 5 ou après 2 chapitres de carrière (verrou affiché sur la carte, blocage à la porte et à la téléportation). Trois tables à hautes limites : blackjack 50–2 500 RC, roulette 25–5 000 RC, poker 25–500 000 RC, plus un croupier privé. Plan du casino et téléportation mis à jour, retour hall possible.
- **Modèles Blender dédiés** (`tools/blender/p20.py`, 8 GLB Draco générés par la CI) : tables Prestige, lustre à couronnes de cristal, colonne, banquette, tapis et écu mural, avec repli procédural. Budget mesuré : **64 draw calls** avec les 8 GLB réels (66 en repli procédural), ≤ 70 ; les PNJ ne sont rendus que dans la zone courante. GLB p20 : 680 916 octets, total des 92 GLB : **8 983 500 octets < 9 Mo**.
- **Finitions** : 8 nouveaux succès carrière/Prestige (miroir serveur inclus), budget de session appliqué en Prestige, textes FR/EN, textes « 13 salles ».
- **Documentation** : [docs/PHASE20.md](docs/PHASE20.md). Captures : `shots/p20-*.png` (dossier ignoré par Git).
- **Vérification** : 470 tests front / 42 fichiers, 74 tests serveur, `tsc -b`, `eslint .`, `vite build` verts ; navigateur : 3 tables Prestige, carrière, carte verrouillée/déverrouillée, roulette 3D (tour complet), blackjack, poker et machines. Les GLB `prestige_*` sont générés par la CI au déploiement (verts), puis vérifiés sur le site déployé : HTTP 200, rendu réel de la salle et roulette Prestige complète (19), 64 draw calls.

## Structure du projet

```
src/
  audio/           synthétiseur Web Audio (bus, ambiances par salle, réactions, musique), réglages persistés
  config/          paramètres (qualité graphique, joueur, textes du jeu)
  data/
    rooms.ts       plan du casino : 15 salles, portes, apparitions, carte
    tables.ts      tables et objets interactifs (nom, règle, Phase 4)
    hall.ts        point d’apparition historique du hall
    machines/      les 10 configurations + emplacements dans la salle
    __tests__/     tests des données de salles, machines et tables
  economy/         portefeuille virtuel persistant (localStorage) et formatage des Royal Chips
  game/            moteur : Game.ts, store UI, entrées, systèmes (joueur, collisions, interaction)
  games/           logique pure des jeux de table (roulette, blackjack, baccarat, poker, craps) + tests
  slots/           logique pure des machines à sous + tests unitaires + slotStore
  three/
    core/          renderer, post-processing, environnement HDRI procédural
    materials/     matériaux PBR, textures procédurales, tuiles de symboles, textures des salles
    models/        SlotMachine, MachineCrest, SlotPaylines, Chandelier, Npc, TableGames3D, mobilier
    scenes/
      HallScene.ts assemblage général (structure, salles, PNJ, animations)
      rooms/       kit de construction, structure, murs, props, 10 salles, PNJ
    utils/         export GLB (GLTFExporter)
  vfx/             logique pure des particules (plafonds, recyclage) et store VFX
  ui/
    VfxLayer.tsx   couche d’effets visuels (confettis, flashs, textes flottants)
    AudioPanel.tsx réglages audio (général, musique, effets, ambiance, coupure)
    MapModal.tsx   plan du casino avec téléportation rapide
    Phase4Modal.tsx fiche « Disponible à la Phase 4 »
    slot/          écran de jeu : SlotGame, SlotControls, PaytableModal, HistoryModal
    table/         écrans des jeux de table : TableGame, RouletteGame, BlackjackGame, BaccaratGame, PokerGame, CrapsGame, TableHistory
    widgets/       widgets réutilisables : SymbolIcon, PaylineDiagram, ResultGrid, Stepper
    ...            menu, HUD (salle + boussole), pause, crédits, contrôles tactiles
  styles/          CSS (thème sombre et or, mise en page responsive, styles Phase 3 / jeux de table)
.github/workflows/ déploiement GitHub Pages
server/            (à venir) serveur multijoueur Node.js + Socket.IO
```

## Modèles 3D et GLB

Blender n’est pas disponible dans l’environnement de développement cloud. Les modèles sont donc **construits par code avec Three.js** : de vrais meshes et des matériaux PBR, jamais des images 2D. Les textures (marbre, tapis, feutres, tapis de roulette/craps/baccarat, dés, cartes, enseignes, tuiles de symboles) sont générées sur des canvas.

Chaque machine à sous est un `THREE.Group` exportable en `.glb` : entrez dans une machine, puis cliquez sur « GLB » en haut de l’écran de jeu.

## Notes de développement

- Un outil de développement `window.__royale` (téléportation, téléportation par salle, lecture de l’état joueur / salle / machine / portefeuille, entrée directe dans une machine) n’existe qu’en mode `npm run dev` ; il est absent du build de production.
- `?touch=1` dans l’URL force l’interface tactile (tablettes hybrides, tests).
- Phase 36 : la vue de table 3D s’active par défaut à partir de 760 px de large ; `localStorage['royale-casino:v2:table-view'] = '2d'` (ou le bouton `Vue 2D`) revient à la fenêtre 2D.
- Le fichier `package-lock.json` n’est pas versionné ; la CI installe les dépendances avec `npm install`.
- Le rendu WebGL logiciel (sans GPU) est très lent : sur une machine sans GPU, le chargement initial et l’animation des rouleaux prennent plus de temps réel que sur un appareil normal.
