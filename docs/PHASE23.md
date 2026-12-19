# Phase 23 — La salle des machines, refondue et magnifique

Objectif : transformer la salle des machines (la seule salle encore lourde) en un lieu calme, lisible et élégant, avec 12 machines, 4 nouvelles machines à vraies règles, un jackpot progressif commun, une petite mise en scène et une interface épurée. Les 13 salles, les 6 jeux, la carrière, la Ligue et les 488 tests front / 75 tests serveur restent verts.

## 1. Refonte de la salle des machines

- **12 machines** (au lieu de 13 empilées et 24 historiques) réparties en **3 rangées larges de 4** : rangée nord (mur du fond), îlot central et rangée sud, avec un passage central libre de 4 m devant la porte.
- **Une seule famille de meubles** : marbre noir (caisson, couronnement, fond de niche), laiton (plinthe, bandeaux, cadre de la fenêtre, encadrement d'écran), verre fumé (une vitre devant les rouleaux) et **3 variantes de couleur d'accent** (rose, violet, ambre) attribuées de façon déterministe.
- **Géométrie fusionnée et instanciée** : géométries statiques fusionnées par matière puis partagées entre toutes les machines de même largeur (`SlotMachine.ts`, cache `staticGeoCache`), matériaux d'accent et verre fumé partagés. Chaque machine ne garde que **1 maillage par matière statique + 1 écran + 1 maillage par rouleau** (8 draw calls pour 3 rouleaux, 10 pour 5 rouleaux).
- **Écrans en textures** : titre, solde, mise et gain sont dessinés dans un seul canvas (`512×192`) plaqué sur un plan ; plus aucune géométrie de LCD, de bandeau LED ou de lignes de paiement 3D.
- **Un seul tapis continu** (17,0 × 19,4 m) avec deux liserés en laiton, **3 suspensions douces** dans le plafond (une par rangée) et aucune petite objet décoratif.
- **Mise en scène minimale** : 4 sièges de bar devant les 4 machines de l'îlot central, un croupier-technicien en 3 maillages qui traverse lentement la salle, 2 écrans muraux en laiton affichant le jackpot commun en direct (texture canvas rafraîchie deux fois par seconde), enseigne unique « MACHINES À SOUS · 12 MACHINES · JACKPOT COMMUN ».
- **Son d'ambiance discret** : thème `slots` adouci (gain 0,45 → 0,26, souffle 700 → 600 Hz).

### Chiffres avant / après (salle des machines)

Mesurés par le test de budget visuel (`phase22.test.ts`, après fusion statique, machines incluses, hors shell/couloir) :

| Salle des machines | Avant (Phase 22) | Après (Phase 23) | Objectif |
| --- | ---: | ---: | ---: |
| Draw calls / maillages | 600 | **115** (décor 17 + 12 machines 98) | < 150 |
| Triangles | 500 356 | **8 226** | < 150 000 |
| Lumières | 2 | 3 | 3 douces |
| Machines | 13 | 12 | 12 |
| Matériaux (total) | — | 45 | — |

- **−80,8 % de draw calls** (600 → 115) et **−98,4 % de triangles** (500 356 → 8 226).
- Budget visuel mis à jour dans `artDirection.ts` : `maxSlotsMeshes = 150`, `maxSlotsTriangles = 150 000`, `maxLightsPerRoom = 3`.

## 2. Quatre nouvelles machines à vraies règles

Toutes ont une mise réglable, un tableau des gains lisible (modale), une animation de tour rapide, l'historique, le mode démo et un **RTP affiché**.

1. **Royal Five** (`royal-five`) — 5 rouleaux × 3 rangées, **10 lignes** de paiement, 6 symboles (pique, trèfle, cœur, carreau, étoile, couronne), paiements de 2 à 5 symboles alignés depuis la gauche. RTP affiché **95,0 %** (mesuré 94,99 % sur 100 000 tours).
2. **Double Bonus** (`double-bonus`) — 3 rouleaux, 5 lignes. 2 symboles Bonus ou plus dans la grille **multiplient les gains de lignes par 2** ; 3 Bonus ou plus ajoutent **7 × la mise totale**. RTP affiché **93,0 %** (mesuré 92,79 %).
3. **Couronne Expansible** (`expanding-crown`) — 3 rouleaux, 5 lignes. Une Couronne sur la rangée centrale **remplit toute sa colonne** avant le calcul des lignes. RTP affiché **95,0 %** (mesuré 95,04 %).
4. **Jackpot Commun** (`shared-jackpot`) — 3 rouleaux, 5 lignes. Chaque tour donne **une chance sur 5 000** (0,02 %) de remporter la cagnotte commune de la salle, indépendamment des rouleaux. RTP affiché **94,0 %** (mesuré 94,31 %, hors jackpot progressif).

### Jackpot progressif commun aux 12 machines

- Clé de portefeuille `room-jackpot`, **graine visible 5 000 Royal Chips**, contribution de **2 %** de chaque mise totale (route cuisine : 2 à 3 % selon la machine).
- **Les 12 machines alimentent la cagnotte commune** à chaque tour (`walletStore.applySpinStart`), y compris les machines classiques ; la machine `shared-jackpot` la déclenche au hasard et la remet à 5 000 RC (`applySpinSettle` route la cagnotte vers `room-jackpot`).
- Sauvegardes existantes compatibles : `sanitizeWallet` complète les cagnottes manquantes (4 nouvelles machines + `room-jackpot`) à partir des graines ; les anciennes valeurs sont conservées.

### Tests statistiques

`src/slots/__tests__/phase23.test.ts` simule **100 000 tours par nouvelle machine** (même générateur, mise par défaut, toutes les lignes) et vérifie que le RTP mesuré reste à ±3,5 points du RTP affiché :

| Machine | RTP affiché | RTP mesuré (100 000 tours) |
| --- | ---: | ---: |
| Royal Five | 95,0 % | 94,99 % |
| Double Bonus | 93,0 % | 92,79 % |
| Couronne Expansible | 95,0 % | 95,04 % |
| Jackpot Commun | 94,0 % | 94,31 % |

Autres tests : grille 5×3 et 10 lignes, règle du double bonus, expansion de colonne, déclenchement aléatoire du jackpot commun et remise à la graine, contribution des 12 machines, compatibilité des sauvegardes.

## 3. Interface des machines

- `SlotGame.tsx` : panneau épuré, titre + RTP affiché + tagline, jackpot en grosses valeurs au centre, solde en pastille, actions discrètes. **Plus de bannière de gain ni de grille en surimpression** : le gain est affiché **dans la scène**, sur l'écran de la machine (`setDisplay` → canvas du meuble : SOLDE, MISE, GAIN en 58 px), avec une seule ligne de résultat discrète sous le titre.
- `SlotControls.tsx` : pupitre conservé avec un **bouton Tour unique** large et clair (min-height 74 px), mise par ligne et lignes réglables, accès table de paiement et historique.
- `PaytableModal.tsx` : affiche le **RTP fourni par la machine** pour les 4 nouvelles machines (au lieu de l'énumération 3 rouleaux), une section **Règle bonus**, la règle du **jackpot commun** (graine, 1 chance sur 5 000) et le nombre de symboles de jackpot adapté (3 ou 5).
- `PaylineDiagram.tsx` et `ResultGrid.tsx` : schémas et grilles dynamiques 3 ou 5 rouleaux.
- `src/styles/phase23.css` importé dans `main.tsx`.

## 4. Six nouveaux succès (FR/EN, compatibles anciennes sauvegardes)

Dérivés des statistiques déjà présentes (aucun nouveau champ de sauvegarde nécessaire) :

| Succès | Condition | XP | Récompense |
| --- | --- | ---: | ---: |
| Habitué des rouleaux | 50 tours de machine à sous | 80 | 150 RC |
| Roi de la salle des machines | 150 tours de machine à sous | 140 | 300 RC |
| Dix gains sur les rouleaux | 10 tours gagnants aux machines | 70 | 120 RC |
| Gain royal sur les rouleaux | 500 RC sur un seul tour de machine | 90 | 180 RC |
| Double jackpot | 2 jackpots | 120 | 250 RC |
| Légende du jackpot | 5 jackpots | 180 | 500 RC |

- Ajoutés dans `src/progression/catalog.ts` et en miroir dans `server/src/progression.js` (nouvelle métrique `gameBestWin`).
- Traductions anglaises dans `src/polish/messagesContent.ts` (noms + descriptions) et `src/polish/messagesGame.ts` (noms des 4 machines, invitations, taglines, lignes de paiement).

## 5. Tests et garde-fous

- `npx tsc -b` vert, `npx eslint .` vert, `npx vite build` vert (asset `assets/index-*.js`).
- **499 tests front verts** (488 tests existants + 11 nouveaux tests Phase 23) sur 45 fichiers.
- **75 tests serveur verts** (`cd server && npm test`).
- Tests de budget visuel mis à jour : `phase22.test.ts` (12 machines, 115 meshes / 8 226 triangles / 3 lumières), `rooms.test.ts` (12 emplacements), `meta.test.ts` (3 rangées de 4, 12 machines).
- Stabilité : 5 fichiers de tests de tables figeaient implicitement l'heure réelle ; ils fixent désormais `Date.now` à midi pour rester verts quelle que soit l'heure de lancement (événements de salle 18h–23h).

## 6. Vérification sur le site déployé

- URL vérifiée : https://aless-m28.github.io/Gamble/?perf=1&p23=after (déploiement Pages run **#306**, succès, commit `a85058f` ; asset `assets/index-CxAfT4wO.js`).
- **Salle mesurée avec `?perf=1`** dans `window.__royalePerf.snapshot()` : **135 draw calls, 69 216 triangles, 115 meshes, 3 lumières** (budget : < 150 draw calls, < 150 000 triangles ; le test statique de la salle mesure 115 meshes / 8 226 triangles hors enveloppe de salle).
- **4 nouvelles machines jouées sur le site** : Royal Five (5 rouleaux, 10 lignes, RTP 95,0 %), Double Bonus (RTP 93,0 %, déclenchement du bonus doublé observé), Couronne Expansible (RTP 95,0 %), Jackpot Commun (RTP 94,0 %, cagnotte commune affichée à 5 001 puis 5 002 RC après les mises, graine 5 000 et 1 chance sur 5 000).
- Table des gains et historique ouverts et vérifiés (RTP, règle bonus, 1 tour enregistré dans l'historique).
- **Aucune erreur console** (console et `pageerror` surveillés pendant les ouvertures de machines, tours, table des gains et historique).

## 7. Captures

Dans `shots/` (dossier ignoré par git) : `p23-salle.png`, `p23-salle-refondue.png`, `p23-royal-five.png`, `p23-double-bonus.png`, `p23-expanding-crown.png`, `p23-shared-jackpot.png`, `p23-jackpot.png`, `p23-history.png`.

## 8. Limites et non vérifié

- La VM de test utilise un WebGL logiciel (~2–3 FPS) : la fluidité réelle (cible 60 FPS) n'a pas pu être mesurée sur GPU ; les compteurs draw calls / triangles / lumières et l'absence d'erreur console ont été vérifiés.
- Le jackpot commun se déclenche avec une probabilité de 1/5 000 par tour : en vérification réelle, la cagnotte et sa montée sont observées, mais le déclenchement naturel sur le site n'est pas garanti pendant une session courte (il est couvert par les tests déterministes).
- Les captures sont livrées dans le dossier de travail, pas versionnées dans le dépôt.
