# Phase 28 — Hold’em 4-max, vie du casino, ambiance et optimisation

## Lot 1 — Texas Hold’em 4-max

- `src/games/phase28/holdem4.ts` : moteur pur 4-max (vous + 3 IA : Prudent, Agressif, Bluffeur). Réutilise le moteur exact `poker.ts` (évaluateur 7 cartes, flop/turn/river, tapis court, all-in, pots secondaires) et l’IA `pokerBots.ts`. Les bots ne reçoivent que la main publique et leur siège : aucune carte adverse cachée n’entre dans `botDecision` (test dédié).
- `src/ui/phase28/Holdem4Game.tsx` : table accessible depuis le hub « Casino vivant · Phase 19 ». Achat 500 RC = 1 000 jetons, gains en jetons affichés, encaissement en RC (2 jetons = 1 RC). Historique des mains, journal, tutoriel d’une main (étape par étape : cartes privées, action, flop, tour, rivière, abattage), bouton d’aide en direct (`HelpButton id="holdem"`).
- Cadre commun : la caméra monte au-dessus de la table de poker n°1 via `Game.focusTableById('pk-1')` / `releaseTableFocus()` (rig `tableCamera`, 0,6 s).

## Lot 2 — La vie du casino

- `src/games/phase28/dayNight.ts` : cycle jour/nuit complet en 6 minutes (`CASINO_DAY_MS = 360000`), courbe douce de l’obscurité (nuit 21 h–5 h, jour 8 h–18 h), `lightGain` (1 → 1,35), affluence (0,55 → 1), réaction du croupier (`nod-win`, `nod-lose`, `neutral`) et pose du hochement de tête.
- Rendu : `HallScene` expose `setDayNight(darkness)` (intensité des lumières des salles ×1,35 la nuit, lumières du couloir incluses), `setCrowd(factor)` et `nodDealers(kind)`. `Game` applique le cycle une fois par seconde et déclenche l’acquiescement des croupiers à chaque nouveau résultat de table (`banner`).
- Foule : 4 marcheurs supplémentaires `crowd: true` (2 couloir, 2 hall) sur des chemins déjà validés, affichés selon l’affluence ; variantes Blender 1 à 6 et croupiers existants conservés. Badge HUD `DayNightBadge` (phase + affluence).
- Budgets inchangés : aucun nouveau maillage fixe, aucun nouveau matériau par salle, aucun draw call de décor ajouté.

## Lot 3 — Ambiance sonore

- `src/audio/phase28/soundscape.ts` : mixage pur par salle (`bed`, `crowd`, `slots`, `wins`), nombre de machines proches (0–12 : slots 12, hall 4, couloir 2, social 2, autres 0), périodes d’événements et classes de gains (`small`, `big` ≥ 250, `jackpot` ≥ 5 000).
- `AudioEngine` : `setSoundscape`, `soundscapeMix`, `winTier(amount)` ; dans la boucle d’ambiance existante (canal `ambience`), ajout du brouhaha selon l’affluence, des clics de machines proches et des cloches lointaines de gains. Les réglages de volume persistés (`master`, `music`, `effects`, `ambience`, muet) restent appliqués par les mêmes bus.
- Aucun son avant geste utilisateur : `AudioEngine` ne crée le contexte et ne démarre l’ambiance qu’après `unlock()` ; test dédié (`playingAmbience === null` avant déblocage).

## Lot 4 — Optimisation

- **Profil de chargement** : `src/game/perf/loadProfile.ts` agrège les temps de navigation (`DOMContentLoaded`, `load`) et la construction de la scène (`shell`, salles, salle la plus lente, finitions). `PerfMonitor.setBuildTimings` est appelé après `attachHall` ; le panneau `?perf=1` affiche le profil.
- **Allocations chaudes** : la recherche d’interactable se fait une image sur deux et le prompt est réutilisé tant que la cible ne change pas (`src/game/phase28/promptCache.ts`) : plus aucune allocation d’objet ni notification Zustand par image quand rien ne change.
- **Draw calls** : champ de visibilité du couloir ramené de 12 m à 9 m (`CORRIDOR_VIEW_RANGE`) : moins de salles rendues simultanément dans le couloir, budgets des salles inchangés.
- **Changement de salle** : la pré-compilation de toutes les variantes de shaders pendant l’écran de chargement (Phase 27) reste active ; le fondu de 380 ms et la préparation bloquante (0,1–0,3 ms) sont conservés.

### Chiffres avant / après (build de production)

| Indicateur | Phase 27 | Phase 28 | Écart |
| --- | --- | --- | --- |
| JS initial (`index-*.js`, brut) | 1 838 338 o | 1 846 883 o | +8 545 o (+0,46 %) |
| JS initial (gzip `gzip -c`) | 531 709 o | 534 678 o | +2 969 o (+0,56 %) |
| CSS (`index-*.css`, brut) | 225 241 o | 227 024 o | +1 783 o (+0,79 %) |
| CSS (gzip `gzip -c`) | 44 355 o | 44 721 o | +366 o (+0,83 %) |
| Tests front | 570 / 52 fichiers | 590 / 53 fichiers | +20 |
| Tests serveur | 87 | 89 | +2 |
| Rangs | 30 | 33 | +3 |
| Décorations | 12 | 16 | +4 |
| Salles visibles simultanément dans le couloir (fenêtre) | 12 m | 9 m | moins de salles rendues |
| Prompt : allocations / notifications par image | 1 objet + 1 set | 0 quand la cible ne change pas | supprimées |

Les temps de frame et draw calls ne sont pas significatifs sur cette VM (WebGL logiciel) ; les budgets Phase 26 restent la référence (33 à 158 draw calls par salle, Belvédère 132).

## Lot 5 — Boutique et progression

- **3 nouveaux paliers de rang** (31 Roi des délices, 32 Veilleur de minuit, 33 Grand architecte du Royale) : `RANK_COUNT = 33`, seuil du rang 33 à 82 560 XP, récompenses RC à chaque palier, clé au rang 32 (multiple de 5 non requis : règle « tous les 5 rangs » inchangée), décoration `decor-plante-belvedere` au rang 33.
- **4 nouvelles décorations** liées aux salles thématiques : Tapis des Dés (craps, 550 RC), Lanterne de Taverne (600 RC), Tableau Nébuleuse Astrale (700 RC), Olivier du Belvédère (1 clé de coffre). Total : **16 décorations**, 4 par catégorie, toujours achetables en RC ou en clé, applicables salle par salle via le système existant.
- Aide en direct : le bouton `holdem` du nouveau Hold’em 4-max pointe sur les sélecteurs de la table.

## Tests

- `src/games/__tests__/phase28.test.ts` : **20 tests** — 4-max (sièges, main complète, blindes, tapis court/all-in, bots sans cartes adverses, tutoriel, historique, conversion RC, branchement UI/caméra) ; jour/nuit, affluence, hochement du croupier, foule ; mixage sonore, gains, absence de son avant geste ; profil de chargement, cache de prompt, champ de vision du couloir.
- `src/games/__tests__/phase26.test.ts` : mise à jour 33 rangs / 16 décorations, seuils et récompenses.
- `server/test/p28.test.js` : **2 tests** serveur (33 rangs, 16 décorations, présence des 4 lots).
- Résultat : **590 tests front / 53 fichiers**, **89 tests serveur**, `tsc`, `eslint`, `vite build` verts.

## Vérification déployée

Voir le rapport final et les captures `shots/p28-*` : vérification sur https://aless-m28.github.io/Gamble/ (ordinateur et téléphone), panneau `?perf=1`, commit et run Pages verts.
