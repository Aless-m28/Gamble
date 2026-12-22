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

## 6. Lot 2 — écrans de jeu (tables, machines à sous, HUD)

Date : 22 décembre 2026. Un seul fichier de style nouveau : `src/styles/phase46b.css`, importé dans
`src/main.tsx` juste après `phase46.css` (donc évalué en dernier). Aucune règle de jeu, aucun montant,
aucun solde, aucune probabilité, aucune animation retirés. Aucune classe existante renommée.

### Ce qui est appliqué

- **Surfaces** : tables et machines à sous en nuit bleu profond ; tables 2D (poker, sous) sur dégradé
  radial `--g-night-700 → --g-night-900 → --g-night-950`.
- **Barre du haut** (`.table__top`, `.slot__top`) : titre en or/blanc (police display), solde dans une
  pastille en verre dépoli, boutons d’en-tête (Vue 2D/3D, Vue au siège, Aide, Hall, Son, Règles,
  Historique, Quitter, Voyage rapide) en pastilles verre, tous à 44 px de haut minimum.
- **Docks de mise** (`.table-dock`, `.slot__dock`, `.t3d__dock`) : verre dépoli bleu nuit, liseré or,
  ombre `--g-shadow-lg`. Tous les boutons d’action (`.table-btn`, `.table-btn--small`, `.slot-chip-btn`,
  `.chip-btn`, `.t3d__chip`, `.t3d__hot`, `.stepper__btn`, `.slot-icon-btn`, `.roulette__mode`,
  `.roulette__board .rk`) à **44 px minimum**, focus clavier or clair.
- **Une seule action principale** : `.table-btn--primary` en dégradé or (`--g-gold-light → --g-gold →
  --g-gold-deep`, texte `--g-gold-ink`), les autres actions en verre. Hold’em 6-max (`HoldemTable.tsx`)
  et 4-max (`Holdem4Game.tsx`) : « Parole » ou « Suivre X » porte l’or selon l’action légale, « Relancer
  à X » redevient secondaire ; Hold’em 3D et table en ligne avaient déjà une seule action or.
- **Poker** : sièges, pot, cotes du pot, bannière de main, journal et tutoriel en cartes de verre ;
  siège actif et siège gagnant entourés d’or ; curseur de relance à l’accent or.
- **Blackjack** : main du joueur et main du croupier en verre, total en pastille or, main active à liseré
  or, états gagné/perdu/poussé aux jetons `--g-ok` / `--g-danger` / `--g-neutral`, encart assurance et
  écran d’accueil en verre.
- **Roulette, dés** : panneau et tableau en verre, cases de roulette 44 px, cases de craps (`.cr-spot`)
  en bleu nuit (zone « don’t » en rouge sombre), mises en or, historique et lignes gagnées/perdues aux
  jetons d’état ; sélecteur de mode de mise à 44 px.
- **Machines à sous** : jackpot en or dégradé, grille et dernier gain en verre, bouton principal
  « Tourner » en or, steppers +/− et boutons rapides à 44 px, notice en `--g-danger`.
- **HUD 3D** : étiquettes et sièges en verre bleu nuit, siège actif à liseré or, touches clavier (`Kbd`)
  en or, montants de mise en pastille or, tapis de mise en verre translucide.
- **Table multijoueur d’entraînement** (`.online-table`) : carte et sièges en verre, minuteur
  (`.online-table__timer`) en pastille or, actions principales en or, boutons et jetons à 44 px.
- **Responsive** : `≤ 900 px` en-tête des sous et tables empilé (titre → jackpot → actions) centré ;
  `≤ 720 px` marges et textes resserrés, docks et actions centrés ; **paysage téléphone**
  (`max-height: 500px` + `orientation: landscape`) : paddings et titres plus compacts, docks limités à
  52 dvh avec défilement vertical interne, raccourcis de table masqués, jackpot et sous-grille plus
  compacts ; `prefers-reduced-motion` : transitions de boutons coupées.

### Vérifications

- Contrôles locaux sur la version poussée : `npm run typecheck` OK (code 0), `npm run test` **71 fichiers,
  807 tests** réussis, `npm run build` OK (code 0).
