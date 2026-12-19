# Phase 21 — Nouveaux jeux et Ligue

**Monnaie virtuelle uniquement** : tous les Royal Chips sont virtuels et offerts (aucun dépôt, aucun retrait, aucun achat réel). Cette phase ajoute le baccarat punto banco complet et lisible, un craps honnête avec RTP expliqué, la saison 2 de la carrière « Devenir une légende », la Ligue hebdomadaire locale et 9 nouveaux succès (6 jeux/carrière + 3 Ligue), avec traductions FR/EN.

## 1. Baccarat Punto Banco complet et lisible

- **Moteur** (`src/games/baccarat.ts`) : sabot de **6 jeux (312 cartes)**, remélangé quand il reste moins de **52 cartes** ; règles exactes Punto Banco (Joueur tire à 5 ou moins et s'arrête à 6-7 ; Banque selon la table de tirage complète : tire à 5 ou moins, s'arrête à 6-7, reste sur 3 si la 3e carte du Joueur est un 8, etc. ; naturel 8/9 sans 3e carte).
- **Paiements** : Joueur 1:1, Banque 0,95:1 (**commission de 5 %**), Égalité 8:1 ; en cas d'égalité, les mises Joueur et Banque sont rendues.
- **RTP affichés** : Joueur **98,76 %**, Banque **98,94 %**, Égalité **85,64 %** — affichés dans l'en-tête du tapis, dans chaque zone de mise, dans l'écran d'accueil et dans les règles (`BACCARAT_RTP`, `BACCARAT_RTP_INFO`, `src/games/rtp.ts`).
- **Sabot visible** : le panneau « Sabot · 6 jeux » affiche un empilement de cartes, le nombre de cartes restantes sur 312 et le seuil de remélange (52) ; un message signale un nouveau sabot mélangé.
- **Croupier pas à pas** : `dealBaccarat` passe en phase `dealing` avec `baStep = 0` ; `advanceBaccarat` révèle les cartes une à une dans l'ordre Joueur, Banque, Joueur, Banque puis les 3e cartes éventuelles (600 ms par étape dans `TableGame.tsx`), puis règle la main automatiquement. Les cartes non encore retournées apparaissent face cachée, les totaux s'affichent dès que la main est complète et l'encart central indique la prochaine carte.
- **Historique B/P/T** : `baHistory` conserve les 30 dernières mains ; l'interface affiche une grille de perles en colonnes (B rouge / P bleu / T vert) et un tableau des mains (n°, totaux et nombre de cartes, résultat B/P/T, naturel, net).
- **3 IA par table** : `TableCompanions` place 3 joueurs IA autour de la table de baccara (comme sur les autres tables) ; la table du Salon VIP est déjà en 3D (GLB existants) et le tapis HTML reçoit un rendu procédural CSS soigné (feutrine, liseré, motifs) **sans aucun draw call WebGL supplémentaire**.
- **Limites, budget et démo** : limites `baccarat: 20–1000 RC`, budget de session suivi par `useSessionStore`, mode démo séparé, mises refusées hors limites/solde insuffisant ; le règlement passe par `bank().settleTableRound`.

## 2. Craps de casino honnête

