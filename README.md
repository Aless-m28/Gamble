# Royale Casino

Casino 3D multijoueur jouable dans le navigateur (PC et mobile), en **monnaie virtuelle uniquement** : les Royal Chips sont offerts et n’ont aucune valeur réelle. Aucun dépôt, aucun retrait, aucun paiement.

Le frontend est un site statique (React + TypeScript + Vite + Three.js + Zustand) déployé sur GitHub Pages. Le futur serveur multijoueur (Node.js + Socket.IO, autoritaire) vivra dans un dossier séparé `server/` du même dépôt et sera hébergé ailleurs que sur Pages.

## État actuel — Phase 4a : roulette, blackjack et baccarat jouables

### Les 10 salles

Le casino est un bâtiment 3D de 80 m × 49 m relié par un couloir central, l’**Avenue Royale** (tapis de velours, lustres, piliers, enseignes lumineuses au-dessus de chaque porte, écrans d’information, bancs, PNJ qui déambulent). Chaque salle a son sol, ses murs, son éclairage, son enseigne et son ambiance propres :

| Salle | Contenu |
| --- | --- |
| **Hall Principal** | Accueil, marbre en damier, lustres monumentaux, comptoir d’accueil, banquettes, bornes d’information |
| **Salle des Machines à Sous** | Les **10 machines jouables**, chacune avec son modèle 3D distinct (couleurs, enseigne, symboles, ornements de bandeau, médaillons latéraux, néons) |
| **Salle de Blackjack** | 3 tables de blackjack (cartes, sabot, jetons, chaises), croupier et joueurs décoratifs |
| **Salle de Poker** | 3 tables de poker sous suspensions, cartes communes et jetons |
| **Salle de Roulette** | 3 tables de roulette européenne avec roue 3D animée (rotor numéroté, bille en orbite) et tapis de mise |
| **Salle des Dés (Craps)** | 2 tables de craps, dés géants, sculpture de dés |
| **Salle des Tournois** | Scène surélevée, écran de classement, pupitre, rangées de sièges, faisceaux lumineux, faisceaux lumineux |
| **Salon VIP** | Baccarat, velours rouge, lustres, coin salon, champagne, statue dorée, cordons |
| **Bar Le Royale** | Comptoir, 5 tabourets, contre-bar avec 66 bouteilles instanciées, tireuses, tables hautes, juke-box, néon |
| **Espace Social** | Fontaine des vœux animée, quatre coins salon, vitrine des trophées, écrans muraux |

- **Plan du casino** : bouton « Plan du casino » dans le menu principal et dans la pause. Il affiche les 10 salles sur une carte et permet de **s’y téléporter instantanément**.
- **HUD de salle** : nom de la salle en cours et **mini-boussole** (la flèche indique le nord du casino) en jeu.
- **Tables et objets interactifs** : chaque table, comptoir, fontaine, vitrine, scène et l’accueil est approchable avec une invite cohérente (`E` sur PC, bouton Interagir sur mobile) affichant le nom et la règle en une ligne. Les tables de roulette, de blackjack et de baccarat **ouvrent un vrai jeu** (voir ci-dessous). Les tables de poker et de craps, le bar, la fontaine, la vitrine, la scène, le coin salon et l’accueil ouvrent une fiche **« Disponible à la Phase 4 »** : aucun bouton factice, aucun Royal Chip engagé.
- **PNJ décoratifs** : marcheurs dans le couloir, le hall et la salle des machines ; joueurs assis aux tables de blackjack, poker, roulette, craps, baccarat et au bar ; croupiers, barman, intervenant sur scène et invités debout. Animations simples (marche, rebond, oscillation). Ils ne bloquent pas le joueur.
- **Décor** : fontaine animée, statues, jardinières, écrans LED, vitrines, néons, lustres et suspensions.
- **Collisions** : murs, cloisons, portes (ouvertures de 3,6 à 5 m), tables, comptoirs, mobilier et bornes bloquent le joueur ; les 10 salles et le couloir sont entièrement parcourables à pied.
- **Qualité Faible / Moyenne / Élevée / Ultra** respectée partout : reflets au sol (uniquement dans le hall et le couloir, et seulement en Élevée / Ultra), ombres, bloom, lumières d’appoint. Seule la salle du joueur (et les salles proches de sa porte dans le couloir) est rendue à chaque image ; les bouteilles du bar et les cristaux des lustres sont instanciés.
- **Contrôles conservés** : ZQSD / WASD, souris, `E`, `Échap` ; mobile : joystick, regard tactile, bouton Interagir. `Échap` ouvre la pause, ferme les modales et la fiche Phase 4 sans casser l’état.
- **Machines à sous (Phase 2 conservée)** : on s’approche d’une machine, `E` glisse la caméra face à elle, `Échap` ou « Quitter » rend la caméra au joueur au même endroit. Rouleaux 3D qui tournent et s’arrêtent un par un, 5 lignes visibles, mise par ligne × lignes, gains, jackpot progressif (5 % de chaque mise, 3 symboles sur la ligne centrale), table de paiement, historique, sons synthétisés, export GLB.

