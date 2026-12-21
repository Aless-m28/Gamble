import type { RoomId } from '../../data/rooms';

/**
 * Phase 39 — Boutique du Royale : catalogue d'objets achetables en Royal Chips
 * et logique pure (achat, équipement, consommables, paliers de luxe).
 * Les effets 3D / DOM sont branchés dans shop39Store.ts et les modules concernés.
 */

export type Shop39Category = 'decor' | 'outfit' | 'table' | 'theme' | 'consumable' | 'luxe';

export type EquipSlot =
  | 'tenue'
  | 'chapeau'
  | 'lunettes'
  | 'montre'
  | 'bijou'
  | 'cardback'
  | 'felt'
  | 'dice'
  | 'chips'
  | 'accent'
  | 'frame'
  | 'ambiance'
  | 'decor-statue'
  | 'decor-fontaine'
  | 'decor-cheminee'
  | 'decor-enseigne'
  | 'decor-tapis'
  | 'decor-tableau'
  | 'decor-lustre'
  | 'decor-neon80-totem'
  | 'decor-vista-lanternes'
  | 'decor-highroller-buste';

export type Shop39Rarity = 'commun' | 'rare' | 'epique' | 'legendaire';
export type ConsumableKind = 'verre' | 'chance' | 'defi' | 'vip' | 'xp';
export type CardBackPattern = 'check' | 'stripes' | 'monogram' | 'diamond';
export type ChipPalette = 'rubis' | 'ocean' | 'platine' | 'orNoir';

export interface CardBackLook {
  bg: string;
  accent: string;
  pattern: CardBackPattern;
}
export interface DiceLook {
  bg: string;
  pip: string;
  edge: string;
}
export interface OutfitLook {
  /** 'tenue' : palette complète ; accessoire : couleur + accent. */
  suit?: number;
  vest?: number;
  shirt?: number;
  tie?: number;
  kind?: 'hat' | 'glasses' | 'watch' | 'jewel';
  color?: number;
  color2?: number;
}
export interface DecorPlacement {
  room: RoomId | 'hall';
  /** Emplacement logique : 'statue' | 'fontaine' | ... ou 'signature' pour les décors de salle. */
  slot: string;
  color: string;
  accent: string;
}

export interface Shop39Item {
  id: string;
  name: string;
  category: Shop39Category;
  price: number;
  icon: string;
  desc: string;
  rarity: Shop39Rarity;
  /** Aperçu : couleur ou dégradé CSS utilisé par la vignette de la boutique. */
  preview: string;
  equipSlot?: EquipSlot;
  /** Objet possédé d'office (articles par défaut, prix 0). */
  free?: boolean;
  themeValue?: string;
  decor?: DecorPlacement;
  outfit?: OutfitLook;
  felt?: string;
  cardback?: CardBackLook;
  dice?: DiceLook;
  chips?: ChipPalette;
  consumable?: { kind: ConsumableKind };
  luxe?: { room: 'hall' | 'vista' | 'highroller'; tier: number };
}

const grad = (a: string, b: string): string => `linear-gradient(135deg, ${a}, ${b})`;

export const SHOP39_CATEGORIES: ReadonlyArray<{ id: Shop39Category; label: string; icon: string; blurb: string }> = [
  { id: 'decor', label: 'Décors', icon: '🏛️', blurb: 'Meubles et pièces qui s’affichent dans le hall et les salles.' },
  { id: 'outfit', label: 'Tenues & accessoires', icon: '🎩', blurb: 'Habillez votre avatar exposé au hall.' },
  { id: 'table', label: 'Objets de table', icon: '🃏', blurb: 'Dos de cartes, tapis, dés et jetons visibles à table.' },
  { id: 'theme', label: 'Thèmes d’interface', icon: '🎨', blurb: 'Couleur d’accent, cadre de profil et ambiance visuelle.' },
  { id: 'consumable', label: 'Consommables', icon: '🧪', blurb: 'Des bonus à usage unique, utilisables au bon moment.' },
  { id: 'luxe', label: 'Collection & luxe', icon: '💎', blurb: 'Pièces d’exception pour un objectif à très long terme.' },
];

