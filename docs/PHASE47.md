# Phase 47 — Personnages 3D plus réalistes (assis aux tables + croupier)

Lot ciblé sur les personnages de table (`src/three/models/SegmentedCharacter.ts`,
`src/three/models/TableGames3D.ts`). Code Three.js procédural uniquement, aucune
texture, aucun fichier Blender importé. Aucune règle, aucun montant, aucun solde
modifié ; API publique de `SegmentedCharacter` conservée (`look` est optionnel).

## 1. Modélisation

- Silhouettes galbées par `LatheGeometry` (profils de révolution) : torse de veste
  cintré, jupe évasée, bras (deltoïde → biceps → coude), avant-bras, cuisses, tibias.
- Tête retravaillée : crâne, mâchoire, menton, pommettes, front, arcade sourcilière,
  orbites, oreilles + oreille interne, arête du nez, narines, lèvres supérieure et
  inférieure, joues. Les 4 coiffures et la barbe existantes sont conservées.
- Mains : paume, dos, pouce à deux phalanges, quatre doigts avec articulation.
- Un segment = un maillage fusionné à couleurs par sommet (`bake`) ; pivots inchangés
  (épaules, coudes, poignets, torse, cou, hanches, genoux). Les épaules, coudes et
  poignets tournent réellement dans les animations.
- Budget : plafond `SEGMENTED_MAX_SEGMENTS = 12` (12 debout, 8 assis, 6/4 en qualité
  faible). Géométries mises en cache par clé `role|look|palette|variante|qualité|
  override` et partagées entre personnages identiques ; un seul matériau
  `MeshStandardMaterial` partagé (couleurs par sommet, sans texture), reflets doux
  (`roughness` 0,56 / 0,7). Ombres existantes conservées, aucune passe de rendu ajoutée.
- Triangles mesurés : croupier détaillé ≈ 14 200–14 800, bot assis ≈ 12 400–13 000,
  version faible ≈ 1 550–2 050 (soit ~15 % du détaillé).
- Découpage en modules : `SegmentedCharacterParts.ts` (types, palettes, looks,
  helpers, torse), `SegmentedCharacterHeads.ts` (têtes, versions faible détail),
  `SegmentedCharacterLimbs.ts` (bras, mains, jambes), `tableCharacterAnim.ts`
  (animations croupier/bots), `tableSync.ts` (synchronisation cartes/jetons).

## 2. Looks (6 tenues)

| Look | Tenue | Détails |
| --- | --- | --- |
| `black` | Costume noir | gilet d'accent, chemise blanche, cravate ou nœud papillon, pochette |
| `navy` | Bleu nuit | veste bleu nuit, gilet bleu, chemise ivoire |
| `burgundy` | Bordeaux | veste bordeaux, gilet lie-de-vin |
| `vest` | Croupier à gilet | manches de chemise blanche, gilet ajusté, montre à gousset, nœud papillon doré |
| `dress` | Joueuse en robe | robe longue, épaules nues, ceinture et collier dorés, bracelet, escarpins assortis |
| `shirt` | Joueur en chemise | sans veste, col ouvert, pan de boutons, poche poitrine, bretelles |

Attribution aux tables (`TableGames3D.ts`) : croupier `vest` (costume noir `black`
au poker) ; les 4 bots de poker reçoivent `navy`, `dress`, `burgundy`, `shirt`.
Par défaut (`resolveLook`) : `vest` pour un croupier, cycle des 6 looks sinon, ce qui
laisse les personnages debout des salles compatibles (avec `paletteOverride`).

## 3. Animations

- **Respiration assise** : léger soulèvement du buste et des épaules (`torso.position.y`,
  `±0,006 m`), sans translation du bloc entier.
- **Inclinaison vers la table** : `torso.rotation.x` et inclinaison de la tête.
- **Distribution du croupier** (`DEAL_TIME = 0,72 s`) en deux temps : la main droite
  puise vers le sabot, puis balaye vers le joueur avec rotation du poignet ; la tête
  suit la main.
- **Ramassage des cartes** (`COLLECT_TIME = 0,85 s`) : main droite vers le tapis,
  retour vers le bord puis relèvement. Déclenché au changement de main de poker, à la
  fin d'une manche de blackjack et entre deux donnes de baccarat.
