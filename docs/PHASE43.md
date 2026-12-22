# Phase 43 — Correctif « salle noire » + multijoueur en ligne par code de salle

Point de départ : Phase 41 (`f79c259`). La Phase 42 est annulée et n’est pas reprise.
Deux livraisons dans l’ordre : d’abord le bug bloquant de la salle noire, puis le multi poker / blackjack
avec comptes reliés. Aucune modification de GD ni de The Last Call.

---

## 1. Bug prioritaire : salle noire à l’entrée d’une salle

### Symptôme et reproduction

À l’entrée d’une salle (depuis le hall ou par le voyage rapide), tout l’écran devient noir : plus de scène 3D,
plus de HUD, plus rien. Seul un rafraîchissement ou une sortie de salle rétablit l’affichage.

Reproduction locale (Chromium/Playwright, rendu logiciel, taille desktop et mobile) :
- parcours réel menu → Jouer → hall → entrée dans les salles, en mode normal et animations réduites,
  qualité élevée et faible, vue 2D et 3D ;
- scénario déclencheur identifié : onglet en arrière-plan / animations mises en pause (`data-tab-hidden="true"`,
  règle globale `html[data-tab-hidden='true'] * { animation-play-state: paused !important }` de `phase27.css`)
  puis entrée dans une salle ou voyage rapide ;
- avant correctif : `.room-veil` reste figé à `opacity: 0.92` (animation en pause, `animation-fill-mode: both`),
  capture `shots/repro-p43-black-veil.jpg` : luminance moyenne **7,5 / 255**, **100 %** de l’image sombre.

### Cause réelle

Le voile de transition de salle `.room-veil` (`src/styles/phase22.css`, `z-index: 28`, au-dessus du canvas et
d’une partie du HUD) et le fondu `.room-fade` (`src/styles/phase25.css`, `z-index: 95`) avaient un **état de repos
opaque** (`opacity: 1` / `0.94`) et ne devenaient invisibles que grâce à leur animation avec
`animation-fill-mode: both` / `forwards`. Dès que l’animation est mise en pause (onglet caché, animations
réduites, performances dégradées) ou n’atteint pas sa fin, le voile reste affiché à ~0,92 et masque **tout**
(canvas 3D + HUD) → écran noir. Les pistes brume 3D / événements saisonniers (phase 41), shaders/lumière
(phase 38) et caméra ont été vérifiées : elles ne sont pas la cause ; le voile opaque explique aussi que le HUD
disparaisse, ce qu’un problème de caméra ou de brume ne ferait pas.

### Correctif

- **Voiles transparents au repos** : `.room-veil` et `.room-fade` ont désormais `opacity: 0` par défaut et leur
  animation part de l’opacité pour finir à 0, **sans `both` ni `forwards`** : si l’animation est en pause ou
  interrompue, le voile reste transparent, jamais noir.
- **Masquage explicite** (`display: none !important; animation: none !important`) sous :
  `html[data-tab-hidden='true']`, `html[data-motion='reduce']`, `html[data-perf='low']`, et
  `@media (prefers-reduced-motion: reduce)`.
- **Resynchronisation de l’état d’onglet** (`src/ui/App.tsx`) sur `visibilitychange`, `focus` et `pageshow` :
  `data-tab-hidden` est recalculé immédiatement au retour sur l’onglet.
- **Repli automatique WebGL / rendu** (`src/game/Game.ts`) : écoute de `webglcontextlost` (avec `preventDefault()`)
  et `webglcontextrestored` ; en cas de perte de contexte, `enableCompatMode()` bascule en qualité faible
  (`compatMode` empêche la remontée automatique de qualité) et affiche un message visible ; les erreurs de rendu
  sont encadrées (`try/catch`) et deux échecs consécutifs affichent un message d’erreur lisible au lieu d’un écran noir.
- Après correctif, même scénario (`data-tab-hidden` + voyage rapide) : voile `display: none`, capture
  `shots/repro-p43-fixed-tabhidden.jpg` : luminance moyenne **57,7 / 255**, **18 %** sombre, salle blackjack visible.

### Tests et vérifications du bug

