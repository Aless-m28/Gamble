# Phase 33 — Refonte graphique des 11 salles restantes et allègement du premier écran

**Monnaie virtuelle uniquement** : tous les Royal Chips sont virtuels et offerts (aucun dépôt, aucun retrait, aucun achat réel). Cette phase ne change aucun moteur de jeu, aucune règle, aucun solde ni aucune sauvegarde : elle refait le décor 3D des salles qui n’avaient pas encore été refaites, corrige les défauts visuels constatés, ajoute des modèles Blender dédiés et découpe le bundle JavaScript pour alléger le premier écran.

## 1. Ce qui a changé

### 1.1 Nouveaux modèles Blender (`tools/blender/p33.py`)

Neuf modèles générés avec courbes, profils tournés (`lathe`), chanfreins, moulures et matériaux PBR (`normal`/rugosité/métal), exportés en GLB Draco par `build_all.py` (partie `p33`, incluse par défaut) et déclarés dans `MODEL_NAMES` :

| Modèle | Triangles | Poids GLB | Usage |
| --- | ---: | ---: | --- |
| `p33_lustre` | 17 992 | 298,2 Ko | Lustres à deux étages, cordons de cristaux, bras en S, bougies |
| `p33_colonne` | 4 532 | 41,0 Ko | Colonnes cannelées à chapiteau corinthien et base moulurée |
| `p33_palmier` | 8 982 | 201,5 Ko | Palmiers en bac de marbre, feuilles courbes nervurées |
| `p33_lanterne` | 2 376 | 36,0 Ko | Lanternes suspendues en fer forgé et verre |
| `p33_fauteuil` | 2 304 | 21,8 Ko | Fauteuils de velours à dossier galbé et accoudoirs |
| `p33_chaise` | 1 896 | 16,7 Ko | Chaises à dossier coussiné et pieds fuselés |
| `p33_banquette` | 1 868 | 24,9 Ko | Banquettes capitonnées à dossier arqué |
| `p33_applique` | 1 072 | 14,7 Ko | Appliques murales à bras et coupelle |
| `p33_cadre` | 860 | 13,6 Ko | Cadres dorés à moulures et passe-partout |

Chaque modèle a un repli procédural détaillé dans `src/three/scenes/rooms/p33Decor.ts` (utilisé par les tests et si le GLB n’est pas encore chargé). Un défaut de génération Blender a été corrigé : les bras des lustres recevaient un flottant au lieu d’un entier (`range()`), ce qui faisait échouer l’étape CI « Générer les modèles 3D » ; les 9 GLB sont désormais générés en CI et servis en HTTP 200.

### 1.2 Décors des 11 salles (`p33Decor.ts`, appelé par `buildRoom`)

- **Ornements communs** : colonnes, lustres, appliques, cadres dorés (atlas Art déco), fauteuils, banquettes, chaises, lanternes, palmiers, rideaux de velours à plis, médaillons de sol et couronne de corniche dorée, avec palettes par salle (marbre, velours, laiton). Tous les ajouts sont marqués « détail » (`p32LowHide`) : en qualité faible, `HallScene` les masque pour rester sous 60 draw calls.
- **Salles servies** : Astral (4 colonnes, 2 lustres, palmiers, cadres, banquettes), Taverne (colonnes, lanternes, cadres, banquette, couronne), Prestige (colonnes, lustres, fauteuils, banquettes, cadres, rideaux), Cabaret d’Or (colonnes, lustres, fauteuils, banquettes, cadres, rideaux de scène), Belvédère (2 grandes colonnes p33, luminaire et colonnes d’origine conservés), Lagon (lanternes, banquettes, fauteuils, palmiers, bar à cocktails complété d’étagères, miroir métallique et bouteilles), Tournois, VIP, Social, Roulette (4 colonnes p33, tapis et cadres p32), Craps (colonnes, cadres, banquettes, palmiers).
- **Sols** : les sols de marbre des salles utilisent un clone mat (`roughness 0,92`, sans `roughnessMap`, `clearcoat 0`, `metalness 0,05`, `envMapIntensity 0,25`) : suppression du voile rose/blanc brillant constaté sur Prestige et Cabaret.
- **Enseignes** : `roomSign` oriente désormais l’enseigne vers la salle quand elle est posée sur le mur sud (`sz > (minZ+maxZ)/2`) — corrige les enseignes invisibles du Bar, du Social et du Lagon.
- **Lagon** : le miroir du bar n’utilise plus le matériau `glass` à transmission (qui déclenchait un second rendu complet de la scène : **258 → 138 draw calls**) ; le bassin utilise une texture de caustiques bleu-vert non éclairée (fini le rendu blanc rosé), les transats sont décalés sur les côtés pour dégager l’allée centrale et la vue sur le bassin, et le PNJ assis est replacé sur un transat.
- **Prestige** : anciens ornements simples retirés (remplacés par les modèles p33), lumières réduites de 56 à 38 et intensité 4,6 → 3,0 ; collisions de base conservées.
- **Belvédère** : deux grandes colonnes p33 ajoutées ; matériaux de la baie vitrée et du luminaire mutualisés avec ceux de la salle pour passer sous 150 draw calls.
- **Roulette** : 4 colonnes p33, sans les ornements redondants ni les deux palmiers d’entrée p32, pour passer sous 150 draw calls.

