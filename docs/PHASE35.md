# Phase 35 — Les Enchères, La Vente aux enchères, Baccarat Royal et Cascades

Date : 21 décembre 2026. Site vérifié : https://aless-m28.github.io/Gamble/ (`assets/index-D2a76mWe.js`). Commit de code déployé : `ce88cbb`, workflow `deploy.yml` vert (run `50756885261`).

## 1. Les Enchères (18e salle)

- **Salle** : extension nord-est (`x 84..96`, `z -27..-3`), porte nord `x = 90` largeur 4, apparition `(90 ; -5,5)` regard vers l'estrade, case de plan `(col 10, ligne 0)` sur une grille **11 × 3** (les 18 salles restent sans collision). Accent `#e0a13c`, brume `#120b08` (0,013). Verrou : **70 chapitres terminés** (`ENCHERES_CHAPTERS_REQUIRED = 70`, `isEncheresUnlocked`), contrôle à l'entrée, à la téléportation et sur le plan.
- **Décor 3D** : estrade à 3 marches, marteau de commissaire-priseur, grand écran des lots, trois pupitres d'enchérisseurs, deux vitrines, tapis rouges, cordons dorés, lustre, projecteurs, enseigne « LES ENCHÈRES », Maître Bellac derrière l'estrade, Vera, Marco et Dorian aux pupitres (3 IA) et quatre spectateurs.
- **Modèles Blender `tools/blender/p35.py`** (5 GLB Draco avec courbes et matériaux PBR, générés en CI par `build_all.py`, servis en HTTP 200) : `p35_estrade.glb` 67 968 o, `p35_marteau.glb` 18 104 o, `p35_ecran.glb` 61 616 o, `p35_pupitre.glb` 36 424 o, `p35_vitrine.glb` 62 776 o. Replis procéduraux dans `src/three/scenes/rooms/p35Decor.ts`. Les cinq modèles restent visibles **en qualité faible** (seuls les cordons et petites lampes portent `p32LowHide`).
- **Budget draw calls** : palette des GLB `p35_*` resserrée à 6 matériaux canoniques dans `ModelLibrary.ts` (fusion par matériau dans `mergeStaticMeshes`), deux palettes de PNJ seulement, PNJ des Enchères sans projection d'ombre, réutilisation de la palette partagée (velours, bois, or, marbre).
- **Budgets mesurés sur le déployé** (`?perf=1`, overlay, spawn, valeurs stables) :
  - qualité **Élevée** : **132 draw calls**, **146 189 triangles**, 23 maillages — sous 150 / 150 000 ;
  - qualité **Faible** : **40 draw calls**, **55 704 triangles**, 23 maillages — sous 60.
  - Passage de salle : 0,20 ms bloquant, fondu 380 ms.

## 2. La Vente aux enchères

- **Lots** : **18 lots uniques** — 6 décorations exclusives (`exclusive: true`, `decorationId`), 6 machines à thème, 6 tableaux de la salle. Vente de **5 lots** par session (`AUCTION_SALE_LOTS = 5`), 18 lots au total dans `AUCTION_LOTS`.
- **3 enchérisseurs IA** (`AUCTION_AI_BIDDERS`) : Vera la prudente (budget 6 000, agressivité 0,8, patience 1), Marco l'agressif (9 000, 1,08, 2), Dorian le bluffeur (7 500, 0,95, 1). Chacun respecte son budget et son plafond de valeur.
- **Déroulé** : mise à prix, timer de **20 s**, clôture douce de **8 s** (toute enchère repousse la clôture), pas d'enchère `auctionIncrement`, adjudication au plus offrant. Le joueur peut enchérir ou passer ; tout est en **Royal Chips virtuels**, mode démo compris, aucun argent réel, aucun achat.
- **Persistance** : collection `royale-casino:v2:auction` (lots remportés). Un lot exclusif remporté débloque sa décoration (`useDecorStore.grant`).
- **Tests** : `src/games/__tests__/phase35.test.ts` (4 tests enchères : 18 lots, 3 IA, mise à prix/enchère/clôture, respect des budgets) et `server/test/p35.test.js`.

## 3. Baccarat Royal

- **Règles** : Punto Banco sur sabot de 6 jeux, table de tirage complète. Joueur 1:1, Banque 0,95:1 (commission 5 %), Égalité 8:1, et pari annexe **Paire Royale** (deux premières cartes du Joueur de même rang) à 11:1. En cas d'Égalité, Joueur et Banque sont rendus.
- **RTP mesurés sur 100 000 mains** (seed 3504, `simulateBaccaratRoyalRtp`) : Joueur **98,70 %**, Banque **99,01 %**, Égalité **86,18 %**, Paire Royale **87,55 %**.
- **Probabilités affichées** : Joueur **44,56 %**, Banque **45,86 %**, Égalité **9,58 %**, Paire Royale **7,30 %**.
- **Table** : `baccarat-royal-1` dans la salle de Blackjack (`[-12,9 ; -11,5]`), overlay `BaccaratRoyalOverlay` (lazy) avec mise, donne carte par carte, résultat et RTP/probas affichés.

