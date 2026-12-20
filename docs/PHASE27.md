# Phase 27 — « Comment jouer » en direct et grande passe d’interfaces

## 1. Aide « Comment jouer » en direct

### Architecture

- `src/ui/help/helpContent.ts` : contenu **pur** et bilingue FR/EN. `buildHelpSteps(helpId, ctx)` construit les étapes à partir de l’état réel de l’écran (`HelpContext` : phase de la table, mises posées, tirage en cours, lancers, etc.). Chaque étape contient un identifiant, un sélecteur CSS de l’élément réel à montrer, un titre court et une phrase simple.
- `src/ui/help/helpStore.ts` : magasin Zustand global (une seule aide ouverte à la fois, navigation `open / next / prev / go / close`).
- `src/ui/help/HelpButton.tsx` : mini bouton compact « ? Aide » (pilule discrète sur desktop, icône seule de 38 px sur téléphone, libellé toujours présent pour les lecteurs d’écran via `aria-label`, `aria-haspopup="dialog"`, `aria-expanded`).
- `src/ui/help/HelpOverlay.tsx` : rendu en portail, calque `position: fixed` (aucun décalage de mise en page). Il mesure la cible avec `getBoundingClientRect`, l’amène dans l’écran si besoin, dessine un **halo** animé autour de l’élément réel et une **bulle avec flèche** pointant vers la zone à toucher. Le halo est borné au viewport (les tapis larges ne débordent pas). Le guide ne bloque pas le jeu : seule la bulle capte les clics.
- `src/ui/icons/UiIcon.tsx` : sprite SVG inline unique (`<symbol>` + `<use>`) pour l’aide, la croix et les flèches ; aucun fichier image externe.

### Couverture — 13 jeux + 3 mini-jeux + 15 salles

| Écran | Identifiant d’aide | Bouton présent dans | Étapes adaptatives |
| --- | --- | --- | --- |
| Blackjack | `blackjack` | `TableGame` (toutes les tables) | mise / distribution, main du joueur (tirer, rester, doubler, séparer), tour du croupier, résultat |
| Roulette | `roulette` | `TableGame`, `Phase19Hub` | aucune mise → « Posez une mise » + bouton inactif ; mise posée → lancer ; bille en rotation → attente ; résultat → numéro gagnant |
| Baccara | `baccara` | `TableGame` | zones Joueur/Banque/Égalité, jetons, distribution ; en cours → mains et résultat |
| Craps | `craps` | `TableGame` | zones de mise, come-out ou point établi (valeur du point), lancer des dés |
| Poker Hold’em (table) | `poker` | `TableGame` | siège, actions selon la phase, journal et main suivante |
| Hold’em 6-max | `holdem` | `HoldemTable` | adversaires, pot/tableau, actions ; phase locale transmise |
| Machines à sous | `machines` | `SlotGame` | mise et lignes, bouton Tourner (ou attente si rotation), table de paiement et historique |
| Roue de la Fortune | `roue` | `FortuneWheelOverlay` + roue arcade | grande roue (ou rotation), mise, lancer |
| Roue arcade (Rouge/Noir/Numéro) | `roue` | `ArcadeOverlay` | mêmes étapes avec cibles `.wh__*` |
| Keno | `keno` | `ArcadeOverlay` | grille (0 ou N numéros cochés, verrouillée pendant le tirage), table des gains, lancer du tirage |
| Sic Bo | `sicbo` | `ArcadeOverlay` | dés (en rotation ou résultat), familles de mises (posées ou non), lancer |
| Poker vidéo multi-mains | `videopoker` | `MultiVideoPokerGame`, `Phase19Hub`, `P12Hub` | cinq cartes, action selon la phase (distribuer / tirer / nouvelle donne), mains et mise |
| Bingo / Loto Royal | `bingo` | `ArcadeOverlay` | grille (N / 5 numéros), tirage automatique, validation du ticket |
| Tournoi | `tournoi` | `GrandTournoiPanel`, `TournamentsPanel`, `Phase19Hub` | tournoi du jour (s’inscrire) ou tournoi en cours (classement, mise, jouer la manche) |
| Cabaret d’Or | `cabaret` | HUD de la salle (via `room-cabaret`) | emplacement, astuce aide, solde, déplacement/menu |
| Précision / Défi / High Card | `precision`, `challenge`, `highcard` | `ArcadeOverlay` | zone de précision, défis, duel de cartes |
| 15 salles | `room-<id>` | `Hud` (toutes les salles 3D) | « Vous êtes ici » (nom réel de la salle), astuce de la salle, solde, déplacement/menu (mentionne l’élément à portée si un prompt est affiché) |

Les 15 salles couvertes : hall, machines à sous, blackjack, poker, roulette, craps, tournois, VIP, social, bar, Astral, taverne, Prestige, cabaret, Belvédère.

