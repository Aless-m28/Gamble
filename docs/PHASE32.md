# Phase 32 — Refonte graphique complète (rendu PBR, hall, salles, accueil, HUD et banque)

**Monnaie virtuelle uniquement** : tous les Royal Chips sont virtuels et offerts (aucun dépôt, aucun retrait, aucun achat réel). Cette phase ne change aucun moteur de jeu, aucune règle, aucun solde ni aucune sauvegarde : elle refait le rendu 3D, les matériaux, le décor et l’interface.

## 1. Ce qui a changé

### 1.1 Rendu et lumière

- **Éclairage haut de gamme** : environnement PMREM enrichi (`Environment.ts`) avec panneaux chauds, or, rouge, bleu et émeraude ; `envMapIntensity` réglé par palier (0,8 / 0,9 / 0,98 / 1,06) ; exposition du tone mapping à **0,98** ; brouillard de profondeur conservé par salle.
- **Post-traitement** : bloom sur les néons et luminaires (force 0,14 en faible sans bloom / 0,20 / 0,22 / 0,25 ; rayon 0,44 ; seuil 1,22), et nouveau **shader de étalonnage** (`GradeVignetteShader` dans `PostFX.ts`) avant `OutputPass` : vignette légère, saturation 1,07, contraste 1,05, bascule chaud/froid 0,4.
- **Matériaux PBR** : nouvelles textures peintes et cartes de relief (`phase32Textures.ts`) — `createReliefNormalMap`, `createCarpetMedallionTexture`, `createArtDecoAtlasTexture`, `createCurtainTexture`, `createRunnerTexture` ; `MaterialLibrary.ts` ajoute les normal maps marbre, tissu, cuir, moquette et bois, et enrichit marbre, or, velours, cuir et moquette (rugosité, métallisation, reflets). Moquette « Palace » bordeaux à treillis et rosaces dorées, enseignes de salle en 768 × 288 avec halo, double filet, losanges et relief.
- **Mode faible préservé** : pas de bloom, pas de reflets au sol, pas d’ombres ; les détails marqués `p32LowHide` (cadres et tableaux, médaillon central, palmiers, statues, lustres secondaires) sont masqués en qualité faible pour rester sous 60 draw calls dans le hall.

### 1.2 Décors 3D (assets Blender réutilisés)

Aucun nouveau binaire GLB n’est ajouté : la refonte réutilise les modèles Blender déjà générés par `tools/blender/build_all.py` (chandelier, colonne, canapé, fauteuil, palmier, comptoir d’accueil, statue, arche, suspensions, tables…), avec replis procéduraux pour les tests et les navigateurs sans GLB.

- **Hall d’accueil** (`dressP32Hall` dans `p32Decor.ts`) : 4 colonnes cannelées en marbre à chapiteau et base dorés, grand lustre cristal au centre et deux lustres latéraux, grand tapis de velours à rosaces et médaillon central, canapés et fauteuils de velours avec tables basses en marbre (coupes et bougies), 6 palmiers en pot, 2 statues dorées sur socle, cadres Art déco encadrés or et appliques murales, comptoir d’accueil Blender, cordon de velours et bornes dorées, rideaux de velours à plis et embrasses de part et d’autre de l’enseigne, **grand rideau de velours théâtral** dans l’embrasure nord (texture peinte avec plis, cantonnière et franges dorées) qui ferme la perspective sur le couloir et sert de fond à l’enseigne.
- **Salles de tables** (blackjack, poker, roulette, craps) : chemin de moquette orné à liserés dorés, cadres Art déco (atlas unique, un seul matériau), appliques, palmiers, lustre cristal et suspensions Blender colorées au-dessus de chaque table.
- **Salons** (machines à sous, tournois, VIP, bar, espace social) : lustres cristal, appliques dorées, cadres Art déco, chemin de moquette (tournois) — sans aucune lumière supplémentaire.
- **Structure** (`walls.ts`, `shell.ts`) : plinthes dorées, corniche complète, coving lumineux haut, pilastres de marbre à chapiteau et base dorés sur les murs latéraux, pilastres encadrant la porte, filets d’or au sol par salle, caissons dorés et spots au plafond.
- **Personnages et tables** : inchangés (mêmes GLB et mêmes animations) ; les offsets des canapés et du comptoir d’accueil ont été ajustés pour reposer au sol.

### 1.3 Interface

