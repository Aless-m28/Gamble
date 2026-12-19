# Phase 26 — Le Grand Tournoi, le rang du joueur et le Belvédère

Tournoi quotidien gratuit, 30 rangs alimentés par chaque mise, 15e salle haute limite vitrée sur la ville de nuit et boutique de 12 décorations appliquées salle par salle. Monnaie virtuelle uniquement.

## 1. Le Grand Tournoi quotidien

- **Gratuit, une inscription par jour calendaire** : `grandDayKey(at)` (clé `AAAA-MM-JJ` locale) est enregistrée dès l’inscription dans `royale-casino:v2:grand-tournoi` ; une seconde inscription le même jour est refusée avec un message clair, et le lendemain le tournoi redevient disponible sans rechargement.
- **Rotation quotidienne** : `grandGameForDay(at)` alterne blackjack → roulette européenne → sic bo (déterminisme par numéro de jour). Le jeu du jour est affiché dans le panneau et le résumé.
- **16 participants** : le joueur et **15 IA** (`GRAND_BOTS`) aux 4 profils répartis équitablement — **prudent** (mise minimale), **agressif** (double mise), **mathématicien** (légère bonification de réussite), **bluffeur** (double mise une fois sur deux) — avec noms, icônes et libellés FR/EN.
- **Format** : tapis de départ égal de **1 000 jetons** pour tous, **3 manches**, mises minimales montantes **50 → 100 → 200** (mise réglable par le joueur), élimination dès 0 jeton. Le joueur peut choisir Rouge/Noir à la roulette et Petit/Grand au Sic Bo (le brelan perd) ; au blackjack, la main est jouée avec le moteur réel (`src/games/blackjack.ts`, stratégie de base < 17). Si le joueur est éliminé, les IA terminent leurs manches et le classement final est produit.
- **Classement en direct** : les 16 lignes sont triées en continu (survivants par tapis décroissant, puis éliminés), le joueur est surligné ; le classement final affiche rang, tapis, dernier résultat et prime.
- **Gains en RC pour les 5 premiers** : **1 200 / 700 / 450 / 300 / 200 RC** (`GRAND_PRIZES`), crédités via la banque à la fin ; aucun coût d’entrée. XP de rang de tournoi : `20 + (16 − rang) × 4` (80 XP pour une victoire, 20 XP pour une 16e place).
- **Prochain tournoi** : `msUntilNextGrandTournoi(at)` vise le minuit local suivant ; un compte à rebours **HH:MM:SS** est affiché dans le panneau, avant et après le tournoi (`formatCountdown`).
- **Sans gel** : le déroulement est piloté par états (`playGrandRound`), chaque manche est synchrone et rapide ; le panneau reste utilisable, le tournoi se rejoue le lendemain. Carrière, défis (`grand-tournoi-play`, `grand-tournoi-top5`), succès et Ligue sont alimentés à la fin.
- Fichiers : `src/games/phase26/grandTournoi.ts`, `grandTournoiStore.ts`, `src/ui/phase26/GrandTournoiPanel.tsx`.

## 2. Le rang du joueur