- `src/games/__tests__/phase43-render.test.ts` (4 tests) : voiles transparents au repos et sans `fill-mode`
  conservateur, masquage sous `data-tab-hidden` / `data-motion` / `data-perf` / `prefers-reduced-motion`,
  resynchronisation de `data-tab-hidden`, repli WebGL (`webglcontextlost` → `defaultPrevented`, mode compat,
  message, pas de remontée auto).
- Suite locale : 3 fichiers ciblés (`phase43-render`, `phase40`, `phase27`) = **29 tests verts** ; `tsc` et
  `vite build` verts.
- Campagne locale sur les **21 salles** une par une (carte + téléportation, qualité faible) : toutes visibles
  après correctif (captures `shots/p43scan/*`, luminosité minimale ~18,8 pour le bar). Allers-retours
  salle → hall → salle, voyage rapide, vue 2D/3D, animations réduites OS et in-app, `data-motion=reduce` et
  `data-tab-hidden` vérifiés.
- Repli WebGL local : événement `webglcontextlost` synthétique → `defaultPrevented: true`, toast
  « Affichage simplifié… », qualité faible conservée ; `webglcontextrestored` → le rendu reprend.
- Déploiement du correctif : commit `f66430c` (« fix: phase 43 - salle noire (voile de transition et repli
  WebGL) ») déployé sur https://aless-m28.github.io/Gamble/ (workflow *Déployer le frontend sur GitHub Pages*
  vert). Le CSS live contient bien `.room-veil{...opacity:0...}` sans `both`, avec masquage
  `html[data-tab-hidden=true] .room-veil{animation:none!important;display:none!important}`.

---

## 2. Multijoueur en ligne par code de salle

### Codes de salle et salon d’attente

