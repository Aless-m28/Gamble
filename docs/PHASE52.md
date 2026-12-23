# Phase 52 — Les Soirées du Cercle (étapes 1 à 3)

Les Soirées du Cercle sont trois rendez-vous en direct qui rythment la journée du casino :
**Happy Hour** (bar), **Heure du Jackpot** (machines à sous) et **Défi éclair** (mission
chronométrée). Le hall affiche un bandeau qui indique l'événement en cours avec son compte à
rebours, ou le prochain événement avec son heure, et propose un bouton « Y aller → » qui ouvre
la bonne salle. Le bandeau disparaît dès qu'une table ou un jeu est ouvert.

Fichiers : moteur pur `src/events/casinoEvents.ts`, exécution et sauvegarde
`src/events/casinoEventsStore.ts` (clé locale `royale-casino:v2:casino-events`), bandeau
`src/ui/events/CasinoEventsBanner.tsx`, styles `src/styles/casinoEvents.css`.

## Planning du cycle

Un cycle dure **120 minutes** (`CYCLE_DURATION_MIN = 120`), calé sur les heures paires de
l'horloge locale : chaque cycle commence à 0 h, 2 h, 4 h… Chaque événement dure 10 minutes et
est suivi d'une pause de 30 minutes. Les trois événements se répètent donc **toutes les
2 heures**, dans le même ordre.

| Position dans le cycle (minutes) | Événement | Horaire (pour un cycle commençant à H, H paire) |
| --- | --- | --- |
| 0 → 10 | Happy Hour | H:00 → H:10 |
| 10 → 40 | Pause | H:10 → H:40 |
| 40 → 50 | Heure du Jackpot | H:40 → H:50 |
| 50 → 80 | Pause | H:50 → H+1:20 |
| 80 → 90 | Défi éclair | H+1:20 → H+1:30 |
| 90 → 120 | Pause | H+1:30 → H+2:00 |

Exemples : Happy Hour à 0 h, 2 h, 4 h… ; Heure du Jackpot à 0 h 40, 2 h 40, 4 h 40… ;
Défi éclair à 1 h 20, 3 h 20, 5 h 20… La pause entre deux événements est un état normal :
le bandeau annonce alors le prochain rendez-vous et son heure.

## Effets de chaque événement

| Événement | Salle | Effet | Ce qui reste inchangé |
| --- | --- | --- | --- |
| **Happy Hour** | Bar du hall (siège au comptoir) | Prix des boissons **divisé par deux** (arrondi au RC supérieur, minimum 1 RC ; cocktail 25 → 13 RC, prix normal barré à l'affichage) ; bonus d'XP de carrière de la boisson **doublé** (`HAPPY_HOUR_XP_MULTIPLIER = 2`). | Carte des boissons, effets de base, durée et plafonds des bonus, autres jeux. |
| **Heure du Jackpot** | Salle des machines (toutes les machines à sous) | Quand le jackpot progressif tombe (jackpot de la machine, jackpot commun ou jackpot du hall), un bonus de **+25 %** du montant du jackpot est versé en RC (`JACKPOT_HOUR_BONUS_PERCENT = 25`) ; les parties de machines à sous rapportent **×1,5 XP de carrière** (`JACKPOT_SLOT_XP_MULTIPLIER = 1.5`). | Rouleaux, bandes, probabilités, cagnottes, mises et retours de jeu. |
| **Défi éclair** | Selon le défi (salle des machines, Cercle ou table de blackjack 1) | Une mission chronométrée de 10 minutes, comptée sur les **vraies actions du joueur** (tours de machine, mains de blackjack, mains du Cercle ; une main abandonnée ne compte pas). La progression s'affiche en direct (0 → objectif). Une fois l'objectif atteint, la récompense est versée **une seule fois par occurrence** (RC + XP de carrière). | Règles et paiements des jeux ; quitter une table n'offre aucun compteur. |

Le bandeau du hall affiche l'événement en cours et son compte à rebours (mm:ss), ou le
prochain événement et l'heure de son début. « Y aller → » ouvre la salle concernée (bar,
salle des machines, Cercle ou table de blackjack) ou le plan quand aucun lieu unique n'est
visé. Le bandeau est masqué dès qu'une table, un jeu ou un panneau plein écran est ouvert.

## Les 4 Défis éclair

Les défis tournent selon l'heure de début du cycle : `floor(heure / 2) % 4`. Ils se
succèdent donc dans cet ordre à chaque cycle, et le même défi revient toutes les 8 heures.

| Ordre | Identifiant | Titre | Lieu | Objectif | Récompense | Créneaux (heure locale, cycle de 2 h) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `flash-slots-10` | Dix tours, ça tourne | Salle des machines | 10 tours de machine à sous | 120 RC + 80 XP | 0:20, 8:20, 16:20 |
| 2 | `flash-war-streak` | Trois batailles d’affilée | Cercle — table `cercle-casinowar-1` | Gagner 3 mains d'affilée au Casino War | 150 RC + 100 XP | 2:20, 10:20, 18:20 |
| 3 | `flash-caribbean-5` | Cinq mains au Cercle | Cercle — table `cercle-caribbeanstud-1` | Jouer 5 mains de Caribbean Stud | 130 RC + 90 XP | 4:20, 12:20, 20:20 |
| 4 | `flash-blackjack-5` | La main du croupier | Table de blackjack `bj-1` | Jouer 5 mains de blackjack à la table 1 | 120 RC + 80 XP | 6:20, 14:20, 22:20 |

