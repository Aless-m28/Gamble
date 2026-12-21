# Phase 34 — Le Studio, Le Grand Quiz du Royal, Blackjack Switch et jackpot personnel

Date : 21 décembre 2026. Site vérifié : https://aless-m28.github.io/Gamble/ (`assets/index-BbgxzqjH.js`). Commit de code déployé : `eff9f81`, workflow `deploy.yml` vert (run `50711668257`).

## 1. Le Studio (17e salle)

- **Salle** : extension est du bâtiment (`BUILDING.maxX = 96`, `CORRIDOR.maxX = 96`), salle `studio` bornes `x 84..96`, `z 3..22`, porte sud `x = 90` largeur 4, apparition `(90 ; 5,5)` regard vers le plateau, case de plan `(col 4, ligne 2)`. Le hall passe à `span: 2` pour libérer la case 4.
- **Verrou** : le Studio s'ouvre à partir de **60 chapitres terminés** (`STUDIO_CHAPTERS_REQUIRED = 60`, `isStudioUnlocked`). Contrôle à l'entrée et à la téléportation dans `Game.ts`, et dans `MapModal.tsx`.
- **Décor 3D** : plateau télévisé avec pupitre central, grand écran animé, gradins, projecteurs, trois caméras, enseigne « EN DIRECT », tapis rouge, cordons dorés, colonnes néon, Léo l'animateur, un caméraman et quatre spectateurs.
- **Modèles Blender `tools/blender/p34.py`** (5 GLB Draco, courbes, moulures, matériaux PBR ; générés aussi par la CI via `build_all.py`) :
  - `p34_gradins.glb` 140 956 o ;
  - `p34_projecteur.glb` 65 508 o ;
  - `p34_camera.glb` 62 828 o ;
  - `p34_ecran.glb` 51 768 o ;
  - `p34_pupitre.glb` 50 108 o (1 824 triangles).
  Replis procéduraux détaillés dans `src/three/scenes/rooms/studioDecor.ts`. Les détails (projecteurs, caméras, rails lumineux, panneau jackpot) portent `p32LowHide` et sont masqués en qualité faible.
- **Budgets mesurés sur le déployé** (`?perf=1`, overlay, spawn) :
  - qualité **Élevée** : **91 draw calls**, **75 173 triangles**, 34 maillages — sous 150 / 150 000 ;
  - qualité **Faible** : **22 draw calls**, **25 810 triangles** — sous 60 ;
  - en marchant vers le pupitre en faible : 19 draw calls / 21 958 triangles.
  - Note : la ligne historique `roomStats` de l'overlay garde le maximum d'une image ; après plusieurs changements de qualité et téléportations elle peut afficher une valeur transitoire (401 calls / 454 783 tri) sans rapport avec l'image rendue (97 à 105 calls / 89 713 à 102 191 tri à l'écran au même moment). Les valeurs de budget ci-dessus sont celles du spawn à l'ouverture de la salle.

## 2. Le Grand Quiz du Royal

- **Règles** : mise 20 RC, **10 questions tirées au hasard dans une banque de 120** (3 à 5 propositions selon la question), **6 RC par bonne réponse**, **+2 RC dans la cagnotte** à chaque bonne réponse, **10/10 remporte la cagnotte entière**.
- **Cagnotte** : départ **5 000 RC**, persistée sous `royale-casino:v2:studio-quiz` avec les parties jouées et le meilleur score.
- **Jokers (3 par manche)** : `50/50` (élimine 2 mauvaises réponses), `Public` (indice du public), `Passer` (passe sans marquer).
- **RTP et probabilités affichés** : **RTP hors cagnotte 75,0 %** ; probabilité du sans-faute **1 sur 1 048 576**.
- **RTP mesuré** : simulation de **100 000 manches jouées au hasard, hors cagnotte = 75,08 %** (test `phase34.test.ts`).
- **Croupier et public** : Léo commente chaque question et chaque réponse ; le public réagit (silence, applaudissements, « Énorme ! », déception).
- **Mode démo** : le quiz passe par la Banque Royale / le portefeuille comme les autres jeux ; les tests `phase34.test.ts` couvrent la mise, les gains, la cagnotte et la persistance, et le débit de 20 RC a été vérifié en jeu réel sur le déployé (solde 5 050 637 → 5 050 617 RC, joker Public utilisé, Bonne réponse, cagnotte qui monte).