- **Emblème** : nouveau composant `RoyalCrest.tsx` (couronne ciselée dans un écu de losange, dégradés or, SVG) utilisé dans l’accueil, le HUD et la Banque Royale.
- **Polices** : ajout de **Cinzel** (logo, titres de l’accueil, titres de modales) à côté de Cormorant Garamond et Manrope, préchargées avec `display=swap`.
- **Accueil** (`MainMenu.tsx`, `phase32.css`) : mise en page vitrine en deux colonnes — héros à gauche (emblème, « ROYALE CASINO » en Cinzel or, accroche, gros bouton **Jouer**, Banque / Carte du casino / Défis du jour) et panneau de verre « Le Salon · Progression & services » à droite (17 boutons compacts sur deux colonnes, sans débordement). Le ticker, le bandeau Grand Soir, le badge jour/nuit et la barre de session ne s’affichent plus sur l’accueil ; la pastille « Hors ligne · solo » est déplacée dans le coin bas droit. Chargement et mode démo intégrés au héros.
- **HUD en jeu** : emblème, badge de salle et portefeuille redessinés (verre sombre, filet or), invite d’interaction en carte dorée, bouton pause assorti. Le bandeau Grand Soir reste en haut au centre, le ticker passe juste en dessous, le badge jour/nuit est décalé sous la barre du haut, et la barre de session devient une pilule compacte en bas au centre : plus aucun chevauchement avec les invites ni les contrôles.
- **Banque Royale** (`BankPanel.tsx`) : en-tête avec emblème, cartes de statistiques à filet doré, montants rapides sur une ligne, champ de saisie et historique habillés, note de bas de panneau. Aucune logique modifiée (mêmes `data-testid`, mêmes textes de test).

## 2. Budgets et mesures

### 2.1 Budgets statiques par salle (`phase22.test.ts`, avant → après)

Mesures du test de budget (repli procédural, sans GLB) : `meshes / matériaux / triangles` du décor. Toutes les salles restent sous **55 maillages, 55 matériaux, 50 000 triangles et 2 lumières** (3 pour les machines à sous).

| Salle | Avant (Phase 31) | Après (Phase 32) |
| --- | --- | --- |
| Hall | 22 m · 22 mat · 6 292 tri | **31 m · 31 mat · 45 270 tri** |
| Machines à sous (décor) | 17 m · 17 mat · 2 250 tri | 22 m · 22 mat · 14 986 tri |
| Machines à sous (total, 12 machines) | 115 m · 45 mat · 8 226 tri | 120 m · 50 mat · 20 962 tri (plafond 150 / 150 000) |
| Blackjack | 35 m · 35 mat · 19 580 tri | 41 m · 41 mat · 30 066 tri |
| Poker | 50 m · 50 mat · 37 288 tri | 55 m · 55 mat · 48 254 tri |
| Roulette | 22 m · 20 mat · 12 036 tri | 30 m · 28 mat · 27 526 tri |
| Craps | 23 m · 31 mat · 9 274 tri | 29 m · 37 mat · 19 760 tri |
| Tournois | 10 m · 10 mat · 734 tri | 16 m · 16 mat · 13 058 tri |
| Salon VIP | 24 m · 24 mat · 15 162 tri | 26 m · 26 mat · 17 242 tri |
| Espace social | 28 m · 27 mat · 4 178 tri | 31 m · 30 mat · 11 374 tri |
| Bar Le Royale | 22 m · 22 mat · 3 270 tri | 26 m · 26 mat · 15 582 tri |
| Astral, taverne, prestige, cabaret, Belvédère, Lagon | inchangés (structure, sol, plafond, matériaux et enseignes bénéficient de la refonte) | inchangés |

### 2.2 Mesures runtime

**Local (Vite, `?perf=1`, qualité « Faible (auto) »)** :

- **Hall au spawn** : **54 draw calls**, 62 722 triangles, 54 maillages affichés — sous le plafond de **60 draw calls** du mode faible (repère Phase 31 : 20 draw calls / 5 238 triangles avec l’ancien décor minimal ; la scène est beaucoup plus riche, le budget est respecté).
- **Ligne de salle `hall`** : **109 draw calls / 172 963 triangles / 54 maillages** (avant : 82 calls / 66 290 tri / 28 maillages).
- **Construction de la scène** : 967 ms ; salle la plus lente : machines à sous 155 ms ; préparation de salle 0 ms.

**Déployé (`?v=35&p29=21&perf=1`, qualité « Faible (auto) » sur le build 86f2937, géométrie inchangée depuis)** : **57 draw calls / 61 626 triangles au spawn du hall** (< 60), ligne de salle **115 calls / 172 459 tri / 60 maillages**, construction de scène 982 ms (DOM 382 ms, salles 810 ms, plus lente : machines à sous 176 ms), préparation de salle 0 ms.

**Déployé en qualité « Élevée »** (relevé au même endroit, capture `shots/refonte-deploy-hall-perf.png`) : **118 draw calls / 173 187 triangles**, ligne de salle 150 calls / 305 547 tri / 60 maillages, construction de scène 1 452 ms (plus lente : machines à sous 191 ms), passage de salle 0 ms.

- **Changement de salle** : aucun gel observé en passant hall → machines à sous → bar → blackjack → accueil (fondu standard, 0 ms de préparation).
- FPS de la VM de test (WebGL logiciel) : 4–6 FPS (1 à 8 selon le palier) ; non représentatif d’un GPU réel.