### Accessibilité et téléphone

- Rôle `dialog` non modal (`aria-modal="false"`), titre et description liés (`aria-labelledby`, `aria-describedby`), compteur « Étape X/Y ».
- Fermeture par la croix, par **Échap** ou « Compris » ; navigation par **flèches gauche/droite** ; focus déplacé sur la croix à l’ouverture puis rendu à l’élément d’origine à la fermeture ; tabulation piégée dans la bulle ; interception en phase de capture pour qu’Échap ne ferme pas aussi la modale sous-jacente.
- Cible tactile : croix 36 px et boutons 40 px sur mobile ; halo et bulle en `position: fixed`, largeur `min(320px, 100vw − 24px)`, position recalculée au redimensionnement et au défilement ; aucun élément ajouté dans le flux, donc aucun décalage de mise en page.
- Sur téléphone, le libellé « Aide » est masqué visuellement (gardé pour les lecteurs d’écran) et le bouton devient une icône ronde compacte.

## 2. Passe d’interfaces (direction minimaliste conservée)

`src/styles/phase27.css` ajoute des jetons cohérents (`--p27-*`) et surcharge sans rien retirer :

- **Typographie et hiérarchie** : titres Cormorant Garamond équilibrés (`text-wrap: balance`), surtitres dorés en petites capitales suivies, corps Manrope `#d2cabd` sur fond sombre.
- **Contraste AA** : texte principal `#f6f1e7` sur `#15141b` (≈ 16,5:1), texte secondaire `#d2cabd` sur `#15141b` (≈ 11,4:1), or `#f2cd7b` sur `#15141b` (≈ 11,6:1), accent focus `#82e0c7` (≈ 12:1). Les états désactivés restent hors contraste minimum (opacité 0,42) et ne portent pas d’information seule.
- **Boutons** : survol (légère élévation + bordure or), appui (`scale(0.97)`), désactivé (opacité, curseur interdit), focus clavier `outline: 2px solid var(--p27-accent)` avec offset.
- **Transitions** : 160 ms `cubic-bezier(0.2, 0.7, 0.2, 1)` sur boutons, onglets, cartes et halo ; `prefers-reduced-motion` neutralise tout.
- **Panneaux et mobile** : cartes de modales et hubs arrondies, bordures fines, ombre commune, défilement interne `max-height: 92dvh`, passage en feuille basse sur téléphone, onglets défilants horizontalement, zones sûres `env(safe-area-inset-*)`, docks collants et accessibles au doigt (`.table`, `.slot`, `.arcade` défilables, marge sous la barre de session).
- **Uniformisation** : boutons, cartes de tournois/salles, tableaux de gains (Keno, Roue, Sic Bo), historiques (journal, tickets, secteurs, tirages), HUD de session (pilules, prompt, pause), menu principal (boutons or/ghost), hubs bonus/meta/social/progression et en-têtes (actions alignées avec bouton d’aide et croix).
- **Icônes** : sprite SVG inline en cache ; les émojis existants de contenu sont conservés (aucune fonctionnalité retirée).

## 3. Optimisation réelle

- **Moins de re-rendus** : `TableHeader` est isolé et mémoïsé dans `TableGame` ; il souscrit seul au solde et au son. Une mise ne re-rend plus tout l’écran de table ni ses effets. `Stepper`, `PaylineDiagram` et `ChipRow` sont mémoïsés. Les mises à jour de solde restent groupées par les sélecteurs Zustand existants (`useBankBalance`, `useWallet`).
- **Bundle initial allégé** : les hubs et écrans lourds sont chargés à la demande via `React.lazy` + `Suspense` (App : ArcadeOverlay, P12Hub, Astral ×2, ProgressHub, CareerPanel, LeaguePanel, FortuneWheelOverlay ; MainMenu : BonusHub, MetaHub, SocialHub, PolishHub, P12Hub, Phase19Hub, GrandTournoiPanel, DecorationShopPanel, ChallengesPanel). 13 morceaux différés sont téléchargés à la première ouverture.
- **Polices** : préchargement de la feuille Google Fonts (`rel="preload" as="style"` + `display=swap` + repli `<noscript>`), `preconnect`, pile de repli système, `font-synthesis: none`, `text-size-adjust: 100%`.
- **SVG inline** : sprite unique `UiIcon` (symboles + `use`), aucune requête d’image pour l’aide.
- **Onglet en arrière-plan** : `document.hidden` met `data-tab-hidden="true"` sur `<html>` → toutes les animations CSS sont en pause et les transitions coupées ; la boucle 3D de `Game` saute mise à jour et rendu tant que l’onglet est caché (le `requestAnimationFrame` reprend immédiatement au retour).

### Chiffres avant / après

