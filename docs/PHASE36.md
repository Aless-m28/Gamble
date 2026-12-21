# Phase 36 — Vue de table 3D jouable, animations de croupier et règles retravaillées

Date : 21 décembre 2026. Site vérifié : https://aless-m28.github.io/Gamble/ (`assets/index-BGTjXkuU.js`, `assets/index-Dt8IWUZQ.css`). Commit de code déployé : `3e14f9a`. Workflow `deploy.yml` vert (run `50817882885` pour le code, puis déploiement final docs/captures).

## 1. Vue de table 3D (« jouer sur la table »)

- **Principe** : quand une partie s'ouvre sur une table (poker, blackjack, baccara, roulette, craps), l'interface 2D est remplacée par un HUD transparent posé sur la scène 3D : `src/ui/table/Table3DView.tsx` (1 083 lignes) + `src/styles/phase36.css`. La caméra reste sur la table pendant toute la main ; le joueur clique directement sur le tapis, les cartes, les zones de mise et des boutons simples.
- **Caméra de siège** (`src/game/camera/tableCamera.ts`) : profils par jeu `blackjack 1,72 m / 2,55 m`, `poker 1,76 m / 2,75 m`, `baccara 1,72 m / 2,55 m`, `roulette 1,72 m / 2,80 m`, `craps 1,76 m / 3,10 m`, `p12 1,72 m / 2,80 m`, `fov 58°`, regard vers `lookZ −0,40 à −0,48`, plongée douce (≈ 15°). Le croupier, le tapis, les cartes et les autres joueurs restent dans le champ.
- **Directeur de caméra** (`TableCameraDirector`) : humeurs `dealer`, `center`, `wheel`, `dice`, `winner` (zoom et regard accentués, mélange 1,1) + léger travelling permanent (amplitude 0,07, vitesse 0,32). Les humeurs changent avec le magasin de table : distribution/mélange, tour du croupier, lancer de la bille, lancer des dés, fin de main. `tableScreenPoint(kind, local, aspect, mood)` projette les positions 3D du tapis en coordonnées écran pour caler les zones cliquables.
- **Poker** : sièges adverses (nom, jetons, mise, statut), pot, cartes privées et cartes communes en 3D ; boutons `Se coucher (F)`, `Suivre / Parler (C)`, `Relancer (R)` avec curseur de montant et raccourcis `½ pot`, `Pot`, `Tapis (A)` ; `Main suivante (Espace)`.
- **Blackjack** : jetons 10/25/50/100/250/500, `Distribuer`, `Répéter`, `Mise max` ; en main : `Tirer (H)`, `Rester (S)`, `Doubler (D)`, `Séparer (P)` ; assurance proposée sur As du croupier ; cliquer ses cartes = tirer.
- **Roulette** : tapis complet cliquable (0, 1–36, douzaines, colonnes, 1-18/19-36, PAIR/IMPAIR, ROUGE/NOIR), jetons 5–250, `Annuler`, `Effacer`, `Mise max`, `Répéter`, `Lancer la bille (Espace)`.
- **Baccara** : zones `Joueur 1:1`, `Banque 0,95:1`, `Égalité 8:1`, jetons 20–500, `Retirer`, `Effacer`, `Mise max`, `Répéter`, `Distribuer`.
- **Craps** : zones `Pass Line`, `Don't Pass`, `Come`, `Don't Come`, `Odds Pass`, `Odds Don't`, `Place 6`, `Place 8`, jetons 10–200, `Effacer`, `Lancer les dés`.
- **Bascule 2D / 3D** : bouton `Vue 2D` / `Vue 3D` dans l'en-tête de table (`src/ui/table/TableGame.tsx`). La vue 3D est choisie par défaut à partir de 760 px de large ; la fenêtre 2D reste le secours sur petit écran et une option à tout moment. Préférence persistée sous `royale-casino:v2:table-view` (`3d` / `2d`, `src/ui/table/tableViewPref.ts`) ; le menu de choix Cash game / Sit & Go du poker reste en 2D.
- **Lisibilité** : en vue 3D, le panneau `TableCompanions` et la barre `SessionBar` sont masqués (le dock de jeu, le bouton `Main suivante` et la relance ne sont plus recouverts) ; les PNJ statiques de la salle sont masqués pendant la main (`HallScene.setRoomNpcsHidden`) et réaffichés à la sortie.

## 2. Animations de croupier et de table (`src/three/models/TableGames3D.ts`)

