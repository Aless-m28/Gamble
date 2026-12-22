# Phase 45 — Multijoueur pair à pair « entre amis » (entraînement), sans serveur ni compte

Date : 22 décembre 2026. Repo : `Aless-m28/Gamble`, branche `main`, site : https://aless-m28.github.io/Gamble/.

Décision d’Alessio : « je veux pas de serveur », « l’idée de relier les navigateurs était une bonne idée »,
« je pensais que jouer en multi n’affecterait pas le solde dans le jeu, uniquement un mode entraînement entre potes ».

## 1. Ce qui change pour le joueur

- **Plus de serveur multijoueur** : le panneau « Connect the multiplayer server », le champ d’URL serveur,
  l’inscription et la connexion de compte ont disparu de l’interface publique. Aucun compte, aucun mot de passe,
  aucune clé, aucun service payant.
- **Multi pair à pair (WebRTC)** : l’hôte ouvre la table dans **son navigateur** ; les autres navigateurs s’y
  connectent directement par un canal de données WebRTC. L’hôte fait autorité sur les cartes, les mises et les
  résultats (moteur `HostEngine`).
- **Mode entraînement uniquement** : chaque siège reçoit **1 000 jetons d’entraînement (JT)** au lancement de la
  session, remis à zéro à chaque nouvelle session et rechargés automatiquement quand ils sont presque épuisés.
  Ils sont affichés partout comme « jetons d’entraînement » / `JT`. **Aucun Royal Chip (RC) réel n’est gagné ni
  perdu** : le multi n’appelle jamais le portefeuille, le profil, les succès, la carrière, la boutique, les
  statistiques ni l’inventaire du solo. Le solde solo reste strictement inchangé après une session multi.
- **Poker et blackjack de 2 à 6 joueurs** : l’hôte voit les joueurs présents, peut compléter les places libres
  avec des bots (jusqu’à 6 sièges) et lance la partie. Chat de table (messages rapides, émotes), sièges, mises,
  tours et résultats sont synchronisés en direct.

## 2. Architecture pair à pair

```
 Navigateur HÔTE                                 Navigateur INVITÉ
┌──────────────────────────┐                    ┌──────────────────────────┐
│ OnlineLobby / OnlineTable│                    │ OnlineLobby / OnlineTable│
│ onlineStore (zustand)    │                    │ onlineStore (zustand)    │
│  HostSession ────────────┼── DataLink WebRTC ─┼── GuestSession           │
│  HostEngine (autoritaire)│   (canal ordonné)  │  (intentions + affichage)│
└──────────────────────────┘                    └──────────────────────────┘
        │  code court : PeerJS public (0.peerjs.com, sans compte) — salle `royale45-<CODE>`
        │  repli      : offre/réponse SDP copiées-collées (STUN publics, aucun TURN)
```

### 2.1 Fichiers