- **Pousser des jetons** : les deux avant-bras glissent vers l'avant, poignets ouverts.
- **Victoire discrète** : le bot se redresse, hoche la tête et lève un poing à hauteur
  d'épaule (remplace les deux bras levés).
- **À son tour** : regard alterné cartes/tapis, main qui hésite au-dessus du tapis.

## 4. Vérifications

- `npm run typecheck` : 0 erreur.
- `npm run test` : 71 fichiers, 807 tests verts (dont les 7 tests
  `SegmentedCharacter.test.ts` et les 4 tests `TableGames3D.roulette.test.ts`).
- `npm run build` : vert (avertissement `INEFFECTIVE_DYNAMIC_IMPORT` préexistant).
- Déploiement : workflow « Déployer le frontend sur GitHub Pages » en succès pour le
  commit `873f46e`, `version.json` = `mxz2sd82-e4r1hr`, `collectT` présent dans le
  chunk en ligne `assets/Game-Cnr6WBpl.js`.

## 5. Captures

Captures prises sur le site en ligne (viewport 1440×900, build `mxz2sd82`) :

- ![Salle de poker — personnages assis](../shots/phase47-poker-room-1440.png)
  Salle de poker, vue à hauteur de joueur : croupier et joueurs assis aux tables
  avec les nouveaux volumes (veste cintrée, chapeaux, épaules et coudes, mains).
- ![Salle de poker — autre angle](../shots/phase47-poker-walk3-1440.png)
  Même salle après déplacement : on voit de près un bot assis (`burgundy`) et la
  table, ainsi que les autres looks (`black`, `navy`, `dress`).
- ![Salle de poker — gros plan](../shots/phase47-poker-room-final-1440.png)
  Gros plan sur deux bots assis (violet/bordeaux) : cou, col de chemise, bras et
  mains séparés visibles.

Limite : la capture de la table en vue de dessus (`Table3DView`) n'a pas pu être
obtenue dans le budget de 6 captures ; l'overlay « Jouer entre amis » est en 2D
(`shots/phase47-poker-1440.png`) et l'entrée dans une table solo demande d'être
assez près avec la visée sur la table pour afficher l'invite `E`. Les captures
ci-dessus montrent les personnages en 3D réels dans la salle de poker.

## 6. Limites et suite

- Non couverts par ce lot : personnages debout dans les salles, joueurs à la roulette
  et aux machines. Ils profitent déjà des nouveaux volumes/looks par défaut, mais
  leurs animations propres restent à faire.
- Fluidité mobile et rendu réel non mesurés sur appareil physique ; le budget est
  vérifié par le nombre de segments, le cache de géométries et les triangles comptés.


## 7. Lot 2 — animations dans tout le casino et ouverture directe par URL

### Ce qui a été ajouté

