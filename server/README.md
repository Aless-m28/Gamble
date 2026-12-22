# Royale Casino — serveur multijoueur autoritaire (Phase 43) — INACTIF depuis la Phase 45

> **⚠️ INACTIF depuis la Phase 45.** Le multi du site public est désormais **pair à pair (WebRTC)** :
> aucun serveur à héberger, aucun compte. Ce dossier `server/` est conservé en place pour l’historique
> et les tests serveur, mais il **n’est plus chargé, appelé ni référencé par l’interface publique**
> (`socket.io-client` a été retiré du client, les proxies `/socket.io` et `/health` ont été retirés de
> `vite.config.ts`). Voir [docs/PHASE45.md](../docs/PHASE45.md).

Serveur Node.js 22 + Socket.IO pour le casino 3D Royale Casino. Le frontend reste un site
statique sur GitHub Pages ; ce serveur vit à part (`server/`) et s’héberge sur Render, Railway,
Fly.io ou tout hôte Docker/Node.

**Monnaie virtuelle uniquement** : les Royal Chips sont offerts (solde de départ 10 000), sans valeur réelle.

## Ce que fait le serveur

- **Comptes (Phase 43)** : pseudo (2–16 caractères), **mot de passe** (6 à 128 caractères, haché avec
  **scrypt + sel aléatoire**, jamais stocké en clair) et avatar gratuit (`FREE_AVATARS` uniquement à
  l’inscription). Chaque connexion réussie émet un **nouveau jeton de session** valable 30 jours pour
  l’appareil, sans invalider les autres jetons ; `auth:logout` révoque le jeton de l’appareil et les jetons
  expirés sont purgés. Limiteur : 30 tentatives d’authentification par IP et par 30 s. Une seule session
  active à la fois par compte (l’ancien onglet est déconnecté proprement). Stockage : fichier JSON
  (`DATA_FILE`) écrit de façon atomique, sans dépendance native.
- **Liaison du solde solo (première connexion)** : `wallet:link-solo` transfère une seule fois le solde
  solo local (plafond 1 000 000 RC) ou conserve le solde du compte (`balance: null`). Ensuite le serveur
  est strictement autoritaire : `wallet:claim-offline` est refusé et l’ancien mécanisme de report hors ligne
  est plafonné à 20 000 RC cumulés par compte avant liaison. Profil, avatar, XP, succès, inventaire,
  équipement et historique sont persistés sur le compte et retrouvés depuis n’importe quel appareil :
  `prog:mirror` est fusionné de façon additive (union inventaire/succès, `max` XP, équipement serveur
  conservé après le premier instantané ; `equipChange: true` pour un changement explicite), et `prog:update`
  renvoie `mirror`/`mirrorSynced` pour hydrater un client neuf avant tout écho.
- **Présence et salons** : 11 salles. Positions validées (bornes du bâtiment) et limitées à
  10 messages/s côté serveur, diffusées à 10 Hz ; le client interpole.
- **Tables** : publiques (liste, matchmaking : vrais joueurs d’abord, puis bots), privées et **salles par
  code** (poker / blackjack) : code de **6 caractères** tiré cryptographiquement dans un alphabet sans
  ambiguïté (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, ni I, ni O, ni 0, ni 1), unique parmi les tables ouvertes.
  La salle reste en phase `lobby` : l’hôte voit les joueurs présents et lance la partie (`table:start`) ;
  les places libres sont alors complétées par des bots (jusqu’à 6 au poker, 5 au blackjack). Si l’hôte
  quitte la salle d’attente, l’hôte est transféré au joueur humain suivant ; s’il ferme son onglet en phase
  `lobby`, le transfert est immédiat (sans attendre le délai de grâce de 45 s).
- **Robustesse** : payloads socket normalisés et chaque handler enveloppé dans un `try/catch` (un payload
  `null` ou primitif renvoie une erreur propre sans arrêter le processus).
- **Autoritaire** : le client n’envoie que des intentions (`roulette:bet`, `bj:hit`, `poker:raise`…).
  Le serveur vérifie la phase, le tour, le montant, les limites de table et le solde, tire l’aléatoire
  (`crypto.randomInt`), applique les règles et diffuse l’état. Anti-triche : soldes verrouillés côté serveur,
  actions hors tour ou hors fenêtre rejetées, délai minimal entre actions et plafond de 15 actions / 2 s.
- **Jeux** : roulette européenne (toutes les zones et paiements), blackjack (tirer, rester, doubler,
  blackjack 3:2), baccarat (commission 5 %), craps (Pass / Don’t Pass, point), poker Texas Hold’em
  (cash game et Sit & Go : blindes, relances, all-in, cagnottes secondaires, partage), machines à sous
  (tirage serveur, gains diffusés, cagnotte partagée par machine).
- **Bots** : 4 niveaux (débutant, intermédiaire, avancé, expert), 12 profils avec nom et avatar, stratégies
  distinctes (le débutant paie trop et fait des erreurs, l’expert joue serré et calcule les cotes).
- **Chat** : salon de la salle courante et chat de table, messages rapides, émotes, filtre (longueur 140,
  caractères de contrôle retirés, liens et insultes simples refusés, anti-spam délai 800 ms + doublons).
- **Déconnexion / reconnexion** : siège réservé 45 s (configurable). Pendant ce temps, les bots ou les
  délais de tour jouent à votre place (poker : checker/se coucher). Reconnexion avec le jeton dans le délai =
  même place, même argent. Sinon le siège est libéré et le tapis restant revient au solde.
- **Nettoyage** : les tables sans humain depuis 30 s sont supprimées (timers, sièges, banque des bots).

## Lancer en local