- **Code court lisible** : 6 caractères tirés cryptographiquement (`crypto.randomInt`) dans
  `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (32 caractères, **sans I, O, 0 ni 1**), unique parmi les tables ouvertes
  (`Manager.makeUniqueCode()`, régénération si collision). La saisie est insensible à la casse et les caractères
  non alphanumériques sont filtrés côté client.
- **Salles par code** (`waitForHost: true`, poker ou blackjack uniquement) : la table est privée, dotée d’un code,
  et démarre en phase `lobby`. Le serveur ne lance rien automatiquement. L’hôte (`hostId`) est le créateur ;
  s’il quitte la salle d’attente, l’hôte est transféré au joueur humain suivant.
- **Lancement par l’hôte** : événement `table:start` (refusé pour tout autre joueur : « Seul l’hôte peut lancer
  la partie. »). Au lancement, `Table.startByHost()` complète les **places libres avec des bots**
  (`pickBots(maxSeats - joueurs présents)`), puis démarre :
  - poker cash : main Hold’em immédiate (`startPokerHand`) ; Sit & Go : compte à rebours puis main ;
  - blackjack : fenêtre de mise (`startBlackjackBetting`) avec les bots déjà misés, puis manche normale
    (tour de parole, croupier, règlement).
- **Achat et remboursement** : en poker, le tapis est débité à l’entrée ; quitter la salle d’attente (ou une
  table cash) rembourse le tapis ; en Sit & Go non lancé, le buy-in est remboursé et retiré de la cagnotte.
  Une fois le Sit & Go lancé, le tapis quitté reste au pot (règle existante).
- **Synchronisation** : `table:state` diffuse à tous les joueurs assis l’état autoritaire (sièges, hôte, code,
  phase, pot, cartes privées uniquement au propriétaire, croupier, mains, résultats, soldes via `profile`).
  Les timings, mises, relances, tours et résultats restent calculés côté serveur (`server/src/table.js`,
  `holdem.js`, `rules.js`), inchangés sur le fond.
- **Interface** : dans le salon (`OnlineLobby.tsx`), boutons « Salle poker cash », « Salle poker Sit & Go »,
  « Salle blackjack » ; dans `OnlineTable.tsx`, écran de salle (`RoomLobby`) avec code en grand, bouton
  « Copier le code », liste des joueurs présents, badge hôte, nombre de places libres, bouton hôte
  « Lancer la partie (+N bots) » ou attente côté invités. Le champ « Rejoindre par code » mène directement à la
  salle d’attente ou à la table. Si l’hôte ferme son onglet pendant la salle d’attente, l’hôte est transféré
  **immédiatement** au joueur humain présent suivant (sans attendre le délai de grâce de 45 s, réservé aux
  parties en cours) ; sans autre joueur, le prochain arrivant devient hôte.
- Correctif d’interface associé : `goOnline()` ferme désormais toujours le panneau salon (même s’il a été ouvert
  en jeu), pour que l’overlay de table soit visible immédiatement après création/quick match/rejoint.

### Comptes reliés entre appareils

- **Inscription / connexion** : `auth` accepte `{mode:'register'|'login', pseudo, password, avatar, room}` ou
  `{token, room}`. Mot de passe **6 à 128 caractères**, stocké **haché avec scrypt + sel aléatoire de 16 octets**
  (`hashPassword` / `verifyPassword`, comparaison à temps constant) ; le fichier JSON ne contient jamais le mot
  de passe en clair. Erreur générique « Pseudo ou mot de passe incorrect. » (pas d’énumération de comptes).
  À l’inscription, seuls les avatars gratuits (`FREE_AVATARS`) sont acceptés ; un avatar premium envoyé
  directement par l’API retombe sur un avatar gratuit (pas de contournement de la boutique). Limiteur :
  **30 tentatives d’authentification par IP et par 30 s** (`authLog`), au-delà « Trop de tentatives de connexion ».
- **Sessions multi-appareils** : chaque connexion réussie émet un **nouveau jeton** (24 octets aléatoires) ajouté
  à la table `tokens` sans invalider les anciens, **valable 30 jours** (`TOKEN_TTL_MS`, purge automatique des
  jetons expirés au chargement et à chaque émission). `auth:logout` révoque le jeton de l’appareil qui se
  déconnecte (`revokeToken`). Une seule session active à la fois par compte : si le même compte se connecte
  ailleurs, l’ancien onglet reçoit `session:replaced`, efface sa session locale et est déconnecté proprement
  **sans se reconnecter en boucle** (pas de double table, pas de ping-pong entre appareils).
- **Profil / avatar / succès / solde partagés (miroir non destructif)** : le serveur persiste la progression
  en ligne (`xp`, succès, inventaire, équipement, historique, solde) **et** un miroir du profil solo
  (`prog.mirror` : XP, inventaire, succès). `prog:update` et `profile` renvoient `mirror`, `mirrorSynced`,
  `inventory`, `equipped`. À la connexion, le client **hydrate d’abord** le profil local depuis le serveur
  (`applyProgUpdate` → `hydrateAccountMirror`), puis envoie son miroir. Côté serveur, `mirrorCosmetics` fait
  une **fusion additive** : union de l’inventaire et des succès, `max` pour l’XP ; un nouvel appareil ne peut
  jamais retirer un objet, un succès ou de l’XP. L’équipement (titre, cadre, couleur, avatar, victoire, tapis)
  n’est modifié qu’au **premier instantané** du compte (le profil solo existant est importé) ou sur un
  **changement explicite** (`equipChange: true`, envoyé quand le joueur équipe un objet) : un client neuf qui
  renvoie ses valeurs par défaut n’écrase plus le profil du compte. Un changement local (XP, inventaire,
  équipement) est répercuté en direct par `useProfile.subscribe` → `prog:mirror`. Vérifié en navigateur
  (deux appareils) : profil solo XP 250 + titre `title-roulette`, cadre `gold`, couleur `#ef5a6f`,
  inventaire `frame-gold`, `color-ruby`, `title-roulette` → créés sur l’appareil A, retrouvés à l’identique
  sur l’appareil B après connexion, y compris après renvoi des valeurs par défaut par un client neuf.