### Les 10 machines de la spécification

Toutes exposées dans la salle des machines et **réellement jouables** avec le moteur générique de la Phase 2 et leur configuration propre (thème, symboles, bandes, table de paiement, mises, cagnotte de jackpot, musique) :

| Machine | Couleur d’accent | Jackpot de départ |
| --- | --- | --- |
| Classic Slots | rouge | 5 000 |
| Golden Fortune | or | 7 500 |
| Lucky Seven | vert | 6 000 |
| Dragon Treasure | émeraude | 8 000 |
| Royal Diamonds | bleu roi | 10 000 |
| Neon Nights | rose néon | 9 000 |
| Ancient Egypt | sable | 11 000 |
| Cosmic Jackpot | violet | 12 000 |
| Pirate Gold | ambre | 7 000 |
| Mythic Legends | pourpre | 15 000 |

Les configurations sont séparées dans `src/data/machines/` (1 fichier par machine) ; les emplacements dans `src/data/machines/placements.ts`.

## Jeux de table (Phase 4a)

Les tables de roulette (salle de roulette, 3 tables), de blackjack (salle de blackjack, 3 tables) et de baccarat (salon VIP) sont jouables avec de vrais calculs et des Royal Chips virtuels. `E` entre à table : la caméra passe sur la table en 3D, `Échap` ou « Quitter » rend la caméra au joueur au même endroit (impossible de quitter pendant une animation en cours).

| Jeu | Règles appliquées | Paiements |
| --- | --- | --- |
| **Roulette européenne** | 37 numéros (0 à 36), roue 3D qui ralentit, bille qui tombe dans la case, tapis cliquable, jetons 3D posés sur le tapis, historique des tirages | Plein 35:1, cheval 17:1, transversale et carré 8:1, douzaine et colonne 2:1, chances simples 1:1. **Perte simple** : le zéro fait perdre toutes les mises, y compris les chances simples (pas de mise en prison) |
| **Blackjack** | Sabot de 6 jeux (312 cartes), cartes 3D distribuées et retournées, croupier qui tire à 16 et reste à 17 (17 souple inclus), assurance 2:1, blackjack naturel 3:2, règle européenne **sans trou noir** si l’assurance est refusée | Tirer, rester, doubler, séparer (jusqu’à 4 mains, as séparés = une carte chacun), égalité = mise rendue |
| **Baccarat Punto Banco** | Sabot de 8 jeux, distribution animée de 2 puis 3 cartes, **table de tirage fixe complète** (Joueur sur 0-5, règles du Banquier selon la 3e carte) | Joueur 1:1, Banque 0,95:1 (commission 5 %), Égalité 8:1 ; en cas d’égalité, Joueur et Banque récupèrent leur mise |

- **Interface** : tapis / mains en HTML au-dessus de la vue 3D, gros boutons tactiles, sélecteur de jetons, mise totale, annuler / effacer / **mise max** / **mise répétée**, bandeau de gain ou de perte animé, historique des parties par table (conservé dans le portefeuille localStorage), modale « Règles ».
- **3D et sons** : cartes 3D créées pour la main (rang et couleur), jetons 3D sur le tapis, roue et bille animées, sons synthétisés de jetons, de cartes, de roue et de bille, résultats de gain / perte.
- **Économie** : le solde ne devient jamais négatif ; une mise n’est acceptée que si elle est couverte ; les parties de table sont enregistrées dans `tableHistory` (même sauvegarde localStorage que les machines à sous, rétrocompatible).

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

Le serveur autoritaire pourra réutiliser `resolveSpin()` tel quel. Côté client, `src/slots/slotStore.ts` orchestre uniquement l’affichage, le portefeuille et l’audio.

### Données pures des salles et des tables

| Fichier | Rôle |
| --- | --- |
| `src/data/rooms.ts` | plan du casino : 10 salles, bornes, portes, points d’arrivée, carte du menu, `getZoneAt()` |
| `src/data/tables.ts` | tables et objets interactifs : salle, type, nom, règle en une ligne, position |
| `src/data/machines/placements.ts` | emplacements des 10 machines dans la salle des machines |