export const SHOP39_ITEMS: readonly Shop39Item[] = [
  // ============================================================ DÉCORS (hall + salles)
  {
    id: 'hall-statue-argent', name: 'Statue d’argent — Le Croupier', category: 'decor', price: 1200, icon: '🗿',
    desc: 'Statue argentée du croupier, dressée près de l’entrée du hall.', rarity: 'rare',
    preview: grad('#c9ced8', '#7e8796'), equipSlot: 'decor-statue',
    decor: { room: 'hall', slot: 'statue', color: '#c9ced8', accent: '#7e8796' },
  },
  {
    id: 'hall-statue-or', name: 'Statue d’or — Le Roi du Tapis', category: 'decor', price: 9000, icon: '🏆',
    desc: 'Statue dorée grandeur nature : la pièce maîtresse du hall.', rarity: 'epique',
    preview: grad('#ffe08a', '#8f6b20'), equipSlot: 'decor-statue',
    decor: { room: 'hall', slot: 'statue', color: '#f2c14e', accent: '#8f6b20' },
  },
  {
    id: 'hall-fontaine', name: 'Fontaine des Vœux', category: 'decor', price: 2500, icon: '⛲',
    desc: 'Fontaine de marbre à l’eau bleue, installée dans le hall.', rarity: 'rare',
    preview: grad('#3f9cff', '#bfe4ff'), equipSlot: 'decor-fontaine',
    decor: { room: 'hall', slot: 'fontaine', color: '#3f9cff', accent: '#bfe4ff' },
  },
  {
    id: 'hall-fontaine-doree', name: 'Fontaine d’Or jaillissante', category: 'decor', price: 18000, icon: '⛲',
    desc: 'Fontaine ruisselante d’or liquide, pour un hall éclatant.', rarity: 'epique',
    preview: grad('#ffd166', '#fff1c2'), equipSlot: 'decor-fontaine',
    decor: { room: 'hall', slot: 'fontaine', color: '#ffd166', accent: '#fff1c2' },
  },
  {
    id: 'hall-cheminee', name: 'Cheminée de marbre', category: 'decor', price: 4500, icon: '🔥',
    desc: 'Cheminée en marbre rougeoyante contre le mur est du hall.', rarity: 'rare',
    preview: grad('#6e2b1f', '#ff8a3c'), equipSlot: 'decor-cheminee',
    decor: { room: 'hall', slot: 'cheminee', color: '#6e2b1f', accent: '#ff8a3c' },
  },
  {
    id: 'hall-cheminee-marbre', name: 'Cheminée Royale sculptée', category: 'decor', price: 22000, icon: '🔥',
    desc: 'Grande cheminée blanche sculptée, foyer doré et manteau de marbre.', rarity: 'epique',
    preview: grad('#e8e2d6', '#ffb347'), equipSlot: 'decor-cheminee',
    decor: { room: 'hall', slot: 'cheminee', color: '#e8e2d6', accent: '#ffb347' },
  },
  {
    id: 'hall-enseigne', name: 'Enseigne « ROYALE »', category: 'decor', price: 1800, icon: '🪧',
    desc: 'Enseigne lumineuse dorée au-dessus du hall.', rarity: 'rare',
    preview: grad('#ffd166', '#fff3c4'), equipSlot: 'decor-enseigne',
    decor: { room: 'hall', slot: 'enseigne', color: '#ffd166', accent: '#fff3c4' },
  },
  {
    id: 'hall-enseigne-neon', name: 'Enseigne néon « JACKPOT »', category: 'decor', price: 7500, icon: '🪧',
    desc: 'Néon magenta et cyan qui scintille dans le hall.', rarity: 'epique',
    preview: grad('#ff2bd6', '#22e6ff'), equipSlot: 'decor-enseigne',
    decor: { room: 'hall', slot: 'enseigne', color: '#ff2bd6', accent: '#22e6ff' },
  },
  {
    id: 'hall-tapis-royal', name: 'Tapis royal pourpre', category: 'decor', price: 900, icon: '🧶',
    desc: 'Grand tapis pourpre bordé d’or au centre du hall.', rarity: 'commun',
    preview: grad('#5a1220', '#d4af37'), equipSlot: 'decor-tapis',
    decor: { room: 'hall', slot: 'tapis', color: '#5a1220', accent: '#d4af37' },
  },
  {
    id: 'hall-tapis-etoile', name: 'Tapis constellation', category: 'decor', price: 6000, icon: '🧶',
    desc: 'Tapis bleu nuit constellé d’étoiles dorées.', rarity: 'rare',
    preview: grad('#141a3a', '#8fb8ff'), equipSlot: 'decor-tapis',
    decor: { room: 'hall', slot: 'tapis', color: '#141a3a', accent: '#8fb8ff' },
  },
  {
    id: 'hall-tableau-roi', name: 'Portrait du Roi du Royale', category: 'decor', price: 1400, icon: '🖼️',
    desc: 'Tableau encadré d’or accroché au mur nord du hall.', rarity: 'commun',
    preview: grad('#3a2416', '#d4af37'), equipSlot: 'decor-tableau',
    decor: { room: 'hall', slot: 'tableau', color: '#3a2416', accent: '#d4af37' },
  },
  {
    id: 'hall-tableau-nuit', name: 'Toile « Nuit sur le Casino »', category: 'decor', price: 8500, icon: '🖼️',
    desc: 'Grande toile nocturne aux reflets bleus et or.', rarity: 'rare',
    preview: grad('#12224a', '#ffd166'), equipSlot: 'decor-tableau',
    decor: { room: 'hall', slot: 'tableau', color: '#12224a', accent: '#ffd166' },
  },
  {
    id: 'hall-lustre-cristal', name: 'Lustre de cristal', category: 'decor', price: 15000, icon: '💡',
    desc: 'Lustre de cristal étincelant suspendu au centre du hall.', rarity: 'epique',
    preview: grad('#dff1ff', '#fff4cf'), equipSlot: 'decor-lustre',
    decor: { room: 'hall', slot: 'lustre', color: '#dff1ff', accent: '#fff4cf' },
  },
  {
    id: 'hall-lustre-imperial', name: 'Lustre impérial 24 carats', category: 'decor', price: 45000, icon: '💡',
    desc: 'Lustre monumental à pampilles d’or : le sommet du hall.', rarity: 'legendaire',
    preview: grad('#ffd166', '#ffb347'), equipSlot: 'decor-lustre',
    decor: { room: 'hall', slot: 'lustre', color: '#ffd166', accent: '#ffb347' },
  },
  {
    id: 'deco-neon80-totem', name: 'Totem lumineux Néon 80', category: 'decor', price: 3200, icon: '🕹️',
    desc: 'Totem à néons magenta et cyan exposé dans la salle Néon 80.', rarity: 'rare',
    preview: grad('#ff2bd6', '#22e6ff'), equipSlot: 'decor-neon80-totem',
    decor: { room: 'neon80', slot: 'signature', color: '#ff2bd6', accent: '#22e6ff' },
  },
  {
    id: 'deco-vista-lanternes', name: 'Lanternes de la Terrasse', category: 'decor', price: 4200, icon: '🏮',
    desc: 'Chapelet de lanternes chaudes suspendu à la Terrasse Vista.', rarity: 'rare',
    preview: grad('#ffb86b', '#38cfff'), equipSlot: 'decor-vista-lanternes',
    decor: { room: 'vista', slot: 'signature', color: '#ffb86b', accent: '#38cfff' },
  },
  {
    id: 'deco-highroller-buste', name: 'Buste doré du Cercle', category: 'decor', price: 6800, icon: '🏛️',
    desc: 'Buste en or massif du fondateur, au cœur du Club High-Roller.', rarity: 'epique',
    preview: grad('#f2c14e', '#7a1c2c'), equipSlot: 'decor-highroller-buste',
    decor: { room: 'highroller', slot: 'signature', color: '#f2c14e', accent: '#7a1c2c' },
  },

  // ============================================================ TENUES & ACCESSOIRES
  {
    id: 'tenue-costume', name: 'Costume classique', category: 'outfit', price: 0, icon: '👔', free: true,
    desc: 'Le costume bleu nuit d’origine de votre avatar.', rarity: 'commun',
    preview: grad('#2a3145', '#1c2333'), equipSlot: 'tenue',
    outfit: { suit: 0x1c2333, vest: 0x2a3145, shirt: 0xf4efe2, tie: 0x9c1c2a },
  },
  {
    id: 'tenue-smoking-noir', name: 'Smoking noir', category: 'outfit', price: 800, icon: '🤵',
    desc: 'Smoking noir, nœud papillon sombre et chemise blanche.', rarity: 'commun',
    preview: grad('#111114', '#1a1a1f'), equipSlot: 'tenue',
    outfit: { suit: 0x111114, vest: 0x1a1a1f, shirt: 0xf2efe6, tie: 0x0b0b0e },
  },
  {
    id: 'tenue-smoking-blanc', name: 'Smoking blanc d’été', category: 'outfit', price: 2500, icon: '🤵',
    desc: 'Veste blanche, pantalon sombre et nœud papillon rouge.', rarity: 'rare',
    preview: grad('#e9e4d8', '#8a1220'), equipSlot: 'tenue',
    outfit: { suit: 0xe9e4d8, vest: 0xd8cfb8, shirt: 0xffffff, tie: 0x8a1220 },
  },
  {
    id: 'tenue-queue-de-pie', name: 'Queue-de-pie', category: 'outfit', price: 4500, icon: '🎩',
    desc: 'Habit de cérémonie noir et or, pour les grandes tables.', rarity: 'rare',
    preview: grad('#0c0c10', '#d4af37'), equipSlot: 'tenue',
    outfit: { suit: 0x0c0c10, vest: 0x141418, shirt: 0xf6f1e4, tie: 0xd4af37 },
  },
  {
    id: 'tenue-emeraude', name: 'Costume émeraude', category: 'outfit', price: 2200, icon: '👔',
    desc: 'Costume vert émeraude et cravate dorée.', rarity: 'rare',
    preview: grad('#0c4a34', '#d4af37'), equipSlot: 'tenue',
    outfit: { suit: 0x0c4a34, vest: 0x0a3a29, shirt: 0xf2efe6, tie: 0xd4af37 },
  },
  {
    id: 'tenue-bordeaux', name: 'Costume bordeaux', category: 'outfit', price: 2800, icon: '👔',
    desc: 'Costume lie-de-vin et cravate noire.', rarity: 'rare',
    preview: grad('#5a1224', '#1a1a1f'), equipSlot: 'tenue',
    outfit: { suit: 0x5a1224, vest: 0x45101c, shirt: 0xf2e8dc, tie: 0x1a1a1f },
  },
  {
    id: 'tenue-neon', name: 'Costume néon 80', category: 'outfit', price: 6500, icon: '🕺',
    desc: 'Veste violette, chemise cyan et cravate magenta : soirée Néon 80.', rarity: 'epique',
    preview: grad('#231536', '#22e6ff'), equipSlot: 'tenue',
    outfit: { suit: 0x231536, vest: 0x172b4a, shirt: 0x22e6ff, tie: 0xff2bd6 },
  },
  {
    id: 'tenue-imperiale', name: 'Habit impérial or', category: 'outfit', price: 15000, icon: '👑',
    desc: 'Habit d’apparat noir et or, réservé aux légendes du Royale.', rarity: 'legendaire',
    preview: grad('#3a2a10', '#ffd166'), equipSlot: 'tenue',
    outfit: { suit: 0x3a2a10, vest: 0x2a1c08, shirt: 0xfff3d6, tie: 0xd4af37 },
  },
  {
    id: 'chapeau-fedora', name: 'Fedora noir', category: 'outfit', price: 600, icon: '🎩',
    desc: 'Fedora noir à ruban bordeaux, visible sur la tête de l’avatar.', rarity: 'commun',
    preview: grad('#111114', '#7a1c2c'), equipSlot: 'chapeau',
    outfit: { kind: 'hat', color: 0x111114, color2: 0x7a1c2c },
  },
  {
    id: 'chapeau-haut-de-forme', name: 'Haut-de-forme', category: 'outfit', price: 1800, icon: '🎩',
    desc: 'Haut-de-forme noir à galon doré.', rarity: 'rare',
    preview: grad('#0b0b0e', '#d4af37'), equipSlot: 'chapeau',
    outfit: { kind: 'hat', color: 0x0b0b0e, color2: 0xd4af37 },
  },
  {
    id: 'chapeau-casquette-neon', name: 'Casquette néon 80', category: 'outfit', price: 900, icon: '🧢',
    desc: 'Casquette magenta à visière cyan.', rarity: 'rare',
    preview: grad('#ff2bd6', '#22e6ff'), equipSlot: 'chapeau',
    outfit: { kind: 'hat', color: 0xff2bd6, color2: 0x22e6ff },
  },
  {
    id: 'chapeau-couronne', name: 'Couronne du Royale', category: 'outfit', price: 12000, icon: '👑',
    desc: 'Couronne d’or sertie de rubis, pour les rois du tapis.', rarity: 'legendaire',
    preview: grad('#f2c14e', '#b0182e'), equipSlot: 'chapeau',
    outfit: { kind: 'hat', color: 0xf2c14e, color2: 0xb0182e },
  },
  {
    id: 'lunettes-aviateur', name: 'Lunettes aviateur', category: 'outfit', price: 700, icon: '🕶️',
    desc: 'Lunettes d’aviateur à monture dorée.', rarity: 'commun',
    preview: grad('#1a1a1f', '#d4af37'), equipSlot: 'lunettes',
    outfit: { kind: 'glasses', color: 0x1a1a1f, color2: 0xd4af37 },
  },
  {
    id: 'lunettes-neon', name: 'Lunettes néon 80', category: 'outfit', price: 1100, icon: '🕶️',
    desc: 'Lunettes à verres cyan et monture magenta.', rarity: 'rare',
    preview: grad('#22e6ff', '#ff2bd6'), equipSlot: 'lunettes',
    outfit: { kind: 'glasses', color: 0x22e6ff, color2: 0xff2bd6 },
  },
  {
    id: 'montre-or', name: 'Montre en or', category: 'outfit', price: 2600, icon: '⌚',
    desc: 'Montre en or au poignet de votre avatar.', rarity: 'rare',
    preview: grad('#f2c14e', '#fff3c4'), equipSlot: 'montre',
    outfit: { kind: 'watch', color: 0xf2c14e, color2: 0xffffff },
  },
  {
    id: 'montre-diamant', name: 'Montre diamant', category: 'outfit', price: 9500, icon: '⌚',
    desc: 'Montre sertie de diamants, éclat bleu glacier.', rarity: 'epique',
    preview: grad('#e8f1ff', '#8fb8ff'), equipSlot: 'montre',
    outfit: { kind: 'watch', color: 0xe8f1ff, color2: 0x8fb8ff },
  },
  {
    id: 'bijou-chaine', name: 'Chaîne en or', category: 'outfit', price: 2400, icon: '📿',
    desc: 'Chaîne en or autour du cou de l’avatar.', rarity: 'rare',
    preview: grad('#f2c14e', '#8f6b20'), equipSlot: 'bijou',
    outfit: { kind: 'jewel', color: 0xf2c14e, color2: 0xfff3c4 },
  },
  {
    id: 'bijou-broche', name: 'Broche rubis', category: 'outfit', price: 5200, icon: '💍',
    desc: 'Broche en rubis et or sur le revers de la veste.', rarity: 'epique',
    preview: grad('#b0182e', '#f2c14e'), equipSlot: 'bijou',
    outfit: { kind: 'jewel', color: 0xb0182e, color2: 0xf2c14e },
  },

  // ============================================================ OBJETS DE TABLE
  {
    id: 'cb-classique', name: 'Dos de cartes classique', category: 'table', price: 0, icon: '🂠', free: true,
    desc: 'Le dos de cartes historique rouge et or du Royale.', rarity: 'commun',
    preview: grad('#8a1220', '#f2ead6'), equipSlot: 'cardback', themeValue: 'classique',
  },
  {
    id: 'cb-or', name: 'Dos de cartes Or royal', category: 'table', price: 500, icon: '🂠',
    desc: 'Dos noir et or à motifs monogramme, visible sur toutes les tables.', rarity: 'commun',
    preview: grad('#1a1206', '#d4af37'), equipSlot: 'cardback', themeValue: 'or',
    cardback: { bg: '#1a1206', accent: '#d4af37', pattern: 'monogram' },
  },
  {
    id: 'cb-as', name: 'Dos de cartes As de pique', category: 'table', price: 900, icon: '🂡',
    desc: 'Dos noir profond à losanges ivoire.', rarity: 'rare',
    preview: grad('#0d0d12', '#f2efe6'), equipSlot: 'cardback', themeValue: 'as',
    cardback: { bg: '#0d0d12', accent: '#f2efe6', pattern: 'diamond' },
  },
  {
    id: 'cb-dragon', name: 'Dos de cartes Dragon', category: 'table', price: 1600, icon: '🐉',
    desc: 'Dos cramoisi à écailles dorées.', rarity: 'rare',
    preview: grad('#3a0a10', '#ffb347'), equipSlot: 'cardback', themeValue: 'dragon',
    cardback: { bg: '#3a0a10', accent: '#ffb347', pattern: 'check' },
  },
  {
    id: 'cb-neon', name: 'Dos de cartes Néon 80', category: 'table', price: 1200, icon: '🂠',
    desc: 'Dos violet à rayures magenta et cyan.', rarity: 'rare',
    preview: grad('#140624', '#ff2bd6'), equipSlot: 'cardback', themeValue: 'neon',
    cardback: { bg: '#140624', accent: '#ff2bd6', pattern: 'stripes' },
  },
  {
    id: 'cb-monogramme', name: 'Dos de cartes Monogramme RC', category: 'table', price: 2500, icon: '🂠',
    desc: 'Dos bleu nuit au monogramme doré du Royale.', rarity: 'epique',
    preview: grad('#0b1a2e', '#ffd166'), equipSlot: 'cardback', themeValue: 'monogramme',
    cardback: { bg: '#0b1a2e', accent: '#ffd166', pattern: 'monogram' },
  },
  {
    id: 'felt-classique', name: 'Tapis de table classique', category: 'table', price: 0, icon: '🟩', free: true,
    desc: 'Feutre vert historique (ou votre tapis de profil actuel).', rarity: 'commun',
    preview: grad('#0f5a38', '#0a3a24'), equipSlot: 'felt', themeValue: 'classique',
  },
  {
    id: 'felt-bordeaux', name: 'Tapis de table bordeaux', category: 'table', price: 700, icon: '🟥',
    desc: 'Feutre bordeaux profond sur toutes les tables de cartes.', rarity: 'commun',
    preview: grad('#5a0f1e', '#3a0812'), equipSlot: 'felt', themeValue: 'bordeaux', felt: '#5a0f1e',
  },
  {
    id: 'felt-nuit', name: 'Tapis de table bleu nuit', category: 'table', price: 900, icon: '🟦',
    desc: 'Feutre bleu nuit élégant pour les tables de cartes.', rarity: 'rare',
    preview: grad('#0d1b3a', '#081126'), equipSlot: 'felt', themeValue: 'nuit', felt: '#0d1b3a',
  },
  {
    id: 'felt-emeraude', name: 'Tapis de table émeraude', category: 'table', price: 800, icon: '🟩',
    desc: 'Feutre émeraude lumineux.', rarity: 'commun',
    preview: grad('#0a5c3a', '#063c26'), equipSlot: 'felt', themeValue: 'emeraude', felt: '#0a5c3a',
  },
  {
    id: 'felt-or', name: 'Tapis de table or impérial', category: 'table', price: 1500, icon: '🟨',
    desc: 'Feutre bronze doré pour les tables les plus prestigieuses.', rarity: 'rare',
    preview: grad('#3a2c0f', '#d4af37'), equipSlot: 'felt', themeValue: 'or', felt: '#3a2c0f',
  },
  {
    id: 'felt-violet', name: 'Tapis de table violet royal', category: 'table', price: 1200, icon: '🟪',
    desc: 'Feutre violet profond, ambiance High-Roller.', rarity: 'rare',
    preview: grad('#2b1048', '#180826'), equipSlot: 'felt', themeValue: 'violet', felt: '#2b1048',
  },
  {
    id: 'dice-ivoire', name: 'Dés ivoire', category: 'table', price: 0, icon: '🎲', free: true,
    desc: 'Les dés ivoire à points noirs d’origine.', rarity: 'commun',
    preview: grad('#fffdf6', '#e7dfcd'), equipSlot: 'dice', themeValue: 'ivoire',
  },
  {
    id: 'dice-obsidienne', name: 'Dés d’obsidienne', category: 'table', price: 450, icon: '🎲',
    desc: 'Dés noirs à points dorés, visibles au craps et au Sic Bo.', rarity: 'commun',
    preview: grad('#14141a', '#f6d77a'), equipSlot: 'dice', themeValue: 'obsidienne',
    dice: { bg: '#14141a', pip: '#f6d77a', edge: '#3a3a46' },
  },
  {
    id: 'dice-rubis', name: 'Dés rubis', category: 'table', price: 900, icon: '🎲',
    desc: 'Dés rouges à points ivoire.', rarity: 'rare',
    preview: grad('#8a1220', '#fff3d6'), equipSlot: 'dice', themeValue: 'rubis',
    dice: { bg: '#8a1220', pip: '#fff3d6', edge: '#f2c14e' },
  },
  {
    id: 'dice-or', name: 'Dés en or', category: 'table', price: 1500, icon: '🎲',
    desc: 'Dés dorés à points noirs, pour les grands joueurs.', rarity: 'epique',
    preview: grad('#d4af37', '#1a1206'), equipSlot: 'dice', themeValue: 'or',
    dice: { bg: '#d4af37', pip: '#1a1206', edge: '#fff3c4' },
  },
  {
    id: 'chips-classique', name: 'Jetons classiques', category: 'table', price: 0, icon: '🪙', free: true,
    desc: 'La palette de jetons historique (rouge, bleu, vert, or, noir).', rarity: 'commun',
    preview: grad('#c8102e', '#1d4ed8'), equipSlot: 'chips', themeValue: 'classique',
  },
  {
    id: 'chips-rubis', name: 'Jetons rubis', category: 'table', price: 600, icon: '🪙',
    desc: 'Palette de jetons dominée par le rubis et l’or rose.', rarity: 'commun',
    preview: grad('#c8102e', '#ff7a8a'), equipSlot: 'chips', themeValue: 'rubis', chips: 'rubis',
  },
  {
    id: 'chips-ocean', name: 'Jetons océan', category: 'table', price: 800, icon: '🪙',
    desc: 'Palette de jetons bleu océan et turquoise.', rarity: 'rare',
    preview: grad('#0d3a66', '#2ec4d6'), equipSlot: 'chips', themeValue: 'ocean', chips: 'ocean',
  },
  {
    id: 'chips-platine', name: 'Jetons platine', category: 'table', price: 1400, icon: '🪙',
    desc: 'Palette argent, blanc et bleu glacier.', rarity: 'rare',
    preview: grad('#cfd8e3', '#8fb8ff'), equipSlot: 'chips', themeValue: 'platine', chips: 'platine',
  },
  {
    id: 'chips-or-noir', name: 'Jetons or & noir', category: 'table', price: 2600, icon: '🪙',
    desc: 'Palette noire et or, très High-Roller.', rarity: 'epique',
    preview: grad('#111114', '#ffd166'), equipSlot: 'chips', themeValue: 'orNoir', chips: 'orNoir',
  },

  // ============================================================ THÈMES D'INTERFACE
  {
    id: 'accent-or', name: 'Accent or classique', category: 'theme', price: 0, icon: '🎨', free: true,
    desc: 'L’accent doré historique de l’interface.', rarity: 'commun',
    preview: grad('#d4af37', '#f7dc8a'), equipSlot: 'accent', themeValue: 'or',
  },
  {
    id: 'accent-neon', name: 'Accent néon rose', category: 'theme', price: 500, icon: '🎨',
    desc: 'Boutons, liserés et titres passent au rose néon.', rarity: 'commun',
    preview: grad('#ff2bd6', '#22e6ff'), equipSlot: 'accent', themeValue: 'neon',
  },
  {
    id: 'accent-emeraude', name: 'Accent émeraude', category: 'theme', price: 500, icon: '🎨',
    desc: 'Une interface verte émeraude lumineuse.', rarity: 'commun',
    preview: grad('#2fbf71', '#9cf2c0'), equipSlot: 'accent', themeValue: 'emeraude',
  },
  {
    id: 'accent-pourpre', name: 'Accent pourpre', category: 'theme', price: 500, icon: '🎨',
    desc: 'Une interface pourpre et or rose.', rarity: 'commun',
    preview: grad('#b0182e', '#ff8fb8'), equipSlot: 'accent', themeValue: 'pourpre',
  },
  {
    id: 'accent-lagon', name: 'Accent lagon', category: 'theme', price: 500, icon: '🎨',
    desc: 'Des reflets bleu-vert inspirés du Lagon.', rarity: 'commun',
    preview: grad('#19c7c0', '#9ff7ef'), equipSlot: 'accent', themeValue: 'lagon',
  },
  {
    id: 'accent-aurore', name: 'Accent aurore', category: 'theme', price: 700, icon: '🎨',
    desc: 'Un dégradé aurore rose, violet et or.', rarity: 'rare',
    preview: grad('#ff7ab8', '#7b5cff'), equipSlot: 'accent', themeValue: 'aurore',
  },
  {
    id: 'accent-imperial', name: 'Accent impérial', category: 'theme', price: 1500, icon: '🎨',
    desc: 'Or antique et cramoisi, pour une interface de monarque.', rarity: 'epique',
    preview: grad('#ffd166', '#8f1c1c'), equipSlot: 'accent', themeValue: 'imperial',
  },
  {
    id: 'frame-classique', name: 'Cadre de profil classique', category: 'theme', price: 0, icon: '🖼️', free: true,
    desc: 'Le cadre discret d’origine autour de votre solde.', rarity: 'commun',
    preview: grad('#2a2630', '#d4af37'), equipSlot: 'frame', themeValue: 'classique',
  },
  {
    id: 'frame-dore', name: 'Cadre de profil doré', category: 'theme', price: 800, icon: '🖼️',
    desc: 'Un anneau doré lumineux autour de la pastille de solde.', rarity: 'rare',
    preview: grad('#ffd166', '#8f6b20'), equipSlot: 'frame', themeValue: 'dore',
  },
  {
    id: 'frame-neon', name: 'Cadre de profil néon', category: 'theme', price: 800, icon: '🖼️',
    desc: 'Un anneau néon magenta et cyan autour du solde.', rarity: 'rare',
    preview: grad('#ff2bd6', '#22e6ff'), equipSlot: 'frame', themeValue: 'neon',
  },
  {
    id: 'frame-cristal', name: 'Cadre de profil cristal', category: 'theme', price: 1500, icon: '🖼️',
    desc: 'Un halo de cristal bleu glacier.', rarity: 'epique',
    preview: grad('#e8f1ff', '#8fb8ff'), equipSlot: 'frame', themeValue: 'cristal',
  },
  {
    id: 'ambiance-classique', name: 'Ambiance visuelle classique', category: 'theme', price: 0, icon: '🌌', free: true,
    desc: 'Aucun voile : l’ambiance d’origine du casino.', rarity: 'commun',
    preview: grad('#0b0a0e', '#d4af37'), equipSlot: 'ambiance', themeValue: 'classique',
  },
  {
    id: 'ambiance-cinema', name: 'Ambiance cinéma', category: 'theme', price: 1200, icon: '🎬',
    desc: 'Vignettage noir et bandes de projection autour de l’écran.', rarity: 'rare',
    preview: grad('#050507', '#3a3a46'), equipSlot: 'ambiance', themeValue: 'cinema',
  },
  {
    id: 'ambiance-aurore', name: 'Ambiance aurore', category: 'theme', price: 900, icon: '🌅',
    desc: 'Un halo rose et violet aux bords de l’écran.', rarity: 'rare',
    preview: grad('#ff7ab8', '#7b5cff'), equipSlot: 'ambiance', themeValue: 'aurore',
  },
  {
    id: 'ambiance-confettis', name: 'Ambiance confettis', category: 'theme', price: 1600, icon: '🎉',
    desc: 'Un voile doré scintillant, comme un soir de jackpot.', rarity: 'epique',
    preview: grad('#ffd166', '#ff7ab8'), equipSlot: 'ambiance', themeValue: 'confettis',
  },

  // ============================================================ CONSOMMABLES
  {
    id: 'conso-verre', name: 'Verre offert au bar', category: 'consumable', price: 25, icon: '🍹',
    desc: 'Un verre au bar Le Royale sans débiter vos RC (à utiliser assis au bar).', rarity: 'commun',
    preview: grad('#ff9f43', '#ffd166'), consumable: { kind: 'verre' },
  },
  {
    id: 'conso-chance', name: 'Jeton de chance', category: 'consumable', price: 150, icon: '🍀',
    desc: '+10 % sur la prochaine main de table gagnante, plafonné à 500 RC (petite aide, une main).', rarity: 'rare',
    preview: grad('#2fbf71', '#d4af37'), consumable: { kind: 'chance' },
  },
  {
    id: 'conso-defi', name: 'Relance du défi du jour', category: 'consumable', price: 120, icon: '🔄',
    desc: 'Remplace le défi du jour par un autre défi et remet sa progression à zéro.', rarity: 'rare',
    preview: grad('#7b5cff', '#22e6ff'), consumable: { kind: 'defi' },
  },
  {
    id: 'conso-vip', name: 'Entrée VIP — Salle Prestige', category: 'consumable', price: 500, icon: '🎟️',
    desc: 'Ouvre une entrée en Salle Prestige même sans le niveau requis (une entrée).', rarity: 'epique',
    preview: grad('#e6c15c', '#7a1c2c'), consumable: { kind: 'vip' },
  },
  {
    id: 'conso-xp', name: 'Boost d’XP de carrière', category: 'consumable', price: 300, icon: '⚡',
    desc: 'La prochaine partie jouée rapporte le double d’XP de profil.', rarity: 'rare',
    preview: grad('#ffd166', '#ff9f43'), consumable: { kind: 'xp' },
  },

  // ============================================================ COLLECTION & LUXE
  {
    id: 'luxe-buste', name: 'Buste en or du joueur', category: 'luxe', price: 80000, icon: '🗽',
    desc: 'Votre buste en or massif exposé dans le hall, près de la Roue de la Fortune.', rarity: 'legendaire',
    preview: grad('#ffe08a', '#8f6b20'), luxe: { room: 'hall', tier: 1 },
  },
  {
    id: 'luxe-voiture', name: 'Voiture de sport exposée', category: 'luxe', price: 250000, icon: '🏎️',
    desc: 'Une voiture de sport rutilante trônant dans le hall du Royale.', rarity: 'legendaire',
    preview: grad('#c8102e', '#111114'), luxe: { room: 'hall', tier: 2 },
  },
  {
    id: 'luxe-diamant', name: 'Diamant du Royale', category: 'luxe', price: 400000, icon: '💎',
    desc: 'Un diamant géant sous cloche de verre, pièce de collection du hall.', rarity: 'legendaire',
    preview: grad('#e8f1ff', '#8fb8ff'), luxe: { room: 'hall', tier: 3 },
  },
  {
    id: 'luxe-jet', name: 'Jet privé exposé', category: 'luxe', price: 500000, icon: '✈️',
    desc: 'Un jet privé sur socle lumineux, exposé dans le hall.', rarity: 'legendaire',
    preview: grad('#f4f7fb', '#38cfff'), luxe: { room: 'hall', tier: 4 },
  },
  {
    id: 'luxe-suite', name: 'Suite Privée High-Roller', category: 'luxe', price: 1000000, icon: '🛎️',
    desc: 'Un salon privé doré exposé dans le hall et réservé à votre rang au Club High-Roller.', rarity: 'legendaire',
    preview: grad('#f2c14e', '#7a1c2c'), luxe: { room: 'hall', tier: 5 },
  },
];