## 4. Cascades

- **Machine** : 5 rouleaux × 3 rangées, **10 lignes**, **8 symboles** dont Étoile joker et Bonus scatter, chaîne de cascades avec multiplicateur **×1 à ×8**, 3 Bonus → **10 tours gratuits** (+2 pour 4, +5 pour 5, re-trigger +5), gains ×2 pendant les tours gratuits.
- **RTP mesurés sur 100 000 tours de base** (tours gratuits compris, seeds 3501, 3502, 3503) : **95,10 %**, **95,34 %**, **94,54 %** — moyenne 94,99 %, RTP affiché 95,0 %.
- **Table** : `cascades-1` dans la salle des machines (`[-21,6 ; -5,2]`), borne 3D néon « CASCADES » ajoutée par `addCascadeCabinet`, overlay `CascadeSlotOverlay` (lazy).

## 5. Carrière, succès, quête et décorations

- **Carrière saison 6, chapitres 71 à 80** : Maître Bellac mène aux Enchères (portes des Enchères, premier marteau, enchère, lot adjugé, collection, Baccarat Royal, Paire Royale, Cascades, tours gratuits, roi des Enchères). Total : **80 chapitres**.
- **10 nouveaux succès** (`ach-p35-*`) : Les portes des Enchères, Premier coup de marteau, Enchérisseur acharné, Lot adjugé !, Pièce unique, Collectionneur des Enchères, Baccarat Royal, Paire Royale, Première cascade, Tours gratuits. Miroir serveur dans `server/src/progression.js`.
- **Quête du jour Enchères** : `auction-bid` (3 enchères) et `auction-win` (1 lot remporté), plus `cascade-play` (5 tours).
- **20 nouvelles décorations** (`auctionOnly` pour les 6 lots exclusifs) : **60 décorations au total**, 15 par catégorie (tapis, luminaires, tableaux, plantes). `buyDecor` refuse les lots exclusifs, la boutique les masque tant qu'ils ne sont pas possédés ; `decorPriceLabel` affiche « Lot exclusif — aux enchères ».

## 6. Tests, build et JS initial

- `npx tsc --noEmit` et `npm run build` : verts.
- `npm test` : **59 fichiers, 641 tests passés** (627 avant la phase + 14 nouveaux `phase35.test.ts`, compteurs des salles, chapitres, décorations et grille mis à jour).
- Tests serveur : **93 tests passés** (`npm --prefix server test`, 92 + 1).
- **JS initial déployé** : `assets/index-D2a76mWe.js` = **726 539 o**, soit **223 200 o gzip -9**, contre 824 255 o / 257 032 o gzip -9 en phase 34 : **−97 716 o bruts**, **−33 832 o gzip -9 (−13,2 %)**.
- **Allègement** : stores `slotStore`, `tableStore`, `onlineStore` et `OnlineBar`/`NoticeToast` chargés dynamiquement dans `App.tsx`, `__royale` déplacé dans `src/ui/devBridge.ts` (DEV seulement), `roomHelpId` extrait dans `src/ui/help/roomHelp.ts`, overlays Phase 35 en `React.lazy`. Chunks séparés : `AuctionOverlay` ≈ 23 kB, `BaccaratRoyalOverlay`, `CascadeSlotOverlay`, `Game`, `three.module`.
- **Premier écran sur le déployé** : premier chargement **DOM 1 331 ms**, **scène 1 637 ms** (coque 131, salles 1 409, plus lente machines à sous 157, final 95) ; après rechargement : DOM 430 ms, scène 1 583 ms. Sous 2 s.

## 7. Vérifications sur le site déployé et captures

- Plan du casino : **18 salles** dont les Enchères déverrouillées avec 70 chapitres dans `localStorage` (`shots/p35-plan.png`).
- Salle des Enchères : spawn en Élevée (`shots/p35-salle.png`, overlay 132 calls / 146 189 tri / 23 maillages) et en Faible (`shots/p35-salle-faible.png`, 40 calls / 55 704 tri), modèles Blender visibles dans les deux qualités.
- Les GLB `p35_*.glb` répondent en HTTP 200 sur le site déployé.
- Limites : FPS réels sans GPU (VM WebGL logiciel, 1 à 7 FPS selon la qualité), son à l'oreille, téléphone physique, et enchères contre les IA observées à l'œil non vérifiées dans cette phase ; elles restent couvertes par les tests et la simulation.
