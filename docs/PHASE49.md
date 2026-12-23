# Phase 49 — Le Turf (23e salle) : étape 1, moteur de courses et de paris

Étape 1 uniquement : le moteur pur des courses hippiques et des paris, sans interface,
sans 3D et sans décor. Aucune règle, aucun montant ni aucun solde des jeux existants
n'est modifié ; aucune autre salle n'est touchée.

Fichiers :

- `src/games/turf/turf.ts` : moteur pur (courses, cotes, paris, règlement, RTP).
- `src/games/__tests__/turf.test.ts` : 14 tests (dont la mesure RTP sur 20 000 courses).

## Course

- 8 partants par course, générés par graine (`createTurfRace`) : nom, **vitesse**,
  **endurance**, **forme du jour** (0–100 chacun) et **poste de départ** (cordes 1 à 8,
  toutes différentes). Un cheval peut être déclaré **non partant**.
- Note de forme : `0,55 × vitesse + 0,25 × endurance + 0,20 × forme + bonus de corde`
  (4 points pour le poste 1, 0 pour le poste 8).
- Probabilités (modèle de Plackett-Luce) : poids `w = exp(note / 7,5)`,
  `P(gagne) = w / Σw` ; `P(placé)` = probabilité exacte d'être dans les 3 premiers
  (programme dynamique sur les sous-ensembles) ; `P(couplé)` = probabilité exacte que
  la paire occupe les deux premières places.
- Simulation (`simulateTurfRace(runners, seed)`) : bruit de Gumbel par partant, donc
  le classement suit exactement les probabilités calculées (pas de résultat truqué).
  1000 m en **60 s** (segments de 1 s, vainqueur vers 55,5–56,5 s). Même course + même
  graine → même course au bit près. `frames` donne les positions (distance, rang) de
  tous les partants à chaque seconde de 0 à 60 s pour l'animation 3D future ;
  `finish` donne les groupes d'arrivée (égalités comprises).

## Cotes fixes

- Cotes décimales (mise comprise), affichées avant le départ, **prélèvement global de
  15 %** : cote = `0,85 / probabilité`, arrondie au centième.
- Planchers de cote : gagnant **1,05**, placé **1,01**, couplé **1,02**. Si un plancher
  joue (favori écrasant), les autres cotes du marché sont réduites dans la même
  proportion pour garder un prélèvement global de 15 %.
