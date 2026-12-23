# Phase 53 — Poker entre amis : vraie table de casino 3D

Le poker multi « entre amis » (P2P WebRTC, phase 45) abandonne son tapis DOM pour une
véritable scène Three.js dédiée : salle de jeu, table ovale en feutre, croupier qui distribue
depuis le sabot, adversaires assis autour, cartes droites et lisibles, jetons animés.
Aucune règle, aucun moteur de jeu et aucun fichier solo n'est modifié : l'hôte reste seul
maître de l'état (`src/net/p2p/hostEngine.ts`), le P2P reste sans serveur et les jetons
d'entraînement (JT) restent séparés du solde solo.

Fichiers :

- `src/three/online/pokerTableLayout.ts` — repères géométriques purs (table, 5 positions du
  tableau, 7 emplacements de sièges, spots de cartes/mise/tas, orientation des personnages).
- `src/three/online/OnlinePokerScene.ts` — scène 3D (salle, table, croupier, adversaires,
  chaises, cartes, jetons) et API `sync(poker, youId)` / `dispose()`.
- `src/ui/online/Poker3DTable.tsx` — canvas 3D + HUD (statut, sièges, résultat, actions au clic).
- `src/ui/online/OnlineTable.tsx` — utilise `Poker3DTable` pour le poker ; blackjack inchangé.
- `src/styles/poker3d.css` — styles de la table 3D et du HUD.
- `src/three/online/__tests__/pokerTableLayout.test.ts` — tests des repères (cartes du
  tableau, sièges, spots, orientation).
- `src/games/__tests__/phase44.test.ts`, `src/net/__tests__/phase45.test.ts` — les contrôles
  des clés de cartes du multi pointent désormais sur les clés 3D préfixées par la main.

## Ce qui est en place

| Exigence | Mise en œuvre |
| --- | --- |
| Table crédible | Salle avec tapis de sol, murs, lambris, enseigne « ROYALE POKER » ; table ovale à pied central posé au sol (socle, colonne, caisse, liserés dorés), bordure rembourrée en cuir extrudée, feutre vert texturé, ligne de mise et ligne de pot dorées, emblème « ROYALE », sabot et râtelier du croupier ; suspension verte, SpotLight avec ombres (qualité élevée) et PointLight d'appoint. |
| Croupier 3D | `buildSegmentedCharacter('dealer')` derrière la table (nord libre), toujours animé : respiration, regard, mélange au changement de main, geste de distribution à chaque carte, ramassage du pot. |
| Distribution réelle | Chaque carte naît au sabot (`SHOE_X`, `SHOE_Y`, `SHOE_Z`), glisse en cloche vers sa destination avec retournement à l'arrivée : une par une vers chaque joueur (trous `h-<main>-<siège>-<j>`), puis flop, turn et rivière au centre. |
| Cartes droites et lisibles | Les 5 cartes du tableau sont à `x = (i − 2) × 0,30`, `z = −0,28`, toutes à `rotation.z = 0`, posées à plat (`rotation.x = ±π/2`, retournement temporaire uniquement). Aucune carte n'est tournée à 90° ni empilée. Les cartes fermées sont devant le siège, espacées de 0,264 m (largeur 0,24 m). |
| Pas de reste de la main précédente | Clés préfixées par le numéro de main (`h-<main>-…`, `b-<main>-…`) ; au changement de main, `clearCards()` / `clearChips()` vident tout, puis les cartes du nouveau coup repartent du sabot. Un joueur couché perd ses cartes. |
| Jetons 3D animés | Un seul `InstancedMesh` (360 jetons max, couleurs par instance) : tas de cave devant chaque joueur, mise poussée devant le joueur (spot de mise), puis envoyée au pot au centre (emplacements en grille 3 × 3 sans chevauchement), enfin ramassée par le ou les gagnants à la fin de la main. |
| Animation par étapes | Distribution des cartes, mises (poussée → pot), enchères (geste du joueur dont c'est le tour), abattage (retournement progressif des cartes révélées), ramassage. Le HUD et les boutons d'action restent des éléments DOM : le joueur local peut toujours cliquer (Se coucher, Parole, Suivre, Tapis, Relancer). |
| Joueurs assis | 5 adversaires `buildSegmentedCharacter('bot-sit')` sur leur chaise (7 chaises identiques en `InstancedMesh`), buste au-dessus du tapis, bras posés sur la table, regard vers le centre ; gestes de mise et de tour. Le joueur local n'a pas de corps (caméra derrière lui). |
| Qualité faible | Décor secondaire retiré, adversaires fusionnés en un maillage chacun, sans ombres dynamiques : **53 appels de dessin / 17 191 triangles** (budget < 60 appels). Qualité élevée : **132 appels de dessin / 124 915 triangles** (budgets ≤ 150 / ≤ 150 000), seuls le torse et la tête des personnages projettent une ombre. |

## Notes techniques

- Layout pur dans `pokerTableLayout.ts` : `BOARD_CARD_POSITIONS`, `slotForSeat`,
  `holeCardPositions`, `betSpot`, `stackSpot`, `stackOffset`, `seatFacing`. Le joueur local
  occupe toujours l'emplacement sud (0) ; les 2 à 6 joueurs se répartissent selon
  `SLOT_ORDER`, le nord reste libre pour le croupier.
- Les cartes utilisent `createPlayingCardTexture` et le dos `shop39CardBack()` (boutique
  existante) ; les matériaux avant sont mis en cache par carte.
- Débogage local : `window.__royalePoker3D.debug()` renvoie `{ stats, quality, handNo, cards,
  chips, anchors, dealer, seated }` (utilisé pour les mesures et les captures).
- Aucun import du portefeuille, du profil solo ou de la boutique dans le multi ; aucun
  changement dans `hostEngine.ts`, `types.ts`, `onlineLogic.ts`, les jeux solo, les autres
  tables, les salles, les succès, la carrière, la boutique, la Banque Royale, le jackpot perso
  ou les Soirées du casino.