const ITEM_BY_ID = new Map<string, Shop39Item>(SHOP39_ITEMS.map((it) => [it.id, it]));

export function shop39Item(id: string): Shop39Item | null {
  return ITEM_BY_ID.get(id) ?? null;
}

export function shop39ItemsByCategory(category: Shop39Category): Shop39Item[] {
  return SHOP39_ITEMS.filter((it) => it.category === category);
}

/** Articles gratuits (possédés d'office). */
export const FREE_SHOP39_IDS: readonly string[] = SHOP39_ITEMS.filter((it) => it.free).map((it) => it.id);

/** Équipement par défaut (articles gratuits) pour chaque emplacement cosmétique. */
export const DEFAULT_EQUIPPED: Readonly<Partial<Record<EquipSlot, string>>> = Object.fromEntries(
  SHOP39_ITEMS.filter((it) => it.free && it.equipSlot).map((it) => [it.equipSlot!, it.id]),
) as Partial<Record<EquipSlot, string>>;

export const DEFAULT_EQUIP_SLOTS: readonly EquipSlot[] = [
  'tenue', 'cardback', 'felt', 'dice', 'chips', 'accent', 'frame', 'ambiance',
];

/** Palier de luxe calculé sur le total dépensé dans la boutique. */
export interface LuxeTier {
  tier: number;
  name: string;
  threshold: number;
  icon: string;
  next?: { name: string; threshold: number };
}