- **30 rangs** (`RANKS`, `RANK_COUNT = 30`) avec nom FR/EN et emblème : Visiteur 🎟️, Curieux 👀, Habitué du hall 🚪 … jusqu’à Légende du Belvédère 🌠.
- **XP à chaque mise** dans toutes les salles et tous les jeux : la banque (`src/economy/bank.ts`) émet `emitWager(stake)` sur `bankStake` et `bankSpinStart` ; `rankBus` transmet à `useRankStore.recordWager()` sans import circulaire.
- **Courbe équilibrée** : `xpForWager(stake) = clamp(1 + floor(sqrt(stake) × 0,85), 1, 30)`. Une mise de 100 RC rapporte 9 XP, une mise de 10 000 RC est plafonnée à 30 XP. Seuils cumulés : `xpForRank(n) = 80 × (n−1)² + 20 × (n−1)` — rang 2 : 100 XP, rang 3 : 360 XP, rang 4 : 780 XP, rang 30 : **67 860 XP**. Même 2 000 mises de 50 000 RC (100 M de RC misés) ne donnent que 60 000 XP, soit le rang 29 au mieux : impossible de tout débloquer en une soirée. Une soirée de 200 mises à 100 RC donne environ 1 800 XP (rang 4–5).
- **Récompenses à chaque palier** : `40 + 20 × rang` RC, **1 clé de coffre tous les 5 rangs**, et une **décoration** aux rangs 6 (Palmier d’Intérieur), 12 (Tableau Ville de Nuit), 18 (Tapis Rubis), 24 (Lustre de Cristal) et 30 (Tapis Étoilé). Les montées de plusieurs paliers en un gain versent toutes les récompenses dans l’ordre ; toast, son et métrique carrière `rankUps`.
- **Visibilité** : composant `RankBadge` (emblème, nom du rang, rang, barre de progression) dans la barre du haut (`Hud`, version compacte), dans le menu principal et dans le profil (`ProgressHub`).
- **Sauvegarde et migration** : clé `royale-casino:v2:rank` ; `sanitizeRankState` recalcule toujours le rang depuis l’XP (un ancien champ `rank` incohérent est ignoré), conserve l’XP et les promotions, et complète les promotions manquantes à `rang − 1` sans perte. Un stockage illisible retombe sur le rang 1.
- Fichiers : `src/games/phase26/rank.ts`, `rankBus.ts`, `rankStore.ts`, `src/ui/phase26/RankBadge.tsx`.

## 3. Le Belvédère (15e salle)

- **Salle haute limite** : extension du bâtiment à l’est, bornes `x 68..84`, `z −27..−3`, couloir prolongé jusqu’à `x = 84`, porte nord à `x = 76` (largeur 4), arrivée `(76, −5.5)` ; 15e case de la carte (grille **10 × 3**, colonne 9, ligne 0). Nom : « Le Belvédère », accent `#7fb6ff`, brume dense `0,012`.
- **Vue vitrée sur la ville de nuit** : grande baie vitrée au nord (panneau bleu nuit réfléchissant, montants et traverses dorés), silhouette de 7 tours avec fenêtres chaudes/froides, lune froide, dans `belvedereDecor.ts`. **Luminaire suspendu** : grand anneau doré double + 5 globes chauds + sphère centrale. Deux paires de colonnes en marbre bleu à chapiteau doré posent des collisions (`obstacleAt`).
- **Moquette et tapis Blender** : `tools/blender/p26.py` définit `belvedere_carpet` (grande moquette bleu nuit à liseré or) et `belvedere_rug` (tapis central à motif doré) ; `build_all.py` ajoute `p26` ; la CI génère les GLB Draco. Si le GLB manque, `belvedereDecor.ts` construit un repli procédural équivalent (boîtes et liserés dorés). Les noms sont déclarés dans `ModelLibrary`.
- **4 tables neuves** dans `src/data/tables.ts` : `belvedere-blackjack-1`, `belvedere-blackjack-2` (haute limite), `belvedere-roulette` (roulette européenne 37 numéros) et `belvedere-baccarat` (Punto Banco). Limites dans `TABLE_LIMITS_BELVEDERE` : blackjack 100–5 000, roulette 50–10 000, baccara 50–5 000 (minimum ≥ 35, maximum ≥ 5 000).
- **Croupiers dédiés** : 4 croupiers `belvedere-dealer-*` (un par table, debout derrière), plus 2 joueurs assis et 2 invités debout (`npcDefs.ts`).
- **Déblocage au rang 3** (`BELVEDERE_RANK_REQUIRED = 3`, 360 XP) : refus dans `Game.teleportToRoom`, refoulement hors de la salle dans `updateRoomIndicator`, verrou et message explicite dans `MapModal` ; le plan et la boutique affichent la salle.
- **Budget de rendu** : mesuré sur le build local avec `?perf=1` : **132 draw calls, 156 274 triangles, 69 maillages** (< 200 draw calls). Test de salle : 43 maillages, 26 284 triangles, 2 lumières, 12 obstacles (colonnes + tables), budget `VISUAL_BUDGET` respecté avec marge.
- Fichiers : `src/data/rooms.ts`, `src/data/tables.ts`, `src/games/tableStore.ts`, `src/three/scenes/rooms/belvedereDecor.ts`, `roomBuilders.ts`, `npcDefs.ts`, `shell.ts`, `artDirection.ts`, `ModelLibrary.ts`, `src/three/scenes/HallScene.ts` (`setRoomDecoration`), `src/game/Game.ts`, `tools/blender/p26.py`.

