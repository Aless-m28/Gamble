/**
 * Phase bonus 11 — Polish final : logique pure (testée) pour le multilingue FR/EN,
 * l'accessibilité (tailles de police, mouvement réduit), le tutoriel, l'aide par jeu,
 * le mode démo, les profils de performance mobile et la capture automatique des replays.
 */
import type { HistoryEntry } from '../progression/engine';
import { translateMessage } from './messages';

// ------------------------------------------------------------------ LANGUE / I18N
export type Lang = 'fr' | 'en';
export const LANGS: readonly Lang[] = ['fr', 'en'];
export const POLISH_STORAGE_KEY = 'royale-casino:v2:polish';

/** Détecte la langue du navigateur : tout ce qui commence par « en » → anglais, sinon français. */
export function detectLanguage(navLang: string | null | undefined): Lang {
  const l = String(navLang ?? '').trim().toLowerCase();
  return l.startsWith('en') ? 'en' : 'fr';
}
export function normalizeLang(v: unknown): Lang | null {
  return v === 'fr' || v === 'en' ? v : null;
}

/** Dictionnaire FR / EN de l'interface (menu, HUD, réglages, tutoriel, aide). */
export const DICT: Record<Lang, Record<string, string>> = {
  fr: {
    'menu.play': 'Jouer', 'menu.loading': 'Chargement…', 'menu.map': 'Plan du casino', 'menu.challenges': 'Défis du jour',
    'menu.profile': '👤 Profil', 'menu.wallet': '💰 Portefeuille', 'menu.missions': '📜 Missions', 'menu.leaderboard': '🏆 Classements',
    'menu.achievements': '🎖️ Succès', 'menu.shop': '🛍️ Boutique', 'menu.bonus': '🎁 Activités bonus', 'menu.meta': '🎫 Pass & Événements',
    'menu.tier': 'palier', 'menu.social': '👥 Social', 'menu.sound': '🔊 Son', 'menu.credits': 'Crédits', 'menu.settings': '⚙️ Réglages & aide',
    'menu.virtual': 'Monnaie virtuelle uniquement.', 'menu.virtualBody': 'Les Royal Chips sont offerts et n’ont aucune valeur réelle.',
    'menu.keys': 'PC : ZQSD / WASD · Souris · E · Échap — Mobile : joystick tactile',
    'menu.eyebrow': 'Las Vegas · {count} salles à explorer', 'menu.ticker': '♛ ROYALE CASINO · JACKPOTS VIRTUELS EN DIRECT · {count} SALLES À EXPLORER · MONNAIE 100 % VIRTUELLE · ROYAL CHIPS OFFERTS · BONNE CHANCE ·',
    'menu.tutorialBtn': '🎓 Tutoriel', 'menu.audioTitle': 'Son et musiques', 'menu.audioEyebrow': 'Royale Casino · Audio',
    'menu.challengeTitle': 'Défi du jour', 'menu.challengeEyebrow': 'Royale Casino · Défis quotidiens', 'menu.close': 'Fermer',
    'menu.demoBanner': 'MODE DÉMO — solde de démonstration', 'menu.demoBannerHint': 'aucune valeur réelle · classements désactivés',
    'menu.demoLeave': 'Passer en compte complet', 'menu.demoEnter': 'Essayer en mode démo', 'menu.install': '📲 Installer l’app',
    'menu.settingsTitle': 'Réglages & aide', 'menu.settingsEyebrow': 'Royale Casino · Polish & PWA',
    'hud.demo': 'Démo', 'common.close': 'Fermer', 'common.back': 'Retour', 'common.next': 'Suivant', 'common.prev': 'Précédent',
    'common.finish': 'Terminer', 'common.skip': 'Passer', 'common.restart': 'Relancer', 'common.yes': 'Oui', 'common.no': 'Non',
    'menu.p12': '🌌 Salles & nouveaux jeux', 'menu.p12season': '🎁 Saison 2',
  },
  en: {
    'menu.play': 'Play', 'menu.loading': 'Loading…', 'menu.map': 'Casino map', 'menu.challenges': 'Daily challenges',
    'menu.profile': '👤 Profile', 'menu.wallet': '💰 Wallet', 'menu.missions': '📜 Missions', 'menu.leaderboard': '🏆 Leaderboards',
    'menu.achievements': '🎖️ Achievements', 'menu.shop': '🛍️ Shop', 'menu.bonus': '🎁 Bonus activities', 'menu.meta': '🎫 Pass & Events',
    'menu.tier': 'tier', 'menu.social': '👥 Social', 'menu.sound': '🔊 Sound', 'menu.credits': 'Credits', 'menu.settings': '⚙️ Settings & help',
    'menu.virtual': 'Virtual currency only.', 'menu.virtualBody': 'Royal Chips are free and have no real value.',
    'menu.keys': 'PC: WASD / arrows · Mouse · E · Esc — Mobile: touch joystick',
    'menu.eyebrow': 'Las Vegas · {count} rooms to explore', 'menu.ticker': '♛ ROYALE CASINO · LIVE VIRTUAL JACKPOTS · {count} ROOMS TO EXPLORE · 100% VIRTUAL CURRENCY · FREE ROYAL CHIPS · GOOD LUCK ·',
    'menu.tutorialBtn': '🎓 Tutorial', 'menu.audioTitle': 'Sound & music', 'menu.audioEyebrow': 'Royale Casino · Audio',
    'menu.challengeTitle': 'Daily challenge', 'menu.challengeEyebrow': 'Royale Casino · Daily challenges', 'menu.close': 'Close',
    'menu.demoBanner': 'DEMO MODE — demo balance', 'menu.demoBannerHint': 'no real value · leaderboards off',
    'menu.demoLeave': 'Switch to full account', 'menu.demoEnter': 'Try demo mode', 'menu.install': '📲 Install app',
    'menu.settingsTitle': 'Settings & help', 'menu.settingsEyebrow': 'Royale Casino · Polish & PWA',
    'hud.demo': 'Demo', 'common.close': 'Close', 'common.back': 'Back', 'common.next': 'Next', 'common.prev': 'Previous',
    'common.finish': 'Finish', 'common.skip': 'Skip', 'common.restart': 'Restart', 'common.yes': 'Yes', 'common.no': 'No',
    'menu.p12': '🌌 Rooms & new games', 'menu.p12season': '🎁 Season 2',
  },
};