- Workflow « Déployer le frontend sur GitHub Pages » : run sur `02ac7d0` → **success**.
- `version.json` en ligne : `mxywdc3h-2xm8d0` (construit le 2026-12-22T16:07:27.593Z).
- Build en ligne : `assets/index-DEvTSv_o.css` contient `.table-btn--primary`, `.slot--3d .slot__top`,
  `.online-table__timer`, `.cr-spot.has-bet`, `.bj__hand.is-win`, `.slot__jackpot-value`,
  `.rk { min-height: var(--g-control-h) }`.

### Captures (site déployé, navigateur cloud en anglais)

- `shots/phase46b-poker-1440.png` — Hold’em 4-max en session (modal Casino vivant, 1440 × 900) :
  sièges en verre, siège « Vous » à liseré or, pot, boutons Fold / Check / **Call 20 (or)** / All-in,
  relance secondaire, journal. Aucun débordement horizontal dans la modal.
- `shots/phase46b-poker-390.png` — même écran en 390 × 844 : modal dans `[16 → 390]`, boutons sur deux
  lignes, tous à 44 px, aucun hors cadre (`scrollWidth == clientWidth`).
- `shots/phase46b-roulette-1440.png` — table de roulette 3D par défaut (caméra de dessus), 1440 × 900 :
  barre du haut en pastilles verre (44 px), tapis de mise en verre, dock verre avec jetons 44 px, total
  en or, « Spin · 0 RC » unique action principale or.
- `shots/phase46b-roulette-2d-1440.png` — roulette 2D, 1440 × 900 : panneau verre, jetons 44 px, Undo /
  Clear / Max bet / Repeat secondaires, « Spin the ball · 0 RC » en or.
- `shots/phase46b-roulette-390.png` — roulette 2D en 390 × 844 : dock dans l’écran (bas à 761 px sur 844),
  aucun débordement horizontal, en-tête sur plusieurs lignes sans troncature.
- `shots/phase46b-roulette-paysage.png` — paysage téléphone 844 × 390 : en-tête 106 px, dock 103 px
  (bas à 355 px sur 390), aucun bouton sous 44 px ni hors écran.

Mesures navigateur : aucun bouton de HUD sous 44 px en 1440, 390 et paysage ; `scrollWidth ==
clientWidth` sur la table et la modal aux trois tailles ; le dock ne recouvre pas les boutons d’action.
Les captures datent du build `mxyvxekh-wio2z4` ; le micro-ajustement suivant (`02ac7d0`) ne change que
la hauteur des cases de roulette (44 px) et un sélecteur du solde d’en-tête.

Non vérifié visuellement : blackjack, baccarat, craps et machines à sous (accès uniquement en cliquant
les tables/machines dans la scène 3D, hors de portée du script de capture) ; leurs styles sont couverts
par les mêmes classes et jetons que la roulette et le HUD 3D.

## 7. Reste après le lot 2

- **Boutique** : Boutique du Royale, boutique classique, décorations, inventaire.
- **Banque** : dépôt, retrait, historique, jetons de session.
- **Carrière, ligue et tournois** : carrière, ligue hebdo, Grand Tournoi, tournoi en direct, événements, suivi.
- **Réglages et aide** : PolishHub (installation, langue, tutoriel, aide, démo, perf), son, crédits, mode démo.
- **Écrans d’erreur** : erreur fatale WebGL, erreur de chargement `index.html`, modales d’erreur des hubs et tables.
- **Autres hubs** : bonus, pass, social, P12, arcade, casino vivant (panneaux internes), table en ligne.

## 8. Lot 3 — boutique, banque, réglages, aide

Même direction artistique que les lots 1 et 2 : nuit bleu profond, or discret, verre dépoli, néon léger.
Aucune règle, aucun prix, aucun solde, aucune fonction retiré ; les classes existantes sont gardées.

### Styles (`src/styles/phase46c.css`, importé après `phase46b.css`)

- **Boutique du Royale (`.p39-*`)** : panneau verre nuit + liseré or, onglets et filtres en pastilles
  44 px, grille `auto-fill` (2 colonnes ≤ 640 px, 1 colonne ≤ 420 px), fiches à bandeau or, nom, état
  « acheté » / « équipé », description courte, prix en or lisible, **une seule action principale par
  fiche** (Acheter ou Équiper en or, le reste en bouton secondaire), message vide `.p39-empty`.