### Tests unitaires (Vitest)

```bash
npm test
```

60 tests couvrent : la logique des machines (configurations, mises, rouleaux, lignes, jackpot, déterminisme, portefeuille, RTP sur 60 000 tours), les données des 10 salles (unicité, pas de chevauchement, portes dans les murs et non bloquées, points d’apparition, carte 7 × 3, `getZoneAt`), les emplacements des 10 machines (salle, espacement, porte dégagée, orientation) et les tables interactives (dans leur salle, espacées, invites avec règle et mention Phase 4).

## Économie Royal Chips

Solde de départ 10 000, sauvegardé dans le navigateur (`localStorage`), avec l’historique des 60 derniers tours, les cagnottes de jackpot par machine, la mise, les lignes et le réglage du son. Impossible de miser plus que son solde (bouton désactivé et contrôle dans la logique).

## Commandes

```bash
npm install
npm run dev        # serveur de développement Vite
npm run typecheck  # vérification TypeScript stricte (tsc -b)
npm run lint       # ESLint
npm test           # tests unitaires Vitest
npm run build      # build de production dans dist/
```

Déploiement : chaque push sur `main` déclenche `.github/workflows/deploy.yml`, qui vérifie les types, lance les tests, construit le site et le publie sur GitHub Pages (source : GitHub Actions).

## Structure du projet

```
src/
  audio/           synthétiseur Web Audio (rouleaux, gains, jackpot, musique)
  config/          paramètres (qualité graphique, joueur, textes du jeu)
  data/
    rooms.ts       plan du casino : 10 salles, portes, apparitions, carte
    tables.ts      tables et objets interactifs (nom, règle, Phase 4)
    hall.ts        point d’apparition historique du hall
    machines/      les 10 configurations + emplacements dans la salle
    __tests__/     tests des données de salles, machines et tables
  economy/         portefeuille virtuel persistant (localStorage) et formatage des Royal Chips
  game/            moteur : Game.ts, store UI, entrées, systèmes (joueur, collisions, interaction)
  slots/           logique pure des machines à sous + tests unitaires + slotStore
  three/
    core/          renderer, post-processing, environnement HDRI procédural
    materials/     matériaux PBR, textures procédurales, tuiles de symboles, textures des salles
    models/        SlotMachine, MachineCrest, SlotPaylines, Chandelier, Npc, mobilier
    scenes/
      HallScene.ts assemblage général (structure, salles, PNJ, animations)
      rooms/       kit de construction, structure, murs, props, 10 salles, PNJ
    utils/         export GLB (GLTFExporter)
  ui/
    MapModal.tsx   plan du casino avec téléportation rapide
    Phase4Modal.tsx fiche « Disponible à la Phase 4 »
    slot/          écran de jeu : SlotGame, SlotControls, PaytableModal, HistoryModal
    widgets/       widgets réutilisables : SymbolIcon, PaylineDiagram, ResultGrid, Stepper
    ...            menu, HUD (salle + boussole), pause, crédits, contrôles tactiles
  styles/          CSS (thème sombre et or, mise en page responsive, styles Phase 3)
.github/workflows/ déploiement GitHub Pages
server/            (à venir) serveur multijoueur Node.js + Socket.IO
```

## Modèles 3D et GLB

Blender n’est pas disponible dans l’environnement de développement cloud. Les modèles sont donc **construits par code avec Three.js** : de vrais meshes et des matériaux PBR, jamais des images 2D. Les textures (marbre, tapis, feutres, tapis de roulette/craps/baccarat, dés, cartes, enseignes, tuiles de symboles) sont générées sur des canvas.

Chaque machine à sous est un `THREE.Group` exportable en `.glb` : entrez dans une machine, puis cliquez sur « GLB » en haut de l’écran de jeu.

## Notes de développement

- Un outil de développement `window.__royale` (téléportation, téléportation par salle, lecture de l’état joueur / salle / machine / portefeuille, entrée directe dans une machine) n’existe qu’en mode `npm run dev` ; il est absent du build de production.
- `?touch=1` dans l’URL force l’interface tactile (tablettes hybrides, tests).
- Le fichier `package-lock.json` n’est pas versionné ; la CI installe les dépendances avec `npm install`.
- Le rendu WebGL logiciel (sans GPU) est très lent : sur une machine sans GPU, le chargement initial et l’animation des rouleaux prennent plus de temps réel que sur un appareil normal.
