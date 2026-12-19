# Phase 24 — Les gens du casino et la Roue de la Fortune

Objectif : peupler le casino de personnages crédibles et animés (visiteurs, joueurs, croupiers, barman, meneur) et installer une grande attraction dans le hall : la Roue de la Fortune 3D à 54 secteurs, avec RTP affiché et calculé, meneur qui annonce le résultat, mise réglable, historique et mode démo. La carrière passe en saison 3 (chapitres 21 à 30), avec une quête du jour dédiée à la roue et 8 nouveaux succès. Les 13 salles, les 10 jeux, la carrière, la Ligue et les budgets de rendu restent intacts.

## 1. Les gens du casino

### Modèles Blender (`tools/blender/p24.py`)

- **6 variantes de visiteur** exportées en GLB dans `public/models` : `visiteur_1.glb` à `visiteur_6.glb` (générées par `tools/blender/build_all.py`, partie `p24`, exécutée en CI avec `bpy==5.0.1`).
  1. Gentilhomme en costume bleu nuit, gilet doré, fedora.
  2. Femme en robe bordeaux, châle clair, chignon.
  3. Visiteur décontracté, veste verte, t-shirt clair, casquette.
  4. Femme en tailleur ivoire et jupe, cheveux longs.
  5. Homme en gilet pourpre, nœud papillon, casquette plate.
  6. Femme en tenue de soirée noire et étole dorée, chignon haut.
- **Silhouette crédible** : chaque personnage a un torse, une tête et un visage simple (crâne, visage, menton, oreilles, yeux blancs + iris, sourcils, nez, bouche, coiffure selon la variante), des bras avec manches, des **mains avec paume, quatre doigts et pouce**, des jambes et des chaussures.
- **Vêtements en plusieurs pièces** : costume/robe/tailleur/tenue de soirée avec gilet, chemise, revers, cravate ou nœud papillon, foulard, étole, boutons, mouchoir de poche, chaîne de montre, chapeaux (fedora, casquette, casquette plate).
- **Parties animables** : nœuds `Torso`, `Head`, `ArmL`, `ArmR`, `LegL`, `LegR` (un maillage fusionné par partie pour limiter les nœuds). Matériaux nommés `Suit`, `Vest`, `Skin`, `Hair`, `Shirt`, `Shoe`, `Gold`, `Hat`, `Tie` pour être teintés par palette dans le jeu (`tintCache` partagé).
- Polyvalence basse densité (plafonds de segments/bevels via `_LowPoly`), export GLB Draco commun.

### Animations dans le code (`src/three/models/Npc.ts`)

- **`stand`** — debout qui regarde : la tête tourne lentement autour du cou (le reste du corps est fusionné en maillage statique) ; utilisé pour les badauds, Léo le meneur, les croupiers, le barman et les invités.
- **`walk`** — marche : jambes et bras balancés en opposition, léger tangage, tête qui oscille ; orientation douce vers la direction de déplacement, aller-retour le long des points de passage.
- **`sit`** — joue assis : jambes repliées, buste penché ; utilisé pour les joueurs de blackjack, poker, roulette, craps, baccara et les clients du bar.
- **`drink`** — lève son verre : assis, un verre dans la main droite et le bras droit animé qui porte le verre à la bouche par intermittence (clients du bar et espace social).
- Repli procédural (géométries partagées) si un GLB manque.

### Placement (`src/three/scenes/rooms/npcDefs.ts`)