- **Moteur** (`src/games/craps.ts`) : Pass Line / Don't Pass, point établi, relances, 7 ou 11 naturels au come-out, craps 2/3/12, 12 annule sur Don't Pass, cotes réelles (Odds Pass/Don't 2:1, 3:2, 6:5 et inverses), Place 6/8 ; un 7 en phase de point est un 7-out. Les dés sont tirés aléatoirement (`rollDice`, deux dés équilibrés) et le résultat 3D est exactement le tirage du moteur.
- **RTP affiché et expliqué** : `CRAPS_RTP` (Pass 98,59 %, Don't Pass 98,64 %, Odds 100 %, Place 6/8 98,48 %) et `CRAPS_RTP_INFO` affiché dans l'interface (`CrapsGame.tsx`, encart « RTP expliqué ») et dans les règles (`rtp.ts`) : 7/11 gagne 1:1 au come-out, 2/3/12 perd, puis le point doit être répété avant un 7 ; probabilités réelles des deux dés, aucun résultat truqué.
- **Dés animés** : dés 3D de la salle des dés (`TableGames3D.rollDice`), croupier animé, dés CSS de secours ; filet de sécurité de 2,1 s dans `TableGame.tsx` pour régler le lancer si le rendu 3D est lent.
- **Historique des lancers** : `crapsHistory` conserve 16 lancers ; l'interface affiche les 10 derniers (dés, total, événement, net).
- **Salle dédiée** : les 2 tables de craps restent dans la **Salle des Dés** (salle dédiée existante), avec 3 IA autour de la table.

## 3. Carrière saison 2 « Devenir une légende »

- **20 chapitres** dans `src/games/phase20/career.ts` : les 10 chapitres historiques (ids et objectifs inchangés) + **10 nouveaux chapitres 11 à 20** (`ch11-banquier-vip` … `ch20-devenir-legende`), scénarisés, avec objectifs variés : mains gagnantes au baccara, gains nets, naturels, lancers gagnants au craps, sessions de Ligue, paliers réclamés, manches Prestige.
- **Nouveaux personnages** : Aurélien (banquier du VIP), Inès (croupière du craps), M. Diamant (directeur des opérations), Sonia (ancienne légende du Royale), en plus de Camille, Marcel et Mme Royale ; dialogues FR/EN complets.
- **Récompenses** : **5 150 RC virtuels** sur la saison 2 (total carrière 9 000 RC) et **3 nouveaux cosmétiques** : titre `title-legende` (« Légende du Royale », débloqué par le succès des 20 chapitres), émotes `emote-legende`, cadre `frame-legende`. Aucun achat réel.
- **Compatibilité sauvegarde** : `sanitizeCareer` reconnaît les 20 chapitres ; une sauvegarde ayant terminé les chapitres 1 à 10 (ancien `activeIndex = -1`) reprend automatiquement au chapitre 11 (`activeIndex = 10`), sans perte de métriques ni de rejeu. Un joueur partiel reste sur son prochain chapitre non terminé.
- **Rejeu sans double récompense** : le système de rejeu existant s'applique aux chapitres 11 à 20 ; l'objectif est à refaire, `replays` s'incrémente, `completed` reste unique et aucune récompense n'est créditée une seconde fois.
- **Métriques** : `baccaratRounds/Wins/NetWon/BankerWins/Naturals`, `crapsRolls/Wins/NetWon`, `leagueSessions/Net/Tiers` ; les métriques de Ligue sont synchronisées depuis `leagueSnapshot` avant chaque évaluation de chapitre.

## 4. Ligue hebdomadaire locale

- **Saisons de 7 jours** (`src/games/phase21/league.ts`) : du lundi 00:00 au lundi suivant (`leagueWeek`, `LEAGUE_WEEK_MS`), **remise à zéro automatique** au premier accès de la nouvelle semaine (`rollLeagueWeek`) ; la semaine écoulée est archivée dans `weeks` (8 max) et les totaux cumulés (`totalSessions`, `totalNet`, `totalTiers`, `bestWeekNet`) sont conservés.
- **Classement local** : chaque partie réglée (`profileStore.recordGame`) enregistre une session `{jeu, libellé, gain net, mise, date}` dans `useLeagueStore` (localStorage `royale-casino:v2:league`). L'écran `LeaguePanel` affiche :
  - le **classement des sessions** de la semaine trié par gain net (20 premiers),
  - l'agrégat **par jeu** (net, sessions, gagnantes),
  - le **global** (gain net hebdomadaire, sessions, gagnantes, meilleure session, cumuls),
  - les semaines précédentes.
- **Paliers à atteindre** : Bronze 100 RC → +100 RC, Argent 300 RC → +250 RC, Or 800 RC → +600 RC, Légende 2 000 RC → +1 500 RC. Réclamation unique par semaine et par palier (`claimTier`), refusée si le seuil n'est pas atteint ou déjà réclamé ; crédit via `bank().creditChips` (RC virtuels).
- **Accès** : bouton « 🏆 Ligue hebdomadaire » dans le menu principal, dans le menu pause et depuis la page Carrière. Outil de développement `__royale.league()` (mode DEV uniquement, absent du build de production).

## 5. Succès, traductions et miroir serveur

- **9 nouveaux succès** (`src/progression/catalog.ts`) : 6 jeux/carrière — Punto Banco (10 mains gagnantes au baccara), La banque gagne (5 mains Banque), Neuf naturel, Point fait (5 lancers craps), Beau tapis au craps (200 RC nets), Devenir une légende (20 chapitres) — et 3 Ligue — Premier tour de piste, Semaine dorée (300 RC nets sur une semaine), Marche du podium (1 palier réclamé). Tous ont XP + récompense RC.
- **Contexte succès** : `AchievementContext` / `achievementContext` lisent `careerSnapshot` (baccara, craps, chapitres) et `leagueSnapshot` (sessions, net, meilleure semaine, paliers réclamés).
- **Miroir serveur** (`server/src/progression.js`) : les 9 succès sont ajoutés à `ACH_RAW`, le titre `title-legende` à `TITLES` et les cosmétiques `frame-legende` / `emote-legende` à `SHOP_ITEMS` (exclusifs Saison 2, non achetables, hors objets de départ).
- **Traductions FR/EN** : textes des nouveaux écrans via `L()`, explications RTP et règles en FR/EN, noms/descriptions des nouveaux succès et cosmétiques dans `messagesContent.ts`, message de nouveau sabot dans `messagesGame.ts` ; garde-fou i18n vert.

## 6. Tests et vérifications

- **Nouveau fichier** `src/games/phase21/__tests__/phase21.test.ts` (15 tests) :
  - baccara : sabot 6 jeux = 312 cartes, remélange < 52, RTP affichés exacts ; **100 000 donnes** simulées (fréquences Joueur/Banque/Égalité et RTP simulés dans la tolérance des RTP affichés) ; règles exactes et révélation pas à pas ; flux `tableStore` (mises, 4 étapes + règlement, historique B/P/T, solde) ;
  - craps : RTP constants et explication, règles 7/11, craps 2/3/12, 12 annule, point répété/7-out ; **100 000 mains simulées** Pass Line et Don't Pass (RTP ≈ 98,59 % / 98,64 %) ;
  - carrière : 20 chapitres, nouveaux personnages, récompenses, compatibilité ancienne sauvegarde 1–10 → chapitre 11, validation et rejeu sans double récompense ;
  - Ligue : semaine lundi→lundi, agrégats sessions/par jeu/global, remise à zéro et archivage, paliers/réclamation unique/refus, 9 succès et contexte.
- **Serveur** : `server/test/p21.test.js` vérifie le miroir des 9 succès, le titre et les cosmétiques Saison 2.
- **Résultats** : `tsc -b` vert, `eslint .` vert, `vite build` vert, **43 fichiers / 485 tests front verts** (incluant les tests existants roulette, blackjack, poker, tournois, tableStore, i18n, Phase 20), **75 tests serveur verts** (74 existants + 1 nouveau).
- **Non-régression** : aucun changement aux moteurs roulette/blackjack/poker/tournois ; `TableGame` ne modifie que le minuteur baccara (désormais pas à pas via `advanceBaccarat`). Les budgets draw calls existants ne sont pas touchés (aucun nouveau maillage 3D ; tapis baccara/craps en CSS).
- **Vérifications navigateur locales** (serveur Vite, mode démo, `__royale` DEV) : Ligue affichée avec 4 sessions et 360 RC nets ; Carrière 20 chapitres avec chapitres 11+ visibles ; baccara joué (mise Joueur 40, main Égalité 0-0 en 3 cartes, cartes révélées, historique B/P/T, solde démo crédité du push) ; craps joué (mise Pass 20, lancer 1+5 = 6, point établi, pastille ON 6, historique). Aucune erreur applicative console (hors 403 du manifeste PWA sur l'hôte de prévisualisation). Pas de gel WebGL observé.
- **Captures locales** : `shots/p21-league.png`, `shots/p21-career.png`, `shots/p21-career-season2.png`, `shots/p21-baccarat.png`, `shots/p21-baccarat-result.png`, `shots/p21-baccarat-history.png`, `shots/p21-craps.png`, `shots/p21-craps-result.png`.
- **Vérification sur le site déployé `https://aless-m28.github.io/Gamble/`** (après push `main`, commit code `3bd61fe` puis commit de déclenchement `5faeef2`, workflow « Déployer le frontend sur GitHub Pages » run `50518285713` **success**, CI build + tests + GLB + déploiement verts) :
  - page d'accueil chargée avec les nouveaux boutons « BECOME A LEGEND / CAREER » et « WEEKLY LEAGUE » ;
  - Ligue ouverte : semaine du 14 décembre, gain net, sessions, classement et paliers affichés ;
  - Carrière ouverte : « Become a legend », **2/20 chapitres**, saisons 1 & 2, chapitres 11 à 20 listés (Prestige déverrouillé), statistiques baccara/craps visibles ;
  - Baccara joué en réel depuis la carte du casino (Salon VIP, interaction à pied) : table ouverte avec 3 IA (Lina, Diego, Elsa), sabot 312/312, RTP affichés, limites 20–1 000 RC ; mise **40 RC Joueur** puis Deal : révélation pas à pas, résultat **Player 0 · Banker 9 · Banker wins**, net **−40 RC**, sabot **306/312**, historique **#3 · 03c · 93c · B · −40**, solde mis à jour, succès/mission notifiés ;
  - Craps joué en réel depuis la carte du casino (Dice Hall) : table ouverte avec 3 IA (Chloé, Camille, Lina), encart « RTP EXPLAINED », limites 10–1 000 RC ; mise **20 RC Pass Line** puis Roll : lancer **1 + 6 = 7 · Natural 7 !**, gain **+20 RC**, solde **10 430 RC**, historique **1·6 · Natural 7 ! · +20**, dés 3D et panneau de résultat cohérents ;
  - console du navigateur : seuls des avertissements GPU logiciel (`GPU stall due to ReadPixels`) et la bannière PWA, **aucune erreur applicative**, **aucun gel WebGL** observé ;
  - captures de vérification déployée : `shots/p21-deployed-league.png`, `shots/p21-deployed-career.png`, `shots/p21-deployed-baccarat-result.png`, `shots/p21-deployed-craps-result.png`.

## 7. Fichiers principaux

- Moteurs : `src/games/baccarat.ts`, `src/games/craps.ts`, `src/games/rtp.ts`, `src/games/tableStore.ts`, `src/games/phase20/career.ts`, `src/games/phase20/careerStore.ts`, `src/games/phase20/careerSnapshot.ts`.
- Ligue : `src/games/phase21/league.ts`, `src/games/phase21/leagueStore.ts`, `src/games/phase21/leagueSnapshot.ts`.
- Interface : `src/ui/table/BaccaratGame.tsx`, `src/ui/table/CrapsGame.tsx`, `src/ui/table/TableGame.tsx`, `src/ui/table/TableCompanions.tsx`, `src/ui/phase21/LeaguePanel.tsx`, `src/ui/phase20/CareerPanel.tsx`, `src/ui/App.tsx`, `src/ui/MainMenu.tsx`, `src/ui/PauseMenu.tsx`, `src/styles/phase21.css`.
- Progression : `src/progression/catalog.ts`, `src/progression/engine.ts`, `src/progression/profileStore.ts`, `src/polish/messagesContent.ts`, `src/polish/messagesGame.ts`, `server/src/progression.js`.
- Tests : `src/games/phase21/__tests__/phase21.test.ts`, `server/test/p21.test.js`, `src/games/__tests__/baccarat.test.ts`, `src/games/phase20/__tests__/phase20.test.ts`.

## 8. Non vérifié / limites

- Le rendu WebGL de la VM de vérification est logiciel (faible FPS) : les animations 3D peuvent durer plus longtemps que sur un GPU réel ; la fluidité GPU réelle (FPS stable, budgets draw calls mesurés sur GPU) n'a pas été mesurée sur le site déployé.
- Le ressenti tactile mobile n'a pas été testé sur appareil réel.
- La vérification déployée couvre un baccara et un craps joués en réel, la Ligue et l'écran Carrière ; les 10 chapitres 11–20 n'ont pas été joués un par un sur le site déployé (ils sont couverts par les tests automatisés).
- Le miroir serveur des succès de carrière/Ligue utilise les métriques serveur existantes (`played`/`gameWins`) car le serveur ne connaît pas la carrière solo ni la Ligue locale, comme pour les succès de la Phase 20.
