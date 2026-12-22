# Phase 46 — Refonte des interfaces, lot 1 : jetons de style + accueil + salon multijoueur

Date : 22 décembre 2026. Repo : `Aless-m28/Gamble`, branche `main`, site : https://aless-m28.github.io/Gamble/.

Demande d’Alessio : « retravaille aussi toutes les ui pour les rendre intuitive et minimaliste en suivant la da du jeux ».
Travail d’interface et de style uniquement : aucune règle de jeu, aucun chiffre, aucun solde modifié, aucune
fonctionnalité retirée. Ce tour-ci couvre le **lot 1** : jetons de style, accueil, salon multijoueur.

## 1. Fichiers de style

| Fichier | Rôle |
| --- | --- |
| `src/styles/tokens.css` | **Source de vérité unique** des jetons `--g-*`. Importé **en premier** dans `src/main.tsx`. |
| `src/styles/phase46.css` | Application des jetons aux deux écrans du lot 1 : `.p46-menu` (accueil) et `.p46-lobby` (salon). Importé en dernier dans `src/main.tsx`. |

### Jetons retenus (`tokens.css`)

- **Fonds nuit bleu profond** : `--g-night-950 #050914`, `--g-night-900 #081124`, `--g-night-800 #0d1a33`,
  `--g-night-700 #14264a`, `--g-night-600 #1d3560`.
- **Or** : `--g-gold #d4af37` (principal), `--g-gold-light #f7dc8a` (clair), `--g-gold-deep #8f6b20` (profond),
  `--g-gold-ink #1a1206` (texte sur or), `--g-gold-line`, `--g-gold-soft`, `--g-gold-glow` (néon léger).
- **Textes** : `--g-text #f4eee2`, `--g-text-muted`, `--g-text-faint`.
- **Verre dépoli** : `--g-glass`, `--g-glass-strong`, `--g-glass-border`, `--g-glass-blur: 16px`,
  `--g-glass-highlight` (liseré haut).
- **États** : vert `--g-ok #59d69a` / `--g-ok-bg`, rouge `--g-danger #ff8a9a` / `--g-danger-bg`,
  neutre `--g-neutral #9fb2d0` / `--g-neutral-bg`.
- **Rayons** : `--g-radius-sm 10px`, `--g-radius-md 14px`, `--g-radius-lg 20px`, `--g-radius-pill 999px`.
- **Ombres** : `--g-shadow-sm`, `--g-shadow-md`, `--g-shadow-lg`, `--g-shadow-gold`.
- **Espacements** : `--g-space-1` à `--g-space-7` (0,25 rem à 3 rem).
- **Tailles de texte** : `--g-text-xs` à `--g-text-2xl`.
- **Contrôles** : `--g-control-h: 44px` — hauteur minimale des boutons, champs, cases et choix.
- **Typographie et mouvement** : `--g-font-display` (Cinzel / serif), `--g-font-ui` (Manrope / sans-serif),
  `--g-ease`, `--g-dur: 180ms`.

## 2. Accueil (`src/ui/MainMenu.tsx`, `.p46-menu`)

- **Action principale évidente** : un seul bouton or large « ♠ Jouer ».
- Actions secondaires sur une ligne : « 🏦 Banque », « 🗺️ Salles », « 🎯 Défis ».
- Bouton dédié **« 👥 Entre amis · entraînement »** avec sous-titre « Jetons d’entraînement, sans compte »
  (`data-testid="menu-p45-online"`, `openPanel('online')` conservé).
- Panneau « Le Salon » en verre dépoli, services rangés en trois sections courtes :
  - **Salles & tournois** : Casino vivant, Salles & jeux, Saison 2, Grand Tournoi, Tournoi en direct,
    Événements, Ligue hebdo, Carrière, Suivi P41.
  - **Profil & boutique** : Profil, Portefeuille, Missions, Classements, Succès, Boutique, Boutique du Royale,
    Décorations, Bonus, Pass, Social.
  - **Aide & réglages** : Tutoriel, Installer, Réglages, Son, Crédits.
- Aucun bouton retiré : les 26 accès et tous les panneaux (Bonus, Meta, Social, P12, Phase 19, Grand Tournoi,
  Décorations, Boutique, Défis, Son, Crédits, cartes, profil, carrière, ligue…) restent branchés.
