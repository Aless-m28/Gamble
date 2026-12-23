/**
 * Progression serveur (Phase 6) : profil, XP, succès, missions, récompense
 * quotidienne, filet de sécurité, boutique cosmétique, classements, synchro
 * hors ligne idempotente. Miroir des définitions du client (src/progression/catalog.ts).
 * Le serveur fait autorité pour tout ce qui est gagné ou acheté en ligne.
 */
import crypto from 'node:crypto';

export const START_BALANCE = 10000;
export const OFFLINE_SYNC_CAP = 20000;
/** Plafond du solde solo relié au compte lors de la première liaison. */
export const SOLO_LINK_MAX = 1000000;
export const SAFETY_NET_THRESHOLD = 100;
export const SAFETY_NET_CREDIT = 200;
export const LOGIN_BONUS = 50;
export const AVATARS = ['fox', 'wolf', 'owl', 'tiger', 'panda', 'falcon', 'shark', 'viper', 'dragon', 'unicorn', 'lion', 'panther', 'cobra', 'phoenix'];
export const FREE_AVATARS = ['fox', 'wolf', 'owl', 'tiger', 'panda', 'falcon', 'shark', 'viper'];
export const PSEUDO_RE = /^[\p{L}\p{N} _.-]{2,16}$/u;

export function xpForLevel(level) { const n = Math.max(1, Math.floor(level)); return 50 * (n - 1) * n; }
export function levelFromXp(xp) { let l = 1; while (l < 100 && xp >= xpForLevel(l + 1)) l += 1; return l; }
export function xpForGame(bet, net) {
  const base = 8;
  const stakeXp = Math.min(20, Math.floor(Math.max(0, bet) / 25));
  const winXp = net > 0 ? Math.min(60, 10 + Math.floor(net / 20)) : 4;
  return base + stakeXp + winXp;
}