| Fichier | Rôle |
| --- | --- |
| `src/net/p2p/types.ts` | Types partagés (`TableState` avec `training: true`, `PokerState`, `BjHand`, `P2PIdentity`, `ChatMessage`…). |
| `src/net/p2p/protocol.ts` | Code de salle court (6 caractères, alphabet sans `I/O/0/1`), identifiant PeerJS `royale45-<CODE>`, serveurs STUN publics gratuits (`stun.l.google.com:19302`, `stun1.l.google.com:19302`, `global.stun.twilio.com:3478`), encodage/décodage des codes longs `ROYALE45-OFFER:` / `ROYALE45-ANSWER:` (SDP + JSON en base64url), nettoyage des pseudos, avatars et messages. |
| `src/net/p2p/transport.ts` | `DataLink` commun ; `BufferedLink` (tampon avant pose des callbacks) ; `startPeerHost` / `connectPeerGuest` (PeerJS public, délais 7 s / 9 s, erreurs lisibles) ; `createManualHost` / `joinManualOffer` (WebRTC manuel, offre/réponse SDP, `RTCPeerConnection` injectable pour les tests). |
| `src/net/p2p/hostEngine.ts` | Moteur **autoritaire** de l’hôte : poker Hold’em (moteur pur `src/games/poker.ts`, bots `src/games/pokerBots.ts`), blackjack multi-joueurs (`src/games/blackjack.ts`), jetons d’entraînement, sièges, tours chronométrés (20 s poker/blackjack, 15 s mises blackjack), bots (délai 0,8 s, double sur 11 permis), déconnexion/reconnexion. **Identité de siège** : chaque siège a un identifiant **public** (`s1-xxxx`, diffusé, utilisé par l’UI et le chat) et un **jeton privé** (l’identifiant d’onglet envoyé dans `hello`, jamais diffusé). Seul le porteur du jeton privé peut reprendre un siège déconnecté ; un siège encore connecté ne peut jamais être pris par un autre lien, et un identifiant public ne donne aucun droit d’action ni de lancement. `stateFor(jeton)` indique le siège public du destinataire dans `you`, et filtre les cartes fermées : un invité ne reçoit jamais les cartes des adversaires avant l’abattage. |
| `src/net/p2p/session.ts` | `HostSession` (accueil `hello`/`welcome`, refus d’un siège déjà connecté, diffusion d’états filtrés, actions, chat, `host-left`) et `GuestSession` (un seul `hello` par lien, validation de forme des états reçus via `isTableState`, envoi d’intentions, réception des états, détection de fermeture du lien ; `connected` repasse à faux quand l’hôte part). |
| `src/net/onlineStore.ts` | Magasin zustand du multi P2P (`hostGame`, `joinByCode`, `useManualHost`, `acceptManualAnswer`, `submitManualOffer`, `startTable`, `action`, `sendTableChat`, `leaveTable`, `clearHostLeft`…). Identité de table (pseudo + avatar) stockée dans `sessionStorage`, **propre à chaque onglet** : deux onglets du même navigateur ont deux identités distinctes et peuvent jouer l’un contre l’autre. Les exports historiques (`status`, `configured`, `profile`, `register`, `login`, `leaderboard`, `emitAck`…) restent présents en **stubs inertes** pour les modules solo (`bonusStore`, `progression/actions.ts`, `ProgressHub`, `Game`) : `status` vaut toujours `'solo'` à l’exécution. |
| `src/ui/online/OnlineLobby.tsx` | Salon : identité de table, création de salle Poker/Blackjack, code court, salle d’attente avec joueurs présents, cases à cocher « Compléter avec des bots », bouton « Lancer la partie (+N bots) », repli par code long (hôte et invité), aide et rappel « jetons d’entraînement uniquement ». |
| `src/ui/online/OnlineTable.tsx` | Table de jeu P2P : poker (cartes communes, sièges, pot, actions Se coucher / Parole / Suivre / Relancer / Tapis, résultat d’abattage) et blackjack (mise, Tirer / Rester / Doubler, banque, résultats), chat, overlay « L’hôte a quitté la table ». |
| `src/ui/online/parts.tsx`, `OnlineBar.tsx` | Badges/avatars, cartes, chat, toast global, barre d’accès « Entre amis · entraînement ». |
| `src/net/onlineLogic.ts` | Helpers purs conservés (`smoothFactor`, `lerpAngle`, `planarDistance`, `uniquePresence`, `cardLabel`, `avatarAccent`, `rc`) + `jt()` pour les jetons d’entraînement. Les fonctions serveur (`normalizeServerUrl`, `serverUrlFromEnv`, `statusLabel`) sont supprimées. |
| `vite.config.ts` | Proxys `/socket.io` et `/health` retirés. |
| `package.json` | `peerjs@^1.5.5` ajouté ; `socket.io-client` retiré. |

### 2.2 Protocole applicatif (sur le canal WebRTC)

