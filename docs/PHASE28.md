# Phase 28 — Hold’em 4-max, vie du casino, ambiance et optimisation

## Lots livrés

- **Lot 1 — Texas Hold’em 4-max** : `src/games/phase28/holdem4.ts` (moteur pur 4-max, vous + 3 IA Prudent/Agressif/Bluffeur, réutilise `poker.ts` et `pokerBots.ts` ; les bots ne reçoivent jamais les cartes adverses) et `src/ui/phase28/Holdem4Game.tsx` (hub Phase 19, achat 500 RC = 1 000 jetons, encaissement 2 jetons = 1 RC, historique, journal, tutoriel d’une main, aide en direct, `HelpButton id="holdem"`). Caméra de table via `Game.focusTableById('pk-1')` / `releaseTableFocus()`.
- **Lot 2 — Vie du casino** : `src/games/phase28/dayNight.ts` (cycle de 6 min, `CASINO_DAY_MS = 360000`, lumières ×1,35 la nuit, affluence 0,55–1, réaction du croupier), `DayNightBadge`, `setDayNight`/`setCrowd`/`nodDealers` dans `HallScene`, 4 marcheurs `crowd: true` ajoutés.
- **Lot 3 — Ambiance sonore** : `src/audio/phase28/soundscape.ts` (nappe par salle, brouhaha selon la foule, machines proches 0–12, gains/gros lots), `AudioEngine.setSoundscape`, `winTier`, aucun son avant `unlock()`.
- **Lot 4 — Optimisation** : `src/game/perf/loadProfile.ts` + `PerfMonitor.setBuildTimings` (profil dans `?perf=1`), `src/game/phase28/promptCache.ts` (prompt réutilisé, recherche une image sur deux), `CORRIDOR_VIEW_RANGE` 12 → 9 m.
- **Lot 5 — Boutique et progression** : 33 rangs (31 Roi des délices, 32 Veilleur de minuit, 33 Grand architecte du Royale ; rang 33 à 82 560 XP ; `decor-plante-belvedere` au rang 33), 16 décorations (Tapis des Dés, Lanterne de Taverne, Tableau Nébuleuse Astrale, Olivier du Belvédère).

## Chiffres avant / après (build de production)

| Indicateur | Phase 27 | Phase 28 |
| --- | --- | --- |
| JS initial (`index-*.js`, brut) | 1 838 338 o | 1 846 883 o |
| JS initial (gzip `gzip -c`) | 531 709 o | 534 678 o |
| CSS (`index-*.css`, brut) | 225 241 o | 227 024 o |
| CSS (gzip `gzip -c`) | 44 355 o | 44 721 o |
| Tests front | 570 / 52 fichiers | 590 / 53 fichiers |
| Tests serveur | 87 | 89 |
| Rangs | 30 | 33 |
| Décorations | 12 | 16 |

Tests : `tsc`, `eslint`, `vite build` verts ; `src/games/__tests__/phase28.test.ts` 20 tests ; `server/test/p28.test.js` 2 tests ; `phase26.test.ts` mis à jour.

## Vérification déployée (20 décembre 2026, site en ligne)

- **Hold’em ordinateur (1280×800)** : 2 mains jouées. Main #1 : suivre 20 préflop, 65 au flop, 190 au tour, parole rivière, perdue (-275 jetons, Marco « Lux » +580). Main #2 : tapis préflop, gagnée full aux 4 par les dames (+1 470 jetons). Encaissement : **+735 RC**, solde 9 500 → 10 235 RC. Historique : 2 entrées. Tutoriel suivi jusqu’à « Abattage et gains ». Bouton Aide ouvert (étape 1/3).
- **Hold’em téléphone (390×844)** : 1 main jouée (suivre 50, parole flop, suivre 100 tour, suivre 495 rivière ; paire de 2 perdante, -645 jetons). `scrollWidth = 390`, aucun débordement horizontal.
- **Captures** : `shots/p28-desktop-holdem-hub.png`, `p28-desktop-holdem-preflop.png`, `p28-desktop-holdem-flop.png`, `p28-desktop-holdem-river.png`, `p28-desktop-holdem-aide.png`, `p28-desktop-holdem-tapis.png`, `p28-phone-menu.png`, `p28-phone-holdem-hub.png`, `p28-phone-holdem-preflop.png`, `p28-phone-holdem-seated.png`, `p28-phone-holdem-result.png`, `p28-desktop-slots.png`.
- **Cycle jour/nuit** : badges HUD lus : « Journée normale · 08:07 », « Crépuscule · affluence 100 % », « Nuit · affluence 100 % », « Jour · affluence 70 % ». La variation visuelle de lumière n’a pas été comparée.
- **Chargement (`?perf=1`)** : DOM 290 ms, `load` 291 ms, scène 2 529 ms (coque 44 ms, salles 474 ms, plus lente `slots` 178 ms, finitions 92 ms).
- **Draw calls et mémoire** : hall 90 appels / 74 038 triangles / 14 maillages ; machines à sous 146 appels ; Astral 46 appels ; taverne 33 appels. 83 géométries, 23 textures, 104 programmes, tas JS 130,1 Mo au hall.
- **10 changements de salle** (taverne, hall, machines à sous, astral) : préparation bloquante 0,1–0,4 ms, fondu 380 ms, `roomSwitchCount = 10`, tas JS 135–138 Mo (stable), aucune erreur JavaScript, aucun gel supérieur au temps d’image logiciel courant (max 383–400 ms contre ~333 ms de base sur cette VM). FPS 2,6–2,8 en WebGL logiciel : non représentatif d’un vrai appareil.

## Non vérifié sur le site déployé

- Foule en mouvement, hochement des croupiers, variation visuelle de la lumière : non observés (badge HUD seulement).
- Son : non testé à l’oreille ; aucun réglage de volume ni coupure essayé. Absence de son avant geste couverte par les tests unitaires seulement.
- Caméra au-dessus de la table : non visible dans les captures, le panneau du hub recouvre la scène 3D.

Le workflow temporaire `.github/workflows/p28-apply.yml` a été supprimé du dépôt.
