# Phase 55 — Poker entre amis 3D : vue du dessus par défaut et cartes lisibles

Correctif demandé après la phase 53 : en vue au siège, la caméra était trop loin de la table
et les cartes étaient difficiles à lire. Désormais la table de poker entre amis s'ouvre en
**vue du dessus**, cadrée sur le tapis, et les cartes sont agrandies.

## Ce qui change

- **Caméra** (`src/three/online/OnlinePokerScene.ts`) : la vue par défaut est `top`.
  - Caméra verticale au-dessus du centre de la table (`fov 45°`, axe vertical, aucun lacet
    ni roulis), distance calculée selon le ratio de l'écran pour cadrer tout le tapis, les
    cartes du joueur, les 5 cartes du tableau, le croupier au nord et les joueurs autour.
  - La suspension au-dessus de la table (`PokerLamp`) est masquée en vue du dessus pour ne
    jamais cacher le pot, le tableau ni les cartes.
  - Vue au siège conservée (plus proche : œil à 2,70 m, `fov 46°`) : bouton `Vue au siège` /
    `Vue de dessus` dans le HUD (testid `p2p-poker-camera`) et touche `V`.
  - Chaque nouvelle main (`handChanged`) et le rechargement repartent en vue du dessus.
- **Cartes** (`src/three/online/pokerTableLayout.ts`) : cartes agrandies à 0,36 × 0,52 m
  (contre 0,24 × 0,335 m), 5 cartes du tableau espacées de 0,40 m, écart des deux cartes
  du joueur calculé selon l'empreinte de la carte pour éviter tout chevauchement.
- **Lisibilité** (`src/three/materials/roomTextures.ts`) : `createPlayingCardTexture` accepte
  un style de police optionnel ; le poker entre amis utilise des coins de rang/couleur plus
  grands (rang 74 px, couleur 54 px, centre 150 px). Les autres tables gardent les valeurs
  par défaut (`PLAYING_CARD_TEXTURE` inchangé).
- **Éclairage** (`src/three/online/pokerSceneStage.ts`) : ambiance et appoint légèrement
  renforcés, cône de la suspension élargi pour que croupier et joueurs restent visibles
  autour du tapis en vue du dessus.
- **HUD** (`src/ui/online/Poker3DTable.tsx`, `src/styles/poker3d.css`) : bouton de bascule
  de vue, touche `V` (ignorée dans les champs de saisie). Les boutons Se coucher / Parole /
  Suivre / Tapis / Relancer et le clic sur les cartes ne sont pas modifiés.

## Vérification

- `npx tsc -b` vert ; tests ciblés `pokerTableLayout.test.ts`, `phase44.test.ts`,
  `phase45.test.ts` verts (45 tests).
- Local (qualité faible) : `__royalePoker3D.debug()` → vue `top`, œil `y 6,058`, `fov 45°`,
  47–49 draw calls (< 60). Bascule `Vue au siège` → `fov 46°`, œil `2,70 m` ; main suivante →
  retour automatique en vue du dessus.
- Captures locales : `shots/local-poker-top-hand.png`, `shots/local-poker-top-inprogress.png`,
  `shots/local-poker-showdown.png`.
- Aucun changement du moteur de jeu (`hostEngine.ts`, `types.ts`, `onlineLogic.ts`), du solo,
  du blackjack multi, des autres tables, des salles, des succès, de la carrière, de la boutique
  ni des Soirées. Machines à sous et PNJ non touchés.
