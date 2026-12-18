# Royale Casino

Casino 3D multijoueur jouable dans le navigateur (PC et mobile), en **monnaie virtuelle uniquement** : les Royal Chips sont offerts et n’ont aucune valeur réelle. Aucun dépôt, aucun retrait, aucun paiement.

Le frontend est un site statique (React + TypeScript + Vite + Three.js + Zustand) déployé sur GitHub Pages. Le futur serveur multijoueur (Node.js + Socket.IO, autoritaire) vivra dans un dossier séparé `server/` du même dépôt et sera hébergé ailleurs que sur Pages.

## État actuel — Phase 2 : Classic Slots jouable

- **Hall principal** (Phase 1 conservée) : scène 3D explorable à la première personne, marbre noir et blanc en damier, dorures, tapis de velours, lustres à cristaux, comptoir d’accueil, enseignes et écrans LED, mobilier.
- **Trois machines jouables dans le hall** : Classic Slots, Golden Fortune et Lucky Seven, chacune avec son thème, ses symboles, ses bandes de rouleaux, sa table de paiement et sa propre cagnotte de jackpot.
- **Machine à sous de bout en bout** :
  - on s’approche d’une machine, on appuie sur `E` (ou « Interagir » sur mobile) : la caméra glisse face à la machine et l’interface de jeu s’affiche ;
  - `Échap` ou « Quitter » referme le jeu, la caméra revient dans le hall **au même endroit** ;
  - trois rouleaux 3D cylindriques portent des tuiles de symboles dessinées (cadre doré, dégradé, reflet) ; ils tournent puis s’arrêtent l’un après l’autre avec une décélération naturelle (`ease-out` cubique) ;
  - cinq lignes de paiement visibles sur la vitre (traits dorés), les lignes gagnantes clignotent en or ; les lignes actives sont aussi schématisées dans l’interface ;
  - mise par ligne (5 / 10 / 25 / 50 / 100 / 250) et nombre de lignes actives (1 à 5) ; la mise totale est débitée du solde, le gain est recalculé selon la table de paiement et crédité au solde ;
  - **jackpot progressif** : 5 % de chaque mise totale (minimum 1 Royal Chip) alimentent la cagnotte de la machine ; trois symboles de jackpot alignés sur la ligne centrale remportent toute la cagnotte, qui repart de sa valeur de départ ;
  - écran de crédits dynamique sur la machine (solde, mise, gain), bandeau de résultat animé, grille 3×3 du dernier tour ;
  - **sons synthétisés Web Audio** : ronronnement et arrêt des rouleaux, petits et grands gains, fanfare de jackpot, tour perdu, clics, musique d’ambiance par machine ; réglage Son / Muet dans le jeu et dans la pause ;
  - **table de paiement** consultable (gains par symbole, schéma des 5 lignes, règle du jackpot) et **historique** des tours de la machine (mise, gain, net, solde, totaux).
- **Économie Royal Chips** : solde de départ 10 000, sauvegardé dans le navigateur (`localStorage`), avec l’historique des 60 derniers tours, les cagnottes de jackpot, la mise, les lignes et le réglage du son. Impossible de miser plus que son solde (bouton désactivé et contrôle dans la logique).
- **Export GLB conservé** : bouton « GLB » dans l’écran de jeu, pour télécharger le modèle 3D de la machine.
- **Menu principal, HUD, pause, qualité graphique** (Faible / Moyenne / Élevée / Ultra) et contrôles PC / mobile conservés.

## Logique de jeu testable et prête pour un serveur autoritaire

La logique des machines à sous est dans `src/slots/`, en **fonctions pures sans aucune dépendance à l’affichage** (ni Three.js, ni React, ni DOM) :

| Fichier | Rôle |
| --- | --- |
| `src/slots/types.ts` | types des configurations, lignes, tables de paiement, jackpot |
| `src/slots/rng.ts` | générateur déterministe (mulberry32) et tirage de graine |
| `src/slots/engine.ts` | validation d’une configuration et d’une mise, tirage des positions d’arrêt, grille visible, calcul des lignes gagnantes |
| `src/slots/jackpot.ts` | part de mise versée à la cagnotte, montée, paiement et remise à la valeur de départ |
| `src/slots/resolveSpin.ts` | **point d’entrée unique d’un tour** : entrée `{ config, balance, jackpotPool, betPerLine, activeLines, rng }` → résultat complet ou erreur (`insufficient-funds`, `invalid-bet`, `invalid-lines`…) |
| `src/slots/stripBuilder.ts` | construction déterministe des bandes de rouleaux à partir de poids |

