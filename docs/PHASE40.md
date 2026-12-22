# Phase 40 — Tables 3D partout, cache maîtrisé, aide rapide et retour hall

Résumé chiffré de la phase 40 (site déployé : https://aless-m28.github.io/Gamble/).

## 1. Toutes les tables jouables en vue 3D

- **HUD transparent partagé** (`src/ui/table/SpecialHud.tsx`) pour les 5 tables spéciales qui gardaient une fenêtre 2D : **Studio — Grand Quiz du Royal**, **Blackjack Switch**, **La Vente aux enchères**, **Baccarat Royal** et **Cascades**. La vue 3D est le **défaut** ; la fenêtre 2D reste une option (bouton `Vue 2D`), et chaque fenêtre 2D propose désormais `Vue 3D`, `? Aide`, `← Hall` et `Quitter` (`Table2DQuickActions`). Préférence partagée avec les tables classiques : clé **`royale-casino:v2:table-view`** (`3d` par défaut, `2d` sous 760 px ou choix explicite).
- **Caméras de table** (`src/game/camera/tableCamera.ts`) : `TableCameraKind` gagne `quiz`, `switch`, `auction`, `cascades`, `baccarat-royal`. Vue de dessus par défaut pour `switch`, `baccarat-royal`, `quiz` et `auction` (profils plongée haute : quiz œil 9,4 m / regard z −2,0 ; enchères œil 10,0 m / regard z −2,4 ; switch et baccarat-royal même cadrage 4,20 m que blackjack/baccara) ; `cascades` garde un cadrage frontal de borne (pas de vue de dessus). Bascule `Vue au siège V` sur les tables à tapis. `Game.focusOnInteractable` résout la définition de table par l'identifiant `table-<id>` (couvre les 5 tables spéciales).
- **Clics directs sur le tapis** : zones de mise du Baccarat Royal (`royal-zone-joueur / banque / egalite / paireRoyale`), mains du Switch (`switch-hand-zone-1/2`), réponses et jokers du Quiz, jetons et zones des Enchères, rouleaux et symboles des Cascades ; les boutons d'action restent en dock (`royal-deal`, `switch-hit/stand/double/swap`, `quiz-choice-*`, `auction-bid/pass`, `cascade-spin`). Animations CSS : cartes retournées, jetons, pot, marteau adjugé, rouleaux qui défilent, mise en avant des gagnants.
- **Poker — clic sur ses propres cartes** (`Table3DView.tsx`) : la zone `poker-cards-self` (cartes du joueur) est cliquable comme au blackjack ; elle déclenche l'action principale du moment (`check` si parler est possible, sinon `call`), affiche « Touchez vos cartes = Parler / Suivre » et lève un aperçu des cartes quand ce n'est pas le tour du joueur.
- **Raccourcis clavier cohérents** (`tableHelp.ts`, `ShortcutBar.tsx`) : `Espace` = action principale (tourner, distribuer, tirer/rester, enchérir, répondre, manche suivante), `1–5/1–6` = jetons ou réponses, `H` tirer, `S` rester, `D` doubler, `X` échanger (Switch), `P` passer (Enchères), `F` se coucher, `C` parler/suivre, `R` relancer, `A` tapis (poker), `V` vue de dessus / siège, `T` voyage rapide, `Échap` fermer l'aide ou quitter. Un bandeau de rappel (`ShortcutBar`) est affiché dans le dock de chaque table, machine et table spéciale. Les raccourcis sont ignorés quand l'aide rapide est ouverte (garde `.t40-qhelp`).
- **Machines à sous** (`SlotGame.tsx`) : vue 3D par défaut (`slot--3d`) avec le HUD d'origine en surimpression transparente, bascule `Vue 2D` (`slot--2d`) conservée ; en-tête 3D compacté sur une seule rangée (`Vue 2D`, `? Aide`, `← Hall`, `Son`, `GLB`, `Quitter`), doublon d'aide retiré, bouton voyage rapide déplacé pour ne plus recouvrir le titre.
- **Nettoyage de la vue 3D** (`App.tsx`, `phase40.css`) : quand une table spéciale est ouverte en 3D, le HUD de la salle, l'indicateur jour/nuit et la bannière du Grand Soir s'effacent derrière le HUD transparent ; le HUD de table classique est compacté (voyage rapide en icône, doublon d'aide retiré) pour que le titre ne soit plus écrasé par les boutons.

## 2. Plus jamais de vieille version en cache

- **Service worker v15** (`public/sw.js`, `royale-casino-v15-0`) : la navigation (HTML) est **réseau d'abord sans cache HTTP** (`fetch(new Request(req.url, { cache: 'no-store' }))`) avec repli sur `index.html` en cache puis page HTML hors-ligne lisible (pas d'écran noir) ; **`version.json` n'est jamais intercepté ni mis en cache** ; les assets hachés (`/assets/*.js|css`), modèles GLB (48) et Draco sont mis en cache (cache d'abord sans risque puisque leur nom change à chaque build) ; `skipWaiting()` **uniquement à la première installation** ; un service worker de mise à jour attend l'accord de l'utilisateur (`SKIP_WAITING`), les anciens caches sont purgés à l'activation et sur `CLEAR_OLD_CACHES`.
- **Version de build** : `vite.config.ts` (plugin `royale-build-version`) injecte `__BUILD_ID__` et émet `dist/version.json` (`{ id, builtAt }`). `src/pwa/version.ts` (pur) : `runningBuildId`, `isNewerBuild`, `fetchRemoteBuild` (`./version.json?t=…`, `cache: 'no-store'`), `withUpdateBust` / `stripUpdateBust` (paramètre `_v`).
- **Détection et bannière** (`src/pwa/registerSW.ts`, `src/ui/UpdateBanner.tsx`) : `checkForUpdate()` compare l'identifiant embarqué à `version.json` au chargement, au retour de focus, au changement de visibilité et toutes les 120 s ; enregistrement du SW avec `updateViaCache: 'none'` ; `updatefound` → `waiting` → bannière. La bannière `update-banner` affiche « Une nouvelle version est disponible » et un bouton `Recharger` (`update-reload`) qui envoie `SKIP_WAITING` et `CLEAR_OLD_CACHES`, puis recharge l'URL avec le paramètre `_v` (contournement de cache) ; le paramètre est retiré de l'URL après chargement.
- **Manque de CSS ou de JS lisible** (`index.html`, `src/main.tsx`, `src/ui/BootBoundary.tsx`) : script inline de secours qui capture les erreurs de chargement `SCRIPT` et `LINK rel=stylesheet`, affiche un panneau `#boot-error` lisible (styles en ligne, bouton « Recharger la page ») ; chien de garde de 12 s si `#root` reste vide ; message `<noscript>` ; `BootBoundary` (React) attrape les erreurs de rendu et propose aussi un rechargement. Le panneau reste disponible même si la feuille de style ou le bundle principal manque.
- **Correctif du voile conservé** : `src/styles/phase22.css` inchangé (4 306 octets, `.room-veil` / `p22-veil`).