export const LUXE_TIERS: ReadonlyArray<{ tier: number; name: string; threshold: number; icon: string }> = [
  { tier: 0, name: 'Invité', threshold: 0, icon: '🎫' },
  { tier: 1, name: 'Bronze', threshold: 50_000, icon: '🥉' },
  { tier: 2, name: 'Argent', threshold: 250_000, icon: '🥈' },
  { tier: 3, name: 'Or', threshold: 750_000, icon: '🥇' },
  { tier: 4, name: 'Platine', threshold: 1_500_000, icon: '💠' },
  { tier: 5, name: 'Diamant', threshold: 3_000_000, icon: '💎' },
];

export function luxeTierFor(spent: number): LuxeTier {
  const total = Math.max(0, Math.floor(Number.isFinite(spent) ? spent : 0));
  let current = LUXE_TIERS[0]!;
  for (const t of LUXE_TIERS) if (total >= t.threshold) current = t;
  const next = LUXE_TIERS.find((t) => t.threshold > current.threshold);
  return {
    tier: current.tier,
    name: current.name,
    threshold: current.threshold,
    icon: current.icon,
    ...(next ? { next: { name: next.name, threshold: next.threshold } } : {}),
  };
}

/** Palettes de jetons : remplace la couleur historique d'un jeton selon sa valeur. */
export const CHIP_PALETTES: Record<ChipPalette, Record<number, number>> = {
  rubis: { 5: 0xc8102e, 10: 0xe05a6e, 20: 0x9c1424, 25: 0xe05a6e, 40: 0x9c1424, 50: 0xd4a53a, 100: 0x7a0f18, 200: 0xf2c14e, 250: 0x7a0f18, 500: 0xff7a8a },
  ocean: { 5: 0x1d7fb8, 10: 0x1d4ed8, 20: 0x0f8a8c, 25: 0x1d4ed8, 40: 0x0f8a8c, 50: 0x2ec4d6, 100: 0x0d3a66, 200: 0x2ec4d6, 250: 0x0d3a66, 500: 0x5ad8ff },
  platine: { 5: 0xcfd8e3, 10: 0x9fb4cc, 20: 0xe8eef5, 25: 0x9fb4cc, 40: 0xe8eef5, 50: 0x8fb8ff, 100: 0x566a85, 200: 0xbfd4ff, 250: 0x566a85, 500: 0xffffff },
  orNoir: { 5: 0x1a1a1f, 10: 0xd4af37, 20: 0x111114, 25: 0xd4af37, 40: 0x111114, 50: 0xffd166, 100: 0x0b0b0e, 200: 0xffd166, 250: 0x0b0b0e, 500: 0xffe9a8 },
};