/** Traduit une clé ; remplace {nom} par les variables. Repli sur le français puis sur la clé. */
export function t(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  let s = DICT[lang]?.[key] ?? DICT.fr[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
  return s;
}
/** Choix inline FR/EN pour les écrans récents. */
export function L(lang: Lang, fr: string, en: string): string { return lang === 'en' ? en : fr; }
/** Traduit un message dynamique FR émis par un store/moteur (notices, bandeaux, consignes). */
export function msg(lang: Lang, text: string): string { return translateMessage(lang, text); }

// ------------------------------------------------------------------ AFFICHAGE / ACCESSIBILITÉ
export type FontSize = 'normal' | 'large' | 'xlarge';
export const FONT_SIZES: readonly FontSize[] = ['normal', 'large', 'xlarge'];
export const FONT_SCALE: Record<FontSize, number> = { normal: 1, large: 1.12, xlarge: 1.25 };
export function normalizeFontSize(v: unknown): FontSize { return v === 'large' || v === 'xlarge' ? v : 'normal'; }
export function fontZoomCss(size: FontSize): string { return `${Math.round(FONT_SCALE[size] * 100)}%`; }
export type MotionPref = 'auto' | 'reduce';
export function prefersReducedMotion(motion: MotionPref, systemReduce: boolean): boolean { return motion === 'reduce' || systemReduce; }
/** Contrastes : renvoie true si le texte sombre doit être utilisé sur ce fond (luminance WCAG). */
export function readableOn(hex: string): '#07070b' | '#f7f2e4' {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#f7f2e4';
  const n = parseInt(m[1]!, 16);
  const r = (n >> 16) & 255; const g = (n >> 8) & 255; const b = n & 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 150 ? '#07070b' : '#f7f2e4';
}

// ------------------------------------------------------------------ MODE DÉMO
export const DEMO_START_BALANCE = 5000;
export const DEMO_STORAGE_KEY = 'royale-casino:v2:demo';
export interface DemoState { active: boolean; balance: number; rounds: number }
export function defaultDemo(): DemoState { return { active: false, balance: DEMO_START_BALANCE, rounds: 0 }; }
export function sanitizeDemo(raw: unknown): DemoState {
  if (!raw || typeof raw !== 'object') return defaultDemo();
  const d = raw as Record<string, unknown>;
  const bal = typeof d.balance === 'number' && Number.isFinite(d.balance) ? Math.max(0, Math.min(1_000_000, Math.floor(d.balance))) : DEMO_START_BALANCE;
  return { active: d.active === true, balance: bal, rounds: typeof d.rounds === 'number' && Number.isFinite(d.rounds) ? Math.max(0, Math.floor(d.rounds)) : 0 };
}
/** Débit de démo : jamais négatif, plafonné au solde. */
export function demoDebit(d: DemoState, amount: number): { ok: boolean; state: DemoState } {
  const a = Math.max(0, Math.round(amount));
  if (a > d.balance) return { ok: false, state: d };
  return { ok: true, state: { ...d, balance: d.balance - a, rounds: d.rounds + 1 } };
}
export function demoCredit(d: DemoState, amount: number): DemoState {
  return { ...d, balance: Math.max(0, Math.min(1_000_000, d.balance + Math.round(amount))) };
}
/** En démo, les gains de classement ne comptent pas : on filtre les entrées du joueur. */
export function boardEntriesForDemo<T extends { name: string }>(entries: readonly T[], playerName: string, demo: boolean): T[] {
  return demo ? entries.filter((e) => e.name !== playerName) : [...entries];
}

// ------------------------------------------------------------------ PERF MOBILE
export type PerfMode = 'auto' | 'min' | 'low';
export type PerfTier = 'high' | 'medium' | 'low';
export const PERF_MODES: readonly PerfMode[] = ['auto', 'min', 'low'];
export function normalizePerfMode(v: unknown): PerfMode { return v === 'min' || v === 'low' ? v : 'auto'; }
export interface DeviceCaps { mobile: boolean; cores?: number; memoryGb?: number; saveData?: boolean }
/** Choisit un palier de qualité : « low » force bas, « min » force minimum, « auto » dépend de l'appareil. */
export function resolvePerfTier(mode: PerfMode, caps: DeviceCaps): PerfTier {
  if (mode === 'low') return 'low';
  if (mode === 'min') return caps.mobile ? 'low' : 'medium';
  if (caps.saveData) return 'low';
  if (!caps.mobile) return (caps.cores ?? 8) >= 4 ? 'high' : 'medium';
  return (caps.cores ?? 4) >= 6 && (caps.memoryGb ?? 4) >= 6 ? 'medium' : 'low';
}
export interface PerfBudget { tier: PerfTier; dpr: number; shadows: boolean; particleScale: number; hubAnim: boolean; lazyGlb: boolean }
export function perfBudget(tier: PerfTier): PerfBudget {
  if (tier === 'low') return { tier, dpr: 1, shadows: false, particleScale: 0.35, hubAnim: false, lazyGlb: true };
  if (tier === 'medium') return { tier, dpr: 1.25, shadows: true, particleScale: 0.7, hubAnim: true, lazyGlb: true };
  return { tier, dpr: 2, shadows: true, particleScale: 1, hubAnim: true, lazyGlb: true };
}
export function cacheWeightLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 ko';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}
export function formatBytesMo(bytes: number): string { return `${(Math.max(0, bytes) / (1024 * 1024)).toFixed(2)} Mo`; }

// ------------------------------------------------------------------ TUTORIEL
export interface TutorialStep { id: string; icon: string; title: { fr: string; en: string }; body: { fr: string; en: string } }
export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  { id: 'move', icon: '🕹️', title: { fr: 'Se déplacer', en: 'Move around' }, body: { fr: 'PC : ZQSD ou WASD, souris pour regarder, E pour interagir, Échap pour le menu. Mobile : joystick tactile à gauche, glisser à droite pour regarder.', en: 'PC: WASD or arrows, mouse to look, E to interact, Esc for the menu. Mobile: touch joystick on the left, drag on the right to look.' } },
  { id: 'machine', icon: '🎰', title: { fr: 'Choisir une machine', en: 'Pick a machine' }, body: { fr: 'Approchez-vous d’une machine à sous ou d’une table et appuyez sur E (ou touchez « Jouer »). Le plan du casino (menu) permet de se téléporter dans les 21 salles.', en: 'Walk to a slot machine or a table and press E (or tap “Play”). The casino map (menu) lets you jump to any of the 21 rooms.' } },
  { id: 'round', icon: '🎲', title: { fr: 'Jouer un tour', en: 'Play a round' }, body: { fr: 'Choisissez votre mise puis lancez le tour : roulette, blackjack, poker, craps, baccara, dés, keno, roue, bingo ou poker vidéo. Tout se joue avec les Royal Chips virtuels.', en: 'Choose your bet then start the round: roulette, blackjack, poker, craps, baccarat, dice, keno, wheel, bingo or video poker. Everything uses virtual Royal Chips.' } },
  { id: 'bonus', icon: '🎁', title: { fr: 'Ouvrir le hub bonus', en: 'Open the bonus hub' }, body: { fr: 'Dans le menu, « Activités bonus » ouvre le hub : tour quotidien, missions, coffres, tournoi, pass et événements. Le pass et les objets cosmétiques se règlent dans « Pass & Événements ».', en: 'In the menu, “Bonus activities” opens the hub: daily wheel, missions, chests, tournament, pass and events. The pass and cosmetic items live in “Pass & Events”.' } },
  { id: 'shop', icon: '🛍️', title: { fr: 'Acheter en boutique', en: 'Buy in the shop' }, body: { fr: '« Boutique » dépense vos Royal Chips en objets cosmétiques : tapis de table, émotes, effets, cartes à jouer, pièces. Équipez-les puis admirez-les en 3D dans l’onglet Objets 3D du hub Social.', en: '“Shop” spends your Royal Chips on cosmetics: table felts, emotes, effects, card backs, coins. Equip them and see them in 3D in the Social hub’s Objects 3D tab.' } },
  { id: 'demo', icon: '🧪', title: { fr: 'Essayer en mode démo', en: 'Try demo mode' }, body: { fr: 'Le mode démo offre un solde séparé de 5 000 RC de démonstration, sans valeur réelle et hors classements. Vous pouvez passer en compte complet à tout moment.', en: 'Demo mode gives a separate 5,000 demo RC balance, with no real value and no leaderboards. You can switch to a full account at any time.' } },
];
export interface TutorialState { done: boolean; step: number; restarts: number }
export function defaultTutorial(): TutorialState { return { done: false, step: 0, restarts: 0 }; }
export function sanitizeTutorial(raw: unknown): TutorialState {
  if (!raw || typeof raw !== 'object') return defaultTutorial();
  const d = raw as Record<string, unknown>;
  const step = typeof d.step === 'number' && Number.isFinite(d.step) ? Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, Math.floor(d.step))) : 0;
  return { done: d.done === true, step, restarts: typeof d.restarts === 'number' && Number.isFinite(d.restarts) ? Math.max(0, Math.floor(d.restarts)) : 0 };
}
export function tutorialNext(s: TutorialState): TutorialState {
  const step = Math.min(TUTORIAL_STEPS.length - 1, s.step + 1);
  return { ...s, step, done: s.step >= TUTORIAL_STEPS.length - 1 ? true : s.done };
}
export function tutorialPrev(s: TutorialState): TutorialState { return { ...s, step: Math.max(0, s.step - 1) }; }
export function tutorialRestart(s: TutorialState): TutorialState { return { done: false, step: 0, restarts: s.restarts + 1 }; }
export function tutorialProgress(s: TutorialState): number { return (s.step + (s.done ? 1 : 0)) / TUTORIAL_STEPS.length; }