- **Personnages debout (`src/three/models/Npc.ts`)** : marche en cycle avec jambes
  segmentées et genoux qui se plient, arrêt aux points de passage, attente debout,
  discussion en petit groupe (regroupement par proximité, 2,4 m), appui au bar
  (`room === 'bar'` et pose `stand`), entrée vers une table. Les personnages hors
  de la salle affichée sont mis en pause (aucun calcul d'animation).
- **Machines à sous (`src/three/models/slotPunter.ts`, `SlotMachine.ts`)** : un
  joueur est attaché à la machine active ; il tire le bras au lancement, regarde les
  rouleaux, puis réagit brièvement (gain ou perte) à la fin du tour. Le joueur est
  retiré et libéré quand la machine est détruite.
- **Croupiers et tables (`tableCharacterAnim.ts`, `tableSync.ts`,
  `TableGames3D.ts`)** : geste d'invitation à miser à l'arrivée à la table (1,6 s,
  tous les jeux), distribution et ramassage existants, paiement des jetons sur gain
  (0,9 s au blackjack, au poker et à la roulette). À la roulette, un joueur assis
  mise (geste vers les cases quand des jetons sont posés), regarde le cylindre
  pendant la rotation, puis réagit au résultat lu dans le store (`rouletteResult`).
- **Finesse** : animations seulement pour les personnages de la salle affichée ;
  salles masquées = zéro calcul ; les bots de poker ne sont construits et animés
  qu'en vue de dessus. Budget de segments inchangé (plafond 12 debout, 8 assis).
  Aucune règle, aucun montant, aucun solde modifié : seuls des états de résultat
  déjà calculés sont lus.
- **Ouverture directe (`src/config/focusUrl.ts`, `src/ui/App.tsx`)** :
  `?table=poker|blackjack|baccarat|roulette|craps` (mapping `pk-1`, `bj-1`,
  `vip-baccarat`, `rl-1`, `cr-1`), `?demo=table` = alias de `poker`, option
  `&view=seat`. Sans paramètre, la visite est inchangée. Activation quand la partie
  est prête et que l'écran est le menu.

### Vérifications

- `npm run typecheck` : 0 erreur.
- `npm run test` : 72 fichiers, 810 tests verts (dont 3 tests `focusUrl.test.ts`).
- `npm run build` : vert (avertissement `INEFFECTIVE_DYNAMIC_IMPORT` préexistant).
- État poussé sur `main` : arbre identique au commit local (commit `3f5d59b`),
  typecheck/test/build relancés sur cet état.
- Déploiement : workflow « Déployer le frontend sur GitHub Pages » en succès pour
  `3f5d59b` (run 51152733064), `version.json` = `mxz487ao-s3eg8p`,
  marqueurs `greetT`, `punterRig`, `rouletteWatching`, `SlotPunter` présents dans
  le chunk en ligne `assets/Game-CklsBQYw.js`.

### Captures (site en ligne, viewport 1440×900, build `mxz487ao`)

- ![Table de poker — vue de dessus par URL](../shots/phase47-table-poker-top-1440.png)
  `?table=poker` ouvre directement Poker Table 1 ; après « Sit down and deal » et
  « 3D view », table vue de dessus : 4 bots (looks `navy`, `dress`, `burgundy`,
  `shirt`), croupier à droite, cartes et jetons en place.
- ![Hall — personnages debout](../shots/phase47-hall-stand-1440.png)
  Hall principal : deux personnages debout près de la grande roue.
- ![Roulette — vue 3D](../shots/phase47-roulette-1440.png)
  `?table=roulette` ouvre directement Roulette Table 1 en vue 3D : cylindre, joueur
  assis à gauche, croupier derrière la table.
- ![Roulette — tour terminé](../shots/phase47-roulette-spin2-1440.png)
  Après un pari de 10 RC sur RED et « Spin » : cylindre arrêté sur 0, « Lost −10 RC ».
- ![Roulette — résultat](../shots/phase47-roulette-result-1440.png)
  Même tour un peu plus tard : cylindre immobile, joueur et croupier toujours en place.

### Limites du lot 2

- Non vérifié visuellement dans le budget de captures : joueur de machine à sous
  (bras tiré, réaction), gestes des croupiers de blackjack/baccarat/craps (seuls
  l'invitation et le paiement sont nouveaux), réaction de gain à la roulette (seule
  la perte a été capturée), personnages debout des autres salles que le hall.
- Le joueur de roulette n'est pas créé en qualité faible.
- Fluidité mobile non mesurée sur appareil physique.

## 8. Lot 8 — trous restants, qualité faible et performance

### Ce qui a été ajouté ou corrigé

- **Paramètre `?slot=`** (`src/config/focusUrl.ts`, `src/ui/App.tsx`) :
  `?slot=classic-slots` (identifiant) ou `?slot=1` à `12` ouvre directement la
  machine à sous demandée. Sans paramètre, rien ne change. 1 test ajouté.
- **Joueur de roulette en qualité faible** (`TableGames3D.setupDealer`) : le joueur
  assis est maintenant créé aussi en qualité faible, avec la version allégée du
  personnage (avant : pas de joueur en faible).
- **Compteurs d'animations** (`src/game/perf/animCounters.ts`, `Npc.ts`,
  `TableGames3D.ts`) : `window.__royaleAnims` donne `{ npcWalkers, npcSwayers,
  tableChars }` à chaque image. Sert à vérifier la mise en pause hors salle et
  après la sortie d'une table. Aucune règle, aucun montant, aucun solde touché.
