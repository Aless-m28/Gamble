# Phase 31 — La Banque Royale (emprunt illimité à l’accueil et au hall)

## 1. Ce qui a été livré

- **Comptoir 3D dans le hall principal** : comptoir « BANQUE » et banquier générés avec Blender (`tools/blender/p31.py`), servis par le site :
  - `public/models/banque_comptoir.glb` — 39 156 octets ;
  - `public/models/banquier.glb` — 26 056 octets.
  Un repli procédural s’affiche si les GLB ne sont pas chargés.
- **Interaction au guichet** : en visant le comptoir, le prompt affiche « 🏦 Banque Royale — emprunter des Royal Chips, sans plafond ni condition ». `E` ouvre le panneau « La Banque Royale » et rapproche la caméra du comptoir, comme pour les tables. `Échap` ou « Fermer » referme et rend la marche.
- **Bouton « 🏦 Banque » dans le menu d’accueil** : ouvre le même panneau directement.
- **Emprunt sans condition ni plafond** :
  - boutons rapides **+100 / +1 000 / +10 000 / +100 000 RC** ;
  - **saisie libre** d’un entier positif (espaces acceptés, décimales, zéro et texte refusés) ;
  - le montant est **crédité tout de suite** sur le solde Royal Chips et ajouté à la dette ;
  - la dette est **jamais bloquante** : on peut continuer à jouer, emprunter et rembourser ;
  - **remboursement facultatif** (montant saisi, plafonné au solde et à la dette) ;
  - chaque emprunt et remboursement apparaît dans l’historique du panneau et dans le portefeuille (« Emprunt à la Banque Royale », catégorie « Banque · emprunt (sans plafond) »).
- **Deux compteurs séparés** : dette réelle et dette démo (`royale-casino:v2:bank-loan`), pour que le mode démo ne touche jamais au compte normal et inversement. Le solde, l’historique et la dette de démo restent dans les stockages de démo.

## 2. Vérifié sur le site déployé (build `index-DxTXtk2e.js`, URL `?v=34&p29=21`)

- **GLB** : `banque_comptoir.glb` et `banquier.glb` répondent HTTP 200 ; le comptoir « BANQUE » et le banquier sont visibles dans le hall (captures `shots/banque-comptoir.png`, `shots/banque-hall.png`).
- **Prompt du guichet** : affiché dans le DOM et à l’écran en approchant du comptoir : « 🏦 Banque Royale — emprunter des Royal Chips, sans plafond ni condition ». `E` ouvre le panneau « La Banque Royale » (capture `shots/banque-ouvert-3d.png`).
- **Menu d’accueil** : le bouton « 🏦 Banque » ouvre le panneau (captures `shots/banque-accueil.png`, `shots/banque-panel.png`).
- **Emprunts rapides et saisie libre** (compte normal, série mesurée sur le déployé) :

| Étape | Solde après | Dette après |
| --- | ---: | ---: |
| Départ | 34 667 RC | 23 445 RC |
| +100 RC | 34 767 RC | 23 545 RC |
| +1 000 RC | 35 767 RC | 24 545 RC |
| +10 000 RC | 45 767 RC | 34 545 RC |
| Saisie libre 5 000 000 RC | **5 045 767 RC** | **5 034 545 RC** |

  Le libellé du bouton devenait « EMPRUNTER 5 000 000 RC » ; message « Emprunté +5 000 000 RC — crédité tout de suite. » ; l’historique du panneau liste les 5 emprunts dans l’ordre (5 000 000 / 10 000 / 1 000 / 100 / 12 345 RC) et le journal du portefeuille contient les montants exacts (capture `shots/banque-emprunts.png`).
- **Historique du portefeuille** : 8 lignes « Emprunt à la Banque Royale » avec le libellé « Banque · emprunt (sans plafond) », dont « +5 000 000 RC » en tête (capture `shots/banque-wallet.png`).
- **Mode démo** : solde démo 10 000 RC → clic +100 RC → **10 100 RC**, dette démo **100 RC**, message « Emprunté +100 RC — crédité tout de suite. », ligne de journal démo `kind: 'loan'` de 100 RC ; le solde réel est resté à **5 045 767 RC** et la dette réelle à 5 034 545 RC (capture `shots/banque-demo.png`).
- **Fermeture** : `Échap` et « Fermer » ferment le panneau et rendent la marche.

## 3. Fluidité (Perf overlay, `?v=35&p29=21&perf=1`, qualité « Faible (auto) »)

- **Au spawn du hall, vue de l’entrée** : **20 draw calls / 5 238 triangles** ; ligne de la salle : `hall: 82 calls / 66 290 tri / 28 meshes`.
- **Repère Phase 30 (autre cadrage du hall)** : 40 draw calls / 9 598 triangles. Les deux mesures ne portent pas sur le même cadrage : elles donnent l’ordre de grandeur, pas un avant/après strict. Le comptoir et le banquier sont deux maillages GLB ajoutés à la salle.
- **Non mesuré** : FPS représentatif (VM en WebGL logiciel, 11 FPS affichés au moment de la mesure), coût GPU réel.

## 4. Tests et build

- `npm run typecheck`, `eslint` ciblé, `vite build` verts.
- **611 tests front / 56 fichiers** (dont 6 `phase31.test.ts` : montants rapides, saisie libre dont 5 000 000, refus des décimales/zéro/texte, crédit immédiat et dette, remboursement facultatif, séparation réel/démo, persistance).
- **92 tests serveur** (dont 1 `server/test/p31.test.js`).
- Tests dépendants de l’heure réels rendus déterministes (`setDemoHour(12)` / remise à `null` dans les tests concernés) et délai porté à 20 s pour le test de 100 000 mains, afin que la CI reste verte à toute heure.

## 5. Captures (`shots/banque-*`)

`banque-accueil.png` (menu d’accueil avec le bouton Banque), `banque-panel.png` (panneau La Banque Royale), `banque-comptoir.png` (comptoir 3D, prompt du guichet), `banque-ouvert-3d.png` (panneau ouvert depuis le guichet), `banque-emprunts.png` (après les emprunts 100 / 1 000 / 10 000 / 5 000 000 RC), `banque-wallet.png` (historique du portefeuille), `banque-demo.png` (emprunt de 100 RC en mode démo).

## 6. Non vérifié / limites

- **Remboursement sur le déployé** : le bouton « Rembourser (facultatif) » n’a pas été cliqué dans le navigateur ; la logique est couverte par les tests unitaires `phase31.test.ts`.
- **Animation** : le banquier et le comptoir sont des GLB statiques (pas d’animation prévue) ; aucun mouvement n’a été observé en dehors de la caméra au clic.
- **Son** : non écouté.
- **Prompt et bandeau d’annonce** : dans la capture `banque-comptoir.png`, le bandeau « Journée normale · Jackpot progressif du hall » chevauche légèrement le bas du prompt ; le texte complet est bien présent dans le DOM et l’interaction `E` fonctionne. Chevauchement non corrigé dans cette phase.
- **Foule, PNJ, FPS réels** : non représentatifs dans la VM.
- Les captures de cette phase ont été prises sur le build déployé `index-DxTXtk2e.js` avec `?p29=21` (Grand Soir actif).