- **Hall** : 3 visiteurs qui circulent autour du tapis central (variantes 2, 3, 6), 2 badauds debout près de la roue (variantes 1 et 5), **Léo** le meneur (`hall-host`, variante 1) debout à côté de la Roue de la Fortune et tourné vers l'arrivée des visiteurs.
- **Salle des machines** : 2 visiteurs qui circulent dans les allées entre les rangées (variantes 2 et 3), sans traverser aucune machine.
- **Blackjack** : 4 joueurs assis + **3 croupiers** derrière les 3 tables.
- **Poker** : 4 joueurs assis.
- **Roulette** : 3 joueurs assis + **3 croupiers** derrière les 3 tables.
- **Craps** : 2 joueurs + **2 croupiers** derrière les 2 tables.
- **Baccara VIP** : 2 joueurs assis, 1 invité debout + **croupier** derrière la table de baccara.
- **Salle Prestige** : croupier de la roulette privée + croupier du blackjack privé.
- **Bar** : **barman** derrière le comptoir + 3 clients assis (dont 2 qui lèvent leur verre).
- **Espace social** : 2 clients assis (dont 1 qui lève son verre) + 1 invité debout.
- **Couloir** : 2 visiteurs qui marchent.
- **Règle de collision** : les chemins de marche restent dans les allées. Un test géométrique (`src/three/scenes/rooms/__tests__/phase24.test.ts`) vérifie qu'aucun tronçon de marche ne coupe une table (blackjack, poker, baccara, roulette, craps), une machine à sous, une colonne, un canapé, la réception ou la roue, et qu'aucun PNJ fixe n'est placé dans ces obstacles. Un croupier est vérifié présent derrière chaque table de blackjack, roulette, baccara et craps.

### Coût de rendu

- Les PNJ fixes (assis, debout, croupiers, barman, clients) sont regroupés par salle dans un conteneur `NpcStatic_<salle>` puis **fusionnés par matériau** dans `HallScene.finalize()` : 1 draw call par matériau pour toute la salle, et masqués quand la salle n'est pas visible.
- Les matériaux teintés sont partagés par palette (`tintCache`) ; les marcheurs gardent leurs parties animées séparées.
- Mesures runtime sur le site déployé et tableau avant/après : voir section 5.

## 2. La Roue de la Fortune

### Règle et mathématiques (`src/games/fortunewheel/fortuneWheel.ts`)

- **54 secteurs strictement équiprobables** (1 chance sur 54 chacun), gains variés :

| Multiplicateur | Nombre de secteurs | Part |
| ---: | ---: | ---: |
| ×0 | 24 | 44,44 % |
| ×0,5 | 12 | 22,22 % |
| ×1 | 6 | 11,11 % |
| ×1,5 | 5 | 9,26 % |
| ×2 | 2 | 3,70 % |
| ×3 | 2 | 3,70 % |
| ×5 | 1 | 1,85 % |
| ×8 | 1 | 1,85 % |
| ×10 | 1 | 1,85 % |
| **Total** | **54** | **100 %** |

- Somme des multiplicateurs : `24×0 + 12×0,5 + 6×1 + 5×1,5 + 2×2 + 2×3 + 5 + 8 + 10 = 52,5`.
- **RTP mathématique = 52,5 / 54 = 97,222… %**, affiché **97,22 %** dans l'interface et sur l'enseigne 3D du hall. La règle affichée détaille exactement le même calcul ; la liste `FORTUNE_SECTORS` sert au calcul du gain, au RTP et au dessin de la roue (aucune divergence possible).
- Le tirage est uniforme (`randomInt(rng, 54)`), sans pondération cachée ; le gain est `arrondi(mise × multiplicateur du secteur tiré)`.
- **RTP mesuré sur 100 000 tours** (test déterministe, graine `24_100_000`, mise fixe 10 RC) : **98,11 %** (1 000 000 RC misés, 981 100 RC retournés), soit +0,89 point par rapport au 97,22 % théorique — dans la dispersion attendue (écart-type ≈ 0,58 point, tolérance du test 1,2 point). Les 54 secteurs sont visités entre 1 771 et 1 952 fois ; 5 611 tours ont touché un multiplicateur ≥ ×5.

### Roue 3D du hall (`src/three/scenes/rooms/roomBuilders.ts`)

- Grande roue de 2,12 m de rayon, montée sur socle en marbre noir et pieds dorés, jante et anneau intérieur en laiton, moyeu doré, **pointeur en forme de flèche** au sommet.
- **Texture canvas 1024×1024** dessinée depuis `FORTUNE_SECTORS` : 54 quartiers colorés, libellés des multiplicateurs orientés vers l'extérieur, lisérés dorés, moyeu « ROYALE · 54 SECTEURS ».
- **Animation de lancer** : rotation de la roue sur l'axe Z avec décélération `easeOutQuart` sur `FORTUNE_SPIN_MS = 4600 ms`, sur 7 tours + angle d'alignement exact du secteur tiré (`targetWheelAngle`). Le pointeur tressaute légèrement au passage des secteurs en fin de course. Le résultat est décidé au départ par le moteur, l'animation s'arrête sur ce secteur, puis le timer de l'interface solde le tour (`finishSpin`) : **résultat honnête**.
- Enseigne 3D au-dessus de la roue : « ROUE DE LA FORTUNE · 54 SECTEURS · RTP 97,22 % ».
- Obstacle de collision autour du socle ; point d'interaction `hall-fortune-wheel` devant la roue.
- La roue ne coûte que quelques draw calls : le disque tournant est le seul maillage dynamique, le reste (socle, jante, enseigne, pieds) est fusionné avec le décor du hall.