- **Boutique classique (`.prog-shop-*`)** : même verre, jetons de catégorie 44 px, fiche équipée à liseré or.
- **Banque Royale (`.bank-*`)** : solde en grand (or, chiffres tabulaires), montant du prêt en or,
  montant de dette en rouge, raccourcis +100 / +1 000 / +10 000 / +100 000 RC à 48 px, champ libre
  44 px, **aperçu du montant saisi** (`.bank-preview`), **avertissement avant emprunt** (`.bank-warn`),
  bouton d’emprunt principal or 52 px, remboursement secondaire, historique court en lignes verre.
- **Réglages et aide (`.modal--polish`, `.polish-*`)** : onglets 44 px, sections courtes, choix et
  boutons 44 px, bloc **« Commandes clavier »** (`.polish-keys`, touches en `<kbd>` or), bouton
  « Fermer » collant en bas de la carte (48 px, toujours visible).
- **Audio (`.audio-panel`, `.audio-*`)** : lignes verre, curseurs 44 px à piste or et pouce or 24 px,
  valeurs en or, boutons Muet / Réinitialiser 48 px.
- **Aide (`.help-*`)** : boutons d’aide 44 px, halo or, bulle verre nuit à liseré or, bouton de fermeture
  44 px, navigation 44 px, bouton suivant or.
- **Erreurs (`.fatal-error`, `.boot-noscript`, `index.html`)** : carte verre nuit à liseré or, titre
  or, bouton or 44 px ; styles inline de `index.html` passés en nuit/or, textes conservés.

### Modifications de code (ajouts uniquement)

- `src/ui/phase39/BoutiquePanel.tsx` : filtre `Tous / À acheter / Possédés` (`.p39-filter`, `.p39-filter__btn`,
  `.p39-filter__count`) + message vide `.p39-empty` ; aucun prix ni article modifié.
- `src/ui/bank/BankPanel.tsx` : aperçu du montant saisi (`.bank-preview`, `data-testid="bank-preview"`)
  et avertissement `.bank-warn` avant les actions ; calculs inchangés.
- `src/ui/polish/PolishHub.tsx` : bloc « Commandes clavier » (`.polish-row--col`, `.polish-keys`), textes
  via `L(lang, ...)` pour rester conforme au test i18n.
- `src/main.tsx` : `import './styles/phase46c.css';` après `phase46b.css`.
- `index.html` : couleurs des styles de secours `boot-noscript` et `boot-error` en nuit bleu/or.

### Vérifications

- Contrôles locaux sur la version poussée : `npm run typecheck` OK (code 0), `npm run test`
  **71 fichiers, 807 tests** réussis, `npm run build` OK (code 0).
- Workflow « Déployer le frontend sur GitHub Pages » : run sur `f10605c` → **success**.
- `version.json` en ligne : `mxyx6frx-9jlbd3` (construit le 2026-12-22T16:30:05.267Z).
- Build en ligne : `assets/index-BvdZ9wRN.css` contient `.p39-filter__btn`, `.bank-warn`,
  `.polish-keys`, `.help-tip__close`, `.fatal-error__card`, `.audio-mute`, `.prog-shop-item`.
- Commit de finition `cd343cc` : cartes Banque et Réglages en `width: min(100%, …)` pour garder une marge
  à droite en 390 px (même contenu CSS, deux largeurs ajustées).

### Captures (site déployé, navigateur cloud en anglais)

- `shots/phase46c-boutique-1440.png` — Boutique du Royale, 1440 × 900 : panneau `[380 → 1060]`, onglet
  « All » et filtres Tous / To buy / Owned, 17 fiches visibles dans la catégorie (81 articles en
  sous-titre), une action or par fiche, boutons ≥ 44 px, aucun débordement horizontal.
- `shots/phase46c-boutique-390.png` — même écran en 390 × 844 : panneau `[16 → 359]`, une colonne,
  boutons ≥ 44 px, aucun bouton hors cadre ni coupé (`scrollWidth == clientWidth`).
- `shots/phase46c-banque-1440.png` — Banque Royale, 1440 × 900, montant 2 500 RC saisi : solde à 35 px,
  aperçu « Loan amount: 2 500 RC », avertissement avant emprunt visible, raccourcis 48 px, emprunt
  principal or, remboursement secondaire.
- `shots/phase46c-banque-390.png` — même écran en 390 × 844 : carte dans l’écran, boutons ≥ 44 px,
  aucun bouton coupé, défilement interne.
- `shots/phase46c-reglages-1440.png` — Réglages, onglet « Language & access », 1440 × 900 : onglets
  44 px, liste des commandes clavier (Tab / Entrée / Échap / Espace / T / V / F / C / R / A), bouton
  « Close » or 48 px collé en bas, visible sans défiler.
