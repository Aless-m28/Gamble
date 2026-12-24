import { getRoom, roomFloorY, type RoomId } from './rooms';
import { placementFor, transformPointAroundCenter, transformYaw } from './roomPlacement';
import { P12_GAME_NAMES, type P12GameId } from '../games/p12/games';

/**
 * Tables et objets interactifs des salles (hors machines à sous).
 * Les jeux associés arrivent à la Phase 4 : l'invite affiche le nom et la règle
 * en une ligne, puis un état clairement annoncé « disponible à la Phase 4 ».
 */
export type TableKind =
  | 'blackjack'
  | 'poker'
  | 'roulette'
  | 'craps'
  | 'baccarat'
  | 'bar'
  | 'fountain'
  | 'stage'
  | 'reception'
  | 'vitrine'
  | 'lounge'
  | 'wheel'
  | 'highcard'
  | 'sicbo'
  | 'keno'
  | 'lottery'
  | 'challenge'
  | 'barstop'
  | 'target'
  | 'p12'
  | 'paigow'
  | 'cheminfer'
  | 'quiz'
  | 'switch'
  | 'auction'
  | 'cascades'
  | 'baccarat-royal'
  | 'threecard'
  | 'letitride'
  | 'caribbeanstud'
  | 'casinowar';

export interface TableDef {
  id: string;
  room: RoomId;
  kind: TableKind;
  /** Nom affiché dans l'invite et la fiche. */
  name: string;
  /** Règle du jeu en une ligne. */
  rules: string;
  /** Phase 30 — table 3D d'un jeu de la Phase 29 (Pai Gow ou Chemin de fer). */
  p29Game?: 'paigow' | 'chemin';
  /** Position au sol [x, z] dans la salle. */
  position: [number, number];
  /** Orientation du modèle (radians). */
  rotationY: number;
  /** Jeu Phase 13 joué sur cette table (Salon Astral, Taverne du Pirate). */
  p12Game?: P12GameId;
}

