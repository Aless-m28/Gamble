import { readFileSync, writeFileSync } from 'node:fs';
const root = process.argv[2] || '.';
const files = {
 "src/games/social/social.ts": [
  {
   "old": "  'table-classic': '#0f5a38', 'table-bordeaux': '#4a1224', 'table-night': '#10224a', 'table-gold': '#2a2214',\n  'table-ocean': '#0d3a66', 'table-sunset': '#7a2c4a', 'table-galaxy': '#1e1a52', 'table-emerald': '#0f6a4a',\n};\nexport const EMOTE_BUBBLE_EMOJI = ['😀', '😂', '😮', '😎', '🤑', '👏', '🔥', '🍀'];\nexport function tableFelt3D(equippedTable: string): string {\n  return TABLE_FELT_3D[equippedTable] ?? TABLE_FELT_3D[`table-${equippedTable}`] ?? TABLE_FELT_3D['table-classic']!;\n",
   "new": "  'table-classic': '#0f5a38', 'table-bordeaux': '#4a1224', 'table-night': '#10224a', 'table-gold': '#2a2214',\n  'table-ocean': '#0d3a66', 'table-sunset': '#7a2c4a', 'table-galaxy': '#1e1a52', 'table-emerald': '#0f6a4a',\n  'table-nebula': '#241a5e',\n};\nexport const EMOTE_BUBBLE_EMOJI = ['😀', '😂', '😮', '😎', '🤑', '👏', '🔥', '🍀', '☄️'];\nexport function tableFelt3D(equippedTable: string): string {\n  return TABLE_FELT_3D[equippedTable] ?? TABLE_FELT_3D[`table-${equippedTable}`] ?? TABLE_FELT_3D['table-classic']!;\n"
  },
  {
   "old": " */\nexport function meta3DLook(input: { table?: string; effect?: string; emote?: string; name?: string }): Table3DLook {\n  const effect = input.effect === 'victory-tempest' || input.effect === 'tempest' ? 'tempest' : input.effect === 'victory-royal' || input.effect === 'royal' ? 'royal' : input.effect === 'victory-gold' || input.effect === 'gold' ? 'gold' : 'none';\n  return {\n    felt: tableFelt3D(input.table ?? 'table-classic'),\n",
   "new": " */\nexport function meta3DLook(input: { table?: string; effect?: string; emote?: string; name?: string }): Table3DLook {\n  const effect = input.effect === 'effect-kraken' || input.effect === 'kraken' ? 'kraken' : input.effect === 'victory-tempest' || input.effect === 'tempest' ? 'tempest' : input.effect === 'victory-royal' || input.effect === 'royal' ? 'royal' : input.effect === 'victory-gold' || input.effect === 'gold' ? 'gold' : 'none';\n  return {\n    felt: tableFelt3D(input.table ?? 'table-classic'),\n"
  }
 ],
 "src/games/meta/__tests__/meta.test.ts": [
  {
   "old": "\ndescribe('album de cartes', () => {\n  it('24 cartes réparties en 4 raretés avec poids et doublons', () => {\n    expect(ALBUM_TOTAL).toBe(24);\n    expect(new Set(ALBUM_CARDS.map((c) => c.id)).size).toBe(24);\n    for (const r of Object.keys(RARITIES) as Array<keyof typeof RARITIES>) {\n      expect(ALBUM_CARDS.filter((c) => c.rarity === r).length).toBeGreaterThan(0);\n",
   "new": "\ndescribe('album de cartes', () => {\n  it('26 cartes réparties en 4 raretés avec poids et doublons', () => {\n    expect(ALBUM_TOTAL).toBe(26);\n    expect(new Set(ALBUM_CARDS.map((c) => c.id)).size).toBe(26);\n    expect(ALBUM_CARDS.find((c) => c.id === 'card-kraken-coin')?.rarity).toBe('rare');\n    expect(ALBUM_CARDS.find((c) => c.id === 'card-nebula-comet')?.rarity).toBe('epic');\n    for (const r of Object.keys(RARITIES) as Array<keyof typeof RARITIES>) {\n      expect(ALBUM_CARDS.filter((c) => c.rarity === r).length).toBeGreaterThan(0);\n"
  }
 ],
 "src/progression/engine.ts": [
  {
   "old": "    bump(map, 'staked', bet);\n    if (game === 'slots') bump(map, 'slotsSpins', 1);\n  }\n  if (!counters.dailyGames.includes(game)) counters.dailyGames.push(game);\n",
   "new": "    bump(map, 'staked', bet);\n    if (game === 'slots') bump(map, 'slotsSpins', 1);\n    if (game === 'astral-cascade' || game === 'astral-bonus') bump(map, 'astralPlays', 1);\n  }\n  if (!counters.dailyGames.includes(game)) counters.dailyGames.push(game);\n"
  },
  {
   "old": "  if (!item) return { ok: false, error: 'Objet introuvable.', profile, price: 0 };\n  if (item.category === 'title' && TITLES.find((t) => t.id === item.value)?.unlock) return { ok: false, error: 'Ce titre se débloque par niveau ou succès.', profile, price: 0 };\n  if (ownsItem(profile, itemId)) return { ok: false, error: 'Objet déjà possédé.', profile, price: 0 };\n  if (balance < item.price) return { ok: false, error: 'Solde insuffisant.', profile, price: item.price };\n",
   "new": "  if (!item) return { ok: false, error: 'Objet introuvable.', profile, price: 0 };\n  if (item.category === 'title' && TITLES.find((t) => t.id === item.value)?.unlock) return { ok: false, error: 'Ce titre se débloque par niveau ou succès.', profile, price: 0 };\n  if (item.seasonOnly) return { ok: false, error: 'Objet exclusif à la Saison 2 (récompense de palier).', profile, price: 0 };\n  if (ownsItem(profile, itemId)) return { ok: false, error: 'Objet déjà possédé.', profile, price: 0 };\n  if (balance < item.price) return { ok: false, error: 'Solde insuffisant.', profile, price: item.price };\n"
  }
 ],
 "src/game/Game.ts": [
  {
   "old": "      return;\n    }\n    if (target.game && target.gameId) {\n      useTableStore.getState().enterTable(target.gameId);\n",
   "new": "      return;\n    }\n    if (target.astralGame) {\n      useGameStore.getState().openAstral(target.astralGame);\n      this.inputManager.exitPointerLock();\n      return;\n    }\n    if (target.game && target.gameId) {\n      useTableStore.getState().enterTable(target.gameId);\n"
  },
  {
   "old": "      s.phase4 === null &&\n      s.p12 === null &&\n      this.slotMachineId === null &&\n      this.activeTableId === null;\n",
   "new": "      s.phase4 === null &&\n      s.p12 === null &&\n      s.astral === null &&\n      this.slotMachineId === null &&\n      this.activeTableId === null;\n"
  },
  {
   "old": "    if (store.phase4) {\n      this.closePhase4();\n      return;\n    }\n",
   "new": "    if (store.phase4) {\n      this.closePhase4();\n      return;\n    }\n    if (store.astral) {\n      this.closeAstral();\n      return;\n    }\n"
  },
  {
   "old": "  closeP12(): void {\n    useGameStore.getState().closeP12();\n    if (!isCoarsePointer()) this.inputManager.requestPointerLock();\n  }\n",
   "new": "  closeP12(): void {\n    useGameStore.getState().closeP12();\n    if (!isCoarsePointer()) this.inputManager.requestPointerLock();\n  }\n\n  /** Ferme le jeu du Salon Astral (Phase 14) et rend la main au joueur. */\n  closeAstral(): void {\n    useGameStore.getState().closeAstral();\n    if (!isCoarsePointer()) this.inputManager.requestPointerLock();\n  }\n"
  }
 ],
 "src/ui/social/SocialHub.tsx": [
  {
   "old": "    // Effet lié au joueur (halo coloré / tempête)\n    if (effect !== 'none') {\n      const color = effect === 'tempest' ? 0x9fd0ff : effect === 'royal' ? 0xffd45e : 0xe7b64a;\n      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 10, 40), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9 }));\n      halo.rotation.x = Math.PI / 2; halo.position.y = 0.25; scene.add(halo);\n",
   "new": "    // Effet lié au joueur (halo coloré / tempête)\n    if (effect !== 'none') {\n      const color = effect === 'kraken' ? 0x4fc3ff : effect === 'tempest' ? 0x9fd0ff : effect === 'royal' ? 0xffd45e : 0xe7b64a;\n      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 10, 40), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9 }));\n      halo.rotation.x = Math.PI / 2; halo.position.y = 0.25; scene.add(halo);\n"
  },
  {
   "old": "            <div className=\"social-stagewrap\">\n              <h4>Objets méta visibles en 3D (scène Three.js réelle)</h4>\n              <p className=\"meta-small\">Le tapis équipé colore la feutrine des tables 3D (salles Blackjack, Poker, Roulette et table de démonstration). L’émote s’affiche en bulle au-dessus du personnage et l’effet (or, royal, tempête) entoure le joueur.</p>\n              <Meta3DStage key={stageTick} felt={stageFelt} effect={stageEffect} emote={stageEmote} name={profile.name} />\n              <div className=\"social-row\">\n",
   "new": "            <div className=\"social-stagewrap\">\n              <h4>Objets méta visibles en 3D (scène Three.js réelle)</h4>\n              <p className=\"meta-small\">Le tapis équipé colore la feutrine des tables 3D (salles Blackjack, Poker, Roulette et table de démonstration). L’émote s’affiche en bulle au-dessus du personnage et l’effet (or, royal, tempête, Tempête du Kraken) entoure le joueur. En Phase 14, le tapis Nébuleuse, l’émote Comète (☄️) et l’effet Tempête du Kraken s’affichent aussi dans les salles Salon Astral et Taverne du Pirate quand ils sont équipés.</p>\n              <Meta3DStage key={stageTick} felt={stageFelt} effect={stageEffect} emote={stageEmote} name={profile.name} />\n              <div className=\"social-row\">\n"
  },
  {
   "old": "                  <option value=\"#0f5a38\">Vert classique</option><option value=\"#4a1224\">Bordeaux royal</option><option value=\"#10224a\">Bleu nuit</option><option value=\"#2a2214\">Or et noir</option>\n                  <option value=\"#0d3a66\">Tapis Océan</option><option value=\"#7a2c4a\">Tapis Crépuscule</option><option value=\"#1e1a52\">Tapis Galaxie</option><option value=\"#0f6a4a\">Tapis Émeraude</option>\n                </select></label>\n                <label>Émote <select value={stageEmote} onChange={(e) => setStageEmote(e.target.value)} aria-label=\"Émote 3D\">{['😀', '😂', '😮', '😎', '🤑', '👏', '🔥', '🍀'].map((e) => <option key={e} value={e}>{e}</option>)}</select></label>\n                <label>Effet <select value={stageEffect} onChange={(e) => setStageEffect(e.target.value)} aria-label=\"Effet 3D\"><option value=\"none\">Aucun</option><option value=\"gold\">Pluie d’or</option><option value=\"royal\">Éclat royal</option><option value=\"tempest\">Tempête</option></select></label>\n                <button type=\"button\" className=\"btn btn--gold btn--sm\" onClick={() => { s.react(stageEmote); setStageTick((t) => t + 1); }}>Tester en 3D</button>\n              </div>\n",
   "new": "                  <option value=\"#0f5a38\">Vert classique</option><option value=\"#4a1224\">Bordeaux royal</option><option value=\"#10224a\">Bleu nuit</option><option value=\"#2a2214\">Or et noir</option>\n                  <option value=\"#0d3a66\">Tapis Océan</option><option value=\"#7a2c4a\">Tapis Crépuscule</option><option value=\"#1e1a52\">Tapis Galaxie</option><option value=\"#0f6a4a\">Tapis Émeraude</option>\n                  <option value=\"#241a5e\">Tapis Nébuleuse (Saison 2)</option>\n                </select></label>\n                <label>Émote <select value={stageEmote} onChange={(e) => setStageEmote(e.target.value)} aria-label=\"Émote 3D\">{['😀', '😂', '😮', '😎', '🤑', '👏', '🔥', '🍀', '☄️'].map((e) => <option key={e} value={e}>{e}</option>)}</select></label>\n                <label>Effet <select value={stageEffect} onChange={(e) => setStageEffect(e.target.value)} aria-label=\"Effet 3D\"><option value=\"none\">Aucun</option><option value=\"gold\">Pluie d’or</option><option value=\"royal\">Éclat royal</option><option value=\"tempest\">Tempête</option><option value=\"kraken\">Tempête du Kraken (Saison 2)</option></select></label>\n                <button type=\"button\" className=\"btn btn--gold btn--sm\" onClick={() => { s.react(stageEmote); setStageTick((t) => t + 1); }}>Tester en 3D</button>\n              </div>\n"
  }
 ],
 "src/progression/__tests__/progression.test.ts": [
  {
   "old": "  });\n\n  it('au moins 20 succès variés, 5 missions quotidiennes et 4 hebdomadaires', () => {\n    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(20);\n    expect(DAILY_MISSIONS.length).toBe(5);\n    expect(WEEKLY_MISSIONS.length).toBe(4);\n    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);\n",
   "new": "  });\n\n  it('au moins 20 succès variés, 6 missions quotidiennes et 4 hebdomadaires', () => {\n    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(20);\n    expect(DAILY_MISSIONS.length).toBe(6);\n    expect(WEEKLY_MISSIONS.length).toBe(4);\n    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);\n"
  }
 ]
};
for (const [f, edits] of Object.entries(files)) {
  const p = `${root}/${f}`;
  let s = readFileSync(p, 'utf8');
  for (const e of edits) {
    if (!s.includes(e.old)) throw new Error(`Motif introuvable dans ${f} (${e.old.slice(0, 60)})`);
    s = s.replace(e.old, () => e.new);
  }
  writeFileSync(p, s);
}
console.log('Patch appliqué :', Object.keys(files).length, 'fichier(s)');