## 3. Blackjack Switch

- **Règles** : deux mains à mise identique (10 à 500 RC par main), **échange unique de la seconde carte** avant de jouer, **blackjack payé 1:1**, le croupier tire à 17 souple, **un total de 22 chez le croupier pousse les mains non sautées** (sauf blackjack naturel), double autorisé sur toute main de deux cartes.
- **Stratégie simulée** : échange évalué (quand il améliore la main), stratégie de base, double sur 9–11.
- **RTP mesuré sur 100 000 mains** (seed 3412) : **98,09 %** — 2 181 120 RC rendus pour 2 223 600 RC misés. Le taux est affiché dans l'overlay (`98,09 %`) et rappelé sur la table.
- **Vérifié en jeu réel sur le déployé** : distribution des deux mains (9♥ 7♠ = 16 et 9♣ 2♠ = 11), échange de la seconde carte (9♥ 2♠ = 11 et 9♣ 7♠ = 16, mention « Seconde carte échangée ✓ »), rester sur les deux mains, croupier à 17, deux mains perdues, solde débité de 50 RC (2 × 25).
- La table `switch-1` est placée dans la salle de Blackjack à `(-12,9 ; -22,5)`.

## 4. Jackpot personnel

- **Fonctionnement** : chaque mise dans une machine à sous verse **5 % de la mise (minimum 1 RC)** dans une cagnotte personnelle. À chaque tour, **1 chance sur 300** fait tomber toute la cagnotte ; elle repart ensuite de **500 RC**.
- **Persistance** : `royale-casino:v2:personal-jackpot`. Le hook est dans `slotStore.notifyReelStopped` ; le versement passe par `bankCredit` et alimente carrière, succès et audio/VFX.
- **Affichage** : panneau canvas néon « JACKPOT PERSONNEL » dans le **hall** (mur sud, `x = 9,5`, `z = 3,42`) et dans le **Studio** (mur ouest, `x = 84,45`, `z = 16,6`).
- **Simulation sur 100 000 tours** (test) : **326 chutes** (environ 1 sur 307), cagnotte finale 1 036 RC, **362 464 RC versés**.
- **Vérifié sur le déployé** : panneau visible dans le Studio avec une cagnotte sauvegardée de **1 240 RC** (capture `shots/p34-jackpot.png`), et présent dans le hall.

## 5. Carrière, succès, quête et décorations

- **Carrière saison 5, chapitres 61 à 70** (`ch61-direct-studio` … `ch70-roi-du-studio`) : arrivée au Studio, Grand Quiz, bonnes réponses, sans-faute, Blackjack Switch, main gagnante au Switch, jackpot personnel, habitué du Studio, décorateur de plateau, roi du Studio. Total : **70 chapitres**.
- **10 nouveaux succès** (`ach-p34-*`) : Entrée en scène, Habitué du plateau, Première manche, Candidat sérieux, Le public applaudit, Sans-faute !, Deux mains à la fois, Le bon échange, Mon jackpot à moi, Décorateur de plateau. Miroir serveur ajouté dans `server/src/progression.js` ; tests serveur mis à jour (40 décorations).
- **Quête du jour Studio** : `studio-quiz-play` (1 partie de quiz, récompense 350 RC) et `studio-switch-play` (1 main de Switch, récompense 300 RC).
- **20 nouvelles décorations** dans la boutique (`decor-*studio*`, `decor-*quiz*`, etc.), soit **40 décorations** au total, 10 par catégorie.

## 6. Tests, build et JS initial