- Invité → hôte : `hello` (identité avec jeton privé d’onglet), `action` (`poker:fold|check|call|raise|allin`, `bj:bet|hit|stand|double`), `guest-chat`, `ping`.
- Hôte → invité : `welcome` (identité + état filtré), `state` (état filtré pour ce spectateur), `chat`, `notice`, `host-left`, `pong`.
- Dans tout état diffusé, les sièges portent uniquement leur identifiant public (`you` = ton propre siège, `hostId` = siège de l’hôte) ; le jeton privé d’un joueur n’apparaît jamais dans `seats`, le poker, le blackjack ou le chat.
- Toute action est validée côté hôte (siège, phase, tour, montant, mise min 10 / max 500 JT, tapis, règles) ; une action hors tour ou hors phase est refusée avec un message. Le client n’envoie que des **intentions**, jamais un résultat.
- Bots : profils nommés/avatars du catalogue, décisions via `decideBotAction` au poker et stratégie de base simplifiée au blackjack.

### 2.3 Déroulement d’une manche

- **Poker** : blindes 10/20 JT, bouton tournant, cave 1 000 JT rechargée automatiquement sous 100 JT, main suivante 5 s après le résultat, cartes fermées masquées aux autres, abattage révélé uniquement aux joueurs non couchés.
- **Blackjack** : sabot de 6 jeux (re-mélangé sous 30 cartes), mise humaine 10–500 JT, mise bot automatique, 15 s pour miser puis distribution automatique, tours de 20 s, la banque tire à 17 et règle (blackjack 3:2, égalité remboursée, double autorisé sur deux cartes), nouvelle manche 5 s après les résultats.
- **Déconnexion d’un joueur** : son siège est conservé ; à son tour, l’hôte joue automatiquement pour lui (parole si possible, sinon se coucher au poker ; rester au blackjack). En lobby, le siège est libéré après 60 s.
- **Reconnexion** : le même onglet/navigateur qui se reconnecte avec le même code de salle dans le délai de grâce retrouve automatiquement son siège et sa cave d’entraînement (même identifiant `sessionStorage`), y compris en pleine main.
- **Départ de l’hôte** : l’hôte prévient les invités (`host-left`), puis ferme les liens ; côté invité, un écran clair « L’hôte a quitté la table » s’affiche avec retour au salon. Si l’onglet de l’hôte est fermé brutalement, la fermeture du canal WebRTC déclenche le même écran.

## 3. Les deux façons de se rejoindre

### 3.1 Code de salle court (méthode normale)

1. L’hôte clique sur **Créer une salle Poker** ou **Créer une salle Blackjack** : un code de 6 caractères s’affiche
   (ex. `ABC234`, sans `I`, `O`, `0`, `1`).
2. L’invité saisit ce code dans **Rejoindre la salle**.
3. La signalisation passe par le **serveur public gratuit PeerJS** (`0.peerjs.com`, aucun compte, aucune clé) :
   l’hôte enregistre l’identifiant `royale45-<CODE>`, l’invité s’y connecte. Une fois le canal WebRTC ouvert,
   les échanges de jeu passent **directement de navigateur à navigateur** ; PeerJS n’est plus utilisé pour les cartes.
4. Seuls des serveurs **STUN publics gratuits** sont configurés (aucun serveur TURN, aucune clé).

### 3.2 Repli obligatoire : code d’invitation long (offre/réponse WebRTC)

Si le service de code court est injoignable (délai dépassé, erreur réseau, WebRTC indisponible côté PeerJS), l’écran
bascule automatiquement sur le repli manuel, également accessible à la main depuis le salon
(« Le code court ne marche pas ? Utiliser un code d’invitation long » / « Utiliser un code long à la place ») :

1. **Hôte** : génère une offre SDP complète (candidats ICE inclus) affichée sous forme de code long
   `ROYALE45-OFFER:…`. Message affiché : « Copie ce code dans Discord, ton pote le colle ici. Il te renvoie un
   code de réponse : colle-le ci-dessous. »
2. **Invité** : colle ce code d’invitation long dans « Code d’invitation long de l’hôte », obtient un code de
   réponse `ROYALE45-ANSWER:…` et le renvoie à l’hôte (Discord, SMS, etc.).