## 3. Aide rapide et retour au hall

- **Aide rapide contextuelle** (`src/ui/table/TableQuickHelp.tsx`, `tableHelp.ts`) : 11 tables (`roulette`, `blackjack`, `baccara`, `poker`, `craps`, `quiz`, `switch`, `auction`, `cascades`, `baccarat-royal`, `machine`), chacune avec 3 à 4 règles courtes FR/EN et ses raccourcis ; bouton `? Aide` (`quick-help-open`) dans chaque table, machine et HUD spécial ; `Échap` (capture) referme l'aide sans fermer la table ; bouton `← Retour au hall` (`quick-help-hall`). Contenu bilingue via `L(lang, fr, en)`.
- **Retour hall** (`src/ui/table/backToHall.ts`, `Game.returnToHall()`) : bouton `← Hall` dans l'en-tête des tables classiques (`table-hall-btn`), des machines (`slot-hall-btn`), des HUD spéciaux (`p40-hall-btn`) et des fenêtres 2D spéciales (`hall-2d-btn`). Ferme tour à tour les overlays spéciaux, quitte la table ou la machine, puis téléporte au hall (`teleportToRoom('hall')`) ; en mode démo, les mises en cours sont réglées par les méthodes existantes.

## 4. Fichiers touchés

- Nouveaux : `src/ui/table/{SpecialHud.tsx,TableQuickHelp.tsx,ShortcutBar.tsx,tableHelp.ts,backToHall.ts}`, `src/pwa/version.ts`, `src/ui/UpdateBanner.tsx`, `src/ui/BootBoundary.tsx`, `src/vite-env.d.ts`, `src/styles/phase40.css`, `src/games/__tests__/phase40.test.ts`, `docs/PHASE40.md`.
- Modifiés : `index.html`, `public/sw.js`, `vite.config.ts`, `src/main.tsx`, `src/ui/App.tsx`, `src/pwa/registerSW.ts`, `src/game/Game.ts`, `src/game/camera/tableCamera.ts`, `src/ui/studio/{StudioQuizOverlay,SwitchOverlay,BaccaratRoyalOverlay}.tsx`, `src/ui/auction/AuctionOverlay.tsx`, `src/ui/cascade/CascadeSlotOverlay.tsx`, `src/ui/table/{Table3DView,TableGame}.tsx`, `src/ui/slot/SlotGame.tsx`, `server/test/polish.test.js`.
- Inchangés : `src/styles/phase22.css`, sauvegardes `royale-casino:v2:*`, Banque Royale, mode démo, 21 salles, son, shaders, vue de dessus classique, bots segmentés, voyage rapide, bar et piscine, boutique 81 articles, budgets d'appels.