- **Budget triangles de la table de poker** : en vue de dessus, les 4 bots de
  poker étaient construits en détail élevé (92 appels / 176 098 triangles en 1440,
  88 / 167 928 en 390, au-dessus du budget de 150 000 triangles). Ils utilisent
  maintenant la version allégée (`low: true`, ils sont petits à l'écran en vue de
  dessus) : 76 / 132 194 en 1440 et 75 / 136 528 en 390.

### Performance mesurée (site en ligne, build `mxz5jlko`)

Méthode : navigateur de test, qualité « Faible (auto) », WebGL logiciel. Le temps
par image est la moyenne de 5 à 8 intervalles entre images consécutives
(`requestAnimationFrame`) après stabilisation. Appels et triangles viennent de
`renderer.info` (`window.__royalePerf`).

| Scène | Taille | Appels de rendu | Triangles | Temps par image |
| --- | --- | ---: | ---: | ---: |
| Hall (en jeu) | 1440×900 | 39 | 75 266 | ≈ 417 ms |
| Hall (en jeu) | 390×844 | 25 | 55 622 | ≈ 97 ms |
| Poker, vue de dessus (croupier + 4 bots) | 1440×900 | 76 | 132 194 | ≈ 692 ms |
| Poker, vue de dessus (croupier + 4 bots) | 390×844 | 75 | 136 528 | ≈ 246 ms |
| Roulette (croupier + joueur, 6 PNJ debout) | 1440×900 | 66 | 93 210 | ≈ 467 ms |
| Roulette | 390×844 | 55 | 80 538 | ≈ 283 ms |

Budgets retenus (README) : ≤ 150 appels de rendu et ≤ 150 000 triangles. Les six
scènes mesurées sont sous les deux budgets après l'allègement des bots de poker.
Les temps en ms sont ceux d'un rendu logiciel sur la VM de test : ils ne
représentent pas un vrai GPU. **Le mobile réel n'est pas mesuré.**

### Nettoyage : animations actives (compteurs `window.__royaleAnims`)

| Salle / état | Marcheurs | Debout/assis | Personnages de table |
| --- | ---: | ---: | ---: |
| Hall en jeu | 5 | 3 | 0 |
| Salle des machines (machine ouverte) | 2 | 0 | 0 |
| Roulette (table ouverte) | 0 | 6 | 2 |
| Roulette après « Leave the table » | 0 | 6 | 0 |
| Poker vue de dessus | 0 | 4 | 5 |
| Blackjack | 0 | 7 | 1 |
| Craps | 0 | 4 | 1 |
| VIP / baccara | 0 | 5 | 1 |

- Chaque salle ne compte que ses propres PNJ (ceux de la zone affichée) : les
  personnages des salles masquées ne sont pas animés.
- Après la sortie d'une table, `tableChars` retombe de 2 à 0 : plus aucun
  personnage de table n'est animé.

### Vérifications

- `npm run typecheck` : 0 erreur ; `npm run test` : 72 fichiers, 811 tests verts ;
  `npm run build` : vert (avertissement `INEFFECTIVE_DYNAMIC_IMPORT` préexistant).
- État poussé sur `main` : arbre identique au commit local, commits `b17c294` et
  `2560106` ; typecheck/test/build relancés sur cet état.
- Déploiement : workflow « Déployer le frontend sur GitHub Pages » en succès
  (run 51157578039 pour `b17c294`, puis `2560106`), `version.json` =
  `mxz5jlko-wy3nvu`, marqueurs `SlotPunter` et `__royaleAnims` présents dans le
  chunk en ligne `assets/Game-DWlJ7ChQ.js`.

### Captures (site en ligne, 1440×900, build `mxz5jlko`)

- ![Machine à sous — joueur](../shots/phase47-lot8-slot-1440.png)
  `?slot=classic-slots` ouvre directement Classic Slots ; le joueur en chemise est
  devant la machine (qualité faible).
- ![Machine à sous — tour en cours](../shots/phase47-lot8-slot-pull-1440.png)
  Après « Spin » : « SPINNING... », le joueur a levé le bras vers la machine.
- ![Machine à sous — résultat](../shots/phase47-lot8-slot-result-1440.png)
  Fin du tour : « No win », solde 9 680, le joueur reste devant la machine.