Une main du Cercle ne compte que sur la table visée par le défi ; une main de blackjack
abandonnée (`Main abandonnée…`) n'est jamais comptée. Les compteurs hors défi (tours, mains)
ne changent pas : seul l'affichage de progression et le paiement du défi sont propres à
l'événement.

## Règle « aucun événement ne change le hasard »

**Aucun événement ne change le hasard** : les rouleaux des machines, les tirages de cartes,
les dés, les roues et les tirages de jackpots gardent exactement les mêmes probabilités,
bandes, cagnottes, mises et retours de jeu, pendant comme en dehors des événements. Les
Soirées du Cercle n'ajoutent que des **bonus après résultat** (prix des boissons, bonus RC
sur un jackpot déjà remporté, multiplicateurs d'XP de carrière, récompense d'un défi réussi).
Le hasard reste celui des moteurs de jeu existants, inchangés.

## Succès (4)

Même format que les succès existants (`AchievementDef`), ajoutés à `ACHIEVEMENTS` par
`src/events/soireesAchievements.ts`. Compteurs carrière dédiés dans `src/events/soireesCareer.ts`
(clé locale `royale-casino:v2:soirees`, vidée au reset), exposés dans `careerSnapshot` et lus
par `achievementContext`. Le profil fournit son `refreshAchievements` via
`setSoireesRefreshHandler` (pas d'import circulaire). Miroir serveur : mêmes identifiants,
noms, icônes, XP, récompenses, métriques et cibles dans `ACH_RAW` de
`server/src/progression.js` (modification ciblée de la liste).

| Identifiant | Nom | Condition | Icône | XP | RC | Métrique (cible 1) |
| --- | --- | --- | --- | --- | --- | --- |
| `ach-p52-soirees-happy-hour` | Rendez-vous au bar | Boire une boisson au bar pendant un Happy Hour | 🍸 | 60 | 120 | `soireesHappyDrinks` |
| `ach-p52-soirees-jackpot-hour` | Jackpot à l’heure pile | Remporter le jackpot progressif pendant une Heure du Jackpot | 🎰 | 120 | 250 | `soireesJackpotHourWins` |
| `ach-p52-soirees-daily-challenge` | Défi relevé | Réussir un Défi éclair | ⚡ | 100 | 200 | `soireesFlashDone` |
| `ach-p52-soirees-night-owl` | Oiseau de nuit | Jouer au casino entre 2 h et 4 h du matin (heure locale) | 🌙 | 80 | 150 | `soireesNightOwlPlays` |

Points d'accroche :

- **Happy Hour** : `orderDrink` dans `src/game/store.ts`, uniquement quand un Happy Hour est
  actif (verre offert de la Boutique, boisson payée, ou verre offert au voisin) ;
- **Heure du Jackpot** : `src/slots/slotStore.ts`, quand le bonus de +25 % est effectivement
  versé sur un jackpot remporté (`jackpotBonus > 0`) ;
- **Défi éclair** : `settleReward` dans `src/events/casinoEventsStore.ts`, après un paiement
  de défi réussi (donc une seule fois par occurrence) ;
- **Oiseau de nuit** : abonnement à l'historique du profil (réel ou démo) dans
  `src/events/casinoEventsStore.ts` ; toute nouvelle partie enregistrée entre 2 h et 4 h du
  matin (heure locale, 4 h exclue) compte.

Chaque compteur incrémenté met à jour l'instantané carrière puis redemande la vérification
des succès : le succès se débloque immédiatement, avec toast, XP et récompense RC comme les
autres succès.

## Mesures

- Tests front : **89 fichiers, 976 tests verts**, dont 6 nouveaux dans
  `src/events/__tests__/soireesAchievements.test.ts` (catalogue, Happy Hour, Heure du
  Jackpot, Défi éclair, oiseau de nuit, compteur carrière) ; les 12 tests de branchement de
  l'étape 2 (`casinoEventsWiring.test.ts`) restent verts.
- Tests serveur : **105 tests passés** (104 avant + `server/test/p52.test.js`, miroir des 4
  succès front/serveur).
- `npm run typecheck` : vert. `npm run build` : vert (avertissement de découpage dynamique
  préexistant sur `onlineStore.ts`, sans rapport).
- Économie des événements (constantes inchangées, vérifiées par les tests) : boisson −50 %
  (cocktail 25 → 13 RC), XP bar ×2 en Happy Hour, bonus jackpot +25 %, XP machines ×1,5 en
  Heure du Jackpot, récompenses de défi de 120 à 150 RC et 80 à 100 XP.

## Ce qui n'a pas bougé

- Aucune règle, aucun paiement de jeu, aucune probabilité, aucun retour de jeu, aucune
  cagnotte, aucun solde de départ.
- Les succès existants, les missions, la boutique et le profil restent inchangés ; les
  nouveaux compteurs vivent dans une clé locale séparée et un miroir carrière dédié.
- Côté serveur, seule la liste `ACH_RAW` de `server/src/progression.js` reçoit 4 lignes ;
  `metricValue` et le reste de la progression ne changent pas (même situation que les
  étapes précédentes : une métrique inconnue y vaut 0).

## Vérifications

- `npm run typecheck` : vert.
- `npm run test` : 89 fichiers, 976 tests verts.
- `npm run build` : vert.
- `cd server && npm test` : 105 tests passés.
- Déploiement : workflow « Déployer le frontend sur GitHub Pages »
  (`.github/workflows/deploy.yml`), déclenché par le push sur `main`.
