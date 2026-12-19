// Patch temporaire du README pour la Phase 13 (supprimé par le workflow qui l'exécute).
import { readFileSync, writeFileSync } from 'node:fs';

let text = readFileSync('README.md', 'utf8');

const pairs = [
  ['### Les 10 salles', '### Les 12 salles'],
  [
    "| **Espace Social** | Fontaine des vœux animée, quatre coins salon, vitrine des trophées, écrans muraux |\n",
    "| **Espace Social** | Fontaine des vœux animée, quatre coins salon, vitrine des trophées, écrans muraux |\n| **Salon Astral** | Station orbitale : voûte étoilée, planète, modules de sièges, lampadaires, machine Cascade 243 et roue de bonus animées, 3 tables jouables (Phase 13) |\n| **Taverne du Pirate** | Rhumerie enfumée : poutres, tonneaux, canons, comptoir de rhum, lanternes, 3 tables jouables avec dés animés (Phase 13) |\n",
  ],
  [
    "Il affiche les 10 salles sur une carte et permet de **s’y téléporter instantanément**.",
    "Il affiche les 12 salles sur une carte (grille 9 × 3) et permet de **s’y téléporter instantanément**.",
  ],
  [
    "| `src/data/rooms.ts` | plan du casino : 10 salles, bornes, portes, points d’arrivée, carte du menu, `getZoneAt()` |",
    "| `src/data/rooms.ts` | plan du casino : 12 salles (dont Salon Astral et Taverne du Pirate), bornes, portes, points d’arrivée, carte du menu, `getZoneAt()`, `teleportDestination()` |",
  ],
  [
    "Les tests (253 tests front répartis en 24 fichiers + 42 tests serveur) couvrent",
    "Les tests (347 tests front répartis en 30 fichiers + 68 tests serveur) couvrent",
  ],
  [
    "    rooms.ts       plan du casino : 10 salles, portes, apparitions, carte",
    "    rooms.ts       plan du casino : 12 salles, portes, apparitions, carte",
  ],
];

for (const [from, to] of pairs) {
  if (!text.includes(from)) throw new Error(`Motif introuvable : ${from.slice(0, 60)}`);
  text = text.replace(from, to);
}

