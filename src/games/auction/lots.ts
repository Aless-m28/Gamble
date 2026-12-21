/**
 * Phase 35 — Les Enchères : catalogue des lots uniques de la salle de vente.
 * 18 lots : 6 décorations exclusives (uniquement gagnables aux enchères),
 * 6 machines à thème et 6 tableaux de la salle. Aucun achat réel : tout se
 * règle en Royal Chips virtuels.
 */
export type AuctionLotCategory = 'decor' | 'machine' | 'tableau';

export interface AuctionLotDef {
  id: string;
  nameFr: string;
  nameEn: string;
  category: AuctionLotCategory;
  emoji: string;
  descFr: string;
  descEn: string;
  /** Mise à prix en Royal Chips. */
  startBid: number;
  /** Valeur estimée (sert aux IA pour fixer leur plafond). */
  value: number;
  /** Décoration débloquée dans la boutique quand le lot est remporté. */
  decorationId?: string;
  /** Lot exclusif : uniquement gagnable aux enchères. */
  exclusive: boolean;
}

export const AUCTION_LOTS: readonly AuctionLotDef[] = [
  // ---------------------------------------------------------------- 6 décorations exclusives
  {
    id: 'lot-decor-tapis-marteau', nameFr: 'Tapis du Marteau', nameEn: 'Auctioneer’s Gavel Rug', category: 'decor', emoji: '🔨',
    descFr: 'Tapis bordeaux et or frappé d’un marteau de commissaire-priseur. Lot exclusif de la salle des Enchères.',
    descEn: 'Burgundy and gold rug stamped with an auctioneer’s gavel. Exclusive lot of the auction room.',
    startBid: 600, value: 1200, decorationId: 'decor-tapis-marteau', exclusive: true,
  },
  {
    id: 'lot-decor-tapis-commissaire', nameFr: 'Tapis Rouge du Commissaire', nameEn: 'Auctioneer’s Red Carpet', category: 'decor', emoji: '🟥',
    descFr: 'Le tapis rouge foulé par les grands enchérisseurs, liseré d’or et de velours.',
    descEn: 'The red carpet walked by great bidders, edged in gold and velvet.',
    startBid: 700, value: 1400, decorationId: 'decor-tapis-commissaire', exclusive: true,
  },
  {
    id: 'lot-decor-lustre-marteau', nameFr: 'Lustre du Marteau d’Or', nameEn: 'Golden Gavel Chandelier', category: 'decor', emoji: '💡',
    descFr: 'Lustre doré dont chaque pendentif évoque un marteau de commissaire-priseur.',
    descEn: 'Golden chandelier whose pendants echo an auctioneer’s gavel.',
    startBid: 800, value: 1600, decorationId: 'decor-lustre-marteau', exclusive: true,
  },
  {
    id: 'lot-decor-tableau-vente', nameFr: 'Tableau « La Vente Royale »', nameEn: '“The Royal Sale” Painting', category: 'decor', emoji: '🖼️',
    descFr: 'Toile encadrée d’or immortalisant la salle des Enchères et son estrade.',
    descEn: 'Gold-framed canvas capturing the auction room and its stage.',
    startBid: 900, value: 1800, decorationId: 'decor-tableau-vente', exclusive: true,
  },
  {
    id: 'lot-decor-orchidee-commissaire', nameFr: 'Orchidée du Commissaire', nameEn: 'Auctioneer’s Orchid', category: 'decor', emoji: '🌸',
    descFr: 'Orchidée pourpre et or posée dans un cache-pot de marbre noir.',
    descEn: 'Purple and gold orchid set in a black marble pot.',
    startBid: 500, value: 950, decorationId: 'decor-plante-orchidee-commissaire', exclusive: true,
  },
  {
    id: 'lot-decor-olivier-encheres', nameFr: 'Olivier des Enchères', nameEn: 'Auction Olive Tree', category: 'decor', emoji: '🪴',
    descFr: 'Olivier argenté en pot doré, symbole de la patience des enchérisseurs.',
    descEn: 'Silver olive tree in a gilded pot, symbol of bidders’ patience.',
    startBid: 500, value: 1000, decorationId: 'decor-plante-olivier-encheres', exclusive: true,
  },
  // ---------------------------------------------------------------- 6 machines à thème
  {
    id: 'lot-machine-ruche-or', nameFr: 'Machine à sous « Ruche d’Or »', nameEn: '“Golden Hive” Slot', category: 'machine', emoji: '🎰',
    descFr: 'Machine à sous de collection à rouleaux dorés, édition « Enchères ».',
    descEn: 'Collector slot with golden reels, “Auction” edition.',
    startBid: 400, value: 800, exclusive: false,
  },
  {
    id: 'lot-machine-flamant', nameFr: 'Machine à sous « Flamant Rose »', nameEn: '“Pink Flamingo” Slot', category: 'machine', emoji: '🦩',
    descFr: 'Cabinet rose néon et miroirs, thème de la salle des machines.',
    descEn: 'Neon pink cabinet with mirrors, themed on the slots room.',
    startBid: 450, value: 900, exclusive: false,
  },
  {
    id: 'lot-machine-marseille', nameFr: 'Machine à sous « Vieux Port »', nameEn: '“Old Harbour” Slot', category: 'machine', emoji: '⚓',
    descFr: 'Machine à sous en bois verni et laiton, inspirée du comptoir du bar.',
    descEn: 'Varnished wood and brass slot inspired by the bar counter.',
    startBid: 350, value: 700, exclusive: false,
  },
  {
    id: 'lot-machine-astral', nameFr: 'Machine à sous « Comète 243 »', nameEn: '“Comet 243” Slot', category: 'machine', emoji: '☄️',
    descFr: 'Machine à sous cinq rouleaux aux néons violets, venue du Salon Astral.',
    descEn: 'Five-reel slot with violet neon from the Astral Lounge.',
    startBid: 500, value: 1000, exclusive: false,
  },
  {
    id: 'lot-machine-kraken', nameFr: 'Machine à sous « Tentacule »', nameEn: '“Tentacle” Slot', category: 'machine', emoji: '🐙',
    descFr: 'Machine à sous de la Taverne du Pirate, coque de bois et tentacules sculptés.',
    descEn: 'Pirate Tavern slot with wooden shell and carved tentacles.',
    startBid: 400, value: 850, exclusive: false,
  },
  {
    id: 'lot-machine-couronne', nameFr: 'Machine à sous « Couronne Royale »', nameEn: '“Royal Crown” Slot', category: 'machine', emoji: '👑',
    descFr: 'Machine à sous du Belvédère, couronne dorée et vitre bleu nuit.',
    descEn: 'Belvedere slot with golden crown and midnight-blue glass.',
    startBid: 550, value: 1100, exclusive: false,
  },
  // ---------------------------------------------------------------- 6 tableaux de la salle
  {
    id: 'lot-tableau-nuit-encheres', nameFr: 'Tableau « Nuit de Vente »', nameEn: '“Auction Night” Painting', category: 'tableau', emoji: '🌃',
    descFr: 'La salle des Enchères à la nuit tombée, estrade éclairée et marteau levé.',
    descEn: 'The auction room at nightfall, lit stage and raised gavel.',
    startBid: 300, value: 650, exclusive: false,
  },
  {
    id: 'lot-tableau-hall', nameFr: 'Tableau « Lustres du Hall »', nameEn: '“Hall Chandeliers” Painting', category: 'tableau', emoji: '✨',
    descFr: 'Les lustres du hall principal peints à l’huile sur toile dorée.',
    descEn: 'The main hall’s chandeliers in oil on gilded canvas.',
    startBid: 320, value: 680, exclusive: false,
  },
  {
    id: 'lot-tableau-slot', nameFr: 'Tableau « Rouleaux de Feu »', nameEn: '“Fire Reels” Painting', category: 'tableau', emoji: '🔥',
    descFr: 'Un alignement de sept flammes sur fond de salle des machines.',
    descEn: 'A row of flaming sevens over the slots room.',
    startBid: 280, value: 600, exclusive: false,
  },
  {
    id: 'lot-tableau-belvedere', nameFr: 'Tableau « Ville Vue d’En Haut »', nameEn: '“City from Above” Painting', category: 'tableau', emoji: '🌆',
    descFr: 'La ville illuminée vue depuis les baies vitrées du Belvédère.',
    descEn: 'The lit city seen through the Belvedere windows.',
    startBid: 360, value: 720, exclusive: false,
  },
  {
    id: 'lot-tableau-lagon', nameFr: 'Tableau « Reflets du Lagon »', nameEn: '“Lagoon Reflections” Painting', category: 'tableau', emoji: '🌊',
    descFr: 'Eau turquoise et palmiers, souvenir du Lagon du Royale.',
    descEn: 'Turquoise water and palms, a keepsake from the Royale Lagoon.',
    startBid: 300, value: 640, exclusive: false,
  },
  {
    id: 'lot-tableau-cabaret', nameFr: 'Tableau « Rideau d’Or »', nameEn: '“Golden Curtain” Painting', category: 'tableau', emoji: '🎭',
    descFr: 'Le rideau pourpre du Cabaret d’Or, brodé de fils dorés.',
    descEn: 'The purple curtain of the Golden Cabaret, embroidered with gold thread.',
    startBid: 340, value: 700, exclusive: false,
  },
];

export const AUCTION_EXCLUSIVE_LOTS = AUCTION_LOTS.filter((l) => l.exclusive);
export const AUCTION_LOT_COUNT = AUCTION_LOTS.length;
export const AUCTION_SALE_SIZE = 5;

export function auctionLot(id: string): AuctionLotDef | undefined {
  return AUCTION_LOTS.find((l) => l.id === id);
}

export function lotsWonCount(ownedLotIds: readonly string[]): number {
  return ownedLotIds.filter((id) => !!auctionLot(id)).length;
}
