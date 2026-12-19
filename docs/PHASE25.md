# Phase 25 — Le Cabaret d’Or, le Keno et le Sic Bo

Objectif : ouvrir la **14e salle** du casino, « Le Cabaret d’Or », une salle de spectacle avec scène, rideau, projecteurs, tables rondes et balcon, où Léo mène un spectacle automatique de 40 secondes toutes les 6 minutes avec deux danseuses Blender ; enrichir les jeux **Keno** et **Sic Bo** (vraies règles, RTP exact affiché et RTP mesuré sur 100 000 parties/lancers, mise réglable, historique, mode démo, tableau des gains) ; supprimer les gels au changement de salle par préchauffage des salles voisines, fondu de sortie et moteur 3D unique ; étendre la carrière en saison 4 (chapitres 31 à 40) avec un rendez-vous du jour au cabaret ; ajouter 8 succès FR/EN et garder toutes les sauvegardes, les 13 anciennes salles, les 12 jeux, la carrière, la Ligue et les budgets de rendu.

## 1. Le Cabaret d’Or (14e salle)

### Données et plan (`src/data/rooms.ts`, `src/three/scenes/rooms/artDirection.ts`, `shell.ts`)

- `RoomId` gagne `'cabaret'` ; `ROOM_LIST` compte **14 salles**.
- Salle : `x 56..68`, `z 3..22`, porte sud `x = 61` (largeur 4), apparition `(61, 5.5, yaw π)`.
- Carte 9 × 3 : la Salle Prestige passe à `col 7, row 2, span 1`, le Cabaret occupe `col 8, row 2, span 1` — grille toujours pleine, sans collision ni case hors grille.
- Direction artistique `ROOM_ART.cabaret` : accent or `#f6c453`, brume `#0a0705` (densité 0,014), palette noir profond + or + rouge cramoisi. Enseigne `ROOM_SIGN.cabaret` : « LE CABARET D’OR · SCÈNE · DANSEUSES · SPECTACLE TOUTES LES 6 MINUTES ».
- Lumière : budget de 3 lumières pour cette salle dans `HallScene` (les autres restent à 2), pour la lumière de scène et les projecteurs.

### Décor (`src/three/scenes/rooms/cabaretDecor.ts`)

- **Scène** surélevée (9,2 × 3,4 m, hauteur 0,56 m) avec marches, nez de scène doré, footlights et éclairage de scène dédié.
- **Rideau de velours** rouge cramoisi à plis sur le fond, rideaux latéraux mobiles qui s’ouvrent et se referment pendant le spectacle.
- **Projecteurs** : trois projecteurs visuels colorés (or, rouge, émeraude) et une lumière `stageSpot` orientée vers la scène ; les couleurs et l’intensité changent à chaque palier du spectacle.
- **Tables rondes** : 5 tables en marbre noir à ceinture et pied dorés, lampe de table chaude, 3 sièges en velours et boissons posées autour ; chaque table pose un obstacle de collision (`kit.obstacleAt`).
- **Balcon** latéral, piano et micro sur scène, enseigne de scène.
- **Deux danseuses stylisées** générées par Blender (`tools/blender/p25.py`, voir plus bas) : `danseuse_1` (robe de soirée rouge cramoisi, étole et bijoux dorés, chignon) et `danseuse_2` (robe or et émeraude, châle clair, cheveux longs). Repli procédural si le GLB manque. Les danseuses sont marquées dynamiques pour rester hors de la fusion statique ; elles dansent (balancement, bras, tête) pendant le spectacle.
- Le décor statique fusionné mesure **44 maillages, 13 442 triangles, 30 matériaux, 3 lumières** (test Phase 25 des salles) et pose **23 obstacles**.
- Style minimaliste conservé : grands volumes sobres, marbre noir, laiton, velours, peu de petits objets.

### Spectacle automatique (`src/games/cabaret/cabaretShow.ts`, `src/audio/AudioEngine.ts`, `npcDefs.ts`)

