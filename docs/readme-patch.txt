**Version : Phase 22 — Direction artistique minimaliste : une palette et une brume légère par salle (13 salles), décor épuré, lumière conique, HUD discret qui s'efface, transitions douces et sons d'interface adoucis ; jusqu'à −47 % de triangles et −26 % de draw calls sur l'ensemble des salles (monnaie virtuelle uniquement).**

## Phase 22 — Direction artistique minimaliste (résumé)

- **13 salles, une identité chacune** : noir profond + 2 accents, beaucoup de vide, moins d'objets mais plus grands, matières sobres (marbre, laiton, velours, verre fumé), 1 lumière conique contrastée + 1 appoint (2 lumières max par salle), brume légère par salle, une seule enseigne 3D au style uniforme. Tables jouables et collisions conservées.
- **Netteté** : MSAA 4× sur les cibles post-traitement, bloom adouci (0,10–0,15), exposition 0,96, caméra near 0,14 / far 88, textures d'enseignes sans scanlines, texte 3D uniforme, particules réduites de 36 à 24.
- **Interface** : HUD minimal qui s'efface après 3,6 s d'inactivité, typographie plus grande, moins de cadres, voile de transition doux entre menus et salles, sons d'interface plus doux.
- **Performance** : mesures runtime avant/après sur le site déployé — total des 13 salles 1 899 → 1 411 draw calls (−25,7 %) et 3 202 902 → 1 684 196 triangles (−47,4 %) ; salle Slots 836 → 600 draw calls et 672 800 → 500 356 triangles (parties fixes des rouleaux fusionnées, −117 draw calls). 2 lumières max par salle.
- **Tests** : nouveau test de budget visuel (`phase22.test.ts` : palettes, brume, décor, plafonds slots, particules), tests de décor/collisions adaptés ; **488 tests front** et **75 tests serveur** verts, `tsc`, `eslint`, `vite build` verts. Détails et captures avant/après : [docs/PHASE22.md](docs/PHASE22.md).

## Phase 21 — Nouveaux jeux et Ligue (résumé)