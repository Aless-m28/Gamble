# Phase 30 — Tables 3D dédiées, soir d’exhibition et Roue du Grand Soir

## 1. Tables 3D dédiées (fermeture de la Phase 29)

- **Table de Pai Gow** dans **Le Lagon** (`lagoon-paigow`, position 72 / 18,6) : table GLB `poker_table` avec chaises et jetons, croupier GLB animé `lagoon-paigow-dealer` derrière la table.
- **Table de Chemin de fer** dans le **Salon VIP** (`vip-chemin-fer`, position 35 / -20,6) : table GLB `baccarat_table` avec chaises, sabot et jetons, croupier GLB animé `chemin-de-fer-dealer`.
- **Interaction** : viser la table affiche « Jouer au Pai Gow — … » ou « Jouer au Chemin de fer — … » ; `E` ouvre le jeu dans une fenêtre par-dessus la scène, la caméra bascule au-dessus de la table (`tableCamera.focus`, vue poker pour le Pai Gow, baccarat pour le Chemin de fer), puis « Fermer la table » rend la vue et la marche.
- **Vérifié sur le site déployé** : Chemin de fer au VIP — prompt affiché, `E` ouvre « Table 3D · Chemin de fer · VIP », un coup joué depuis cette table (captures `p30-chemin-table.png`, `p30-chemin-launch.png`, `p30-chemin-win.png`).
- **Non vérifié sur le déployé** : le clic sur la table de Pai Gow au Lagon n’a pas été refait à la marche (table visible dans `p30-paigow-table.png`, même code d’interaction que le Chemin de fer, testé en test unitaire `phase30.test.ts`).

## 2. Soir d’exhibition Hold’em (fermeture de la Phase 29)

- Pendant Le Grand Soir (20 h–23 h, ou `?p29=21`), la table Hold’em 6-max utilise les **5 IA fortes** : Sonia la Légende (mathématique), Marco « Lux » (agressif), Dorian Bluff (bluffeur), Comtesse Vera (prudent), Aurélien du VIP (mathématique).
- **Plafond de relance** : 400 jetons hors soir, **1 000 jetons** le soir ; les IA du soir relancent plus large (fraction du pot ×1,3, seuils de relance abaissés, jusqu’à 7 relances par rue au lieu de 5).
- Hors soir : line-up normal (Comtesse Vera, Marco « Lux », Dorian Bluff, Prof. Ada, Bruno Tonnerre), plafond 400, aucun message d’exhibition.
- **Vérifié sur le site déployé** :
  - `?p29=21` : message « Soir d’exhibition : 5 IA fortes, plafond de relance 1 000 jetons, relances plus larges. » ; session 6-max lancée, les 5 adversaires affichés sont Sonia la Légende, Marco « Lux », Dorian Bluff, Comtesse Vera et Aurélien du VIP (capture `p30-exhibition-soir.png`).
  - URL sans `?p29` à 06 h (heure réelle hors plage) : pas de message d’exhibition, line-up normal, roue affichée « Hors du Grand Soir : la roue est fermée ». Les captures `?p29=21` datent de l’heure forcée ; le libellé actif « Soir d’exhibition » dans l’en-tête de session a été corrigé après la mesure (voir Limites).
- Tests déterministes : plafond 1 000 le soir / 400 hors soir ; sur 200 mains avec les mêmes graines, les pots du soir sont supérieurs de plus de 5 % aux pots normaux.

## 3. Roue du Grand Soir, 6 succès et 1 quête du jour

- **Roue du Grand Soir** (`src/games/phase29/roueSoir.ts`, visible dans la section Phase 29 du hub et dans le tiroir « Salles & nouveaux jeux ») : 12 secteurs équiprobables (×0, ×0,5, ×1, ×2, ×3), mise fixe 20 RC. **RTP théorique 91,67 %**, mesuré sur 100 000 tours dans le test.
- Ouverte seulement pendant Le Grand Soir ; hors plage, bouton désactivé et message « Hors du Grand Soir : la roue est fermée (ouvre à 20 h). »
- **Vérifié sur le site déployé à 21 h forcée** : tour joué, « Gagné : +20 RC nets (×2) », « Secteur 4/12 · ×2 · retour 40 RC » (capture `p30-roue-soir.png`).
- **6 succès** `ach-p30-*` : table 3D (1 et 5 parties), roue (1 tour, 3 tours, 1 gain), gain net pendant Le Grand Soir.
- **1 quête du jour** `d-grand-soir-1` : « Lancer la Roue du Grand Soir pendant Le Grand Soir » (compteur `grandSoirPlays`, 220 RC, 45 XP).
- Les parties de Pai Gow et Chemin de fer alimentent maintenant la carrière (`recordPaiGow`, `recordChemin`) et les succès ; l’ouverture depuis une table 3D alimente `table3dPlays`.

