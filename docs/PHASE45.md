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
| `src/net/p2p/hostEngine.ts` | Moteur **autoritaire** de l’hôte : poker Hold’em (moteur pur `src/games/poker.ts`, bots `src/games/pokerBots.ts`), blackjack multi-joueurs (`src/games/blackjack.ts`), jetons d’entraînement, sièges, tours chronométrés (20 s poker/blackjack, 15 s mises blackjack), bots (délai 0,8 s), déconnexion/reconnexion. `stateFor(viewerId)` filtre les cartes fermées : un invité ne reçoit jamais les cartes des adversaires avant l’abattage. |
| `src/net/p2p/session.ts` | `HostSession` (accueil `hello`/`welcome`, diffusion d’états filtrés, actions, chat, `host-left`) et `GuestSession` (envoi d’intentions, réception des états, détection de fermeture du lien). |
| `src/net/onlineStore.ts` | Magasin zustand du multi P2P (`hostGame`, `joinByCode`, `useManualHost`, `acceptManualAnswer`, `submitManualOffer`, `startTable`, `action`, `sendTableChat`, `leaveTable`, `clearHostLeft`…). Identité de table (pseudo + avatar) stockée dans `sessionStorage`, **propre à chaque onglet** : deux onglets du même navigateur ont deux identités distinctes et peuvent jouer l’un contre l’autre. Les exports historiques (`status`, `configured`, `profile`, `register`, `login`, `leaderboard`, `emitAck`…) restent présents en **stubs inertes** pour les modules solo (`bonusStore`, `progression/actions.ts`, `ProgressHub`, `Game`) : `status` vaut toujours `'solo'` à l’exécution. |
| `src/ui/online/OnlineLobby.tsx` | Salon : identité de table, création de salle Poker/Blackjack, code court, salle d’attente avec joueurs présents, cases à cocher « Compléter avec des bots », bouton « Lancer la partie (+N bots) », repli par code long (hôte et invité), aide et rappel « jetons d’entraînement uniquement ». |
| `src/ui/online/OnlineTable.tsx` | Table de jeu P2P : poker (cartes communes, sièges, pot, actions Se coucher / Parole / Suivre / Relancer / Tapis, résultat d’abattage) et blackjack (mise, Tirer / Rester / Doubler, banque, résultats), chat, overlay « L’hôte a quitté la table ». |
| `src/ui/online/parts.tsx`, `OnlineBar.tsx` | Badges/avatars, cartes, chat, toast global, barre d’accès « Entre amis · entraînement ». |
| `src/net/onlineLogic.ts` | Helpers purs conservés (`smoothFactor`, `lerpAngle`, `planarDistance`, `uniquePresence`, `cardLabel`, `avatarAccent`, `rc`) + `jt()` pour les jetons d’entraînement. Les fonctions serveur (`normalizeServerUrl`, `serverUrlFromEnv`, `statusLabel`) sont supprimées. |
| `vite.config.ts` | Proxys `/socket.io` et `/health` retirés. |
| `package.json` | `peerjs@^1.5.5` ajouté ; `socket.io-client` retiré. |

### 2.2 Protocole applicatif (sur le canal WebRTC)

- Invité → hôte : `hello` (identité), `action` (`poker:fold|check|call|raise|allin`, `bj:bet|hit|stand|double`), `guest-chat`, `ping`.
- Hôte → invité : `welcome` (identité + état filtré), `state` (état filtré pour ce spectateur), `chat`, `notice`, `host-left`, `pong`.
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
3. **Hôte** : colle le code de réponse et valide. Le canal WebRTC s’ouvre directement entre les deux navigateurs.
   L’invité voit alors la salle, et la partie se joue exactement comme avec le code court.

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

- **Le navigateur de l’hôte doit rester ouvert** pendant toute la partie : la table vit dans son navigateur.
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

- Tests unitaires et d’intégration : `src/net/__tests__/phase45.test.ts` (protocole, codes courts/longs, négociation
  PeerJS simulée, négociation WebRTC manuelle simulée, moteur poker main complète + cartes cachées, blackjack 2
  humains + bots, déconnexion/reconnexion, départ de l’hôte, magasin P2P, interface sans serveur/compte, isolation
  du solo, documentation) et `src/net/__tests__/onlineLogic.test.ts` mis à jour.
- `npm run typecheck`, `npx vitest run`, `npm run build` : à reporter dans la section 7 après exécution.
- Vérification en ligne sur https://aless-m28.github.io/Gamble/ : deux onglets cloud (hôte + invité) rejoignent la
  même table par le code court, jouent une main de poker et une main de blackjack ; capture du solde solo avant et
  après la session multi (inchangé) ; absence de champ d’URL serveur et d’inscription de compte.

## 7. Résultats de vérification (à compléter après déploiement)

_(section mise à jour à la fin de la phase avec les hashs de build, les nombres de tests et les captures)_