- **Liaison du solde solo au premier login** : `publicProfile.soloLinked` vaut `false` à la création du compte.
  Le salon affiche un bandeau « Première connexion » avec le solde solo local et le solde du compte :
  - « Relier mon solde solo (X RC) » → `wallet:link-solo {balance: X}` : le serveur fixe le solde du compte à X
    (**plafond 1 000 000 RC**, `SOLO_LINK_MAX`), marque `soloLinked = true` et enregistre ;
  - « Garder le solde du compte (Y RC) » → `wallet:link-solo {balance: null}` : le solde serveur reste Y et est
    verrouillé.
  La liaison est **unique** : toute nouvelle tentative est refusée. Le portefeuille local adopte alors
  exactement le solde serveur (`adoptServerBalance`), sans report caché.
- **Anti-triche** : après liaison, le serveur refuse `wallet:claim-offline` (« Votre solde solo est déjà relié
  au compte : le serveur fait foi. »). Pour les anciens clients, ce mécanisme est désormais plafonné à
  **20 000 RC cumulés par compte** (et non plus par réclamation) avant liaison. Les soldes et résultats des
  parties multi (mises, gains, remboursements, récompenses) sont débités/crédités uniquement par le serveur ;
  le client n’envoie que des intentions. **Limite assumée** : la liaison initiale reprend un solde solo stocké
  dans le navigateur ; c’est le seul moment où le serveur fait confiance au client, une seule fois et dans la
  limite du plafond. Un joueur pourrait gonfler ce solde local avant de le relier ; le plafond limite l’impact,
  et une preuve cryptographique du solo demanderait de déplacer toute l’économie solo côté serveur.
- **Jeu solo sans connexion** : inchangé. Sans serveur configuré ou hors ligne, le casino fonctionne avec le
  portefeuille local. Après liaison, les gains solo hors ligne ne sont plus crédités automatiquement au compte
  (choix assumé pour que le serveur reste seul maître du solde en ligne).
- **Adresse du serveur sans rebuild** : le salon propose un champ « Adresse du serveur » (https ou
  `http://localhost:8787`, validation `normalizeServerUrl`, stockage `localStorage`
  `royale_online_server_url_v1`). L’adresse enregistrée dans le navigateur est prioritaire ; à défaut,
  `VITE_SERVER_URL` (variable de build / GitHub Actions) sert de valeur par défaut. En local, le proxy Vite
  (dev et preview) relaie `/socket.io` vers `http://127.0.0.1:8787` pour l’adresse `same-origin`.
- **Robustesse des handlers** : chaque payload socket est normalisé (`objet` ou `{}`) sur `auth`, `room:join`,
  `chat:history`, `chat:table` et les actions de table ; un filet `try/catch` autour de chaque handler
  (`socket.on` enveloppé) répond `{ok:false,error:'Requête invalide.'}` et journalise l’erreur. Un client
  malveillant qui envoie `null` ou un type primitif ne peut plus faire tomber le processus Node.

### Fichiers principaux

- Serveur : `server/src/store.js` (scrypt, `authenticate`, jetons multiples expirant en 30 jours,
  `revokeToken`, `pruneTokens`, avatars gratuits seuls à l’inscription, `publicProfile` avec miroir),
  `server/src/progression.js` (`linkSolo`, `claimOffline` plafonné/verrouillé, `mirrorCosmetics` additif,
  `publicProg` avec `mirror`/`mirrorSynced`/`inventory`/`equipped`),
  `server/src/table.js` (`waitForHost`, `hostId`, phase `lobby`, `startByHost`, transfert d’hôte immédiat en
  salle d’attente à la déconnexion, remboursement SNG en attente, code dans `publicState`),
  `server/src/manager.js` (`ROOM_CODE_ALPHABET`, `generateRoomCode`, `makeUniqueCode`, `waitForHost`),
  `server/src/index.js` (auth register/login/token/logout, limiteur `authLog`, filet `try/catch` des handlers,
  `table:start`, `wallet:link-solo`, `waitForHost`).