3. **Hôte** : colle le code de réponse et valide. L’hôte attend l’ouverture **réelle** du canal de données WebRTC
   (20 s maximum, message d’erreur clair sinon ; côté invité, 3 minutes pour que l’hôte valide la réponse),
   puis l’invité voit la salle et la partie se joue exactement comme avec le code court. Pendant l’attente,
   l’ancien code d’offre et le champ de réponse sont masqués, et un échec tardif du code court PeerJS
   n’écrase plus une connexion manuelle en cours ou réussie.
4. **Invités suivants** : une fois l’invité connecté, l’hôte voit « Invité connecté ✓ » et peut cliquer sur
   « Générer un nouveau code long (autre invité) » pour ouvrir une nouvelle offre ; les liens déjà ouverts restent
   actifs. Chaque invité en repli long a donc sa propre offre/réponse, jusqu’à 6 joueurs.

Les codes longs tolèrent espaces et retours à la ligne du copier-coller ; un code corrompu, tronqué, ou du mauvais
type (offre collée comme réponse, réponse collée comme offre) est refusé avec un message clair.

## 4. Le dossier `server/` : conservé mais inactif

Le dossier `server/` (serveur Node + Socket.IO de la Phase 43 : comptes, tables, progression serveur) **n’est pas
supprimé** : il reste dans le dépôt pour l’historique et ses tests propres (`npm --prefix server test`). En revanche,
**il n’est plus utilisé par l’interface publique** :

- `socket.io-client` a été retiré de `package.json` / `package-lock.json` ; le client n’importe plus Socket.IO.
- `vite.config.ts` ne proxifie plus `/socket.io` ni `/health`.
- `src/net/onlineStore.ts` ne se connecte à aucun serveur : les fonctions historiques (`register`, `login`,
  `setServerUrl`, `quickMatch`, `spin`, `leaderboard`, `emitAck`…) sont des stubs inertes qui renvoient un refus
  explicite, et `status` reste `'solo'`.
- Aucun fichier de `src/` ne référence `server/` ni une URL de serveur.
- Le déploiement GitHub Pages ne publie que le build statique (`dist/`) ; `server/` n’est pas déployé.

## 5. Limites connues

- **Le navigateur de l’hôte doit rester ouvert** pendant toute la partie : la table vit dans son navigateur. Sur
  mobile, le multi est accessible depuis l’accueil (bouton « Entre amis · entraînement ») et depuis le menu Pause
  en jeu.
- **Pas de partie si l’hôte ferme** son onglet, recharge la page ou perd sa connexion : les invités voient
  « L’hôte a quitté la table » et la session s’arrête. (Une reconnexion à la même salle n’est possible que si
  l’hôte a rouvert une salle et communiqué le nouveau code ; le siège et la cave sont alors recréés à 1 000 JT.)
- **Qualité selon la connexion** : la fluidité et la latence dépendent du réseau et de la distance entre les
  joueurs (WebRTC pair à pair). Chaque action attend l’aller-retour vers l’hôte ; les délais de tour (15–20 s)
  laissent de la marge sur une connexion lente.
- **Pas de serveur TURN** : seuls des serveurs STUN publics gratuits sont utilisés. Sur certains réseaux très
  restrictifs (NAT symétrique, pare-feu d’entreprise bloquant l’UDP), la connexion directe peut échouer ; le code
  long n’y change rien (même transport WebRTC).
- **Signalisation par PeerJS public** : le code court dépend de la disponibilité du service gratuit `0.peerjs.com`
  (aucun SLA). C’est précisément pour cela que le repli par code long est obligatoire et proposé automatiquement.
- **Pas de spectateurs, pas de partie rapide, pas de classement en ligne, pas de roulette/craps/machines en multi** :
  le multi P2P se limite au poker et au blackjack d’entraînement. Le reste du casino reste le solo intact.