### Interface (`src/ui/fortunewheel/FortuneWheelOverlay.tsx`, `src/styles/phase24.css`)

- Panneau latéral discret à droite : la roue 3D et Léo le meneur restent visibles à gauche.
- **Mise réglable** : 10, 20, 50, 100, 200 RC (boutons + pas à pas), verrouillée pendant la rotation.
- **Mode démo** : bascule dédiée, solde fictif séparé de 10 000 RC, bouton « Recharger +10 000 RC démo » ; en démo, aucun débit/crédit réel, aucune progression de carrière, aucun succès, aucune quête.
- **RTP et répartition** : ligne RTP mathématique, règle complète, 9 pastilles de répartition des 54 secteurs (ex. « 0 × 24 », « ×10 × 1 »).
- **Historique** : 20 derniers tours (numéro, secteur, multiplicateur, mise, gain net, étiquette démo), bouton Effacer, persistant dans `royale-casino:v2:fortune-wheel`.
- **Meneur** : chaque résultat déclenche une annonce bilingue de Léo (secteur, multiplicateur, gain ou perte, félicitations pour ×5 et plus).
- **Résultat** : « Secteur N · ×M · ±RC », solde réel ou démo affiché, bouton Quitter / Échap.
- En partie réelle : débit via `bank().stakeChips`, règlement via `bank().settleTableRound({ game: 'wheel', tableId: 'hall-fortune-wheel', … })`, quête du jour (`fortune-wheel-spin`), carrière (`recordFortuneWheel`) et profil (`recordGame({ game: 'fortune-wheel' … })`).

## 3. Carrière saison 3 et quête du jour

- **30 chapitres** : saison 1 (1–10), saison 2 (11–20), **saison 3 (21–30)**. Nouveaux personnages : **Léo, meneur de la Roue de la Fortune** et **Nora, hôtesse du hall**.
- Objectifs de la saison 3 : tours de machines à sous (`slotsSpins`), gains nets aux machines (`slotsNetWon`), jackpots (`jackpotsWon`), lancers de la roue (`wheelSpins`), gains nets à la roue (`wheelNetWon`), meilleur multiplicateur (`wheelBestMultiplier`), visites du casino (`casinoVisits`), salles distinctes visitées (`distinctRooms`), plus les chapitres existants.
- **Sauvegardes compatibles** : les anciennes sauvegardes sans les nouveaux champs sont complétées par défaut (0 / tableau vide) ; un joueur ayant terminé les 20 premiers chapitres reprend automatiquement au chapitre 21. Rejeu sans double récompense conservé.
- **Fréquentation** : `Game.updateRoomIndicator()` appelle `recordVisit(zone)` à chaque changement de salle ; le couloir compte comme visite mais pas comme salle distincte.
- **Quête du jour** : nouvelle entrée `fortune-wheel-5` — « Lancer 5 fois la Roue de la Fortune du hall » (clé `fortune-wheel-spin`, 5 tours, 250 RC). Le défi du jour est tiré dans le pool de 13 défis ; en démo, la quête ne progresse pas.
- Panneau Carrière mis à jour : 30 chapitres / 3 saisons, statistiques roue et fréquentation.

## 4. 8 nouveaux succès, traductions et miroir serveur

