# Phase 22 — Direction artistique minimaliste

Objectif : faire du casino un vrai jeu indé, calme et lisible. Une seule palette par salle (noir profond + 2 accents), beaucoup de vide, moins d'objets mais plus grands, matières sobres (marbre, laiton, velours, verre fumé), une lumière conique contrastée par salle, ombres lisibles et brume légère. Le tout sans casser les 13 salles, les 6 jeux, la carrière (20 chapitres), la Ligue, ni les tests.

## 1. Direction artistique unifiée (13 salles)

- `src/three/scenes/rooms/artDirection.ts` : `ROOM_ART` définit pour chaque salle une palette (noir profond `< 0x202020` + `accent` + `accent2`), une couleur de brume `fog`, une densité `fogDensity` (0,004 à 0,015), une lumière clé conique et un appoint doux. `roomFog(zone)` est branché dans `Game.ts` (brume légère par salle, changement doux entre salles).
- Décor procédural minimal, sans GLB lourd : `walls.ts`, `shell.ts`, `roomBuilders.ts`, `p12Decor.ts` (Astral / Taverne), `prestigeDecor.ts` (4 colonnes, 1 lustre, 2 banquettes, tapis, enseigne, 2 lumières). Le bar est un comptoir primitif, les 13 machines à sous sont conservées.
- Chaque salle garde uniquement ce qui raconte son jeu : ses tables jouables (toujours interactives), une pièce signature, une enseigne 3D unique et exactement **2 lumières** (clé conique + appoint).
- Les petits objets, répétitions et panneaux multiples sont retirés. Les collisions des tables et machines sont conservées (les tests de collisions Prestige exigent toujours ≥ 6 obstacles).

## 2. Netteté visuelle

- MSAA 4× sur les cibles de l'`EffectComposer` (`PostFX.ts`), bloom adouci (force 0,10–0,15, rayon 0,32, seuil 1,18), exposition 0,96, `envMapIntensity` 0,55–0,72, caméra `near 0.14 / far 88`.
- Textures d'enseignes et de tableaux réécrites sans scanlines, `shadowBlur` 0,12, polices Georgia : un seul style de texte 3D par salle, taille et placement uniformes (`roomSign`).
- Particules : `MAX_PARTICLES` 36 → 24 (jackpot 24, bigwin 15, achievement 10, level 8, win 6) pour réduire le bruit visuel.
- Profondeur de champ : volontairement pas de DOF flouté (le flou nuisait à la netteté) ; la profondeur est donnée par la brume, le tone mapping et l'éclairage conique.

## 3. Interface et sons