- `shots/phase46c-audio-1440.png` — panneau Son, 1440 × 900 : 4 curseurs (volume général, musique,
  effets, ambiance) à 44 px, valeurs en pourcentage, boutons Muet / Réinitialiser ≥ 47 px.

Mesures navigateur : 390 × 844 — boutique et banque sans débordement horizontal, boutons ≥ 44 px,
aucun coupé ; réglages — bouton de sortie visible (bas à 794 px sur 844), boutons ≥ 44 px.
Les captures datent du build `mxyx6frx-9jlbd3` ; le commit `cd343cc` ne change que la largeur des
cartes Banque et Réglages sur mobile (marges symétriques de 16 px).

Non vérifié visuellement : écran d’erreur `fatal-error` (non déclenché sur le site déployé), boutique
classique `.prog-shop-*` (accessible via le hub Progression, non ouverte pendant les captures), bulle
d’aide `.help-tip` (nécessite un clic sur le bouton « ? »). Ces écrans partagent les mêmes jetons et
règles de la feuille `phase46c.css`.

## 9. Reste après le lot 3

- **Carrière** : progression, paliers, récompenses.
- **Ligue** : ligue hebdo, classements, divisions.
- **Tournois** : Grand Tournoi, tournoi en direct, événements et suivi.
- **Autres hubs** : bonus, pass, social, P12, arcade, casino vivant (panneaux internes), table en ligne,
  inventaire et décorations.

## 10. Lot 4 — carrière, ligue, tournois et hubs restants

Date : 22 décembre 2026. Un seul fichier de style nouveau : `src/styles/phase46d.css`, importé dans
`src/main.tsx` juste après `phase46c.css`. Aucune règle, aucun prix, aucun solde, aucune fonction retiré ;
les classes existantes sont gardées et les règles s’ajoutent.

### Ce qui est appliqué

- **Carrière (`.p20-*`)** : 80 chapitres en grille de cartes verre nuit, numéro en pastille or, état
  Terminé / En cours / Verrouillé, barre de progression or, récompense en pastille or, fiche terminée à
  bordure verte. Le **chapitre en cours** (`.p20-chapter.is-active`) est mis en avant : liseré or, fond
  éclairci, halo doré. Une **seule action principale** : le bouton or « Continuer · chapitre N : titre »
  (`.p20-continue`, `data-testid="career-continue"`, ajouté dans `CareerPanel.tsx`) fait défiler jusqu’au
  chapitre en cours ; « Ouvrir la Ligue », « Ouvrir le plan » et « Fermer » passent en verre (`.p46d-secondary`,
  la classe `btn--gold` est conservée). Barre d’actions collante en bas.
- **Ligue (`.p21-*`)** : stats en cartes verre, bandeau de saison en or avec le compte à rebours
  (« Fin de la semaine dans X j Y h »), paliers en cartes verre (débloqué = liseré or, réclamé = vert),
  classement en tableau verre à en-tête or et chiffres tabulaires, listes par jeu et semaines précédentes.
- **Tournois (`.p26-*`)** : Grand Tournoi en panneau verre + or, jeu du jour en tête, **compte à rebours**
  en pastille or (« Next tournament in … »), 5 récompenses et 15 IA en listes verre, bouton unique or
  « S’inscrire gratuitement » (48 px), déroulé de manche (curseur de mise 44 px, choix Rouge / Noir 44 px),
  classement défilant avec la ligne « Vous » en or ; Décorations (`.p26-card--decor`) : catégories et
  pièces 44 px, aperçu en verre, prix en or.
- **Tournoi en direct, événements, suivi (`.p41-*`)** : onglets 44 px, héros de tournoi en verre (état
  inscrit = liseré or + halo), **compte à rebours** en or, bouton or unique « S’inscrire au tournoi de … »
  (48 px), relances et récompense exclusive en verre, cartes, classements et calendrier en verre, barres
  de progression or.
- **Bonus (`.bonus-*`)** : fenêtre verre nuit + or, onglets 44 px, cartes de jeux et d’inventaire en verre,
  mises du poker vidéo à 44 px, bandeau d’événement à liseré or, bouton or unique par jeu.
- **Pass / profil / boutique cosmétique (`.meta-*`)** : cartes verre, élément sélectionné ou premium en or,
  barres de progression or, champs et listes 44 px, titre « Pass » et un bouton or par action.