- Cycle : `CABARET_CYCLE_MS = 360 000` (6 min), spectacle `CABARET_SHOW_MS = 40 000` (40 s), premier spectacle `CABARET_FIRST_DELAY_MS = 4 000` (4 s après la première entrée dans la salle).
- `useCabaretStore.enter()` est appelé par `Game.updateRoomIndicator()` à l’entrée au cabaret ; `startNow()` force un spectacle immédiat. Si le joueur revient après la fin d’un spectacle et que le suivant est loin, l’ancre est recalée pour qu’une visite ne reste pas sans spectacle.
- `cabaretShowAt(now, anchor)` calcule l’état (actif, écoulé, progression, numéro, délai avant le suivant) à partir de l’heure ; `cabaretShowScene(progress)` renvoie 4 paliers : 0 éveil, 1 danse, 2 apothéose, 3 salut. **Aucune boucle bloquante** : tout est piloté par `performance.now()` dans l’animation de la salle.
- Au début d’un spectacle : musique de Léo synthétisée en WebAudio (`AudioEngine.cabaretShow()`, 9 phrases de 4,2 s via `this.tone`), changement des lumières, ouverture des rideaux, danse des deux danseuses, puis salut et retour au calme. Le spectacle se rejoue sans jamais figer le jeu.
- **Léo** (`cabaret-host`) est placé sur la scène (`[60.15, 18.05]`, `groundY = 0.56`, rôle `host`) face au public ; **8 visiteurs** (`cabaret-sitter-1..8`) sont assis autour des tables, poses `sit`/`drink`, tous orientés face à la scène (`yaw = FACE_SOUTH = 0`, regard vers +Z).
- Progression : au démarrage d’un spectacle, `useChallengesStore.record('cabaret-show', 1)` et `useCareerStore.recordCabaretShow()` sont appelés ; les succès et le défi du jour se débloquent en conséquence.

### Modèles Blender (`tools/blender/p25.py`, `tools/blender/build_all.py`)

- `p25.py` définit `DANCERS` (`danseuse_1`, `danseuse_2`) et réutilise le gabarit visiteur de `p24.build` sous le garde-fou de densité `p24._LowPoly()` ; `build_all.py` ajoute la partie `p25` à la liste par défaut.
- Les GLB Draco sont générés par la CI (`deploy.yml`, étape « Générer les modèles 3D Blender ») et servis dans `public/models/` ; la vérification sur le site déployé confirme `danseuse_1.glb` et `danseuse_2.glb` en HTTP 200.

## 2. Keno et Sic Bo

### Keno (`src/games/keno.ts`, `src/ui/arcade/ArcadeCasino.tsx`)

- Grille de **80 numéros**, le joueur coche de **1 à 10 numéros**, **20 numéros** distincts sont tirés (équiprobables), gains par nombre de correspondances via `KENO_PAYTABLE` (ex. 5 cochés : 3 trouvés ×2, 4 ×20, 5 ×600 ; 10 cochés : 4 ×1, 5 ×2, 6 ×5, 7 ×25, 8 ×120, 9 ×1 500, 10 ×50 000).
- `kenoRtp(spots)` calcule le **RTP exact** par la loi hypergéométrique ; `kenoMeasuredRtp(spots, rounds, rng)` simule des tickets à mise fixe.
- **RTP exact affiché dynamiquement** dans l’interface selon le nombre de cases ; valeurs de référence : 3 numéros **90,19 %**, 5 numéros **79,67 %**, 10 numéros **64,63 %**.
- **RTP mesuré sur 100 000 tickets** (test déterministe, graine fixe) : 3 numéros **92,20 %** (exact 90,19), 5 numéros **81,16 %** (exact 79,67), 10 numéros **63,55 %** (exact 64,63) — écarts d’échantillonnage normaux, tolérance du test 3,5 points.
- Interface : grille 80 boutons, sélection 1–10, mises 10/20/50/100 RC, tableau des gains complet, dernier tirage, RTP exact + RTP mesuré, bouton « Lancer le tirage », mode démo, historique réel/démo.

