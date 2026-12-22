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
