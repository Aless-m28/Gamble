/**
 * Phase 26 — Boutique de décorations (données pures, testables).
 * Tapis, luminaires, tableaux et plantes s'achètent en RC ou avec une clé de
 * coffre, s'appliquent salle par salle et restent dans la sauvegarde.
 */
export type DecorCategory = 'tapis' | 'luminaire' | 'tableau' | 'plante';
export type DecorCurrency = 'rc' | 'keys';

export interface DecorItem {
  id: string;
  category: DecorCategory;
  nameFr: string;
  nameEn: string;
  descFr: string;
  descEn: string;
  price: number;
  currency: DecorCurrency;
  emoji: string;
  /** Couleur principale utilisée par l'aperçu et le rendu 3D. */
  color: string;
  /** Couleur secondaire (liseré, cadre, feuillage…). */
  accent: string;
  /** Phase 35 — lot exclusif : uniquement gagnable aux Enchères, jamais en boutique. */
  auctionOnly?: boolean;
}

export const DECOR_CATEGORIES: Array<{ id: DecorCategory; fr: string; en: string; icon: string }> = [
  { id: 'tapis', fr: 'Tapis', en: 'Rugs', icon: '🟥' },
  { id: 'luminaire', fr: 'Luminaires', en: 'Light fixtures', icon: '💡' },
  { id: 'tableau', fr: 'Tableaux', en: 'Paintings', icon: '🖼️' },
  { id: 'plante', fr: 'Plantes', en: 'Plants', icon: '🪴' },
];

