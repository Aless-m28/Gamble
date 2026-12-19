import { readFileSync, writeFileSync } from 'node:fs';
const root = process.argv[2] || '.';
const path = `${root}/README.md`;
let readme = readFileSync(path, 'utf8');
const marker = '## Structure du projet';
if (!readme.includes(marker)) throw new Error('Marqueur README introuvable');
if (readme.includes('## Phase 15 - Caméra de table')) {
  console.log('Section Phase 15 deja presente');
} else {
  const lines = [
    "## Phase 15 - Caméra de table et chargement des salles",
    "",
    "- **Caméra de table** : quand on interagit avec une table 3D (blackjack, poker, baccara, roulette, craps), une table Phase 13 (Salon Astral, Taverne du Pirate), une machine à sous ou les machines astrales (Cascade Astrale 243, Tour de bonus Astral) et les bornes, la caméra monte en vue au-dessus de la table (plongée douce, table centrée). L'animation dure 0,6 s avec une courbe d'easing (`smoothstep`), gérée par `TableCameraRig` dans `src/game/camera/tableCamera.ts`. La caméra revient à la vue de marche à la fermeture de l'interface (Échap ou Fermer). La téléportation, le reset du joueur et le déplacement à pied remettent la caméra sur la vue normale sans changer la position du joueur.",
    "- **Chargement des salles** : la scène est construite une seule fois. `Game.create` utilise `createHallAssembler` (`src/three/scenes/HallScene.ts`) pour construire la coque puis chaque salle une par image pendant l'écran de chargement (aucune image bloquée, progression salle par salle). Le cache `RoomBuildCache` (`src/three/scenes/roomCache.ts`) garantit une seule construction par salle ; entrer dans une salle, passer une porte ou se téléporter ne fait qu'afficher/masquer le groupe déjà en cache et allumer ses lumières (`HallBuild.roomBuildCounts` vaut 1 pour chaque salle). Les GLB sont chargés une seule fois (`ModelLibrary`) et les shaders de chaque salle sont pré-compilés pendant le chargement (`precompileVariants`).",
    "- **Mesures (sans GPU, dans le navigateur de test)** : construction répartie en 14 étapes (coque 38,6 ms, 12 salles 539,5 ms dont la salle des machines 280,2 ms, finitions 8,9 ms), au lieu d'un bloc unique. Draw calls mesurés : hall ≈ 102–111 (budget ≤ 300), Salon Astral 48 (budget ≤ 70), Taverne 35–36 (budget ≤ 80) ; aucun maillage n'a changé (22, 31 et 25 maillages). Les freezes réels en FPS ne sont pas mesurables sans GPU : on mesure le temps de construction et le nombre de constructions.",
    "- **Tests** : 12 nouveaux tests front (`src/game/camera/__tests__/tableCamera.test.ts` : poses au-dessus et centrées, rotation, ancre, montée 0,6 s, retour, reset ; `src/three/scenes/__tests__/roomCache.test.ts` : salle construite une seule fois et réutilisée, 12 salles → 12 constructions). Total : 374 tests front / 34 fichiers, 74 tests serveur / 14 fichiers.",
    "",
    "",
  ];
  readme = readme.replace(marker, lines.join('\n') + marker);
  writeFileSync(path, readme);
  console.log('Section Phase 15 ajoutee au README');
}