## 5. Tests et build

- **12 nouveaux tests** `src/games/__tests__/phase40.test.ts` (caméras des 5 tables spéciales et projections du tapis, HUD 3D/2D des overlays, clic cartes poker, câblage caméra/hall, aide rapide 11 tables FR/EN + raccourcis, service worker v15 + version.json, `fetchRemoteBuild` en `no-store`, filet boot lisible, `phase22.css` conservé, barre 2D `Table2DQuickActions`, nettoyage du HUD).
- Test serveur `server/test/polish.test.js` mis à jour : `royale-casino-v15`, `cache: 'no-store'`, contournement `version.json`, `SKIP_WAITING`, ≥ 48 GLB et Draco toujours présents.
- `npx tsc -p tsconfig.app.json --noEmit` vert ; `npm test` : **67 fichiers, 735 tests front** ; serveur : **93 tests** ; `npm run build` vert (`dist/version.json` émis).

## 6. Vérifié sur le site déployé

Build initial phase 40 : **`index-UBOZalEh.js`** + **`index-Dd6EAxPq.css`** (commit `8e4ecc2`, `version.json` `mxxzb4w7-clpsy7`, `sw.js` `royale-casino-v15-0`). Build après correctifs d'ergonomie (commit `d85d326`) : **`index-qCL5HzYM.js`** + **`index-CktS69YA.css`** (`version.json` `mxy1w4yk-t48lm9`, feuille de style encore servie depuis). Le build final garde la feuille de style **`index-DTGmWDLf.css`** ; le nom du bundle `index-*.js` et l'identifiant de `version.json` changent à chaque build, car l'identifiant de build est intégré au bundle.

Sauf mention contraire, les vérifications de jeu ci-dessous ont été faites sur le build initial ; les points revérifiés après correctifs sont dans « Mise à jour d'un onglet resté sur l'ancienne version » et « Finitions du build final ».

