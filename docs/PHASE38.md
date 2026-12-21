# Phase 38 — Immersion des salles : son, shaders, plans, bar et piscine

Résumé chiffré de la phase 38 (site déployé : https://aless-m28.github.io/Gamble/).

## 1. Ambiance sonore dans les 18 salles

- **6 thèmes ajoutés** dans `src/audio/settings.ts` : `prestige` (Prestige), `cabaret` (Cabaret), `lagoon` (Lagon), `belvedere` (Belvédère), `studio` (Studio), `encheres` (Enchères) — **19 thèmes distincts** pour le hall et les 18 salles (chaque salle a sa musique, aucune n’est muette ni dupliquée ; test `audio.test.ts` : thème non vide pour chaque `AMBIENCE_ROOMS`, repli hall).
- **Volumes par défaut** : `master 0,6 · music 0,35 · effects 0,6 · ambience 0,45` (tous dans `[0, 1]`, testés). Sliders du panneau pause vérifiés à l’écran : 60 / 35 / 60 %.
- **Déblocage audio** : `AudioEngine.unlock()` (premier clic ou touche réelle) crée le contexte et **relance l’ambiance mémorisée** de la salle courante ; un clic DOM synthétique ne débloque pas le contexte (politique navigateur), un vrai geste oui.
- **Sons d’ambiance et d’action** : nouveaux SFX `step`, `chipPush`, `potCollect`, `stool`, `orderDrink`, `splash`, `relaxChime` ; `stepSurfaceFor(room)` choisit le timbre des pas selon le sol (bois au bar et à la taverne, eau au Lagon, marbre/moquette ailleurs).
- **Accroches dans `Game.ts`** : pas tous les 1,75 m, poussée de jetons et ramassage du pot au poker (`totalPot`), règlement blackjack (`settled` → `potCollect`), atterrissage des dés au craps (`diceLand`), verre commandé au bar (`orderDrink` + `nodDealers('win')`), détente dans le bassin (`relaxChime`).
- **Mesuré sur le déployé** (sonde `AudioContext` / `createOscillator` / `createBufferSource`) : avant tout geste `ctx 0, osc 0, buf 0` ; après le clic réel sur `Jouer` : `ctx 1, osc 8 (démarrés 8), buf 6` ; après voyage vers Le Lagon : `osc 21, buf 11` (nouvelle ambiance de salle) ; entrée dans le bassin puis détente : `osc 91 → 103, buf 28 → 30` (éclaboussure + carillon de détente) ; bar (commander, discuter, se lever) : nœuds supplémentaires à chaque action.

## 2. Rendu plus réaliste par shaders (qualité faible inchangée)

- **Poussière et étincelles** (`src/three/scenes/rooms/roomAtmosphere.ts`) : `THREE.Points` + `ShaderMaterial` (un seul appel par salle), dérive lente, scintillement, teinte or du casino + accent de la salle ; `uTime` avancé dans `HallScene.update` ; **masqué en qualité faible** (aucun surcoût sur la version d’origine). **60 points** en qualité élevée au Lagon comme à la Salle des Dés (déployé).
- **Eau du Lagon** : surface en `ShaderMaterial` avec caustiques animées (réseau de lignes claires qui glissent, teinte bleu-vert, transparence), au lieu du matériau plat ; visible en faible et en élevé.
- **Bar** : pompes à bière en laiton, verres en cristal sur les étagères, seau à champagne, **cocktail et deux verres posés devant le tabouret central** (visibles quand on est assis), shaker et bouteilles.
- **Bassin** : échelle dorée à deux montants sur le bord sud (visible dans l’axe de la caméra quand on est dans l’eau).
- **Perfs relevées sur le déployé (overlay `?perf=1`)** : Le Lagon qualité élevée **149 draw calls / 158 391 triangles / 60 points** ; Salle des Dés qualité élevée **145 / 228 169 / 60** (sous 150 appels ; la Salle des Dés dépassait déjà 150 000 triangles avant la phase, non aggravée par le shader : 1 appel de 60 points). Qualité faible : ~3 i/s sur la VM sans GPU, compteurs inchangés par les shaders (points masqués).
- **Budgets des tests `phase22.test.ts` conservés** (≤ 3 lumières, ≤ 55 maillages, ≤ 50 000 triangles de décor, ≤ 55 matériaux par salle) : verts.

## 3. Plans des salles retravaillés

- **Salle des Dés (craps)** : colonnes du fond reculées contre le mur (`z = minZ + 2,0`, soit −25 au lieu de −22) ; fauteuils déplacés dans les **coins de l’entrée** (`z = maxZ − 2,0`, −7,0), hors des allées ; **banquettes du milieu supprimées** (elles coupaient les allées latérales entre la table n°1 et la borne Sic Bo).
- **Bar Le Royale** : table basse rapprochée du canapé (`tableX = bx − 12,2`) pour dégager le passage ; PNJ `bar-sitter-3` replacé à `[24,2 ; 7,2]`.
- **Test BFS des 18 salles** (`src/three/scenes/rooms/__tests__/phase38.test.ts`, grille 0,25 m, rayon joueur 0,38 m, mêmes règles que le jeu) : **0 zone isolée** dans les 18 salles, 11 micro-coins ≤ 40 cases, **tous les spawns, portes et points d’interaction atteignables à pied**. Pour la Salle des Dés : **1 898 cellules libres, 1 898 atteignables, 0 isolée** (avant : 1 618 libres, 1 208 atteignables, **410 isolées** derrière la table n°2 et dans les allées coupées) — plan avant/après : `shots/p38-plan-craps.png`.
- **Interactions** : `InteractionSystem.findInteractable` élargit le cône pour les sièges de bar et l’entrée du bassin (`minDot − 0,16`, bonus `+0,35`) car le cône standard (`PLAYER.interactAngle = cos 0,5 ≈ 0,878`) est étroit ; test unitaire ajouté (le comptoir ne masque plus le tabouret quand on est assis devant).
- **Vérifié à pied sur le déployé** : Salle des Dés, allée ouest parcourue du spawn jusqu’au fond (arrêt sur la colonne au fond, ~18,6 m) puis prompt `Jouer à « Table de craps n°2 »` atteint côté sud ; table 3D craps ouverte (`Échap` referme sans pause).

## 4. S’asseoir au bar et entrer dans la piscine du Lagon

- **État et actions** (`src/game/store.ts`) : `seat`, `seatSpot`, `poolRelax`, `barDrinks`, `seatMessage` ; actions `sitAtBar(spot)`, `enterPool()`, `leaveSeat(silent?)`, `orderDrink()`, `talkToBarman()`, `togglePoolRelax()`.
- **Bar** : prompt `E 🍸 S’asseoir au bar (tabouret central)` (3 tabourets, anchors à `x 33,15 ; y 1,4` ; `seatBar` 0 / 1 / 2). Une fois assis : caméra à hauteur du comptoir (`x 33,2`, `y 1,3 + respiration`, `z 9,2 | 12 | 14,8` selon le tabouret, lacet −π/2, tangage −0,09, fov 64), pointeur déverrouillé, overlay `SeatOverlay` : **`Commander un verre · 25 RC`** (`DRINK_PRICE = 25`), `Discuter avec le barman` (répliques `BAR_LINES`), `Se lever · Échap`. Paiement refusé si solde < 25 RC (testé). Chaque verre : solde −25 RC, ambiance +1, message du barman, son `orderDrink`, hochement des croupiers. `Se lever` (ou Échap) rend la caméra au joueur à `(32,5 ; z ; −π/2)`, reverrouille le pointeur, le prompt revient.
- **Lagon** : prompt `E 🏊 Entrer dans le bassin du Lagon` atteint depuis le spawn `(76 ; 5,5 ; π)` après ~3,3 m de marche vers le sud ; une fois dedans : caméra dans l’eau à `(75,6 + dérive ; 1,0 + flottement ; 12,6)`, lacet π (± 0,05), tangage −0,05, fov 64, regard vers le panneau LE LAGON, les transats, le bar à cocktails et les clients ; overlay `Se détendre · respiration lente` / `Sortir du bassin · Échap`. `Se détendre` : tangage +0,14, fov 72, léger roulis, meta « Détente · respiration lente », message « Vous fermez les yeux : respiration lente, l’eau clapote doucement. », bouton `Rouvrir les yeux`, carillon `relaxChime`. `Sortir du bassin` (ou Échap) repose le joueur à `(76 ; 8,45 ; 0)`.
- **Libérations** : voyage rapide, réinitialisation de sauvegarde ou téléportation libèrent le siège (`leaveSeat(true)`) ; `TouchControls` masqués pendant la séance ; overlay placé au-dessus de la barre de session (`phase38.css`, `bottom 4.2rem`).
- **Vérifié au clic souris réel sur le build final** (`index-CcQ0FVYP.js`, commit `2905480`) :
  - Bar : prompt → `E` → overlay « 🍸 Bar Le Royale · tabouret central — Ambiance +0 · solde 5 056 152 RC » (pointeur déverrouillé, overlay `top 425,8 / bottom 591,8` pour une fenêtre de 659 px : au-dessus de la barre de session) → clic `Commander un verre · 25 RC` → « Ambiance +1 · solde 5 056 127 RC », message « Le barman sert votre verre : ambiance +1 (1 verre commandé). » → `Discuter avec le barman` → « Le barman : “Belle soirée au Royale. Les tables paient bien, dit-on.” » → `Se lever` → overlay fermé, pointeur reverrouillé, prompt de nouveau affiché.
  - Lagon : voyage rapide → marche 3,3 m → prompt `E 🏊 Entrer dans le bassin du Lagon` → `E` → overlay « 🏊 Le Lagon · bassin — Installé dans l’eau », pointeur déverrouillé → clic `Se détendre · respiration lente` → meta « Détente · respiration lente », message « Vous fermez les yeux : respiration lente, l’eau clapote doucement. », bouton `Rouvrir les yeux` → `Sortir du bassin` → overlay fermé, pointeur reverrouillé, debout dans Le Lagon.

## 5. Tests, build, déploiement

- **15 nouveaux tests** : `src/three/scenes/rooms/__tests__/phase38.test.ts` 6 (BFS 18 salles : spawn, porte et interactions atteignables, zones isolées, circulation de la Salle des Dés, cibles d’interaction bar/bassin élargies, comptoir vs tabouret) ; `src/game/__tests__/phase38.test.ts` 6 (siège bar, verre −25 RC, solde insuffisant, discussion, détente, sortie/libération) ; `src/audio/__tests__/audio.test.ts` 13 au total (+3 : thèmes des 18 salles, repli hall, défauts dans `[0, 1]`).
- `npm test` : **64 fichiers, 697 tests front** (682 en phase 37 + 15) ; **93 tests serveur** ; `tsc` et `npm run build` verts ; `deploy.yml` vert (run `2905480`).
- Build final déployé (commit `2905480`) : JS `assets/index-CcQ0FVYP.js` 734 969 o (**225 689 o gzip -9**, +1 922 o gzip vs phase 37) ; CSS `assets/index-BBQns62s.css` 267 900 o (**52 696 o gzip -9**).
- Sauvegardes `royale-casino:v2:*`, Banque Royale, mode démo, 18 salles, jeux, correctif écran noir, caméra vue de dessus et bascule `V`, bots segmentés, voyage rapide (`T`) inchangés ; aucune nouvelle salle, aucune boutique.

## 6. Vérifié sur le site déployé (8 captures `shots/p38-*.png`)

- `p38-bar-seated.png` : assis au tabouret central, cocktail et deux verres devant le tabouret, barman derrière le comptoir, pompes en laiton, overlay au-dessus de la barre de session.
- `p38-bar-drink.png` : verre commandé — « Ambiance +1 · solde 5 056 127 RC » et message du barman.
- `p38-pool.png` : dans le bassin, vue vers le panneau LE LAGON, les clients et le bar à cocktails, eau à caustiques au premier plan, overlay « Installé dans l’eau ».
- `p38-pool-relax.png` : détente — regard relevé, champ élargi, message « Vous fermez les yeux… », bouton `Rouvrir les yeux`.
- `p38-shaders-lagoon.png` : Le Lagon en qualité élevée — eau à caustiques, échelle dorée, poussière/étincelles dans la lumière, bar, palmiers, transats.
- `p38-shaders-craps.png` : Salle des Dés en qualité élevée — moquette à motifs, lustre, colonnes aux angles du fond, tapis et tables, poussière/étincelles.
- `p38-plan-craps.png` : plan schématique avant/après de la Salle des Dés (cellules atteignables en vert, zones isolées en rouge) — 410 cellules isolées avant, 0 après.
- `p38-plan-casino.png` : plan des 18 salles (`T`), « Craps — VOUS ÊTES ICI ».
- **Vérifié sur le build final `index-CcQ0FVYP.js`** : sonde audio (0 avant geste → 1 contexte, 8 oscillateurs, 6 tampons au clic réel → 21 / 11 au Lagon → +12 oscillateurs / +2 tampons pour le bassin et la détente), bar (prompt, E, verre −25 RC, discussion, sortie), Lagon (voyage, marche 3,3 m, prompt, E, détente, sortie), poussière 60 points en élevé (Lagon, Craps), plan des 18 salles.
- **Vérifié sur les builds précédents de la phase (code inchangé pour ces points)** : craps à pied en qualité faible (allée ouest parcourue jusqu’au fond, prompt table n°2 atteint par le sud), table 3D craps en vue de dessus (`.table--3d`, `Échap` referme sans pause), panneaux pause et sliders audio 60 / 35 / 60 %, voyage rapide vers Le Lagon.

## 7. Ce qui n’a pas pu être vérifié

- **Son à l’oreille** : aucun retour audio écouté (pas de sortie audio dans la VM) ; seuls le nombre de contextes, d’oscillateurs, de tampons et leur démarrage après un geste réel sont mesurés.
- **FPS réels** : la VM n’a pas de carte graphique (WebGL logiciel) ; 3–5 i/s en qualité faible et 1,6–4,6 i/s en élevée au Lagon et à la Salle des Dés, sans valeur représentative d’un vrai appareil. Aucune mesure de gain ou de perte de FPS due aux shaders n’est donc avancée ; les compteurs de rendu (draw calls, triangles, points) sont mesurés.
- **Téléphone / tactile réel** : non testé ; les contrôles tactiles sont masqués pendant la séance (code) mais non vus sur appareil.
- **Rendu réel des shaders sur un vrai GPU** : observé uniquement via captures WebGL logiciel 1 024 × 640 (caustiques, poussière) ; l’aspect en 1080p/4K ou avec un GPU matériel n’a pas été contrôlé.
- **Autres salles en qualité élevée** : seuls Le Lagon et la Salle des Dés ont été relevés à l’écran ; la poussière des 16 autres salles est couverte par le test de scène et le même module `roomAtmosphere.ts`.
- **Micro-coins des 17 autres salles** : mesurés par le BFS (≤ 40 cases, atteignables) mais non parcourus à pied un par un à l’écran ; la Salle des Dés a été parcourue à pied.
- **Autres pas de sol** (bois, eau, marbre) et SFX `step`, `chipPush`, `diceLand` : couverts par le code et les tests, pas distingués à l’oreille.
- **Exception `poker` > 150 000 triangles** : antérieure à la phase, non aggravée (poussière = 1 appel de 60 points, masquée en faible), non corrigée (hors périmètre).
