# Phase 37 — Caméra vue de dessus, croupiers et bots segmentés, voyage rapide (T)

Résumé chiffré de la phase 37 (site déployé : https://aless-m28.github.io/Gamble/).

## 1. Caméra vue de dessus par défaut sur les tables 3D

- **Vue de dessus par défaut** sur les 5 tables 3D (poker, blackjack, baccara, roulette, craps) : œil à 4,20 m au-dessus du centre de la table, regard à 0,93 m (3,27 m au-dessus du feutre), fov 60°, axe vertical (aucun lacet, aucun roulis) : le tapis est cadré droit, tous les sièges, ses propres cartes, les cartes communes, les jetons de mise, le pot et les boutons restent visibles. La caméra reste sous les suspensions (4,38 m) et sous la hauteur de salle (6,5 m).
- **Bascule vue au siège** conservée : bouton `Vue au siège` / `Vue de dessus` dans l'en-tête de table et touche `V` ; la préférence vit dans `useTableStore.cameraView` (`'top' | 'seat'`, défaut `'top'`, non persistée). Les API bas niveau (`computeTablePose`, `tableScreenPoint`, `TableCameraRig`) gardent `'seat'` par défaut pour compatibilité.
- **Humeurs de caméra de la phase 36 conservées** (croupier, roue, dés, gagnant) mais toujours ramenées à la verticale : en vue de dessus l'humeur `center` devient `none` (repos exactement vertical), l'entrée à table force `none`, et le zoom `winner` du poker revient à `none` après 3 s (`schedulePokerWinnerReturn` dans `Game.ts`, `winnerSettled` dans `Table3DView`). Amplitude du balancement en vue de dessus : 0,02 m (0,07 m au siège).
- **Projection HUD déterministe** : `tableScreenPoint(kind, local, aspect, mood, view)` accepte la vue ; les étiquettes et zones sont recalées pour la vue de dessus : sièges du poker reculés (×1,55 / ×1,65) pour laisser voir les cartes, pot ramené au centre (`z = −0,42`), étiquette « Votre main » décalée à droite (`x 0,8 ; z 0,72`), zone `Joueur` du baccara remontée (`z 0,74`) et son étiquette à `z 0,84`.
- HUD et zones cliquables en vue de dessus : vérifié au clic souris réel sur `Distribuer`, `Rester`, `Rejouer`, `Vue au siège`, `Vue de dessus`, `Quitter` (blackjack) et sur la barre d'actions du poker (`Se coucher F`, `Suivre 20 C`, `Relancer à 40 R`, `Tapis A`, `½ pot`, `Pot`, `Tapis`).
- `src/game/camera/tableCamera.ts`, `src/game/camera/__tests__/tableCamera.test.ts` (+5 tests, 17 au total), `src/game/Game.ts`, `src/games/tableStore.ts`, `src/ui/table/Table3DView.tsx`, `src/ui/table/TableGame.tsx`.

## 2. Croupiers et bots en corps segmentés

- **Nouveau module** `src/three/models/SegmentedCharacter.ts` : squelette de pivots articulés `bassin → torse → cou → tête`, `épaule → coude → main` (×2), `hanche → genou → chaussure` (×2), `bot-sit` sans jambes (buste assis à 0,56 m). Chaque segment rigide fusionne ses sous-parties (veste, gilet, chemise, revers, nœud papillon/cravate, boutons dorés, badge, pochette, crâne, mâchoire, oreilles, nez, sourcils, bouche, joues, yeux sclère/iris/pupille/reflet, coiffure, manchettes, poignets, paume, pouce, 4 doigts, chaussures à semelle…) en **un maillage à couleurs par sommet** : un segment = un draw call, un seul matériau partagé, géométries mises en cache entre personnages identiques.
- **8 palettes** (peaux, cheveux, yeux, costumes), **4 coiffures**, nœud papillon ou cravate, moustache/barbe selon variante : visages et tenues variés, tenue de croupier smoking noir + gilet bordeaux + nœud papillon doré. Résolution géométrique : sphères de tête 24×18, visage complet avec reflets des yeux, mains à doigts séparés, chaussures arrondies.
- **Segments et triangles** : croupier détaillé **12 segments / 10 294 triangles** ; croupier qualité faible **6 segments / 1 988 triangles** (tête et torse simplifiés, bras et jambes d'une pièce) ; bot assis détaillé **8 segments / 8 450 triangles** ; bot assis faible **4 segments / 1 608 triangles**.
- **Animations articulées du croupier** (`TableGames3D.animateDealer`) : respiration, tête qui tourne vers les joueurs (lacet + tangage), **mélange riffle** (deux épaules, deux coudes, poignets, piles de cartes qui se croisent), **distribution** (bras droit : épaule + coude + main qui lâche la carte, déclenchée à chaque nouvelle carte), **poussée des jetons** (deux avant-bras tendus vers le gagnant, déclenchée à la fin de main poker / au règlement blackjack), **lancer des dés** au craps (armé puis fouetté épaule/coude/main), jambes et torse stables.
- **Bots de poker** (`setupPokerBots` / `animatePokerBots`) : 4 bots assis autour du tapis (rayon 1,66 m, tournés vers le centre), 8 segments chacun en qualité moyenne/haute ; animations : respiration, tête qui tourne vers le joueur / ses cartes, **poussée des jetons** quand la mise augmente, tête tournée et main levée **à son tour**, buste penché en arrière et bras croisés **quand il se couche** (éliminé : buste affaissé), **demi-levée bras levés quand il gagne**. En **qualité faible**, les bots sont masqués (comme les PNJ statiques des salles) pour que la table de poker reste sous 60 draw calls ; le croupier simplifié reste présent.
- **Budgets mesurés sur le déployé (overlay perf)** :
  - Qualité faible, blackjack vue de dessus : **41 draw calls / 80 374 triangles** (repos), **47 / 80 526** (main en cours) ; vue au siège : 69 / 83 770 (la salle complète était déjà à 63 hors croupier).
  - Qualité faible, poker vue de dessus : **56 draw calls / 120 030 triangles** (repos, croupier simplifié seul, bots masqués) — sous 60 et sous 150 000 ; main en cours : 72 / 120 482 (les cartes et jetons 3D individuels de la phase 36 ajoutent ≈ 16 appels ; avant les personnages la main était déjà à ≈ 66).
  - Qualité élevée, blackjack vue de dessus : **82 draw calls / 148 669 triangles** (dont 12 appels / 10 294 triangles du croupier) — sous 150 draw calls et 150 000 triangles.
  - Qualité élevée, poker vue de dessus avec les 4 bots et le croupier : 241 draw calls / 362 701 triangles ; la salle de poker seule (avant personnages) mesurait déjà 197 appels / 318 607 triangles en qualité élevée, au-dessus de la cible 150 / 150 000 (maximum transitoire déjà signalé en phase 36) ; l'ajout de la phase 37 est de 44 appels / 44 094 triangles.

## 3. Voyage rapide : bouton HUD + touche T

- **Bouton visible** :
  - dans le HUD du hall et des salles : `🧭 Voyage rapide [T]`, placé sous le nom de la salle en haut à gauche (hors des zones masquées par le HUD en veille, hors bannière du Grand Soir et bandeau de démo) ;
  - dans l'en-tête de chaque table (vues 2D et 3D) : bouton `🧭` (libellé `Voyage rapide` au-delà de 1 200 px, infobulle et `aria-label` « Voyage rapide (touche T) ») ;
  - en vue machine à sous : bouton flottant `🧭 Voyage rapide T`.
- **Touche `T`** globale (`App.tsx`, ignorée dans les champs de saisie, les répétitions et avec Ctrl/Alt/Méta) : ouvre l'onglet voyage rapide (plan des 18 salles) depuis n'importe où en jeu (hall, salle, table 3D, machine), même si un autre panneau est ouvert ; un second `T`, le même bouton, `Échap` ou `Fermer` referment le plan et rendent la main au jeu (ou à la pause s'il a été ouvert depuis le menu pause).
- **Store** : `mapOrigin: 'direct' | 'pause'` + `toggleFastTravel()` ; `openPanel('map')` depuis la pause garde le retour vers la pause, l'ouverture directe referme vers le jeu ; `Game.handleEscape` referme `panel === 'map'` avant tout le reste ; les raccourcis de table (`f/c/r/a/v…`) sont inactifs quand un panneau est ouvert.
- Vérifié au clic souris réel et au clavier sur le déployé : bouton HUD du hall (18 salles, pas de menu pause), `Échap` referme, `T` ouvre/referme, bouton `🧭` de l'en-tête de table ouvre le plan sans quitter la main, `Échap`/`T` referment le plan **en restant à table** (main et boutons intacts), choix d'une salle depuis le plan ouvert en jeu (Poker → Blackjack) téléporte et quitte la table.

## 4. Tests, build, déploiement

- **17 nouveaux tests** : `tableCamera.test.ts` +5 (pose verticale, cadrage, humeurs en vue de dessus, `center` vertical, bascule rig), `SegmentedCharacter.test.ts` 7 (12 segments et hiérarchie, fusion/couleurs par sommet/densité, qualité faible 6 et 4 segments, bot assis, palettes/coiffures variées, cache partagé, reset de pose), `phase37.test.ts` 5 (voyage rapide et origine pause/direct, caméra par défaut `top`).
- `npm test` : **62 fichiers, 681 tests front** (664 en phase 36 + 17) ; **93 tests serveur** ; `tsc` et `npm run build` verts ; `deploy.yml` vert.
- Build final déployé : JS `assets/index-Cr0dHH7Z.js` 728 007 o (**223 718 o gzip -9**) ; CSS `assets/index-C0KI_30F.css` 265 395 o (**52 167 o gzip -9**).
- Sauvegardes `royale-casino:v2:*`, Banque Royale, mode démo, 18 salles, jeux et correctif d'écran noir (`phase22.css`) inchangés.

## 5. Vérifié sur le site déployé (captures `shots/p37-*.png`)

- **Vue de dessus par défaut** : poker (`p37-poker-top-idle.png`, `p37-poker-top.png`, `p37-poker-top-hq.png`) — tapis droit, 4 sièges + étiquettes, cartes privées et communes lisibles, pot, mise, dock cliquable ; blackjack (`p37-blackjack-top-idle.png`, `p37-blackjack-top.png`, `p37-blackjack-settled.png`, `p37-blackjack-top-hq.png`) — tapis droit, cartes croupier/joueur, `Main 1 : 15 · perdu`, croupier 20, retour vertical après l'humeur de fin (`p37-blackjack-settled.png`).
- **Blackjack joué au clic souris** : `Distribuer · 50 RC` (main 15), `Rester` (croupier 20, −50 RC), `Rejouer · 50 RC` (main 18 souple), `Vue au siège` / `Vue de dessus`, `Quitter`.
- **Croupier segmenté et distribution** : vue au siège qualité faible (`p37-dealer-seat-low.png`, `p37-blackjack-seat-dealer.png`) et qualité élevée (`p37-dealer-hq.png` : 12 segments, avant-bras, mains, visage, tenue) ; distribution en cours avec bras levé et carte en vol (`p37-blackjack-deal.png`, `p37-dealer-deal-1.png`, `p37-dealer-deal-2.png`, `p37-blackjack-deal.png`).
- **Bots de poker** : 4 bustes segmentés autour du tapis, états « Se couche », « Mise », tour de jeu et gagnant visibles dans la vue de dessus (`p37-poker-top-hq.png`, `p37-poker-top.png`).
- **Voyage rapide** : bouton HUD (`p37-fast-travel-hud.png`), plan 18 salles (`p37-fast-travel-map.png`), plan ouvert depuis une table 3D (`p37-fast-travel-ingame.png`), clics et touches `T` / `Échap` décrits ci-dessus.
- **Vérifié sur le déployé final (`index-Cr0dHH7Z.js`)** : hall + bouton HUD (clic souris réel, 18 salles), `T` / `Échap` ; salle de poker, table 3D vue de dessus, `S'asseoir et distribuer`, main en cours (pot 70, dock cliquable), bouton `🧭` de l'en-tête (plan ouvert sans quitter la main), `Échap` et `T` referment le plan en restant à table (7 boutons du dock intacts) ; perfs faibles poker 56 appels au repos / 72 en main.
- **Vérifié sur les builds précédents de la phase 37 (même code UI, `33de32c` / `44c3b0d`)** : blackjack joué au clic souris (donne, `Rester`, `Rejouer`, croupier 20, retour vertical après humeur), vues au siège faible/élevée, distribution du croupier, perfs élevées (blackjack 82 / 148 669 ; poker 241 / 362 701), boutons d'en-tête `Vue 2D` / `Vue au siège` / `Vue de dessus` / `Quitter`.

## 6. Ce qui n'a pas pu être vérifié

- **FPS réels sans GPU** : la VM n'a pas de carte graphique ; WebGL logiciel tourne à 1–3 images/s (qualité élevée) et 2–3 images/s (faible), sans valeur représentative d'un vrai appareil.
- **Visages et animations à l'œil sur un vrai écran** : vérifiés sur captures 1 024 × 640 (qualité faible et élevée) ; la finesse des visages en grand écran 1080p/4K n'a pas été contrôlée.
- **Bascule de qualité en cours de table** : non testée (le menu pause n'est pas accessible depuis une table sans quitter la main) ; la qualité est lue à l'ouverture de la table.
- **Autres tables en vue de dessus sur le déployé** : baccara, roulette et craps n'ont pas été rejoués à l'écran sur le build final (poses et projection couvertes par les tests caméra et les captures de la phase 37 initiale) ; seules les tables de poker et blackjack ont été vérifiées visuellement.
- **Vue machine à sous** : le bouton flottant `Voyage rapide T` n'a pas été vérifié visuellement dans une machine (position CSS seulement).
- **Tactile / téléphone réel** : non testé.
- **Son à l'oreille** : aucun retour audio écouté.
- **Budget 150 draw calls / 150 000 triangles en qualité élevée dans la salle de poker** : dépassé par la salle elle-même avant l'ajout des personnages (197 appels / 318 607 triangles) ; non corrigé dans cette phase (hors périmètre).