/** État persistant complet de la boutique. */
export interface Shop39Data {
  owned: Record<string, true>;
  equipped: Partial<Record<EquipSlot, string>>;
  consumables: Record<string, number>;
  spent: number;
  luckyArmed: boolean;
  vipArmed: boolean;
  xpBoostArmed: boolean;
}

export function defaultShop39Data(): Shop39Data {
  const owned: Record<string, true> = {};
  for (const id of FREE_SHOP39_IDS) owned[id] = true;
  return {
    owned,
    equipped: { ...DEFAULT_EQUIPPED },
    consumables: {},
    spent: 0,
    luckyArmed: false,
    vipArmed: false,
    xpBoostArmed: false,
  };
}

/** Nettoie des données lues du stockage : identifiants valides, équipements possédés, compteurs positifs. */
export function sanitizeShop39(raw: unknown): Shop39Data {
  const base = defaultShop39Data();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const owned: Record<string, true> = { ...base.owned };
  if (Array.isArray(d.owned)) {
    for (const id of d.owned) {
      if (typeof id === 'string' && ITEM_BY_ID.has(id)) owned[id] = true;
    }
  }
  const equipped: Partial<Record<EquipSlot, string>> = { ...base.equipped };
  if (d.equipped && typeof d.equipped === 'object') {
    for (const [slot, id] of Object.entries(d.equipped as Record<string, unknown>)) {
      if (typeof id !== 'string') continue;
      const item = ITEM_BY_ID.get(id);
      if (!item || !item.equipSlot || item.equipSlot !== slot) continue;
      if (!owned[id]) continue;
      equipped[item.equipSlot] = id;
    }
  }
  const consumables: Record<string, number> = {};
  if (d.consumables && typeof d.consumables === 'object') {
    for (const [id, n] of Object.entries(d.consumables as Record<string, unknown>)) {
      const item = ITEM_BY_ID.get(id);
      if (!item?.consumable) continue;
      const count = typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : 0;
      if (count > 0) consumables[id] = Math.min(999, count);
    }
  }
  const spent = typeof d.spent === 'number' && Number.isFinite(d.spent) ? Math.max(0, Math.round(d.spent)) : 0;
  return {
    owned,
    equipped,
    consumables,
    spent,
    luckyArmed: d.luckyArmed === true,
    vipArmed: d.vipArmed === true,
    xpBoostArmed: d.xpBoostArmed === true,
  };
}

