# Phase 20 — La Carrière et la Salle Prestige (monnaie virtuelle uniquement)

## 1. Réparation WebGL et profil démo

### Gel WebGL après la Phase 19 — cause et correctif

- **Cause** : en développement, `React.StrictMode` montait deux fois l’effet de `App.tsx`. Chaque montage créait un moteur `Game.create(canvas)` complet (renderer WebGL, post-traitement, scène 3D) sur le même canvas. Deux moteurs et deux boucles de rendu tournaient en parallèle, puis les onglets de prévisualisation 3D multiples saturaient le GPU logiciel : le rendu se figeait après quelques interactions (roulette 3D).
- **Correctif** (`src/ui/App.tsx`) : moteur unique partagé via `gameBoot` (promesse, instance, compteur `consumers` et libération différée). Le premier montage crée le moteur, le remontage StrictMode réutilise la même instance ; la libération n’a lieu que lorsque le dernier consommateur disparaît.
- **Vérification navigateur** : roulette 3D (tour complet, bille animée, résultat `19` puis `Rouge +20 RC rendus`), blackjack 3D, poker 3D et salle des machines rendus normalement dans un onglet unique. Captures : `shots/p19-roulette3d.png`, `shots/p20-roulette3d-spin.png`, `shots/p20-roulette3d.png`, `shots/p20-blackjack.png`, `shots/p20-poker.png`, `shots/p20-slots.png`.

### Statistiques de profil en mode démo

- Profil séparé `demoProfile`, persisté sous `royale-casino:v2:profile-demo` (`src/progression/profileStore.ts`).
- En démo, `recordGame`, les actions de profil et l’affichage (`useActiveProfile`, `useActiveServer`) utilisent ce profil démo ; le portefeuille réel et le profil réel ne bougent pas. Les historiques démo (`useDemoLedger`, machines et tables) alimentent le profil démo (XP, parties, gains, succès, historique).
- La boutique en démo utilise `useBankBalance()`.

## 2. Carrière solo « Devenir un habitué »

- **10 chapitres** scénarisés (`src/games/phase20/career.ts`) avec Camille (physionomiste), Marcel (croupier) et Mme Royale (patronne) : gains nets au blackjack, session de roulette gagnante, découverte du Salon Astral, top 3 en tournoi, main de Hold’em, jackpot, poker vidéo, niveau 5, 3 manches en Salle Prestige, 1 000 RC misés en Salle Prestige.
- Objectifs concrets et variés, toujours jouables en démo, mesurés par rapport à une ligne de départ (sauf objectif de niveau, absolu).
- **Récompenses** : 3 850 RC virtuels au total + 4 cosmétiques (`title-regular`, `frame-royal`, `emote-royal`, `title-hall`). Aucun achat réel.
- Un chapitre validé crédite la récompense et ouvre le suivant. Un bouton « Rejouer le chapitre » relance un chapitre terminé (objectif à refaire, **sans nouvelle récompense**).
- Progression persistée (`royale-casino:v2:career`), page dédiée « Carrière » dans le menu principal et la pause (`src/ui/phase20/CareerPanel.tsx`, styles `src/styles/phase20.css`) : état des chapitres, textes d’ambiance, barres de progression, récompenses, récapitulatif (chapitres, manches, gains, Prestige, rejeux), état de déverrouillage de la Salle Prestige.
- Intégrations : tables (`tableStore`), machines (`slotStore`), astral (`p12Store`, `astralStore`), tournois, Hold’em, poker vidéo, entrée en Prestige.

## 3. Salle Prestige

- **Nouvelle 13e salle** (`src/data/rooms.ts`) : `prestige`, bornes X 40–56, Z 3–22, porte sud x=47 (largeur 4), arrivée (47 ; 5,5 ; regard vers +Z), carte 9 × 3 `{col: 7, row: 2, span: 2}`, accent `#e6c15c`, brume `#0b0a12`.
- **Accès** : niveau 5 **ou** 2 chapitres de carrière terminés (`isPrestigeUnlocked`). Accès bloqué sur la carte (cadenas + message), à la téléportation et à la porte (le joueur est refoulé dans le couloir avec un message) tant que la condition n’est pas remplie. Retour possible vers le hall par la carte ou à pied.
- **Ambiance** : marbre noir, lambris ébène, dorures, velours pourpre, cristal ; tapis central, 6 colonnes, 3 lustres à couronnes de cristal, 2 banquettes, 4 écus muraux, rideaux et enseignes/écrans.
- **Trois tables à hautes limites** : `prestige-blackjack` (50–2 500 RC), `prestige-roulette` (25–5 000 RC), `prestige-poker` (25–500 000 RC), limites appliquées par `tableLimitsFor(kind, now, tableId)` ; les tables classiques gardent leurs limites.
- **Croupier privé** : PNJ `prestige-dealer` (tenue de croupier) devant la table de roulette centrale.
- **Modèles Blender dédiés** (`tools/blender/p20.py`, ajouté à `build_all.py`) : `prestige_roulette_table`, `prestige_blackjack_table`, `prestige_poker_table`, `prestige_chandelier`, `prestige_column`, `prestige_lounge`, `prestige_carpet`, `prestige_wall_ornament` — 8 GLB Draco, repli procédural complet si un GLB est absent.
- **Budget** : mesure `__royale.perf()` dans le navigateur (repli procédural local, qualité Faible auto) : **66 draw calls** pour la Salle Prestige (budget ≤ 70), 43 maillages, ≈ 182 500 triangles. Les PNJ ne sont désormais affichés que dans la zone courante (`NpcSystem.setZone`), ce qui retire aussi les draw calls des autres salles. Les 4 PNJ statiques de la table de poker sont omis en Prestige pour tenir le budget.
- Le budget de session s’applique aussi en Prestige (règlement des tables via la banque et `useSessionStore`).

## 4. Finitions

- **8 nouveaux succès** (`src/progression/catalog.ts`, miroir serveur `server/src/progression.js`, contexte `careerSnapshot`) : Premier chapitre, Sur la voie de l’habitué, Habitué du Royale, Deuxième séance, Les portes dorées, Premiers pas au Prestige, Gros miseur du Prestige, Habitué du Prestige.
- Textes FR/EN (garde-fou i18n vert), page Carrière et carte bilingues.
- Textes « 12 salles » mis à jour en « 13 salles » (menu, pause, carte, crédits, enseigne du hall).
- **Tests** : **470 tests front / 42 fichiers** (459 existants + 11 nouveaux Phase 20) et **74 tests serveur**, tous verts. `tsc -b`, `eslint .` et `vite build` verts.
- Tests historiques adaptés : comptage 13 salles, et neutralisation des récompenses automatiques de succès/carrière dans les tests de soldes exacts (`tableStore.test.ts`, `phase19.units.test.ts`).

## 5. Non vérifié localement

- `bpy` n’est pas installé dans la VM locale : les 8 GLB `prestige_*.glb` sont générés par la CI (Blender 5.0.1) au déploiement. Le rendu local vérifié utilise le repli procédural ; la taille finale des GLB et le rendu avec les modèles Blender réels sont à confirmer sur le site déployé et dans les journaux CI (budget total GLB < 9 Mo ; 84 GLB existants ≈ 8,1 Mo, les 8 nouveaux modèles sont légers et compressés Draco).
- Fluidité GPU réelle non mesurée (rendu logiciel de la VM, ≈ 1,6 image/s).