- **Social (`.social-*`)** : cartes et panneaux verre, champs 44 px, code ami en or, émotes et actions 44 px.
- **P12 (`.p12-*`)** : fenêtre verre, onglets 44 px, salles en cartes verre (salle prête = liseré or),
  tableaux verre à en-tête or, barre de saison or, boutons 44 px.
- **Arcade (`.arcade`)** : bornes et jeux en verre nuit + or, cases (numéros keno, loto, paris sports,
  roue, dés) à 44 px, cases cochées en or, tableaux d’historique verre, alertes en rouge.
- **Table en ligne d’entraînement (`.online-table`, `.p2p-*`)** : carte verre, minuteur en pastille or,
  jetons et champs 44 px, sièges et mains en verre, siège actif en or.
- **Progression / inventaire (`.prog-*`)** : héros et portefeuille en verre + or, onglets et jetons 44 px,
  objets équipés en or, barres XP / missions / succès or, tableau d’historique défilant, champs 44 px.
- **Casino vivant (`.p19-*`)** : sections, cartes de tournoi, événements, jackpot, fidélité, paliers et
  boutique en verre, tournoi inscrit en or, tableaux verre à en-tête or.
- **Fenêtres des hubs** : toutes en `position: fixed` ancrées à l’écran, carte centrée avec 8 px de marge
  en 390 × 844, en-tête collant, onglets qui passent à la ligne, actions en pleine largeur sur mobile.
  L’animation d’entrée du menu (`.p46-menu`, `menu-in`) est coupée : son `transform` piégeait les fenêtres
  en position fixe et les décalait de la hauteur de défilement du menu.
- **Responsive** : `≤ 640 px` fenêtres plein écran avec marges de 8 px, grilles sur une colonne, onglets
  sur deux colonnes, boutons pleine largeur ; `≤ 420 px` stats sur une colonne ; paysage téléphone :
  marges réduites, hauteur de fenêtre à 100 dvh − 0,8 rem ; `prefers-reduced-motion` : transitions coupées.

### Modifications de code (ajouts uniquement)

- `src/ui/phase20/CareerPanel.tsx` : bouton « Continuer » (`.p20-continue-row`, `.p20-continue`,
  `data-testid="career-continue"`), attribut `data-p20-active` sur le chapitre en cours, classes
  `p46d-secondary` sur les deux boutons d’action du bas. Aucun chapitre, objectif ni récompense modifié.
- `src/main.tsx` : `import './styles/phase46d.css';` après `phase46c.css`.
- `src/styles/phase46d.css` : nouveau fichier (règles ajoutées uniquement).

### Vérifications

- Contrôles locaux : `npm run typecheck` OK (code 0), `npm run test` **71 fichiers, 807 tests** réussis,
  `npm run build` OK (code 0).
- Commits en ligne : `33f0a23` (Carrière + import), `7888131` (feuille lot 4), `d6d15fc` (fenêtres centrées,
  boutique classique 44 px), `f284dcd` (fenêtres ancrées à l’écran).
- Workflow « Déployer le frontend sur GitHub Pages » : run sur `f284dcd` → **success**.
- `version.json` en ligne : `mxyz5qw1-deeuih` (construit le 2026-12-22T17:25:32.273Z).
- Build en ligne : `assets/index-Ci2yDbxb.css` contient `.p46-menu.p32-menu`, `animation:none!important`,
  `position:fixed;inset:0`, `.p20-continue`, `.p46d-secondary`, `.p26-standings tr.is-me`,
  `.online-table__timer`, `.meta-premium`, `.kn__num.is-picked`.

### Captures (site déployé, navigateur cloud en anglais, 8 au total)

- `shots/phase46d-carriere-1440.png` — Carrière, 1440 × 900 : fenêtre `[160 → 1280]`, 80 chapitres,
  chapitre 1 en cours à liseré or, bouton or « Continue · chapter 1: The first step » (44 px), actions du bas
  en verre, aucun débordement horizontal.
- `shots/phase46d-carriere-390.png` — Carrière, 390 × 844 : carte `[8 → 382]`, une colonne, boutons ≥ 44 px,
  aucun bouton coupé.
- `shots/phase46d-ligue-1440.png` — Ligue, 1440 × 900 : bandeau de saison or avec « Week ends in 5d 11h »,
  4 paliers verre, classement en tableau verre, aucun débordement.