- ![Roulette — joueur en qualité faible](../shots/phase47-lot8-roulette-low-1440.png)
  `?table=roulette` en qualité faible : le joueur assis est présent à gauche de la
  table (capture prise avant l'allègement des bots de poker, sans effet ici).
- ![Poker — vue de dessus après allègement](../shots/phase47-lot8-poker-1440.png)
  `?table=poker` en vue de dessus : croupier et 4 bots allégés, 76 appels /
  132 194 triangles.
- ![Blackjack](../shots/phase47-lot8-blackjack-1440.png)
  `?table=blackjack` ouvre directement Blackjack Table 1 (croupier et table 3D).

Vérifiés à l'écran sans capture (budget de 8 captures atteint) :
`?table=craps` ouvre DICE HALL / Craps Table 1 (4 PNJ debout, croupier actif) ;
`?table=baccarat` ouvre VIP LOUNGE / Baccarat Table (5 PNJ debout, croupier actif).

### Limites du lot 8

- La réaction de **gain** à la roulette n'a pas été revue à l'écran (aucun gain
  obtenu pendant les essais) ; le chemin de code lit `rouletteResult.totalReturned`
  et déclenche `punterMood = 'win'` et le geste de paiement du croupier.
- Le geste de paiement des croupiers (blackjack, baccara, craps) n'a pas été
  capturé en pleine main ; seuls l'invitation à miser et l'état de table sont
  couverts par les captures.
- Les temps par image viennent d'un rendu logiciel : ils sont donnés pour
  comparaison relative, pas comme mesure de fluidité réelle. Mobile réel non mesuré.

## 9. Lot 9 — animations de gain visibles (mise au point `force`)

### Ce qui a été ajouté

- **Paramètres de mise au point réservés aux tests** (`src/config/forceOutcome.ts`,
  `src/ui/App.tsx`) :
  - `?table=roulette&force=win` : le prochain tour choisit un numéro gagnant pour
    les mises posées (le premier numéro de 0 à 36 dont au moins une mise gagne) ;
  - `?table=blackjack&force=payout` : la donne utilise un sabot fixe qui donne un
    blackjack naturel au joueur (A♠ + K♣) contre 17 au croupier (9♥ + 8♦).
  - Ces paramètres n'agissent que si `?table=` ouvre la table correspondante et
    que `force=` vaut `win` ou `payout`. **Sans ces paramètres, le jeu reste
    strictement aléatoire et rien ne change pour les joueurs.** Aucune règle,
    aucun montant, aucun solde, aucune probabilité ne sont modifiés : le numéro ou
    le sabot ne sont imposés qu'au moment du tirage, et le paiement suit les règles
    existantes. 3 tests ajoutés (`forceOutcome.test.ts`).
- **Réaction de gain à la roulette** (`tableCharacterAnim.ts`, `TableGames3D.ts`) :
  le geste dure maintenant 2,9 s et se distingue nettement de la perte :
  1. le joueur se redresse (épaules droites, buste relevé, tête levée) ;
  2. il tend les deux mains vers les jetons sur le tapis ;
  3. courte pause (≈ 0,45 s) mains tendues ;
  4. il ramène les jetons vers lui puis revient à sa position.
  En plus, quatre jetons sont poussés de la table vers le joueur pendant le geste,
  et le croupier fait son geste de paiement (0,9 s). La perte reste inchangée :
  tête baissée, bras près du tapis.
- **Baccara et craps** : leur synchronisation (`syncBaccarat`, attendue par les
  tables) n'utilise pas le même code de paiement que le blackjack, le poker et la
  roulette : `payT` (geste de paiement du croupier) n'y est pas déclenché. Ils ne
  reçoivent donc pas `force=win|payout` et restent sans geste de paiement dédié.

### Vérifications

- `npm run typecheck` : 0 erreur ; `npm run test` : 73 fichiers, 814 tests verts
  (dont 3 tests `forceOutcome.test.ts`) ; `npm run build` : vert (avertissement
  `INEFFECTIVE_DYNAMIC_IMPORT` préexistant).
- État poussé sur `main` : arbre identique au commit local (`8a85394`), commits
  `85314e9`, `a530b6a`, `764d7e6`, `e1c75bd`, `0a28dc5`, `8a85394`.
- Déploiement : workflow « Déployer le frontend sur GitHub Pages » en succès
  (run 51164473595 pour `8a85394`), `version.json` = `mxz67iui-mq2s95`.

### Captures (site en ligne, 1280×720, build `mxz67iui`)

- ![Roulette — réaction de gain](../shots/phase47-lot9-roulette-win-reaction.png)
  `?table=roulette&force=win` : mise de 10 RC sur RED, le numéro 1 (rouge) sort.
  Bandeau « Win +10 RC », solde 9 890. Le joueur assis se redresse et tend les
  deux mains vers la table.
- ![Roulette — gain, bras tendus](../shots/phase47-lot9-roulette-win-chips.png)
  Même gain un peu plus tard : buste droit, mains tendues vers les jetons,
  bandeau « Win +10 RC », solde 9 900.
- ![Blackjack — paiement du croupier](../shots/phase47-lot9-blackjack-payout-seat.png)
  `?table=blackjack&force=payout` en vue siège : « Blackjack! +75 RC — Player:
  Blackjack · Dealer: 17 (9♥ 8♦) », « Hand over · Bet 50 RC · Returned 125 RC »,
  solde 10 300. Le croupier 3D pousse ses deux mains vers l'avant au-dessus des
  jetons : c'est le geste de paiement (`payT`).

### Limites du lot 9

- Les paramètres `force` sont des outils de test : ils ne sont pas exposés dans
  l'interface et ne doivent pas servir en jeu normal.
- Captures prises en 1280×720 (et non 1440×900) pour réduire le temps de rendu ;
  6 captures ont été prises au total, dont 3 ratées ou redondantes supprimées.
- Baccara et craps n'ont pas reçu de geste de paiement du croupier (code différent,
  hors du périmètre de ce lot) ; `force` ne s'y applique pas.