- **Pas de vraie partie entre deux ordinateurs distants testée depuis le cloud** : l’environnement de vérification
  est une VM cloud unique, sans second réseau ni second poste. Les tests couvrent la négociation (PeerJS simulé et
  WebRTC manuel simulé), le moteur et les sessions ; la vérification en ligne porte sur deux onglets du même
  navigateur cloud, avec le service PeerJS public réel. Une connexion réelle entre deux ordinateurs sur Internet
  (et a fortiori derrière des NAT différents) reste à confirmer par Alessio et un ami.
- **Pas de persistance** : salon, jetons d’entraînement, chat et historique de table disparaissent à la fermeture de
  l’onglet ou au départ de la table. Aucune sauvegarde n’est écrite dans le stockage du solo.
- **Hors périmètre** : le multi n’est pas relié au compte, au profil, aux succès ni au mode démo ; l’identité de
  table est un simple pseudo + avatar stocké dans `sessionStorage`.

## 6. Tests et vérifications

- **Tests automatisés** : `src/net/__tests__/phase45.test.ts` (22 tests : protocole et validation d’état, codes
  courts/longs, négociation PeerJS simulée, négociation WebRTC manuelle simulée, **deux invités successifs en repli
  long**, moteur poker main complète + cartes cachées, **protection des sièges : id public ≠ jeton privé, aucune
  fuite de jeton, reprise d’un siège connecté refusée**, blackjack 2 humains + bots, déconnexion/reconnexion,
  départ de l’hôte, chat, magasin P2P, interface sans serveur/compte, accès accueil mobile, isolation du solo,
  documentation) et `src/net/__tests__/onlineLogic.test.ts` (5 tests). Suite complète : **71 fichiers, 807 tests
  passés** ; `npm run typecheck` vert ; `npm run build` vert. Le build local produit `dist/version.json` et un JS
  initial d’environ 819 kB (253 kB gzip), PeerJS étant chargé à la demande seulement à l’ouverture du multi.
- **Déployé sur https://aless-m28.github.io/Gamble/** : workflow `deploy.yml` vert, `version.json` et
  `index.html` vérifiés en ligne ; le JS initial livré ne contient plus Socket.IO ni « Connect the multiplayer
  server ». Le build de référence vérifié en ligne est `mxyq26ha-b8vkwd` (`builtAt 2026-12-22T13:10:49.371Z`,
  `assets/index-BXswhpyx.js`, `assets/index-32SpDCIs.css`). Le correctif final (barre d’accès au multi en bas à
  droite en jeu pour ne plus être recouverte par la barre de session, libellés du menu Pause, accès « Entre amis »
  depuis l’accueil, traduction des raisons de fin de session, repli long multi-invités avec confirmation d’ouverture
  du canal et sans écrasement par un échec tardif du code court, identité de siège protégée) est inclus dans le
  déploiement final ; ses vérifications en ligne sont décrites ci-dessous.