```bash
cd server
npm install
npm start            # http://localhost:8787  (santé : GET /health)
npm test             # 104 tests (règles, hold’em, tables, anti-triche, bots, reconnexion, comptes,
                     # salles par code, 2 clients réels, poker et blackjack multijoueurs, profil miroir,
                     # payloads null, limiteur, jetons révoqués/expirés)
```

Puis côté frontend (deux possibilités) :

```bash
# 1) URL au build
VITE_SERVER_URL=http://localhost:8787 npm run dev

# 2) Sans rebuild : lancer le frontend, ouvrir Salon multijoueur → « Adresse du serveur »
#    et saisir http://localhost:8787 (ou « same-origin » avec le proxy Vite vers 8787).
npm run dev
```

Ouvrez deux navigateurs (ou deux profils) : créez un compte dans chacun, ouvrez le salon, créez une
salle poker ou blackjack par code, partagez le code à 6 caractères, l’hôte lance la partie (les places
libres sont complétées par des bots).

## Variables d’environnement

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` | `8787` | Port HTTP + Socket.IO (Render/Railway/Fly le fournissent). |
| `DATA_FILE` | `server/data/db.json` | Fichier JSON des comptes et jetons. À placer sur un disque persistant. |
| `ALLOWED_ORIGINS` | GitHub Pages + localhost | Origines CORS autorisées, séparées par des virgules. |
| `NODE_ENV` | — | `production` sur l’hébergeur. |

Voir `.env.example`.

## Déployer

> **État actuel : le serveur n’est pas encore hébergé.** Le site GitHub Pages reste en solo tant qu’Alessio
> n’a pas déployé `server/` et indiqué l’URL du serveur (champ dans le salon ou variable `VITE_SERVER_URL`).

Le serveur n’est **pas** déployé par la CI GitHub Pages (le frontend seul l’est). Étapes pour le mettre en ligne :

1. **Render — bouton « Deploy to Render »** : ouvrir <https://render.com/deploy?repo=https://github.com/Aless-m28/Gamble>,
   se connecter avec GitHub (compte Alessio), autoriser le dépôt `Gamble`, vérifier le Blueprint `render.yaml`
   à la racine (Docker `server/Dockerfile`, plan **Starter** + disque persistant 1 Go monté sur `/data`,
   `DATA_FILE=/data/db.json`, `ALLOWED_ORIGINS=https://aless-m28.github.io,...`), puis **Apply**.
   Le disque persistant est indispensable pour retrouver les comptes après un redémarrage ; il n’existe pas
   sur l’offre gratuite Render (prévoir l’offre Starter, facturation Render). Alternative sans durabilité :
   créer un Web Service gratuit, sans disque, avec `DATA_FILE=/tmp/royale-data/db.json` (comptes perdus au
   redémarrage).
2. Copier l’URL fournie par Render (par ex. `https://royale-casino-server.onrender.com`) et vérifier
   `GET https://<url>/health` → `{"ok":true,...}`.
3. **Rebrancher le site sans rebuild** : ouvrir le site, *Salon multijoueur* → coller l’URL dans
   « Adresse du serveur » → *Utiliser ce serveur* (mémorisée dans le navigateur). Pour l’inscrire au build :
   GitHub → *Settings → Secrets and variables → Actions → Variables*, ajouter `VITE_SERVER_URL = https://<url>`
   puis relancer le workflow *Déployer le frontend sur GitHub Pages*.
4. **Railway** : *New Project* → *Deploy from GitHub* → dossier `server` (Dockerfile détecté) → variables
   ci-dessus. Ajoutez un volume monté sur `/data` et `DATA_FILE=/data/db.json`.
5. **Fly.io** : `fly launch --dockerfile server/Dockerfile --no-deploy`, créer un volume `royale_data`
   (voir `fly.toml`), `fly deploy`.

## Événements Socket.IO (résumé)

Client → serveur : `auth` {mode: 'register' | 'login', pseudo, password, avatar, room} ou {token, room} ·
`wallet:link-solo` {balance | null} · `room:join` · `move` {x, z, yaw} ·
`chat:room` / `chat:table` {text | quick | emote} · `chat:history` ·
`table:create` {game, name, isPrivate, waitForHost, minBet, maxBet, mode, bots} · `table:join` {tableId | code} ·
`table:quick` {game, mode} · `table:start` {tableId} (hôte uniquement) · `table:leave` ·
`table:action` {tableId, action, payload} · `table:list` · `slot:spin` {machineId, bet} · `slot:state`.

Serveur → client : `lobby` · `profile` · `room:presence` · `room:chat` · `room:chat:history` · `table:state` ·
`table:chat` · `slots:state` · `slots:win` · `notice` · `chat:error`.

Actions de table : `roulette:bet` {type, selector, amount}, `roulette:undo`, `bet` {on, amount} (baccarat/craps),
`bj:bet` {amount}, `bj:hit`, `bj:stand`, `bj:double`, `poker:fold`, `poker:check`, `poker:call`,
`poker:raise` {amount}, `poker:allin`, `poker:rebuy`.

## Limites connues

- Stockage JSON : un seul processus (pas de partage multi-instances). Pour plusieurs instances, migrer `src/store.js` vers PostgreSQL/SQLite.
- Le serveur n’est pas hébergé par défaut : sans déploiement Render/Fly/Railway et sans URL configurée, le site reste en solo.
- Pas de réinitialisation de mot de passe par e-mail (aucune adresse e-mail collectée).
- Après la liaison unique du solde solo, les gains solo hors ligne ne sont plus crédités automatiquement au compte (choix anti-triche : le serveur fait foi).
- Blackjack : pas de split ni d’assurance en multijoueur (tirer, rester, doubler).
- Craps : Pass / Don’t Pass uniquement (pas de Come, Place ni cotes).