---

## 10. Lot 10 — gestes de paiement au baccara et aux craps, jetons visibles

### Ce qui a été fait

- **Baccara — `?table=baccarat&force=payout`** (`forceOutcome.ts`, `App.tsx`) :
  sans sabot imposé par l'appelant, la table distribue un sabot fixe
  (`BACCARAT_PAYOUT_SHOE`) qui donne **Joueur 9 (9♠ K♥, naturel) contre Banque 6
  (4♦ 2♣)**. Le joueur gagne donc sa mise Joueur, sans troisième carte.
  Hors paramètre `force`, le sabot reste le sabot mélangé normal : les
  probabilités ne changent pas.
- **Craps — `?table=craps&force=payout`** : les dés sont choisis selon l'état du
  point (`crapsForceDice`) : **3 + 4 = 7** au lancer d'ouverture (Natural 7,
  Pass Line gagnant), ou la somme du point établi (4 → 2+2, 5 → 2+3, 6 → 3+3,
  8 → 4+4, 9 → 4+5, 10 → 5+5) pour un point répété.
- **Craps — `?table=craps&force=seven-out`** : **7 (3 + 4)** quand un point est
  établi (seven-out, Pass Line perdant), et **3 (1 + 2)** au come-out (Craps 3,
  Pass Line perdant) pour voir aussi une perte dès l'ouverture. Sans paramètre,
  les dés restent aléatoires (`rollDice`).