| Identifiant | Nom FR | Condition | XP | RC |
| --- | --- | --- | ---: | ---: |
| `ach-p24-wheel-first` | Premier tour de roue | 1 tour de Roue de la Fortune | 50 | 100 |
| `ach-p24-wheel-10` | Adepte de la roue | 10 tours de roue | 80 | 150 |
| `ach-p24-wheel-50` | Maître de la roue | 50 tours de roue | 150 | 350 |
| `ach-p24-wheel-wins-5` | Cinq gains sur la roue | 5 tours gagnants à la roue | 90 | 180 |
| `ach-p24-wheel-x5` | Le multiplicateur ×5 | Multiplicateur ×5 ou plus | 120 | 250 |
| `ach-p24-wheel-net-500` | Banque de la roue | 500 RC nets gagnés à la roue | 140 | 300 |
| `ach-p24-casino-100` | Pilier du Royale | 100 visites de salles | 120 | 250 |
| `ach-p24-rooms-8` | Tour du propriétaire | 8 salles distinctes visitées | 100 | 200 |

- Définitions front dans `src/progression/catalog.ts` (contexte `AchievementContext` + `achievementContext` alimenté par `careerSnapshot`), **miroir serveur** dans `server/src/progression.js` : 8 lignes `ACH_RAW`, métriques `wheelBestMultiplier`, `wheelNetWon`, `casinoVisits`, `distinctRooms`, mise à jour des statistiques dans `recordGame` (champ `multiplier` et `room`), migration des profils existants (`ensureProg` ajoute `roomsSeen`, complète les stats).
- **Traductions FR/EN** : noms et descriptions des 8 succès, règle de la roue, textes de la roue et de la quête dans `src/polish/messagesContent.ts` ; le garde-fou i18n reste vert.
- Le jeu `fortune-wheel` est normalisé dans `GAME_LABELS` / `normalizeGame`.

## 5. Performance : tableau avant / après et mesure déployée

### Mesures runtime sur le site déployé (`?perf=1`, `window.__royalePerf.snapshot()`)

| Salle | Avant Phase 24 (Phase 23) | Après Phase 24 (déployé) | Objectif |
| --- | ---: | ---: | ---: |
| Salle des machines — draw calls | 135 | **146** | < 150 |
| Salle des machines — triangles | 69 216 | **66 670** | < 150 000 |
| Salle des machines — maillages | 115 | **115** | — |
| Hall — draw calls | ~53 (spawn) | **76** | < 200 |
| Hall — triangles | ~63 316 (spawn) | **69 214** (spawn) / 65 648 (relevé salle) | — |
| Hall — maillages | 13–14 | **14** | — |