export function loadShop39(storage: { getItem(k: string): string | null } | null, key: string): Shop39Data {
  if (!storage) return defaultShop39Data();
  try {
    const raw = storage.getItem(key);
    if (!raw) return defaultShop39Data();
    return sanitizeShop39(JSON.parse(raw) as unknown);
  } catch {
    return defaultShop39Data();
  }
}

export function serializeShop39(data: Shop39Data): string {
  return JSON.stringify({
    v: 1,
    owned: Object.keys(data.owned),
    equipped: data.equipped,
    consumables: data.consumables,
    spent: data.spent,
    luckyArmed: data.luckyArmed,
    vipArmed: data.vipArmed,
    xpBoostArmed: data.xpBoostArmed,
  });
}

export function saveShop39(storage: { setItem(k: string, v: string): void } | null, data: Shop39Data, key: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, serializeShop39(data));
  } catch {
    // stockage indisponible : l'état reste en mémoire
  }
}

export interface PurchaseResult {
  ok: boolean;
  error?: string;
  data: Shop39Data;
  item?: Shop39Item;
}

/** Achat pur : vérifie le solde, débite `spent`, équipe automatiquement les cosmétiques. */
export function purchaseShop39(data: Shop39Data, itemId: string, balance: number): PurchaseResult {
  const item = shop39Item(itemId);
  if (!item) return { ok: false, error: 'Article inconnu.', data };
  const price = item.price;
  if (!Number.isFinite(balance) || balance < price) return { ok: false, error: 'Solde insuffisant.', data, item };
  if (item.consumable) {
    return {
      ok: true,
      data: {
        ...data,
        consumables: { ...data.consumables, [item.id]: Math.min(999, (data.consumables[item.id] ?? 0) + 1) },
        spent: data.spent + price,
      },
      item,
    };
  }
  if (data.owned[item.id]) return { ok: false, error: 'Déjà possédé.', data, item };
  const owned: Record<string, true> = { ...data.owned, [item.id]: true };
  const equipped = { ...data.equipped };
  if (item.equipSlot) equipped[item.equipSlot] = item.id;
  return { ok: true, data: { ...data, owned, equipped, spent: data.spent + price }, item };
}