const section = `## Phase 13 - Salles Astral et Pirate

Le **Salon Astral** et la **Taverne du Pirate** sont désormais de vraies salles 3D du casino, parcourables à pied depuis l’Avenue Royale et accessibles par le plan. Les 10 salles historiques ne changent pas.

- **Plan et téléportation** : \`src/data/rooms.ts\` contient 12 salles (\`astral\` et \`taverne\` ajoutées au nord-est, portes de 4 m sur le couloir, points d’arrivée, brume propre). Le bâtiment et l’Avenue Royale sont étendus jusqu’à x = 68 ; le plan du menu passe sur une grille 9 × 3 et la téléportation depuis le hall fonctionne comme pour les autres salles. Descriptions, noms de salles, brume et téléportation sont aussi dans le README et couverts par \`src/data/__tests__/rooms.test.ts\` et \`src/data/__tests__/p13rooms.test.ts\`.
- **Coque et ambiance** : sol, murs lambrissés, plafond, enseignes, écrans et lumières construits par \`src/three/scenes/rooms/shell.ts\`, \`walls.ts\`, \`roomBuilders.ts\` et \`src/three/scenes/rooms/p12Decor.ts\`.
  - **Salon Astral** : lumière principale \`#8f7bff\`, appoint cyan, brume et fond \`#080a1e\`, voûte étoilée clignotante, planète à anneaux, anneaux de plafond, modules \`astral_pod\`, lampadaires \`astral_lamp\`.
  - **Taverne du Pirate** : lumière principale \`#ffb25e\` (vacillement des lanternes), brume et fond \`#1a0f08\`, poutres, tonneaux \`pirate_barrel\`, canons \`pirate_cannon\`, comptoir de rhum, lanternes.
  - Ambiances sonores dédiées dans \`src/audio/settings.ts\` (\`astral\` : nappe spatiale 220/330/440/660 Hz ; \`taverne\` : accordéon 147/175/220/262 Hz).
- **Décor GLB p12** : les 8 modèles générés par \`tools/blender/p12.py\` et la CI (\`public/models/\`) sont chargés par \`ModelLibrary.ts\` et mis en cache par le service worker : \`astral_holo_table\`, \`astral_pod\`, \`astral_lamp\`, \`astral_cascade_slot\`, \`astral_bonus_wheel\`, \`pirate_table\`, \`pirate_barrel\`, \`pirate_cannon\`. Un repli procédural équivalent est construit si un GLB est absent (développement local sans Blender).
- **Tables 3D jouables** : chaque salle contient 3 tables 3D interactives (\`src/data/tables.ts\`, \`kind: 'p12'\`). Approcher une table et appuyer sur \`E\` (ou « Interagir » sur mobile) ouvre l’interface du hub p12 (\`src/ui/p12/P12Hub.tsx\`) par-dessus la salle, directement sur le bon jeu ; \`Échap\` ou « Fermer » rend la main au joueur. La logique reste \`src/games/p12/games.ts\` et \`p12Store.ts\` (monnaie virtuelle uniquement, solo local, démo gérée).
  - **Salon Astral** : Roulette française (La Partage / En Prison), Blackjack Double Exposure, Cascade 243.
  - **Taverne du Pirate** : Dé du Kraken, Guerre de cartes, Baccarat Banque.
  - Le hub « 🌌 Salles & nouveaux jeux » du menu principal reste disponible comme raccourci.
- **Animations 3D visibles** : Salon Astral = roue de bonus qui tourne (disque + jante) et 5 rouleaux de la machine Cascade 243 qui tournent puis se figent en cascade, étoiles qui scintillent ; Taverne du Pirate = 3 dés du Kraken qui roulent et rebondissent sur la table centrale, lanternes qui vacillent.
- **Draw calls mesurés** avec le panneau \`?perf=1\` (outil \`window.__royale.perf()\`, \`perfReset()\` après \`roomTo()\`, repli procédural local sans GLB p12) :

| Salle | Draw calls | Budget | Triangles | Meshes |
| --- | ---: | ---: | ---: | ---: |
| Salon Astral | 40–42 | ≤ 70 | ≈ 87 700 | 24 |
| Taverne du Pirate | 28–29 | ≤ 80 | ≈ 77 100 | 18 |

  Les maillages statiques sont fusionnés par matériau (\`staticMerge.ts\`) ; seules la roue, les rouleaux, les étoiles et les dés restent dynamiques.
- **Captures** : \`shots/p13-rooms-astral.png\`, \`shots/p13-rooms-pirate.png\`, \`shots/p13-table3d.png\` (table Dé du Kraken avec dés animés et invite).
- **Tests** : 9 nouveaux tests front (\`src/data/__tests__/p13rooms.test.ts\`) : présence des 2 salles dans le plan, portes et brume, carte 9 × 3, téléportation, ouverture/fermeture du hub p12, 3 tables jouables par salle reliées à \`P12_ROOMS\`, dégagement des tables, non-régression des tables historiques et tour joué sur chacun des 6 jeux. Total front : 347 tests / 30 fichiers ; serveur : 68 tests inchangés.
- **Build** : \`tsc -b\`, \`eslint\`, \`vitest\` et \`vite build\` propres ; bundle \`index-*.js\` ≈ 1 686 kB (gzip ≈ 476 kB), CSS ≈ 160 kB (gzip ≈ 31,5 kB).
- **Serveur multijoueur** : toujours non hébergé ; les deux salles et leurs tables fonctionnent en solo local.

`;

const marker = '## Structure du projet\n';
if (!text.includes(marker)) throw new Error('Marqueur Structure du projet introuvable');
text = text.replace(marker, section + marker);
writeFileSync('README.md', text, 'utf8');
console.log('README patché');