- **Salle des machines** : 146 draw calls et 66 670 triangles, soit **sous les deux plafonds** (marge de 4 draw calls). La salle contient 2 visiteurs GLB animés (marche) en plus des 12 machines. Un premier jet avec un joueur assis en plus mesurait 153 draw calls : le PNJ fixe supplémentaire a été retiré pour repasser sous 150 ; les deux marcheurs sont conservés. Le test statique Phase 22 mesure toujours 115 maillages / 8 226 triangles pour le décor + les 12 machines.
- **Hall** : 76 draw calls (budget < 200), malgré la Roue de la Fortune 3D, Léo, 2 badauds debout et 3 visiteurs qui marchent. Les PNJ fixes du hall sont fusionnés dans `NpcStatic_hall` (1 draw call par matériau).
- **Autres salles mesurées** (avec personnages) : blackjack 103 draw calls / 143 894 triangles / 46 maillages ; roulette 114 draw calls / 164 430 triangles / 62 maillages.
- Les mesures sont des relevés réels du renderer WebGL sur le build Pages (`calls`, `triangles`, `meshesInRoom`, `roomStats`), à comparer aux tests statiques de budget (`phase22.test.ts`, qui n'incluent pas `NpcSystem`).

## 6. Tests et garde-fous

- `npx tsc -b` vert, `npx eslint .` vert, `npx vite build` vert.
- **519 tests front verts / 47 fichiers** : les 499 tests existants (dont `phase20.test.ts` et `phase21.test.ts` adaptés aux 30 chapitres et aux nouveaux rôles) + **20 nouveaux tests** :
  - `src/games/fortunewheel/__tests__/phase24.test.ts` (13 tests) : 54 secteurs et somme 52,5, RTP affiché = RTP mathématique, résolution honnête et uniformité, **RTP mesuré sur 100 000 tours**, alignement 3D du secteur sous le pointeur, mode démo isolé (banque/carrière inchangées), mise 10–200, historique 20, solde insuffisant, partie réelle (débit, crédit, carrière, profil), carrière saison 3 (30 chapitres, objectifs, rôles Léo/Nora), compatibilité sauvegarde 20 → 21, fréquentation et salles distinctes, quête du jour `fortune-wheel-spin`, 8 succès et progression par contexte.
  - `src/three/scenes/rooms/__tests__/phase24.test.ts` (7 tests) : 6 variantes dans `MODEL_NAMES`, variantes utilisées, marcheurs hall + salle des machines, meneur et barman, croupier derrière chaque table, **aucune collision des chemins de marche** avec tables/machines/colonnes/canapés/roue, aucun PNJ fixe dans un obstacle, salles peuplées.
- **79 tests serveur verts** (`cd server && npm test`) : 75 existants + **4 nouveaux** (`server/test/p24.test.js`) : 8 succès uniques en miroir, métriques roue/fréquentation, migration d'un profil sans champs Phase 24, vérification du script Blender `p24.py` (6 variantes, pièces de vêtement, mains, visage, parties animables).
- CI GitHub Actions (`deploy.yml`) : typecheck, tests front, tests serveur, installation `bpy==5.0.1`, **génération des 6 GLB `visiteur_*.glb`**, build Vite et déploiement Pages tous verts (run **#312**, commit `cd1bfdd`).

## 7. Vérification réelle sur le site déployé

- URL vérifiée : https://aless-m28.github.io/Gamble/?perf=1&p24=1 (Pages run #312 sur le commit `cd1bfdd`).
- **Roue de la Fortune jouée plusieurs fois** : 4 tours réels à 20 RC — secteur 33 ×0 (−20 RC), secteur 22 ×0 (−20 RC), secteur 38 ×2 (+20 RC), secteur 34 ×1,5 (+10 RC) — puis 1 tour en mode démo — secteur 53 ×10 (+180 RC, solde démo 10 000 → 10 180 RC, solde réel inchangé). L'historique affiche bien 5 entrées (dont l'entrée marquée DEMO), le meneur Léo annonce chaque résultat, le RTP affiché est « 97.22% — 52.5 / 54 sectors » et la répartition des secteurs est visible. L'état « The wheel is spinning… » avec bouton désactivé et roue en rotation a été capturé pendant un lancer.
- **Personnages vérifiés** : visiteurs et Léo autour de la roue dans le hall, visiteurs dans la salle des machines, joueurs assis et croupiers derrière les tables de blackjack et de roulette.
- **Mesures `?perf=1`** : salle des machines 146 draw calls / 66 670 triangles / 115 maillages ; hall 76 draw calls / 69 214 triangles / 14 maillages ; aucun dépassement des budgets.
- **Aucune erreur console** (`console.error`, `pageerror`) pendant l'ouverture de la roue, les tours réels, le mode démo, les captures et les changements de salle.

## 8. Captures

Dans `shots/` (dossier ignoré par git) : `p24-visiteurs-hall.png` (visiteurs + roue dans le hall), `p24-roue-ouverte.png`, `p24-roue-tourne.png` (roue en rotation, bouton désactivé), `p24-roue-resultat.png`, `p24-roue-demo.png`, `p24-slots.png` (visiteur dans la salle des machines, 146 draw calls), `p24-croupiers-blackjack.png`, `p24-croupiers-roulette.png`.

## 9. Limites et non vérifié

- La VM de test utilise un WebGL logiciel (~2–3 FPS, qualité Auto « Faible ») : la fluidité réelle sur GPU (cible 60 FPS) n'a pas pu être mesurée ; les draw calls, triangles, maillages et l'absence d'erreur console ont été vérifiés.
- Le rendu Blender n'est pas installé localement (`bpy` absent de la VM) : les 6 GLB `visiteur_*.glb` ont été générés et validés par la CI GitHub Actions ; le site déployé les charge (personnages visibles avec les tenues détaillées).
- Le test humain a été fait avec la langue du navigateur en anglais (interface EN) ; les traductions FR sont couvertes par les tests unitaires et le garde-fou i18n.
- La marge de draw calls de la salle des machines est de 4 (146 / 150) : toute nouvelle pièce de décor ou tout PNJ fixe supplémentaire dans cette salle devra être fusionné ou retiré pour rester sous le plafond.
- Les captures sont livrées dans le dossier de travail, pas versionnées dans le dépôt.