- **Croupier 3D** : `buildDealer()` + `setupDealer(kind)` derrière les cinq types de tables (poker et baccara à `z −2,08`, blackjack `−1,90`, roulette `−2,05`, craps `(−2,55 ; 0,05)`) ; respiration, bras, geste de distribution et de mélange.
- **Mélange** : `shuffle()` (riffle 1,15 s, deux paquets animés + geste du croupier) déclenché au début de chaque main de poker, de chaque manche de blackjack et de baccara.
- **Distribution** : cartes créées une par une depuis le sabot vers chaque siège (interpolation animée, `CardSlot`), agrandies à 0,30 × 0,42 m pour être lisibles depuis le siège, avec un étalement adapté par jeu (poker, blackjack, baccara).
- **Retournements** : `flip` avec effet ; à l'abattage, révélation échelonnée des mains adverses (délai 0,08 s + 0,16 s par siège).
- **Jetons** : `FlyingChip` / `spawnFlyingChip` : les mises partent du siège vers le pot, puis le pot est poussé vers le gagnant à la fin de la main (nettoyés à la sortie de table).
- **Roulette et dés** : la bille tourne sur la roue 3D existante avec humeur caméra `wheel` (lancement, ralentissement, arrêt) ; les dés 3D roulent au résultat exact (`dice`) ; les machines à sous gardent leurs rouleaux animés existants.
- **Rythme** : délais lisibles entre les étapes (IA de poker 950 ms, croupier blackjack 950 ms, baccara 600 ms), humeurs de caméra `center` / `winner` en fin de main.

## 3. Règles retravaillées et tests

- **Poker** (`src/games/poker.ts`) : un joueur dont le tapis est inférieur à la mise à suivre peut maintenant faire **tapis pour suivre** (`{ type: 'allin' }` accepté quand `!legal.canRaise`) ; le tapis sans rien à suivre reste refusé. Les pots secondaires et le partage restent couverts par les tests.
- **Craps** (`src/games/craps.ts`) : les mises **Come / Don't Come déjà en point** sont réglées (`resolveComePoints`) **avant** que les mises Come en attente ne voyagent sur le numéro sorti ; elles sont aussi réglées sur les come-out (elles étaient ignorées). Corrige le cas où une mise Come en attente gagnait immédiatement sur son propre lancer.
- **Blackjack** : croupier tire jusqu'à 16 et reste à 17 (17 souple compris), blackjack naturel payé **3:2**, assurance 2:1 (gagnée si le croupier a un blackjack, perdue sinon, main naturelle poussée) : couverts par les tests.
- **Roulette** : paiements exacts vérifiés (plein 35:1, cheval 17:1, transversale 11:1, carré 8:1, douzaine/colonne 2:1, simple 1:1), zéro sans prison qui fait perdre les mises simples mais paie le plein sur 0, validation des combinaisons.
- **Baccara** : table de tirage du Banquier (3e carte du Joueur comprise), aucun tirage sur naturel 8/9, paiements Joueur 1:1, Banque 0,95:1, Égalité 8:1, mises rendues sur égalité.
- **Craps** : Pass/Don't Pass, Come/Don't Come, cotes Pass/Don't aux cotes réelles, Place 6/8 à 7:6.
- **Machines** : chaque configuration expose des lignes valides (autant de cases que de rouleaux, rangées existantes), au moins 10 machines.
- **RTP** : les moteurs de RTP mesurés (roulette, blackjack, baccara, craps, machines, Baccarat Royal, Cascades, etc.) n'ont pas été modifiés ; leurs tests de simulation existants restent verts.
- **Tests ajoutés** : `src/games/__tests__/phase36.test.ts` (**19 tests**) : tapis pour suivre au poker + pots secondaires, blackjack 3:2 / 17 souple / 16 / assurance, roulette paiements / zéro / validation, baccara table de tirage / naturels / paiements, craps Pass / Don't Pass / Come / Don't Come / cotes / Place, lignes des machines, préférence de vue. `src/game/camera/__tests__/tableCamera.test.ts` : **12 tests** (profils de siège, directeur et humeurs, travelling, projection `tableScreenPoint`).
- **Total** : `npm test` → **60 fichiers, 663 tests** ; serveur **93 tests** ; `npm run typecheck` (via `npm run build`, qui exécute `tsc -b`) et `npm run build` verts.

## 4. Vérifications sur le site déployé