- `shots/phase46d-grand-tournoi-1440.png` — Grand Tournoi, 1440 × 900 : jeu du jour, « Next tournament in
  11:55:31 » en pastille or, 5 récompenses, bouton or « Enter for free », boutons ≥ 44 px.
- `shots/phase46d-tournoi-direct-1440.png` — Tournoi en direct (Phase 41), 1440 × 900 : onglet actif en or,
  compte à rebours « 12:15 », bouton or unique « Enter the 12:15 tournament · 300 RC », boutons ≥ 44 px.
- `shots/phase46d-boutique-classique-1440.png` — Boutique classique (hub Progression, onglet Shop),
  1440 × 900 : 6 fiches visibles en cartes verre, prix en or. **Défaut relevé ici** : les boutons d’achat
  mesuraient 32 px (`.prog-btn-sm` forçait `min-height: 0 !important`) ; corrigé ensuite par
  `.prog-modal .prog-btn-sm { min-height: 44px !important }` (vérifié après déploiement : 6 boutons à 44 px).
- `shots/phase46d-aide-bulle-1440.png` — Bulle d’aide `.help-tip` ouverte depuis le Grand Tournoi :
  bulle verre nuit `rgba(8, 17, 36, 0.97)` à liseré or, entièrement dans l’écran, fermeture 44 px,
  boutons ≥ 44 px.
- `shots/phase46d-erreur-fatale-390.png` — Écran d’erreur `.fatal-error` en 390 × 844 : carte 342 px
  centrée `[24 → 366]`, fond nuit `rgb(5, 9, 20)`, titre or, bouton or 44 px visible. Cet écran n’est pas
  déclenchable sur le site déployé : le balisage exact de `BootBoundary` a été réinjecté dans la page
  avec la CSS en ligne pour la capture.

Mesures navigateur (site déployé) :

- Carrière 390 × 844 : carte `[8 → 382]`, une colonne, boutons ≥ 44 px, 0 coupé, aucun débordement.
- Ligue : 4 paliers, compte à rebours présent, 0 bouton coupé (`minBtnH` 43 px sur un bouton de petite taille).
- Grand Tournoi et Tournoi en direct : compteur visible, bouton principal or unique, 0 coupé.
- Hubs en 390 × 844 après correction : Bonus, Pass, Social, Décorations — fenêtres ancrées en haut `[0 → 844]`,
  cartes `[8 → 382]`, boutons ≥ 44 px (mises vidéo 44 px), 0 coupé, aucun débordement horizontal.
- Relevé avant correction : les fenêtres Bonus, Pass, Social et Décorations étaient décalées de −55 px
  (hauteur de défilement du menu) ; corrigé par `position: fixed` + coupure de l’animation du menu.
  Vérifié après déploiement : fenêtre Bonus `[0 → 844]`, carte `[8 → 836]` en 390 × 844.

Non vérifié visuellement : Casino vivant (clic refusé par la modale de tutoriel lors de la dernière mesure ;
styles `.p19-*` couverts par les mêmes sélecteurs que les autres hubs), Arcade et table en ligne
(accès uniquement par la scène 3D, non ouvertes), onglet Suivi P41 (mesuré : boutons ≥ 44 px, aucun
bouton coupé) et Événements, vue mobile de la Ligue et du Grand Tournoi (mesures seulement, pas de capture).

## 11. Reste à regarder

- **Casino vivant** : ouvrir le panneau en 390 × 844 et 1440 × 900 pour confirmer l’habillage `.p19-*`.
- **Arcade et table en ligne** : ouvrir une borne et une table d’entraînement à partir de la scène 3D
  pour voir les styles `.arcade` et `.online-table` en situation.
- **Onglet Événements (Phase 41)** et **onglet Suivi** : contrôle visuel rapide des cartes et du calendrier.
- **Ligue** : un bouton mesuré à 43 px ; à passer à 44 px si on le repère.
- **P12** : fenêtre non ouverte pendant les captures (typographie et largeurs déjà traitées par les
  règles `.p12-*`).
- **Écran d’erreur `fatal-error`** : à déclencher une vraie fois (chunk manquant) pour confirmer le rendu
  réel hors reconstitution.

## 12. Finitions lot 5

Date : 22 décembre 2026. Fichier de style (ajouté après `phase46d.css`) : `src/styles/phase46e.css`, importé
dans `src/main.tsx`. Style seulement : aucune règle, aucun prix, aucun solde, aucune fonction retirée ;
les classes existantes sont gardées.