- **Studio — Grand Quiz du Royal (3D)** : ouvert depuis la salle after voyage rapide, `E` sur le pupitre → `studio-quiz-overlay` en 3D (`t40-hud`, boutons `Vue au siège`, `Vue 2D`, `? Aide`, `← Hall`, `Quitter`, bandeau de raccourcis). `Espace` lance la partie, `1` répond à la question 1 (Blackjack : « À quel total le croupier s'arrête-t-il ? », réponse 17) → « Bonnes réponses : 1 », jauge et cagnotte mises à jour ; capture `p40-quiz-3d.png`.
- **Bascule 2D** : bouton `Vue 2D` → fenêtre `p34-overlay` d'origine (`quiz-close`, `quiz-choice-*`, `quiz-next`) sans fond 3D ; capture `p40-quiz-2d.png`. Sur une machine : `slot-view-btn` → `slot slot--2d` puis retour `slot slot--3d` (`Vue 3D`).
- **Enchères (3D)** : ouvert (`auction-overlay`), `Espace` ouvre la vente (lot 1/5, compte à rebours 20 s), `Espace` enchérit → journal « #3 Vous — 750 RC », « #2 Marco « Lux » — 700 RC », « #1 Comtesse Vera — 600 RC », Dorian Bluff surenchérit à 800 RC, prochaine enchère 850 RC ; capture `p40-auction-3d.png`.
- **Baccarat Royal (3D)** : clic sur la zone `Joueur` du tapis (mise totale 50 RC), `Espace` distribue : Joueur 6 points (J♥ 6♠), Banque 2 points (4♥ A♣ 7♦), « Joueur gagne · Retour : 100 RC · Net : +50 RC » ; capture `p40-royal-3d.png`. Bouton `← Hall` → retour « Hall Principal », overlay fermé.
- **Cascades (3D)** : ouvert (`cascade-overlay`), `Espace` lance un tour : rouleaux remplis (15 symboles), « 1 tours · RTP 0.0 % », « Aucun alignement gagnant sur ce tour », solde −10 RC ; capture `p40-cascades-3d.png`.
- **Machine à sous (3D)** : machine « Las Vegas Retro » ouverte (`E`), `slot slot--3d`, `Espace` → tour joué, « Pas de gain », solde −10 RC, jackpot 300 → 302 ; capture `p40-machine-3d.png`. Aide rapide `? Aide` : 3 règles machine + raccourcis `Espace`, `T`, `Échap` + bouton Hall, `Échap` referme l'aide sans quitter la machine (`p40-help.png`). `Vue 2D` → `slot--2d` (`p40-machine-2d.png`), retour 3D, `← Hall` → « Hall Principal ».
- **Blackjack Switch (3D)** : ouvert (`switch-overlay`), `Espace` distribue les deux mains (main 1 : 7♦ 4♣, main 2 : J♠ A♥ blackjack 21 souple), `S` deux fois pour rester, le croupier tire jusqu'à 26 et saute : les deux mains gagnent, « Manche gagnée : +50 RC nets (retour 100 RC) », solde 5 051 277 → 5 051 327 ; capture `p40-switch-3d.png`.
- **Poker (3D) — clic sur ses cartes** : table de poker n°1, « S'asseoir et distribuer » → main #1, Q♣ 3♣, pot 80 RC, bouton `Suivre 50 C`. Clic sur la zone `poker-cards-self` (cartes du joueur) → « Suivre 50 » joué : solde 5 051 327 → 5 051 277, pot 270, « vous · mise 50 · Au tour de Marco « Lux »… » ; capture `p40-poker-3d.png`.

### Mise à jour d'un onglet resté sur l'ancienne version (X → Y)

- Un onglet est resté ouvert sur le build X (`index-UBOZalEh.js`, service worker v15 actif), puis le build Y a été déployé (`index-qCL5HzYM.js` + `index-CktS69YA.css`, `version.json` `mxy1w4yk-t48lm9`, commit `d85d326`).
- Événements `focus` et `visibilitychange` déclenchés par script (pas de vraie bascule d'onglet) : la bannière `update-banner` « Une nouvelle version est disponible. » avec le bouton `Recharger` (`update-reload`) apparaît alors que l'ancien script est toujours en cours ; capture `p40-update-banner.png`.
- Clic sur `update-reload` : rechargement, URL débarrassée du paramètre `_v`, nouveau bundle `index-qCL5HzYM.js` et nouvelle feuille `index-CktS69YA.css` chargés, bannière disparue, application prête, service worker actif.
- Cache HTTP mesuré le 22/12/2026 : GitHub Pages envoie `cache-control: max-age=600` sur `index.html`, `sw.js`, `version.json` et les assets. La fraîcheur vient donc du service worker (navigation HTML en `no-store`), de `updateViaCache: 'none'` et des requêtes `version.json?t=…` uniques.

### Fichier CSS ou JS manquant

- Requêtes `assets/index-*.js` avortées (route Playwright + contournement du service worker via CDP `Network.setBypassServiceWorker`) : panneau lisible `#boot-error` « Royale Casino n'a pas pu se charger — Le fichier JavaScript du casino n'a pas pu être chargé (index-qCL5HzYM.js). Vérifiez votre connexion internet, puis rechargez la page… » avec le bouton « Recharger la page » ; capture `p40-boot-error.png`.
- Même test sur `assets/index-*.css` : « La feuille de style du casino n'a pas pu être chargée (index-CktS69YA.css)… » ; capture `p40-boot-error-css.png`.

### Finitions du build final

- **Machine à sous 3D** : le panneau jackpot HTML est masqué (le jackpot reste affiché sur l'écran de la machine 3D), le titre prend toute la largeur et le bouton voyage rapide est replacé sous le titre, hors du dock et du jackpot ; capture `p40-machine-3d.png`.
- **Machine à sous 2D** : en-tête compacté sur une rangée (`Vue 3D`, `? Aide`, `← Hall`, `Son`, `GLB`, `Quitter`), doublon d'aide retiré, jackpot conservé au centre, voyage rapide sous le titre ; capture `p40-machine-2d.png`.
- **Cartes à jouer** : les cartes rouges de Switch, Baccara Royal et Poker redeviennent lisibles sur fond clair ; le fond rouge générique `.is-red` de `tables.css` écrasait le fond des cartes (sélecteurs `.p34-playing-card.p34-playing-card` et `.t3d__cards-label .t3d__hole` renforcés).
- **Bannières** : la bannière du Grand Soir et le badge jour/nuit sont masqués dès qu'une table ou une machine (2D ou 3D) est ouverte ; les fenêtres 2D spéciales affichent `Vue 3D`, `? Aide`, `← Hall`, `Quitter` (vérifié en live sur le Quiz : `view-3d-btn` ramène en 3D, `hall-2d-btn`/`p40-hall-btn` ramènent au Hall).
- 12 tests phase 40 verts, typecheck vert, build local vert (`index-DTGmWDLf.css`).

### Vérifié en live sur le build final

- **Machine à sous** : en-tête 3D sur une rangée (titre 460 px, actions 506 px, jackpot HTML masqué, voyage rapide sous le titre), `? Aide` (3 règles + raccourcis, `Échap` referme), bascule 2D avec en-tête compact (titre 229 px, jackpot 245 px au centre, actions 506 px sur une rangée), retour 3D, `← Hall` → « Hall Principal » ; captures `p40-machine-3d.png`, `p40-help.png`, `p40-machine-2d.png`.
- **Poker** : table n°1, main 8♠ 6♣, cartes du joueur sur fond clair dans la zone cliquable ; clic sur `poker-cards-self` → « Suivre 20 » joué, solde 5 051 257 → 5 051 237, pot 60 ; bannière et badge masqués ; capture `p40-poker-3d.png`.
- **Baccara Royal** : `Espace` distribue, Joueur 9 points (2♠ 7♠) contre Banque 8 points (J♣ 8♣), « Joueur gagne · Retour : 50 RC · Net : +25 RC », solde 5 051 237 → 5 051 262 ; capture `p40-royal-3d.png`.
- **Blackjack Switch** : `Espace` distribue, cartes rouges lisibles sur fond clair (2♦, A♥), croupier 2♦ + carte cachée, mains 17 (6♠ A♥) et 12 (2♣ Q♣), bouton `X` Échanger actif ; capture `p40-switch-3d.png`.
- **Cascades** : `Espace` lance un tour, rouleaux en cascade, 10 tours gratuits ×2 (6 restants), RTP 0.0 % sur le tour en cours ; capture `p40-cascades-3d.png`.
- **Enchères** : `Espace` ouvre la vente (lot 1/5 « Tapis du Marteau », mise à prix 600 RC, chrono 19,0 s, 3 enchérisseurs IA, journal vide) ; capture `p40-auction-3d.png`.

### Limites

- Navigateur : Chromium desktop en machine virtuelle, fenêtre 1030×660 seulement ; aucun téléphone réel, aucun test tactile.
- Machine virtuelle lente (1–9 images/s) : la fluidité réelle des animations et de la 3D n'a pas été jugée.
- Son non écouté.
- Mise à jour testée avec des événements `focus` / `visibilitychange` simulés, pas avec une vraie bascule d'onglet ni l'attente du minuteur de 120 s ; bannière affichée quelques secondes avant le clic.
- Manque CSS/JS simulé par requêtes avortées avec contournement du service worker, pas par un vrai déploiement cassé.
- Non testé : installation PWA, mode hors-ligne réel, Firefox, Safari, iOS, Android.
