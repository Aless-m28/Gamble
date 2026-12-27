import { create } from 'zustand';
import { detectDefaultQuality, isTouchDevice, loadQualityMode, saveQualityMode, type QualityLevel, type QualityMode } from '../config/settings';
import { L } from '../polish/polish';
import { usePolish } from '../polish/polishStore';
import type { RoomZone } from '../data/rooms';
import type { TableInfo } from '../three/scenes/rooms/types';
import type { P12GameId } from '../games/p12/games';
import { useShop39Store } from '../games/phase39/shop39Store';
import { bankBalance, bankSpend, isDemoActive } from '../economy/bank';
import { barDrink, DEFAULT_DRINK_ID, type BarDrinkId } from './barDrinks';
import { SUNBED_SPOTS } from './seatSpots';
import { careerXpMultiplierAt, drinkPriceAt, isHappyHour } from '../events/casinoEvents';
import { recordSoireesEvent } from '../events/soireesCareer';

export interface P12OpenState {
  game: P12GameId;
  tableId?: string;
}

/** Jeux du Salon Astral ouverts depuis la 3D (Phase 14). */
export type AstralGameId = 'astral-cascade' | 'astral-bonus';

/** Phase 38 : siège ou bassin où le joueur est installé (bar, piscine, transat). */
export type SeatKind = 'bar' | 'pool' | 'sunbed';

/** Bonus d'XP de carrière temporaire offert par une boisson du bar. */
export interface DrinkXpBuff {
  percent: number;
  until: number;
  drinkName: string;
}

/** Prix d'un verre commandé au bar (Royal Chips, débités du solde). */
export const DRINK_PRICE = 25;

/** Répliques du barman (ambiance pure, aucun effet sur le solde). */
export const BAR_LINES: readonly string[] = [
  'Le barman : « Un cocktail maison ? Il est sans alcool, comme tout ici. »',
  'Le barman : « Belle soirée au Royale. Les tables paient bien, dit-on. »',
  'Le barman : « Mon secret ? Des glaçons taillés et beaucoup de patience. »',
  'Le barman : « Le Lagon est ouvert, si vous voulez vous détendre. »',
  'Le barman : « On m’a dit que la Roue de la Fortune tournait bien ce soir. »',
];

export type Screen = 'menu' | 'playing';
/** Phase 41 — onglets du hub Tournoi en direct / Événements / Suivi. */
export type Phase41Tab = 'tournament' | 'events' | 'tracking';
export type PanelId =
  | 'credits' | 'pause' | 'map' | 'online'
  | 'profile' | 'wallet' | 'leaderboard' | 'missions' | 'achievements' | 'shop'
  | 'career'
  | 'league'
  | null;

export interface InteractionPrompt {
  id: string;
  label: string;
  machineId?: string;
}

