import type { RoomId } from './rooms';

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
  | 'target';

export interface TableDef {
  id: string;
  room: RoomId;
  kind: TableKind;
  /** Nom affiché dans l'invite et la fiche. */
  name: string;
  /** Règle du jeu en une ligne. */
  rules: string;
  /** Position au sol [x, z] dans la salle. */
  position: [number, number];
  /** Orientation du modèle (radians). */
  rotationY: number;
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
];

export function getTable(id: string): TableDef | null {
  return TABLE_LIST.find((t) => t.id === id) ?? null;
}

export function tablesInRoom(room: RoomId): TableDef[] {
  return TABLE_LIST.filter((t) => t.room === room);
}

/** Jeux de table jouables (Phase 4a et 4b). */
export type PlayableGameKind = 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps';

const PLAYABLE_KINDS: readonly PlayableGameKind[] = ['roulette', 'blackjack', 'baccarat', 'poker', 'craps'];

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
  if (isPlayableTable(table) || isArcadeTableKind(table.kind)) return `Jouer à « ${table.name} » — ${table.rules}`;
  return `${table.name} — ${table.rules}`;
}