- Client : `src/net/onlineLogic.ts` (`normalizeServerUrl`), `src/net/onlineStore.ts` (register/login,
  setServerUrl, startTable, linkSolo, solde adopté, hydratation `prog:update` puis `prog:mirror` additif,
  `session:replaced`, `auth:logout`), `src/economy/walletStore.ts` (`adoptServerBalance`),
  `src/progression/profileStore.ts` (`syncAccountIdentity`, `hydrateAccountMirror`), `src/ui/online/OnlineLobby.tsx` (onglets
  Créer un compte / Se connecter, mot de passe, configuration serveur, bandeau de liaison, salles par code),
  `src/ui/online/OnlineTable.tsx` (`RoomLobby`), `src/styles/online.css`, `vite.config.ts` (proxy preview).
- Déploiement / doc : `render.yaml` (racine, Blueprint Render durable), `server/render.yaml` (copie de
  référence), `server/README.md`, `README.md`, ce fichier.

### Tests et vérifications

- **Serveur** : `cd server && npm test` → **104 tests verts** (96 existants adaptés aux comptes avec mot de
  passe + 8 nouveaux dans `server/test/phase43.test.js`) :
  - codes 6 caractères sans caractères ambigus + unicité (collision régénérée) ;
  - mot de passe haché scrypt + sel, mauvais mot de passe refusé, jetons multi-appareils tous valides,
    persistance disque ;
  - liaison solo unique, plafond, option « garder le solde du compte », refus des crédits hors ligne après liaison ;
  - salle par code : phase `lobby` sans démarrage automatique, code masqué aux non-membres, seul l’hôte lance,
    bots de complément (poker 6 sièges, blackjack 5 sièges), transfert d’hôte, achat/remboursement ;
  - intégration deux clients réels : inscription, connexion depuis un second appareil, liaison solde solo,
    changement d’avatar, reconnexion avec l’ancien jeton, persistance ;
  - intégration poker : création de salle, rejoindre par code en minuscules, hôte, lancement (+4 bots),
    cartes privées, main jouée jusqu’au résultat diffusé aux deux, soldes/tapis serveur ;
  - intégration blackjack : salle par code, +3 bots, mises des deux joueurs débitées, croupier et mains
    identiques chez les deux, résultats enregistrés au compte et dans l’historique ;
  - profil inter-appareils : après `prog:mirror` (titre `title-roulette`, cadre `gold`, couleur `#ef5a6f`,
    XP 250, objets et succès), un client neuf qui renvoie les valeurs par défaut ne perd rien ; un
    `equipChange: true` reste accepté ;
  - robustesse : payloads `null` avant et après authentification sans crash (serveur toujours vivant),
    avatar premium refusé à l’inscription, jeton révoqué par `auth:logout`, jeton expiré purgé, limiteur de
    tentatives (30/30 s/IP) actif.
- **Front** : `npx tsc -p tsconfig.app.json --noEmit` et `npm run typecheck` verts ; tests ciblés
  `onlineLogic.test.ts`, `progression.test.ts`, `phase43-render.test.ts` = **31 tests verts** ; suite complète
  vitest = **69 fichiers, 769 tests verts**. Nouveaux tests : validation d’URL de serveur à l’exécution,
  méthodes register/login/linkSolo sans serveur, adoption du solde serveur sans report hors ligne,
  hydratation du miroir (XP, inventaire, succès, équipement) sans jamais rien retirer.
- **Build** : `npm run build` vert (`vite build`).
- **Test multi réel en local** (serveur `node server/src/index.js` sur 8787 + `vite preview` sur 3001 + proxy
  `/socket.io` + deux pages Chromium dans des contextes de stockage séparés) :
  - page A : configuration du serveur `same-origin` dans le salon, création du compte `AlessioTest`
    (mot de passe), bandeau de liaison affiché, clic « Relier mon solde solo » → bandeau disparu, solde 9 500 RC
    après achat du tapis poker ;
  - création d’une salle poker : code **GAUSSQ** (6 caractères), hôte `AlessioTest`, 5 places libres ;
  - page B : compte `CamilleTest` créé, liaison « garder le solde du compte », code saisi → la salle affiche
    **2 joueurs**, hôte `AlessioTest`, 4 places libres, « En attente que l’hôte lance la partie… » ;
  - l’hôte lance : **6 sièges** (2 humains + 4 bots), statut synchronisé `Pot 15 RC · to call 10 RC` chez les
    deux, cartes privées visibles uniquement par leur propriétaire (A : 2♠ 4♥ ; B : 9♦ 8♦), jetons et blindes
    identiques ;
  - salle blackjack : code **TNA2HV**, 2 humains + 3 bots, dealer et mises des bots visibles à l’identique ;
    les deux joueurs misent 50 RC ; manche terminée : croupier 17, `AlessioTest` et `CamilleTest` perdent 50 RC,
    Gaspard blackjack 45 RC, Elena gagne 40 RC — affichage identique chez les deux, soldes 9 950 RC puis
    solde final crédité des récompenses serveur ;
  - troisième page (stockage vierge) : onglet « Se connecter », `CamilleTest` / mot de passe → même compte
    retrouvé (niveau 4, 11 350 RC, 9 succès, pas de bandeau de liaison) : profil, solde et succès synchronisés
    depuis un autre appareil.
