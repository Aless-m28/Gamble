# Royale Casino

Casino 3D multijoueur jouable dans le navigateur (PC et mobile), en **monnaie virtuelle uniquement** : les Royal Chips sont offerts et n’ont aucune valeur réelle. Aucun dépôt, aucun retrait, aucun paiement.

Le frontend est un site statique (React + TypeScript + Vite + Three.js + Zustand) déployé sur GitHub Pages. Le futur serveur multijoueur (Node.js + Socket.IO, autoritaire) vivra dans un dossier séparé `server/` du même dépôt et sera hébergé ailleurs que sur Pages.

## État actuel — Phase 1 : Fondations

- Scène Three.js du **hall principal**, explorable à la première personne : marbre noir et blanc en damier, dorures, tapis de velours, lustres monumentaux avec cristaux, comptoir d’accueil, enseignes et écrans LED, mobilier.
- Rendu PBR : matériaux `MeshPhysicalMaterial` / `MeshStandardMaterial`, environnement HDRI procédural (PMREM), reflets sur le sol (Reflector), ombres douces, tone mapping ACES, bloom (post-processing).
- Contrôles **PC** : ZQSD / WASD (ou flèches), souris pour la caméra (curseur verrouillé), `E` pour interagir, `Échap` pour le menu pause. Sur mobile : joystick virtuel, glissement pour la caméra, bouton d’interaction contextuel, bouton pause.
- Collisions simples (cercle du joueur contre murs et mobilier, avec glissement le long des obstacles).
- Premier modèle 3D réel : la machine à sous **Classic Slots** (armoire, 3 rouleaux cylindriques animés, bandeau LED, pupitre, écran de crédits, levier chromé), plus 3 machines exposées dans le hall.
- Menu principal (Jouer, Crédits), HUD (solde, invite d’interaction, aide), menu pause avec choix de qualité graphique (Faible / Moyenne / Élevée / Ultra) appliqué en direct.
- Aucun bouton factice : chaque bouton affiché a un effet réel. L’interaction avec une machine ouvre une fiche honnête (aperçu mécanique des rouleaux, sans mise ni gain) et permet d’**exporter le modèle en GLB**.

## Commandes

```bash
npm install
npm run dev        # serveur de développement Vite
npm run typecheck  # vérification TypeScript stricte (tsc -b)
npm run lint       # ESLint
npm run build      # typecheck + build de production dans dist/
npm run preview    # sert le build localement
```

Déploiement : chaque push sur `main` déclenche `.github/workflows/deploy.yml`, qui vérifie les types, construit le site et le publie sur GitHub Pages (source : GitHub Actions).

## Structure du projet

```
src/
  config/          paramètres (qualité graphique, joueur, textes du jeu)
  data/            données déclaratives du hall (taille, spawn, machines à sous)
  economy/         portefeuille virtuel (Zustand) et formatage des Royal Chips
  game/            moteur : Game.ts, store UI, entrées, systèmes (joueur, collisions, interaction)
  three/
    core/          renderer, post-processing, environnement HDRI procédural
    materials/     bibliothèque de matériaux PBR + textures procédurales (canvas)
    models/        modèles 3D : SlotMachine, Chandelier, mobilier
    scenes/        scènes 3D : HallScene
    utils/         export GLB (GLTFExporter)
  ui/              composants React (menu, HUD, pause, fiche machine, contrôles tactiles)
  styles/          CSS (thème sombre et or, mise en page responsive)
.github/workflows/ déploiement GitHub Pages
server/            (à venir) serveur multijoueur Node.js + Socket.IO
```

Séparation prévue pour la suite : `game/systems/` accueillera la logique des jeux, `three/scenes/` les autres salles, `net/` le client Socket.IO, `three/animations/` les animations dédiées.

## Modèles 3D et GLB

Blender n’est pas disponible dans l’environnement de développement cloud. Les modèles sont donc **construits par code avec Three.js** : de vrais meshes (géométries arrondies, cylindres, tores, `InstancedMesh`) et des matériaux PBR, jamais des images 2D. Les textures (marbre, tapis, enseignes, rouleaux) sont générées sur des canvas.

Chaque machine à sous est un `THREE.Group` exportable en `.glb` : dans le jeu, approchez-vous d’une machine, appuyez sur `E` (ou « Interagir » sur mobile), puis « Exporter en GLB ». Le fichier s’ouvre dans Blender ou tout visualiseur glTF. La fonction réutilisable est `downloadObjectAsGLB()` dans `src/three/utils/glbExport.ts`.

## Qualité graphique

Le menu pause propose quatre niveaux appliqués immédiatement : résolution de rendu, reflets au sol (Reflector), ombres, bloom et intensité de l’environnement. Le niveau par défaut est choisi selon l’appareil (tactile / nombre de cœurs).

## Notes de développement

- Un outil de développement `window.__royale` (téléportation, lecture de l’état du joueur) n’existe qu’en mode `npm run dev` ; il est absent du build de production.
- `?touch=1` dans l’URL force l’interface tactile (tablettes hybrides, tests).
- Le fichier `package-lock.json` n’est pas versionné ; la CI installe les dépendances avec `npm install`.