## 4. Gains, jackpot ×2 et lots ×2 vérifiés (site déployé, `?p29=21`)

- **Chemin de fer (depuis la table 3D du VIP)** : mise 10 RC sur Ponte. Coup perdu (−10 RC), puis coup gagné : message « Gagné : +10 RC ». Historique du portefeuille : **« Chemin de fer · gain +20 RC »** (mise de 10 rendue + gain de 10), plus « Succès : Table dédiée +150 RC ». Capture `p30-wallet-history.png`.
- **Pai Gow (hub)** : mise 10 RC. Coup perdu (−10 RC), puis coup gagné : message « Gagné : +10 RC nets (commission 5 % comprise) ». Historique : **« Pai Gow poker · gain +20 RC »** (le crédit entier de 20 RC inclut la mise de 10 et le gain net de 9,5 arrondi à 10 par le portefeuille). Succès « Premier partage » et « Le joker et la maison » crédités séparément.
- **Lots du tournoi ×2** : onglet Tournois du hub à 21 h forcée, le tournoi Blackjack Rush affiche « Prix : 1 400 / 600 / 200 RC » au lieu de 700 / 300 / 100.
- **Jackpot ×2** : l’indicateur « Grand Soir · contribution ×2 » est ajouté au panneau du jackpot des machines. Vérifié par test déterministe : à graine et mise égales, la contribution de `resolveSpin` à 21 h vaut exactement deux fois celle de 12 h ; le doublement n’a pas été mesuré par un tour réel sur le déployé.

## 5. Fluidité (site déployé, `?perf=1&p29=21`, qualité « Faible (auto) »)

| Indicateur | Phase 29 | Phase 30 |
| --- | --- | --- |
| Construction de la scène | 631 ms (DOM 269 ms) | **591 ms** (DOM 273 ms ; coque 41 · salles 460 · plus lente slots 137 · final 89) |
| Draw calls hall, mode faible | 56 | **40** (9 598 triangles) |
| Draw calls / triangles du Lagon | 52 / 29 240 | **100 / 100 894** (budget 150 / 150 000 respecté) |
| Préparation au changement de salle | 0–0,2 ms | 0,20 ms (fondu 380 ms) |

Le hall reste sous 60 draw calls avec les tables 3D et les guirlandes du soir (masquées en mode faible). La scène reste sous 2 s.

## 6. Tests, build, poids

- `npm run typecheck` (`tsc -b`), `eslint` ciblé, `vite build` verts.
- **605 tests front / 55 fichiers** (dont 6 `phase30.test.ts`), **91 tests serveur** (dont 1 `p30.test.js`).
- JS initial **1 880 757 o** (gzip **544 523 o**) ; CSS 228 517 o (gzip 45 084 o). Phase 29 : JS 1 862 156 o (gzip 539 023 o), CSS 228 214 o (gzip 44 991 o).

## 7. Captures (`shots/p30-*`)

`p30-paigow-table.png` (table Pai Gow au Lagon, vue d’ensemble), `p30-chemin-table.png` (table Chemin de fer au VIP), `p30-chemin-launch.png` (jeu ouvert depuis la table), `p30-chemin-win.png` (gain +10 RC), `p30-wallet-history.png` (historique +20 RC), `p30-roue-soir.png` (Roue du Grand Soir ouverte, gain ×2), `p30-exhibition-soir.png` (Hold’em 6-max, 5 IA fortes du soir).

## 8. Non vérifiable ici / limites

- **Son** (musique plus dense du soir, annonces) non écouté ; réglages de volume non testés.
- **Foule et acquiescements en mouvement**, animation du croupier GLB, animation du bassin : non observés en mouvement (captures fixes uniquement) ; aucun FPS réel représentatif (VM en WebGL logiciel, 5–14 FPS mesurés).
- **Libellé « Soir d’exhibition » dans l’en-tête de session** : le drapeau `exhibition` n’était pas recopié dans l’état du store au démarrage ; il est corrigé dans `holdemStore.ts` (les 5 IA fortes et le plafond 1 000 étaient déjà actifs). Le libellé corrigé est à reconfirmer sur le déployé final.
- **Pai Gow depuis la table 3D** : pas de clic refait à la marche sur le déployé ; le Pai Gow a été joué depuis le hub.
- **Jackpot ×2** : vérifié par test déterministe et indicateur UI, pas par un tour de machine réel sur le déployé.
- **Quête du jour** : présente dans le catalogue et testée (compteur `grandSoirPlays`), pas réclamée depuis l’interface du déployé.