- **Profil inter-appareils après correctif d’audit (navigateur réel, serveur local)** : appareil A avec profil
  solo seedé (XP 250, titre `title-roulette`, cadre `gold`, couleur `#ef5a6f`, objets `frame-gold`,
  `color-ruby`, `title-roulette`), inscription `ProfilTest` → profil local intact (XP 250, mêmes objets et
  équipement), serveur : `equipped {title:'title-roulette', frame:'gold', color:'#ef5a6f'}`, `mirror.xp 250`.
  Appareil B (stockage vierge), onglet *Sign in* → `ProfilTest` / mot de passe : profil local retrouvé à
  l’identique (XP 250, inventaire complet, titre/cadre/couleur conservés). `Sign out` sur B → jeton révoqué
  côté serveur (`tokens` : 2 → 1).
- **Vérification live finale** : voir section 4 (déployée et vérifiée sur le site public).

### Correctifs d’audit (relecture unique de la Phase 43)

L’audit a confirmé le correctif salle noire, les codes, l’hôte/bots, la synchronisation poker/blackjack et les
soldes serveur, et relevé des écarts corrigés ici :

1. **Profil écrasé par un nouvel appareil** (miroir remplacé par les valeurs par défaut du client neuf) →
   hydratation serveur avant écho, `mirrorCosmetics` additif, équipement serveur faisant foi après le premier
   instantané, tests serveur + navigateur ci-dessus.
2. **Plafond de liaison du solde solo trop élevé (100 000 000 RC)** → ramené à **1 000 000 RC**, limite de
   confiance unique documentée.
3. **Hôte bloquant la salle d’attente 45 s après fermeture de l’onglet** → transfert immédiat en phase `lobby`
   (`markDisconnected`), test unitaire ajouté.
4. **Crash serveur sur payload `null`** → normalisation des payloads + filet `try/catch` sur chaque handler,
   test d’intégration ajouté.
5. **Comptes** → limiteur 30 tentatives/30 s/IP, jetons valables 30 jours et purgés, `auth:logout` révoque le
   jeton, avatars premium refusés à l’inscription.
6. **Documentation** → priorité réelle de l’URL de serveur (`localStorage` puis `VITE_SERVER_URL`), limites
   assumées, nombres de tests à jour.

Reste non traité (qualité, sans impact fonctionnel bloquant) : le fichier `server/src/index.js` reste un
monolithe (handlers non découpés), `manager.onTableState` garde une première affectation redondante, et le test
« salle noire » reste un test statique de sources/CSS doublé par la campagne live Playwright (pas de test
d’intégration navigateur automatisé dans la CI).

---

## 3. Déploiement du serveur multi (ce qui reste à Alessio)

**Le serveur multi n’est pas en ligne à la fin de cette phase** : GitHub Pages n’héberge que le site statique
et aucune clé / aucun compte Render n’est disponible dans l’environnement Freebuff. Tout est prêt pour un
déploiement en un clic.

1. Ouvrir <https://render.com/deploy?repo=https://github.com/Aless-m28/Gamble> (ou render.com → *New* →
   *Blueprint* → dépôt `Aless-m28/Gamble`).
