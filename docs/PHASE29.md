# Phase 29 — Le Grand Soir

## 1. 16e salle : Le Lagon

- `src/data/rooms.ts` : `lagoon` (« Le Lagon »), bornes X 68–84, Z 3–22, porte sud x = 76, arrivée (76 ; 5,5), carte, brume bleu-vert.
- `src/three/scenes/rooms/lagoonDecor.ts` : bassin central animé (`lagoon-water`, émissif pulsé + vaguelette), rebords, quatre transats, bar à cocktails (comptoir, quatre tabourets, six luminaires colorés) et trois palmiers stylisés. Une seule palette (`ROOM_ART.lagoon`, bleu-vert, lumière basse), 2 lumières comme les autres salles, pas de nouvelle lumière.
- `npcDefs.ts` : barman + 4 visiteurs dans le Lagon ; `shell.ts` : enseigne « LE LAGON » ; `roomBuilders.ts` : `buildLagoonRoom`. Téléportation par le plan du casino (le Lagon est une salle normale, non verrouillée).

## 2. Deux nouveaux jeux de table

- **Pai Gow poker** (`src/games/phase29/paiGow.ts`) : jeu de 53 cartes (52 + joker), 7 cartes par camp, partage 5 (haute) / 2 (basse), joker = n'importe quelle carte, règle de la maison (basse maximisée puis haute), égalité = banque, commission 5 % (gain 0,95:1), limites 10–2 000 RC. UI `PaiGowGame` : mise, débit/crédit RC via `bankStake`/`bankCredit`, croupier pas à pas en 4 étapes, aide en direct.
- **Baccarat Chemin de fer** (`src/games/phase29/cheminDeFer.ts`) : sabot de 8 jeux (416 cartes), banque tournant entre 4 sièges à chaque coup, mise Banque (0,95:1, commission 5 %) ou Ponte (1:1), égalité rendue, table de tirage du baccara réutilisée. UI `CheminDeFerGame` : sabots/coups/banque affichés, croupier pas à pas en 4 étapes, aide en direct, débit/crédit RC.
- Les deux jeux sont dans le hub « Casino vivant · Phase 19 » (section Phase 29), avec cartes réelles et limites.

### RTP mesurés (simulation déterministe, 100 000 donnes/coups, tests `phase29.test.ts`)

| Jeu | Mise / règle | RTP mesuré |
| --- | --- | --- |
| Pai Gow poker | règle maison des deux côtés, commission 5 %, égalités banque | **97,95 %** (34 400 V / 34 727 D / 30 873 N) |
| Chemin de fer — Ponte | 1:1, égalité rendue, sabot 416, banque tournante | **98,68 %** |
| Chemin de fer — Banque | 0,95:1, égalité rendue | **99,13 %** |

## 3. LE GRAND SOIR (20 h – 23 h, heure locale)