### Sic Bo (`src/games/sicbo.ts`, `src/ui/arcade/ArcadeGames.tsx`)

- **3 dés à 6 faces** (216 lancers équiprobables). Paris : **Petit** (somme 4–10) et **Grand** (11–17) à 1:1 mais perdants sur brelan ; **Somme exacte** (4/17 à 60:1, 5/16 à 30:1, 6/15 à 17:1, 7/14 à 12:1, 8/13 à 8:1, 9–12 à 6:1) ; **Brelan** (tous) 30:1, **brelan précis** 180:1 ; **Paire précise** 10:1 ; **Simple numéro** 1:1 / 2:1 / 3:1 selon 1, 2 ou 3 dés. Chaque gain rend la mise plus le gain.
- `sicboRtp(spot)` énumère les 216 lancers ; `sicboMeasuredRtp(spot, rolls, rng)` simule des lancers à mise fixe ; `SICBO_RTP_EXACT` alimente l’affichage.

| Case | RTP exact | RTP mesuré 100 000 lancers (graine fixe) |
| --- | ---: | ---: |
| Petit / Grand | 97,22 % | 97,46 % |
| Brelan (tous) | 86,11 % | 88,16 % |
| Brelan précis | 83,80 % | 80,00 % |
| Paire précise | 81,48 % | 81,77 % |
| Simple numéro | 92,13 % | 92,47 % |
| Somme 4 (ou 17) | 84,72 % | 89,24 % |
| Somme 7 (ou 14) | 90,28 % | 89,32 % |
| Somme 9 (ou 12) | 81,02 % | 81,33 % |

- Interface : onglets **Petit / Grand, Total, Brelan, Paire, Simple** avec RTP par case, mises 10/20/50/100 RC, dés 3D animés au résultat exact, dernier résultat et détail des lignes, tableau des gains accessible, mode démo, historique réel/démo.

### Mode démo et historique (`src/ui/arcade/ArcadeOverlay.tsx`, `src/economy/demoLedger.ts`)

- Bouton « Mode démo / Démo · actif » : bascule le mode démo global (`usePolish`) et l’historique affiché passe du registre réel au registre démo (`useDemoLedger`) ; l’eyebrow et l’historique mentionnent le mode démo. Les mises et gains démo n’affectent jamais le portefeuille réel.

## 3. Fin des gels au changement de salle

### Mécanisme

- **Un seul moteur 3D** reste monté : aucune scène, aucun renderer, aucun canvas n’est recréé au changement de salle.
- `HallBuild.prepareRoom(roomId)` (`src/three/scenes/HallScene.ts`) préchauffe les **matrices et lumières** de la salle cible **et d’une salle voisine** (`warmRooms`, `r.updateMatrixWorld(true)`, `light.updateMatrixWorld(true)`) avant le saut. Dans le couloir, `updateVisibility` préchauffe aussi les salles à moins de 12 m de la porte (`warmed`).
- `Game.teleportToRoom(roomId)` mesure `prepMs` = temps de `prepareRoom`, téléporte immédiatement le joueur (la salle suivante est déjà prête), enregistre `perf.recordRoomSwitch(prepMs, 380)` et déclenche un **fondu de sortie depuis le noir** de 380 ms (`.room-fade`, `src/styles/phase25.css`) pendant lequel la salle suivante est déjà affichée.
- `perfMonitor` expose `roomPrepMs`, `roomFadeMs`, `roomSwitchCount` ; l’overlay `?perf=1` affiche « Room switch : X ms blocking · fade 380 ms (n) ».

### Avant / après