// ------------------------------------------------------------------ AIDE PAR JEU
export interface GameHelp { id: string; icon: string; name: { fr: string; en: string }; goal: { fr: string; en: string }; steps: Array<{ fr: string; en: string }>; tips: { fr: string; en: string } }
export const GAME_HELP: readonly GameHelp[] = [
  { id: 'roulette', icon: '🎡', name: { fr: 'Roulette', en: 'Roulette' }, goal: { fr: 'Devinez où tombera la bille.', en: 'Guess where the ball lands.' }, steps: [{ fr: 'Placez des jetons sur une couleur, une douzaine, un numéro ou des chances simples.', en: 'Place chips on a colour, a dozen, a number or an even-money bet.' }, { fr: 'Lancez la roue et attendez le tirage.', en: 'Spin the wheel and wait for the draw.' }, { fr: 'Les gains sont crédités selon les cotes affichées (rouge/noir ×2, numéro ×36).', en: 'Winnings are paid at the shown odds (red/black ×2, single number ×36).' }], tips: { fr: 'Les chances simples ont la plus faible variance.', en: 'Even-money bets have the lowest variance.' } },
  { id: 'blackjack', icon: '🃏', name: { fr: 'Blackjack', en: 'Blackjack' }, goal: { fr: 'Approchez-vous de 21 sans dépasser, battez le croupier.', en: 'Get close to 21 without busting, and beat the dealer.' }, steps: [{ fr: 'Misez puis recevez deux cartes.', en: 'Bet, then receive two cards.' }, { fr: 'Tirer (carte), rester, doubler ou séparer selon votre main.', en: 'Hit, stand, double or split based on your hand.' }, { fr: 'Le croupier tire jusqu’à 17. Un blackjack naturel paie 3:2.', en: 'The dealer draws to 17. A natural blackjack pays 3:2.' }], tips: { fr: 'Restez à 17 ou plus ; doublez à 11 contre une carte faible.', en: 'Stand on 17 or more; double on 11 against a weak dealer card.' } },
  { id: 'poker', icon: '♠️', name: { fr: 'Poker (Texas Hold’em)', en: 'Poker (Texas Hold’em)' }, goal: { fr: 'Composez la meilleure main de 5 cartes.', en: 'Make the best five-card hand.' }, steps: [{ fr: 'Misez le blind, recevez deux cartes privées.', en: 'Post the blind and receive two hole cards.' }, { fr: 'Misez, suivez, relancez ou couchez-vous avant et après le flop.', en: 'Bet, call, raise or fold before and after the flop.' }, { fr: 'Le plus fort au showdown remporte le pot.', en: 'The strongest hand at showdown wins the pot.' }], tips: { fr: 'La position au bouton est un avantage : jouez plus large en fin de tour.', en: 'The button position is an edge: play more hands late.' } },
  { id: 'craps', icon: '🎲', name: { fr: 'Craps', en: 'Craps' }, goal: { fr: 'Passez le point ou tenez le come-out.', en: 'Make the point or win the come-out roll.' }, steps: [{ fr: 'Misez sur Pass (avec le lanceur) ou Don’t Pass.', en: 'Bet on Pass (with the shooter) or Don’t Pass.' }, { fr: 'Au come-out, un 7 ou 11 gagne Pass, un 2, 3 ou 12 le perd.', en: 'On come-out, 7 or 11 wins Pass; 2, 3 or 12 loses it.' }, { fr: 'Sinon le total devient le point : il faut le refaire avant un 7.', en: 'Otherwise the total becomes the point: roll it again before a 7.' }], tips: { fr: 'Pass + odds est la mise la plus sûre du craps.', en: 'Pass plus odds is the safest craps bet.' } },
  { id: 'baccarat', icon: '🎴', name: { fr: 'Baccara', en: 'Baccarat' }, goal: { fr: 'Misez sur le Joueur, la Banque ou l’Égalité.', en: 'Bet on Player, Banker or Tie.' }, steps: [{ fr: 'Choisissez votre camp et misez.', en: 'Pick your side and bet.' }, { fr: 'Le camp le plus proche de 9 remporte la main (les dizaines comptent pour 0).', en: 'The side closest to 9 wins (tens count as 0).' }, { fr: 'La Banque paie légèrement moins à cause de la commission.', en: 'Banker pays slightly less because of commission.' }], tips: { fr: 'Le Baccara a l’avantage maison le plus faible du casino.', en: 'Baccarat has the lowest house edge in the casino.' } },
  { id: 'bingo', icon: '🟡', name: { fr: 'Bingo', en: 'Bingo' }, goal: { fr: 'Complétez une ligne ou une carte.', en: 'Complete a line or a full card.' }, steps: [{ fr: 'Achetez une carte et lancez le tirage.', en: 'Buy a card and start the draw.' }, { fr: 'Les numéros tirés cochent votre carte automatiquement.', en: 'Drawn numbers mark your card automatically.' }, { fr: 'Une ligne complète paie, la carte pleine paie davantage.', en: 'A full line pays; a full card pays more.' }], tips: { fr: 'Plus de cartes = plus de chances, mais mise plus élevée.', en: 'More cards means more chances, but a higher stake.' } },
  { id: 'videopoker', icon: '🖥️', name: { fr: 'Poker vidéo', en: 'Video poker' }, goal: { fr: 'Obtenez une main payante contre le distributeur.', en: 'Make a paying hand against the machine.' }, steps: [{ fr: 'Misez et recevez cinq cartes.', en: 'Bet and receive five cards.' }, { fr: 'Gardez les cartes utiles, remplacez les autres.', en: 'Hold useful cards, replace the rest.' }, { fr: 'La table des gains indique le paiement de chaque main.', en: 'The paytable shows what each hand pays.' }], tips: { fr: 'Gardez toujours une paire de valets ou plus.', en: 'Always hold a pair of jacks or better.' } },
  { id: 'slots', icon: '🎰', name: { fr: 'Machines à sous', en: 'Slot machines' }, goal: { fr: 'Alignez les symboles sur les lignes actives.', en: 'Line up matching symbols on active paylines.' }, steps: [{ fr: 'Réglez la mise et les lignes.', en: 'Set the bet and the lines.' }, { fr: 'Lancez les rouleaux ; les symboles identiques paient.', en: 'Spin the reels; matching symbols pay.' }, { fr: 'Les tours bonus et jackpots virtuels s’activent au hasard.', en: 'Bonus rounds and virtual jackpots trigger at random.' }], tips: { fr: 'Jouez toutes les lignes pour ne pas manquer un gain.', en: 'Play all lines so you do not miss a win.' } },
  { id: 'keno', icon: '🔢', name: { fr: 'Keno', en: 'Keno' }, goal: { fr: 'Devinez les numéros tirés.', en: 'Guess the drawn numbers.' }, steps: [{ fr: 'Choisissez de 1 à 10 numéros.', en: 'Pick 1 to 10 numbers.' }, { fr: 'Le tirage sort 20 boules.', en: 'Twenty balls are drawn.' }, { fr: 'Plus vous trouvez de numéros, plus le gain est élevé.', en: 'The more numbers you match, the higher the payout.' }], tips: { fr: 'Jouer peu de numéros donne des gains plus fréquents.', en: 'Fewer picks give more frequent, smaller wins.' } },
  { id: 'wheel', icon: '🎯', name: { fr: 'Roue de la fortune', en: 'Fortune wheel' }, goal: { fr: 'Faites tourner la roue et remportez le lot pointé.', en: 'Spin the wheel and win the pointed prize.' }, steps: [{ fr: 'Payez la mise pour lancer la roue.', en: 'Pay the fee to spin the wheel.' }, { fr: 'La roue s’arrête sur une case : multiplicateur, bonus ou perte.', en: 'The wheel stops on a slice: multiplier, bonus or loss.' }], tips: { fr: 'Les cases rares rapportent beaucoup plus.', en: 'Rare slices pay much more.' } },
  { id: 'sicbo', icon: '🎲', name: { fr: 'Sic Bo', en: 'Sic Bo' }, goal: { fr: 'Pariez sur le résultat de trois dés.', en: 'Bet on the result of three dice.' }, steps: [{ fr: 'Choisissez Grande (11-17) ou Petite (4-10), ou un total précis.', en: 'Choose Big (11-17) or Small (4-10), or an exact total.' }, { fr: 'Les triples font perdre les paris Grande/Petite.', en: 'Triples lose Big/Small bets.' }], tips: { fr: 'Grande/Petite paie 1:1 avec une probabilité proche de 50 %.', en: 'Big/Small pays 1:1 with close to 50% odds.' } },
];
export function gameHelp(id: string): GameHelp | undefined { return GAME_HELP.find((g) => g.id === id); }

