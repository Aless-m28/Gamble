import { readFileSync, writeFileSync } from 'node:fs';

const path = 'README.md';
let readme = readFileSync(path, 'utf8');
const marker = '## Structure du projet';
if (!readme.includes(marker)) throw new Error('Marqueur README introuvable');
if (readme.includes('## Phase 14 - Contenu Astral et Pirate')) {
  console.log('Section Phase 14 déjà présente');
} else {
  const section = `## Phase 14 - Contenu Astral et Pirate

Nouveau contenu autour du **Salon Astral** et de la **Taverne du Pirate** : deux jeux dédiés, de la progression et des cosmétiques de la Saison 2 visibles en 3D. Tout reste en **monnaie virtuelle uniquement**, en solo local, sans aucun bouton factice ; les jeux et salles existants ne changent pas.

- **Machine à sous \`astral_cascade_slot\` — Cascade Astrale 243** :
  - Configuration dédiée dans \`src/data/machines/astralCascade.ts\` (\`ASTRAL_CASCADE_CONFIG\`, \`ASTRAL_CASCADE_BETS\`, réexportée par \`src/data/machines/index.ts\`) : grille 5 × 3 (243 façons), multiplicateurs croissants ×1 → ×8, jackpot cosmique à partir de 4 cascades, 5 paliers de mise (10 à 250 RC), thème astral.
  - Moteur pur dans \`src/games/p12/astralCascade.ts\` (\`playAstralCascade\`, \`astralCascadeMultiplier\`, \`astralCascadeCheck\`, \`describeAstralCascade\`) : réutilise les symboles, les 243 façons et la chute de Cascade 243 (\`src/games/p12/games.ts\`). Chaque cascade gagnante retire les symboles, fait tomber les autres et augmente le multiplicateur.
  - Store \`useAstralCascade\` (\`src/games/p12/astralStore.ts\`) : mise débitée du portefeuille unifié, gain crédité avec le libellé \`Cascade Astrale 243 · gain\`, journal persisté (\`royale-casino:v2:astral-cascade\`, 30 entrées), record du meilleur nombre de cascades et des jackpots, mode démo géré, chance de carte d'album en cas de gain (20 %).
  - 3D : le GLB \`astral_cascade_slot\` (déjà généré par \`tools/blender/p12.py\`) reste dans le Salon Astral avec ses 5 rouleaux animés (rotation puis arrêt en cascade) ; la machine est cliquable (\`astral-cascade-slot\`, touche E / Interagir) et ouvre l'interface dédiée \`src/ui/astral/AstralCascadeGame.tsx\`.
- **Jeu solo « Tour de bonus Astral » — \`astral_bonus_wheel\`** :
  - Logique pure dans \`src/games/p12/astralBonus.ts\` : 3 niveaux de mise (Bronze 25 RC / jackpot 500, Argent 50 RC / jackpot 1 000, Or 100 RC / jackpot 2 500) et roue de 12 secteurs : 4 petits gains ×1,5, 2 multi ×2, 1 multi ×3, 1 jackpot, 2 tours perdus, 2 relances gratuites (le tour suivant ne débite aucune mise).
  - Store \`useAstralBonus\` (\`astralStore.ts\`) : gains crédités dans le portefeuille unifié (\`Tour de bonus Astral · gain\`), journal dédié persisté (\`royale-casino:v2:astral-bonus\`), historique de progression (\`astral-bonus\`), relance gratuite conservée entre les tours, jackpot qui offre une carte d'album, mode démo géré.
  - 3D : le GLB \`astral_bonus_wheel\` et son disque animé sont cliquables (\`astral-bonus-wheel\`) et ouvrent l'interface dédiée \`src/ui/astral/AstralBonusWheel.tsx\` (roue CSS à 12 secteurs, rotation vers le secteur tiré, journal des résultats).
- **Progression liée aux nouveaux jeux** :
  - 4 nouveaux succès (\`src/progression/catalog.ts\` et miroir \`server/src/progression.js\`, total 30) : Pluie d'étoiles (gagner à Cascade Astrale 243), Cascade cosmique (5 tours), Roue des astres (3 tours de bonus), Habitué du Salon Astral (10 tours combinés).
  - 1 nouvelle mission quotidienne : Croisière astrale (3 tours à Cascade Astrale 243 ou au Tour de bonus Astral, métrique \`astralPlays\`, 180 RC + 35 XP) — 6 missions quotidiennes.
  - 2 nouvelles cartes d'album (total 26) : Écu du Kraken (rare, doublon 10 fragments) et Comète Nébuleuse (épique, doublon 20 fragments) ; récompenses de complétion mises à jour (8 rares, 6 épiques, album complet 26 cartes). Cartes obtenables en jouant (gain à Cascade Astrale, jackpot du Tour de bonus).
  - Le hub « Salles & nouveaux jeux » (\`src/ui/p12/P12Hub.tsx\`, onglets Nouvelles salles et Nouveaux jeux) expose les deux jeux astraux et ouvre leurs interfaces dédiées ; la boutique et les missions restent accessibles depuis les hubs existants.
- **Cosmétiques Saison 2 « Croisière Astrale » équipés en 3D** :
  - \`table-nebula\` (tapis Nébuleuse, valeur \`nebula\`, feutrine \`#241a5e\`), \`emote-comet\` (émotes Comète : ☄️ 🌠 ✨ 🌌 💫) et \`effect-kraken\` (Tempête du Kraken, valeur \`kraken\`) sont ajoutés au catalogue (\`TABLE_THEMES\`, \`EMOTE_PACKS\`, \`VICTORY_ANIMATIONS\`, \`SHOP_ITEMS\` avec \`seasonOnly\`) et au miroir serveur. Ils ne sont pas achetables : réclamer le palier correspondant dans la Saison 2 les ajoute à l'inventaire et les équipe automatiquement (\`src/games/p12/p12Store.ts\`). Le miroir social 3D (\`src/games/social/social.ts\`) connaît le tapis Nébuleuse, l'émote ☄️ et l'effet \`kraken\`.
  - Les salles 3D \`Salon Astral\` et \`Taverne du Pirate\` (\`src/three/scenes/rooms/p12Decor.ts\`, fonction \`addSeasonCosmetics\`) affichent, quand ils sont équipés et lus depuis le profil à chaque image : le tapis Nébuleuse constellé sur les tables, l'émote Comète (comète lumineuse en orbite au-dessus de la salle) et l'effet Tempête du Kraken (nuage d'orage, éclairs clignotants et pluie tropicale). Les maillages sont construits une fois, masqués par défaut, et ne coûtent aucun rendu quand rien n'est équipé.
- **Serveur (toujours non hébergé)** : \`server/src/p12.js\` ajoute \`playAstralCascadeServer\`, \`spinAstralBonusServer\`, les paliers de mise et les 12 secteurs ; \`playP12Round\` accepte \`astral-cascade\` et \`astral-bonus\` (relance gratuite sans débit). \`server/src/progression.js\` et \`server/src/meta.js\` reflètent les nouveaux succès, la mission \`d-astral-3\`, les cosmétiques \`seasonOnly\` et les 26 cartes d'album. Aucun serveur n'est déployé : tout fonctionne en solo local.
- **Captures** : \`shots/p14-cascade-game.png\`, \`shots/p14-bonus-wheel.png\`, \`shots/p14-cosmetics-astral.png\`, \`shots/p14-cosmetics-pirate.png\` (générées localement via le serveur de développement ; \`shots/\` est ignoré par Git).
- **Tests** : 15 nouveaux tests front (\`src/games/p12/__tests__/p14.test.ts\`) : configuration et moteur Cascade Astrale (multiplicateurs croissants, jackpot), roue de 12 secteurs et 3 mises (gains, relance gratuite, jackpot), cosmétiques 3D purs, stores (portefeuille unifié, journaux, refus solde insuffisant, ouverture/fermeture par la 3D) ; 6 nouveaux tests serveur (\`server/test/p14.test.js\`). Total : 360 tests front / 31 fichiers, 74 tests serveur / 14 fichiers.
- **Build** : \`tsc -b\`, \`eslint .\`, \`vitest\` et \`vite build\` propres ; bundle \`index-*.js\` ≈ 1 714 kB (gzip ≈ 484 kB), CSS ≈ 161,5 kB (gzip ≈ 31,8 kB) ; service worker \`royale-casino-v14-0\`.
- **Limite** : les captures et les modèles GLB (\`public/models/\`, générés par la CI avec Blender) ne sont pas versionnés localement dans \`shots/\` ; en développement sans Blender, les replis procéduraux de \`p12Decor.ts\` prennent le relais. Le serveur multijoueur n'est toujours pas hébergé.

`;
  readme = readme.replace(marker, section + marker);
  writeFileSync(path, readme);
  console.log('Section Phase 14 ajoutée au README');
}