## 4. Boutique de décorations

- **12 décorations** (`DECOR_ITEMS`), 3 par catégorie : **tapis** (Rubis 350 RC, Océan 500 RC, Étoilé 1 clé), **luminaires** (Lustre de Cristal 900 RC, Lustre Aurore 1 clé, Suspension Cuivre 450 RC), **tableaux** (Ville de Nuit 400 RC, Couronne Royale 650 RC, Feuille d’Or 1 clé), **plantes** (Palmier d’Intérieur 300 RC, Monstera 350 RC, Bonsaï d’Or 1 clé). Soit 8 achats en RC et 4 en clé de coffre.
- **Achat** : prix et fonds vérifiés (solde RC de la banque ou clés du bonus), doublon refusé, retrait des RC/clés, toast, son, métrique carrière `decorationsOwned`.
- **Application salle par salle** : `apply(roomId, itemId)` pour les 15 salles (ou retrait avec `null`) ; une salle garde une décoration à la fois, les autres salles sont conservées ; l’application exige la possession ; métrique `decorationsApplied`.
- **Aperçu avant achat** : panneau de prévisualisation 2D (tapis, luminaire, tableau, plante dessinés en CSS avec les couleurs de l’objet) et bouton « Aperçu 3D dans la salle » ; l’aperçu est temporaire, stocké hors sauvegarde (`preview` remis à `null` à la persistance, à l’achat et à l’application), gratuit et sans engagement.
- **Rendu 3D** : `HallBuild.setRoomDecoration(roomId, itemId)` remplace la décoration dynamique d’une salle par **au plus 2 maillages** (un socle/tapis + un accent), sans aucune lumière ni collision supplémentaire ; `Game` s’abonne au store et applique aperçu puis décoration persistée ; l’abonnement est libéré au `dispose`.
- **Sauvegarde et migration** : clé `royale-casino:v2:decorations` ; `sanitizeDecorState` retire les identifiants inconnus, déduplique, supprime les applications orphelines (objet non possédé ou inconnu) et remet l’aperçu à `null`, sans perdre les objets et applications valides.
- Fichiers : `src/games/phase26/decorations.ts`, `decorStore.ts`, `src/ui/phase26/DecorationShopPanel.tsx`.

## 5. Carrière, succès et défis

- **Carrière saison 4 — chapitres 41 à 50** : Premier Grand Tournoi (41), Podium du jour (42), Roi du Grand Tournoi (43), Le Belvédère (44), Vue sur la ville (45), Les tables hautes (46), Première étoile (47), Collectionneur de décor (48), Une salle décorée (49), Légende du Belvédère (50). Nouvelles métriques : `grandTournoisPlayed`, `grandTournoiTop5`, `grandTournoiWins`, `playerRank`, `rankUps`, `belvedereVisits`, `belvedereRounds`, `decorationsOwned`, `decorationsApplied` ; sauvegardes antérieures complétées à 0 (ou rang 1) sans perte.
- **8 nouveaux succès** FR/EN : `ach-p26-tournoi-first`, `ach-p26-tournoi-podium`, `ach-p26-tournoi-win`, `ach-p26-rank-5`, `ach-p26-rank-10`, `ach-p26-belvedere-first`, `ach-p26-decor-buy`, `ach-p26-decor-apply` — définis dans `src/progression/catalog.ts` et en miroir dans `server/src/progression.js`, traduits dans `messagesContent.ts`, alimentés par `engine.ts` et les métriques carrière.
- **Défis du jour** : `grand-tournoi-play` (« Jouer le Grand Tournoi du jour ») et `grand-tournoi-top5` (« Terminer dans le top 5 du Grand Tournoi »), enregistrés dans `challengeStore` à la fin du tournoi.

## 6. Performances mesurées (build local, `?perf=1`, sans GPU)

Passages de salle enchaînés par le plan du casino avec 15 salles préconstruites :