// ------------------------------------------------------------------ REPLAY : CAPTURE AUTOMATIQUE
export const REPLAY_GAMES = ['roulette', 'blackjack', 'poker', 'craps'] as const;
export type CapturedGame = (typeof REPLAY_GAMES)[number];
export interface ReplaySource { game: string; label?: string; bet: number; win: number; net: number; detail?: string; at: number }
export function isReplayableGame(game: string): game is CapturedGame {
  return (REPLAY_GAMES as readonly string[]).includes(game);
}
/**
 * Construit les étapes d'un replay à partir d'un coup réel enregistré par le profil
 * (roulette, blackjack, poker, craps). Déterministe et testable.
 */
export function buildReplaySteps(entry: ReplaySource, lang: Lang = 'fr'): Array<{ label: string; detail: string; pot?: number; win?: number }> {
  const game = isReplayableGame(entry.game) ? entry.game : 'roulette';
  const bet = Math.max(0, Math.round(entry.bet));
  const win = Math.max(0, Math.round(entry.win));
  const detail = (entry.detail ?? '').slice(0, 120);
  const name = (_k: string, fr: string, en: string) => L(lang, fr, en);
  const gameLabel: Record<CapturedGame, string> = {
    roulette: name('roulette', 'Roulette', 'Roulette'),
    blackjack: name('blackjack', 'Blackjack', 'Blackjack'),
    poker: name('poker', 'Poker', 'Poker'),
    craps: name('craps', 'Craps', 'Craps'),
  };
  const betStep = name('bet', `Mise placée : ${bet} RC`, `Bet placed: ${bet} RC`);
  const playStep: Record<CapturedGame, string> = {
    roulette: name('play', 'La roue tourne et la bille s’arrête', 'The wheel spins and the ball lands'),
    blackjack: name('play', 'Distribution des cartes et décision du joueur', 'Cards dealt and player decision'),
    poker: name('play', 'Mise, flop, turn et rivière', 'Bet, flop, turn and river'),
    craps: name('play', 'Lancer des dés', 'Dice roll'),
  };
  const resultDetail = detail || name('result', win > 0 ? `Gain : ${win} RC` : 'Aucun gain sur ce coup', win > 0 ? `Win: ${win} RC` : 'No win on this round');
  const steps: Array<{ label: string; detail: string; pot?: number; win?: number }> = [
    { label: betStep, detail: `${gameLabel[game]} · ${name('mise', 'mise', 'bet')} ${bet} RC`, pot: bet },
    { label: playStep[game], detail: entry.label ? `${entry.label}`.slice(0, 80) : gameLabel[game] },
    { label: name('result', 'Résultat du coup', 'Round result'), detail: resultDetail, win },
    { label: name('payout', 'Crédit des gains', 'Winnings credited'), detail: win > 0 ? `+${win} RC` : '0 RC', win },
  ];
  if (entry.net < 0) steps.splice(3, 0, { label: name('net', 'Bilan du coup', 'Round balance'), detail: `${entry.net} RC`, win: 0 });
  return steps;
}
/** Un coup n'est capturé qu'une fois (identifiant de l'entrée d'historique). */
export function replayIdForEntry(entry: Pick<HistoryEntry, 'id' | 'at'>): string { return `rp-auto-${entry.id || entry.at.toString(36)}`; }