Le serveur autoritaire pourra réutiliser `resolveSpin()` tel quel : il fournira la graine du tour et l’état stocké côté serveur (solde, cagnotte), puis diffusera le résultat. Côté client, `src/slots/slotStore.ts` orchestre uniquement l’affichage, le portefeuille et l’audio.

### Tests unitaires (Vitest)

```bash
npm test
```

42 tests couvrent : validation des configurations, validation des mises (mise invalide, lignes invalides, solde insuffisant), convention des rouleaux, calcul des lignes (3 identiques, 2 identiques, lignes V / Λ, lignes inactives), jackpot (contribution, montée, gain et remise à zéro), déterminisme d’un tour, cohérence du portefeuille sur une suite de tours, les 10 configurations de machines, et une simulation de retour joueur de 60 000 tours sur Classic Slots (RTP compris entre 80 % et 105 %, jackpot inclus).

## Les 10 machines de la spécification

Les configurations sont séparées dans `src/data/machines/` : `classicSlots`, `goldenFortune`, `luckySeven`, `dragonTreasure`, `royalDiamonds`, `neonNights`, `ancientEgypt`, `cosmicJackpot`, `pirateGold`, `mythicLegends`. Chacune définit thème (couleurs, bandeau), symboles, bandes, table de paiement, mises, jackpot, musique. Le moteur étant générique, les 10 machines sont jouables logiquement ; le hall en expose trois pour l’instant. Les dessins de symboles disponibles sont listés par `SymbolArt` dans `src/slots/types.ts`.

## Commandes

```bash
npm install
npm run dev        # serveur de développement Vite
npm run typecheck  # vérification TypeScript stricte (tsc -b)
npm run lint       # ESLint
npm test           # tests unitaires Vitest
npm run build      # typecheck + build de production dans dist/
npm run preview    # sert le build localement
npm run check      # typecheck + lint + tests + build
```

Déploiement : chaque push sur `main` déclenche `.github/workflows/deploy.yml`, qui vérifie les types, lance les tests, construit le site et le publie sur GitHub Pages (source : GitHub Actions).

## Structure du projet

```
src/
  audio/           synthétiseur Web Audio (rouleaux, gains, jackpot, musique)
  config/          paramètres (qualité graphique, joueur, textes du jeu)
  data/
    hall.ts        dimensions du hall, apparition, emplacements des machines
    machines/      les 10 configurations de machines à sous (1 fichier par machine)
  economy/         portefeuille virtuel persistant (localStorage) et formatage des Royal Chips
  game/            moteur : Game.ts, store UI, entrées, systèmes (joueur, collisions, interaction)
  slots/           logique pure des machines à sous + tests unitaires + slotStore
  three/
    core/          renderer, post-processing, environnement HDRI procédural
    materials/     matériaux PBR, textures procédurales, tuiles de symboles
    models/        modèles 3D : SlotMachine, SlotPaylines, Chandelier, mobilier
    scenes/        scènes 3D : HallScene
    utils/         export GLB (GLTFExporter)
  ui/
    slot/          écran de jeu : SlotGame, SlotControls, PaytableModal, HistoryModal
    widgets/       widgets réutilisables : SymbolIcon, PaylineDiagram, ResultGrid, Stepper
    ...            menu, HUD, pause, crédits, contrôles tactiles
  styles/          CSS (thème sombre et or, mise en page responsive)
.github/workflows/ déploiement GitHub Pages
server/            (à venir) serveur multijoueur Node.js + Socket.IO
```

## Modèles 3D et GLB

Blender n’est pas disponible dans l’environnement de développement cloud. Les modèles sont donc **construits par code avec Three.js** : de vrais meshes et des matériaux PBR, jamais des images 2D. Les textures (marbre, tapis, enseignes, tuiles de symboles) sont générées sur des canvas.

Chaque machine à sous est un `THREE.Group` exportable en `.glb` : entrez dans une machine, puis cliquez sur « GLB » en haut de l’écran de jeu (ou `downloadObjectAsGLB()` dans `src/three/utils/glbExport.ts`). Le fichier s’ouvre dans Blender ou tout visualiseur glTF.

## Notes de développement

- Un outil de développement `window.__royale` (téléportation, lecture de l’état joueur / machine / portefeuille, entrée directe dans une machine) n’existe qu’en mode `npm run dev` ; il est absent du build de production.
- `?touch=1` dans l’URL force l’interface tactile (tablettes hybrides, tests).
- Le fichier `package-lock.json` n’est pas versionné ; la CI installe les dépendances avec `npm install`.
- Le rendu WebGL logiciel (sans GPU) est lent : sur une machine sans accélération graphique, l’animation des rouleaux prend plus de temps réel que sur un appareil normal.