export interface GameUiState {
  screen: Screen;
  loadingProgress: number;
  loadingLabel: string;
  paused: boolean;
  panel: PanelId;
  /** Phase 37 : origine de l'onglet voyage rapide (plan) — 'pause' ou 'direct' (bouton HUD / touche T). */
  mapOrigin: 'direct' | 'pause';
  prompt: InteractionPrompt | null;
  quality: QualityLevel;
  /** Mode choisi : « auto » (adaptatif) ou un palier fixe. */
  qualityMode: QualityMode;
  /** Panneau de diagnostic des performances visible (aussi via ?perf=1). */
  perfVisible: boolean;
  isTouch: boolean;
  pointerLocked: boolean;
  error: string | null;
  /** Salle (ou couloir) où se trouve le joueur. */
  room: RoomZone | null;
  /** Étape 3 : niveau où se trouve le joueur (0 = rez-de-chaussée, 1 = étage). */
  playerFloor: 0 | 1;
  /** Fiche d'une table / objet dont le jeu arrive à la Phase 4. */
  phase4: TableInfo | null;
  /** Table Phase 13 ouverte : jeu p12 affiché par-dessus la salle. */
  p12: P12OpenState | null;
  /** Jeu du Salon Astral ouvert (Phase 14) : Cascade Astrale 243 ou Tour de bonus Astral. */
  astral: AstralGameId | null;
  /** Phase 24 — Roue de la Fortune du hall ouverte. */
  fortuneWheel: boolean;
  /** Phase 30 — jeu de table ouvert depuis une table 3D (Pai Gow, Chemin de fer). */
  p29: { game: 'paigow' | 'chemin'; tableId: string } | null;
  /** Phase 48 — table du Stud (Three Card Poker ou Let It Ride) ouverte en 3D. */
  stud: { game: 'threecard' | 'letitride'; tableId: string } | null;
  /** Étape 2 — table du Cercle (Caribbean Stud ou Casino War) ouverte en 3D. */
  cercle: { game: 'caribbeanstud' | 'casinowar'; tableId: string } | null;
  /** Phase 31 — guichet de la Banque Royale ouvert. */
  bank: boolean;
  /** Phase 34 — Grand Quiz du Royal (Studio) et Blackjack Switch (salle des tables). */
  quiz: boolean;
  bjSwitch: boolean;
  /** Phase 35 — La Vente aux enchères, Cascades et Baccarat Royal. */
  auction: boolean;
  cascades: boolean;
  baccaratRoyal: boolean;
  /** Phase 41 — hub Tournoi Royal en direct / Événements saisonniers / Suivi (ouvert par-dessus la scène). */
  p41: Phase41Tab | null;
  /** Phase 25 — fondu de passage de salle (jeton incrémenté à chaque changement). */
  roomFadeToken: number;
  lastRoomPrepMs: number;
  /** Phase 38 — siège au bar (« bar ») ou dans le bassin du Lagon (« pool »), null debout. */
  seat: SeatKind | null;
  /** Tabouret du bar occupé (0, 1 ou 2). */
  seatSpot: number;
  /** Mode détente dans le bassin (respiration lente, caméra inclinée). */
  poolRelax: boolean;
  /** Nombre de verres commandés au bar (bonus d'ambiance affiché). */
  barDrinks: number;
  /** Verres offerts au client voisin du bar. */
  barGiftDrinks: number;
  /** Bonus d'XP de carrière temporaire (boisson du bar), null si aucun. */
  drinkXpBuff: DrinkXpBuff | null;
  /** Dernier message du siège (verre servi, réplique du barman, insuffisance…). */
  seatMessage: string | null;

  // actions
  setScreen: (screen: Screen) => void;
  setLoading: (progress: number, label: string) => void;
  enterGame: () => void;
  goToMenu: () => void;
  setPaused: (paused: boolean) => void;
  openPanel: (panel: PanelId) => void;
  closePanel: () => void;
  /** Phase 37 : ouvre le voyage rapide (plan) ; le rappelle pour le refermer. */
  toggleFastTravel: () => void;
  setPrompt: (prompt: InteractionPrompt | null) => void;
  setQuality: (quality: QualityLevel) => void;
  /** Baisse/remonte automatique : change le palier sans quitter le mode Auto. */
  setAutoQuality: (quality: QualityLevel) => void;
  setQualityMode: (mode: QualityMode) => void;
  setPerfVisible: (visible: boolean) => void;
  setPointerLocked: (locked: boolean) => void;
  setError: (error: string | null) => void;
  startGameLoading: () => void;
  setRoom: (room: RoomZone | null) => void;
  setPlayerFloor: (floor: 0 | 1) => void;
  openPhase4: (info: TableInfo) => void;
  closePhase4: () => void;
  openP12: (game: P12GameId, tableId?: string) => void;
  closeP12: () => void;
  openAstral: (game: AstralGameId) => void;
  closeAstral: () => void;
  openFortuneWheel: () => void;
  closeFortuneWheel: () => void;
  openP29: (game: 'paigow' | 'chemin', tableId: string) => void;
  closeP29: () => void;
  openStud: (game: 'threecard' | 'letitride', tableId: string) => void;
  closeStud: () => void;
  openCercle: (game: 'caribbeanstud' | 'casinowar', tableId: string) => void;
  closeCercle: () => void;
  openBank: () => void;
  closeBank: () => void;
  openQuiz: () => void;
  closeQuiz: () => void;
  openSwitch: () => void;
  closeSwitch: () => void;
  openAuction: () => void;
  closeAuction: () => void;
  openCascades: () => void;
  closeCascades: () => void;
  openBaccaratRoyal: () => void;
  closeBaccaratRoyal: () => void;
  openP41: (tab: Phase41Tab) => void;
  closeP41: () => void;
  notifyRoomSwitch: (prepMs: number) => void;
  /** Phase 38 — s'asseoir au bar sur un tabouret libre (0..2). */
  sitAtBar: (spot: number) => void;
  /** Phase 38 — entrer dans le bassin du Lagon. */
  enterPool: () => void;
  /** S'allonger sur un transat du Lagon (0..3). */
  sitAtSunbed: (spot: number) => void;
  /** Passer au transat suivant sans se lever. */
  nextSunbed: () => void;
  /** Phase 38 — se lever du bar, du transat ou sortir du bassin. */
  leaveSeat: () => void;
  /** Phase 38 — commander une boisson au bar (carte BAR_DRINKS, défaut cocktail 25 RC). */
  orderDrink: (drinkId?: BarDrinkId) => boolean;
  /** Bonus d'XP de carrière si un bonus de boisson est encore actif (sinon 0). */
  applyDrinkXp: (xpGained: number, now?: number) => { bonus: number; percent: number; drinkName: string } | null;
  /** Phase 38 — discuter avec le barman (réplique d'ambiance). */
  talkToBarman: () => void;
  /** Phase 38 — se détendre dans le bassin (respiration lente). */
  togglePoolRelax: () => void;
}

