import { readFileSync, writeFileSync } from 'node:fs';
const root = process.argv[2] || '.';
const files = {
 "src/progression/catalog.ts": [
  {
   "old": " */\n\nexport type GameKey = 'roulette' | 'blackjack' | 'baccarat' | 'craps' | 'poker' | 'slots' | 'arcade' | 'challenge' | 'other';\n\nexport const GAME_LABELS: Record<string, string> = {\n",
   "new": " */\n\nexport type GameKey = 'roulette' | 'blackjack' | 'baccarat' | 'craps' | 'poker' | 'slots' | 'arcade' | 'challenge' | 'astral-cascade' | 'astral-bonus' | 'other';\n\nexport const GAME_LABELS: Record<string, string> = {\n"
  },
  {
   "old": "  slots: 'Machines à sous', wheel: 'Roue de la fortune', highcard: 'Carte haute', sicbo: 'Sic Bo', keno: 'Keno',\n  lottery: 'Loterie', precision: 'Précision', challenge: 'Défi du jour', arcade: 'Arcade', other: 'Autres',\n};\n\n",
   "new": "  slots: 'Machines à sous', wheel: 'Roue de la fortune', highcard: 'Carte haute', sicbo: 'Sic Bo', keno: 'Keno',\n  lottery: 'Loterie', precision: 'Précision', challenge: 'Défi du jour', arcade: 'Arcade', other: 'Autres',\n  'astral-cascade': 'Cascade Astrale 243', 'astral-bonus': 'Tour de bonus Astral',\n};\n\n"
  },
  {
   "old": "  if (raw === 'roulette' || raw === 'blackjack' || raw === 'baccarat' || raw === 'craps' || raw === 'poker' || raw === 'slots') return raw;\n  if (raw === 'challenge') return 'challenge';\n  if (raw === 'wheel' || raw === 'highcard' || raw === 'sicbo' || raw === 'keno' || raw === 'lottery' || raw === 'precision') return 'arcade';\n  return 'other';\n",
   "new": "  if (raw === 'roulette' || raw === 'blackjack' || raw === 'baccarat' || raw === 'craps' || raw === 'poker' || raw === 'slots') return raw;\n  if (raw === 'challenge') return 'challenge';\n  if (raw === 'astral-cascade' || raw === 'astral-bonus') return raw;\n  if (raw === 'wheel' || raw === 'highcard' || raw === 'sicbo' || raw === 'keno' || raw === 'lottery' || raw === 'precision') return 'arcade';\n  return 'other';\n"
  },
  {
   "old": "  value: string;\n  emoji?: string;\n}\n\n",
   "new": "  value: string;\n  emoji?: string;\n  /** Objet exclusif de la Saison 2 : non achetable, obtenu en réclamant un palier. */\n  seasonOnly?: boolean;\n}\n\n"
  },
  {
   "old": "  { id: 'emote-party', label: 'Émotes fête', value: 'party', emotes: ['🥳', '🎉', '🎊', '🍾', '🎁'] },\n  { id: 'emote-royal', label: 'Émotes royales', value: 'royal', emotes: ['👑', '💎', '🏆', '♛', '✨'] },\n];\n\n",
   "new": "  { id: 'emote-party', label: 'Émotes fête', value: 'party', emotes: ['🥳', '🎉', '🎊', '🍾', '🎁'] },\n  { id: 'emote-royal', label: 'Émotes royales', value: 'royal', emotes: ['👑', '💎', '🏆', '♛', '✨'] },\n  { id: 'emote-comet', label: 'Émotes Comète', value: 'comet', emotes: ['☄️', '🌠', '✨', '🌌', '💫'] },\n];\n\n"
  },
  {
   "old": "  { id: 'victory-royal', label: 'Éclat royal', value: 'royal', description: 'Un halo royal autour de la table.' },\n  { id: 'victory-fireworks', label: 'Feux d’artifice', value: 'fireworks', description: 'Des feux d’artifice multicolores.' },\n];\n\n",
   "new": "  { id: 'victory-royal', label: 'Éclat royal', value: 'royal', description: 'Un halo royal autour de la table.' },\n  { id: 'victory-fireworks', label: 'Feux d’artifice', value: 'fireworks', description: 'Des feux d’artifice multicolores.' },\n  { id: 'effect-kraken', label: 'Tempête du Kraken', value: 'kraken', description: 'Éclairs et pluie tropicale autour de la table.' },\n];\n\n"
  },
  {
   "old": "  { id: 'table-night', label: 'Bleu nuit', value: 'night', felt: '#10224a', description: 'Un tapis bleu nuit étoilé.' },\n  { id: 'table-gold', label: 'Or et noir', value: 'gold', felt: '#2a2214', description: 'Un tapis noir et or.' },\n];\n\n",
   "new": "  { id: 'table-night', label: 'Bleu nuit', value: 'night', felt: '#10224a', description: 'Un tapis bleu nuit étoilé.' },\n  { id: 'table-gold', label: 'Or et noir', value: 'gold', felt: '#2a2214', description: 'Un tapis noir et or.' },\n  { id: 'table-nebula', label: 'Tapis Nébuleuse', value: 'nebula', felt: '#241a5e', description: 'Un tapis nébuleux constellé d’étoiles.' },\n];\n\n"
  },
  {
   "old": "  { id: 'emote-party', category: 'emote', name: 'Émotes fête', description: '5 émotes festives pour le chat.', price: 250, value: 'party', emoji: '🥳' },\n  { id: 'emote-royal', category: 'emote', name: 'Émotes royales', description: '5 émotes royales pour le chat.', price: 400, value: 'royal', emoji: '👑' },\n  // Animations de victoire\n  { id: 'victory-gold', category: 'victory', name: 'Pluie d’or', description: 'Une pluie de pièces à chaque gain.', price: 500, value: 'gold', emoji: '🪙' },\n  { id: 'victory-royal', category: 'victory', name: 'Éclat royal', description: 'Un halo royal autour de la table.', price: 800, value: 'royal', emoji: '✨' },\n  { id: 'victory-fireworks', category: 'victory', name: 'Feux d’artifice', description: 'Des feux d’artifice multicolores.', price: 1000, value: 'fireworks', emoji: '🎆' },\n  // Tapis de table\n  { id: 'table-classic', category: 'table', name: 'Vert classique', description: 'Le tapis vert d’origine.', price: 0, value: 'classic' },\n",
   "new": "  { id: 'emote-party', category: 'emote', name: 'Émotes fête', description: '5 émotes festives pour le chat.', price: 250, value: 'party', emoji: '🥳' },\n  { id: 'emote-royal', category: 'emote', name: 'Émotes royales', description: '5 émotes royales pour le chat.', price: 400, value: 'royal', emoji: '👑' },\n  { id: 'emote-comet', category: 'emote', name: 'Émotes Comète', description: '5 émotes astrales, récompense de la Saison 2.', price: 0, value: 'comet', emoji: '☄️', seasonOnly: true },\n  // Animations de victoire\n  { id: 'victory-gold', category: 'victory', name: 'Pluie d’or', description: 'Une pluie de pièces à chaque gain.', price: 500, value: 'gold', emoji: '🪙' },\n  { id: 'victory-royal', category: 'victory', name: 'Éclat royal', description: 'Un halo royal autour de la table.', price: 800, value: 'royal', emoji: '✨' },\n  { id: 'victory-fireworks', category: 'victory', name: 'Feux d’artifice', description: 'Des feux d’artifice multicolores.', price: 1000, value: 'fireworks', emoji: '🎆' },\n  { id: 'effect-kraken', category: 'victory', name: 'Tempête du Kraken', description: 'Éclairs et pluie tropicale, récompense de la Saison 2.', price: 0, value: 'kraken', emoji: '🌩️', seasonOnly: true },\n  // Tapis de table\n  { id: 'table-classic', category: 'table', name: 'Vert classique', description: 'Le tapis vert d’origine.', price: 0, value: 'classic' },\n"
  },
  {
   "old": "  { id: 'table-night', category: 'table', name: 'Bleu nuit', description: 'Un tapis bleu nuit.', price: 450, value: 'night' },\n  { id: 'table-gold', category: 'table', name: 'Or et noir', description: 'Un tapis noir et or.', price: 800, value: 'gold' },\n];\n\n",
   "new": "  { id: 'table-night', category: 'table', name: 'Bleu nuit', description: 'Un tapis bleu nuit.', price: 450, value: 'night' },\n  { id: 'table-gold', category: 'table', name: 'Or et noir', description: 'Un tapis noir et or.', price: 800, value: 'gold' },\n  { id: 'table-nebula', category: 'table', name: 'Tapis Nébuleuse', description: 'Un tapis constellé, récompense de la Saison 2.', price: 0, value: 'nebula', seasonOnly: true },\n];\n\n"
  },
  {
   "old": "}\n\n/** Objets gratuits possédés au départ. */\nexport const STARTER_ITEMS = SHOP_ITEMS.filter((i) => i.price === 0).map((i) => i.id).concat(['emote-default']);\n\nexport interface Equipped {\n",
   "new": "}\n\n/** Objets gratuits possédés au départ (hors récompenses exclusives de saison). */\nexport const STARTER_ITEMS = SHOP_ITEMS.filter((i) => i.price === 0 && !i.seasonOnly).map((i) => i.id).concat(['emote-default']);\n\nexport interface Equipped {\n"
  },
  {
   "old": "  { id: 'ach-sng-win', name: 'Roi du tournoi', description: 'Remporter un Sit & Go.', icon: '🥇', xp: 120, reward: 300, progress: (c) => p(c.sngWins, 1) },\n  { id: 'ach-collector', name: 'Collectionneur', description: 'Posséder 8 objets cosmétiques.', icon: '🎁', xp: 80, progress: (c) => p(c.owned, 8) },\n];\n\n",
   "new": "  { id: 'ach-sng-win', name: 'Roi du tournoi', description: 'Remporter un Sit & Go.', icon: '🥇', xp: 120, reward: 300, progress: (c) => p(c.sngWins, 1) },\n  { id: 'ach-collector', name: 'Collectionneur', description: 'Posséder 8 objets cosmétiques.', icon: '🎁', xp: 80, progress: (c) => p(c.owned, 8) },\n  { id: 'ach-astral-cascade-win', name: 'Pluie d’étoiles', description: 'Gagner un tour à Cascade Astrale 243.', icon: '🪐', xp: 60, reward: 120, progress: (c) => p(c.games['astral-cascade']?.wins ?? 0, 1) },\n  { id: 'ach-astral-cascade-5', name: 'Cascade cosmique', description: 'Jouer 5 tours à Cascade Astrale 243.', icon: '🌠', xp: 70, progress: (c) => p(c.games['astral-cascade']?.played ?? 0, 5) },\n  { id: 'ach-astral-wheel-3', name: 'Roue des astres', description: 'Jouer 3 tours au Tour de bonus Astral.', icon: '🎡', xp: 60, reward: 100, progress: (c) => p(c.games['astral-bonus']?.played ?? 0, 3) },\n  { id: 'ach-astral-regular', name: 'Habitué du Salon Astral', description: 'Jouer 10 tours à Cascade Astrale 243 ou au Tour de bonus Astral.', icon: '🌌', xp: 90, reward: 150, progress: (c) => p((c.games['astral-cascade']?.played ?? 0) + (c.games['astral-bonus']?.played ?? 0), 10) },\n];\n\n"
  },
  {
   "old": "\n// ------------------------------------------------------------------ MISSIONS\nexport type MissionMetric = 'games' | 'wins' | 'netWin' | 'slotsSpins' | 'staked' | 'distinctGames' | 'playedDays';\nexport interface MissionDef {\n  id: string;\n",
   "new": "\n// ------------------------------------------------------------------ MISSIONS\nexport type MissionMetric = 'games' | 'wins' | 'netWin' | 'slotsSpins' | 'astralPlays' | 'staked' | 'distinctGames' | 'playedDays';\nexport interface MissionDef {\n  id: string;\n"
  },
  {
   "old": "  { id: 'd-new-game', kind: 'daily', name: 'Nouveau jeu', description: 'Essayer 2 jeux différents aujourd’hui.', metric: 'distinctGames', target: 2, reward: 180, xp: 35, icon: '🧭' },\n  { id: 'd-slots-10', kind: 'daily', name: 'Tours de rouleaux', description: 'Lancer 10 tours de machine à sous.', metric: 'slotsSpins', target: 10, reward: 120, xp: 25, icon: '🎰' },\n];\n\n",
   "new": "  { id: 'd-new-game', kind: 'daily', name: 'Nouveau jeu', description: 'Essayer 2 jeux différents aujourd’hui.', metric: 'distinctGames', target: 2, reward: 180, xp: 35, icon: '🧭' },\n  { id: 'd-slots-10', kind: 'daily', name: 'Tours de rouleaux', description: 'Lancer 10 tours de machine à sous.', metric: 'slotsSpins', target: 10, reward: 120, xp: 25, icon: '🎰' },\n  { id: 'd-astral-3', kind: 'daily', name: 'Croisière astrale', description: 'Jouer 3 tours à Cascade Astrale 243 ou au Tour de bonus Astral.', metric: 'astralPlays', target: 3, reward: 180, xp: 35, icon: '🌌' },\n];\n\n"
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
