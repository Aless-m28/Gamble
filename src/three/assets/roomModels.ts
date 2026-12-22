/**
 * Phase 42 — manifeste des GLB utilisés par chaque salle, généré en instrumentant
 * les constructeurs (`collectModelRequests`) puis vérifié par test. Le hall, la
 * coque et les PNJ forment le noyau chargé au démarrage ; chaque autre salle
 * ne télécharge ses GLB qu'à sa première ouverture.
 */
import type { ModelName } from './ModelLibrary';

export const ROOM_MODEL_MANIFEST: Readonly<Record<string, readonly ModelName[]>> = {
  hall: ['armchair', 'banque_comptoir', 'banquier', 'chandelier', 'chandelier_b', 'column', 'column_b', 'planter', 'planter_b', 'reception_desk', 'sofa', 'statue', 'statue_b'],
  slots: ['chandelier', 'chandelier_b'],
  blackjack: ['baccarat_table', 'baccarat_table_b', 'blackjack_table', 'blackjack_table_b', 'chandelier', 'chandelier_b', 'chips_black', 'chips_blue', 'chips_gold', 'chips_red', 'pendant_lamp', 'pendant_lamp_b', 'planter', 'planter_b'],
  poker: ['chandelier', 'chandelier_b', 'chips_blue', 'chips_green', 'chips_red', 'patron', 'pendant_lamp', 'pendant_lamp_b', 'planter', 'planter_b', 'poker_table', 'poker_table_b'],
  roulette: ['chandelier', 'chandelier_b', 'chips_blue', 'chips_gold', 'chips_red', 'p33_colonne', 'pendant_lamp', 'pendant_lamp_b', 'roulette_table', 'roulette_table_b'],
  craps: ['chandelier', 'chandelier_b', 'chips_blue', 'chips_green', 'chips_red', 'craps_table', 'craps_table_b', 'p33_colonne', 'p33_fauteuil', 'p33_lustre', 'p33_palmier', 'pendant_lamp', 'pendant_lamp_b', 'planter', 'planter_b'],
  tournaments: ['chandelier', 'chandelier_b', 'p33_banquette', 'p33_colonne', 'p33_fauteuil', 'p33_lustre', 'p33_palmier'],
  vip: ['baccarat_table', 'baccarat_table_b', 'chandelier', 'chandelier_b', 'chips_gold', 'chips_red', 'p33_applique', 'p33_banquette', 'p33_cadre', 'p33_colonne', 'p33_fauteuil', 'p33_lustre', 'p33_palmier'],
  social: ['chandelier', 'chandelier_b', 'fountain', 'p33_applique', 'p33_banquette', 'p33_colonne', 'p33_fauteuil', 'p33_lustre', 'p33_palmier', 'prize_wheel', 'prize_wheel_b', 'vitrine'],
  bar: ['chandelier', 'chandelier_b'],
  astral: ['astral_holo_table', 'chandelier', 'chandelier_b', 'p33_applique', 'p33_banquette', 'p33_colonne', 'p33_fauteuil', 'p33_lustre', 'p33_palmier'],
  taverne: ['p33_applique', 'p33_banquette', 'p33_colonne', 'p33_fauteuil', 'p33_lanterne', 'p33_palmier', 'pirate_barrel', 'pirate_table', 'pirate_table_b'],
  prestige: ['chandelier', 'chandelier_b', 'chips_blue', 'chips_gold', 'chips_red', 'p33_applique', 'p33_banquette', 'p33_colonne', 'p33_fauteuil', 'p33_lustre', 'p33_palmier', 'prestige_blackjack_table', 'prestige_poker_table', 'prestige_roulette_table'],
  cabaret: ['chandelier', 'chandelier_b', 'danseuse_1', 'danseuse_2', 'p33_applique', 'p33_banquette', 'p33_colonne', 'p33_fauteuil', 'p33_lustre'],
  lagoon: ['chips_blue', 'chips_green', 'chips_red', 'p33_banquette', 'p33_fauteuil', 'p33_lanterne', 'p33_palmier', 'patron', 'poker_table', 'poker_table_b'],
  belvedere: ['baccarat_table', 'baccarat_table_b', 'belvedere_carpet', 'belvedere_rug', 'blackjack_table', 'blackjack_table_b', 'chips_black', 'chips_blue', 'chips_gold', 'chips_red', 'p33_colonne', 'roulette_table', 'roulette_table_b'],
  studio: ['p34_camera', 'p34_ecran', 'p34_gradins', 'p34_projecteur', 'p34_pupitre'],
  encheres: ['p35_ecran', 'p35_estrade', 'p35_marteau', 'p35_pupitre', 'p35_vitrine'],
  neon80: ['chips_blue', 'chips_gold', 'chips_red', 'roulette_table', 'roulette_table_b'],
  vista: ['blackjack_table', 'blackjack_table_b', 'chips_black', 'chips_blue', 'chips_gold', 'chips_red', 'roulette_table', 'roulette_table_b'],
  highroller: ['baccarat_table', 'baccarat_table_b', 'chips_blue', 'chips_gold', 'chips_red', 'roulette_table', 'roulette_table_b'],
  _shell: ['chandelier', 'chandelier_b'],
};

export const CORE_MODEL_NAMES: readonly ModelName[] = ['armchair', 'banque_comptoir', 'banquier', 'chandelier', 'chandelier_b', 'column', 'column_b', 'croupier', 'patron', 'planter', 'planter_b', 'reception_desk', 'sofa', 'statue', 'statue_b', 'visiteur_1', 'visiteur_2', 'visiteur_3', 'visiteur_4', 'visiteur_5', 'visiteur_6'];

/** Tous les modèles référencés par au moins une salle (diagnostic/tests). */
export const ALL_ROOM_MODEL_NAMES: readonly ModelName[] = Array.from(new Set([
  ...CORE_MODEL_NAMES,
  ...Object.values(ROOM_MODEL_MANIFEST).flat(),
])).sort();