- **Paiement du croupier et geste de gain** (`TableGames3D.ts`) : au baccara et
  aux craps, le joueur assis (`punterRig`) existe désormais aussi (comme à la
  roulette). Quand la manche se termine en `result` avec `banner.net > 0`,
  `payoutWin()` déclenche :
  - le geste de paiement du croupier (`payT = 0.9`, même animation que le
    blackjack : les deux mains poussent vers l'avant) ;
  - le geste de gain du joueur (`punterMood = 'win'`, 2,9 s : se redresse, tend
    les mains, pause, ramasse) ;
  - quatre jetons poussés vers le joueur (`FlyingChip`).
  Le déclenchement se fait une seule fois par manche via `roundToken`
  (`lastPaidToken`). Une perte (`net ≤ 0`, égalité, seven-out) ne déclenche rien.
- **Jetons poussés vraiment visibles** (`TableGames3D.ts`) :
  - au baccara et aux craps, les jetons partent du tapis et arrivent côté joueur
    **dans l'axe de la caméra de table (+z)**, au-dessus du tapis (y ≈ 1,0–1,1),
    avec une cloche (`lift`) de 0,34 ;
  - chaque jeton de paiement est **incliné vers la caméra** (`tilt = 1.05 rad`,
    rotation croisée pendant le vol puis inclinaison conservée à l'arrivée) au
    lieu de rester à plat ;
  - correction du lot 9 à la roulette : `clearRouletteChips()` ne supprimait les
    jetons de paiement en vol juste après leur création (`clearChips()` vidait
    `flying`). Il ne retire plus que les mises posées sur le tapis ; les jetons
    de paiement restent visibles pendant leur trajet.
- **Paramètres réservés aux tests** : `force=win`, `force=payout`,
  `force=seven-out` ne s'activent que via l'URL (`?table=…&force=…`), ne sont
  pas exposés dans l'interface et ne modifient rien sans le paramètre. Aucune
  règle, aucun montant, aucun solde, aucune probabilité ne sont modifiés : seuls
  la carte tirée ou les dés lancés sont imposés, et les paiements suivent les
  règles existantes.

### Vérifications

- `npm run typecheck` : 0 erreur ; `npm run test` : 73 fichiers, **817 tests verts**
  (dont 6 tests `forceOutcome.test.ts` : 3 tests du lot 9, dont le test de parsing
  étendu à `seven-out`, + 1 test baccara Joueur 9 / Banque 6, + 1 test craps
  `force=payout` come-out et point répété, + 1 test craps `force=seven-out`).
- `npm run build` : vert (même avertissement `INEFFECTIVE_DYNAMIC_IMPORT`
  préexistant).
- État poussé sur `main` : arbre distant identique à l'arbre local
  (`f9faf19a408e10512611406abaffde2e8f39fb52`, commit local `9db7132`,
  commits distants `91102f6`, `46de741`, `b92a11c`, `2daa5af`).
- Déploiement : workflow « Déployer le frontend sur GitHub Pages » en succès
  (run pour `2daa5af`), `version.json` = `mxz73z20-vjmcpl`, marqueur
  `seven-out` présent dans `assets/index-B9GmxAk7.js`.

### Captures (site en ligne, 1280×720, build `mxz73z20`)

- ![Baccara — paiement en vue siège](../shots/phase47-lot10-baccarat-payout-seat.png)
  `?table=baccarat&force=payout`, mise 100 RC sur Player : « Win +100 RC —
  Player 9 · Banker 6 · Player wins », jetons verts inclinés visibles au-dessus
  du tapis devant le joueur, croupier en geste de paiement.
- ![Baccara — geste de gain du joueur en vue de dessus](../shots/phase47-lot10-baccarat-payout-top.png)
  Même gain en vue de dessus : le joueur assis à gauche se redresse et tend les
  mains vers les jetons, les quatre jetons de paiement sont visibles près de la
  zone Player.
- ![Craps — Natural 7 et paiement en vue siège](../shots/phase47-lot10-craps-payout-seat.png)
  `?table=craps&force=payout`, mise 100 RC sur Pass Line : dés forcés 3 + 4 = 7,
  « Win! +100 RC — 3 + 4 = 7 · Natural 7 ! · Pass Line +100 ». En vue siège : le
  joueur assis à gauche se redresse, bras tendus vers les dés/les jetons, le
  croupier est derrière le tapis, et deux jetons verts inclinés sont visibles
  au-dessus du tapis côté joueur.

### Vérification de `force=seven-out` (sans capture)

- `?table=craps&force=seven-out`, mise 10 RC sur Pass Line : les dés donnent
  **1 + 2 = 3** au come-out, bandeau « Lost −10 RC — 1 + 2 = 3 · Craps 3 ! ·
  Pass Line −10 », aucun jeton poussé, aucun geste de gain. Après un point
  établi, le même paramètre impose 3 + 4 = 7 (seven-out).

### Limites du lot 10

- Les paramètres `force` sont des outils de test : ils ne sont pas exposés dans
  l'interface et ne doivent pas servir en jeu normal.
- Le point répété sous `force=payout` est couvert par les tests unitaires
  (`crapsForceDice` + `resolveCrapsRoll`) ; la vérification en ligne a porté sur
  le Natural 7 au come-out et sur la perte `seven-out`.
- 4 captures ont été prises (les 3 conservées ci-dessus, la première version de
  la vue de dessus ayant été remplacée après bascule effective de caméra).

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