| Mesure | Avant Phase 25 | Après Phase 25 (build déployé) |
| --- | --- | --- |
| Préparation bloquante au saut de salle | Aucun préchauffage ni mesure instrumentée ; le premier rendu de la nouvelle salle supportait la mise à jour des matrices/lumières. Seule référence historique de charge synchrone (Phase 13) : construction de la salle des machines **280,2 ms** et des 12 salles **539,5 ms** au chargement. | **0,10 à 0,30 ms** mesurés sur le site déployé (cabaret 0,20 ms, craps 0,10–0,20 ms, social 0,00 ms, slots 0,30 ms, hall 0,10 ms) — objectif **< 250 ms** largement tenu. |
| Transition visuelle | Coupe sèche (voile CSS de menu uniquement) | **Fondu de 380 ms** depuis le noir, salle suivante déjà prête ; 6 changements enchaînés sans gel (compteur `roomSwitchCount` = 6). |
| Moteurs 3D montés | 1 | **1** (inchangé, aucune recréation). |

Limite honnête : le temps de gel perçu « avant » n’a pas pu être instrumenté sur l’ancien build (le compteur `roomPrepMs` n’existait pas) ; la référence avant est la charge de construction synchrone historique documentée en Phase 13. Le FPS de la VM de test (WebGL logiciel, ~2–3 FPS) ne permet pas de mesurer 60 FPS.

## 4. Carrière saison 4, rendez-vous du jour et succès

### Carrière (`src/games/phase20/career.ts`, `careerSnapshot.ts`, `careerStore.ts`)

- **40 chapitres** : saisons 1 à 3 inchangées, **saison 4 = chapitres 31 à 40** :
  - `ch31-rideau-se-leve` — entrer au Cabaret d’Or (600 RC)
  - `ch32-spectacle-de-leo` — voir un spectacle (650 RC)
  - `ch33-grille-de-80` — jouer 5 tickets de Keno (700 RC)
  - `ch34-trois-numeros` — trouver 3 numéros sur un tirage Keno (750 RC)
  - `ch35-gain-keno` — gagner un ticket de Keno (800 RC)
  - `ch36-trois-des` — lancer 5 fois les dés au Sic Bo (850 RC)
  - `ch37-petit-ou-grand` — gagner 2 lancers au Sic Bo (900 RC)
  - `ch38-tableau-des-gains` — lancer 15 fois les dés au Sic Bo (950 RC)
  - `ch39-habitué-cabaret` — voir 3 spectacles au Cabaret d’Or (1 000 RC)
  - `ch40-legende-cabaret` — voir 5 spectacles au Cabaret d’Or (1 200 RC)
- Nouvelles métriques de carrière : `cabaretVisits`, `cabaretShows`, `kenoPlays`, `kenoWins`, `kenoBestHits`, `sicboRolls`, `sicboWins`, initialisées à 0 et assainies dans `sanitizeMetrics` / snapshot (sauvegardes existantes compatibles, reprise sans perte).
- **Rendez-vous du jour** : `cabaret-show` dans `CHALLENGE_POOL` — « Voir le spectacle du Cabaret d’Or », 1 spectacle, 250 RC, clé `cabaret-show`.
- `careerStore.recordKeno({ hits, net })`, `recordSicbo({ net })`, `recordCabaretShow()` et `recordVisit('cabaret')` alimentent les métriques et rafraîchissent les succès ; `arcadeStore` les appelle dans `finishKeno` / `finishSicbo` et enregistre aussi la partie au profil.

### Succès et i18n (`src/progression/catalog.ts`, `engine.ts`, `src/polish/messagesContent.ts`, `server/src/progression.js`)

| Succès | Condition | XP | RC |
| --- | --- | ---: | ---: |
| `ach-p25-cabaret-first` — Premier rideau | Voir un spectacle au Cabaret d’Or | 60 | 120 |
| `ach-p25-cabaret-5` — Habitué du Cabaret | Voir 5 spectacles au Cabaret d’Or | 120 | 250 |
| `ach-p25-keno-first` — Premier ticket Keno | Jouer un ticket de Keno | 50 | 100 |
| `ach-p25-keno-10` — Adepte du Keno | Jouer 10 tickets de Keno | 90 | 180 |
| `ach-p25-keno-hits-5` — Cinq numéros | Trouver 5 numéros sur un tirage | 130 | 280 |
| `ach-p25-sicbo-first` — Premier lancer Sic Bo | Lancer les trois dés | 50 | 100 |
| `ach-p25-sicbo-10` — Adepte du Sic Bo | Lancer 10 fois les dés | 90 | 180 |
| `ach-p25-sicbo-wins-5` — Cinq lancers gagnants | Gagner 5 lancers | 130 | 280 |