export const DECOR_ITEMS: readonly DecorItem[] = [
  // Tapis
  { id: 'decor-tapis-rubis', category: 'tapis', nameFr: 'Tapis Rubis', nameEn: 'Ruby Rug', descFr: 'Un grand tapis rouge profond à liseré or, posé au centre de la salle.', descEn: 'A large deep-red rug with a gold border, laid in the centre of the room.', price: 350, currency: 'rc', emoji: '🟥', color: '#6e1224', accent: '#f6c453' },
  { id: 'decor-tapis-ocean', category: 'tapis', nameFr: 'Tapis Océan', nameEn: 'Ocean Rug', descFr: 'Bleu nuit et turquoise, pour une salle fraîche et calme.', descEn: 'Midnight blue and turquoise for a cool, calm room.', price: 500, currency: 'rc', emoji: '🟦', color: '#123a5c', accent: '#5ad8ff' },
  { id: 'decor-tapis-etoile', category: 'tapis', nameFr: 'Tapis Étoilé', nameEn: 'Starry Rug', descFr: 'Un tapis violet constellation, étoilé d’or, acheté avec une clé de coffre.', descEn: 'A purple constellation rug dusted with gold, bought with a chest key.', price: 1, currency: 'keys', emoji: '🌌', color: '#2a1a52', accent: '#ffd77a' },
  // Luminaires
  { id: 'decor-lustre-cristal', category: 'luminaire', nameFr: 'Lustre de Cristal', nameEn: 'Crystal Chandelier', descFr: 'Un grand lustre suspendu : anneau doré, perles de cristal et sphère chaude.', descEn: 'A large hanging chandelier: golden ring, crystal drops and a warm globe.', price: 900, currency: 'rc', emoji: '💎', color: '#ffe9c4', accent: '#e6c15c' },
  { id: 'decor-lustre-aurore', category: 'luminaire', nameFr: 'Lustre Aurore', nameEn: 'Aurora Chandelier', descFr: 'Vert et violet lumineux, acheté avec une clé de coffre.', descEn: 'Glowing green and violet, bought with a chest key.', price: 1, currency: 'keys', emoji: '🌠', color: '#39c98a', accent: '#a78bfa' },
  { id: 'decor-suspension-cuivre', category: 'luminaire', nameFr: 'Suspension Cuivre', nameEn: 'Copper Pendant', descFr: 'Une suspension conique en cuivre brossé, chaude et discrète.', descEn: 'A brushed-copper cone pendant, warm and understated.', price: 450, currency: 'rc', emoji: '🔶', color: '#b46a3c', accent: '#ffcf8f' },
  // Tableaux
  { id: 'decor-tableau-nuit', category: 'tableau', nameFr: 'Tableau Ville de Nuit', nameEn: 'Night City Painting', descFr: 'Une toile encadrée de la ville illuminée, la vue du Belvédère.', descEn: 'A framed canvas of the lit-up city, the Belvedere view.', price: 400, currency: 'rc', emoji: '🌃', color: '#16264a', accent: '#ffd77a' },
  { id: 'decor-tableau-royal', category: 'tableau', nameFr: 'Tableau Couronne Royale', nameEn: 'Royal Crown Painting', descFr: 'Une couronne d’or sur fond pourpre, dans un cadre doré.', descEn: 'A golden crown on purple, in a gilded frame.', price: 650, currency: 'rc', emoji: '🖼️', color: '#5a1220', accent: '#f6c453' },
  { id: 'decor-tableau-or', category: 'tableau', nameFr: 'Tableau Feuille d’Or', nameEn: 'Gold Leaf Painting', descFr: 'Une composition abstraite à la feuille d’or, achetée avec une clé de coffre.', descEn: 'An abstract gold-leaf piece, bought with a chest key.', price: 1, currency: 'keys', emoji: '✨', color: '#2a2214', accent: '#ffe08a' },
  // Phase 28 — objets liés aux salles thématiques
  { id: 'decor-tapis-craps', category: 'tapis', nameFr: 'Tapis des Dés', nameEn: 'Dice Rug', descFr: 'Un tapis vert et or pour la salle des Dés, inspiré des tables de craps.', descEn: 'A green and gold rug for the dice room, inspired by the craps tables.', price: 550, currency: 'rc', emoji: '🎲', color: '#12462e', accent: '#f6c453' },
  { id: 'decor-lustre-taverne', category: 'luminaire', nameFr: 'Lanterne de Taverne', nameEn: 'Tavern Lantern', descFr: 'Une lanterne de cuivre chaud pour la taverne du Kraken.', descEn: 'A warm copper lantern for the Kraken tavern.', price: 600, currency: 'rc', emoji: '🏮', color: '#c46a2a', accent: '#ffd79a' },
  { id: 'decor-tableau-astral', category: 'tableau', nameFr: 'Tableau Nébuleuse Astrale', nameEn: 'Astral Nebula Painting', descFr: 'Une nébuleuse violette et turquoise pour le Salon Astral.', descEn: 'A violet and turquoise nebula for the Astral Lounge.', price: 700, currency: 'rc', emoji: '🌌', color: '#241a4a', accent: '#7be0ff' },
  { id: 'decor-plante-belvedere', category: 'plante', nameFr: 'Olivier du Belvédère', nameEn: 'Belvedere Olive Tree', descFr: 'Un olivier argenté en pot de marbre, réservé au Belvédère.', descEn: 'A silver olive tree in a marble pot, reserved for the Belvedere.', price: 1, currency: 'keys', emoji: '🫒', color: '#4a6b52', accent: '#e6e2d3' },
  // Phase 29 — 4 décorations pour le Belvédère
  { id: 'decor-belvedere-velours', category: 'tapis', nameFr: 'Tapis Velours du Belvédère', nameEn: 'Belvedere Velvet Rug', descFr: 'Un tapis bleu nuit et or pour la salle haute limite du Belvédère.', descEn: 'A midnight-blue and gold rug for the Belvedere high-limit room.', price: 800, currency: 'rc', emoji: '🧶', color: '#1c335c', accent: '#f6c453' },
  { id: 'decor-belvedere-lustre', category: 'luminaire', nameFr: 'Lustre Horizon', nameEn: 'Horizon Chandelier', descFr: 'Un lustre cristallin qui rappelle les lumières de la ville vue du Belvédère.', descEn: 'A crystal chandelier echoing the city lights seen from the Belvedere.', price: 900, currency: 'rc', emoji: '💎', color: '#28324a', accent: '#b8d6ff' },
  { id: 'decor-belvedere-city', category: 'tableau', nameFr: 'Tableau Ville de Nuit', nameEn: 'Night City Painting', descFr: 'Une toile grand format des gratte-ciels illuminés, spécialement pour le Belvédère.', descEn: 'A large canvas of lit skyscrapers, made for the Belvedere.', price: 950, currency: 'rc', emoji: '🌃', color: '#0b1730', accent: '#ffd98a' },
  { id: 'decor-belvedere-olivier', category: 'plante', nameFr: 'Cyprès du Belvédère', nameEn: 'Belvedere Cypress', descFr: 'Un cyprès taillé en pot de marbre bleu, pour la terrasse vitrée du Belvédère.', descEn: 'A trimmed cypress in a blue marble pot for the Belvedere glass terrace.', price: 1, currency: 'keys', emoji: '🌲', color: '#1e3a36', accent: '#7fb6ff' },
  // Plantes
  { id: 'decor-plante-palmier', category: 'plante', nameFr: 'Palmier d’Intérieur', nameEn: 'Indoor Palm', descFr: 'Un palmier en pot de laiton, haut et graphique.', descEn: 'A tall, graphic palm in a brass pot.', price: 300, currency: 'rc', emoji: '🌴', color: '#1f6b45', accent: '#c9a24a' },
  { id: 'decor-plante-monstera', category: 'plante', nameFr: 'Monstera', nameEn: 'Monstera', descFr: 'De grandes feuilles vertes dans un pot de marbre noir.', descEn: 'Big green leaves in a black marble pot.', price: 350, currency: 'rc', emoji: '🪴', color: '#2f8f5c', accent: '#1a1a20' },
  { id: 'decor-plante-bonsai', category: 'plante', nameFr: 'Bonsaï d’Or', nameEn: 'Golden Bonsai', descFr: 'Un bonsaï miniature et son pot doré, acheté avec une clé de coffre.', descEn: 'A miniature bonsai in a golden pot, bought with a chest key.', price: 1, currency: 'keys', emoji: '🌳', color: '#3d7a4e', accent: '#e6c15c' },
  // Phase 34 — 20 nouvelles décorations inspirées du Studio et du plateau télévisé (5 par catégorie).
  { id: 'decor-tapis-studio', category: 'tapis', nameFr: 'Tapis Rouge du Studio', nameEn: 'Studio Red Carpet', descFr: 'Le tapis rouge des grands soirs, liseré de néon rose comme le plateau du Grand Quiz.', descEn: 'The red carpet of big nights, edged with pink neon like the Grand Quiz set.', price: 900, currency: 'rc', emoji: '🎬', color: '#7a1230', accent: '#ff4d8d' },
  { id: 'decor-tapis-plateau', category: 'tapis', nameFr: 'Tapis Damier du Plateau', nameEn: 'Checkerboard Set Rug', descFr: 'Un damier noir et or qui dessine le sol d’un plateau de télévision.', descEn: 'A black-and-gold checkerboard tracing a TV studio floor.', price: 950, currency: 'rc', emoji: '🏁', color: '#141018', accent: '#f6c453' },
  { id: 'decor-tapis-quiz', category: 'tapis', nameFr: 'Tapis Cagnotte', nameEn: 'Jackpot Pot Rug', descFr: 'Vert émeraude et or, frappé d’un point d’interrogation géant.', descEn: 'Emerald green and gold, stamped with a giant question mark.', price: 1000, currency: 'rc', emoji: '❓', color: '#0e3d2c', accent: '#ffd166' },
  { id: 'decor-tapis-projecteur', category: 'tapis', nameFr: 'Tapis Faisceau Lumineux', nameEn: 'Spotlight Beam Rug', descFr: 'Bleu nuit et or, ses rayons semblent sortir des projecteurs.', descEn: 'Midnight blue and gold, its rays seem to pour from the spotlights.', price: 1, currency: 'keys', emoji: '🔦', color: '#101a3a', accent: '#ffd98a' },
  { id: 'decor-tapis-camera', category: 'tapis', nameFr: 'Tapis Caméra Rouge', nameEn: 'Red Camera Rug', descFr: 'Un tapis pourpre et or avec un voyant rouge « en direct ».', descEn: 'A purple and gold rug with a red “on air” light.', price: 1200, currency: 'rc', emoji: '🔴', color: '#3a1028', accent: '#ff3b4d' },
  { id: 'decor-luminaire-projecteur', category: 'luminaire', nameFr: 'Projecteur de Plateau', nameEn: 'Studio Spotlight', descFr: 'Un projecteur orientable en métal noir, monté sur étrier doré.', descEn: 'A swivelling black-metal spotlight on a golden yoke.', price: 1100, currency: 'rc', emoji: '🔦', color: '#1c1c24', accent: '#ffe6a8' },
  { id: 'decor-luminaire-neon-quiz', category: 'luminaire', nameFr: 'Néon Quiz Rose', nameEn: 'Pink Quiz Neon', descFr: 'Un néon rose en forme de point d’interrogation pour le plateau.', descEn: 'A pink question-mark neon for the set.', price: 1050, currency: 'rc', emoji: '💗', color: '#ff4d8d', accent: '#ffd1e4' },
  { id: 'decor-luminaire-poursuite', category: 'luminaire', nameFr: 'Poursuite Dorée', nameEn: 'Golden Follow Spot', descFr: 'Une poursuite de télévision dorée, verre chaud et volets réglables.', descEn: 'A golden TV follow spot with warm glass and adjustable shutters.', price: 1300, currency: 'rc', emoji: '🌟', color: '#c9963a', accent: '#fff1c4' },
  { id: 'decor-luminaire-rampe', category: 'luminaire', nameFr: 'Rampe de Studio', nameEn: 'Studio Light Bar', descFr: 'Une rampe de six ampoules chaudes suspendue au-dessus du plateau.', descEn: 'A six-bulb warm light bar hung above the set.', price: 1, currency: 'keys', emoji: '💡', color: '#2a2028', accent: '#ffcf7a' },
  { id: 'decor-luminaire-enseigne-direct', category: 'luminaire', nameFr: 'Enseigne « En Direct »', nameEn: '“On Air” Sign', descFr: 'Une enseigne lumineuse rouge « EN DIRECT » pour le mur du Studio.', descEn: 'A red glowing “ON AIR” sign for the Studio wall.', price: 1500, currency: 'rc', emoji: '📺', color: '#ff2f45', accent: '#ffe6e6' },
  { id: 'decor-tableau-grand-ecran', category: 'tableau', nameFr: 'Tableau Grand Écran', nameEn: 'Big Screen Painting', descFr: 'Une toile grand format imitant l’écran géant du plateau, en dégradé rose et or.', descEn: 'A large canvas mimicking the set’s giant screen in pink and gold gradient.', price: 1150, currency: 'rc', emoji: '🖼️', color: '#241238', accent: '#ff4d8d' },
  { id: 'decor-tableau-quiz', category: 'tableau', nameFr: 'Tableau Question Bonus', nameEn: 'Bonus Question Painting', descFr: 'Un point d’interrogation doré sur fond mythique de jeu télévisé.', descEn: 'A golden question mark on a classic game-show backdrop.', price: 1000, currency: 'rc', emoji: '❓', color: '#1a1550', accent: '#ffd166' },
  { id: 'decor-tableau-talk-show', category: 'tableau', nameFr: 'Tableau Talk-Show', nameEn: 'Talk Show Painting', descFr: 'Le décor d’un plateau nocturne : ville illuminée et projecteurs croisés.', descEn: 'A late-night set: lit city and crossed spotlights.', price: 1250, currency: 'rc', emoji: '🌃', color: '#121a3a', accent: '#ff7ab8' },
  { id: 'decor-tableau-coulisses', category: 'tableau', nameFr: 'Tableau Coulisses', nameEn: 'Backstage Painting', descFr: 'Une affiche de scène encadrée d’or, achetée avec une clé de coffre.', descEn: 'A gilded stage poster, bought with a chest key.', price: 1, currency: 'keys', emoji: '🎭', color: '#3a141c', accent: '#f6c453' },
  { id: 'decor-tableau-jackpot-hall', category: 'tableau', nameFr: 'Tableau Jackpot Personnel', nameEn: 'Personal Jackpot Painting', descFr: 'Un tableau doré célébrant votre jackpot personnel et ses montants qui grimpent.', descEn: 'A gilded painting celebrating your personal jackpot and its climbing total.', price: 1600, currency: 'rc', emoji: '💰', color: '#2a1f10', accent: '#ffe08a' },
  { id: 'decor-plante-ficus-studio', category: 'plante', nameFr: 'Ficus de Plateau', nameEn: 'Studio Ficus', descFr: 'Un grand ficus en pot laqué noir, comme sur les plateaux de télévision.', descEn: 'A tall ficus in a black lacquered pot, just like on TV sets.', price: 700, currency: 'rc', emoji: '🌿', color: '#256b45', accent: '#f6c453' },
  { id: 'decor-plante-palmier-neon', category: 'plante', nameFr: 'Palmier Néon', nameEn: 'Neon Palm', descFr: 'Un palmier stylisé éclairé par un liseré rose et turquoise.', descEn: 'A stylised palm lit by a pink and turquoise trim.', price: 1, currency: 'keys', emoji: '🌴', color: '#1c5c4a', accent: '#ff4d8d' },
  { id: 'decor-plante-orchidee-doree', category: 'plante', nameFr: 'Orchidée Dorée', nameEn: 'Golden Orchid', descFr: 'Une orchidée blanche et or dans un cache-pot de marbre, pour le pupitre du Studio.', descEn: 'A white-and-gold orchid in a marble pot for the Studio lectern.', price: 800, currency: 'rc', emoji: '🌸', color: '#f2e6ee', accent: '#e6c15c' },
  { id: 'decor-plante-cactus-projecteur', category: 'plante', nameFr: 'Cactus Spot', nameEn: 'Spotlight Cactus', descFr: 'Un cactus colonne dans un pot de laiton, élégant et graphique.', descEn: 'A column cactus in a brass pot, elegant and graphic.', price: 850, currency: 'rc', emoji: '🌵', color: '#2f6b4a', accent: '#c9963a' },
  { id: 'decor-plante-jardin-studio', category: 'plante', nameFr: 'Jardin de Studio', nameEn: 'Studio Garden', descFr: 'Un parterre de trois plantes vertes en bac doré pour habiller le plateau.', descEn: 'A trio of green plants in a gilded planter to dress the set.', price: 1400, currency: 'rc', emoji: '🪴', color: '#1f6b45', accent: '#ffd166' },
  // Phase 35 — 20 nouvelles décorations inspirées des Enchères (5 par catégorie, dont 6 lots exclusifs).
  // Tapis
  { id: 'decor-tapis-marteau', category: 'tapis', nameFr: 'Tapis du Marteau', nameEn: 'Auctioneer’s Gavel Rug', descFr: 'Tapis bordeaux et or frappé d’un marteau de commissaire-priseur ; lot exclusif des Enchères.', descEn: 'Burgundy and gold rug stamped with an auctioneer’s gavel; exclusive auction lot.', price: 0, currency: 'rc', emoji: '🔨', color: '#6e1224', accent: '#f6c453', auctionOnly: true },
  { id: 'decor-tapis-commissaire', category: 'tapis', nameFr: 'Tapis Rouge du Commissaire', nameEn: 'Auctioneer’s Red Carpet', descFr: 'Le tapis rouge foulé par les grands enchérisseurs, liseré d’or et de velours ; lot exclusif.', descEn: 'The red carpet walked by great bidders, edged in gold and velvet; exclusive lot.', price: 0, currency: 'rc', emoji: '🟥', color: '#7a1230', accent: '#ffd166', auctionOnly: true },
  { id: 'decor-tapis-estrade-or', category: 'tapis', nameFr: 'Tapis de l’Estrade', nameEn: 'Auction Stage Rug', descFr: 'Un tapis or et cramoisi pour l’estrade du commissaire-priseur.', descEn: 'A gold and crimson rug for the auctioneer’s stage.', price: 950, currency: 'rc', emoji: '🧶', color: '#5c1026', accent: '#e0a13c' },
  { id: 'decor-tapis-rouge-vente', category: 'tapis', nameFr: 'Tapis Rouge de la Vente', nameEn: 'Auction Red Rug', descFr: 'Rouge profond et or, il dessine l’allée des enchérisseurs.', descEn: 'Deep red and gold, it draws the bidders’ aisle.', price: 1050, currency: 'rc', emoji: '🟥', color: '#6a0f22', accent: '#ffe08a' },
  { id: 'decor-tapis-lots-prestige', category: 'tapis', nameFr: 'Tapis des Lots de Prestige', nameEn: 'Prestige Lots Rug', descFr: 'Bleu nuit et or frappé de losanges, acheté avec une clé de coffre.', descEn: 'Midnight blue and gold with stamped diamonds, bought with a chest key.', price: 1, currency: 'keys', emoji: '🔷', color: '#101a3a', accent: '#e0a13c' },
  // Luminaires
  { id: 'decor-lustre-marteau', category: 'luminaire', nameFr: 'Lustre du Marteau d’Or', nameEn: 'Golden Gavel Chandelier', descFr: 'Lustre doré dont chaque pendentif évoque un marteau de commissaire-priseur ; lot exclusif.', descEn: 'Golden chandelier whose pendants echo an auctioneer’s gavel; exclusive lot.', price: 0, currency: 'rc', emoji: '💡', color: '#ffe9c4', accent: '#e0a13c', auctionOnly: true },
  { id: 'decor-luminaire-estrade', category: 'luminaire', nameFr: 'Projecteurs d’Estrade', nameEn: 'Stage Spotlights', descFr: 'Trois projecteurs dorés qui éclairent l’estrade et le marteau.', descEn: 'Three golden spotlights lighting the stage and the gavel.', price: 1200, currency: 'rc', emoji: '🔦', color: '#2a2028', accent: '#ffe6a8' },
  { id: 'decor-luminaire-neon-adjudication', category: 'luminaire', nameFr: 'Néon « Adjugé ! »', nameEn: '“Sold!” Neon', descFr: 'Un néon cramoisi et or qui annonce chaque adjudication.', descEn: 'A crimson and gold neon announcing every sale.', price: 1100, currency: 'rc', emoji: '📢', color: '#e0a13c', accent: '#ff7a8a' },
  { id: 'decor-luminaire-pendule-encheres', category: 'luminaire', nameFr: 'Pendule des Enchères', nameEn: 'Auction Pendant', descFr: 'Une suspension en laiton et verre ambré au-dessus de la table des lots.', descEn: 'A brass and amber glass pendant above the lots table.', price: 900, currency: 'rc', emoji: '🏮', color: '#b46a3c', accent: '#ffcf8f' },
  { id: 'decor-luminaire-guirlande-lots', category: 'luminaire', nameFr: 'Guirlande des Lots', nameEn: 'Lots Garland', descFr: 'Une guirlande de petites ampoules chaudes pour la vitrine des lots, achetée avec une clé de coffre.', descEn: 'A string of warm little bulbs for the lots display, bought with a chest key.', price: 1, currency: 'keys', emoji: '✨', color: '#ffd166', accent: '#e0a13c' },
  // Tableaux
  { id: 'decor-tableau-vente', category: 'tableau', nameFr: 'Tableau « La Vente Royale »', nameEn: '“The Royal Sale” Painting', descFr: 'Toile encadrée d’or immortalisant la salle des Enchères et son estrade ; lot exclusif.', descEn: 'Gold-framed canvas capturing the auction room and its stage; exclusive lot.', price: 0, currency: 'rc', emoji: '🖼️', color: '#2a1418', accent: '#e0a13c', auctionOnly: true },
  { id: 'decor-tableau-marteau-or', category: 'tableau', nameFr: 'Tableau Marteau d’Or', nameEn: 'Golden Gavel Painting', descFr: 'Un marteau de commissaire-priseur sur fond cramoisi et or.', descEn: 'An auctioneer’s gavel on crimson and gold.', price: 1250, currency: 'rc', emoji: '🔨', color: '#3a1018', accent: '#ffd166' },
  { id: 'decor-tableau-estrade', category: 'tableau', nameFr: 'Tableau de l’Estrade', nameEn: 'Stage Painting', descFr: 'L’estrade des Enchères vue depuis le public, dans un cadre doré.', descEn: 'The auction stage seen from the audience, in a gilded frame.', price: 1100, currency: 'rc', emoji: '🎨', color: '#241218', accent: '#f6c453' },
  { id: 'decor-tableau-lots-royaux', category: 'tableau', nameFr: 'Tableau des Lots Royaux', nameEn: 'Royal Lots Painting', descFr: 'Une nature morte de lots précieux : diamants, couronnes et parchemins.', descEn: 'A still life of precious lots: diamonds, crowns and scrolls.', price: 1300, currency: 'rc', emoji: '💎', color: '#101a3a', accent: '#e0a13c' },
  { id: 'decor-tableau-affiche-adjuge', category: 'tableau', nameFr: 'Affiche « Adjugé ! »', nameEn: '“Sold!” Poster', descFr: 'Une affiche vintage encadrée pour la salle des ventes, achetée avec une clé de coffre.', descEn: 'A framed vintage poster for the auction room, bought with a chest key.', price: 1, currency: 'keys', emoji: '📜', color: '#3a1c10', accent: '#ffd166' },
  // Plantes
  { id: 'decor-plante-orchidee-commissaire', category: 'plante', nameFr: 'Orchidée du Commissaire', nameEn: 'Auctioneer’s Orchid', descFr: 'Orchidée pourpre et or posée dans un cache-pot de marbre noir ; lot exclusif.', descEn: 'Purple and gold orchid set in a black marble pot; exclusive lot.', price: 0, currency: 'rc', emoji: '🌸', color: '#f2e6ee', accent: '#e0a13c', auctionOnly: true },
  { id: 'decor-plante-olivier-encheres', category: 'plante', nameFr: 'Olivier des Enchères', nameEn: 'Auction Olive Tree', descFr: 'Olivier argenté en pot doré, symbole de la patience des enchérisseurs ; lot exclusif.', descEn: 'Silver olive tree in a gilded pot, symbol of bidders’ patience; exclusive lot.', price: 0, currency: 'rc', emoji: '🪴', color: '#4a6b52', accent: '#e0a13c', auctionOnly: true },
  { id: 'decor-plante-bonsai-adjudication', category: 'plante', nameFr: 'Bonsaï de l’Adjudication', nameEn: 'Auction Bonsai', descFr: 'Un bonsaï taillé dans un pot doré, posé sur la table des lots.', descEn: 'A trimmed bonsai in a golden pot on the lots table.', price: 900, currency: 'rc', emoji: '🌳', color: '#3d7a4e', accent: '#ffd166' },
  { id: 'decor-plante-palmier-estrade', category: 'plante', nameFr: 'Palmier de l’Estrade', nameEn: 'Stage Palm', descFr: 'Un palmier en pot de laiton qui encadre l’estrade des Enchères.', descEn: 'A palm in a brass pot framing the auction stage.', price: 1000, currency: 'rc', emoji: '🌴', color: '#1f6b45', accent: '#e0a13c' },
  { id: 'decor-plante-jardin-lots', category: 'plante', nameFr: 'Jardin des Lots', nameEn: 'Lots Garden', descFr: 'Trois plantes vertes en bac doré pour habiller la vitrine des lots, achetées avec une clé de coffre.', descEn: 'Three green plants in a gilded planter for the lots display, bought with a chest key.', price: 1, currency: 'keys', emoji: '🪴', color: '#1f6b45', accent: '#ffd166' },
];