- Codes couleur : nuit bleu profond en fond, or pour les titres et accents, verre dépoli bleu nuit pour le panneau.
- Libellés français courts, casse normale, retour à la ligne autorisé : rien n’est tronqué ni coupé.

## 3. Salon multijoueur (`src/ui/online/OnlineLobby.tsx`, `.p46-lobby`)

- En-tête court : « Entre amis » / « Salon d’entraînement » + badge « 🎲 Jetons d’entraînement uniquement —
  aucun RC réel en jeu ». Bouton fermer ✕ de 44 × 44 px.
- Identité : « Pseudo de table » + note « Aucun compte, rien n’est envoyé à un serveur. » + grille d’avatars
  avec cibles de 44 px.
- **Créer une salle** (carte principale, action évidente) : choix « ♠ Poker » / « ♣ Blackjack »
  (`data-testid="p2p-create-poker"` / `"p2p-create-blackjack"`), puis un seul bouton or « Créer la salle ».
- **Rejoindre une salle** (carte secondaire) : champ « code à 6 caractères », bouton « Rejoindre »
  (`data-testid="p2p-join"`). En mobile, champ et bouton s’empilent.
- Repli code long et « Comment ça marche ? » repliés dans des blocs `<details>` ; les textes d’aide
  (Discord, code d’invitation long, jetons d’entraînement) sont conservés.
- Note « Jetons d’entraînement uniquement » visible : solde solo, succès, carrière et inventaire intacts.
- Salle créée : code de salle en grand (copie conservée), liste des joueurs, case « Compléter avec des bots »,
  bouton or « Lancer la partie », bouton « Quitter la salle ».

## 4. Vérifications

### Contrôles locaux

- `npm run typecheck` : OK (code 0).
- `npm run test` : **71 fichiers, 807 tests** réussis.
- `npm run build` : OK (code 0).

### Déploiement en ligne

- Workflow « Déployer le frontend sur GitHub Pages » : run `51096149594` sur `main` → **success**.
- `https://aless-m28.github.io/Gamble/version.json` : nouvel identifiant `mxyv34rl-aywwjg`
  (construit le 2026-12-22T15:31:31.932Z).
- Build en ligne : `assets/index-akLNUHOD.css` contient `.p46-menu`, `.p46-lobby` et `--g-control-h`.

### Captures d’écran (site déployé, navigateur cloud en anglais)

- `shots/phase46-accueil-1440.png` — accueil 1440 × 900 : bouton Jouer, Banque / Salles / Défis,
  « Entre amis · entraînement », panneau Le Salon en trois sections ; aucun bouton coupé, panneau dans l’écran.
- `shots/phase46-accueil-390.png` — accueil 390 × 844 : hero et actions au premier écran, panneau en 2 colonnes
  en dessous, défilement vertical seul, pas de débordement horizontal.
- `shots/phase46-salon-1440.png` — salon 1440 × 900 : identité, deux cartes côte à côte, textes d’aide repliés.
- `shots/phase46-salon-390.png` — salon 390 × 844 : une carte par ligne, champ code et bouton empilés,
  aucun élément hors du cadre.

Mesures relevées dans le navigateur : aucun bouton tronqué (accueil et salon), `scrollWidth == clientWidth`
sur les deux écrans aux deux tailles, salon mobile entièrement dans `[16, 16, 374, 828]`.

> Note : le navigateur de capture est configuré en anglais, les captures montrent donc la variante EN.
> Les libellés français sont ceux du code (`L(lang, ...)`), la langue suit celle du navigateur.

## 5. Écrans restants (lots suivants)

- **Tables** : HUD de table, sièges, mises et boutons d’action (poker, blackjack, roulette, baccarat, craps,
  jeux studio), aide de table et barre de raccourcis.
- **Machines à sous** : contrôles, paytable, historique, cascade, bonus astral.
- **Boutique** : Boutique du Royale, boutique classique, décorations, inventaire.
- **Banque** : dépôt, retrait, historique, jetons de session.
- **Carrière, ligue et tournois** : carrière, ligue hebdo, Grand Tournoi, tournoi en direct, événements, suivi.
- **Réglages et aide** : PolishHub (installation, langue, tutoriel, aide, démo, perf), son, crédits, mode démo.
- **Écrans d’erreur** : erreur fatale WebGL, erreur de chargement `index.html` (filet de sécurité), modales
  d’erreur des hubs et des tables.
- **Autres hubs** : bonus, pass, social, P12, casino vivant, arcade, multi (table de jeu en ligne).