/** Équipe un article possédé (cosmétique uniquement). */
export function equipShop39(data: Shop39Data, itemId: string): { ok: boolean; error?: string; data: Shop39Data; item?: Shop39Item } {
  const item = shop39Item(itemId);
  if (!item || !item.equipSlot) return { ok: false, error: 'Objet non équipable.', data };
  if (!data.owned[itemId]) return { ok: false, error: 'Objet non possédé.', data, item };
  if (!data.equipped[item.equipSlot] || data.equipped[item.equipSlot] !== itemId) {
    return { ok: true, data: { ...data, equipped: { ...data.equipped, [item.equipSlot!]: itemId } }, item };
  }
  return { ok: true, data, item };
}

/** Retire l'objet équipé d'un emplacement (retour à l'article gratuit par défaut s'il existe). */
export function unequipShop39(data: Shop39Data, slot: EquipSlot): Shop39Data {
  const equipped = { ...data.equipped };
  const fallback = DEFAULT_EQUIPPED[slot];
  if (fallback) equipped[slot] = fallback;
  else delete equipped[slot];
  return { ...data, equipped };
}

/** Utilise un consommable (décrémente le stock et arme son effet). */
export function useShop39Consumable(data: Shop39Data, itemId: string): { ok: boolean; error?: string; data: Shop39Data; kind?: ConsumableKind } {
  const item = shop39Item(itemId);
  if (!item?.consumable) return { ok: false, error: 'Objet non consommable.', data };
  if ((data.consumables[itemId] ?? 0) <= 0) return { ok: false, error: 'Aucun exemplaire en stock.', data };
  const kind = item.consumable.kind;
  if (kind === 'verre') return { ok: false, error: 'Le verre offert s’utilise assis au bar.', data };
  if (kind === 'chance' && data.luckyArmed) return { ok: false, error: 'Un jeton de chance est déjà actif.', data };
  if (kind === 'vip' && data.vipArmed) return { ok: false, error: 'Une entrée VIP est déjà active.', data };
  if (kind === 'xp' && data.xpBoostArmed) return { ok: false, error: 'Un boost d’XP est déjà actif.', data };
  const consumables = { ...data.consumables };
  const left = (consumables[itemId] ?? 0) - 1;
  if (left > 0) consumables[itemId] = left;
  else delete consumables[itemId];
  return {
    ok: true,
    kind,
    data: {
      ...data,
      consumables,
      luckyArmed: kind === 'chance' ? true : data.luckyArmed,
      vipArmed: kind === 'vip' ? true : data.vipArmed,
      xpBoostArmed: kind === 'xp' ? true : data.xpBoostArmed,
    },
  };
}