- **Vérification en ligne dans le navigateur cloud (deux onglets du même navigateur, build déployé)** :
  - salon public sans champ d’URL serveur, sans champ mot de passe ni inscription (0 champ `password`, 0 mention
    « server url »), avec le badge « Practice chips only — no real RC at stake », le repli « long invite code » et
    le texte « copy it into Discord » ;
  - **poker** : l’hôte crée la salle (code court `A2HHBV`), l’invité la rejoint via le service PeerJS public réel
    (« Connected to the host »), l’hôte voit 2 joueurs puis lance avec 4 bots ; main n°1 jouée jusqu’à l’abattage
    (« Showdown · Pot 1 725 JT », gagnant +1 725 JT, « Three of a kind, aces »), visible sur les deux pages ;
    captures `shots/p45/live_poker_start_*.png` et `live_poker_result_*.png` ;
  - **départ de l’hôte** : l’invité voit l’écran « The host left the table » (capture
    `shots/p45/live_host_left_guest.png`) ;
  - **blackjack** : nouvelle salle `6CP4ZY` rejointe par code court, manche jouée avec les deux humains (mises de
    50 JT, hôte 2♦ 9♦ = 11, invité 5♦ 9♦ puis J♥ = 24, banque 19 → « Joueur : 11 — Lost », « Joueur : 24 — Lost »),
    résultats et jetons d’entraînement (1 025 JT / 950 JT) visibles sur les deux pages ; captures
    `shots/p45/live_bj_room_*.png` et `live_bj_result_*.png` ;
  - **repli par code long en conditions réelles** : l’hôte clique « Use a long code instead » (offre
    `ROYALE45-OFFER:…`, 1 061 caractères), l’invité la colle et obtient une réponse `ROYALE45-ANSWER:…` (1 062
    caractères), l’hôte valide et l’invité est connecté (2 joueurs dans la salle) ; captures
    `shots/p45/live_manual_answer_guest.png`, `live_manual_connected_host.png` ;
  - **solde solo inchangé** : avant la session, solde 10 610 RC (`shots/p45/live_solo_before.png`) ; après les
    sessions poker + blackjack et retour à l’accueil, solde 10 610 RC (`shots/p45/live_solo_after.png`), portefeuille
    et profil identiques (totalGagné 0, totalPerdu 30, 1 entrée d’historique, 2 entrées de tables, XP 347,
    3 parties jouées, 5 succès) ; l’historique et les statistiques du multi n’apparaissent nulle part dans le solo.
- **Vérifications du build final** (voir `version.json` en ligne et captures `shots/p45/final_*.png`) : détail des
  contrôles effectués après le dernier déploiement dans la section 6.1 ci-dessous.

### 6.1 Contrôles du build final (observés sur le site publié)

- **Déploiement** : workflow `deploy.yml` vert (run `523`, commit `71cc1cc`), `version.json` live
  `mxys8jfy-epph0i` (`builtAt 2026-12-22T14:11:45.246Z`) puis dernier déploiement CSS (masquage de la barre de
  session solo sur une table multi, voir `version.json` en ligne) ; `index.html` et CSS/JS initiaux identiques au
  build local, aucun `socket.io`, aucun « Connect the multiplayer server ».
- **Accueil et salon** : bouton « 👥 Entre amis · entraînement » présent dans l’accueil (donc accessible sur mobile
  sans passer par le menu Pause) ; clic → salon « Play with friends, no server » avec badge « Practice chips only —
  no real RC at stake », 0 champ mot de passe, aucune mention de compte / serveur, aide « long invite code » et
  Discord, boutons créer Poker / Blackjack et rejoindre. En jeu, la barre d’accès `.online-bar` est placée en bas à
  droite (x 1019–1264) sans chevauchement avec la barre de session centrée (x 461–818) ; un clic souris réel à son
  centre ouvre bien le salon. Le menu Pause affiche « Play with friends · poker & blackjack (practice) » et le
  texte « No server, no account… Practice chips only: your solo balance never changes. ».
- **Poker (deux onglets, build final)** : salle courte `FZXH28` rejointe par le service PeerJS public réel ; l’hôte
  voit 2 joueurs puis lance (+4 bots). Chaque onglet ne porte les étiquettes `host` et `you` que sur ses propres
  sièges (vérifié : 1 « you » par onglet), et ne voit que ses propres cartes fermées (hôte : 2 cartes + 4 dos de
  bots ; invité : 2 cartes + 4 dos). Main n°2 jouée jusqu’à l’abattage : résultat identique sur les deux onglets
  (« Showdown · Pot 3 330 JT », « Marco « Lux » +990 JT », « Dorian Bluff +2 340 JT », « PoteTest : 2♦ 3♣ — Pair 3 »,
  « Marco « Lux » : K♦ Q♦ — Straight (ace high) », « Dorian Bluff : A♥ 5♥ — Flush (ace high) »), caves 1 000 JT
  (hôte) et 0 JT (invité, tapis joué), captures `shots/p45/final_poker_result_host_1280.png` et
  `final_poker_result_guest_1280.png`.