- **Traductions FR/EN** des 8 succès, du défi et des textes du cabaret dans `messagesContent.ts` ; le garde-fou i18n est vert.
- **Miroir serveur** : 8 lignes `ACH_RAW`, métriques `cabaretShows` et `kenoBestHits`, défauts `emptyProg`, mise à jour dans `recordGame` (`hits` pour Keno, `cabaretShow` pour les spectacles) ; les profils existants sans ces champs sont migrés à 0 sans perte (test dédié).
- Textes « 13 salles » passés à « 14 salles » dans le menu, la pause, le plan, les crédits, le lobby en ligne et l’aide.

## 5. Performance et budgets

Mesures runtime sur le **site déployé** (`https://aless-m28.github.io/Gamble/?perf=1`, overlay `?perf=1`), avec les personnages et la scène complète :

| Salle / écran | Avant Phase 25 (référence Phase 24) | Après Phase 25 | Budget | Statut |
| --- | --- | --- | --- | --- |
| Hall | 76 draw calls / 69 214 triangles / 14 maillages | **82 draw calls / 70 020 triangles / 14 maillages** | < 200 | ✅ |
| Salle des machines | 146 draw calls / 66 670 triangles / 115 maillages | **146 draw calls / 66 696 triangles / 115 maillages** | < 150 | ✅ (marge 4) |
| Cabaret d’Or | — (nouvelle salle) | **115 draw calls / 62 590 triangles / 58 maillages** | < 200 | ✅ |
| Keno (borne, interface ouverte) | — (jeu enrichi) | **33 draw calls / 61 652 triangles** | < 180 | ✅ |
| Sic Bo (borne, interface ouverte) | — (jeu enrichi) | **70 draw calls / 110 860 triangles** | < 180 | ✅ |
| Salle des Dés (contexte Sic Bo) | — | 99 draw calls / 119 894 triangles / 35 maillages | — | mesuré |
| Espace Social (contexte Keno) | — | 68 draw calls / 78 520 triangles / 32 maillages | — | mesuré |

- **Test statique Phase 25 des salles** : décor cabaret fusionné **44 maillages / 13 442 triangles / 30 matériaux / 3 lumières**, 23 obstacles, 14 salles sur la carte 9 × 3.
- Les 13 anciennes salles, les 12 jeux, la carrière (chapitres 1–30), la Ligue et les budgets visuels restent verts (tests et déploiement).

## 6. Tests et vérifications

### Tests locaux et CI

- `npx tsc -b` : vert (y compris en CI sans `@types/node`).
- `npx eslint .` : vert.
- `npx vite build` : vert (avertissement de taille de chunk inchangé).
- **535 tests front / 49 fichiers** (519 avant + 16 nouveaux) et **83 tests serveur** (79 avant + 4 nouveaux) verts.
- Nouveaux tests :
  - `src/games/__tests__/phase25.test.ts` (11 tests) : grille Keno 80/20, hypergéométrie, RTP exacts, **RTP mesuré sur 100 000 tickets** (3, 5, 10 numéros) ; Sic Bo 216 lancers, RTP exacts des 8 familles, **RTP mesuré sur 100 000 lancers**, dés équiprobables ; cycle du spectacle (360 s / 40 s / 4 s), paliers, store ; 40 chapitres, objectifs saison 4, 8 succès, défi du jour.
  - `src/three/scenes/rooms/__tests__/phase25.test.ts` (5 tests) : 14e salle et carte, danseuses dans `MODEL_NAMES`, Léo sur scène et 8 visiteurs face à la scène, budget visuel + collisions des tables, métriques de passage de salle (`roomPrepMs`, `roomFadeMs`, `roomSwitchCount`).
  - `server/test/p25.test.js` (4 tests) : 8 succès en miroir, script Blender `p25.py` + `build_all.py`, alimentation stats/succès Keno/Sic Bo/cabaret, migration des anciens profils.