/** Valeur d'attribut DOM pour une catégorie de thème (accent / frame / ambiance). */
export type ThemeValueSlot = 'accent' | 'frame' | 'ambiance' | 'cardback' | 'felt' | 'dice' | 'chips';

export function themeAttrValue(data: Shop39Data, slot: ThemeValueSlot): string {
  const id = data.equipped[slot] ?? DEFAULT_EQUIPPED[slot];
  return shop39Item(id ?? '')?.themeValue ?? 'classique';
}

/** Applique les attributs de thème sur un élément racine (html) — testable sans DOM global. */
export function applyShop39Attributes(el: { setAttribute(name: string, value: string): void; removeAttribute(name: string): void }, data: Shop39Data): void {
  const set = (name: string, value: string) => el.setAttribute(name, value);
  set('data-p39-accent', themeAttrValue(data, 'accent'));
  set('data-p39-frame', themeAttrValue(data, 'frame'));
  set('data-p39-ambiance', themeAttrValue(data, 'ambiance'));
  set('data-p39-cardback', themeAttrValue(data, 'cardback'));
  set('data-p39-felt', themeAttrValue(data, 'felt'));
  set('data-p39-dice', themeAttrValue(data, 'dice'));
  set('data-p39-chips', themeAttrValue(data, 'chips'));
  set('data-p39-avatar', `${data.equipped.tenue ?? 'tenue-costume'}|${data.equipped.chapeau ?? ''}|${data.equipped.lunettes ?? ''}|${data.equipped.montre ?? ''}|${data.equipped.bijou ?? ''}`);
}

/** État compact pour le décor 3D du hall et des salles (HallScene.setBoutiqueDecor). */
export interface BoutiqueHallState {
  /** Décors équipés : clé = `${roomId}:${slot}`, valeur = itemId. */
  decor: Record<string, string>;
  /** Tenues et accessoires équipés (id d'article). */
  avatar: { tenue: string; chapeau?: string; lunettes?: string; montre?: string; bijou?: string };
  /** Objets de luxe possédés (ids d'articles). */
  luxe: string[];
}

export function boutiqueHallStateFrom(data: Shop39Data): BoutiqueHallState {
  const decor: Record<string, string> = {};
  for (const id of Object.values(data.equipped)) {
    if (!id) continue;
    const item = shop39Item(id);
    if (item?.category === 'decor' && item.decor) decor[`${item.decor.room}:${item.decor.slot}`] = id;
  }
  const luxe = Object.keys(data.owned).filter((id) => data.owned[id] && shop39Item(id)?.category === 'luxe');
  return {
    decor,
    avatar: {
      tenue: data.equipped.tenue ?? DEFAULT_EQUIPPED.tenue ?? 'tenue-costume',
      chapeau: data.equipped.chapeau,
      lunettes: data.equipped.lunettes,
      montre: data.equipped.montre,
      bijou: data.equipped.bijou,
    },
    luxe,
  };
}

/** Total dépensé par catégorie (pour le résumé de la boutique). */
export function ownedCountByCategory(data: Shop39Data): Record<Shop39Category, number> {
  const counts: Record<Shop39Category, number> = { decor: 0, outfit: 0, table: 0, theme: 0, consumable: 0, luxe: 0 };
  for (const item of SHOP39_ITEMS) {
    if (data.owned[item.id] || (data.consumables[item.id] ?? 0) > 0) counts[item.category] += 1;
  }
  return counts;
}