- `src/games/phase29/grandSoir.ts` : plage 20 h ≤ heure < 23 h, horloge forcée pour la démo et les tests (`?p29=21` dans l'URL ou `setDemoHour(21)`), `tournamentPrizeMultiplier()` (×2), `jackpotSpeed()` (×2), `grandSoirMood()` (guirlandes, densité musicale 1,6), 5 IA fortes de la table d'exhibition.
- Branchements : `tournaments.ts` `prizeForRank` ×2 pendant l'événement ; `resolveSpin.ts` contribution jackpot ×2 ; `HallScene.setGrandSoir` ajoute 26 ampoules colorées en guirlandes dans le couloir et le hall, visibles seulement pendant l'événement ; `Game` met à jour l'état chaque seconde ; `GrandSoirBanner` affiche le bandeau (actif ou prochain rendez-vous) ; `?p29=21` active l'événement en mode démo.
- Table d'exhibition : les 5 IA fortes sont définies (`GRAND_SOIR_EXHIBITION_BOTS`) et annoncées par le bandeau ; la table 6-max existante reste le support jouable. Non vérifié : que la table 6-max utilise effectivement ces 5 profils renforcés (branchement UI non fait).

## 4. Carrière saison 4, succès, décorations

- `career.ts` : chapitres **51 à 60** (Le Lagon, Pai Gow ×2, Chemin de fer ×2, Grand Soir ×2, table d'exhibition ×2), nouveaux compteurs `paiGowPlays`, `paiGowWins`, `cheminPlays`, `cheminWins`, `grandSoirNights`, `exhibitionPlays`, `lagoonVisits`, récompenses 1 200 à 3 000 RC.
- `progression/catalog.ts` : **10 nouveaux succès** `ach-p29-*` (Lagon, Pai Gow, Chemin de fer, Grand Soir, exhibition, séries de 5 gains).
- `decorations.ts` : **4 décorations du Belvédère** (Tapis Velours, Lustre Horizon, Tableau Ville de Nuit, Cyprès du Belvédère) ; total **20 décorations**, 5 par catégorie.

## 5. Passe de fluidité

- Chargement : toutes les salles sont construites dans la même image, sans attente de frame entre la création de l'assembleur et `finalize()` ; la pré-compilation des variantes de shaders est différée de 600 ms après l'entrée en jeu.
- Mode faible : les PNJ statiques, la foule mobile, les guirlandes et la coque du couloir (quand on est dans une salle) ne sont pas rendus.
- **Mesures sur le site déployé (`?perf=1&p29=21`, VM WebGL logiciel, qualité « Faible (auto) »)** :

| Indicateur | Phase 28 | Phase 29 |
| --- | --- | --- |
| Construction de la scène (`buildTotalMs`) | 2 529 ms | **631 ms** |
| Coque / salles / finitions | 44 / 474 / 92 ms | 45 / 489 / 95 ms |
| Salle la plus lente | slots 178 ms | slots 146 ms |
| DOMContentLoaded / load | 290 / 291 ms | 269 / 270 ms |
| Draw calls hall, mode faible | 90 | **56** (objectif < 60 atteint) |
| Triangles hall, mode faible | 74 038 | 14 406 |
| Draw calls Lagon | — | 52 (29 240 triangles ; budget 150 / 150 000 respecté) |
| Mémoire sur 11 changements de salle (hall ↔ Lagon) | 135–138 Mo | 138–140 Mo (stable) |
| Préparation bloquante au changement de salle | 0,1–0,4 ms | 0–0,2 ms |

## 6. Tests et build

- `src/games/__tests__/phase29.test.ts` : 9 tests (Pai Gow, joker, RTP 100 000, Chemin de fer 416 + RTP 100 000, Grand Soir + horloge forcée, Lagon, carrière 51–60, 10 succès, décorations).
- `server/test/p29.test.js` : 1 test serveur (présence des 6 lots).
- Total : **599 tests front / 54 fichiers**, **90 tests serveur**, `tsc`, `eslint`, `vite build` verts.
- Poids : JS initial **1 862 156 o** (gzip `gzip -c` **539 023 o**), CSS **228 214 o** (gzip **44 991 o**). Avant Phase 29 : JS 1 846 883 o (gzip 534 678 o), CSS 227 024 o (gzip 44 721 o).

## Vérification déployée (20 décembre 2026, site en ligne)

- **Bandeau du Grand Soir** : actif avec `?p29=21` (« LE GRAND SOIR · 20 h – 23 h · lots doublés, jackpot ×2, table d’exhibition Hold’em »), lu dans le DOM et visible dans les captures ; sans horloge forcée à 07 h 27 il annonçait le prochain rendez-vous.
- **Hall en soirée** : salle `hall`, 42 draw calls après téléportation en mode faible, bandeau affiché ; capture `p29-grand-soir-hall.png`.
- **Le Lagon** : téléportation par le plan du casino, salle `lagoon`, 52 draw calls / 29 240 triangles, préparation 0–0,2 ms ; captures `p29-lagoon.png`, `p29-lagoon-soir.png`.
- **Pai Gow** : sur le site déployé, un partage complet généré depuis l'interface : mise de 10 RC débitée (solde 9 912 → 9 902 RC), croupier étape 2/4 « Partage maison », main haute et main basse affichées, résultat « Perdu : -10 RC ». Capture `p29-paigow.png`.
- **Chemin de fer** : un coup joué depuis l'interface : mise de 10 RC débitée (solde 9 902 → 9 892 RC), sabot 410 cartes après le coup, banque actuelle « Comtesse Vera », croupier étape 2/4, résultat « Perdu : -10 RC ». Capture `p29-chemin-de-fer.png`.
- **Mobile 390×844** : aucune barre horizontale (`scrollWidth = 390`), bandeau lisible ; captures `p29-mobile-390.png`, `p29-mobile-banner.png`.
- **Bandeau plein écran** : capture `p29-grand-soir-banner.png`. Total : **8 captures `shots/p29-*`**.

Non vérifié dans cet environnement :

- Son à l'oreille (musique plus dense du Grand Soir non écoutée) et réglages de volume.
- Foule et acquiescements en mouvement, animation visuelle du bassin et variation de lumière jugées en mouvement : une image fixe ne le montre pas.
- FPS réels : VM en WebGL logiciel (2–3 FPS, non représentatif).
- Table d'exhibition : les 5 IA fortes sont définies et testées, mais la table 6-max existante n'a pas été modifiée pour les utiliser ; débit/crédit RC vérifié seulement sur un coup perdant de chaque jeu (pas de gain ni de jackpot ×2 en conditions réelles).