- **Gagnant** : le cheval doit finir 1er.
- **Placé** : le cheval doit finir dans les **3 premiers** (cote calculée sur la
  probabilité exacte d'être placé, donc réduite par rapport au gagnant).
- **Couplé gagnant** : deux chevaux doivent occuper les deux premières places,
  **dans le désordre** (règle du couplé gagnant PMU ; l'ordre exact n'est pas exigé).
- Arrivée à égalité (dead heat) : partage équitable. Gagnant : part `1 / n` pour `n`
  chevaux à égalité pour la 1re place (la moitié de la mise payée à la cote pleine,
  l'autre moitié perdue pour deux chevaux). Placé : les 3 places sont réparties dans
  l'ordre des groupes (`places restantes / taille du groupe` pour un groupe à cheval
  sur la 3e place). Couplé : paire payée en entier si 2 chevaux à égalité pour la 1re
  place, part `1 / C(n, 2)` si `n ≥ 3` chevaux à égalité pour la 1re place, part
  `1 / m` si un seul gagnant précède `m` chevaux à égalité pour la 2e place.

## Paris et ordres

Le moteur ne touche jamais au solde Royal Chips : il valide sur un solde fourni
(miroir `market.balance`) et rend des **ordres** que l'appelant applique à la banque
existante (`bankStake`, `bankRefund`, `bankCredit`).

- `createTurfMarket(race, balance)` : ouvre les paris (phase `betting`), cotes fixes.
- `placeTurfBet(market, demande)` : mise entière ≥ 1 RC, cheval(s) partant(s), solde
  suffisant ; fige la cote dans le ticket et rend un ordre `debit` (`reason: 'bet'`).
- `cancelTurfBet(market, ticketId)` : **avant le départ seulement** ; rend un ordre
  `credit` (`reason: 'cancel'`). Refusé après le départ (`course-fermee`).
- `scratchTurfRunner(market, runnerId)` : déclare un cheval **non partant** avant le
  départ ; rembourse les paris qui le concernent (un ordre `credit` agrégé,
  `reason: 'non-partant'`), recalcule les cotes des partants restants et garde la cote
  figée des tickets déjà pris. Refusé s'il resterait moins de 2 partants.
- `startTurfRace(market, seed)` : donne le départ (phase `running`, simulation avec la
  graine) ; plus de pari ni d'annulation.
- `settleTurfRace(market)` : paiement à l'arrivée (phase `settled`), un ordre `credit`
  par ticket payé (`reason: 'payout'`). Montant rendu = `mise × cote × part`, arrondi
  au RC le plus proche. `runTurfRace(market, seed)` enchaîne départ et règlement.

## RTP mesuré (simulation déterministe, 20 000 courses, graine 4904)

Pour chaque course, 1 RC est misé à parts égales sur toutes les sélections (8 gagnants,
8 placés, 28 couplés). Rendu calculé avec la cote affichée (arrondie au centième).

| Pari | RTP mesuré | RTP du livre (attendu) |
| --- | --- | --- |
| Gagnant | **85,61 %** | 85,00 % |
| Placé (3 premiers) | **84,70 %** | 85,00 % |
| Couplé gagnant (désordre) | **85,97 %** | 85,00 % |

Le RTP du livre est exactement 85,00 % : le prélèvement de 15 % est vérifié sur les
20 000 courses (Σ probabilité × cote / nombre de sélections). Le RTP mesuré sur les
courses simulées s'en écarte de la marge de Monte-Carlo (plus large sur le couplé à
cause des gros rapports des paires d'outsiders).

## Vérifications

- `npm run typecheck` : vert.
- `npm run test` : tous les fichiers verts, dont les 14 tests du Turf.
- `npm run build` : vert.

## Étape 2 — La salle Le Turf (23e salle)

La 23e salle **Le Turf** (hippodrome couvert Art déco, nuit, vert profond et or) est
reliée au plan, au voyage rapide et aux portes. La piste en stade (8 couloirs) est
parcourue par 8 chevaux low-poly (3 `InstancedMesh` : corps, selles, 32 jambes) qui
suivent exactement les `frames` du moteur (même graine par course).

- Cycle de la salle (`src/games/turf/turfRoom.ts`) : 30 s de paris + 22 s de course
  (60 s moteur en accéléré) + 8 s de résultat = 60 s. Le cycle n'avance que dans
  l'animation de la salle (salle visible) : hors salle, aucun calcul.
- Caméras : vue joueur, poursuite de la tête de course, tribunes (touche V ou
  boutons du panneau).
- Budgets statiques de la salle : **15 maillages, 5 889 triangles, 2 lumières,
  14 matériaux** (test `phase50`).

## Étape 3 — Interface de pari, aide et succès

### Fiche de pari du guichet

- Le guichet interactif `turf-guichet` (près de l'entrée) ouvre la fiche
  `src/ui/TurfBetPanel.tsx` (touche E, toucher l'écran, ou bouton « Parier au
  guichet » du panneau de course). Échap ou ✕ la referme ; la course continue de
  tourner pendant que la fiche est ouverte.
- Les **8 partants** sont listés avec leurs cotes ; trois paris seulement, ceux du
  moteur (cotes inchangées) : **Gagnant**, **Placé (3 premiers)** et **Couplé
  gagnant (désordre)** (deux chevaux, cote de la paire).
- Montant : jetons rapides (10, 25, 50, 100, 250, 500 RC) et **saisie libre**
  (entier ≥ 1 RC). Le récapitulatif affiche le solde et le gain potentiel
  (mise × cote, arrondi au RC).
- **Validation** : le moteur fige la cote dans le ticket, la mise est **débitée**
  (`bankStake`) et le ticket s'affiche (numéro, course n°, pari, chevaux, mise,
  cote, gain max). Un message confirme la validation.
- **Annulation avant le départ** : bouton « Annuler » sur le ticket tant que la
  course est en phase paris ; la mise est **remboursée** (`bankRefund`). Refusée
  dès le départ (paris fermés).
- **Paiement automatique à l'arrivée** : à l'entrée en phase résultat, le cycle
  règle les tickets avec `settleTurfRace` (moteur) et crédite chaque gain
  (`bankCredit`), une seule fois par course ; le bilan (gagné/perdu, total crédité)
  s'affiche dans le panneau et la fiche. Chaque course réglée est enregistrée dans
  l'historique du profil (`recordGame`, jeu `turf`).
- Fichiers : `src/games/turf/turfBetting.ts` (branchement moteur ↔ cycle ↔ banque),
  `src/games/turf/turfRoomStore.ts` (état publié, passerelle des paris, fiche
  ouverte), `src/three/scenes/rooms/turfDecor.ts` (règlement à l'arrivée, tickets
  publiés), `src/game/Game.ts` (guichet → fiche, Échap).

### Retour en jeu

- Le panneau de course `src/ui/TurfLivePanel.tsx` reste lisible pendant la course :
  ticket en cours (pari, chevaux, mise, cote), classement en direct puis résultat
  avec lignes de gain/perte et total crédité ; boutons de caméra et bouton « Parier
  au guichet ».
- La fiche de pari est une colonne à droite sur écran large, un panneau en bas sur
  mobile (max 58 % de la hauteur, liste des partants défilante) : aucun bouton ne
  sort de l'écran. Elle n'assombrit ni ne remplace la vue sur la piste.

### Aide

- Fiche dédiée `room-turf` dans l'aide « Comment jouer » (FR/EN) : où parier au
  guichet, règles des trois paris, prélèvement de **15 %** sur les cotes fixes,
  ticket / annulation avant le départ / paiement automatique à l'arrivée.
- Fichiers : `src/ui/help/roomHelp.ts` (`ROOM_HELP_IDS` passe à 16 salles),
  `src/ui/help/helpContent.ts` (étapes `turf-where`, `turf-bets`, `turf-edge`,
  `turf-ticket`).

### Succès

Deux succès dans le même format que les autres (`AchievementDef`), ajoutés à
`ACHIEVEMENTS` par `src/progression/turfAchievements.ts` :

| Identifiant | Nom | Condition | Icône | XP | RC |
| --- | --- | --- | --- | --- | --- |
| `ach-p50-turf-first-win` | Premier ticket gagnant | Gagner un pari au Turf (gagnant, placé ou couplé) | 🐎 | 60 | 120 |
| `ach-p50-turf-forecast` | Couplé gagnant | Remporter un couplé gagnant (désordre) | 🏁 | 110 | 250 |

Compteurs dédiés (`src/games/turf/turfCareer.ts`, clé locale
`royale-casino:v2:turf`) : `turfWins`, `turfForecastWins`, exposés dans
`careerSnapshot` et lus par `achievementContext`. À chaque règlement d'arrivée,
`recordTurfSettlement` compte les tickets gagnants puis `refreshAchievements`
débloque et notifie (testé par un vrai règlement de cycle).

### Budgets mesurés en ligne (site déployé, `window.__royalePerf.snapshot()`)

| Vue | Qualité élevée | Qualité faible |
| --- | --- | --- |
| Joueur (spawn) | 51 appels · 110 322 triangles | 11 appels · 6 205 triangles |
| Poursuite | 43 appels · 108 458 triangles (à l'arrêt) | — |
| Poursuite en course | 97 appels · 128 394 triangles | — |
| Tribunes | 41 appels · 108 274 triangles | 9 appels · 6 011 triangles |

Budgets respectés : ≤ 150 appels et ≤ 150 000 triangles en élevée, < 60 appels en
faible. La vue « tribunes » a été recadrée (plongée fixe sur la piste, cône de vue
contenu dans la salle) parce que la première version regardait la salle voisine
(219 appels / 195 632 triangles). La fiche de pari et le panneau de course sont du
DOM : aucun appel de rendu ni triangle supplémentaire.

### Vérifications

- `npm run typecheck`, `npm run test` (dont `src/games/__tests__/turfBetting.test.ts`)
  et `npm run build` : verts.
- En ligne : simple gagnant et couplé joués sur le site déployé, attente de
  l'arrivée, solde débité puis crédité ou perdu, ticket affiché, annulation avant
  départ remboursée.