- **Build déployé** : `assets/index-BGTjXkuU.js` 726 575 o (**223 224 o gzip -9**) ; CSS `assets/index-Dt8IWUZQ.css` 263,77 kB (51 858 o gzip -9). Chargement mesuré (overlay `?perf=1`, WebGL logiciel) : **DOM 214 ms, scène 1 434 ms** (< 2 s) ; passage de salle 0,10 ms bloquant + fondu 380 ms.
- **Depuis le hall** : menu → `JOUER`, plan du casino (`Plan du casino · voyage rapide`) → **18 salles** listées ; voyage rapide puis marche jusqu'aux tables avec `E`.
- **Poker (main complète en vue 3D)** : `Table de poker n°1`, `Cash game` → `S’asseoir et distribuer` ; classe `table table--poker table--3d`. Main n°1 : clic souris sur `Suivre 20`, puis touches `C` (Suivre 75, 445, 460) pendant les relances des IA ; Dorian Bluff remporte 3 090 avec double paire (as et 8), bandeau `Perdu −1 000 RC` et `Dorian Bluff remporte 3 090…`, jetons volants et cartes communes visibles. Main n°2 lancée avec `Espace`. Captures : `p36-poker.png`, `p36-distribution.png`, `p36-pot.png`.
- **Blackjack** : `Table de blackjack n°1`, vue 3D ; offre d'assurance affichée sur un As du croupier ; main 1 : `Distribuer` (50 RC) puis clic `Tirer` sur 13 → saute (−50 RC) ; main 2 : `Distribuer` puis clic `Rester` sur 14 → le croupier tire jusqu'à 26, `Main 1 : 14 · gagné`, `Main terminée · Misé 50 RC · Rendu 100 RC`. Capture : `p36-blackjack.png`.
- **Roulette** : `Table de roulette n°1`, tapis cliquable ; clics sur 25, ROUGE et 17 (3 × 10 RC), `Lancer la bille · 30 RC` ; roue et bille 3D, `Dernier numéro 33`, bandeau `Perdu −30 RC · 33 noir` (33 est noir, les trois mises perdent). Captures : `p36-roulette.png`, `p36-roulette-resultat.png`.
- **Craps** : `Table de craps n°1`, clic `Pass Line` (20 RC), `Lancer les dés` ; dés 3D `1 + 6 = 7`, bandeau `Gain ! +20 RC · Natural 7 !`. Capture : `p36-craps.png`.
- **Baccara** : Salon VIP, `Table de baccarat`, clic `Joueur` (40 RC), `Distribuer` ; cartes 3D `Banque 7` / `Joueur 0`, bandeau `Perdu −40 RC · Banque gagne`. Capture : `p36-baccara.png`.
- **Machine à sous** : salle des machines, `Royal Five`, `E` ; clic `TOURNER 10 RC`, rouleaux en rotation (`ROTATION…`), puis `Pas de gain`, jackpot progressif +1 RC. Capture : `p36-machine.png`.
- **Autres salles** : plan 18 salles ; salle des Enchères (estrade, marteau, enchérisseurs) et Studio (plateau, écran, Léo) visitées via le plan, rendu correct.
- **Animations réduites** : avec `prefers-reduced-motion: reduce`, le menu s'affiche normalement (titre, bouton `JOUER`, panneau Progression & Services), aucun voile noir (correctif `phase22.css` conservé). Capture : `p36-menu-reduit.png`.
- **Budgets** : la géométrie des salles n'a pas été modifiée en phase 36 (seul `setRoomNpcsHidden` masque des PNJ pendant une main). Overlay `?perf=1` : hall au spawn 78 draw calls / 74 058 triangles ; Studio 57 / 47 766 ; Enchères 96 / 125 108. Les valeurs relevées juste après un voyage rapide (ex. poker 143 / 210 496) sont des maxima transitoires de l'overlay incluant l'image d'avant le changement de qualité, comme déjà documenté en phase 34 ; les tests de budget des salles restent verts.

## 5. Ce qui n'a pas pu être vérifié

- **FPS réels sans GPU** : la VM n'a pas de carte graphique ; la scène WebGL logicielle tourne à 2–3 images/s (frame 320–450 ms), ce qui ne dit rien des performances sur un vrai appareil.
- **Son à l'oreille** : aucun retour audio n'a été écouté.
- **Téléphone réel** : non testé ; le fallback 2D sous 760 px est couvert par les tests de préférence et le comportement a été vérifié à 500 px de large (menu) mais pas sur un appareil physique.
- **Sièges / gestes tactiles** : les raccourcis clavier ont été testés (C, Espace, E, Échap) mais pas tous les raccourcis (H, S, D, P, R, A, F) sur le déployé ; les clics souris l'ont été sur poker, blackjack, roulette, craps, baccara et machine.
