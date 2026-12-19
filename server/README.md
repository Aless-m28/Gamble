# Royale Casino — serveur multijoueur autoritaire (Phase 5)

Serveur Node.js 22 + Socket.IO pour le casino 3D Royale Casino. Le frontend reste un site
statique sur GitHub Pages ; ce serveur vit à part (`server/`) et s’héberge sur Render, Railway,
Fly.io ou tout hôte Docker/Node.

**Monnaie virtuelle uniquement** : les Royal Chips sont offerts (solde de départ 10 000), sans valeur réelle.

## Ce que fait le serveur

- **Comptes** : pseudo (2–16 caractères) + avatar, sans mot de passe. Le serveur crée un jeton de session
  aléatoire (conservé dans le navigateur) ; la reconnexion est automatique. Stockage : fichier JSON
  (`DATA_FILE`) écrit de façon atomique, sans dépendance native (choisi plutôt que SQLite pour sa fiabilité
  sur tous les hébergeurs ; Supabase n’est pas utilisé).
- **Présence et salons** : 10 salles + couloir. Positions validées (bornes du bâtiment) et limitées à
  10 messages/s côté serveur, diffusées à 10 Hz ; le client interpole.
- **Tables** : publiques (liste, matchmaking : vrais joueurs d’abord, puis bots) et privées (code à 6 caractères).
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
npm test             # 30 tests (règles, hold’em, tables, anti-triche, bots, reconnexion, 2 clients réels)
```

Puis côté frontend :

```bash
VITE_SERVER_URL=http://localhost:8787 npm run dev
```

Ouvrez deux onglets ou deux navigateurs sur l’URL de dev : chacun crée son compte, rejoint le salon,
et vous voyez l’avatar de l’autre dans la salle, les chats, les tables et les parties en direct.

## Variables d’environnement

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` | `8787` | Port HTTP + Socket.IO (Render/Railway/Fly le fournissent). |
| `DATA_FILE` | `server/data/db.json` | Fichier JSON des comptes et jetons. À placer sur un disque persistant. |
| `ALLOWED_ORIGINS` | GitHub Pages + localhost | Origines CORS autorisées, séparées par des virgules. |
| `NODE_ENV` | — | `production` sur l’hébergeur. |

Voir `.env.example`.

## Déployer

Le serveur n’est **pas** déployé par la CI GitHub Pages (le frontend seul l’est). Étapes pour le mettre en ligne :

1. **Render (offre gratuite)** : tableau de bord → *New* → *Blueprint* → choisir le dépôt `Aless-m28/Gamble`
   (le fichier `server/render.yaml` est détecté). Noter l’URL `https://<service>.onrender.com`.
   Sans disque persistant, `DATA_FILE` pointe sur `/tmp` : les comptes survivent tant que le service tourne.
   Pour conserver les comptes entre redémarrages, ajoutez un disque Render et `DATA_FILE=/data/db.json`.
2. **Railway** : *New Project* → *Deploy from GitHub* → dossier `server` (Dockerfile détecté) → variables ci-dessus.
   Ajoutez un volume monté sur `/data` et `DATA_FILE=/data/db.json`.
3. **Fly.io** : `fly launch --dockerfile server/Dockerfile`, créer un volume `royale_data` (voir `fly.toml`), `fly deploy`.
4. **Rebrancher le frontend** : dans GitHub → *Settings → Secrets and variables → Actions → Variables*,
   ajouter `VITE_SERVER_URL = https://<votre-service>` puis relancer le workflow (ou pousser sur `main`).
   Le build Pages injecte l’URL ; sans cette variable, le site reste en solo.
5. Vérifier `GET https://<votre-service>/health` → `{"ok":true,...}`.

## Événements Socket.IO (résumé)

Client → serveur : `auth` {token | pseudo, avatar, room} · `room:join` · `move` {x, z, yaw} ·
`chat:room` / `chat:table` {text | quick | emote} · `chat:history` · `table:create` · `table:join` {tableId | code} ·
`table:quick` {game, mode} · `table:leave` · `table:action` {tableId, action, payload} · `table:list` ·
`slot:spin` {machineId, bet} · `slot:state`.

Serveur → client : `lobby` · `profile` · `room:presence` · `room:chat` · `room:chat:history` · `table:state` ·
`table:chat` · `slots:state` · `slots:win` · `notice` · `chat:error`.

Actions de table : `roulette:bet` {type, selector, amount}, `roulette:undo`, `bet` {on, amount} (baccarat/craps),
`bj:bet` {amount}, `bj:hit`, `bj:stand`, `bj:double`, `poker:fold`, `poker:check`, `poker:call`,
`poker:raise` {amount}, `poker:allin`, `poker:rebuy`.

## Limites connues

- Stockage JSON : un seul processus (pas de partage multi-instances). Pour plusieurs instances, migrer `src/store.js` vers PostgreSQL/SQLite.
- Blackjack : pas de split ni d’assurance en multijoueur (tirer, rester, doubler).
- Craps : Pass / Don’t Pass uniquement (pas de Come, Place ni cotes).
- Le solde en ligne est distinct du portefeuille solo local (le serveur fait autorité pour tout ce qui est en ligne).