- **Blackjack (deux onglets, build final)** : salle courte `QQ7LGG` rejointe, manche jouée avec mises de 50 JT des
  deux humains : résultat identique sur les deux onglets (« Dealer : 17 · Joueur : 14 — Lost · PoteTest : 19 — Won
  (+100 JT) »), caves 950 JT (hôte) et 1 050 JT (invité), mêmes étiquettes `host` / `you` correctes, captures
  `shots/p45/final_bj_result_host_1280.png` et `final_bj_result_guest_1280.png`.
- **Repli long sur le build final** : offre `ROYALE45-OFFER:…` (1 051 caractères) → réponse `ROYALE45-ANSWER:…` →
  validation hôte : l’hôte voit « Invité connecté ✓. Pour un autre pote, génère un nouveau code long. », l’ancien
  code d’offre, le champ de réponse et le bouton « Valider la réponse » disparaissent ; l’invité voit la salle
  (« Connected to the host », 2 joueurs). L’état connecté reste intact au-delà du délai PeerJS de 7 s (plus
  d’écrasement par un échec tardif du code court). Le clic sur « Générer un nouveau code long (autre invité) »
  produit une nouvelle offre (champ de réponse vidé, joueurs toujours 2) ; sur le cloud, la génération de la
  deuxième offre a pris plus de 30 s (réseau lent), d’où un délai d’attente généreux côté test.
- **Solde solo** : après les sessions poker + blackjack + essais de repli long, retour à l’accueil : « 10 610 ROYAL
  CHIPS » (`shots/p45/final_solo_after_1280.png`), portefeuille `balance: 10610`, profil inchangé (XP 347, 3 parties
  jouées, gagné 0, perdu 30, 1 entrée d’historique) ; aucune écriture du multi dans `localStorage` (clés solo
  identiques avant/après). La barre de session solo « Session : -30 RC » est masquée sur une table multi.

## 7. Ce qui n’a pas pu être testé

- **Vraie connexion entre deux ordinateurs sur Internet** : la VM cloud ne dispose que d’un seul navigateur et d’un
  seul réseau. Les deux pages vérifiées sont deux onglets du même navigateur cloud, qui passent bien par le service
  PeerJS public réel et par WebRTC (le repli manuel a aussi ouvert un vrai `RTCPeerConnection` entre les deux
  onglets), mais rien ne prouve une traversée de NAT entre deux boxes différentes. À confirmer par Alessio avec un
  ami sur un autre réseau.
- **Réseaux restrictifs sans TURN** : un NAT symétrique ou un pare-feu bloquant l’UDP peut empêcher la connexion
  directe ; aucun serveur TURN n’est configuré (choix « aucun service payant, aucune clé »).
- **Durée de vie réelle du service public PeerJS** : dépend d’un service gratuit sans garantie ; le repli long est
  prévu pour cela.
- **Fermeture brutale de l’onglet hôte** : le cas « bouton Quitter » est vérifié en ligne ; la fermeture sauvage de
  l’onglet repose sur l’événement de fermeture du canal WebRTC (couvert par les tests de session, non rejoué à la
  main en ligne).
- **Reconnexion en pleine partie** : couverte par les tests du moteur (siège conservé, même cave d’entraînement) ;
  non rejouée en ligne avec une coupure réseau réelle.
- **Mobile réel, FPS, son** : non mesurés ; le multi est accessible depuis le bouton « Entre amis · entraînement »
  de l’accueil et depuis le menu Pause en jeu, mais le confort de jeu sur petit écran (taille des cartes, zoom,
  clavier virtuel du chat) n’a pas été évalué sur téléphone physique.
- **Repli long à deux invités en conditions réelles** : couvert par les tests (deux offres/réponses successives
  ouvrent deux liens et trois joueurs humains) et le nouvel écran « Invité connecté ✓ / Générer un nouveau code
  long » est vérifié ; le second invité n’a pas été rejoué en ligne avec de vrais copier-coller Discord.