- `Hud.tsx` : HUD minimal ; état `quiet` après 3,6 s d'inactivité (réveil sur clavier, souris, molette, tactile), classe `hud--quiet` (`src/styles/phase22.css`).
- Typographie plus grande, moins de cadres et de bordures, transitions douces entre menus et salles via un voile `.room-veil` (fondu à chaque changement d'écran/salle), animations de modales, respect de `prefers-reduced-motion`.
- Sons d'interface plus doux : `AudioEngine.click()` = sinus 620 Hz, 0,055 s, gain 0,055, glissement 520 Hz.

## 4. Performance — avant / après

Mesures runtime réelles sur le site déployé (`window.__royalePerf.snapshot()`, qualité auto « Faible » sur la VM de test logicielle), avant = Phase 21, après = Phase 22. Les draw calls et triangles sont ceux de la salle au repos (pic mesuré).

| Salle | Draw calls avant | Draw calls après | Triangles avant | Triangles après | Meshes avant | Meshes après |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Hall | 76 | 36 | 227 166 | 53 402 | 34 | 10 |
| Slots | 836 | 600 | 672 800 | 500 356 | 779 | 643 |
| Blackjack | 109 | 89 | 209 014 | 126 308 | 62 | 46 |
| Poker | 168 | 147 | 343 878 | 256 828 | 128 | 112 |
| Roulette | 116 | 97 | 227 202 | 139 662 | 77 | 62 |
| Craps | 93 | 82 | 174 180 | 99 778 | 45 | 35 |
| Tournois | 56 | 33 | 158 288 | 62 608 | 29 | 10 |
| VIP | 97 | 74 | 218 588 | 99 730 | 49 | 30 |
| Bar | 91 | 52 | 231 810 | 75 786 | 61 | 22 |
| Social | 90 | 66 | 214 844 | 91 048 | 54 | 32 |
| Astral | 53 | 46 | 160 320 | 75 692 | 41 | 37 |
| Taverne | 50 | 33 | 206 366 | 22 866 | 42 | 31 |
| Prestige | 64 | 56 | 158 446 | 80 042 | 39 | 34 |
| **Total** | **1 899** | **1 411** | **3 202 902** | **1 684 196** | **1 440** | **1 104** |

- **−25,7 % de draw calls** (1 899 → 1 411) et **−47,4 % de triangles** (3 202 902 → 1 684 196) sur l'ensemble des 13 salles.
- Slots : parties fixes des rouleaux fusionnées dans `SlotMachine.ts` (tambour + flasques = 1 mesh sombre, 2 anneaux = 1 mesh doré) → −3 draw calls par rouleau, soit −117 draw calls pour la salle.
- Toutes les salles : 2 lumières maximum, décor sous budget (`VISUAL_BUDGET` : 55 meshes, 50 000 triangles, 2 lumières, 55 matériaux par salle ; 650 meshes / 240 000 triangles pour les slots ; 24 particules).
- Qualité graphique Auto : le mode s'adapte (ombres, reflets, bloom, résolution) ; cible 60 FPS sur GPU réel. Sur la VM de test (WebGL logiciel, ~2–3 FPS), aucune erreur console ni gel bloquant n'a été observé en enchaînant les 13 salles puis en ouvrant et jouant une table de craps.

## 5. Tests et garde-fous

- Nouveau test de budget visuel `src/three/scenes/rooms/__tests__/phase22.test.ts` : palettes + brume des 13 salles, budget décor hors machines, plafonds slots (meshes/triangles/lumières/matériaux), nombre de particules.
- Tests adaptés : `src/games/phase20/__tests__/phase20.test.ts` (fake kit `spotLight`, collisions Prestige ≥ 6), tests de décor existants.
- Résultats : `npx tsc -b` vert, `npx eslint .` vert, `npx vite build` vert, **488 tests front verts**, **75 tests serveur verts** (`cd server && npm test`).

## 6. Vérification sur le site déployé

- URL : https://aless-m28.github.io/Gamble/
- Déploiement GitHub Pages du commit Phase 22 : run `50527913921` (build) vert, site servi avec le nouvel asset `assets/index-BS-3X29o.js`.
- 13 salles traversées via la carte (Hall, Slots, Blackjack, Poker, Roulette, Craps, Tournois, VIP, Bar, Social, Astral, Taverne, Prestige) : mesures de perf et capture par salle, aucune erreur console.
- Table jouée : table de craps n°1 (Craps) — ouverte avec la touche E, mise de 10 RC sur Pass Line, lancer « 5 + 3 = 8 », point établi sur 8, solde 10 420 RC, historique et IA mis à jour.

## 7. Captures

Dans `shots/` (hors dépôt, `.gitignore`) :

- Avant : `shots/p22-before-<salle>.png` (13 fichiers).
- Après : `shots/p22-after-<salle>.png` (13 fichiers).
- Planches avant/après : `shots/p22-A-before-after.jpg` (Hall, Slots, Blackjack, Poker), `shots/p22-B-before-after.jpg` (Roulette, Craps, Tournois, VIP), `shots/p22-C-before-after.jpg` (Bar, Social, Astral, Taverne, Prestige).
- Site déployé : `shots/p22-deployed-craps-table.png`, `shots/p22-deployed-craps-roll.png`, planche `shots/p22-D-deployed.jpg`.

## 8. Limites et non vérifié

- Les mesures FPS de la VM de test utilisent un WebGL logiciel (~2–3 FPS) : la cible 60 FPS n'a pas pu être mesurée sur GPU réel, seuls les draw calls, triangles, meshes et l'absence de gel/erreur ont été vérifiés.
- Les captures « après » incluent le panneau de diagnostics perf (paramètre `?perf=1`) pour prouver les chiffres ; ce panneau n'apparaît pas en jeu normal.
- Les captures et planches sont livrées dans le dossier de travail `shots/` et ne sont pas versionnées dans le dépôt (binaires, `.gitignore`).