### 1.3 Allègement du premier écran

- `App.tsx` charge le moteur par **import dynamique** (`import('../game/Game')`) et passe en `React.lazy` : `SlotGame`, `TableGame`, `BankPanel`, `P29TableOverlay`, `CreditsModal`, `MapModal`, `OnlineLobby`, `OnlineTable`, `PauseMenu`, `PerfOverlay`, `Phase4Modal`, `HelpOverlay`.
- Three.js se retrouve dans des morceaux séparés (`three.core`, `three.module`, `Game`) ; aucune sauvegarde, clé `royale-casino:v2:*`, la Banque Royale ou le mode démo n’est modifié.
- **JS initial** : 1 933,82 kB (gzip **566,11 kB**) → **803,84 kB** (gzip **254,63 kB** selon Vite ; 803 831 o / 251 326 o gzip -9 mesurés sur le fichier déployé), soit **−58,4 % brut et −55,0 % gzip**. CSS inchangé : 244,67 kB (gzip 48,87 kB).
- Morceaux différés principaux : `three.core` 64,58 kB gzip, `three.module` 83,84 kB gzip, `Game` 78,14 kB gzip, `SlotGame` 18,79 kB gzip, `TableGame` 16,56 kB gzip, `BankPanel` 1,91 kB gzip, `P29TablesGame` 4,70 kB gzip.

## 2. Budgets et mesures

### 2.1 Budgets par salle

Relevés du test `phase22.test.ts` (repli procédural) : toutes les salles restent sous **55 maillages, 55 matériaux, 50 000 triangles et 2 lumières** de décor. Mesures runtime sur le site déployé en qualité **Élevée** (`?perf=1`, ligne de salle de l’overlay) et relevé du décor local avec GLB chargés (`visualStats`) :

| Salle | Draw calls (déployé, Élevée) | Triangles rendus (overlay) | Triangles décor salle | Maillages décor | Matériaux décor |
| --- | ---: | ---: | ---: | ---: | ---: |
| Astral | 81 | 173 763 | 119 594 | 61 | 52 |
| Taverne | 75 | 109 725 | 99 930 | 60 | 55 |
| Prestige | 103 | 228 147 | 129 550 | 56 | 54 |
| Cabaret d’Or | 148 | 178 799 | 106 466 | 62 | 48 |
| Belvédère | 149 | 146 021 | 74 826 | 71 | 62 |
| Lagon | 138 | 138 573 | 94 618 | 81 | 81 |
| Tournois | 83 | 208 557 | 124 094 | 38 | 38 |
| VIP | 123 | 226 873 | 122 982 | 60 | 60 |
| Social | 116 | 217 401 | 149 112 | 74 | 74 |
| Roulette | 149 | 210 715 | 112 720 | 86 | 55 |
| Craps | 148 | 232 661 | 142 998 | 74 | 82 |

Toutes les salles sont **≤ 150 draw calls** (total rendu, coque et PNJ compris) et **≤ 150 000 triangles de décor** par salle ; les triangles rendus de l’overlay incluent en plus la coque du casino (48 360 triangles, 44 maillages) et les PNJ animés. En qualité faible, les ornements p33 sont masqués (`p32LowHide`) et le spawn du hall reste sous 60 draw calls (28 draw calls / 55 694 triangles relevés au spawn lors de la vérification ; ligne de salle `hall` en Élevée : 335 calls / 497 329 triangles / 60 maillages — la ligne `hall` cumule la coque, la roue et les PNJ).

### 2.2 Construction et changement de salle

Overlay déployé : **DOM 334 ms**, **scène 1 702 ms** (< 2 s ; coque 84 ms, salles 1 543 ms, plus lente : machines à sous 206 ms, final 73 ms), **passage de salle 0,10 ms bloquant** (0 ms de préparation dédiée, fondu 380 ms). Aucun gel observé en passant d’une salle à l’autre.

### 2.3 Tests et build

- `npm run typecheck` : vert.
- `npm test` : **57 fichiers, 614 tests verts** (611 existants + 3 nouveaux `phase33.test.ts` : catalogue des 9 modèles p33, marquage « détail » dans les 11 salles, absence d’import statique du moteur/des jeux dans `App.tsx`) ; **92 tests serveur** verts en CI.
- `npm run build` : vert (JS initial 803,84 kB / gzip 254,63 kB ; CSS 244,67 kB / gzip 48,87 kB).
- Workflow `deploy.yml` : voir section 3.