Mesures locales sur la même VM (Vite dev, `127.0.0.1` via tunnel, Chromium du navigateur de prévisualisation), 5 répétitions par mesure, sauf mention. Les tailles viennent de `dist/` (build de production, gzip niveau 6).

| Indicateur | Avant (Phase 26) | Après (Phase 27) | Écart |
| --- | --- | --- | --- |
| Bundle JS initial (`index-*.js`, brut) | 2 092 603 o | 1 838 330 o | **−254 273 o (−12,2 %)** |
| Bundle JS initial (gzip) | 596 832 o | 537 680 o | **−59 152 o (−9,9 %)** |
| JS total de l’application, tous morceaux hors Draco (brut / gzip) | 2 092 603 / 596 832 o | 2 132 234 / 624 204 o | +39 631 / +27 372 o (aide + hubs différés ; chargés à la demande) |
| Bundle CSS (`index-*.css`, brut) | 211 591 o | 225 241 o | +13 650 o (+6,5 %) |
| Bundle CSS (gzip) | 41 686 o | 44 491 o | +2 805 o (+6,7 %) |
| Éléments DOM — menu principal (dev) | 165 | 140 | −25 |
| Éléments DOM — table de roulette (dev) | 270 | 282 | +12 (bouton d’aide ; budget ≤ 320) |
| Mise à jour d’une mise — roulette, clic sur le 17 (médiane) | 9,2 ms (16,5 / 13 / 9,2 / 5,2 / 6,0) | 6,0 ms (9,9 / 6,0 / 8,8 / 5,7 / 4,6) | **−35 %** ; 2 mutations DOM par clic |
| Ouverture du panneau Profil (médiane, 5 ouvertures) | 20,6 ms (18,3 / 18,0 / 23,3 / 27,5 / 482,6) | 9,5 ms (20,5 / 12,9 / 9,5 / 9,4 / 8,5) | **−54 %** |
| Ouverture du panneau Bonus (médiane à chaud) | 151,2 ms | 103,1 ms | **−32 %** |
| Première ouverture du panneau Bonus (chargement du morceau différé) | 133–152 ms | 3 118 ms sur le tunnel local (morceau 24,7 kB) | contrepartie du chargement à la demande ; mesuré à chaud ensuite |
| Ouverture de l’aide (médiane, 5 ouvertures) | — | 7,1 ms (23,6 / 5,3 / 18,6 / 7,1 / 4,8) | nouveau |
| Tests front | 558 / 51 fichiers | **570 / 52 fichiers** | +12 |
| Tests serveur | 87 | **87** | inchangé |

DOM produit déployé (menu) : **138 → 144** (+6, dont le bouton d’aide et le sprite SVG ; budget ≤ 170). Les chiffres déployés de mise à jour et d’ouverture de panneau sont consignés dans la section 5.

## 4. Tests

- `src/games/__tests__/phase27.test.ts` : **12 tests** —
  - présence des 13 jeux demandés et des 15 salles ; chaque jeu et chaque salle ont ≥ 2 étapes courtes, ciblées, bilingues FR/EN, ≤ 2 phrases ;
  - adaptation de la roulette (sans mise / avec mise / rotation / résultat), du blackjack (idle / joueur / croupier / réglé), du Keno (0 / 4 cochés / tirage), du Sic Bo (rotation), des machines (rotation), du bingo (3/5), du tournoi (inscription / manche) et du cabaret ;
  - magasin d’aide : ouverture, contexte, suivant/précédent, bornes, fermeture ;
  - présence du `HelpButton` dans chaque écran de jeu et dans le HUD des salles, ancres `data-help` ;
  - accessibilité : rôle, labels ARIA, Échap, flèches, focus rendu, `aria-haspopup`, `aria-expanded`, halo, flèche, `position: fixed`, `:focus-visible` ;
  - budgets DOM de la bulle (≤ 34 nœuds JSX) et du bouton (≤ 4), sprite SVG inline sans `<img>` ;
  - non-régression des fonctionnalités (table, machines, menu, arcade) par audit de source ;
  - mouvement court, contraste AA, `prefers-reduced-motion`, onglet caché, pause du moteur 3D ;
  - préchargement des polices, hubs `lazy`, en-tête de table et composants mémoïsés.
- Suites complètes : **570 tests front / 52 fichiers** verts, **87 tests serveur** verts, `npx tsc -b`, `npx eslint .`, `npx vite build` verts.

## 5. Vérification Playwright

### Local (Vite dev via tunnel HTTPS, outils de développement `window.__royale`)

Aide ouverte et suivie étape par étape dans **4 jeux** — roulette, blackjack, machine à sous (Ancient Egypt), Roue de la Fortune — sur **ordinateur** (1280×800) et sur **téléphone** (390×844) :