2. Se connecter avec le compte GitHub d’Alessio et autoriser Render sur le dépôt.
3. Vérifier le Blueprint racine `render.yaml` : service Docker `server/Dockerfile`, plan **Starter**, disque
   persistant 1 Go monté sur `/data`, `DATA_FILE=/data/db.json`, `ALLOWED_ORIGINS` avec
   `https://aless-m28.github.io`. Cliquer **Apply** puis confirmer le plan Starter (facturation Render ;
   le disque persistant est indispensable pour conserver les comptes aux redémarrages et n’existe pas sur
   l’offre gratuite).
   - Option test gratuit sans durabilité : créer un Web Service gratuit (runtime Docker, root `server`,
     `DATA_FILE=/tmp/royale-data/db.json`, `ALLOWED_ORIGINS=https://aless-m28.github.io`) ; les comptes sont
     alors perdus au redémarrage.
4. Attendre la fin du déploiement, copier l’URL `https://<service>.onrender.com` et ouvrir
   `https://<service>.onrender.com/health` : la réponse doit contenir `{"ok":true,...}`.
5. Rebrancher le site **sans rebuild** : sur https://aless-m28.github.io/Gamble/, ouvrir *Salon multijoueur*,
   coller l’URL dans « Adresse du serveur », cliquer *Utiliser ce serveur* (mémorisé dans ce navigateur).
   Pour que tous les visiteurs l’aient par défaut : GitHub → *Settings → Secrets and variables → Actions →
   Variables* → ajouter `VITE_SERVER_URL = https://<service>.onrender.com`, puis relancer le workflow
   *Déployer le frontend sur GitHub Pages*.
6. Créer un compte (pseudo + mot de passe + avatar), choisir « Relier mon solde solo » au premier login, puis
   créer une salle poker ou blackjack par code et partager le code à 6 caractères.

Autres hébergeurs possibles : `server/fly.toml` + volume `royale_data` monté sur `/data` (Dockerfile prévu),
ou Railway avec volume `/data`. Le stockage JSON impose **un seul processus** (pas de scale horizontal) ;
les comptes durables exigent un disque persistant.

---

## 4. Bilan final et vérification live

### Déploiement

- Correctif salle noire : commit `f66430c` sur `main` (workflow *Déployer le frontend sur GitHub Pages*
  run `51011301754` vert), déjà en ligne avant le multi.
- Phase 43 complète : commit **`b60ce1970541f8a3f05763da2005aafa5bbd85f4`** sur `main` (« feat: phase 43 - multi
  par code de salle, comptes avec mot de passe, salle noire corrigée »), déployé par le workflow
  *Déployer le frontend sur GitHub Pages* run `51018825023` (build + deploy verts).
- Correctifs d’audit : commit **`9aac22e57bea733923df88da1fb09866b3e58e23`** sur `main` (« fix: phase 43 - audit
  (profil miroir inter-appareils, robustesse serveur, hôte lobby, jetons) »), déployé par le workflow
  *Déployer le frontend sur GitHub Pages* run `51029248376` (build + deploy verts).
- Live vérifié après ce déploiement : `version.json` `mxyjgeun-fo100q` (`builtAt`
  `2026-12-22T10:05:56.079Z`), JS `assets/index-D5D3k8Ru.js` (830 691 o), CSS `assets/index-86EJbo8X.css`
  (324 398 o). Le CSS live contient `.room-veil{...opacity:0...}` et
  `html[data-tab-hidden=true] .room-veil{animation:none!important;display:none!important}` ; le JS live
  contient `hydrateAccountMirror`, `equipChange`, `auth:logout`, `session:replaced`, `prog:mirror` et
  `wallet:link-solo`. Le premier déploiement Phase 43 (`51018825023`, commit `b60ce19`) avait
  `version.json` `mxyhknn1-d398fu` et JS `assets/index-Cmey88vo.js`.
- Un commit de documentation ultérieur peut relancer le déploiement avec les mêmes assets ; `version.json`
  change à chaque build (identifiant et date), les hashs de bundles peuvent varier selon l’environnement.

### Vérification live Playwright (Chromium, 500×659, rendu logiciel ~5 i/s)