export function decorItem(id: string): DecorItem | undefined {
  return DECOR_ITEMS.find((d) => d.id === id);
}

export function decorPriceLabel(item: DecorItem, lang: 'fr' | 'en' = 'fr'): string {
  if (item.auctionOnly) return lang === 'en' ? 'Exclusive lot — auction only' : 'Lot exclusif — aux enchères';
  if (item.currency === 'keys') return `${item.price} ${lang === 'en' ? 'chest key' : 'clé de coffre'}${item.price > 1 ? 's' : ''}`;
  return `${item.price} RC`;
}

export interface DecorState {
  owned: string[];
  /** Décoration appliquée par salle (RoomId -> itemId). */
  applied: Record<string, string>;
  /** Aperçu temporaire (non sauvegardé). */
  preview: { roomId: string; itemId: string } | null;
}

export function defaultDecorState(): DecorState {
  return { owned: [], applied: {}, preview: null };
}

export function sanitizeDecorState(raw: unknown): DecorState {
  const base = defaultDecorState();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const owned = Array.isArray(d.owned) ? Array.from(new Set(d.owned.filter((x): x is string => typeof x === 'string' && !!decorItem(x)))) : [];
  const applied: Record<string, string> = {};
  if (d.applied && typeof d.applied === 'object') {
    for (const [room, item] of Object.entries(d.applied as Record<string, unknown>)) {
      if (typeof item === 'string' && owned.includes(item) && !!decorItem(item)) applied[room] = item;
    }
  }
  return { owned, applied, preview: null };
}