- Tests existants adaptés : 13 → 14 salles (`rooms.test.ts`, `phase20.test.ts`), 30 → 40 chapitres (`phase21.test.ts`, `phase24.test.ts`), textes « 14 salles ».
- CI `deploy.yml` : typecheck, tests front, tests serveur, génération Blender (`p24.py` + `p25.py`), build et déploiement Pages verts (run final lié au commit documentaire).

### Vérification réelle sur le site déployé

- `https://aless-m28.github.io/Gamble/?perf=1` : accueil en anglais, « 14 ROOMS TO EXPLORE » ; carte du casino avec les 14 salles dont **Cabaret** ; données de sauvegarde locales conservées.
- **Spectacle** : voyage vers Cabaret (fondu + préparation 0,20 ms), attente de 4 s, spectacle visible (rideau ouvert, danseuses en scène, lumières changeantes), succès « Premier rideau » débloqué, aucune erreur console.
- **Keno** : voyage vers l’Espace Social, approche de la borne, `E`, 5 numéros cochés, tirage : 3 numéros trouvés sur 5, retour 40 RC, gain net +20 RC, historique correct (« Picked 1 2 3 4 5 · Drawn … · 3 hits ») ; RTP exact affiché 79,67 % pour 5 numéros et ligne RTP mesuré 100 000 tickets visible ; capture `shots/p25-keno.png`.
- **Sic Bo** : voyage vers la Salle des Dés, approche de la borne Sic Bo, `E`, mise 20 RC sur Petit, lancer : 3 + 5 + 2 = 10, « Petit (4–10) +20 », solde crédité, RTP exacts + RTP mesuré visibles, onglets de tableau des gains accessibles ; capture `shots/p25-sicbo.png`.
- **Mesures `?perf=1`** : hall 82 calls / 70 020 tri ; cabaret 115 / 62 590 / 58 maillages ; slots 146 / 66 696 / 115 maillages ; Keno 33 / 61 652 ; Sic Bo 70 / 110 860 ; préparation de salle 0,00–0,30 ms et fondu 380 ms (6 changements).
- **Console** : aucune erreur applicative (`console.error`, `pageerror`) ; seuls des avertissements GPU logiciel (`GPU stall due to ReadPixels`) et la bannière PWA.
- **Captures** (`shots/`, dossier ignoré par git) : `p25-cabaret-vide.png`, `p25-spectacle.png`, `p25-keno.png`, `p25-sicbo.png`, `p25-changement-salle.png` (retour au hall après fondu), plus `p25-slots.png`, `p25-craps*.png`, `p25-social*.png` (repérage).

## 7. Ce qui n’a pas pu être vérifié

- **FPS 60 sur GPU réel** : la VM de test utilise un WebGL logiciel (~2–3 FPS, qualité Auto « Faible ») ; les draw calls, triangles, maillages, temps de préparation et absence d’erreur console ont été vérifiés, pas la fluidité réelle.
- **Mesure instrumentée du gel « avant »** : le compteur `roomPrepMs` n’existait pas avant la Phase 25 ; la référence avant est la charge de construction synchrone historique (Phase 13 : 280,2 ms pour la salle des machines).
- **Blender local** : `bpy` n’est pas installé dans la VM de travail ; les GLB `danseuse_1.glb` et `danseuse_2.glb` ont été générés et validés par la CI, puis vérifiés en HTTP 200 et visuellement sur le site déployé (danseuses visibles en scène).
- **Mode démo** : présent dans l’interface (bouton « DEMO MODE », historique démo câblé et testé unitairement) ; le basculement démo en direct sur le site déployé n’a pas été rejoué jusqu’à un tirage complet, faute de temps de session.