### Corrigé

- **Ligue** : le bouton de réclamation (`.p21-modal .btn.p20-replay-btn`) passe à 44 px, comme les autres.
- **P12** : bouton d’aide `.help-btn`, onglets `.bonus-tab` et boutons `.btn--small` à 44 px.
- **Phase 41** : fermeture `.p41-close` en 44 × 44 px et onglets `.p41-tab` à 44 px.
- **Table en ligne** : le lien « Messages rapides » (`.online-link`) est cliquable sur 44 px de haut.
- **Arcade** : barre du haut sur deux colonnes (titre puis actions), titre qui ne passe plus sous les boutons,
  boutons d’en-tête `.slot-icon-btn` et `.help-btn` à 44 px (mesurés à 34 px avant), marge basse sous le dock
  (≥ 721 px) pour le dégager de la barre de session (dock recouvert en 1440 avant).
- Remarque : les boutons mesurés à 43 px pendant l’ouverture d’une fenêtre étaient à 44 px une fois
  l’animation `p22-rise` terminée (la mesure portait sur le transform). Les règles explicites restent en place.

### Vu à l’écran (site déployé, CSS `assets/index-CGS0IKyW.css`)

- **Casino vivant (`.p19-*`)** : ouvert en 1440 et en 390 après fermeture du tutoriel. 4 onglets (Games,
  Tournaments, Profile & loyalty, Casino life), carte `[8 → 836]` en 390 et `[180 → 1260]` en 1440,
  0 bouton < 44 px, rien de coupé, aucun débordement horizontal.
- **P12** (« Rooms & games ») : onglets New rooms / New games / Season 2, carte `[8 → 836]` en 390 et
  `[230 → 1210]` en 1440, 0 bouton < 44 px, rien de coupé.
- **Événements et Suivi P41** : onglets, compte à rebours et cartes, `[8 → 836]` en 390 et `[180 → 1260]`
  en 1440, 0 bouton < 44 px, rien de coupé.
- **Table en ligne** : salon → Poker → créer la salle → « Start the game (+5 bots) ». Main en cours, minuteur
  en pastille or, boutons 44 px ; seul le lien « Messages rapides » mesurait 18 px (corrigé).
- **Arcade** : ouverte depuis la salle Social en marchant jusqu’à la borne « Perfect Stop » (captures 1440 et
  390 : `shots/phase46e-arcade-1440.png`, `shots/phase46e-arcade-390.png`). Défauts vus : boutons d’en-tête
  34 px, titre chevauché par les boutons en 390, dock recouvert par la barre de session en 1440. La correction
  est dans le CSS déployé, mais la borne n’a pas été rouverte après (le trajet dans la scène 3D a échoué).
- **Erreur fatale réelle** : chargement du chunk `CareerPanel-*.js` bloqué (requête interrompue) puis clic sur
  « Carrière » → `.fatal-error` affiché par `BootBoundary` : carte centrée de 460 px, titre or, bouton or
  44 px, fond nuit. Capture : `shots/phase46e-fatal-error-reel-1024.png`. Rechargement normal → application
  de retour.

### Vérifications

- Contrôles locaux : `npm run typecheck` OK (code 0), `npm run test` **71 fichiers, 807 tests** réussis,
  `npm run build` OK (code 0).
- Commit `458f25b` ; workflow « Déployer le frontend sur GitHub Pages » → **success**.
- `version.json` : `mxz05oh4-p59csa` (construit le 2026-12-22T17:53:28.870Z).
- CSS en ligne `assets/index-CGS0IKyW.css` contient `.p21-modal .btn.p20-replay-btn`, `.p12-card .help-btn`,
  `.p41-modal .p41-tab`, `.online-table .online-link`, `.arcade .slot__top`,
  `.arcade .slot-icon-btn,.arcade .help-btn`.

### Non vérifiable sans un vrai appareil (reste)

- **Téléphone physique** : zones sûres (encoche, barre gestuelle), gestes tactiles réels, clavier virtuel,
  lisibilité à la lumière du jour.
- **Performances** : fps et fluidité sur mobile réel non mesurés.
- **Son** : sortie audio non écoutée (volumes, musique, effets).
- **Arcade** : revue visuelle de l’en-tête et du dock après correction à refaire sur ordinateur.
- Lettrage : rendu des polices Cinzel / Manrope hors du navigateur cloud.