- `npx tsc --noEmit` : vert.
- `npm test` : **58 fichiers, 627 tests passés** (614 avant la phase + 13 nouveaux dans `src/games/__tests__/phase34.test.ts`).
- Tests serveur : **92 tests passés** (`npm --prefix server test`).
- `npm run build` : vert (avertissements `INEFFECTIVE_DYNAMIC_IMPORT` dans `personalJackpot.ts`, sans erreur).
- **JS initial déployé** : `assets/index-BbgxzqjH.js` = **824 255 o**, soit **257 032 o gzip -9** (Vite annonce 260,27 kB gzip). Avant la phase : 254,63 kB gzip. CSS : `assets/index-SyaoO89i.css` = 250 993 o (49 276 o gzip -9).
- **Premier écran** : sur le déployé, profil de chargement affiché par l'overlay : **DOM 1 131 ms**, **scène 1 599 ms** (coque 78 ms, salles 1 437 ms, salle la plus lente machines à sous 160 ms, final 82 ms) au premier chargement ; après rechargement : DOM 301 ms, scène 1 746–1 762 ms. Scène sous 2 s.

## 7. Vérifications sur le site déployé et captures

Toutes les captures `shots/p34-*.png` ont été prises sur https://aless-m28.github.io/Gamble/ après le déploiement vert, avec un compte de test local (rang et 60 chapitres dans `localStorage` pour ouvrir le Studio).

- `shots/p34-accueil.png` : accueil, compteur de JS et ressources.
- `shots/p34-hall.png` : hall principal en Élevée.
- `shots/p34-plan.png` : plan du casino avec l'entrée Studio.
- `shots/p34-studio.png` : Le Studio, vue depuis l'entrée, qualité Élevée (91 draw calls / 75 173 triangles).
- `shots/p34-studio-faible.png` : Le Studio en qualité faible (22 draw calls / 25 810 triangles).
- `shots/p34-quiz.png` : overlay du Grand Quiz du Royal (cagnotte 5 000 RC, RTP 75,0 %, sans-faute 1 sur 1 048 576, jokers).
- `shots/p34-quiz-question.png` : première question en cours (banque 120, 4 propositions, 3 jokers).
- `shots/p34-switch.png` : overlay Blackjack Switch (RTP 98,09 %, deux mains, règle du 22).
- `shots/p34-switch-main.png` : main distribuée avec les deux mains et le bouton d'échange.
- `shots/p34-jackpot.png` : panneau « JACKPOT PERSONNEL 1 240 » affiché sur le mur ouest du Studio.

Vérifié aussi sur le déployé : accueil et clic Jouer, plan du casino (17 entrées), ouverture du Studio déverrouillé, interaction avec le pupitre du quiz, débit de la mise et bonne réponse, interaction avec la table Switch, échange de carte et manche complète, panneau jackpot du Studio, salle de Blackjack et hall. Les 16 anciennes salles n'ont pas été retraversées une à une à l'écran dans cette phase ; elles restent couvertes par les tests de salles et de rendu, et le hall comme la salle de Blackjack ont été contrôlés en jeu.

## 8. Limites

- **FPS réels sans GPU** : la VM de vérification utilise WebGL logiciel (0,7 à 1,5 FPS en Élevée, 3 à 6 FPS en faible) ; ces chiffres ne représentent pas un PC ou un téléphone avec GPU. Aucun FPS matériel n'a été mesuré.
- **Son à l'oreille** : non vérifié (audio synthétisé non écouté).
- **Téléphone réel** : non testé sur appareil physique ; pas de test tactile rejoué cette phase.
- **Jackpot vu tomber en vrai** : non observé sur le déployé ; la chute est vérifiée par la simulation de 100 000 tours et les tests, et l'affichage d'une cagnotte persistée a été contrôlé (1 240 RC).
- **Les 16 anciennes salles** : non parcourues visuellement une à une après la phase 34 ; vérifiées par les tests et par un contrôle du hall et de la salle de Blackjack.