export const TABLE_LIST: readonly TableDef[] = [
  // ---------------------------------------------------------------- Hall
  {
    id: 'hall-reception',
    room: 'hall',
    kind: 'reception',
    name: 'Accueil du Royale Casino',
    rules: 'Informations, plan du casino et retour au hall principal.',
    position: [0, 20.3],
    rotationY: Math.PI,
  },

  // ---------------------------------------------------------------- Blackjack
  {
    id: 'bj-1',
    room: 'blackjack',
    kind: 'blackjack',
    name: 'Table de blackjack n°1',
    rules: '21 sans dépasser ; le croupier tire à 16 et reste à 17 ; blackjack naturel 3:2.',
    position: [-17.2, -11.5],
    rotationY: 0,
  },
  {
    id: 'bj-2',
    room: 'blackjack',
    kind: 'blackjack',
    name: 'Table de blackjack n°2',
    rules: '21 sans dépasser ; le croupier tire à 16 et reste à 17 ; blackjack naturel 3:2.',
    position: [-13.4, -17],
    rotationY: 0,
  },
  {
    id: 'switch-1',
    room: 'blackjack',
    kind: 'switch',
    name: 'Table de Blackjack Switch',
    rules: 'Deux mains, échange de la seconde carte, blackjack 1:1, le 22 du croupier pousse.',
    position: [-12.9, -22.5],
    rotationY: 0,
  },
  {
    id: 'bj-3',
    room: 'blackjack',
    kind: 'blackjack',
    name: 'Table de blackjack n°3',
    rules: '21 sans dépasser ; le croupier tire à 16 et reste à 17 ; blackjack naturel 3:2.',
    position: [-17.2, -22.5],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Poker
  {
    id: 'pk-1',
    room: 'poker',
    kind: 'poker',
    name: 'Table de poker n°1',
    rules: 'Meilleure combinaison de 5 cartes ; Texas Hold’em, deux cartes privées.',
    position: [-8.4, -11.5],
    rotationY: 0,
  },
  {
    id: 'pk-2',
    room: 'poker',
    kind: 'poker',
    name: 'Table de poker n°2',
    rules: 'Meilleure combinaison de 5 cartes ; Texas Hold’em, deux cartes privées.',
    position: [-4.6, -17.5],
    rotationY: 0,
  },
  {
    id: 'pk-3',
    room: 'poker',
    kind: 'poker',
    name: 'Table de poker n°3',
    rules: 'Meilleure combinaison de 5 cartes ; Texas Hold’em, deux cartes privées.',
    position: [-8.4, -22.5],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Roulette
  {
    id: 'rl-1',
    room: 'roulette',
    kind: 'roulette',
    name: 'Table de roulette n°1',
    rules: 'Roulette européenne 37 numéros, perte simple : le zéro fait perdre toutes les mises.',
    position: [0.6, -12],
    rotationY: 0,
  },
  {
    id: 'rl-2',
    room: 'roulette',
    kind: 'roulette',
    name: 'Table de roulette n°2',
    rules: 'Roulette européenne 37 numéros, perte simple : le zéro fait perdre toutes les mises.',
    position: [5.4, -12],
    rotationY: 0,
  },
  {
    id: 'rl-3',
    room: 'roulette',
    kind: 'roulette',
    name: 'Grande roulette du Royale',
    rules: 'Roulette européenne 37 numéros, perte simple : le zéro fait perdre toutes les mises.',
    position: [3, -21],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Craps
  {
    id: 'cr-1',
    room: 'craps',
    kind: 'craps',
    name: 'Table de craps n°1',
    rules: '7 ou 11 au premier jet gagne ; 2, 3 ou 12 perd ; sinon le point est relancé.',
    position: [12.5, -13],
    rotationY: 0,
  },
  {
    id: 'cr-2',
    room: 'craps',
    kind: 'craps',
    name: 'Table de craps n°2',
    rules: '7 ou 11 au premier jet gagne ; 2, 3 ou 12 perd ; sinon le point est relancé.',
    position: [12.5, -22],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Phase 4c : autres jeux
  {
    id: 'pk-highcard',
    room: 'poker',
    kind: 'highcard',
    name: 'Table High Card',
    rules: 'Duel de cartes contre le croupier : la plus haute carte gagne, égalité remboursée.',
    position: [-4.2, -7.3],
    rotationY: 0,
  },
  {
    id: 'cr-sicbo',
    room: 'craps',
    kind: 'sicbo',
    name: 'Table de Sic Bo',
    rules: 'Trois dés : Petit/Grand, Somme, Brelan, Paire et Simple numéro.',
    position: [12.5, -17.3],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Phase 13 : Salon Astral
  {
    id: 'astral-roulette-fr',
    room: 'astral',
    kind: 'p12',
    p12Game: 'roulette-fr',
    name: 'Roulette française · Salon Astral',
    rules: 'Roulette française 37 numéros : La Partage ou En Prison sur le zéro.',
    position: [43.4, -13],
    rotationY: 0,
  },
  {
    id: 'astral-double-exposure',
    room: 'astral',
    kind: 'p12',
    p12Game: 'double-exposure',
    name: 'Blackjack Double Exposure · Salon Astral',
    rules: 'Les deux cartes du croupier sont visibles ; 21 sans dépasser.',
    position: [47, -18.5],
    rotationY: 0,
  },
  {
    id: 'astral-cascade-243',
    room: 'astral',
    kind: 'p12',
    p12Game: 'cascade-243',
    name: 'Cascade 243 · Salon Astral',
    rules: '5 rouleaux, 3 rangées, 243 façons de gagner et cascades successives.',
    position: [50.6, -13],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Phase 13 : Taverne du Pirate
  {
    id: 'taverne-kraken-dice',
    room: 'taverne',
    kind: 'p12',
    p12Game: 'kraken-dice',
    name: 'Dé du Kraken · Taverne du Pirate',
    rules: '3 dés : Tentacule ×8, Kraken ×4, Tempête ×2, Trésor ×3.',
    position: [57.4, -13],
    rotationY: 0,
  },
  {
    id: 'taverne-war',
    room: 'taverne',
    kind: 'p12',
    p12Game: 'war',
    name: 'Guerre de cartes · Taverne du Pirate',
    rules: 'Une carte contre le croupier ; la plus forte gagne, égalité = bataille.',
    position: [61, -18.5],
    rotationY: 0,
  },
  {
    id: 'taverne-baccarat-banque',
    room: 'taverne',
    kind: 'p12',
    p12Game: 'baccarat-banque',
    name: 'Baccarat Banque · Taverne du Pirate',
    rules: 'Le plus proche de 9 gagne ; Banque 0,95:1, Joueur 1:1, Égalité 8:1.',
    position: [64.6, -13],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Phase 20 : Salle Prestige
  {
    id: 'prestige-blackjack',
    room: 'prestige',
    kind: 'blackjack',
    name: 'Blackjack privé · Salle Prestige',
    rules: '21 sans dépasser ; croupier privé, limites élevées : 50 à 2 500 RC.',
    position: [43.8, 12.5],
    rotationY: 0,
  },
  {
    id: 'prestige-roulette',
    room: 'prestige',
    kind: 'roulette',
    name: 'Roulette du Prestige',
    rules: 'Roulette européenne 37 numéros, table à hautes limites : 25 à 5 000 RC.',
    position: [48, 17],
    rotationY: 0,
  },
  {
    id: 'prestige-poker',
    room: 'prestige',
    kind: 'poker',
    name: 'Poker privé · Salle Prestige',
    rules: 'Texas Hold’em à hautes limites : 25 à 500 000 RC, croupier privé.',
    position: [52.3, 12.5],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Phase 26 : Le Belvédère
  {
    id: 'belvedere-blackjack-1',
    room: 'belvedere',
    kind: 'blackjack',
    name: 'Blackjack haute limite n°1 · Belvédère',
    rules: '21 sans dépasser ; croupier dédié, hautes limites : 100 à 5 000 RC.',
    position: [71.4, -14.2],
    rotationY: 0,
  },
  {
    id: 'belvedere-blackjack-2',
    room: 'belvedere',
    kind: 'blackjack',
    name: 'Blackjack haute limite n°2 · Belvédère',
    rules: '21 sans dépasser ; croupier dédié, hautes limites : 100 à 5 000 RC.',
    position: [80.6, -14.2],
    rotationY: 0,
  },
  {
    id: 'belvedere-roulette',
    room: 'belvedere',
    kind: 'roulette',
    name: 'Roulette européenne · Belvédère',
    rules: 'Roulette européenne 37 numéros, table à hautes limites : 50 à 10 000 RC.',
    position: [71.4, -21.2],
    rotationY: 0,
  },
  {
    id: 'belvedere-baccarat',
    room: 'belvedere',
    kind: 'baccarat',
    name: 'Baccara · Belvédère',
    rules: 'Punto Banco : le plus proche de 9 gagne ; Joueur 1:1, Banque 0,95:1, Égalité 8:1.',
    position: [80.6, -21.2],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Tournois
  {
    id: 'tr-stage',
    room: 'tournaments',
    kind: 'stage',
    name: 'Scène des tournois',
    rules: 'Scène et tableau des inscriptions des tournois Royale ; emplacement décoratif.',
    position: [23.5, -24.2],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- VIP
  {
    id: 'vip-baccarat',
    room: 'vip',
    kind: 'baccarat',
    name: 'Table de baccarat',
    rules: 'Punto Banco : le plus proche de 9 gagne ; Joueur 1:1, Banque 0,95:1, Égalité 8:1.',
    position: [35, -13],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Bar
  {
    id: 'bar-lottery',
    room: 'bar',
    kind: 'lottery',
    name: 'Loto Royal · Loterie virtuelle',
    rules: 'Billet 20 RC, 5 numéros sur 49, tirage toutes les 5 minutes.',
    position: [33.4, 19.8],
    rotationY: Math.PI,
  },
  {
    id: 'bar-target',
    room: 'bar',
    kind: 'target',
    name: 'Stand « Lancer sur cible »',
    rules: 'Arrêtez le curseur sur la cible : ×6, ×3 ou ×2 la mise.',
    position: [22.8, 19.8],
    rotationY: Math.PI,
  },
  {
    id: 'bar-counter',
    room: 'bar',
    kind: 'bar',
    name: 'Comptoir du bar Le Royale',
    rules: 'Comptoir décoratif du bar : boissons virtuelles sans effet sur le solde.',
    position: [34.6, 12],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Social
  {
    id: 'social-wheel',
    room: 'social',
    kind: 'wheel',
    name: 'Roue de la Fortune',
    rules: 'Roue de 38 secteurs : couleur, pair/impair, numéro précis et multiplicateur ×2.',
    position: [-30.6, 7.2],
    rotationY: Math.PI,
  },
  {
    id: 'social-keno',
    room: 'social',
    kind: 'keno',
    name: 'Borne Keno Royale',
    rules: 'Grille de 80 numéros, 1 à 10 numéros cochés, tirage de 20 numéros.',
    position: [-25.4, 7.2],
    rotationY: Math.PI,
  },
  {
    id: 'social-challenge',
    room: 'social',
    kind: 'challenge',
    name: 'Stand du Défi du jour',
    rules: 'Un défi par jour, une récompense en Royal Chips à réclamer.',
    position: [-30.6, 18.8],
    rotationY: Math.PI,
  },
  {
    id: 'social-barstop',
    room: 'social',
    kind: 'barstop',
    name: 'Borne « Arrêt parfait »',
    rules: 'Arrêtez le curseur au centre de la barre : ×6, ×3 ou ×2 la mise.',
    position: [-25.4, 18.8],
    rotationY: Math.PI,
  },
  {
    id: 'social-fountain',
    room: 'social',
    kind: 'fountain',
    name: 'Fontaine des vœux',
    rules: 'Fontaine décorative du Royale Casino ; aucun effet sur le solde.',
    position: [-28, 13],
    rotationY: 0,
  },
  {
    id: 'social-vitrine',
    room: 'social',
    kind: 'vitrine',
    name: 'Vitrine des trophées',
    rules: 'Trophées des tournois Royale ; exposition seule.',
    position: [-28, 21.0],
    rotationY: Math.PI,
  },
  {
    id: 'social-lounge',
    room: 'social',
    kind: 'lounge',
    name: 'Coin salon',
    rules: 'Coin salon décoratif pour discuter entre joueurs.',
    position: [-36, 9],
    rotationY: 0,
  },
  // Phase 30 — tables 3D dédiées : Pai Gow au Lagon, Chemin de fer au VIP.
  {
    id: 'lagoon-paigow',
    room: 'lagoon',
    kind: 'paigow',
    p29Game: 'paigow',
    name: 'Table de Pai Gow',
    rules: 'Pai Gow poker : 7 cartes et un joker, partage 5/2 selon la règle de la maison.',
    position: [72, 18.6],
    rotationY: 0,
  },
  {
    id: 'vip-chemin-fer',
    room: 'vip',
    kind: 'cheminfer',
    p29Game: 'chemin',
    name: 'Table de Chemin de fer',
    rules: 'Baccarat Chemin de fer : banque tournante, sabot de 416 cartes, Banque 0,95:1, Ponte 1:1.',
    position: [35, -20.6],
    rotationY: 0,
  },
  // Phase 34 — pupitre du Grand Quiz du Royal au Studio.
  {
    id: 'studio-quiz',
    room: 'studio',
    kind: 'quiz',
    name: 'Pupitre du Grand Quiz du Royal',
    rules: '10 questions sur 120, 3 jokers, cagnotte qui monte à chaque bonne réponse ; 10/10 remporte la cagnotte.',
    position: [90, 14.2],
    rotationY: Math.PI,
  },
  // Phase 35 — estrade des Enchères, table Baccarat Royal et machine Cascades.
  {
    id: 'auction-1',
    room: 'encheres',
    kind: 'auction',
    name: 'Estrade des Enchères',
    rules: 'Lots uniques mis à prix : 3 enchérisseurs IA avec budget et tempérament, chrono, tout en Royal Chips.',
    position: [90, -19.5],
    rotationY: 0,
  },
  {
    id: 'baccarat-royal-1',
    room: 'blackjack',
    kind: 'baccarat-royal',
    name: 'Table de Baccarat Royal',
    rules: 'Punto Banco 6 jeux : Joueur 1:1, Banque 0,95:1, Égalité 8:1 et pari annexe Paire Royale 11:1.',
    position: [-12.9, -11.5],
    rotationY: 0,
  },
  {
    id: 'cascades-1',
    room: 'slots',
    kind: 'cascades',
    name: 'Machine à sous « Cascades »',
    rules: '5 rouleaux, 10 lignes, chutes en cascade avec multiplicateur croissant et tours gratuits ×2.',
    position: [-21.6, -5.2],
    rotationY: -Math.PI / 2,
  },

  // ---------------------------------------------------------------- Phase 39 : nouvelles salles
  {
    id: 'neon80-roulette',
    room: 'neon80',
    kind: 'roulette',
    name: 'Roulette Néon 80',
    rules: 'Roulette européenne 37 numéros, perte simple : le zéro fait perdre toutes les mises.',
    position: [99.6, -20.4],
    rotationY: 0,
  },
  {
    id: 'neon80-highcard',
    room: 'neon80',
    kind: 'highcard',
    name: 'Duel High Card Néon 80',
    rules: 'Duel de cartes contre le croupier : la plus haute carte gagne, égalité remboursée.',
    position: [104.9, -20.4],
    rotationY: 0,
  },
  {
    id: 'vista-blackjack',
    room: 'vista',
    kind: 'blackjack',
    name: 'Blackjack de la Terrasse',
    rules: '21 sans dépasser ; le croupier tire à 16 et reste à 17 ; blackjack naturel 3:2.',
    position: [111.9, -18.2],
    rotationY: 0,
  },
  {
    id: 'vista-roulette',
    room: 'vista',
    kind: 'roulette',
    name: 'Roulette Vista',
    rules: 'Roulette européenne 37 numéros, perte simple : le zéro fait perdre toutes les mises.',
    position: [116.2, -18.2],
    rotationY: 0,
  },
  {
    id: 'highroller-baccara',
    room: 'highroller',
    kind: 'baccarat',
    name: 'Baccara du Cercle d’Or',
    rules: 'Baccara : la main la plus proche de 9 gagne, le joueur ou la banque.',
    position: [101.6, 17.4],
    rotationY: 0,
  },
  {
    id: 'highroller-roulette',
    room: 'highroller',
    kind: 'roulette',
    name: 'Roulette du Cercle',
    rules: 'Roulette européenne 37 numéros, perte simple : le zéro fait perdre toutes les mises.',
    position: [101.6, 10.4],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Phase 48 : Le Stud
  {
    id: 'stud-threecard-1',
    room: 'stud',
    kind: 'threecard',
    name: 'Three Card Poker · Le Stud',
    rules: 'Ante + Play (mise = Ante), croupier qualifié à la Dame ; Pair Plus ; bonus Ante 5-4-1.',
    position: [123.4, 13.4],
    rotationY: 0,
  },
  {
    id: 'stud-letitride-1',
    room: 'stud',
    kind: 'letitride',
    name: 'Let It Ride · Le Stud',
    rules: 'Trois mises égales, deux retraits ; paire de 10 ou mieux 1:1 jusqu’à la quinte flush royale 1000:1.',
    position: [128.6, 13.4],
    rotationY: 0,
  },

  // ---------------------------------------------------------------- Étape 2 : Le Cercle
  {
    id: 'cercle-caribbeanstud-1',
    room: 'cercle',
    kind: 'caribbeanstud',
    name: 'Caribbean Stud Poker · Le Cercle',
    rules: 'Ante, relance 2× ou abandon ; croupier qualifié à As-Roi ; la relance paie selon la table.',
    position: [135.4, -16.6],
    rotationY: 0,
  },
  {
    id: 'cercle-casinowar-1',
    room: 'cercle',
    kind: 'casinowar',
    name: 'Casino War · Le Cercle',
    rules: 'Une carte chacun, la plus haute gagne 1:1 ; égalité : abandon (moitié) ou bataille ; égalité 10:1.',
    position: [140.6, -16.6],
    rotationY: 0,
  },
];

export function getTable(id: string): TableDef | null {
  return TABLE_LIST.find((t) => t.id === id) ?? null;
}

/** Position monde d'une table : la salle est placée (translation + rotation) dans le bâtiment. */
export function tableWorldPose(table: TableDef): { x: number; z: number; rotationY: number; floorY: number } {
  const room = getRoom(table.room);
  const placement = placementFor(table.room);
  const p = transformPointAroundCenter(room.bounds, table.position[0], table.position[1], placement);
  return {
    x: p.x,
    z: p.z,
    rotationY: transformYaw(table.rotationY, placement.rotation),
    floorY: roomFloorY(table.room),
  };
}

export function tablesInRoom(room: RoomId): TableDef[] {
  return TABLE_LIST.filter((t) => t.room === room);
}

/** Jeux de table jouables (Phase 4a et 4b). */
export type PlayableGameKind = 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps';

const PLAYABLE_KINDS: readonly PlayableGameKind[] = ['roulette', 'blackjack', 'baccarat', 'poker', 'craps'];

/** Jeu Phase 13 associé à une table (Salon Astral, Taverne du Pirate), sinon null. */
export function p12GameOf(table: TableDef): P12GameId | null {
  return table.p12Game ?? null;
}

export function p12TableLabel(table: TableDef): string {
  const id = p12GameOf(table);
  if (!id) return table.name;
  return `Jouer à « ${P12_GAME_NAMES[id].fr} » — ${table.rules}`;
}

export function playableKind(table: TableDef): PlayableGameKind | null {
  return (PLAYABLE_KINDS as readonly string[]).includes(table.kind) ? (table.kind as PlayableGameKind) : null;
}

export function isPlayableTable(table: TableDef): boolean {
  return playableKind(table) !== null;
}

/** Jeux Phase 4c jouables depuis un objet 3D (écran plein sur la scène 3D). */
export type ArcadeTableKind = 'wheel' | 'highcard' | 'sicbo' | 'keno' | 'lottery' | 'challenge' | 'barstop' | 'target';

const ARCADE_TABLE_KINDS: readonly ArcadeTableKind[] = ['wheel', 'highcard', 'sicbo', 'keno', 'lottery', 'challenge', 'barstop', 'target'];

export function isArcadeTableKind(kind: string): kind is ArcadeTableKind {
  return (ARCADE_TABLE_KINDS as readonly string[]).includes(kind);
}

/**
 * Invite affichée en jeu : nom + règle en une ligne.
 * Tables jouables (Phase 4a à 4c) : « Jouer à … ». Objets décoratifs : nom + règle.
 */
export function tablePromptLabel(table: TableDef): string {
  if (p12GameOf(table)) return p12TableLabel(table);
  if (table.p29Game === 'paigow') return `Jouer au Pai Gow — ${table.name} : ${table.rules}`;
  if (table.p29Game === 'chemin') return `Jouer au Chemin de fer — ${table.name} : ${table.rules}`;
  if (table.kind === 'quiz') return `Jouer au Grand Quiz du Royal — ${table.name} : ${table.rules}`;
  if (table.kind === 'switch') return `Jouer au Blackjack Switch — ${table.name} : ${table.rules}`;
  if (table.kind === 'auction') return `Jouer à « La Vente aux enchères » — ${table.name} : ${table.rules}`;
  if (table.kind === 'cascades') return `Jouer à « Cascades » — ${table.name} : ${table.rules}`;
  if (table.kind === 'baccarat-royal') return `Jouer au Baccarat Royal — ${table.name} : ${table.rules}`;
  if (table.kind === 'threecard') return `Jouer au Three Card Poker — ${table.name} : ${table.rules}`;
  if (table.kind === 'letitride') return `Jouer au Let It Ride — ${table.name} : ${table.rules}`;
  if (table.kind === 'caribbeanstud') return `Jouer au Caribbean Stud Poker — ${table.name} : ${table.rules}`;
  if (table.kind === 'casinowar') return `Jouer au Casino War — ${table.name} : ${table.rules}`;
  if (isPlayableTable(table) || isArcadeTableKind(table.kind)) return `Jouer à « ${table.name} » — ${table.rules}`;
  return `${table.name} — ${table.rules}`;
}