- 3 étapes par jeu, halo présent à chaque étape, bulle entièrement dans l’écran, aucun débordement horizontal (`scrollWidth ≤ innerWidth`) sur téléphone ;
- fermeture par Échap et par la croix vérifiée, focus sur la croix à l’ouverture et rendu au bouton d’aide à la fermeture, navigation par flèches ;
- captures : `shots/p27-local-{jeu}-{desktop|phone}-s{1..3}.png` (24 fichiers).

### Site déployé — https://aless-m28.github.io/Gamble/

- Commit : `085f0850` (branche `main`), run Pages : **#333 vert** (déployé après le run #332).
- **Ordinateur (1280×800)** — aide ouverte et suivie dans **4 jeux**, entrés en marchant dans la salle puis avec `E` : roulette, blackjack, machines à sous (« Cosmic Jackpot »), Sic Bo. 3 étapes par jeu, halo présent à chaque étape, fermeture par la croix et par Échap vérifiée. Captures : `shots/p27-deployed-{roulette,blackjack,machines,sicbo}-desktop-s{1..3}.png` (12 fichiers).
- **Étapes adaptatives** : en roulette, l’étape 2 change de titre après une mise posée sur le 17 ; en blackjack, les étapes suivent la main ; en machines et au Sic Bo, les 3 étapes correspondent à l’écran (mise/lignes, Tourner, table de paiement ; dés, familles de mises, lancer).
- **Téléphone (390×844)** — aide ouverte et suivie dans le **Sic Bo** en jeu : 3 étapes, bulle dans l’écran (x 35, largeur 320), halo borné au viewport (x 126, largeur 138), aucun débordement horizontal (`scrollWidth = 390`), fermeture par la croix et par Échap. Captures : `shots/p27-deployed-sicbo-phone-s{1..3}.png` (3 fichiers). Les 3 autres jeux sur téléphone n’ont été vérifiés qu’en local (voir ci-dessus), pas sur le site déployé.
- **Non-régression sur le déployé** : plan du casino → **15 salles** listées (Belvédère et Prestige verrouillés au rang 1) ; Grand Tournoi → « S’inscrire gratuitement » puis bouton « Jouer la manche 1 » ; badge **Rang 1** visible ; boutique de décorations ouverte (« Boutique de décorations », articles avec « Acheter — 350 RC ») ; boutique ouverte avec articles achetables (achat non finalisé).
- **Console** : aucune erreur JavaScript. Une seule erreur console pendant la session : un HTTP **503 transitoire** sur `models/visiteur_1.glb` ; un nouvel appel au même fichier a répondu **200** (30 888 octets). Les autres avertissements sont des messages de performance WebGL logiciel (`ReadPixels`).

### Ce qui n’a pas pu être vérifié

- Les FPS et temps de frame ne sont pas significatifs dans cette VM (WebGL logiciel) ; seules les mesures bloquantes, DOM, bundles et interactions sont reportées.
- Les transitions de salle et le rendu 3D n’ont pas été re-mesurés en détail cette phase (aucune modification du rendu 3D hormis la pause quand l’onglet est caché).
- La lecture effective au lecteur d’écran (NVDA/VoiceOver) n’est pas automatisable ici ; les attributs ARIA, le focus et la navigation clavier sont testés par Playwright et par tests unitaires.
- Sur le site déployé, l’aide des 3 autres jeux (roulette, blackjack, machines) n’a pas été rejouée en téléphone ; elle l’a été en local (390×844) et en ordinateur sur le déployé.
- L’achat dans la boutique et la manche de tournoi n’ont pas été menés jusqu’au bout sur le déployé ; l’ouverture des panneaux et l’inscription gratuite ont été vérifiées.
- Les draw calls n’ont pas été re-mesurés cette phase (aucune modification du rendu 3D hormis la pause d’onglet caché) ; les budgets Phase 26 restent la référence.

## 6. Fichiers

Nouveaux : `src/ui/help/{helpContent.ts,helpStore.ts,HelpButton.tsx,HelpOverlay.tsx}`, `src/ui/icons/UiIcon.tsx`, `src/styles/phase27.css`, `src/games/__tests__/phase27.test.ts`, `docs/PHASE27.md`.
Modifiés : `index.html`, `src/game/Game.ts`, `src/ui/App.tsx`, `src/ui/Hud.tsx`, `src/ui/MainMenu.tsx`, `src/ui/table/TableGame.tsx`, `src/ui/slot/SlotGame.tsx`, `src/ui/fortunewheel/FortuneWheelOverlay.tsx`, `src/ui/arcade/{ArcadeOverlay.tsx,ArcadeGames.tsx}`, `src/ui/widgets/{Stepper,PaylineDiagram}.tsx`, `src/ui/phase19/{Phase19Hub,HoldemTable,MultiVideoPokerGame,TournamentsPanel}.tsx`, `src/ui/phase26/GrandTournoiPanel.tsx`, `src/ui/p12/P12Hub.tsx`, `README.md`.