## 3. Vérification sur le site déployé

- Commits : `b2130ae` (lot 1 : modèles p33, décors, découpage du bundle — étape Blender en échec), `dda21ff` (génération Blender p33 corrigée, plafond de draw calls du Lagon, bassin bleu-vert), `561b4a2` (allègements Roulette/Belvédère, tests Phase 33), `4ba980e` `c3d337d` (Belvédère sous 150 draw calls) et `80c4208` (mutualisation des abat-jour de suspensions, documentation, README et captures), puis correction des chiffres de la documentation. Workflows `deploy.yml` verts, vérifiés après déploiement.
- Workflow `deploy.yml` **succès** pour `dda21ff` (run 50700530485), `561b4a2` (run 50703862107) `c3d337d` (run 50705756770) et `80c4208` (run 50706812099) : typecheck, 614 tests front, tests serveur, génération des 9 GLB p33, build et déploiement Pages. Vérification finale sur `80c4208` : Roulette **149 draw calls** / 210 715 triangles rendus ; Craps **148 draw calls** / 232 661 triangles rendus.
- **Premier écran** : l’accueil déployé s’affiche avec le titre, le bouton **JOUER** doré et le panneau « Le Salon · Progression & services » complet (capture `shots/refonte-p33-accueil.png`) ; le clic sur **JOUER** charge le moteur différé et entre dans le hall ; la **Banque Royale** s’ouvre depuis l’accueil (capture `shots/refonte-p33-banque.png`).
- **Les 11 salles** parcourues une par une via le plan du casino sur le déployé en qualité Élevée, avec capture et relevé de l’overlay : `shots/refonte-p33-astral.png`, `taverne`, `prestige`, `cabaret`, `belvedere`, `lagoon`, `tournaments`, `vip`, `social`, `roulette`, `craps`. Les enseignes sont lisibles, les sols ne sont plus voilés, le bassin du Lagon est bleu-vert et dégagé, les colonnes, lustres, cadres, appliques et fauteuils p33 sont visibles.
- **Qualité Ultra** : testée sur le déployé (Belvédère) — rendu correct, pas d’écran noir ni d’artefact, overlay « PERF · Ultra » actif (capture `shots/refonte-p33-ultra.png`).
- **Mobile 390 × 844** : Taverne affichée en 390 × 844 sans débordement horizontal ; bandeau Grand Soir, badge jour/nuit et barre de session tiennent dans l’écran (capture `shots/refonte-p33-mobile.png`).
- **Qualité faible** : les ornements p33 sont masqués ; hall au spawn sous 60 draw calls.

## 4. Captures

Dossier `shots/` (ajouté au commit de documentation comme pour les phases précédentes) :

- `refonte-p33-accueil.png`, `refonte-p33-banque.png` — accueil et Banque Royale sur le déployé.
- `refonte-p33-astral.png`, `refonte-p33-taverne.png`, `refonte-p33-prestige.png`, `refonte-p33-cabaret.png`, `refonte-p33-belvedere.png`, `refonte-p33-lagoon.png`, `refonte-p33-tournaments.png`, `refonte-p33-vip.png`, `refonte-p33-social.png`, `refonte-p33-roulette.png`, `refonte-p33-craps.png` — les 11 salles refaites sur le déployé en qualité Élevée.
- `refonte-p33-ultra.png` — qualité Ultra sur le déployé.
- `refonte-p33-mobile.png` — écran 390 × 844 (Taverne).

## 5. Limites et non vérifié

- **FPS réels** : non mesurés sur GPU réel ; la VM de test en WebGL logiciel donne 0,7–1,5 FPS en Élevée/Ultra, non représentatif. Aucun gain de FPS n’est annoncé.
- **Son à l’oreille** : non testé (audio inchangé).
- **Téléphone réel** : non testé sur appareil physique ; seul le viewport 390 × 844 est vérifié (les contrôles tactiles ne s’affichent pas avec un pointeur souris).
- **Triangles rendus** : l’overlay inclut la coque (48 360 triangles) et les PNJ animés ; le budget de 150 000 triangles est vérifié sur le décor de chaque salle (tableau 2.1). Les lignes `hall` de l’overlay (335 calls / 497 329 triangles) cumulent coque, roue et PNJ.
- **Parcours de jeu** : la Banque et le premier clic sur Jouer sont vérifiés sur le déployé ; les parties de machine à sous et de table n’ont pas été rejouées intégralement sur le déployé pendant cette phase (logique inchangée, 614 tests verts).
- **Ultra** : vérifiée sur une salle (Belvédère) ; les 10 autres salles n’ont pas été parcourues en Ultra.