/** Achat : vérifie prix/possession et renvoie le nouvel état ou une erreur. */
export function buyDecor(
  state: DecorState,
  itemId: string,
  funds: { rc: number; keys: number },
): { ok: boolean; error?: string; state: DecorState; price?: number } {
  const item = decorItem(itemId);
  if (!item) return { ok: false, error: 'Décoration introuvable.', state };
  if (state.owned.includes(itemId)) return { ok: false, error: 'Décoration déjà possédée.', state };
  if (item.auctionOnly) return { ok: false, error: 'Lot exclusif : à remporter aux Enchères.', state };
  if (item.currency === 'keys' && funds.keys < item.price) return { ok: false, error: 'Clés de coffre insuffisantes.', state, price: item.price };
  if (item.currency === 'rc' && funds.rc < item.price) return { ok: false, error: 'Solde insuffisant.', state, price: item.price };
  return { ok: true, state: { ...state, owned: [...state.owned, itemId] }, price: item.price };
}

/** Applique (ou retire avec null) une décoration possédée dans une salle. */
export function applyDecor(state: DecorState, roomId: string, itemId: string | null): { ok: boolean; error?: string; state: DecorState } {
  if (itemId === null) {
    const next = { ...state.applied };
    delete next[roomId];
    return { ok: true, state: { ...state, applied: next } };
  }
  if (!state.owned.includes(itemId)) return { ok: false, error: 'Achetez cette décoration avant de l’appliquer.', state };
  return { ok: true, state: { ...state, applied: { ...state.applied, [roomId]: itemId } } };
}
