import { readFileSync, writeFileSync } from 'node:fs';
const root = process.argv[2] || '.';
const files = {
 "server/src/progression.js": [
  {
   "old": "  ['victory-gold', 'victory', 'gold', 500], ['victory-royal', 'victory', 'royal', 800], ['victory-fireworks', 'victory', 'fireworks', 1000],\n  ['table-classic', 'table', 'classic', 0], ['table-bordeaux', 'table', 'bordeaux', 450], ['table-night', 'table', 'night', 450], ['table-gold', 'table', 'gold', 800],\n].map(([id, category, value, price]) => ({ id, category, value, price }));\n\nexport const CATEGORY_SLOT = { avatar: 'avatar', color: 'color', frame: 'frame', title: 'title', emote: 'emote', victory: 'victory', table: 'table' };\nexport const STARTER_ITEMS = [...SHOP_ITEMS.filter((i) => i.price === 0).map((i) => i.id), 'emote-default'];\nexport const TITLES = [\n  { id: 'title-new', label: 'Nouveau venu' }, { id: 'title-regular', label: 'Habitué du hall' }, { id: 'title-roulette', label: 'Roi de la Roulette' },\n",
   "new": "  ['victory-gold', 'victory', 'gold', 500], ['victory-royal', 'victory', 'royal', 800], ['victory-fireworks', 'victory', 'fireworks', 1000],\n  ['table-classic', 'table', 'classic', 0], ['table-bordeaux', 'table', 'bordeaux', 450], ['table-night', 'table', 'night', 450], ['table-gold', 'table', 'gold', 800],\n].map(([id, category, value, price]) => ({ id, category, value, price })).concat([\n  // Phase 14 : cosmétiques exclusifs de la Saison 2 (obtenus par palier, non achetables).\n  { id: 'emote-comet', category: 'emote', value: 'comet', price: 0, seasonOnly: true },\n  { id: 'effect-kraken', category: 'victory', value: 'kraken', price: 0, seasonOnly: true },\n  { id: 'table-nebula', category: 'table', value: 'nebula', price: 0, seasonOnly: true },\n]);\n\nexport const CATEGORY_SLOT = { avatar: 'avatar', color: 'color', frame: 'frame', title: 'title', emote: 'emote', victory: 'victory', table: 'table' };\nexport const STARTER_ITEMS = [...SHOP_ITEMS.filter((i) => i.price === 0 && !i.seasonOnly).map((i) => i.id), 'emote-default'];\nexport const TITLES = [\n  { id: 'title-new', label: 'Nouveau venu' }, { id: 'title-regular', label: 'Habitué du hall' }, { id: 'title-roulette', label: 'Roi de la Roulette' },\n"
  },
  {
   "old": "  ['ach-shop-first', 'Client de la boutique', '🛍️', 40, 0, 'purchases', 1], ['ach-sng-win', 'Roi du tournoi', '🥇', 120, 300, 'sngWins', 1],\n  ['ach-collector', 'Collectionneur', '🎁', 80, 0, 'owned', 8],\n];\nexport const ACHIEVEMENTS = ACH_RAW.map(([id, name, icon, xp, reward, metric, target, game]) => ({ id, name, icon, xp, reward, metric, target, game: game ?? null }));\n",
   "new": "  ['ach-shop-first', 'Client de la boutique', '🛍️', 40, 0, 'purchases', 1], ['ach-sng-win', 'Roi du tournoi', '🥇', 120, 300, 'sngWins', 1],\n  ['ach-collector', 'Collectionneur', '🎁', 80, 0, 'owned', 8],\n  ['ach-astral-cascade-win', 'Pluie d’étoiles', '🪐', 60, 120, 'gameWins', 1, 'astral-cascade'],\n  ['ach-astral-cascade-5', 'Cascade cosmique', '🌠', 70, 0, 'gamePlayed', 5, 'astral-cascade'],\n  ['ach-astral-wheel-3', 'Roue des astres', '🎡', 60, 100, 'gamePlayed', 3, 'astral-bonus'],\n  ['ach-astral-regular', 'Habitué du Salon Astral', '🌌', 90, 150, 'astralPlays', 10],\n];\nexport const ACHIEVEMENTS = ACH_RAW.map(([id, name, icon, xp, reward, metric, target, game]) => ({ id, name, icon, xp, reward, metric, target, game: game ?? null }));\n"
  },
  {
   "old": "  { id: 'd-new-game', kind: 'daily', name: 'Nouveau jeu', metric: 'distinctGames', target: 2, reward: 180, xp: 35 },\n  { id: 'd-slots-10', kind: 'daily', name: 'Tours de rouleaux', metric: 'slotsSpins', target: 10, reward: 120, xp: 25 },\n];\nexport const WEEKLY_MISSIONS = [\n",
   "new": "  { id: 'd-new-game', kind: 'daily', name: 'Nouveau jeu', metric: 'distinctGames', target: 2, reward: 180, xp: 35 },\n  { id: 'd-slots-10', kind: 'daily', name: 'Tours de rouleaux', metric: 'slotsSpins', target: 10, reward: 120, xp: 25 },\n  { id: 'd-astral-3', kind: 'daily', name: 'Croisière astrale', metric: 'astralPlays', target: 3, reward: 180, xp: 35 },\n];\nexport const WEEKLY_MISSIONS = [\n"
  },
  {
   "old": "    case 'gameWins': return s.games[ach.game]?.wins ?? 0;\n    case 'gamePlayed': return s.games[ach.game]?.played ?? 0;\n    case 'gamesSeen': return prog.gamesSeen.length;\n    case 'maxBet': return s.maxBet;\n",
   "new": "    case 'gameWins': return s.games[ach.game]?.wins ?? 0;\n    case 'gamePlayed': return s.games[ach.game]?.played ?? 0;\n    case 'astralPlays': return (s.games['astral-cascade']?.played ?? 0) + (s.games['astral-bonus']?.played ?? 0);\n    case 'gamesSeen': return prog.gamesSeen.length;\n    case 'maxBet': return s.maxBet;\n"
  },
  {
   "old": "    bump(map, 'staked', bet);\n    if (game === 'slots') bump(map, 'slotsSpins', 1);\n  }\n  if (!prog.counters.dailyGames.includes(game)) prog.counters.dailyGames.push(game);\n",
   "new": "    bump(map, 'staked', bet);\n    if (game === 'slots') bump(map, 'slotsSpins', 1);\n    if (game === 'astral-cascade' || game === 'astral-bonus') bump(map, 'astralPlays', 1);\n  }\n  if (!prog.counters.dailyGames.includes(game)) prog.counters.dailyGames.push(game);\n"
  },
  {
   "old": "  if (!item) return { ok: false, error: 'Objet introuvable.' };\n  if (item.category === 'title' && titleDef(item.value)?.unlock) return { ok: false, error: 'Ce titre se débloque par niveau ou succès.' };\n  if (ownsItem(prog, itemId)) return { ok: false, error: 'Objet déjà possédé.' };\n  if (user.balance < item.price) return { ok: false, error: 'Solde insuffisant.' };\n",
   "new": "  if (!item) return { ok: false, error: 'Objet introuvable.' };\n  if (item.category === 'title' && titleDef(item.value)?.unlock) return { ok: false, error: 'Ce titre se débloque par niveau ou succès.' };\n  if (item.seasonOnly) return { ok: false, error: 'Objet exclusif à la Saison 2 (récompense de palier).' };\n  if (ownsItem(prog, itemId)) return { ok: false, error: 'Objet déjà possédé.' };\n  if (user.balance < item.price) return { ok: false, error: 'Solde insuffisant.' };\n"
  },
  {
   "old": "      user.avatar = e.avatar;\n    }\n    if (typeof e.victory === 'string' && (e.victory === '' || mirrorInv.includes(`victory-${e.victory}`))) next.victory = e.victory;\n    if (typeof e.table === 'string' && (e.table === 'classic' || e.table === 'table-classic' || mirrorInv.includes(`table-${e.table}`))) next.table = e.table === 'table-classic' ? 'classic' : e.table;\n    prog.equipped = next;\n",
   "new": "      user.avatar = e.avatar;\n    }\n    if (typeof e.victory === 'string' && (e.victory === '' || mirrorInv.includes(`victory-${e.victory}`) || mirrorInv.includes(`effect-${e.victory}`))) next.victory = e.victory;\n    if (typeof e.table === 'string' && (e.table === 'classic' || e.table === 'table-classic' || mirrorInv.includes(`table-${e.table}`))) next.table = e.table === 'table-classic' ? 'classic' : e.table;\n    prog.equipped = next;\n"
  }
 ],
 "server/src/meta.js": [
  {
   "old": "export const PASS_PREMIUM_PRICE = 1500;\nexport const JACKPOT_HOURS_BONUS = 80;\nexport const ALBUM_OWNED_CAP = 24;\nexport const CRAFT_COST = 40;\nexport const SEASON_DISCOUNT_PCT = 20;\n",
   "new": "export const PASS_PREMIUM_PRICE = 1500;\nexport const JACKPOT_HOURS_BONUS = 80;\nexport const ALBUM_OWNED_CAP = 26;\nexport const CRAFT_COST = 40;\nexport const SEASON_DISCOUNT_PCT = 20;\n"
  },
  {
   "old": "\nexport const ALBUM_COMMON = ['card-ace-spades', 'card-ace-hearts', 'card-ace-diamonds', 'card-ace-clubs', 'card-dice', 'card-chip', 'card-cherry', 'card-bell', 'card-fox', 'card-clover'];\nexport const ALBUM_RARE = ['card-seven', 'card-crown', 'card-diamond', 'card-phoenix', 'card-sphinx', 'card-wheel', 'card-pirate'];\nconst ALBUM_EPIC = ['card-dragon', 'card-galaxy', 'card-bingo', 'card-tiger', 'card-mermaid'];\nconst ALBUM_LEGENDARY = ['card-joker', 'card-royal-flush'];\nexport const ALBUM_CARDS = [...ALBUM_COMMON, ...ALBUM_RARE, ...ALBUM_EPIC, ...ALBUM_LEGENDARY];\nexport const ALBUM_TOTAL = ALBUM_CARDS.length;\nconst ALBUM_WEIGHTS = { common: 60, rare: 25, epic: 12, legendary: 3 };\n",
   "new": "\nexport const ALBUM_COMMON = ['card-ace-spades', 'card-ace-hearts', 'card-ace-diamonds', 'card-ace-clubs', 'card-dice', 'card-chip', 'card-cherry', 'card-bell', 'card-fox', 'card-clover'];\nexport const ALBUM_RARE = ['card-seven', 'card-crown', 'card-diamond', 'card-phoenix', 'card-sphinx', 'card-wheel', 'card-pirate', 'card-kraken-coin'];\nconst ALBUM_EPIC = ['card-dragon', 'card-galaxy', 'card-bingo', 'card-tiger', 'card-mermaid', 'card-nebula-comet'];\nconst ALBUM_LEGENDARY = ['card-joker', 'card-royal-flush'];\nexport const ALBUM_CARDS = [...ALBUM_COMMON, ...ALBUM_RARE, ...ALBUM_EPIC, ...ALBUM_LEGENDARY];\nexport const ALBUM_RARE_IDS = ALBUM_RARE;\nexport const ALBUM_EPIC_IDS = ALBUM_EPIC;\nexport const ALBUM_TOTAL = ALBUM_CARDS.length;\nconst ALBUM_WEIGHTS = { common: 60, rare: 25, epic: 12, legendary: 3 };\n"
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