### 2.3 Tests et build

- `npm run typecheck` : vert.
- `npm test` : **56 fichiers, 611 tests verts** (aucun test modifié).
- `npm run build` : vert (avertissement de taille de chunk inchangé). JS initial `index-CpI-8hGR.js` : 1 933,82 kB (gzip 566,11 kB) ; CSS `index-D4AlLrDv.css` : 244,67 kB (gzip 48,87 kB).
- Déploiement GitHub Actions `deploy.yml` : voir section 3.

## 3. Vérification sur le site déployé

- Commit lot 1 : `86f2937` — « Phase 32 (lot 1) - refonte graphique : rendu PBR, hall, accueil, HUD et banque ».
- Commit lot 2 : `9abee43` — « Phase 32 (lot 2) - reglages lumiere et sol qualite elevee (sous 60 draw calls en faible) » : sol du hall sans reflet spéculaire saturé, exposition 0,88, bloom 0,14–0,20 / seuil 1,32, marbres et or moins brûlants, reflets au sol par miroir désactivés (les reflets PBR par environnement restent actifs).
- Workflow `deploy.yml` (déclenché sur `main`) : **succès** pour `9abee43` (typecheck, 611 tests front, tests serveur, génération Blender, build et déploiement Pages ; run 50693871519).
- Accueil déployé (`?v=36&p29=21`) : emblème, titre Cinzel, bouton **JOUER** doré, panneau « LE SALON · PROGRESSION & SERVICES » complet sur deux colonnes (17 boutons, aucun débordement), ticker/bandeau/session absents de l’accueil, pastille « Hors ligne · solo » dans le coin bas droit (capture `shots/refonte-deploy-accueil.png`).
- Hall déployé en mode faible : colonnes de marbre, lustre, tapis à rosaces, rideau de velours, enseigne et roue lisibles ; HUD, bandeau Grand Soir, ticker, badge jour/nuit et barre de session sans chevauchement (capture `shots/refonte-deploy-hall.png`).
- Hall déployé en qualité **Élevée** : tapis à médaillon central, cadres et tableaux, palmiers, statues, lustres latéraux et sol à damier bordeaux/or visibles, sans surexposition (capture `shots/refonte-deploy-hall-perf.png`).
- Banque ouverte depuis l’accueil déployé : en-tête à emblème, cartes de soldes/dette/mode, montants rapides sur une ligne, historique (capture `shots/refonte-deploy-banque.png`).
- Machines à sous et blackjack déployés (voyage rapide via le plan du casino) : lustres cristal visibles dans la salle des machines, moquette à rosaces, appliques et tables habillées en blackjack (captures `shots/refonte-deploy-slots.png`, `shots/refonte-deploy-blackjack.png`).

## 4. Captures

Dossier `shots/` (ignoré par Git en local, ajouté au commit de documentation comme pour les phases précédentes) :

- `refonte-avant-accueil.png` — accueil avant refonte (boutons coupés, ticker et bandeau qui se chevauchent).
- `refonte-avant-hall.png` — hall avant refonte (très sombre, colonnes et lustre simples).
- `refonte-apres-accueil.png`, `refonte-apres-hall.png`, `refonte-apres-banque.png`, `refonte-apres-slots.png`, `refonte-apres-blackjack.png`, `refonte-apres-bar.png`, `refonte-apres-hall-eleve.png` — captures locales (serveur Vite).
- `refonte-deploy-accueil.png`, `refonte-deploy-hall.png`, `refonte-deploy-hall-perf.png`, `refonte-deploy-banque.png`, `refonte-deploy-slots.png`, `refonte-deploy-blackjack.png` — captures du site déployé.

## 5. Limites et non vérifié

- **Qualité Élevée** : vue localement et sur le déployé (capture `refonte-deploy-hall-perf.png`) ; les réglages de lumière et de sol ont été corrigés après ce contrôle. La qualité **Ultra** (ombres et bloom renforcés) n’a pas été vue à l’écran.
- **Salles non capturées** : roulette, craps, tournois, VIP, social, Astral, taverne, Prestige, Cabaret, Belvédère et Lagon n’ont pas été parcourues en capture après refonte ; elles héritent des murs, sols, plafonds, matériaux et enseignes, et certaines reçoivent l’habillage de salon, mais leur rendu final n’a pas été contrôlé à l’écran.
- **Son** : aucun test d’audio (inchangé).
- **FPS réels et téléphone** : non mesurés sur GPU réel ni sur appareil mobile ; la VM logicielle donne 4–6 FPS.
- **Banque** : l’habillage est vérifié par capture sur le déployé ; les opérations d’emprunt/remboursement n’ont pas été rejouées sur le déployé pendant cette phase (logique inchangée, 611 tests verts).