| Salle | Draw calls | Triangles | Maillages | Préparation bloquante |
|---|---:|---:|---:|---:|
| Hall | 87 | 90 612 | 14 | 0,10 ms |
| Machines à sous | 158 | 80 574 | 115 | 0,20 ms |
| Blackjack | 104 | 171 104 | 46 | 0,10 ms |
| Poker | 153 | 279 444 | 112 | 0,10 ms |
| Roulette | 116 | 184 458 | 62 | 0,20 ms |
| Craps | 100 | 133 316 | 35 | 0,00 ms |
| Tournois | 37 | 62 708 | 10 | 0,10 ms |
| VIP | 77 | 110 848 | 30 | 0,10 ms |
| Social | 66 | 93 248 | 32 | 0,00 ms |
| Bar | 53 | 83 166 | 22 | 0,10 ms |
| Astral | 46 | 75 722 | 37 | 0,00 ms |
| Taverne | 33 | 22 896 | 31 | 0,20 ms |
| Cabaret | 103 | 114 430 | 44 | 0,10 ms |
| **Belvédère** | **132** | **156 274** | **69** | **0,10 ms** |

- **`prepareRoom` avec 15 salles** : mesure maximale de préparation bloquante au changement de salle **0,20 ms** (objectif < 250 ms), fondu de sortie 380 ms ; aucun gel. La Salle Prestige n’a pas pu être revisitée dans le navigateur pendant ce contrôle (carrière non débloquée dans la sauvegarde de test) ; son décor de 27 maillages / 18 470 triangles est inchangé et couvert par le test de budget Phase 22.
- **Belvédère** : **132 draw calls** (< 200), 156 274 triangles, 69 maillages, 2 lumières, 12 obstacles. Décor statique fusionné testé : 43 maillages / 26 284 triangles / 2 lumières.
- Les FPS et le temps de frame ne sont pas significatifs dans la VM de test (rendu WebGL logiciel, pas de GPU) : seuls les draw calls, triangles, maillages et temps de préparation sont rapportés.

## 7. Tests

- `npx tsc -b`, `npx eslint .`, `npx vite build` verts.
- **558 tests front / 51 fichiers** (les 535 tests de la Phase 25 adaptés aux 15 salles, 50 chapitres et grille 10 × 3, plus **23 nouveaux tests**) et **87 tests serveur** (83 + 4).
- `src/games/__tests__/phase26.test.ts` (17 tests) : rotation quotidienne et compte à rebours, 16 entrants/4 profils/mises montantes, déroulement complet en 3 manches avec classement en direct, élimination et primes top 5, joueur éliminé classé, une inscription par jour et rejeu le lendemain, migration du tournoi ; courbe d’XP (plafond, seuils, équilibre anti-soirée unique), 30 rangs et paliers/récompenses, migration du rang, crédit d’XP par mise et montées ; 12 décorations, achats RC/clés, application par salle, migration/nettoyage, aperçu non persisté ; carrière 41–50, 8 succès, 2 défis.
- `src/three/scenes/rooms/__tests__/phase26.test.ts` (6 tests) : 15e salle et carte 10 × 3, 4 tables et limites, 4 croupiers/joueurs/invités, modèles Blender déclarés, budget < 200 draw calls / 2 lumières / obstacles.
- `server/test/p26.test.js` (4 tests) : miroir serveur des 8 succès, `p26.py` et `build_all.py`, carrière 41–50/défis/15e salle/30 rangs/12 décorations côté client, migration des anciens profils.
- Anciens tests mis à jour uniquement sur les compteurs attendus : 15 salles (`rooms.test.ts`, `phase20`, `phase25` salles), 50 chapitres (`phase21`, `phase24`, `phase25`), grille 10 × 3.

## 8. Vérification navigateur

Contrôles effectués sur le build local servi en HTTPS et sur le site déployé : Grand Tournoi joué jusqu’au classement final (3 manches, primes affichées), rang qui monte (badge du HUD et sauvegarde), Belvédère ouvert et visité au rang 3, décoration achetée en RC, prévisualisée puis appliquée dans le Hall et conservée dans `royale-casino:v2:decorations`. Voir le rapport de livraison pour les chiffres et l’URL.