export function dayKey(at = Date.now()) {
  const d = new Date(at);
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`;
}
export function weekKey(at = Date.now()) {
  const d = new Date(at);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d.getTime());
}
export function isNextDay(a, b) {
  const pa = String(a).split('-').map(Number); const pb = String(b).split('-').map(Number);
  if (pa.length !== 3 || pb.length !== 3 || ![pa[0], pa[1], pa[2], pb[0], pb[1], pb[2]].every(Number.isFinite)) return false;
  return Math.round((new Date(pb[0], pb[1] - 1, pb[2]).getTime() - new Date(pa[0], pa[1] - 1, pa[2]).getTime()) / 86400000) === 1;
}

export const DAILY_REWARDS = [
  { rc: 100, xp: 20 }, { rc: 150, xp: 25 }, { rc: 200, xp: 30 }, { rc: 300, xp: 40 }, { rc: 400, xp: 50 }, { rc: 500, xp: 60 }, { rc: 1000, xp: 100 },
];
export function dailyRewardForStreak(streakDay) {
  const day = ((Math.max(1, streakDay) - 1) % 7) + 1;
  const r = DAILY_REWARDS[day - 1] ?? { rc: 100, xp: 20 };
  return { rc: r.rc, xp: r.xp, day };
}

// ------------------------------------------------------------------ CATALOGUE (miroir)
export const SHOP_ITEMS = [
  ['avatar-dragon', 'avatar', 'dragon', 1500], ['avatar-unicorn', 'avatar', 'unicorn', 1200], ['avatar-lion', 'avatar', 'lion', 900],
  ['avatar-panther', 'avatar', 'panther', 800], ['avatar-cobra', 'avatar', 'cobra', 800], ['avatar-phoenix', 'avatar', 'phoenix', 2000],
  ['color-gold', 'color', '#e7b64a', 0], ['color-emerald', 'color', '#39c98a', 400], ['color-sapphire', 'color', '#5b9dff', 500],
  ['color-ruby', 'color', '#ef5a6f', 500], ['color-violet', 'color', '#a78bfa', 600], ['color-rose', 'color', '#ff8fb8', 400], ['color-cyan', 'color', '#3fd8d8', 500],
  ['frame-classic', 'frame', 'classic', 0], ['frame-gold', 'frame', 'gold', 600], ['frame-neon', 'frame', 'neon', 800], ['frame-royal', 'frame', 'royal', 1200], ['frame-floral', 'frame', 'floral', 900],
  ['title-new', 'title', 'title-new', 0], ['title-regular', 'title', 'title-regular', 300], ['title-roulette', 'title', 'title-roulette', 700], ['title-blackjack', 'title', 'title-blackjack', 700],
  ['title-poker', 'title', 'title-poker', 900], ['title-slots', 'title', 'title-slots', 800], ['title-hall', 'title', 'title-hall', 1500],
  ['emote-party', 'emote', 'party', 250], ['emote-royal', 'emote', 'royal', 400],
  ['victory-gold', 'victory', 'gold', 500], ['victory-royal', 'victory', 'royal', 800], ['victory-fireworks', 'victory', 'fireworks', 1000],
  ['table-classic', 'table', 'classic', 0], ['table-bordeaux', 'table', 'bordeaux', 450], ['table-night', 'table', 'night', 450], ['table-gold', 'table', 'gold', 800],
].map(([id, category, value, price]) => ({ id, category, value, price })).concat([
  // Phase 14 : cosmétiques exclusifs de la Saison 2 (obtenus par palier, non achetables).
  { id: 'emote-comet', category: 'emote', value: 'comet', price: 0, seasonOnly: true },
  { id: 'effect-kraken', category: 'victory', value: 'kraken', price: 0, seasonOnly: true },
  { id: 'table-nebula', category: 'table', value: 'nebula', price: 0, seasonOnly: true },
  // Phase 21 : cosmétiques de la Saison 2 « Devenir une légende » (récompenses de carrière).
  { id: 'frame-legende', category: 'frame', value: 'legend', price: 0, seasonOnly: true },
  { id: 'emote-legende', category: 'emote', value: 'legend', price: 0, seasonOnly: true },
]);

export const CATEGORY_SLOT = { avatar: 'avatar', color: 'color', frame: 'frame', title: 'title', emote: 'emote', victory: 'victory', table: 'table' };
export const STARTER_ITEMS = [...SHOP_ITEMS.filter((i) => i.price === 0 && !i.seasonOnly).map((i) => i.id), 'emote-default'];
export const TITLES = [
  { id: 'title-new', label: 'Nouveau venu' }, { id: 'title-regular', label: 'Habitué du hall' }, { id: 'title-roulette', label: 'Roi de la Roulette' },
  { id: 'title-blackjack', label: 'As du Blackjack' }, { id: 'title-poker', label: 'Requin du Poker' }, { id: 'title-slots', label: 'Chasseur de Jackpot' },
  { id: 'title-hall', label: 'Légende du Hall' },
  { id: 'title-croupier', label: 'Croupier en herbe', unlock: { kind: 'level', level: 5 } },
  { id: 'title-maitre', label: 'Maître des tables', unlock: { kind: 'level', level: 10 } },
  { id: 'title-icone', label: 'Icône du casino', unlock: { kind: 'level', level: 20 } },
  { id: 'title-millionnaire', label: 'Millionnaire virtuel', unlock: { kind: 'achievement', id: 'ach-wealth-25000' } },
  { id: 'title-jackpot', label: 'Élu du Jackpot', unlock: { kind: 'achievement', id: 'ach-jackpot' } },
  { id: 'title-legende', label: 'Légende du Royale', unlock: { kind: 'achievement', id: 'ach-career-legende' } },
];

export function shopItem(id) {
  const found = SHOP_ITEMS.find((i) => i.id === id);
  if (found) return found;
  const t = TITLES.find((x) => x.id === id && x.unlock);
  if (!t) return undefined;
  return { id: t.id, category: 'title', name: t.label, price: 0, value: t.id, description: 'Titre débloqué par niveau ou succès.' };
}
export function titleDef(id) { return TITLES.find((t) => t.id === id); }
export function titleLabel(id) { return titleDef(id)?.label ?? 'Nouveau venu'; }
export function titlesUnlockedBy(level, achievements) {
  const out = [];
  for (const t of TITLES) {
    if (!t.unlock) continue;
    if (t.unlock.kind === 'level' && level >= t.unlock.level) out.push(t.id);
    if (t.unlock.kind === 'achievement' && achievements[t.unlock.id]) out.push(t.id);
  }
  return out;
}

// Succès : [id, nom, icône, xp, reward, metric, target, game?]
const ACH_RAW = [
  ['ach-first-game', 'Première partie', '🎲', 30, 100, 'played', 1], ['ach-first-win', 'Première victoire', '🏅', 40, 0, 'wins', 1],
  ['ach-win-1000', 'Gros gain', '💰', 60, 100, 'bestWin', 1000], ['ach-win-5000', 'Gain exceptionnel', '💎', 120, 300, 'bestWin', 5000],
  ['ach-jackpot', 'Jackpot !', '🎰', 100, 250, 'jackpots', 1], ['ach-games-10', 'Dix parties', '🎯', 40, 0, 'played', 10],
  ['ach-games-50', 'Cinquantaine', '🎖️', 90, 150, 'played', 50], ['ach-games-100', 'Centurion', '🏆', 180, 400, 'played', 100],
  ['ach-level-5', 'Niveau 5', '⭐', 50, 150, 'level', 5], ['ach-level-10', 'Niveau 10', '🌟', 100, 300, 'level', 10], ['ach-level-20', 'Niveau 20', '👑', 200, 800, 'level', 20],
  ['ach-poker-win', 'As du tapis vert', '♠️', 60, 100, 'gameWins', 1, 'poker'], ['ach-roulette-lucky', 'Roulette chanceuse', '🔴', 70, 150, 'gameWins', 5, 'roulette'],
  ['ach-blackjack-win', 'Vingt-et-un', '🃏', 50, 0, 'gameWins', 1, 'blackjack'], ['ach-baccarat-win', 'Chance du baccara', '♦️', 50, 0, 'gameWins', 1, 'baccarat'],
  ['ach-craps-win', 'Lanceur de dés', '🎲', 50, 0, 'gameWins', 1, 'craps'], ['ach-slots-25', 'Accro aux rouleaux', '🍒', 60, 0, 'gamePlayed', 25, 'slots'],
  ['ach-explorer', 'Explorateur', '🧭', 80, 100, 'gamesSeen', 5], ['ach-high-roller', 'Gros joueur', '💵', 70, 0, 'maxBet', 500],
  ['ach-wealth-25000', 'Fortune', '🪙', 150, 500, 'balance', 25000], ['ach-streak-5', 'Série de 5', '🔥', 100, 200, 'bestStreak', 5],
  ['ach-daily-7', 'Fidèle', '📅', 100, 300, 'dailyStreak', 7], ['ach-missions-10', 'Chasseur de missions', '📜', 80, 0, 'missionsClaimed', 10],
  ['ach-shop-first', 'Client de la boutique', '🛍️', 40, 0, 'purchases', 1], ['ach-sng-win', 'Roi du tournoi', '🥇', 120, 300, 'sngWins', 1],
  ['ach-collector', 'Collectionneur', '🎁', 80, 0, 'owned', 8],
  ['ach-astral-cascade-win', 'Pluie d’étoiles', '🪐', 60, 120, 'gameWins', 1, 'astral-cascade'],
  ['ach-astral-cascade-5', 'Cascade cosmique', '🌠', 70, 0, 'gamePlayed', 5, 'astral-cascade'],
  ['ach-astral-wheel-3', 'Roue des astres', '🎡', 60, 100, 'gamePlayed', 3, 'astral-bonus'],
  ['ach-astral-regular', 'Habitué du Salon Astral', '🌌', 90, 150, 'astralPlays', 10],
  ['ach-career-first', 'Premier chapitre', '📖', 50, 100, 'played', 1], ['ach-career-3', 'Sur la voie de l’habitué', '🎬', 80, 150, 'played', 3],
  ['ach-career-habituel', 'Habitué du Royale', '🏅', 180, 500, 'played', 10], ['ach-career-replay', 'Deuxième séance', '🔁', 50, 100, 'played', 1],
  ['ach-prestige-enter', 'Les portes dorées', '🚪', 60, 150, 'played', 1], ['ach-prestige-roulette', 'Premiers pas au Prestige', '🎩', 80, 200, 'played', 3],
  ['ach-prestige-highroller', 'Gros miseur du Prestige', '💎', 100, 250, 'maxBet', 500], ['ach-prestige-regular', 'Habitué du Prestige', '👑', 120, 300, 'played', 10],
  // Phase 21 — baccara, craps, saison 2 et Ligue hebdomadaire.
  ['ach-baccarat-punto', 'Punto Banco', '🃏', 90, 200, 'gameWins', 10, 'baccarat'],
  ['ach-baccarat-banquier', 'La banque gagne', '🏦', 100, 250, 'gameWins', 5, 'baccarat'],
  ['ach-baccarat-naturel', 'Neuf naturel', '9️⃣', 80, 200, 'gameWins', 1, 'baccarat'],
  ['ach-craps-point', 'Point fait', '🎲', 90, 200, 'gameWins', 5, 'craps'],
  ['ach-craps-gagnant', 'Beau tapis au craps', '💵', 100, 250, 'gameWins', 7, 'craps'],
  ['ach-career-legende', 'Devenir une légende', '🏆', 250, 1000, 'played', 20],
  ['ach-league-first', 'Premier tour de piste', '🏁', 60, 100, 'played', 1],
  ['ach-league-300', 'Semaine dorée', '🌟', 120, 300, 'played', 1],
  ['ach-league-palier', 'Marche du podium', '🏅', 100, 250, 'played', 1],
  // Phase 23 — salle des machines refondue, 4 nouvelles machines et jackpot commun.
  ['ach-p23-slots-50', 'Habitué des rouleaux', '🎰', 80, 150, 'gamePlayed', 50, 'slots'],
  ['ach-p23-slots-150', 'Roi de la salle des machines', '🎡', 140, 300, 'gamePlayed', 150, 'slots'],
  ['ach-p23-slots-wins-10', 'Dix gains sur les rouleaux', '🍒', 70, 120, 'gameWins', 10, 'slots'],
  ['ach-p23-slot-best-500', 'Gain royal sur les rouleaux', '💰', 90, 180, 'gameBestWin', 500, 'slots'],
  ['ach-p23-jackpot-2', 'Double jackpot', '🏆', 120, 250, 'jackpots', 2],
  ['ach-p23-jackpot-5', 'Légende du jackpot', '👑', 180, 500, 'jackpots', 5],
  // Phase 24 — Roue de la Fortune, fréquentation et gens du casino.
  ['ach-p24-wheel-first', 'Premier tour de roue', '🎡', 50, 100, 'gamePlayed', 1, 'fortune-wheel'],
  ['ach-p24-wheel-10', 'Adepte de la roue', '🎠', 80, 150, 'gamePlayed', 10, 'fortune-wheel'],
  ['ach-p24-wheel-50', 'Maître de la roue', '🏵️', 150, 350, 'gamePlayed', 50, 'fortune-wheel'],
  ['ach-p24-wheel-wins-5', 'Cinq gains sur la roue', '💫', 90, 180, 'gameWins', 5, 'fortune-wheel'],
  ['ach-p24-wheel-x5', 'Le multiplicateur ×5', '✨', 120, 250, 'wheelBestMultiplier', 5],
  ['ach-p24-wheel-net-500', 'Banque de la roue', '💰', 140, 300, 'wheelNetWon', 500],
  ['ach-p24-casino-100', 'Pilier du Royale', '🏛️', 120, 250, 'casinoVisits', 100],
  ['ach-p24-rooms-8', 'Tour du propriétaire', '🗺️', 100, 200, 'distinctRooms', 8],
  // Phase 25 — Le Cabaret d'Or, le Keno et le Sic Bo.
  ['ach-p25-cabaret-first', 'Premier rideau', '🎭', 60, 120, 'cabaretShows', 1],
  ['ach-p25-cabaret-5', 'Habitué du Cabaret', '🎪', 120, 250, 'cabaretShows', 5],
  ['ach-p25-keno-first', 'Premier ticket Keno', '🔢', 50, 100, 'gamePlayed', 1, 'keno'],
  ['ach-p25-keno-10', 'Adepte du Keno', '🧮', 90, 180, 'gamePlayed', 10, 'keno'],
  ['ach-p25-keno-hits-5', 'Cinq numéros', '🎯', 130, 280, 'kenoBestHits', 5],
  ['ach-p25-sicbo-first', 'Premier lancer Sic Bo', '🎲', 50, 100, 'gamePlayed', 1, 'sicbo'],
  ['ach-p25-sicbo-10', 'Adepte du Sic Bo', '🎲', 90, 180, 'gamePlayed', 10, 'sicbo'],
  ['ach-p25-sicbo-wins-5', 'Cinq lancers gagnants', '🍀', 130, 280, 'gameWins', 5, 'sicbo'],
  // Phase 26 — Le Grand Tournoi, le rang et le Belvédère.
  ['ach-p26-tournoi-first', 'Premier Grand Tournoi', '🏟️', 60, 120, 'grandTournoisPlayed', 1],
  ['ach-p26-tournoi-podium', 'Podium du jour', '🏅', 100, 220, 'grandTournoiTop5', 1],
  ['ach-p26-tournoi-win', 'Roi du Grand Tournoi', '👑', 160, 400, 'grandTournoiWins', 1],
  ['ach-p26-rank-5', 'Étoile montante', '🌟', 80, 150, 'playerRank', 5],
  ['ach-p26-rank-10', 'As du tapis', '🏅', 140, 300, 'playerRank', 10],
  ['ach-p26-belvedere-first', 'Vue sur la ville', '🌃', 70, 150, 'belvedereVisits', 1],
  ['ach-p26-decor-buy', 'Décorateur du Royale', '🛍️', 60, 120, 'decorationsOwned', 1],
  ['ach-p26-decor-apply', 'Une salle à soi', '🖼️', 80, 150, 'decorationsApplied', 1],
  // Phase 34 — Le Studio, Grand Quiz du Royal, Blackjack Switch et jackpot personnel.
  ['ach-p34-studio-first', 'Entrée en scène', '🎬', 70, 150, 'played', 1],
  ['ach-p34-studio-3', 'Habitué du plateau', '📺', 110, 220, 'played', 3],
  ['ach-p34-quiz-first', 'Première manche', '❓', 60, 120, 'gamePlayed', 1, 'grand-quiz'],
  ['ach-p34-quiz-10', 'Candidat sérieux', '🧠', 130, 260, 'gamePlayed', 10, 'grand-quiz'],
  ['ach-p34-quiz-win', 'Le public applaudit', '👏', 100, 200, 'gameWins', 1, 'grand-quiz'],
  ['ach-p34-quiz-perfect', 'Sans-faute !', '💯', 200, 600, 'gameWins', 1, 'grand-quiz'],
  ['ach-p34-switch-first', 'Deux mains à la fois', '🃏', 60, 120, 'gamePlayed', 1, 'blackjack-switch'],
  ['ach-p34-switch-win', 'Le bon échange', '🔄', 100, 200, 'gameWins', 1, 'blackjack-switch'],
  ['ach-p34-jackpot-personal', 'Mon jackpot à moi', '💰', 150, 400, 'jackpots', 1],
  ['ach-p34-decor-studio', 'Décorateur de plateau', '🛋️', 150, 350, 'decorationsOwned', 30],
  // Phase 35 — Les Enchères, Baccarat Royal et Cascades.
  ['ach-p35-encheres-first', 'Les portes des Enchères', '🔨', 70, 150, 'played', 1],
  ['ach-p35-auction-first', 'Premier coup de marteau', '🧾', 60, 120, 'gamePlayed', 1, 'encheres'],
  ['ach-p35-auction-bid-10', 'Enchérisseur acharné', '🙋', 130, 260, 'gamePlayed', 10, 'encheres'],
  ['ach-p35-auction-win', 'Lot adjugé !', '🏷️', 100, 200, 'gameWins', 1, 'encheres'],
  ['ach-p35-auction-exclusive', 'Pièce unique', '💎', 160, 380, 'gameWins', 1, 'encheres'],
  ['ach-p35-auction-5', 'Collectionneur des Enchères', '📦', 180, 420, 'gameWins', 5, 'encheres'],
  ['ach-p35-royal-first', 'Baccarat Royal', '👑', 60, 120, 'gamePlayed', 1, 'baccarat-royal'],
  ['ach-p35-royal-pair', 'Paire Royale', '🃏', 120, 260, 'gameWins', 1, 'baccarat-royal'],
  ['ach-p35-cascade-first', 'Première cascade', '💧', 60, 120, 'gamePlayed', 1, 'cascades'],
  ['ach-p35-cascade-free', 'Tours gratuits', '🎁', 140, 300, 'gameWins', 1, 'cascades'],
  // Phase 41 — Tournoi Royal en direct et événements saisonniers.
  ['ach-p41-tournament-first', 'Premier tournoi en direct', '🏆', 70, 150, 'liveTournamentsPlayed', 1],
  ['ach-p41-tournament-hands', 'Blindes montantes', '♠️', 100, 200, 'liveTournamentHands', 25],
  ['ach-p41-tournament-top3', 'Sur le podium', '🥉', 120, 300, 'liveTournamentsTop3', 1],
  ['ach-p41-tournament-win', 'Roi du tournoi en direct', '👑', 200, 600, 'liveTournamentsWon', 1],
  ['ach-p41-tournament-3', 'Habitué des tournois', '🎖️', 150, 350, 'liveTournamentsPlayed', 3],
  ['ach-p41-tournament-cash', 'Encaissement royal', '💰', 140, 250, 'liveTournamentWinnings', 1000],
  ['ach-p41-event-bonus', 'Bonus de saison', '🎁', 70, 150, 'eventBonusesClaimed', 1],
  ['ach-p41-event-3', 'Trois événements', '🎆', 120, 250, 'eventBonusesClaimed', 3],
  ['ach-p41-event-exclusive', 'Récompense exclusive', '💎', 180, 500, 'eventExclusivesClaimed', 1],
  // Phase 48 — Le Stud.
  ['ach-p48-stud-royal-flush', 'Quinte flush royale', '👑', 180, 500, 'studRoyalFlushes', 1],
  ['ach-p48-stud-low-pair', 'Paire modeste, main gagnante', '🃏', 100, 200, 'studLowPairWins', 1],
  // Étape 3 — Le Turf.
  ['ach-p50-turf-first-win', 'Premier ticket gagnant', '🐎', 60, 120, 'turfWins', 1],
  ['ach-p50-turf-forecast', 'Couplé gagnant', '🏁', 110, 250, 'turfForecastWins', 1],
  // Étape 3 — Le Cercle.
  ['ach-p51-cercle-member', 'Membre du Cercle', '🎩', 60, 120, 'cercleHandsPlayed', 1],
  ['ach-p51-cercle-war-streak', 'Trois batailles d’affilée', '⚔️', 120, 250, 'cercleWarBestStreak', 3],
  ['ach-p51-cercle-caribbean-qualified-loss', 'Relance payante', '🃏', 110, 220, 'cercleCaribbeanQualifiedWins', 1],
  ['ach-p51-cercle-caribbean-royal', 'Royale au Cercle', '👑', 180, 500, 'cercleCaribbeanRoyals', 1],
  // Étape 3 — Les Soirées du Cercle.
  ['ach-p52-soirees-happy-hour', 'Rendez-vous au bar', '🍸', 60, 120, 'soireesHappyDrinks', 1],
  ['ach-p52-soirees-jackpot-hour', 'Jackpot à l’heure pile', '🎰', 120, 250, 'soireesJackpotHourWins', 1],
  ['ach-p52-soirees-daily-challenge', 'Défi relevé', '⚡', 100, 200, 'soireesFlashDone', 1],
  ['ach-p52-soirees-night-owl', 'Oiseau de nuit', '🌙', 80, 150, 'soireesNightOwlPlays', 1],
];
export const ACHIEVEMENTS = ACH_RAW.map(([id, name, icon, xp, reward, metric, target, game]) => ({ id, name, icon, xp, reward, metric, target, game: game ?? null }));

export const DAILY_MISSIONS = [
  { id: 'd-play-3', kind: 'daily', name: 'Joueur du jour', metric: 'games', target: 3, reward: 150, xp: 30 },
  { id: 'd-win-1', kind: 'daily', name: 'Première victoire', metric: 'wins', target: 2, reward: 200, xp: 40 },
  { id: 'd-net-200', kind: 'daily', name: 'Bénéfice net', metric: 'netWin', target: 200, reward: 200, xp: 40 },
  { id: 'd-new-game', kind: 'daily', name: 'Nouveau jeu', metric: 'distinctGames', target: 2, reward: 180, xp: 35 },
  { id: 'd-slots-10', kind: 'daily', name: 'Tours de rouleaux', metric: 'slotsSpins', target: 10, reward: 120, xp: 25 },
  { id: 'd-astral-3', kind: 'daily', name: 'Croisière astrale', metric: 'astralPlays', target: 3, reward: 180, xp: 35 },
  { id: 'd-p41-tournoi-1', kind: 'daily', name: 'Sur la ligne de départ', metric: 'liveTournamentsPlayed', target: 1, reward: 250, xp: 45 },
  { id: 'd-p41-mains-5', kind: 'daily', name: 'Mains de tournoi', metric: 'liveTournamentHands', target: 5, reward: 180, xp: 35 },
  { id: 'd-p41-event-bonus', kind: 'daily', name: 'Bonus d’événement', metric: 'eventBonusesClaimed', target: 1, reward: 150, xp: 30 },
];
export const WEEKLY_MISSIONS = [
  { id: 'w-games-25', kind: 'weekly', name: 'Marathon hebdo', metric: 'games', target: 25, reward: 800, xp: 150 },
  { id: 'w-wins-8', kind: 'weekly', name: 'Série de gagnant', metric: 'wins', target: 8, reward: 700, xp: 120 },
  { id: 'w-net-3000', kind: 'weekly', name: 'Gros bénéfice', metric: 'netWin', target: 3000, reward: 900, xp: 160 },
  { id: 'w-days-3', kind: 'weekly', name: 'Fidèle de la semaine', metric: 'playedDays', target: 3, reward: 600, xp: 100 },
  { id: 'w-p41-tournoi-3', kind: 'weekly', name: 'Triple tournoi', metric: 'liveTournamentsPlayed', target: 3, reward: 900, xp: 160 },
  { id: 'w-p41-mains-30', kind: 'weekly', name: 'Marathon de tournois', metric: 'liveTournamentHands', target: 30, reward: 800, xp: 140 },
  { id: 'w-p41-event-exclusive', kind: 'weekly', name: 'Chasse aux exclusivités', metric: 'eventExclusivesClaimed', target: 1, reward: 700, xp: 120 },
];
export function missionDef(id) { return [...DAILY_MISSIONS, ...WEEKLY_MISSIONS].find((m) => m.id === id); }

// ------------------------------------------------------------------ ÉTAT PAR DÉFAUT
export function emptyProg(now = Date.now()) {
  return {
    xp: 0,
    achievements: {},
    stats: { played: 0, wins: 0, losses: 0, staked: 0, won: 0, bestWin: 0, jackpots: 0, streak: 0, bestStreak: 0, sngWins: 0, missionsClaimed: 0, purchases: 0, maxBet: 0, wheelBestMultiplier: 0, wheelNetWon: 0, casinoVisits: 0, cabaretShows: 0, kenoBestHits: 0, games: {} },
    roomsSeen: [],
    gamesSeen: [],
    equipped: { avatar: 'fox', color: '#e7b64a', frame: 'classic', title: 'title-new', emote: '', victory: '', table: 'classic' },
    inventory: [...STARTER_ITEMS],
    counters: { day: dayKey(now), week: weekKey(now), daily: {}, weekly: {}, dailyGames: [], weeklyDays: [], claimedDaily: [], claimedWeekly: [] },
    daily: { lastDay: null, streak: 0 },
    safety: { lastDay: null },
    history: [],
    processedSync: [],
    soloLinked: false,
    linkedAt: 0,
    offlineSyncTotal: 0,
    mirror: { xp: 0, achievements: [], inventory: [], equipped: null, updatedAt: 0 },
  };
}

/** Initialise / répare le profil de progression d'un compte (migration des anciens comptes). */
export function ensureProg(user, now = Date.now()) {
  const base = emptyProg(now);
  if (!user.prog || typeof user.prog !== 'object') user.prog = base;
  const p = user.prog;
  const src = base;
  p.xp = Number.isFinite(p.xp) ? p.xp : 0;
  p.achievements = p.achievements && typeof p.achievements === 'object' ? p.achievements : {};
  p.stats = { ...src.stats, ...(p.stats && typeof p.stats === 'object' ? p.stats : {}) };
  p.stats.games = p.stats.games && typeof p.stats.games === 'object' ? p.stats.games : {};
  p.gamesSeen = Array.isArray(p.gamesSeen) ? p.gamesSeen : [];
  p.roomsSeen = Array.isArray(p.roomsSeen) ? p.roomsSeen : [];
  p.equipped = { ...src.equipped, ...(p.equipped && typeof p.equipped === 'object' ? p.equipped : {}) };
  p.inventory = Array.from(new Set([...STARTER_ITEMS, ...(Array.isArray(p.inventory) ? p.inventory : [])])).filter((id) => id === 'emote-default' || !!shopItem(id));
  p.counters = { ...src.counters, ...(p.counters && typeof p.counters === 'object' ? p.counters : {}) };
  p.daily = { ...src.daily, ...(p.daily && typeof p.daily === 'object' ? p.daily : {}) };
  p.safety = { ...src.safety, ...(p.safety && typeof p.safety === 'object' ? p.safety : {}) };
  p.history = Array.isArray(p.history) ? p.history : [];
  p.processedSync = Array.isArray(p.processedSync) ? p.processedSync : [];
  p.soloLinked = p.soloLinked === true;
  p.linkedAt = Number.isFinite(p.linkedAt) ? p.linkedAt : 0;
  p.offlineSyncTotal = Number.isFinite(p.offlineSyncTotal) && p.offlineSyncTotal >= 0 ? p.offlineSyncTotal : 0;
  p.mirror = { ...src.mirror, ...(p.mirror && typeof p.mirror === 'object' ? p.mirror : {}) };
  p.mirror.inventory = Array.isArray(p.mirror.inventory) ? p.mirror.inventory : [];
  p.mirror.achievements = Array.isArray(p.mirror.achievements) ? p.mirror.achievements : [];
  p.mirror.xp = Number.isFinite(p.mirror.xp) ? p.mirror.xp : 0;
  p.mirror.updatedAt = Number.isFinite(p.mirror.updatedAt) ? p.mirror.updatedAt : 0;
  if (p.equipped.avatar === 'fox' && user.avatar) p.equipped.avatar = user.avatar;
  return p;
}

export function rollover(prog, now = Date.now()) {
  const day = dayKey(now);
  const week = weekKey(now);
  if (prog.counters.day !== day) {
    prog.counters.day = day;
    prog.counters.daily = {};
    prog.counters.dailyGames = [];
    prog.counters.claimedDaily = [];
  }
  if (prog.counters.week !== week) {
    prog.counters.week = week;
    prog.counters.weekly = {};
    prog.counters.weeklyDays = [];
    prog.counters.claimedWeekly = [];
  }
  return prog;
}

// ------------------------------------------------------------------ SUCCÈS / PARTIES
function metricValue(prog, ach, user, now) {
  const s = prog.stats;
  const level = levelFromXp(prog.xp + (prog.mirror?.xp ?? 0));
  switch (ach.metric) {
    case 'played': return s.played;
    case 'wins': return s.wins;
    case 'bestWin': return s.bestWin;
    case 'jackpots': return s.jackpots;
    case 'level': return level;
    case 'gameWins': return s.games[ach.game]?.wins ?? 0;
    case 'gamePlayed': return s.games[ach.game]?.played ?? 0;
    case 'gameBestWin': return s.games[ach.game]?.bestWin ?? 0;
    case 'astralPlays': return (s.games['astral-cascade']?.played ?? 0) + (s.games['astral-bonus']?.played ?? 0);
    case 'gamesSeen': return prog.gamesSeen.length;
    case 'maxBet': return s.maxBet;
    case 'balance': return user.balance;
    case 'bestStreak': return s.bestStreak;
    case 'dailyStreak': return prog.daily.streak;
    case 'missionsClaimed': return s.missionsClaimed;
    case 'purchases': return s.purchases;
    case 'sngWins': return s.sngWins;
    case 'owned': return prog.inventory.length;
    case 'wheelBestMultiplier': return s.wheelBestMultiplier ?? 0;
    case 'wheelNetWon': return s.wheelNetWon ?? 0;
    case 'casinoVisits': return s.casinoVisits ?? 0;
    case 'distinctRooms': return Array.isArray(prog.roomsSeen) ? prog.roomsSeen.length : 0;
    case 'cabaretShows': return s.cabaretShows ?? 0;
    case 'kenoBestHits': return s.kenoBestHits ?? 0;
    case 'liveTournamentsPlayed': return s.liveTournamentsPlayed ?? 0;
    case 'liveTournamentsWon': return s.liveTournamentsWon ?? 0;
    case 'liveTournamentsTop3': return s.liveTournamentsTop3 ?? 0;
    case 'liveTournamentHands': return s.liveTournamentHands ?? 0;
    case 'liveTournamentWinnings': return s.liveTournamentWinnings ?? 0;
    case 'eventBonusesClaimed': return s.eventBonusesClaimed ?? 0;
    case 'eventExclusivesClaimed': return s.eventExclusivesClaimed ?? 0;
    default: return 0;
  }
}

function checkAchievements(prog, user, now) {
  const unlocked = [];
  let xpGained = 0;
  let reward = 0;
  for (const ach of ACHIEVEMENTS) {
    if (prog.achievements[ach.id]) continue;
    if (metricValue(prog, ach, user, now) >= ach.target) {
      prog.achievements[ach.id] = now;
      unlocked.push(ach);
      xpGained += ach.xp;
      reward += ach.reward;
    }
  }
  prog.xp += xpGained;
  return { unlocked, xpGained, reward };
}

export function missionProgress(prog, def) {
  if (def.metric === 'distinctGames') return def.kind === 'daily' ? prog.counters.dailyGames.length : new Set(prog.counters.dailyGames).size;
  if (def.metric === 'playedDays') return prog.counters.weeklyDays.length;
  const map = def.kind === 'daily' ? prog.counters.daily : prog.counters.weekly;
  return map[def.metric] ?? 0;
}
export function missionClaimed(prog, def) {
  return (def.kind === 'daily' ? prog.counters.claimedDaily : prog.counters.claimedWeekly).includes(def.id);
}

/** Enregistre une partie en ligne : stats, XP, succès, missions, historique. */
export function recordGame(user, input, now = Date.now()) {
  const prog = ensureProg(user, now);
  rollover(prog, now);
  const game = typeof input.game === 'string' ? input.game : 'other';
  const bet = Math.max(0, Math.round(Number(input.bet) || 0));
  const win = Math.max(0, Math.round(Number(input.win) || 0));
  const net = win - bet;
  const won = net > 0;
  const lost = net < 0;
  const s = prog.stats;
  const gs = s.games[game] ?? { played: 0, wins: 0, losses: 0, staked: 0, won: 0, bestWin: 0 };
  s.played += 1; s.staked += bet; s.won += win; s.bestWin = Math.max(s.bestWin, win); s.maxBet = Math.max(s.maxBet, bet);
  if (won) { s.wins += 1; s.streak += 1; s.bestStreak = Math.max(s.bestStreak, s.streak); } else if (lost) { s.losses += 1; s.streak = 0; }
  if (input.jackpot) s.jackpots += 1;
  if (input.sngWin) s.sngWins += 1;
  s.games[game] = { played: gs.played + 1, wins: gs.wins + (won ? 1 : 0), losses: gs.losses + (lost ? 1 : 0), staked: gs.staked + bet, won: gs.won + win, bestWin: Math.max(gs.bestWin, win) };
  // Phase 24 — Roue de la Fortune (miroir des succès et objectifs de carrière).
  if (game === 'fortune-wheel') {
    const rawMult = Number(input.multiplier);
    const mult = Number.isFinite(rawMult) && rawMult > 0 ? rawMult : bet > 0 ? win / bet : 0;
    s.wheelBestMultiplier = Math.max(s.wheelBestMultiplier ?? 0, mult);
    if (net > 0) s.wheelNetWon = (s.wheelNetWon ?? 0) + net;
  }
  // Phase 25 — Cabaret, Keno et Sic Bo (miroir des succès et objectifs).
  if (game === 'keno') {
    const hits = Math.max(0, Math.round(Number(input.hits) || 0));
    if (hits > (s.kenoBestHits ?? 0)) s.kenoBestHits = hits;
  }
  if (typeof input.cabaretShow === 'boolean' && input.cabaretShow) {
    s.cabaretShows = (s.cabaretShows ?? 0) + 1;
  }
  // Phase 24 — fréquentation : chaque entrée dans une salle compte une visite,
  // et chaque salle distincte (hors couloir) est mémorisée.
  if (typeof input.room === 'string' && input.room) {
    s.casinoVisits = (s.casinoVisits ?? 0) + 1;
    if (!Array.isArray(prog.roomsSeen)) prog.roomsSeen = [];
    if (input.room !== 'corridor' && !prog.roomsSeen.includes(input.room)) prog.roomsSeen.push(input.room);
  }
  if (!prog.gamesSeen.includes(game)) prog.gamesSeen.push(game);
  const xpGained = xpForGame(bet, net);
  prog.xp += xpGained;
  const bump = (map, metric, amount) => { map[metric] = Math.max(0, (map[metric] ?? 0) + amount); };
  // Phase 41 — tournois en direct & événements saisonniers (miroir des compteurs hors partie classique).
  if (input.p41 && typeof input.p41 === 'object') {
    for (const key of ['liveTournamentsPlayed', 'liveTournamentsWon', 'liveTournamentsTop3', 'liveTournamentHands', 'liveTournamentWinnings', 'eventBonusesClaimed', 'eventExclusivesClaimed']) {
      const amount = Math.max(0, Math.round(Number(input.p41[key]) || 0));
      if (!amount) continue;
      s[key] = (s[key] ?? 0) + amount;
      bump(prog.counters.daily, key, amount);
      bump(prog.counters.weekly, key, amount);
    }
  }
  const netWin = Math.max(0, net);
  for (const map of [prog.counters.daily, prog.counters.weekly]) {
    bump(map, 'games', 1);
    if (won) bump(map, 'wins', 1);
    if (netWin > 0) bump(map, 'netWin', netWin);
    bump(map, 'staked', bet);
    if (game === 'slots') bump(map, 'slotsSpins', 1);
    if (game === 'astral-cascade' || game === 'astral-bonus') bump(map, 'astralPlays', 1);
  }
  if (!prog.counters.dailyGames.includes(game)) prog.counters.dailyGames.push(game);
  const today = dayKey(now);
  if (!prog.counters.weeklyDays.includes(today)) prog.counters.weeklyDays.push(today);
  const entry = { id: `${now.toString(36)}-${crypto.randomBytes(3).toString('hex')}`, at: now, game, label: input.label ?? game, bet, win, net, detail: input.detail ?? '' };
  prog.history = [entry, ...prog.history].slice(0, 60);
  const check = checkAchievements(prog, user, now);
  const xpBefore = xpGained;
  return { xpGained: xpBefore + check.xpGained, unlocked: check.unlocked, reward: check.reward, entry };
}

// ------------------------------------------------------------------ RÉCOMPENSES / BOUTIQUE
export function claimDaily(user, now = Date.now()) {
  const prog = ensureProg(user, now);
  rollover(prog, now);
  const today = dayKey(now);
  if (prog.daily.lastDay === today) return { ok: false, error: 'Récompense quotidienne déjà réclamée aujourd’hui.' };
  const streak = prog.daily.lastDay && isNextDay(prog.daily.lastDay, today) ? prog.daily.streak + 1 : 1;
  const reward = dailyRewardForStreak(streak);
  prog.daily = { lastDay: today, streak };
  prog.xp += reward.xp;
  const check = checkAchievements(prog, user, now);
  return { ok: true, rc: reward.rc + check.reward, xp: reward.xp + check.xpGained, day: reward.day, streak, unlocked: check.unlocked };
}

export function claimMission(user, id, now = Date.now()) {
  const prog = ensureProg(user, now);
  rollover(prog, now);
  const def = missionDef(id);
  if (!def) return { ok: false, error: 'Mission inconnue.' };
  if (missionClaimed(prog, def)) return { ok: false, error: 'Mission déjà réclamée.' };
  if (missionProgress(prog, def) < def.target) return { ok: false, error: 'Mission pas encore terminée.' };
  if (def.kind === 'daily') prog.counters.claimedDaily.push(def.id); else prog.counters.claimedWeekly.push(def.id);
  prog.stats.missionsClaimed += 1;
  prog.xp += def.xp;
  const check = checkAchievements(prog, user, now);
  return { ok: true, rc: def.reward + check.reward, xp: def.xp + check.xpGained, unlocked: check.unlocked };
}

export function claimSafety(user, now = Date.now()) {
  const prog = ensureProg(user, now);
  const today = dayKey(now);
  if (prog.safety.lastDay === today) return { ok: false, error: 'Filet de sécurité déjà utilisé aujourd’hui.' };
  if (user.balance >= SAFETY_NET_THRESHOLD) return { ok: false, error: 'Le filet de sécurité est réservé aux soldes inférieurs à 100 RC.' };
  prog.safety.lastDay = today;
  return { ok: true, rc: SAFETY_NET_CREDIT };
}

export function ownsItem(prog, itemId) {
  return itemId === 'emote-default' || prog.inventory.includes(itemId);
}
export function titleUnlocked(prog, titleId) {
  const def = titleDef(titleId);
  if (!def) return false;
  const level = levelFromXp(prog.xp + (prog.mirror?.xp ?? 0));
  const allAch = { ...prog.achievements, ...Object.fromEntries((prog.mirror?.achievements ?? []).map((id) => [id, 1])) };
  return titlesUnlockedBy(level, allAch).includes(titleId);
}

/** Achat validé serveur : possède déjà → refus, solde insuffisant → refus, prix serveur uniquement. */
export function buyItem(user, itemId, now = Date.now()) {
  const prog = ensureProg(user, now);
  const item = shopItem(itemId);
  if (!item) return { ok: false, error: 'Objet introuvable.' };
  if (item.category === 'title' && titleDef(item.value)?.unlock) return { ok: false, error: 'Ce titre se débloque par niveau ou succès.' };
  if (item.seasonOnly) return { ok: false, error: 'Objet exclusif à la Saison 2 (récompense de palier).' };
  if (ownsItem(prog, itemId)) return { ok: false, error: 'Objet déjà possédé.' };
  if (user.balance < item.price) return { ok: false, error: 'Solde insuffisant.' };
  user.balance = Math.round((user.balance - item.price) * 100) / 100;
  prog.inventory.push(itemId);
  prog.stats.purchases += 1;
  return { ok: true, price: item.price, item };
}

export function equipItem(user, itemId, now = Date.now()) {
  const prog = ensureProg(user, now);
  if (itemId === 'emote-default') { prog.equipped.emote = ''; return { ok: true, item: null }; }
  const item = shopItem(itemId);
  if (!item) return { ok: false, error: 'Objet introuvable.' };
  const slot = CATEGORY_SLOT[item.category];
  if (!slot) return { ok: false, error: 'Objet non équipable.' };
  if (!ownsItem(prog, itemId) && !(item.category === 'title' && titleUnlocked(prog, itemId))) {
    return { ok: false, error: 'Achetez cet objet avant de l’équiper.' };
  }
  prog.equipped[slot] = item.value;
  if (slot === 'avatar') user.avatar = item.value;
  return { ok: true, item };
}

/**
 * Liaison unique du solde solo au compte, au premier login.
 * `balance: null` (ou absent) = conserver le solde du compte sans reprendre le solde solo.
 * Après cette opération, le solde du compte est strictement autoritaire.
 */
export function linkSolo(user, payload = {}, now = Date.now()) {
  const prog = ensureProg(user, now);
  if (prog.soloLinked) return { ok: false, error: 'Le solde solo est déjà relié à ce compte.' };
  const raw = payload && typeof payload === 'object' ? payload.balance : undefined;
  if (raw !== null && raw !== undefined) {
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw > SOLO_LINK_MAX) {
      return { ok: false, error: 'Solde solo invalide.' };
    }
    user.balance = Math.round(raw * 100) / 100;
  }
  prog.soloLinked = true;
  prog.linkedAt = now;
  prog.offlineSyncTotal = OFFLINE_SYNC_CAP;
  return { ok: true, balance: user.balance, linked: true };
}

/**
 * Synchronisation des gains hors ligne (anciens clients uniquement) : idempotente
 * par `syncId`, plafonnée une seule fois par compte (plafond cumulé). Refusée dès que
 * le solde solo a été relié au compte.
 */
export function claimOffline(user, payload, now = Date.now()) {
  const { syncId, delta } = payload && typeof payload === 'object' ? payload : {};
  const prog = ensureProg(user, now);
  if (prog.soloLinked) return { ok: false, error: 'Votre solde solo est déjà relié au compte : le serveur fait foi.' };
  if (typeof syncId !== 'string' || syncId.length < 8 || syncId.length > 64) return { ok: false, error: 'Identifiant de synchronisation invalide.' };
  if (!Number.isFinite(delta) || delta < 0) return { ok: false, error: 'Montant invalide.' };
  if (prog.processedSync.includes(syncId)) return { ok: true, duplicate: true, credited: 0, balance: user.balance };
  const remaining = Math.max(0, OFFLINE_SYNC_CAP - prog.offlineSyncTotal);
  const amount = Math.min(remaining, Math.round(delta));
  prog.processedSync = [...prog.processedSync.slice(-19), syncId];
  prog.offlineSyncTotal += amount;
  if (amount > 0) user.balance = Math.round((user.balance + amount) * 100) / 100;
  return { ok: true, duplicate: false, credited: amount, balance: user.balance };
}

/**
 * Miroir cosmétique + XP locale (affichage, badges et profil partagé entre appareils).
 * Fusion strictement additive : un nouvel appareil ne peut jamais effacer l'inventaire, les succès
 * ou l'XP déjà connus. L'équipement n'est modifié qu'au premier instantané (première synchro du
 * compte) ou sur un changement explicite (equipChange: true), jamais par les valeurs par défaut
 * renvoyées par un client neuf.
 */
export function mirrorCosmetics(user, payload = {}, now = Date.now()) {
  const prog = ensureProg(user, now);
  const m = prog.mirror;
  const p = payload && typeof payload === 'object' ? payload : {};
  if (Array.isArray(p.inventory)) {
    const cur = new Set(m.inventory ?? []);
    for (const id of p.inventory) {
      if (typeof id === 'string' && (id === 'emote-default' || !!shopItem(id))) cur.add(id);
    }
    m.inventory = Array.from(cur).slice(0, 200);
  }
  if (Array.isArray(p.achievements)) {
    const cur = new Set(m.achievements ?? []);
    for (const id of p.achievements) {
      if (ACHIEVEMENTS.some((a) => a.id === id)) cur.add(id);
    }
    m.achievements = Array.from(cur).slice(0, 60);
  }
  if (Number.isFinite(p.xp)) m.xp = Math.max(m.xp ?? 0, Math.max(0, Math.min(1000000, Math.round(p.xp))));
  const firstSnapshot = !m.updatedAt;
  if (p.equipped && typeof p.equipped === 'object' && (firstSnapshot || p.equipChange === true)) {
    const e = p.equipped;
    const owned = (id) => prog.inventory.includes(id) || (m.inventory ?? []).includes(id);
    const next = { ...prog.equipped };
    const titleId = typeof e.title === 'string' ? e.title : '';
    if (titleDef(titleId) && (titleUnlocked(prog, titleId) || owned(titleId))) next.title = titleId;
    const colorItem = SHOP_ITEMS.find((i) => i.category === 'color' && (i.id === e.color || i.value === e.color));
    if (colorItem && (colorItem.price === 0 || owned(colorItem.id))) next.color = colorItem.value;
    const frameItem = SHOP_ITEMS.find((i) => i.category === 'frame' && (i.id === e.frame || i.value === e.frame || `frame-${e.frame}` === i.id));
    if (frameItem && (frameItem.price === 0 || owned(frameItem.id))) next.frame = frameItem.value;
    const avatarItem = SHOP_ITEMS.find((i) => i.category === 'avatar' && i.value === e.avatar);
    if ((FREE_AVATARS.includes(e.avatar) || (avatarItem && owned(avatarItem.id))) && AVATARS.includes(e.avatar)) {
      next.avatar = e.avatar;
      user.avatar = e.avatar;
    }
    if (typeof e.victory === 'string' && (e.victory === '' || owned(`victory-${e.victory}`) || owned(`effect-${e.victory}`))) next.victory = e.victory;
    if (typeof e.table === 'string' && (e.table === 'classic' || e.table === 'table-classic' || owned(`table-${e.table}`))) next.table = e.table === 'table-classic' ? 'classic' : e.table;
    prog.equipped = next;
  }
  m.updatedAt = now;
  return { ok: true };
}

/** Profil public enrichi (cosmétiques + progression) pour les autres joueurs en ligne. */
export function publicProg(user) {
  const prog = ensureProg(user);
  const m = prog.mirror ?? {};
  const totalXp = prog.xp + (m.xp ?? 0);
  const ach = new Set([...Object.keys(prog.achievements), ...(m.achievements ?? [])]);
  return {
    xp: totalXp,
    serverXp: prog.xp,
    level: levelFromXp(totalXp),
    title: titleLabel(prog.equipped.title),
    titleId: prog.equipped.title,
    frame: prog.equipped.frame,
    color: prog.equipped.color,
    avatar: prog.equipped.avatar || user.avatar,
    victory: prog.equipped.victory ?? '',
    table: prog.equipped.table ?? 'classic',
    soloLinked: !!prog.soloLinked,
    mirror: {
      xp: m.xp ?? 0,
      inventory: Array.isArray(m.inventory) ? m.inventory : [],
      achievements: Array.isArray(m.achievements) ? m.achievements : [],
    },
    mirrorSynced: !!m.updatedAt,
    inventory: Array.from(new Set([...prog.inventory, ...(Array.isArray(m.inventory) ? m.inventory : [])])),
    equipped: prog.equipped,
    badges: ach.size,
    achievements: [...ach],
    history: prog.history.slice(0, 20).map((h) => ({ at: h.at, game: h.game, label: h.label, bet: h.bet, win: h.win, net: h.net, detail: h.detail })),
    counters: prog.counters,
    stats: {
      played: prog.stats.played, wins: prog.stats.wins, losses: prog.stats.losses, staked: prog.stats.staked,
      won: prog.stats.won, bestWin: prog.stats.bestWin, jackpots: prog.stats.jackpots, sngWins: prog.stats.sngWins,
      games: prog.stats.games,
    },
  };
}

/** Classements calculés serveur : fortune, gains cumulés, victoires (global ou par jeu). */
export function leaderboard(users, { kind = 'fortune', game = null } = {}, limit = 50) {
  const rows = [];
  for (const u of Object.values(users)) {
    const prog = u.prog ? ensureProg(u) : null;
    if (!prog) continue;
    const m = prog.mirror ?? {};
    const g = game ? prog.stats.games[game] : null;
    let value;
    if (game) value = g?.wins ?? 0;
    else if (kind === 'fortune') value = Math.round(u.balance);
    else if (kind === 'gains') value = prog.stats.won;
    else value = prog.stats.wins;
    rows.push({
      id: u.id, name: u.pseudo, avatar: prog.equipped.avatar || u.avatar, title: titleLabel(prog.equipped.title),
      level: levelFromXp(prog.xp + (m.xp ?? 0)), value, me: false,
    });
  }
  rows.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  return rows.slice(0, limit);
}