const initialQualityMode: QualityMode = loadQualityMode('auto');
const initialPerfVisible =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('perf');

export const useGameStore = create<GameUiState>((set, get) => ({
  screen: 'menu',
  loadingProgress: 0,
  loadingLabel: 'Préparation du casino…',
  paused: false,
  panel: null,
  mapOrigin: 'direct',
  prompt: null,
  quality: initialQualityMode === 'auto' ? detectDefaultQuality() : initialQualityMode,
  qualityMode: initialQualityMode,
  perfVisible: initialPerfVisible,
  isTouch: isTouchDevice(),
  pointerLocked: false,
  error: null,
  room: null,
  playerFloor: 0,
  phase4: null,
  p12: null,
  astral: null,
  fortuneWheel: false,
  p29: null,
  stud: null,
  cercle: null,
  bank: false,
  quiz: false,
  bjSwitch: false,
  auction: false,
  cascades: false,
  baccaratRoyal: false,
  p41: null as Phase41Tab | null,
  roomFadeToken: 0,
  lastRoomPrepMs: 0,
  seat: null,
  seatSpot: 1,
  poolRelax: false,
  barDrinks: 0,
  barGiftDrinks: 0,
  drinkXpBuff: null,
  seatMessage: null,

  setScreen: (screen) => set({ screen }),
  setLoading: (loadingProgress, loadingLabel) => set({ loadingProgress, loadingLabel }),
  enterGame: () => set({ screen: 'playing', paused: false, panel: null }),
  goToMenu: () => set({ screen: 'menu', paused: false, panel: null, prompt: null, phase4: null, p12: null, astral: null, fortuneWheel: false, p29: null, stud: null, cercle: null, bank: false, quiz: false, bjSwitch: false, auction: false, cascades: false, baccaratRoyal: false, p41: null, seat: null, poolRelax: false, seatMessage: null }),
  setPaused: (paused) =>
    set((s) => ({
      paused,
      // La pause n'ouvre le menu que si aucun panneau n'est déjà ouvert.
      panel: paused ? (s.panel === 'credits' || s.panel === 'map' ? s.panel : 'pause') : null,
    })),
  openPanel: (panel) =>
    set((s) => ({
      panel,
      paused: panel !== null,
      mapOrigin: panel === 'map' && s.panel === 'pause' ? 'pause' : 'direct',
    })),
  closePanel: () => set({ panel: null, paused: false }),
  toggleFastTravel: () => {
    const s = get();
    // Un jeu ou un panneau plein écran (banque, quiz, table Phase 12, roue…) garde la priorité : T n'ouvre pas le plan par-dessus.
    if (s.bank || s.phase4 || s.p12 || s.astral || s.fortuneWheel || s.p29 || s.stud || s.cercle || s.quiz || s.bjSwitch || s.auction || s.cascades || s.baccaratRoyal || s.p41) return;
    set(s.panel === 'map' ? { panel: null, paused: false } : { panel: 'map', paused: true, mapOrigin: 'direct' });
  },
  setPrompt: (prompt) => {
    const current = get().prompt;
    if (current?.id === prompt?.id && current?.label === prompt?.label) return;
    set({ prompt });
  },
  setQuality: (quality) => {
    saveQualityMode(quality);
    set({ quality, qualityMode: quality });
  },
  setAutoQuality: (quality) => set({ quality }),
  setQualityMode: (mode) => {
    saveQualityMode(mode);
    if (mode === 'auto') set({ qualityMode: 'auto' });
    else set({ qualityMode: mode, quality: mode });
  },
  setPerfVisible: (perfVisible) => set({ perfVisible }),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setError: (error) => set({ error }),
  startGameLoading: () => set({ loadingProgress: 0, loadingLabel: 'Préparation du casino…' }),
  setRoom: (room) => set({ room }),
  setPlayerFloor: (playerFloor) => set({ playerFloor }),
  openPhase4: (phase4) => set({ phase4, paused: true }),
  openStud: (game, tableId) => set({ stud: { game, tableId }, paused: true, panel: null }),
  closeStud: () => set({ stud: null, paused: false }),
  openCercle: (game, tableId) => set({ cercle: { game, tableId }, paused: true, panel: null }),
  closeCercle: () => set({ cercle: null, paused: false }),
  openBank: () => set({ bank: true, paused: true, panel: null }),
  closeBank: () => set({ bank: false, paused: false }),
  openQuiz: () => set({ quiz: true, paused: true, panel: null }),
  closeQuiz: () => set({ quiz: false, paused: false }),
  openSwitch: () => set({ bjSwitch: true, paused: true, panel: null }),
  closeSwitch: () => set({ bjSwitch: false, paused: false }),
  openAuction: () => set({ auction: true, paused: true, panel: null }),
  closeAuction: () => set({ auction: false, paused: false }),
  openCascades: () => set({ cascades: true, paused: true, panel: null }),
  closeCascades: () => set({ cascades: false, paused: false }),
  openBaccaratRoyal: () => set({ baccaratRoyal: true, paused: true, panel: null }),
  closeBaccaratRoyal: () => set({ baccaratRoyal: false, paused: false }),
  openP41: (p41) => set({ p41, paused: true, panel: null }),
  closeP41: () => set({ p41: null, paused: false }),
  closePhase4: () => set({ phase4: null, paused: false }),
  openP12: (game, tableId) => set({ p12: { game, tableId }, astral: null, paused: true }),
  closeP12: () => set({ p12: null, paused: false }),
  openAstral: (game) => set({ astral: game, p12: null, paused: true }),
  closeAstral: () => set({ astral: null, paused: false }),
  openFortuneWheel: () => set({ fortuneWheel: true, paused: true, panel: null }),
  closeFortuneWheel: () => set({ fortuneWheel: false, paused: false }),
  openP29: (game, tableId) => set({ p29: { game, tableId }, paused: true, panel: null }),
  closeP29: () => set({ p29: null, paused: false }),
  notifyRoomSwitch: (prepMs) => set((st) => ({ roomFadeToken: st.roomFadeToken + 1, lastRoomPrepMs: Math.max(0, prepMs) })),
  sitAtBar: (spot) => {
    const s = get();
    if (s.bank || s.phase4 || s.p12 || s.astral || s.fortuneWheel || s.p29 || s.stud || s.cercle || s.quiz || s.bjSwitch || s.auction || s.cascades || s.baccaratRoyal || s.p41) return;
    set({ seat: 'bar', seatSpot: Math.max(0, Math.min(2, Math.round(spot))), poolRelax: false, seatMessage: null, paused: false, panel: null });
  },
  enterPool: () => {
    const s = get();
    if (s.bank || s.phase4 || s.p12 || s.astral || s.fortuneWheel || s.p29 || s.stud || s.cercle || s.quiz || s.bjSwitch || s.auction || s.cascades || s.baccaratRoyal || s.p41) return;
    set({ seat: 'pool', poolRelax: false, seatMessage: null, paused: false, panel: null });
  },
  sitAtSunbed: (spot) => {
    const s = get();
    if (s.bank || s.phase4 || s.p12 || s.astral || s.fortuneWheel || s.p29 || s.stud || s.cercle || s.quiz || s.bjSwitch || s.auction || s.cascades || s.baccaratRoyal || s.p41) return;
    set({
      seat: 'sunbed',
      seatSpot: Math.max(0, Math.min(SUNBED_SPOTS.length - 1, Math.round(spot))),
      poolRelax: false,
      seatMessage: null,
      paused: false,
      panel: null,
    });
  },
  nextSunbed: () => {
    const s = get();
    if (s.seat !== 'sunbed') return;
    set({ seatSpot: (s.seatSpot + 1) % SUNBED_SPOTS.length, seatMessage: null });
  },
  leaveSeat: () => set({ seat: null, poolRelax: false, seatMessage: null }),
  orderDrink: (drinkId = DEFAULT_DRINK_ID) => {
    const s = get();
    if (s.seat !== 'bar') return false;
    const drink = barDrink(drinkId);
    const now = Date.now();
    // Étape 2 — Happy Hour : le prix des boissons est divisé par deux, et le bonus
    // d'XP de carrière de la boisson est doublé. Hors événement, rien ne change.
    const happyHour = isHappyHour(now);
    const price = drinkPriceAt(drink.price, now);
    const xpPercent = drink.effect.kind === 'xp'
      ? Math.round(drink.effect.percent * careerXpMultiplierAt('bar', now))
      : 0;
    // Phase 39 — verre offert acheté à la boutique : le barman sert sans débiter les RC (jamais en démo).
    if (drink.id === DEFAULT_DRINK_ID && !isDemoActive() && useShop39Store.getState().consumeKind('verre')) {
      const n = s.barDrinks + 1;
      const eff = drink.effect.kind === 'xp' ? `, XP de carrière +${xpPercent} % pendant ${drink.effect.minutes} min${happyHour ? L(usePolish.getState().lang, ' (Happy Hour : bonus doublé)', ' (Happy Hour: double bonus)') : ''}` : '';
      const buff = drink.effect.kind === 'xp' ? { percent: xpPercent, until: now + drink.effect.minutes * 60_000, drinkName: drink.name } : s.drinkXpBuff;
      set({ barDrinks: n, drinkXpBuff: buff, seatMessage: `Le barman vous offre votre verre (verre offert de la Boutique) : ambiance +1${eff} (${n} verre${n > 1 ? 's' : ''} au total).` });
      // Étape 3 — succès « Rendez-vous au bar » : boisson pendant un Happy Hour.
      if (happyHour) recordSoireesEvent('happyDrinks');
      return true;
    }
    // Lot 51 — en démo, le verre se paie avec le solde démo (jamais le vrai portefeuille).
    if (bankBalance() < price) {
      set({ seatMessage: `Solde insuffisant : ${drink.name} coûte ${price} RC.` });
      return false;
    }
    const label = happyHour ? `Verre au bar (Happy Hour) — ${drink.name}` : `Verre au bar — ${drink.name}`;
    const paid = bankSpend(price, label, 'purchase');
    if (!paid) {
      set({ seatMessage: 'La commande n’a pas pu être réglée.' });
      return false;
    }
    const n = s.barDrinks + 1;
    if (drink.effect.kind === 'xp') {
      const buff: DrinkXpBuff = { percent: xpPercent, until: now + drink.effect.minutes * 60_000, drinkName: drink.name };
      const hh = happyHour ? L(usePolish.getState().lang, ' (Happy Hour : prix à moitié, bonus doublé)', ' (Happy Hour: half price, double bonus)') : '';
      set({ barDrinks: n, drinkXpBuff: buff, seatMessage: `Le barman sert votre ${drink.name} : ambiance +1, XP de carrière +${xpPercent} % pendant ${drink.effect.minutes} min${hh} (${n} verre${n > 1 ? 's' : ''}).` });
    } else {
      const hh = happyHour ? L(usePolish.getState().lang, ' (Happy Hour : prix à moitié)', ' (Happy Hour: half price)') : '';
      set({ barDrinks: n, barGiftDrinks: s.barGiftDrinks + 1, seatMessage: `Vous offrez une ${drink.name} au client voisin : il lève son verre, ambiance +1${hh} (${n} verre${n > 1 ? 's' : ''}).` });
    }
    // Étape 3 — succès « Rendez-vous au bar » : boisson pendant un Happy Hour.
    if (happyHour) recordSoireesEvent('happyDrinks');
    return true;
  },
  applyDrinkXp: (xpGained, now = Date.now()) => {
    const buff = get().drinkXpBuff;
    if (!buff) return null;
    if (buff.until <= now) {
      set({ drinkXpBuff: null });
      return null;
    }
    if (xpGained <= 0) return null;
    const bonus = Math.round((xpGained * buff.percent) / 100);
    if (bonus <= 0) return null;
    return { bonus, percent: buff.percent, drinkName: buff.drinkName };
  },
  talkToBarman: () => {
    const s = get();
    if (s.seat !== 'bar') return;
    const line = BAR_LINES[Math.floor(Math.random() * BAR_LINES.length)] ?? BAR_LINES[0]!;
    set({ seatMessage: line });
  },
  togglePoolRelax: () => {
    const s = get();
    if (s.seat !== 'pool') return;
    set({
      poolRelax: !s.poolRelax,
      seatMessage: !s.poolRelax
        ? 'Vous fermez les yeux : respiration lente, l’eau clapote doucement.'
        : 'Vous rouvrez les yeux : le Lagon s’étend devant vous.',
    });
  },
}));
