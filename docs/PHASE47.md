# Phase 47 — Personnages 3D plus réalistes (assis aux tables + croupier)

Lot ciblé sur les personnages de table (`src/three/models/SegmentedCharacter.ts`,
`src/three/models/TableGames3D.ts`). Code Three.js procédural uniquement, aucune
texture, aucun fichier Blender importé. Aucune règle, aucun montant, aucun solde
modifié ; API publique de `SegmentedCharacter` conservée (`look` est optionnel).

## 1. Modélisation

- Silhouettes galbées par `LatheGeometry` (profils de révolution) : torse de veste
  cintré, jupe évasée, bras (deltoïde → biceps → coude), avant-bras, cuisses, tibias.
- Tête retravaillée : crâne, mâchoire, menton, pommettes, front, arcade sourcilière,
  orbites, oreilles + oreille interne, arête du nez, narines, lèvres supérieure et
  inférieure, joues. Les 4 coiffures et la barbe existantes sont conservées.
- Mains : paume, dos, pouce à deux phalanges, quatre doigts avec articulation.
- Un segment = un maillage fusionné à couleurs par sommet (`bake`) ; pivots inchangés
  (épaules, coudes, poignets, torse, cou, hanches, genoux). Les épaules, coudes et
  poignets tournent réellement dans les animations.
- Budget : plafond `SEGMENTED_MAX_SEGMENTS = 12` (12 debout, 8 assis, 6/4 en qualité
  faible). Géométries mises en cache par clé `role|look|palette|variante|qualité|
  override` et partagées entre personnages identiques ; un seul matériau
  `MeshStandardMaterial` partagé (couleurs par sommet, sans texture), reflets doux
  (`roughness` 0,56 / 0,7). Ombres existantes conservées, aucune passe de rendu ajoutée.
- Triangles mesurés : croupier détaillé ≈ 14 200–14 800, bot assis ≈ 12 400–13 000,
  version faible ≈ 1 550–2 050 (soit ~15 % du détaillé).

## 2. Looks (6 tenues)

| Look | Tenue | Détails |
| --- | --- | --- |
| `black` | Costume noir | gilet d'accent, chemise blanche, cravate ou nœud papillon, pochette |
| `navy` | Bleu nuit | veste bleu nuit, gilet bleu, chemise ivoire |
| `burgundy` | Bordeaux | veste bordeaux, gilet lie-de-vin |
| `vest` | Croupier à gilet | manches de chemise blanche, gilet ajusté, montre à gousset, nœud papillon doré |
| `dress` | Joueuse en robe | robe longue, épaules nues, ceinture et collier dorés, bracelet, escarpins assortis |
| `shirt` | Joueur en chemise | sans veste, col ouvert, pan de boutons, poche poitrine, bretelles |

Attribution aux tables (`TableGames3D.ts`) : croupier `vest` (costume noir `black`
au poker) ; les 4 bots de poker reçoivent `navy`, `dress`, `burgundy`, `shirt`.
Par défaut (`resolveLook`) : `vest` pour un croupier, cycle des 6 looks sinon, ce qui
laisse les personnages debout des salles compatibles (avec `paletteOverride`).

## 3. Animations

- **Respiration assise** : léger soulèvement du buste et des épaules (`torso.position.y`,
  `±0,006 m`), sans translation du bloc entier.
- **Inclinaison vers la table** : `torso.rotation.x` et inclinaison de la tête.
- **Distribution du croupier** (`DEAL_TIME = 0,72 s`) en deux temps : la main droite
  puise vers le sabot, puis balaye vers le joueur avec rotation du poignet ; la tête
  suit la main.
- **Ramassage des cartes** (`COLLECT_TIME = 0,85 s`) : main droite vers le tapis,
  retour vers le bord puis relèvement. Déclenché au changement de main de poker, à la
  fin d'une manche de blackjack et entre deux donnes de baccarat.
- **Pousser des jetons** : les deux avant-bras glissent vers l'avant, poignets ouverts.
- **Victoire discrète** : le bot se redresse, hoche la tête et lève un poing à hauteur
  d'épaule (remplace les deux bras levés).
- **À son tour** : regard alterné cartes/tapis, main qui hésite au-dessus du tapis.

## 4. Vérifications

- `npm run typecheck` : 0 erreur.
- `npm run test` : 71 fichiers, 807 tests verts (dont les 7 tests
  `SegmentedCharacter.test.ts` et les 4 tests `TableGames3D.roulette.test.ts`).
- `npm run build` : vert (avertissement `INEFFECTIVE_DYNAMIC_IMPORT` préexistant).
- Déploiement : voir version.json et le commit sur `main`.

## 5. Captures

(captures de la table de poker vue de dessus ajoutées après vérification en ligne)

## 6. Limites et suite

- Non couverts par ce lot : personnages debout dans les salles, joueurs à la roulette
  et aux machines. Ils profitent déjà des nouveaux volumes/looks par défaut, mais
  leurs animations propres restent à faire.
- Fluidité mobile et rendu réel non mesurés sur appareil physique ; le budget est
  vérifié par le nombre de segments, le cache de géométries et les triangles comptés.