- Parcours réel menu → PLAY → Main Hall → voyage rapide : **17 salles accessibles visitées une par une**
  sur le site public — Slots (SLOT MACHINE HALL), Blackjack (BLACKJACK HALL), Poker (POKER ROOM), Roulette
  (ROULETTE HALL), Craps, Tournaments, VIP (VIP LOUNGE), Astral (ASTRAL LOUNGE), Tavern (PIRATE’S TAVERN),
  Néon 80, Terrasse Vista (LA TERRASSE VISTA), Social (SOCIAL HUB), Bar (THE ROYALE BAR), Cabaret
  (LE CABARET D’OR), Lagon (LE LAGON), High-Roller (LE CLUB HIGH-ROLLER) et retour Hall (MAIN HALL). Toutes
  restent visibles, voiles `.room-veil` et `.room-fade` à `opacity: 0` au repos, aucun écran noir.
- Les **4 salles verrouillées par la progression** (Belvédère, Enchères, Studio, Prestige) ont été vérifiées
  en local avec un profil déverrouillé : **21/21 salles visibles** après correctif (captures `shots/p43scan/*`).
- **Qualité faible** (palier par défaut du navigateur de test, `Faible`) : tout le parcours ci-dessus.
  **Qualité élevée** (bouton pause *High*, snapshot `Élevée`, 143 draw calls) : Roulette visible, voiles
  à 0 (`shots/live-p43-scan/live_high_roulette.jpg`, luminance moyenne 57,4/255).
- **Scénario du bug** (`data-tab-hidden="true"` puis voyage rapide vers Blackjack) : voiles `display: none`,
  salle BLACKJACK HALL visible (`shots/live-p43-scan/live_tabhidden_blackjack.jpg`, luminance moyenne
  55,9/255, 22,7 % de pixels sombres) ; après remise à `false`, le voile réapparaît en transition puis
  revient à 0.
- **Animations réduites + perf faible** (`data-motion="reduce"`, `data-perf="low"`) : voyage rapide vers
  Poker, voiles `display: none`, POKER ROOM visible (`live_motion_reduce_poker.jpg`, moyenne 53,0/255).
  Allers-retours salle → hall → salle et voyages rapides enchaînés (17 salles puis retour hall) sans blocage.
- **Salon multijoueur live** : le panneau affiche « Connect the multiplayer server — The site runs solo until
  a server address is set » avec le champ *Server address* ; le site reste en solo et n’annonce pas de multi
  en ligne.
- **Smoke final après correctifs d’audit** (bundle `index-D5D3k8Ru.js`, qualité Élevée) : PLAY → MAIN HALL,
  voyage rapide vers Blackjack avec `data-tab-hidden="true"` → BLACKJACK HALL, `.room-veil` et `.room-fade`
  `display: none` / `opacity: 0` ; panneau *Multiplayer* live toujours « Connect the multiplayer server »
  (aucun serveur configuré, site en solo). Captures `shots/live-p43-scan/live_final_audit*.jpg`.
- Captures de travail : `shots/live-p43-scan/*`, `shots/repro-p43-*`, `shots/p43scan/*` (non versionnées).

### État du multi et reste à faire

- Multijoueur : **testé et validé en local uniquement** ; le site public reste en solo tant que l’étape 3
  ci-dessus (déploiement Render) n’a pas été faite par Alessio. Ne pas considérer le multi comme en ligne avant
  que `/health` réponde et que l’URL soit saisie / `VITE_SERVER_URL` défini.
- Limites connues : pas de réinitialisation de mot de passe par e-mail ; stockage JSON mono-instance ; les gains
  solo hors ligne ne sont plus reportés automatiquement après la liaison unique du solde solo ; blackjack sans
  split ni assurance ; pas de spectateur dédié pour les nouvelles salles par code au-delà du comportement existant ;
  4 salles restent verrouillées par la progression (comportement voulu).
- Fichiers de travail temporaires (`shots/repro-p43-*`, `shots/p43scan/*`, `shots/live-p43-scan/*`, sauvegardes)
  non inclus dans le commit.
